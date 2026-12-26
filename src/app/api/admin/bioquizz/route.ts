import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { logActivity } from "@/lib/activity-log";
import { requireAdmin } from "@/lib/admin-guard";

export const dynamic = "force-dynamic";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

// GET /api/admin/bioquizz
//   ?set_id=123 -> list questions for set
//   no params   -> list all sets with question counts
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth instanceof NextResponse) return auth;

    const supabase = getDb();
    const { searchParams } = new URL(req.url);
    const setIdParam = searchParams.get("set_id");

    if (setIdParam) {
      const setId = Number(setIdParam);
      if (!Number.isInteger(setId) || setId <= 0) {
        return NextResponse.json({ error: "set_id tidak valid" }, { status: 400 });
      }
      const { data, error } = await supabase
        .from("bioquizz_questions")
        .select("*")
        .eq("set_id", setId)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw error;
      return NextResponse.json({ questions: data || [] });
    }

    const { data: sets, error } = await supabase
      .from("bioquizz_sets")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });
    if (error) throw error;

    const { data: qRows } = await supabase.from("bioquizz_questions").select("set_id");
    const countMap: Record<number, number> = {};
    for (const r of qRows || []) {
      countMap[r.set_id] = (countMap[r.set_id] || 0) + 1;
    }

    return NextResponse.json({
      sets: (sets || []).map((s) => ({ ...s, question_count: countMap[s.id] || 0 })),
    });
  } catch (e) {
    console.error("[API Admin BioQuizz GET]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/admin/bioquizz -> create set, create question, or bulk_import questions
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth instanceof NextResponse) return auth;

    const supabase = getDb();
    const body = await req.json();
    const kind = body?.kind;

    if (kind === "set") {
      const titleId = String(body.title_id || "").trim();
      if (!titleId) {
        return NextResponse.json({ error: "title_id wajib diisi" }, { status: 400 });
      }
      const slug = slugify(body.slug || titleId) || `set-${Date.now()}`;
      const { data, error } = await supabase
        .from("bioquizz_sets")
        .insert({
          slug,
          title_id: titleId,
          title_en: String(body.title_en || "").trim(),
          description_id: String(body.description_id || "").trim(),
          description_en: String(body.description_en || "").trim(),
          bab_id: body.bab_id || null,
          badge: String(body.badge || "BioQuizz").trim(),
          is_active: body.is_active !== false,
          sort_order: Number(body.sort_order) || 0,
        })
        .select("*")
        .single();
      if (error) throw error;
      await logActivity({
        user_email: auth.email,
        action: "create",
        target_type: "bioquizz_sets",
        target_id: String(data.id),
        detail: { title: titleId },
      });
      return NextResponse.json({ set: data }, { status: 201 });
    }

    if (kind === "question") {
      const setId = Number(body.set_id);
      if (!Number.isInteger(setId) || setId <= 0 || !body.question_id || !body.correct_answer_id) {
        return NextResponse.json({ error: "set_id, question_id, dan correct_answer_id wajib diisi" }, { status: 400 });
      }
      const { data, error } = await supabase
        .from("bioquizz_questions")
        .insert({
          set_id: setId,
          question_id: String(body.question_id).trim(),
          question_en: String(body.question_en || "").trim(),
          correct_answer_id: String(body.correct_answer_id).trim(),
          correct_answer_en: String(body.correct_answer_en || "").trim(),
          distractors_id: Array.isArray(body.distractors_id) ? body.distractors_id : [],
          distractors_en: Array.isArray(body.distractors_en) ? body.distractors_en : [],
          explanation_id: String(body.explanation_id || "").trim(),
          explanation_en: String(body.explanation_en || "").trim(),
          sort_order: Number(body.sort_order) || 0,
        })
        .select("*")
        .single();
      if (error) throw error;
      await logActivity({
        user_email: auth.email,
        action: "create",
        target_type: "bioquizz_questions",
        target_id: String(data.id),
        detail: { set_id: setId },
      });
      return NextResponse.json({ question: data }, { status: 201 });
    }

    if (kind === "bulk_questions") {
      const setId = Number(body.set_id);
      const items = Array.isArray(body.items) ? body.items : [];
      if (!Number.isInteger(setId) || setId <= 0 || items.length === 0) {
        return NextResponse.json({ error: "set_id dan items wajib diisi" }, { status: 400 });
      }
      const rows = items
        .filter((it: { q?: string; correct?: string }) => it?.q?.trim() && it?.correct?.trim())
        .map((it: { q: string; correct: string; distractors?: string[] }, idx: number) => ({
          set_id: setId,
          question_id: it.q.trim(),
          correct_answer_id: it.correct.trim(),
          distractors_id: Array.isArray(it.distractors) ? it.distractors.map((d) => String(d).trim()).filter(Boolean) : [],
          sort_order: idx + 1,
        }));
      if (rows.length === 0) {
        return NextResponse.json({ error: "Tidak ada soal valid untuk diimport" }, { status: 400 });
      }
      const { data, error } = await supabase.from("bioquizz_questions").insert(rows).select("id");
      if (error) throw error;
      await logActivity({
        user_email: auth.email,
        action: "bulk_create",
        target_type: "bioquizz_questions",
        target_id: String(setId),
        detail: { inserted: rows.length },
      });
      return NextResponse.json({ inserted: data?.length || rows.length }, { status: 201 });
    }

    return NextResponse.json({ error: "kind tidak valid (set | question | bulk_questions)" }, { status: 400 });
  } catch (e) {
    console.error("[API Admin BioQuizz POST]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PUT /api/admin/bioquizz -> update set or question
export async function PUT(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth instanceof NextResponse) return auth;

    const supabase = getDb();
    const body = await req.json();
    const kind = body?.kind;
    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "id tidak valid" }, { status: 400 });
    }

    if (kind === "set") {
      const { error } = await supabase
        .from("bioquizz_sets")
        .update({
          slug: body.slug ? slugify(body.slug) : undefined,
          title_id: body.title_id,
          title_en: body.title_en ?? "",
          description_id: body.description_id ?? "",
          description_en: body.description_en ?? "",
          bab_id: body.bab_id || null,
          badge: body.badge || "BioQuizz",
          is_active: body.is_active !== false,
          sort_order: Number(body.sort_order) || 0,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (kind === "question") {
      const { error } = await supabase
        .from("bioquizz_questions")
        .update({
          question_id: body.question_id,
          question_en: body.question_en ?? "",
          correct_answer_id: body.correct_answer_id,
          correct_answer_en: body.correct_answer_en ?? "",
          distractors_id: Array.isArray(body.distractors_id) ? body.distractors_id : [],
          distractors_en: Array.isArray(body.distractors_en) ? body.distractors_en : [],
          explanation_id: body.explanation_id ?? "",
          explanation_en: body.explanation_en ?? "",
          sort_order: Number(body.sort_order) || 0,
        })
        .eq("id", id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "kind tidak valid" }, { status: 400 });
  } catch (e) {
    console.error("[API Admin BioQuizz PUT]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/admin/bioquizz?kind=set|question&id=123
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth instanceof NextResponse) return auth;

    const supabase = getDb();
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get("kind");
    const id = Number(searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "id tidak valid" }, { status: 400 });
    }

    if (kind === "set") {
      const { error } = await supabase.from("bioquizz_sets").delete().eq("id", id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (kind === "question") {
      const { error } = await supabase.from("bioquizz_questions").delete().eq("id", id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "kind tidak valid" }, { status: 400 });
  } catch (e) {
    console.error("[API Admin BioQuizz DELETE]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
