"use client";

import { create } from "zustand";
import { useEffect } from "react";

export interface SubProgress {
  done: boolean;        // quiz sub-bab lulus
  score: number;        // 0-100
  attempts: number;     // berapa kali coba
  questions: number;    // jumlah soal asli dalam kuis ini
}

export interface BabProgress {
  quizzes: number;
  correct: number;
  total: number;
  subs: Record<string, SubProgress>;
  reflection_done: boolean;
  reflection_score: number;
  reflection_questions: number; // jumlah soal refleksi
  reflection_answers?: Record<string, number>; // pilihan user saat skor ≥80 (untuk mode review)
  completion_pct: number; // 0-100
}

interface ProgressState {
  progress: Record<string, BabProgress>;
  _hydrated: boolean;
  getProgress: (babId: string) => BabProgress;
  recordSubQuiz: (babId: string, subKey: string, score: number, totalQuestions: number, allSubKeys?: string[]) => void;
  recordReflection: (
    babId: string,
    score: number,
    totalQuestions: number,
    answers?: Record<string, number>,
    allSubKeys?: string[]
  ) => void;
  isSubUnlocked: (babId: string, subKey: string, allSubKeys: string[]) => boolean;
  isReflectionUnlocked: (babId: string, allSubKeys: string[]) => boolean;
  getCompletionPct: (babId: string, allSubKeys: string[]) => number;
  getMastery: () => number;
  getTotalQuizzes: () => number;
  getTotalCorrect: () => number;
}

/* ── SAKELAR Sequential Quiz Lock ────────────────────────────────────────────
 * false (default saat ini) : semua sub-bab & Quiz Refleksi bebas diakses.
 * true                     : kuis sub-bab harus lulus (skor ≥80) untuk membuka
 *                            sub-bab berikutnya, dan Quiz Refleksi hanya terbuka
 *                            setelah semua sub-bab selesai.
 *
 * Menonaktifkan sementara TIDAK menghapus implementasi — cukup ubah nilai di
 * bawah ini. Komponen lain (nav, quiz, bab-view) membaca konstanta yang sama,
 * jadi tidak perlu diubah di mana pun lagi.
 */
export const SEQUENTIAL_LOCK_ENABLED = false;

function getCurrentEmail(): string {
  try {
    const raw = localStorage.getItem("biolearn-auth");
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    return parsed?.user?.email || "";
  } catch {
    return "";
  }
}

/* ── Cache lokal jawaban refleksi (mode Review Soal) ─────────────────────────
 * Server adalah sumber utama (kolom progress.reflection_answers), localStorage
 * dipakai sebagai fallback supaya jawaban tetap ada walau kolom belum dimigrasi
 * atau halaman dibuka ulang sebelum sinkronisasi.
 */
const REFLECTION_ANSWERS_PREFIX = "biolearn-reflection-answers";

function answersKey(email: string, babId: string) {
  return `${REFLECTION_ANSWERS_PREFIX}:${email}:${babId}`;
}

function sanitizeAnswers(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number(k);
    const val = Number(v);
    if (Number.isInteger(idx) && idx >= 0 && Number.isInteger(val) && val >= 0) {
      out[String(idx)] = val;
    }
  }
  return out;
}

function writeReflectionAnswersLS(email: string, babId: string, answers: Record<string, number>) {
  try {
    localStorage.setItem(answersKey(email, babId), JSON.stringify(answers));
  } catch {
    // private mode / quota — abaikan
  }
}

function readReflectionAnswersLS(email: string, babId: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(answersKey(email, babId));
    if (!raw) return {};
    return sanitizeAnswers(JSON.parse(raw));
  } catch {
    return {};
  }
}

const defaultProgress = (): BabProgress => ({
  quizzes: 0,
  correct: 0,
  total: 0,
  subs: {},
  reflection_done: false,
  reflection_score: 0,
  reflection_questions: 0,
  reflection_answers: {},
  completion_pct: 0,
});

