"use client";

import { useMemo, useState } from "react";
import { X, Plus, Trash2, FileSpreadsheet, RotateCcw, Check } from "lucide-react";
import { BUILTIN_TRANSPOR_PASIF_QUESTIONS, LocalCustomQuestion } from "@/lib/bioquizz-data";

export const BIOQUIZZ_LOCAL_Q_KEY = "bioquizz_custom_questions_v1";
const MAX_IMPORT_ROWS = 200;
const MAX_CELL_CHARS = 500;

function cleanExcelCell(raw: string): string {
  let s = raw.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    s = s.slice(1, -1).replace(/""/g, '"').trim();
  }
  return s.slice(0, MAX_CELL_CHARS);
}

function isHeaderRow(col0: string, col1: string): boolean {
  const a = col0.toLowerCase();
  const b = col1.toLowerCase();
  return (
    /^(soal|pertanyaan|question|no\.?)$/.test(a) &&
    /^(jawaban|jawaban benar|kunci|correct|answer)/.test(b)
  );
}

export function parseExcelTsv(tsvText: string): {
  parsed: LocalCustomQuestion[];
  skipped: number;
  truncated: boolean;
} {
  const lines = tsvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: LocalCustomQuestion[] = [];
  let skipped = 0;
  let truncated = false;

  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split("\t").map(cleanExcelCell);
    if (i === 0 && cols.length >= 2 && isHeaderRow(cols[0], cols[1])) {
      continue;
    }
    if (cols.length >= 3 && cols[0] && cols[1]) {
      const distractors = cols.slice(2, 6).filter(Boolean);
      if (distractors.length > 0) {
        if (parsed.length >= MAX_IMPORT_ROWS) {
          truncated = true;
          break;
        }
        parsed.push({ q: cols[0], correct: cols[1], distractors });
        continue;
      }
    }
    skipped += 1;
  }

  return { parsed, skipped, truncated };
}

export function loadLocalCustomQuestions(): LocalCustomQuestion[] {
  if (typeof window === "undefined") return BUILTIN_TRANSPOR_PASIF_QUESTIONS;
  try {
    const raw = localStorage.getItem(BIOQUIZZ_LOCAL_Q_KEY);
    if (!raw) return BUILTIN_TRANSPOR_PASIF_QUESTIONS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore
  }
  return BUILTIN_TRANSPOR_PASIF_QUESTIONS;
}

