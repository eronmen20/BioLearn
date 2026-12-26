import { NextRequest, NextResponse } from "next/server";
import { getDb, getPublicDb } from "@/lib/db";
import {
  BUILTIN_TRANSPOR_PASIF_QUESTIONS,
  BUILTIN_TRANSPOR_PASIF_SET,
} from "@/lib/bioquizz-data";

export const dynamic = "force-dynamic";

function isMissingTableError(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  return /bioquizz_sets|bioquizz_questions|does not exist|42P01|PGRST205/i.test(
    `${error.message || ""} ${error.code || ""}`
  );
}

// GET /api/bioquizz
//   No params  -> list active bioquizz_sets (+ question_count)
//   ?slug=xxx  -> get sanitized questions for a set (correct_answer NOT exposed)
export async function GET(req: NextRequest) {
  try {
    const supabase = getPublicDb();
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");

    if (slug) {
      const { data: setRow, error: setErr } = await supabase
        .from("bioquizz_sets")
        .select("id, slug, title_id, title_en, description_id, description_en, bab_id, badge, is_active, sort_order")
        .eq("slug", slug)
        .eq("is_active", true)
        .single();

      if (setErr) {
        if (isMissingTableError(setErr) && slug === BUILTIN_TRANSPOR_PASIF_SET.slug) {
          return NextResponse.json({
            set: BUILTIN_TRANSPOR_PASIF_SET,
            questions: BUILTIN_TRANSPOR_PASIF_QUESTIONS.map((q, idx) => ({
              id: -(idx + 1),
              question_id: q.q,
              question_en: q.q,
              options_id: [q.correct, ...q.distractors],
              options_en: [q.correct, ...q.distractors],
              localCorrectText: q.correct,
            })),
            source: "builtin",
          });
        }
        return NextResponse.json({ error: "Paket soal tidak ditemukan" }, { status: 404 });
      }

      // Note: bioquizz_questions uses service role on server to strip correct_answer
      const db = getDb();
      const { data: rows, error: qErr } = await db
        .from("bioquizz_questions")
        .select("id, question_id, question_en, correct_answer_id, correct_answer_en, distractors_id, distractors_en, sort_order")
        .eq("set_id", setRow.id)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });

      if (qErr) throw qErr;

      const sanitized = (rows || []).map((r) => {
        const distId = Array.isArray(r.distractors_id) ? r.distractors_id.filter((x: unknown) => typeof x === "string" && x.trim()) : [];
        const distEn = Array.isArray(r.distractors_en) ? r.distractors_en.filter((x: unknown) => typeof x === "string" && x.trim()) : [];
        const ansId = r.correct_answer_id || "";
        const ansEn = r.correct_answer_en || ansId;
        return {
          id: r.id,
          question_id: r.question_id,
          question_en: r.question_en || r.question_id,
          options_id: [ansId, ...distId].filter(Boolean),
          options_en: [ansEn, ...(distEn.length > 0 ? distEn : distId)].filter(Boolean),
        };
      });

      return NextResponse.json({ set: setRow, questions: sanitized, source: "db" });
    }

    // List all active sets
    const { data: sets, error: listErr } = await supabase
      .from("bioquizz_sets")
      .select("id, slug, title_id, title_en, description_id, description_en, bab_id, badge, is_active, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });

    if (listErr) {
      if (isMissingTableError(listErr)) {
        return NextResponse.json({ sets: [BUILTIN_TRANSPOR_PASIF_SET], source: "builtin" });
      }
      throw listErr;
    }

    if (!sets || sets.length === 0) {
      return NextResponse.json({ sets: [BUILTIN_TRANSPOR_PASIF_SET], source: "builtin" });
    }

    // Count questions per set
    const db = getDb();
    const { data: qCounts } = await db
      .from("bioquizz_questions")
      .select("set_id");

    const countMap: Record<number, number> = {};
    for (const row of qCounts || []) {
      countMap[row.set_id] = (countMap[row.set_id] || 0) + 1;
    }

    const enriched = sets.map((s) => ({
      ...s,
      question_count: countMap[s.id] || 0,
    }));

    return NextResponse.json({ sets: enriched, source: "db" });
  } catch (e) {
    console.error("[API BioQuizz GET]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/bioquizz -> verify_one for DB bioquizz_questions
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, question_id, selected_text } = body ?? {};

    if (action !== "verify_one") {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    if (typeof question_id !== "number" || typeof selected_text !== "string") {
      return NextResponse.json({ error: "question_id (number) dan selected_text (string) wajib diisi" }, { status: 400 });
    }

    const db = getDb();
    const { data: q, error } = await db
      .from("bioquizz_questions")
      .select("id, correct_answer_id, correct_answer_en, explanation_id, explanation_en")
      .eq("id", question_id)
      .single();

    if (error || !q) {
      return NextResponse.json({ error: "Soal tidak ditemukan" }, { status: 404 });
    }

    const norm = (s: string) => s.trim();
    const is_correct =
      norm(selected_text) === norm(q.correct_answer_id || "") ||
      (q.correct_answer_en ? norm(selected_text) === norm(q.correct_answer_en) : false);

    return NextResponse.json({
      question_id: q.id,
      is_correct,
      correct_answer_id: q.correct_answer_id,
      correct_answer_en: q.correct_answer_en || q.correct_answer_id,
      explanation_id: q.explanation_id || "",
      explanation_en: q.explanation_en || "",
    });
  } catch (e) {
    console.error("[API BioQuizz POST]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