export const useProgressStore = create<ProgressState>()((set, get) => ({
  progress: {},
  _hydrated: false,

  getProgress: (babId) => {
    return get().progress[babId] || defaultProgress();
  },

  recordSubQuiz: (babId, subKey, score, totalQuestions, allSubKeys?) => {
    const email = getCurrentEmail();
    if (!email) return;

    set((state) => {
      const p = { ...(state.progress[babId] || defaultProgress()) };
      const passed = score >= 80; // 80% untuk lulus

      const newSubs = {
        ...p.subs,
        [subKey]: {
          done: passed || (p.subs[subKey]?.done ?? false),
          score: Math.max(score, p.subs[subKey]?.score ?? 0),
          attempts: (p.subs[subKey]?.attempts ?? 0) + 1,
          questions: totalQuestions,
        },
      };

      // Calculate completion %
      // BUGFIX: penyebut harus TOTAL sub-bab pada bab (allSubKeys), bukan hanya
      // yang sudah pernah dikerjakan — dulu 1 sub selesai di bab 6 sub-bab
      // menghasilkan 50%, padahal seharusnya ~17%.
      const totalSubs = Array.isArray(allSubKeys) && allSubKeys.length > 0 ? allSubKeys.length : Object.keys(newSubs).length;
      const doneSubs = Array.isArray(allSubKeys) && allSubKeys.length > 0
        ? allSubKeys.filter((key) => newSubs[key]?.done ?? false).length
        : Object.values(newSubs).filter((s) => s.done).length;
      const reflectionPct = p.reflection_done ? 1 : 0;
      const totalItems = totalSubs + 1; // +1 for reflection
      const doneItems = doneSubs + reflectionPct;
      const completionPct = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;

      // FIX: correct/total was previously accumulated across attempts, which made pct
      // exceed 100% when same quiz retaken. Now we take the BEST attempt's contribution:
      //   - totalQuestions contributed by best score
      //   - correct = score/100 * totalQuestions (rounded) of best attempt
      // This ensures pct = best accuracy, not summed-up.
      const bestCorrect = Math.round((Math.max(score, p.subs[subKey]?.score ?? 0) / 100) * totalQuestions);
      const newProgress = {
        ...state.progress,
        [babId]: {
          ...p,
          // total accumulates questions attempted in this bab across unique sub-babs
          total: p.total,
          correct: p.correct,
          subs: newSubs,
          completion_pct: completionPct,
        },
      };

      // Recompute total/correct from the actual sub-bab state using real question counts.
      let babTotal = 0;
      let babCorrect = 0;
      for (const sk of Object.keys(newSubs)) {
        const sub = newSubs[sk];
        const q = sub.questions || 100; // fallback 100 untuk data lama tanpa questions
        babTotal += q;
        babCorrect += Math.round((sub.score / 100) * q);
      }
      if (p.reflection_done) {
        const rq = p.reflection_questions || 100;
        babTotal += rq;
        babCorrect += Math.round((p.reflection_score / 100) * rq);
      }
      newProgress[babId].correct = babCorrect;
      newProgress[babId].total = babTotal;
      // quizzes = unique quizzes taken (each sub-bab once + reflection once), not attempts
      newProgress[babId].quizzes = Object.keys(newSubs).length + (p.reflection_done ? 1 : 0);

      // Save to API (fire and forget)
      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, babId, data: newProgress[babId] }),
      }).catch(() => {});

      return { progress: newProgress };
    });
  },

  recordReflection: (babId, score, totalQuestions, answers, allSubKeys?) => {
    const email = getCurrentEmail();
    if (!email) return;

    const passed = score >= 80;
    // Jawaban disimpan hanya saat lulus (≥80) — untuk mode review setelah refresh
    if (passed && answers) writeReflectionAnswersLS(email, babId, answers);

    set((state) => {
      const p = { ...(state.progress[babId] || defaultProgress()) };

      const newP = {
        ...p,
        reflection_done: passed || p.reflection_done,
        reflection_score: Math.max(score, p.reflection_score),
        reflection_questions: totalQuestions,
        // Jawaban disimpan hanya saat skor ≥80 (satu set terakhir yang lulus)
        // agar user tetap bisa melihat soal + jawabannya setelah refresh/buka lagi.
        reflection_answers: passed && answers ? answers : (p.reflection_answers ?? {}),
        total: p.total,
        correct: p.correct,
      };

      // Recalculate completion — BUGFIX: penyebut = total sub-bab bab (allSubKeys)
      const totalSubs = Array.isArray(allSubKeys) && allSubKeys.length > 0 ? allSubKeys.length : Object.keys(newP.subs).length;
      const doneSubs = Array.isArray(allSubKeys) && allSubKeys.length > 0
        ? allSubKeys.filter((key) => newP.subs[key]?.done ?? false).length
        : Object.values(newP.subs).filter((s) => s.done).length;
      const reflectionPct = newP.reflection_done ? 1 : 0;
      newP.completion_pct = totalSubs + 1 > 0 ? Math.round(((doneSubs + reflectionPct) / (totalSubs + 1)) * 100) : 0;

      // Recompute correct/total from subs using real question counts
      let babTotal = 0;
      let babCorrect = 0;
      for (const sk of Object.keys(newP.subs)) {
        const sub = newP.subs[sk];
        const q = sub.questions || 100;
        babTotal += q;
        babCorrect += Math.round((sub.score / 100) * q);
      }
      if (newP.reflection_done) {
        const rq = newP.reflection_questions || 100;
        babTotal += rq;
        babCorrect += Math.round((newP.reflection_score / 100) * rq);
      }
      newP.correct = babCorrect;
      newP.total = babTotal;
      // quizzes = unique quizzes taken (each sub-bab once + reflection once), not attempts
      newP.quizzes = Object.keys(newP.subs).length + (newP.reflection_done ? 1 : 0);

      const newProgress = { ...state.progress, [babId]: newP };

      fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, babId, data: newP }),
      }).catch(() => {});

      return { progress: newProgress };
    });
  },

  // Sequential quiz lock — dikontrol oleh SEQUENTIAL_LOCK_ENABLED (lihat atas file).
  // false: semua sub-bab & refleksi bebas diakses (hanya auth gating yang berlaku).
  // true : implementasi lama dipulihkan di bawah (sub berikutnya terbuka setelah
  //        kuis sebelumnya lulus ≥80; refleksi terbuka setelah semua sub selesai).
  isSubUnlocked: (babId, subKey, allSubKeys) => {
    if (!SEQUENTIAL_LOCK_ENABLED) return true;
    const idx = allSubKeys.indexOf(subKey);
    if (idx <= 0) return true; // first sub always unlocked
    const p = get().progress[babId];
    if (!p) return false;
    const prevKey = allSubKeys[idx - 1];
    return p.subs[prevKey]?.done ?? false;
  },

  isReflectionUnlocked: (babId, allSubKeys) => {
    if (!SEQUENTIAL_LOCK_ENABLED) return true;
    const p = get().progress[babId];
    if (!p) return false;
    return allSubKeys.every((key) => p.subs[key]?.done ?? false);
  },

  getCompletionPct: (babId, allSubKeys) => {
    const p = get().progress[babId];
    if (!p) return 0;
    const totalSubs = allSubKeys.length;
    const doneSubs = allSubKeys.filter((key) => p.subs[key]?.done ?? false).length;
    const reflectionPct = p.reflection_done ? 1 : 0;
    return totalSubs + 1 > 0 ? Math.round(((doneSubs + reflectionPct) / (totalSubs + 1)) * 100) : 0;
  },

  getMastery: () => {
    const { progress } = get();
    let totalCorrect = 0;
    let totalQs = 0;
    Object.values(progress).forEach((p) => {
      totalCorrect += p.correct;
      totalQs += p.total;
    });
    if (totalQs <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((totalCorrect / totalQs) * 100)));
  },

  getTotalQuizzes: () => {
    return Object.values(get().progress).reduce((s, p) => s + p.quizzes, 0);
  },

  getTotalCorrect: () => {
    return Object.values(get().progress).reduce((s, p) => s + p.correct, 0);
  },
}));