export function CustomQuestionsModal({
  onClose,
  questions,
  onSave,
  lang,
}: {
  onClose: () => void;
  questions: LocalCustomQuestion[];
  onSave: (next: LocalCustomQuestion[]) => void;
  lang: string;
}) {
  const [tab, setTab] = useState<"manual" | "excel">("manual");
  const [draft, setDraft] = useState<LocalCustomQuestion[]>(() =>
    questions.length > 0
      ? questions.map((item) => ({ ...item, distractors: [...item.distractors] }))
      : BUILTIN_TRANSPOR_PASIF_QUESTIONS.map((item) => ({ ...item, distractors: [...item.distractors] }))
  );
  const [tsvText, setTsvText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const preview = useMemo(() => parseExcelTsv(tsvText), [tsvText]);

  const handleAdd = () => {
    setDraft((prev) => [
      ...prev,
      { q: "", correct: "", distractors: ["", "", ""] },
    ]);
  };

  const handleRemove = (idx: number) => {
    setDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveManual = () => {
    const valid = draft
      .map((item) => ({
        q: cleanExcelCell(item.q),
        correct: cleanExcelCell(item.correct),
        distractors: item.distractors.map(cleanExcelCell).filter(Boolean),
      }))
      .filter((item) => item.q && item.correct && item.distractors.length >= 1)
      .slice(0, MAX_IMPORT_ROWS);

    if (valid.length === 0) {
      setErrorMsg(
        lang === "en"
          ? "Add at least 1 valid question with 1 correct answer and 1 distractor."
          : "Minimal harus ada 1 soal dengan pertanyaan, jawaban benar, dan minimal 1 pengecoh."
      );
      return;
    }
    try {
      localStorage.setItem(BIOQUIZZ_LOCAL_Q_KEY, JSON.stringify(valid));
    } catch {
      // ignore quota
    }
    onSave(valid);
    onClose();
  };

  const handleImportExcel = () => {
    if (preview.parsed.length === 0) {
      setErrorMsg(
        lang === "en"
          ? "No valid rows found. Use TAB-separated format: Question [TAB] Correct [TAB] Distractor 1 [TAB] Distractor 2..."
          : "Format tidak terbaca. Gunakan format TAB: Soal [TAB] Jawaban Benar [TAB] Pengecoh 1 [TAB] Pengecoh 2..."
      );
      return;
    }
    try {
      localStorage.setItem(BIOQUIZZ_LOCAL_Q_KEY, JSON.stringify(preview.parsed));
    } catch {
      // ignore
    }
    onSave(preview.parsed);
    onClose();
  };

  const handleReset = () => {
    setDraft(BUILTIN_TRANSPOR_PASIF_QUESTIONS.map((item) => ({ ...item, distractors: [...item.distractors] })));
    setErrorMsg("");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-ink">
              {lang === "en" ? "Custom Session Question Editor" : "Kelola Soal Sesi Custom"}
            </h3>
            <p className="text-xs text-muted">
              {lang === "en"
                ? `${draft.length} questions saved locally in your browser`
                : `${draft.length} soal tersimpan lokal di browser ini`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-bg-alt hover:bg-border/60 text-muted hover:text-ink transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {lang === "en" ? "Reset Default" : "Reset Bawaan"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-bg-alt text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 px-5 pt-3 border-b border-border/60">
          <button
            type="button"
            onClick={() => { setTab("manual"); setErrorMsg(""); }}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              tab === "manual" ? "border-accent text-accent" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {lang === "en" ? "Manual Editor" : "Edit / Tambah Manual"}
          </button>
          <button
            type="button"
            onClick={() => { setTab("excel"); setErrorMsg(""); }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              tab === "excel" ? "border-accent text-accent" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {lang === "en" ? "Paste from Excel" : "Paste dari Excel"}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-light text-red text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {tab === "manual" ? (
            <>
              {draft.map((item, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-bg-alt border border-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-accent">
                      {lang === "en" ? `Question #${idx + 1}` : `Soal #${idx + 1}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      className="p-1 rounded-lg text-muted hover:text-red hover:bg-red-light/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={item.q}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, q: val } : x)));
                    }}
                    placeholder={lang === "en" ? "Question text..." : "Teks pertanyaan..."}
                    className="w-full px-3 py-2 rounded-lg bg-surface border border-border text-sm text-ink focus:outline-none focus:border-accent"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={item.correct}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, correct: val } : x)));
                      }}
                      placeholder={lang === "en" ? "Correct answer" : "Jawaban benar"}
                      className="px-3 py-2 rounded-lg bg-green-light/40 border border-green/40 text-xs font-medium text-ink focus:outline-none focus:border-green"
                    />
                    {[0, 1, 2].map((dIdx) => (
                      <input
                        key={dIdx}
                        type="text"
                        value={item.distractors[dIdx] || ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraft((prev) =>
                            prev.map((x, i) => {
                              if (i !== idx) return x;
                              const nextD = [...x.distractors];
                              nextD[dIdx] = val;
                              return { ...x, distractors: nextD };
                            })
                          );
                        }}
                        placeholder={`${lang === "en" ? "Distractor" : "Pengecoh"} ${dIdx + 1}`}
                        className="px-3 py-2 rounded-lg bg-surface border border-border text-xs text-ink focus:outline-none focus:border-accent"
                      />
                    ))}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={handleAdd}
                className="w-full py-2.5 rounded-xl border-2 border-dashed border-border hover:border-accent text-xs font-bold text-muted hover:text-accent flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {lang === "en" ? "Add Question" : "Tambah Soal Baru"}
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted leading-relaxed">
                {lang === "en"
                  ? "Copy rows directly from Excel/Google Sheets and paste below. Format: Question [TAB] Correct Answer [TAB] Distractor 1 [TAB] Distractor 2 [TAB] Distractor 3. Header row is skipped automatically."
                  : "Blok & salin (Ctrl+C) baris soal dari Excel lalu tempel di bawah. Format kolom: Soal [TAB] Jawaban Benar [TAB] Pengecoh 1 [TAB] Pengecoh 2 [TAB] Pengecoh 3. Baris header akan dilewati otomatis."}
              </p>
              <textarea
                rows={9}
                value={tsvText}
                onChange={(e) => {
                  setTsvText(e.target.value);
                  setErrorMsg("");
                }}
                placeholder={"Contoh:\nSoal\tJawaban Benar\tPengecoh 1\tPengecoh 2\tPengecoh 3\nPeristiwa difusi bergerak dari...\tkonsentrasi tinggi ke rendah\tkonsentrasi rendah ke tinggi\tmemakai ATP\thanya pada air"}
                className="w-full px-3 py-2.5 rounded-xl bg-bg-alt border border-border text-xs font-mono text-ink focus:outline-none focus:border-accent"
              />
              {tsvText.trim() && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-green-light text-green font-bold">
                    {preview.parsed.length} {lang === "en" ? "valid rows detected" : "soal valid terdeteksi"}
                  </span>
                  {preview.skipped > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-amber/15 text-amber font-bold">
                      {preview.skipped} {lang === "en" ? "skipped (incomplete)" : "dilewati (kurang kolom)"}
                    </span>
                  )}
                  {preview.truncated && (
                    <span className="px-2.5 py-1 rounded-full bg-red-light text-red font-bold">
                      {lang === "en" ? `Max ${MAX_IMPORT_ROWS} rows` : `Maks ${MAX_IMPORT_ROWS} soal`}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-muted hover:text-ink hover:bg-bg-alt cursor-pointer"
          >
            {lang === "en" ? "Cancel" : "Batal"}
          </button>
          <button
            type="button"
            onClick={tab === "manual" ? handleSaveManual : handleImportExcel}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-accent hover:bg-accent-dark text-white text-xs font-bold shadow cursor-pointer"
          >
            <Check className="w-4 h-4" />
            {lang === "en" ? "Apply Questions" : "Terapkan Soal"}
          </button>
        </div>
      </div>
    </div>
  );
}
