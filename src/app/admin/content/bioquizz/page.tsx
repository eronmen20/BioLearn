"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/page-header";
import { showToast } from "@/components/ui/toaster";
import { adminFetch } from "@/lib/admin-fetch";
import { BabSelect } from "@/components/admin/bab-select";
import { parseExcelTsv } from "@/components/bioquizz/custom-questions-modal";
import {
  Plus,
  Trash2,
  Save,
  Loader2,
  FileSpreadsheet,
  FolderPlus,
  CheckCircle2,
} from "lucide-react";

interface BioQuizzSetRow {
  id: number;
  slug: string;
  title_id: string;
  title_en: string;
  description_id: string;
  description_en: string;
  bab_id: string | null;
  badge: string;
  is_active: boolean;
  sort_order: number;
  question_count?: number;
}

interface BioQuizzQuestionRow {
  id: number;
  set_id: number;
  question_id: string;
  question_en: string;
  correct_answer_id: string;
  correct_answer_en: string;
  distractors_id: string[];
  distractors_en: string[];
  sort_order: number;
}

export default function AdminBioQuizzPage() {
  const [sets, setSets] = useState<BioQuizzSetRow[]>([]);
  const [selectedSetId, setSelectedSetId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<BioQuizzQuestionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingQ, setLoadingQ] = useState(false);

  // New Set form
  const [newTitle, setNewTitle] = useState("");
  const [newBadge, setNewBadge] = useState("BioQuizz");
  const [newBabId, setNewBabId] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creatingSet, setCreatingSet] = useState(false);

  // New Question form
  const [qText, setQText] = useState("");
  const [qCorrect, setQCorrect] = useState("");
  const [qDist, setQDist] = useState<string[]>(["", "", ""]);
  const [savingQ, setSavingQ] = useState(false);

  // Bulk Excel import
  const [bulkText, setBulkText] = useState("");
  const [importing, setImporting] = useState(false);

  const loadSets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch("/api/admin/bioquizz");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat paket soal");
      const list: BioQuizzSetRow[] = data.sets || [];
      setSets(list);
      if (list.length > 0 && !selectedSetId) {
        setSelectedSetId(list[0].id);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Gagal memuat BioQuizz");
    } finally {
      setLoading(false);
    }
  }, [selectedSetId]);

  const loadQuestions = useCallback(async (setId: number) => {
    setLoadingQ(true);
    try {
      const res = await adminFetch(`/api/admin/bioquizz?set_id=${setId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat soal");
      setQuestions(data.questions || []);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Gagal memuat soal");
    } finally {
      setLoadingQ(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    adminFetch("/api/admin/bioquizz")
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!alive) return;
        if (!ok) throw new Error(data.error || "Gagal memuat paket soal");
        const list: BioQuizzSetRow[] = data.sets || [];
        setSets(list);
        if (list.length > 0) {
          setSelectedSetId((prev) => prev ?? list[0].id);
        }
      })
      .catch((e) => {
        if (alive) showToast(e instanceof Error ? e.message : "Gagal memuat BioQuizz");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedSetId) return;
    let alive = true;
    adminFetch(`/api/admin/bioquizz?set_id=${selectedSetId}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!alive) return;
        if (!ok) throw new Error(data.error || "Gagal memuat soal");
        setQuestions(data.questions || []);
      })
      .catch((e) => {
        if (alive) showToast(e instanceof Error ? e.message : "Gagal memuat soal");
      })
      .finally(() => {
        if (alive) setLoadingQ(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedSetId]);

  const handleCreateSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreatingSet(true);
    try {
      const res = await adminFetch("/api/admin/bioquizz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "set",
          title_id: newTitle.trim(),
          description_id: newDesc.trim(),
          badge: newBadge.trim() || "BioQuizz",
          bab_id: newBabId || null,
          sort_order: sets.length + 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat paket");
      showToast("Paket soal BioQuizz berhasil dibuat!");
      setNewTitle("");
      setNewDesc("");
      setSelectedSetId(data.set.id);
      await loadSets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal membuat paket");
    } finally {
      setCreatingSet(false);
    }
  };

  const handleDeleteSet = async (id: number) => {
    try {
      const res = await adminFetch(`/api/admin/bioquizz?kind=set&id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Gagal menghapus paket");
      showToast("Paket soal dihapus");
      if (selectedSetId === id) setSelectedSetId(null);
      await loadSets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus");
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSetId || !qText.trim() || !qCorrect.trim()) return;
    setSavingQ(true);
    try {
      const res = await adminFetch("/api/admin/bioquizz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "question",
          set_id: selectedSetId,
          question_id: qText.trim(),
          correct_answer_id: qCorrect.trim(),
          distractors_id: qDist.map((d) => d.trim()).filter(Boolean),
          sort_order: questions.length + 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menambah soal");
      showToast("Soal ditambahkan!");
      setQText("");
      setQCorrect("");
      setQDist(["", "", ""]);
      await loadQuestions(selectedSetId);
      await loadSets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menambah soal");
    } finally {
      setSavingQ(false);
    }
  };

  const handleBulkImport = async () => {
    if (!selectedSetId || !bulkText.trim()) return;
    const { parsed: items } = parseExcelTsv(bulkText);

    if (items.length === 0) {
      showToast("Format tidak valid. Gunakan TAB: Soal [TAB] Jawaban Benar [TAB] Pengecoh...");
      return;
    }

    setImporting(true);
    try {
      const res = await adminFetch("/api/admin/bioquizz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "bulk_questions", set_id: selectedSetId, items }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal import");
      showToast(`${data.inserted} soal berhasil diimport!`);
      setBulkText("");
      await loadQuestions(selectedSetId);
      await loadSets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal import");
    } finally {
      setImporting(false);
    }
  };

  const handleDeleteQuestion = async (id: number) => {
    if (!selectedSetId) return;
    try {
      const res = await adminFetch(`/api/admin/bioquizz?kind=question&id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Gagal menghapus soal");
      showToast("Soal dihapus");
      await loadQuestions(selectedSetId);
      await loadSets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal menghapus");
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="BioQuizz — Paket Soal Game"
        description="Kelola paket soal tematik untuk BioQuizz Arena (mendukung import dari Excel)."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Sets List + Create Set */}
        <div className="space-y-4">
          <form onSubmit={handleCreateSet} className="bg-surface border border-border rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-ink flex items-center gap-2">
              <FolderPlus className="w-4 h-4 text-accent" />
              Buat Paket Soal Baru
            </h3>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Judul paket (mis. Transpor Aktif)"
              className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs text-ink"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newBadge}
                onChange={(e) => setNewBadge(e.target.value)}
                placeholder="Badge (mis. Sel)"
                className="px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs text-ink"
              />
              <BabSelect value={newBabId} onChange={setNewBabId} includeAll />
            </div>
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Deskripsi singkat..."
              className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs text-ink"
            />
            <button
              type="submit"
              disabled={creatingSet}
              className="w-full py-2 rounded-xl bg-accent hover:bg-accent-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {creatingSet ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Tambah Paket
            </button>
          </form>

          <div className="bg-surface border border-border rounded-2xl p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted mb-2">
              Daftar Paket ({sets.length})
            </h3>
            {loading ? (
              <div className="py-6 text-center text-xs text-muted">Memuat...</div>
            ) : sets.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted">
                Belum ada paket di database. Pastikan migrasi SQL `supabase-migration-bioquizz.sql` sudah dijalankan.
              </div>
            ) : (
              sets.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedSetId(s.id)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                    selectedSetId === s.id
                      ? "bg-accent/10 border-accent"
                      : "bg-bg-alt border-border hover:border-accent/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-ink truncate">{s.title_id}</div>
                    <div className="text-[11px] text-muted">
                      {s.badge} • {s.question_count ?? 0} soal
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSet(s.id);
                    }}
                    className="p-1.5 rounded-lg text-muted hover:text-red hover:bg-red-light/50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Questions in selected set */}
        <div className="lg:col-span-2 space-y-4">
          {selectedSetId ? (
            <>
              <form onSubmit={handleAddQuestion} className="bg-surface border border-border rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-ink">Tambah Soal Satuan</h3>
                <textarea
                  rows={2}
                  required
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Pertanyaan..."
                  className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs text-ink"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={qCorrect}
                    onChange={(e) => setQCorrect(e.target.value)}
                    placeholder="Jawaban Benar"
                    className="px-3 py-2 rounded-xl bg-green-light/30 border border-green/40 text-xs text-ink"
                  />
                  {[0, 1, 2].map((i) => (
                    <input
                      key={i}
                      type="text"
                      value={qDist[i]}
                      onChange={(e) => {
                        const next = [...qDist];
                        next[i] = e.target.value;
                        setQDist(next);
                      }}
                      placeholder={`Pengecoh ${i + 1}`}
                      className="px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs text-ink"
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={savingQ}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingQ ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Simpan Soal
                </button>
              </form>

              <div className="bg-surface border border-border rounded-2xl p-4 space-y-2.5">
                <h3 className="text-sm font-extrabold text-ink flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-accent" />
                  Import Cepat dari Excel (TSV)
                </h3>
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder="Paste dari Excel: Soal [TAB] Jawaban Benar [TAB] Pengecoh 1 [TAB] Pengecoh 2 [TAB] Pengecoh 3"
                  className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs font-mono text-ink"
                />
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleBulkImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent/15 text-accent hover:bg-accent hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Import ke Paket Ini
                </button>
              </div>

              <div className="bg-surface border border-border rounded-2xl p-4 space-y-2.5">
                <h3 className="text-sm font-extrabold text-ink">Daftar Soal ({questions.length})</h3>
                {loadingQ ? (
                  <div className="py-6 text-center text-xs text-muted">Memuat soal...</div>
                ) : (
                  questions.map((q, idx) => (
                    <div key={q.id} className="p-3 rounded-xl bg-bg-alt border border-border flex items-start justify-between gap-3">
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-ink">
                          #{idx + 1}. {q.question_id}
                        </div>
                        <div className="text-green font-semibold">✓ {q.correct_answer_id}</div>
                        <div className="text-muted">
                          Pengecoh: {(q.distractors_id || []).join(" | ")}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="p-1.5 rounded-lg text-muted hover:text-red shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="bg-surface border border-border rounded-2xl p-8 text-center text-xs text-muted">
              Pilih atau buat paket soal di sebelah kiri untuk mulai mengelola soal.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