// Load progress from API based on current user
let _progressLoadToken = 0; // monotonically increasing — newer requests invalidate older ones
export async function loadUserProgress(email: string) {
  if (!email) {
    useProgressStore.setState({ progress: {}, _hydrated: true });
    return;
  }

  const myToken = ++_progressLoadToken; // capture THIS request's token

  try {
    const res = await fetch(`/api/progress?email=${encodeURIComponent(email)}`, {
      cache: "no-store",
    });
    if (myToken !== _progressLoadToken) {
      // a newer loadUserProgress call started while we were fetching — abandon this update
      return;
    }
    const data = await res.json();
    const rawProgress = data.progress || {};
    const sanitized: Record<string, BabProgress> = {};
    for (const [babId, p] of Object.entries(rawProgress) as [string, any][]) {
      const subsRaw = p?.subs || {};
      const sanitizedSubs: Record<string, SubProgress> = {};
      let babTotal = 0;
      let babCorrect = 0;
      for (const [sk, s] of Object.entries(subsRaw) as [string, any][]) {
        const score = Math.max(0, Math.min(100, Number(s?.score) || 0));
        const questions = Math.max(1, Number(s?.questions) || 5);
        const attempts = Math.max(0, Number(s?.attempts) || 0);
        const done = !!s?.done;
        // Hanya hitung sub yang benar-benar pernah dikerjakan
        if (attempts > 0 || done) {
          sanitizedSubs[sk] = { done, score, attempts, questions };
          babTotal += questions;
          babCorrect += Math.round((score / 100) * questions);
        }
      }
      const reflection_done = !!p?.reflection_done;
      const reflection_score = Math.max(0, Math.min(100, Number(p?.reflection_score) || 0));
      const reflection_questions = Math.max(1, Number(p?.reflection_questions) || 5);
      // Pilihan jawaban refleksi (dipakai mode review) — server dulu, fallback localStorage
      const serverAnswers = sanitizeAnswers(p?.reflection_answers);
      const reflection_answers =
        Object.keys(serverAnswers).length > 0
          ? serverAnswers
          : readReflectionAnswersLS(email, babId);
      if (reflection_done) {
        babTotal += reflection_questions;
        babCorrect += Math.round((reflection_score / 100) * reflection_questions);
      }
      const quizCount = Object.keys(sanitizedSubs).length + (reflection_done ? 1 : 0);
      if (quizCount === 0 && babTotal === 0) continue; // skip bab tanpa data
      sanitized[babId] = {
        quizzes: quizCount,
        correct: babCorrect,
        total: babTotal,
        subs: sanitizedSubs,
        reflection_done,
        reflection_score,
        reflection_questions,
        reflection_answers,
        completion_pct: Math.max(0, Math.min(100, Number(p?.completion_pct) || 0)),
      };
    }
    useProgressStore.setState({
      progress: sanitized,
      _hydrated: true,
    });
  } catch (e) {
    if (myToken !== _progressLoadToken) return;
    console.warn("[BioLearn] Failed to load progress from API:", e);
    useProgressStore.setState({ progress: {}, _hydrated: true });
  }
}

// Reset progress
export function resetProgress() {
  useProgressStore.setState({ progress: {}, _hydrated: true });
}

// Hydrate from localStorage AFTER mount based on current user
export function useProgressHydration() {
  useEffect(() => {
    let cancelled = false;
    const email = getCurrentEmail();
    loadUserProgress(email);
    return () => {
      cancelled = true;
      // bump token so any in-flight loadUserProgress from this effect aborts its setState
      _progressLoadToken++;
    };
  }, []);
}

// Hook: returns true when store is fully hydrated
export function useProgressReady() {
  return useProgressStore((s) => s._hydrated);
}
