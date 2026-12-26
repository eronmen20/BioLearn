"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Gamepad2,
  Volume2,
  VolumeX,
  Music,
  Upload,
  Maximize2,
  Minimize2,
  Trophy,
  Users,
  User,
  Clock,
  Target,
  Play,
  ArrowLeft,
  BookOpen,
  Layers,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  Eye,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { useLangStore } from "@/lib/lang-store";
import { BAB } from "@/lib/bab-data";
import { useBabArchiveIds, ALWAYS_VISIBLE_BABS } from "@/store/use-bab-archive";
import {
  BIOQUIZZ_ARENAS,
  BioQuizzArenaId,
  BioQuizzCharId,
  BioQuizzMode,
  BioQuizzPlayQuestion,
  BioQuizzSet,
  BioQuizzSourceKind,
  BUILTIN_TRANSPOR_PASIF_SET,
  CLIMB_SPRITES,
  LocalCustomQuestion,
  PINANG_PRIZES,
} from "@/lib/bioquizz-data";
import { ArenaAnimState, ArenaCanvas } from "@/components/bioquizz/arena-canvas";
import { bioQuizzAudio } from "@/components/bioquizz/audio-engine";
import {
  CustomQuestionsModal,
  loadLocalCustomQuestions,
} from "@/components/bioquizz/custom-questions-modal";

function shuffleArray<T>(arr: T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createFxDrops(team: number, isCorrect: boolean) {
  return Array.from({ length: 8 }, () => ({
    team,
    vx: (Math.random() - 0.5) * (isCorrect ? 90 : 70),
    vy: isCorrect ? 20 + Math.random() * 50 : -20 + Math.random() * 40,
    life: 1.0,
    xOff: (Math.random() - 0.5) * (isCorrect ? 18 : 16),
    yOff: 0,
  }));
}

interface HistoryEntry {
  team: string;
  question: string;
  correctAnswer: string;
  isCorrect: boolean;
}

interface ActiveTeamQuestion {
  item: BioQuizzPlayQuestion;
  shuffledOpts: { text: string; origIndex: number }[];
  selectedIdx: number | null;
  verifiedCorrectOrigIdx: number | null;
  verifiedCorrectText: string | null;
  isCorrect: boolean | null;
}

export function BioQuizzView() {
  const { lang, t } = useLangStore();
  const { archivedIds, loaded: archiveLoaded } = useBabArchiveIds();

  // Audio & Fullscreen
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [sfxOn, setSfxOn] = useState(true);
  const [bgmOn, setBgmOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Question Sources
  const [sourceKind, setSourceKind] = useState<BioQuizzSourceKind>("bioquizz_set");
  const [sets, setSets] = useState<BioQuizzSet[]>([BUILTIN_TRANSPOR_PASIF_SET]);
  const [selectedSetSlug, setSelectedSetSlug] = useState<string>(BUILTIN_TRANSPOR_PASIF_SET.slug);

  const visibleBabs = BAB.filter((b) => {
    if (!archiveLoaded) return ALWAYS_VISIBLE_BABS.includes(b.id);
    return !archivedIds.has(b.id);
  });
  const [selectedBabId, setSelectedBabId] = useState<string>(ALWAYS_VISIBLE_BABS[0] || "bakteri");
  const [selectedSubKey, setSelectedSubKey] = useState<string>("all");

  const [localQuestions, setLocalQuestions] = useState<LocalCustomQuestion[]>(() => loadLocalCustomQuestions());
  const [customModalOpen, setCustomModalOpen] = useState(false);

  // Setup Modal
  const [setupOpen, setSetupOpen] = useState(false);
  const [arena, setArena] = useState<BioQuizzArenaId>("pinang");
  const [mode, setMode] = useState<BioQuizzMode>("duel");
  const [targetScore, setTargetScore] = useState<number>(8);
  const [timerLimit, setTimerLimit] = useState<number>(180);
  const [teamNames, setTeamNames] = useState<[string, string]>(["Tim Alpha", "Tim Beta"]);
  const [activeTeamNames, setActiveTeamNames] = useState<[string, string]>(["Tim Alpha", "Tim Beta"]);
  const [teamChars, setTeamChars] = useState<[BioQuizzCharId, BioQuizzCharId]>(["putra", "putri"]);
  const [loadingDeck, setLoadingDeck] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Gameplay State
  const [screen, setScreen] = useState<"menu" | "game">("menu");
  const [masterDeck, setMasterDeck] = useState<BioQuizzPlayQuestion[]>([]);
  const decksRef = useRef<[BioQuizzPlayQuestion[], BioQuizzPlayQuestion[]]>([[], []]);
  const qIndexRef = useRef<[number, number]>([0, 0]);
  const lockedRef = useRef<[boolean, boolean]>([false, false]);

  const [teamQ, setTeamQ] = useState<[ActiveTeamQuestion | null, ActiveTeamQuestion | null]>([null, null]);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [attempts, setAttempts] = useState<[number, number]>([0, 0]);
  const [corrects, setCorrects] = useState<[number, number]>([0, 0]);
  const [ropePos, setRopePos] = useState(0);
  const [timeLeft, setTimeLeft] = useState(180);
  const [finished, setFinished] = useState(false);
  const [awaitingPrize, setAwaitingPrize] = useState(false);
  const [winnerIdx, setWinnerIdx] = useState<number>(0);
  const [isTimeUpWin, setIsTimeUpWin] = useState(false);
  const [wonPrize, setWonPrize] = useState<(typeof PINANG_PRIZES)[number] | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

  const animRef = useRef<ArenaAnimState>({
    arena: "pinang",
    mode: "duel",
    target: 8,
    scores: [0, 0],
    teamNames: ["Tim Alpha", "Tim Beta"],
    teamChars: ["putra", "putri"],
    ropePos: 0,
    animPos: [0, 0],
    climbStartPos: [0, 0],
    climbTargetPos: [0, 0],
    climbProgress: [1, 1],
    slipProgress: [1, 1],
    bounceT: [0, 0],
    animRope: 0,
    floatingTexts: [],
    fxDrops: [],
  });

  // Load sets
  useEffect(() => {
    fetch("/api/bioquizz", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.sets) && d.sets.length > 0) {
          setSets(d.sets);
          setSelectedSetSlug(d.sets[0].slug);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      bioQuizzAudio.destroy();
    };
  }, []);

  const toggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    bioQuizzAudio.setSfxEnabled(next);
    if (next) bioQuizzAudio.sfxClick();
  };

  const toggleBgm = () => {
    const next = !bgmOn;
    setBgmOn(next);
    bioQuizzAudio.setBgmEnabled(next);
  };

  const toggleFullscreen = () => {
    const el = rootRef.current || document.documentElement;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Timer effect
  useEffect(() => {
    if (screen !== "game" || finished || awaitingPrize || timerLimit <= 0) return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          setFinished(true);
          setIsTimeUpWin(true);
          setWinnerIdx(() => {
            const [s0, s1] = animRef.current.scores;
            if (mode === "solo") return 0;
            if (s0 === s1) return -1;
            return s0 > s1 ? 0 : 1;
          });
          bioQuizzAudio.sfxWin();
          setShowWinnerModal(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [screen, finished, awaitingPrize, timerLimit, mode]);

  const buildNextQuestionForTeam = useCallback(
    (teamIdx: number, pool: BioQuizzPlayQuestion[]): ActiveTeamQuestion | null => {
      if (pool.length === 0) return null;
      if (qIndexRef.current[teamIdx] >= decksRef.current[teamIdx].length) {
        decksRef.current[teamIdx] = shuffleArray(pool);
        qIndexRef.current[teamIdx] = 0;
      }
      const item = decksRef.current[teamIdx][qIndexRef.current[teamIdx]];
      qIndexRef.current[teamIdx] += 1;
      const rawOpts = lang === "en" && item.options_en.length > 0 ? item.options_en : item.options_id;
      const shuffledOpts = shuffleArray(rawOpts);
      return {
        item,
        shuffledOpts,
        selectedIdx: null,
        verifiedCorrectOrigIdx: null,
        verifiedCorrectText: null,
        isCorrect: null,
      };
    },
    [lang]
  );

  const fetchAndStartGame = async () => {
    setLoadError("");
    setLoadingDeck(true);
    try {
      let pool: BioQuizzPlayQuestion[] = [];

      if (sourceKind === "bioquizz_set") {
        const res = await fetch(`/api/bioquizz?slug=${encodeURIComponent(selectedSetSlug)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
          throw new Error(data.error || "Paket soal kosong.");
        }
        pool = data.questions.map(
          (q: {
            id: number;
            question_id: string;
            question_en?: string;
            options_id: string[];
            options_en?: string[];
            localCorrectText?: string;
          }, idx: number) => ({
            uid: `bq-${q.id}-${idx}`,
            dbId: q.id,
            source: "bioquizz_set" as const,
            question_id: q.question_id,
            question_en: q.question_en || q.question_id,
            options_id: (q.options_id || []).map((text, i) => ({ text, origIndex: i })),
            options_en: (q.options_en || q.options_id || []).map((text, i) => ({ text, origIndex: i })),
            localCorrectText: q.localCorrectText,
          })
        );
      } else if (sourceKind === "bab_quiz") {
        const qs =
          selectedSubKey && selectedSubKey !== "all"
            ? `&sub_bab_key=${encodeURIComponent(selectedSubKey)}`
            : "";
        const res = await fetch(`/api/quiz?bab_id=${encodeURIComponent(selectedBabId)}${qs}`, {
          cache: "no-store",
        });
        const data = await res.json();
        const rows = Array.isArray(data.quiz) ? data.quiz : [];
        if (!res.ok || rows.length === 0) {
          throw new Error(
            lang === "en"
              ? "No quiz questions found for this chapter/sub-topic yet."
              : "Belum ada soal kuis di Bab/Sub-bab ini."
          );
        }
        pool = rows.map(
          (q: {
            id: number;
            question_id: string;
            question_en?: string;
            options_id?: string[];
            options_en?: string[];
            question_type?: string;
          }) => {
            const optsId =
              q.question_type === "true_false" && (!q.options_id || q.options_id.filter(Boolean).length < 2)
                ? ["Benar", "Salah"]
                : q.options_id || [];
            const optsEn =
              q.question_type === "true_false" && (!q.options_en || q.options_en.filter(Boolean).length < 2)
                ? ["True", "False"]
                : q.options_en || optsId;
            return {
              uid: `sub-${q.id}`,
              dbId: q.id,
              source: "bab_quiz" as const,
              question_id: q.question_id,
              question_en: q.question_en || q.question_id,
              options_id: optsId.map((text, i) => ({ text, origIndex: i })).filter((o) => o.text.trim()),
              options_en: optsEn.map((text, i) => ({ text, origIndex: i })).filter((o) => o.text.trim()),
            };
          }
        );
      } else {
        const list = localQuestions.length > 0 ? localQuestions : loadLocalCustomQuestions();
        if (list.length === 0) {
          throw new Error(lang === "en" ? "Custom question list is empty." : "Daftar soal custom masih kosong.");
        }
        pool = list.map((q, idx) => ({
          uid: `loc-${idx}`,
          source: "custom_local" as const,
          question_id: q.q,
          question_en: q.q,
          options_id: [q.correct, ...q.distractors].map((text, i) => ({ text, origIndex: i })),
          options_en: [q.correct, ...q.distractors].map((text, i) => ({ text, origIndex: i })),
          localCorrectText: q.correct,
        }));
      }

      const finalNames: [string, string] = [
        teamNames[0].trim() || (mode === "solo" ? "Kelas BioLearn" : "Tim Alpha"),
        teamNames[1].trim() || "Tim Beta",
      ];
      setActiveTeamNames(finalNames);

      setMasterDeck(pool);
      decksRef.current = [shuffleArray(pool), shuffleArray(pool)];
      qIndexRef.current = [0, 0];
      lockedRef.current = [false, false];

      setScores([0, 0]);
      setAttempts([0, 0]);
      setCorrects([0, 0]);
      setRopePos(0);
      setTimeLeft(timerLimit);
      setFinished(false);
      setAwaitingPrize(false);
      setWonPrize(null);
      setIsTimeUpWin(false);
      setHistory([]);
      setShowWinnerModal(false);
      setShowReviewModal(false);

      animRef.current = {
        arena,
        mode,
        target: targetScore,
        scores: [0, 0],
        teamNames: finalNames,
        teamChars,
        ropePos: 0,
        animPos: [0, 0],
        climbStartPos: [0, 0],
        climbTargetPos: [0, 0],
        climbProgress: [1, 1],
        slipProgress: [1, 1],
        bounceT: [0, 0],
        animRope: 0,
        floatingTexts: [],
        fxDrops: [],
      };

      const q0 = buildNextQuestionForTeam(0, pool);
      const q1 = mode === "duel" ? buildNextQuestionForTeam(1, pool) : null;
      setTeamQ([q0, q1]);

      setSetupOpen(false);
      setScreen("game");
      bioQuizzAudio.syncPlaybackRate(false);
      if (bgmOn) bioQuizzAudio.playBgm();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Gagal memuat soal.");
    } finally {
      setLoadingDeck(false);
    }
  };

  const handleAnswer = async (teamIdx: 0 | 1, optIdx: number) => {
    const active = teamQ[teamIdx];
    if (!active || lockedRef.current[teamIdx] || finished || awaitingPrize) return;
    lockedRef.current[teamIdx] = true;

    const chosen = active.shuffledOpts[optIdx];
    let isCorrect = false;
    let correctText = "";
    let correctOrigIdx: number | null = null;

    try {
      if (active.item.source === "bab_quiz" && active.item.dbId) {
        const res = await fetch("/api/quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify_one",
            question_id: active.item.dbId,
            selected: chosen.origIndex,
          }),
        });
        const d = await res.json();
        isCorrect = Boolean(d.is_correct);
        correctOrigIdx = typeof d.correct_answer === "number" ? d.correct_answer : null;
        const matched = active.shuffledOpts.find((o) => o.origIndex === correctOrigIdx);
        correctText = matched?.text || chosen.text;
      } else if (active.item.source === "bioquizz_set" && active.item.dbId && active.item.dbId > 0) {
        const res = await fetch("/api/bioquizz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "verify_one",
            question_id: active.item.dbId,
            selected_text: chosen.text,
          }),
        });
        const d = await res.json();
        isCorrect = Boolean(d.is_correct);
        correctText = (lang === "en" ? d.correct_answer_en : d.correct_answer_id) || d.correct_answer_id || "";
      } else {
        correctText = active.item.localCorrectText || "";
        isCorrect = chosen.text.trim() === correctText.trim();
      }
    } catch {
      // Fallback safe
      isCorrect = false;
    }

    const qText = lang === "en" ? active.item.question_en : active.item.question_id;
    const teamLabel = mode === "solo" ? (lang === "en" ? "Solo" : "Klasikal") : animRef.current.teamNames[teamIdx];

    setHistory((prev) => [
      ...prev,
      { team: teamLabel, question: qText, correctAnswer: correctText, isCorrect },
    ]);

    setTeamQ((prev) => {
      const next: [ActiveTeamQuestion | null, ActiveTeamQuestion | null] = [...prev];
      if (next[teamIdx]) {
        next[teamIdx] = {
          ...next[teamIdx]!,
          selectedIdx: optIdx,
          isCorrect,
          verifiedCorrectOrigIdx: correctOrigIdx,
          verifiedCorrectText: correctText,
        };
      }
      return next;
    });

    const nextAttempts: [number, number] = [...attempts];
    nextAttempts[teamIdx] += 1;
    setAttempts(nextAttempts);

    const nextScores: [number, number] = [...scores];
    const nextCorrects: [number, number] = [...corrects];
    let nextRope = ropePos;

    if (isCorrect) {
      nextScores[teamIdx] += 1;
      nextCorrects[teamIdx] += 1;
      setScores(nextScores);
      setCorrects(nextCorrects);

      animRef.current.scores = nextScores;
      animRef.current.bounceT[teamIdx] = 1;
      animRef.current.climbStartPos[teamIdx] = animRef.current.animPos[teamIdx];
      animRef.current.climbTargetPos[teamIdx] = Math.min(1, nextScores[teamIdx] / Math.max(1, targetScore));
      animRef.current.climbProgress[teamIdx] = 0;
      animRef.current.floatingTexts.push({
        team: teamIdx,
        text: lang === "en" ? "+1 Up!" : "+1 Naik!",
        life: 1.0,
        color: "#10b981",
      });
      animRef.current.fxDrops.push(...createFxDrops(teamIdx, true));
      if (arena === "tambang") {
        nextRope += teamIdx === 0 ? -1 : 1;
        setRopePos(nextRope);
        animRef.current.ropePos = nextRope;
      }
      bioQuizzAudio.sfxCorrect();
    } else {
      animRef.current.slipProgress[teamIdx] = 0;
      animRef.current.fxDrops.push(...createFxDrops(teamIdx, false));
      bioQuizzAudio.sfxWrong();
    }

    const maxScore = Math.max(nextScores[0], nextScores[1]);
    const urgent =
      mode === "duel" && arena === "tambang"
        ? targetScore - Math.abs(nextRope) <= 2
        : targetScore - maxScore <= 2;
    bioQuizzAudio.syncPlaybackRate(urgent);

    const delay = isCorrect ? 650 : 1050;
    setTimeout(() => {
      if (mode === "solo") {
        if (nextAttempts[0] >= targetScore) {
          if (arena === "pinang") {
            setWinnerIdx(0);
            setAwaitingPrize(true);
            bioQuizzAudio.sfxWin();
          } else {
            setFinished(true);
            setWinnerIdx(0);
            bioQuizzAudio.sfxWin();
            setShowWinnerModal(true);
          }
          return;
        }
      } else {
        if (arena === "tambang" && Math.abs(nextRope) >= targetScore) {
          setFinished(true);
          setWinnerIdx(nextRope < 0 ? 0 : 1);
          bioQuizzAudio.sfxWin();
          setShowWinnerModal(true);
          return;
        }
        if (arena !== "tambang" && nextScores[teamIdx] >= targetScore) {
          if (arena === "pinang") {
            setWinnerIdx(teamIdx);
            setAwaitingPrize(true);
            bioQuizzAudio.sfxWin();
          } else {
            setFinished(true);
            setWinnerIdx(teamIdx);
            bioQuizzAudio.sfxWin();
            setShowWinnerModal(true);
          }
          return;
        }
      }

      lockedRef.current[teamIdx] = false;
      const nextQ = buildNextQuestionForTeam(teamIdx, masterDeck);
      setTeamQ((prev) => {
        const next: [ActiveTeamQuestion | null, ActiveTeamQuestion | null] = [...prev];
        next[teamIdx] = nextQ;
        return next;
      });
    }, delay);
  };

  const handlePickPrize = (prize: (typeof PINANG_PRIZES)[number]) => {
    setWonPrize(prize);
    setAwaitingPrize(false);
    setFinished(true);
    setShowWinnerModal(true);
  };

  const formatTime = (sec: number) => {
    if (timerLimit <= 0) return "∞";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const selectedBabObj = BAB.find((b) => b.id === selectedBabId);

  return (
    <div ref={rootRef} className="animate-fade-in-up space-y-6">
      {screen === "menu" ? (
        <>
          {/* Minimalist Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-accent-2 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-ink leading-tight">
                  BioQuizz Arena
                </h1>
                <p className="text-xs text-muted">
                  {lang === "en"
                    ? "Interactive quiz battles across 4 Nusantara arenas"
                    : "Arena kuis interaktif dari soal BioLearn, paket khusus, atau Excel"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={toggleBgm}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  bgmOn ? "bg-accent text-white border-accent" : "bg-surface text-muted border-border hover:text-ink"
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                {bgmOn ? "BGM ON" : "BGM"}
              </button>
              <label
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-surface text-muted hover:text-ink border border-border cursor-pointer"
                title={lang === "en" ? "Upload custom MP3" : "Ganti lagu MP3"}
              >
                <Upload className="w-3.5 h-3.5" />
                MP3
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      bioQuizzAudio.setCustomBgmFile(f);
                      setBgmOn(true);
                      bioQuizzAudio.setBgmEnabled(true);
                    }
                  }}
                />
              </label>
              <button
                type="button"
                onClick={toggleSfx}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  sfxOn ? "bg-accent/15 text-accent border-accent/30" : "bg-surface text-muted border-border"
                }`}
              >
                {sfxOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                SFX
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-surface text-muted hover:text-ink border border-border cursor-pointer"
                title="Fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Step 1: Compact Question Source Selector */}
          <div className="bg-surface border border-border rounded-2xl p-3.5 sm:p-4 shadow-card space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-muted">
                1. {lang === "en" ? "Question Source" : "Sumber Soal"}
              </span>

              {/* Segmented Pill Switcher */}
              <div className="inline-flex p-1 rounded-xl bg-bg-alt border border-border gap-1 self-start md:self-auto flex-wrap">
                <button
                  type="button"
                  onClick={() => setSourceKind("bioquizz_set")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    sourceKind === "bioquizz_set"
                      ? "bg-surface text-accent shadow-xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  {lang === "en" ? "Topic Packs" : "Paket BioQuizz"}
                </button>
                <button
                  type="button"
                  onClick={() => setSourceKind("bab_quiz")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    sourceKind === "bab_quiz"
                      ? "bg-surface text-accent shadow-xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  {lang === "en" ? "Chapter Bank" : "Bank Soal Bab"}
                </button>
                <button
                  type="button"
                  onClick={() => setSourceKind("custom_local")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    sourceKind === "custom_local"
                      ? "bg-surface text-accent shadow-xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  {lang === "en" ? "Custom / Excel" : "Custom / Excel"}
                </button>
              </div>
            </div>

            {/* Source Details */}
            {sourceKind === "bioquizz_set" && (
              <div className="flex flex-wrap gap-2">
                {sets.map((s) => {
                  const active = selectedSetSlug === s.slug;
                  return (
                    <button
                      key={s.slug}
                      type="button"
                      onClick={() => setSelectedSetSlug(s.slug)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? "bg-accent/10 border-accent text-ink ring-1 ring-accent"
                          : "bg-bg-alt border-border hover:border-accent/50 text-muted hover:text-ink"
                      }`}
                    >
                      <span className="text-xs font-extrabold text-ink">
                        {lang === "en" && s.title_en ? s.title_en : s.title_id}
                      </span>
                      {typeof s.question_count === "number" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent/15 text-accent">
                          {s.question_count} {lang === "en" ? "Q" : "soal"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {sourceKind === "bab_quiz" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={selectedBabId}
                  onChange={(e) => {
                    setSelectedBabId(e.target.value);
                    setSelectedSubKey("all");
                  }}
                  aria-label={lang === "en" ? "Select Chapter" : "Pilih Bab"}
                  className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs font-semibold text-ink focus:outline-none focus:border-accent"
                >
                  {visibleBabs.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.icon} {t(`bab.${b.id}`)}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedSubKey}
                  onChange={(e) => setSelectedSubKey(e.target.value)}
                  aria-label={lang === "en" ? "Filter Sub-topic" : "Filter Sub-bab"}
                  className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs font-semibold text-ink focus:outline-none focus:border-accent"
                >
                    <option value="all">
                      {lang === "en" ? "All Questions in Chapter" : "Semua Soal di Bab Ini"}
                    </option>
                    {selectedBabObj?.subs.map((sk) => (
                      <option key={sk} value={sk}>
                        {t(sk)}
                      </option>
                    ))}
                    <option value="is_reflection">
                      {lang === "en" ? "Reflection Quiz" : "Quiz Refleksi"}
                    </option>
                  </select>
              </div>
            )}

            {sourceKind === "custom_local" && (
              <div className="p-3 rounded-xl bg-bg-alt border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-muted">
                  {lang === "en"
                    ? `Ready with ${localQuestions.length} custom questions stored in your browser. Click "Open Editor" to edit or paste from Excel.`
                    : `Siap dimainkan dengan ${localQuestions.length} soal custom di browser ini. Klik "Buka Editor Soal" untuk edit atau paste dari Excel.`}
                </p>
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-surface border border-border hover:border-accent text-xs font-bold text-ink shrink-0 cursor-pointer"
                >
                  {lang === "en" ? "Open Editor" : "Buka Editor Soal"}
                </button>
              </div>
            )}
          </div>

          {/* Step 2: Choose Arena */}
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-extrabold text-ink">
                2. {lang === "en" ? "Choose Competition Arena" : "Pilih Arena Perlombaan"}
              </h2>
              <p className="text-xs text-muted">
                {lang === "en"
                  ? "Pick an arena below to configure Team Duel or Solo Classical mode."
                  : "Klik salah satu arena di bawah untuk mengatur Mode Duel 2 Tim atau Solo Klasikal."}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {BIOQUIZZ_ARENAS.map((a) => (
                <div
                  key={a.id}
                  onClick={() => {
                    setArena(a.id);
                    setLoadError("");
                    setSetupOpen(true);
                  }}
                  className="group bg-surface border border-border hover:border-accent rounded-2xl overflow-hidden shadow-card hover:shadow-card-hover transition-all cursor-pointer flex flex-col"
                >
                  <div className="relative h-36 bg-bg-alt overflow-hidden">
                    <img
                      src={a.thumb}
                      alt={lang === "en" ? a.nameEn : a.nameId}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {(a.badgeId || a.badgeEn) && (
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-surface/90 text-accent border border-border backdrop-blur-xs">
                        {lang === "en" ? a.badgeEn : a.badgeId}
                      </span>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-base font-extrabold text-ink">
                        {lang === "en" ? a.nameEn : a.nameId}
                      </h3>
                      <p className="text-xs text-muted mt-1 leading-relaxed">
                        {lang === "en" ? a.descEn : a.descId}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="w-full py-2.5 rounded-xl bg-accent group-hover:bg-accent-dark text-white text-xs font-extrabold transition-colors cursor-pointer"
                    >
                      {lang === "en" ? "Select Arena" : "Pilih Arena"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        /* ================= GAMEPLAY SCREEN ================= */
        <div className="space-y-4">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface border border-border rounded-2xl px-4 py-3 shadow-card">
            <button
              type="button"
              onClick={() => {
                setScreen("menu");
                bioQuizzAudio.pauseBgm();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-alt hover:bg-border/60 text-xs font-bold text-ink cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              {lang === "en" ? "Menu" : "Kembali"}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-[#6c5ce7] text-white">
                {mode === "solo" ? (lang === "en" ? "Score" : "Skor") : activeTeamNames[0]}: {scores[0]}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold border ${
                  timeLeft <= 20 && timerLimit > 0
                    ? "bg-red-light text-red border-red animate-pulse"
                    : "bg-bg-alt text-ink border-border"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {formatTime(timeLeft)}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-bg-alt text-muted border border-border">
                <Target className="w-3.5 h-3.5" />
                {mode === "solo"
                  ? `${Math.min(attempts[0] + 1, targetScore)}/${targetScore}`
                  : `${targetScore} ${lang === "en" ? "Pts" : "Poin"}`}
              </span>
              {mode === "duel" && (
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-[#f97316] text-white">
                  {activeTeamNames[1]}: {scores[1]}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleBgm}
                className={`p-2 rounded-xl border text-xs cursor-pointer ${
                  bgmOn ? "bg-accent text-white border-accent" : "bg-bg-alt text-muted border-border"
                }`}
                title="BGM"
              >
                <Music className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleSfx}
                className={`p-2 rounded-xl border text-xs cursor-pointer ${
                  sfxOn ? "bg-accent/15 text-accent border-accent/30" : "bg-bg-alt text-muted border-border"
                }`}
                title="SFX"
              >
                {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-2 rounded-xl bg-bg-alt text-muted hover:text-ink border border-border cursor-pointer"
                title="Fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Arena Canvas */}
          <ArenaCanvas
            animRef={animRef}
            arena={arena}
            mode={mode}
            teamNames={activeTeamNames}
            awaitingPrize={awaitingPrize}
            winnerName={
              mode === "solo"
                ? activeTeamNames[0]
                : activeTeamNames[winnerIdx] || ""
            }
            onPickPrize={handlePickPrize}
            lang={lang}
          />

          {/* Question Panels */}
          <div className={`grid gap-4 ${mode === "duel" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 max-w-3xl mx-auto"}`}>
            {(mode === "duel" ? ([0, 1] as const) : ([0] as const)).map((tIdx) => {
              const qState = teamQ[tIdx];
              const acc = attempts[tIdx] > 0 ? Math.round((corrects[tIdx] / attempts[tIdx]) * 100) : 0;
              const isTeam1 = tIdx === 0;
              return (
                <div
                  key={tIdx}
                  className={`bg-surface border-2 rounded-2xl p-4 sm:p-5 shadow-card flex flex-col gap-3 ${
                    isTeam1 ? "border-[#6c5ce7]/40" : "border-[#f97316]/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold text-white ${
                        isTeam1 ? "bg-[#6c5ce7]" : "bg-[#f97316]"
                      }`}
                    >
                      {mode === "solo"
                        ? lang === "en"
                          ? "Classical Mode"
                          : "Mode Klasikal"
                        : activeTeamNames[tIdx]}
                    </span>
                    <span className="text-xs font-semibold text-muted">
                      {lang === "en" ? "Q" : "Soal"}{" "}
                      {mode === "solo" ? `${Math.min(attempts[0] + 1, targetScore)}/${targetScore}` : `#${attempts[tIdx] + 1}`}{" "}
                      • {lang === "en" ? "Accuracy" : "Akurasi"}: {acc}%
                    </span>
                  </div>

                  {qState ? (
                    <>
                      <div className="p-3.5 rounded-xl bg-bg-alt border border-border text-sm sm:text-base font-bold text-ink leading-relaxed min-h-[72px] flex items-center">
                        {lang === "en" ? qState.item.question_en : qState.item.question_id}
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        {qState.shuffledOpts.map((opt, oIdx) => {
                          const letters = ["A", "B", "C", "D", "E"];
                          const answered = qState.selectedIdx !== null;
                          const isSelected = qState.selectedIdx === oIdx;
                          const isKnownCorrect =
                            answered &&
                            ((qState.verifiedCorrectOrigIdx !== null &&
                              opt.origIndex === qState.verifiedCorrectOrigIdx) ||
                              (qState.verifiedCorrectText !== null &&
                                opt.text.trim() === qState.verifiedCorrectText.trim()));

                          let btnClass =
                            "bg-bg-alt hover:bg-accent/10 border-border hover:border-accent text-ink";
                          if (answered) {
                            if (isKnownCorrect) {
                              btnClass = "bg-green-light border-green text-ink font-bold";
                            } else if (isSelected && qState.isCorrect === false) {
                              btnClass = "bg-red-light border-red text-ink";
                            } else {
                              btnClass = "bg-bg-alt/60 border-border/50 text-muted opacity-70";
                            }
                          }

                          return (
                            <button
                              key={oIdx}
                              type="button"
                              disabled={answered || finished || awaitingPrize}
                              onClick={() => handleAnswer(tIdx, oIdx)}
                              className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:cursor-default ${btnClass}`}
                            >
                              <span
                                className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                                  isKnownCorrect && answered
                                    ? "bg-green text-white"
                                    : isSelected && qState.isCorrect === false
                                    ? "bg-red text-white"
                                    : isTeam1
                                    ? "bg-[#6c5ce7]/15 text-[#6c5ce7]"
                                    : "bg-[#f97316]/15 text-[#f97316]"
                                }`}
                              >
                                {letters[oIdx] || oIdx + 1}
                              </span>
                              <span className="flex-1">{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="py-10 text-center text-xs text-muted">Memuat soal...</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= SETUP MODAL ================= */}
      {setupOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-2xl w-full max-w-lg p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-ink">
                {lang === "en" ? "Match Setup" : "Pengaturan Pertandingan"} —{" "}
                <span className="text-accent">
                  {BIOQUIZZ_ARENAS.find((a) => a.id === arena)?.[lang === "en" ? "nameEn" : "nameId"]}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setSetupOpen(false)}
                className="text-xs font-bold text-muted hover:text-ink cursor-pointer"
              >
                ✕
              </button>
            </div>

            {loadError && (
              <div className="p-3 rounded-xl bg-red-light text-red text-xs font-semibold">{loadError}</div>
            )}

            {/* Mode */}
            <div>
              <label className="block text-xs font-bold text-muted mb-1.5">
                {lang === "en" ? "Game Mode" : "Mode Bermain"}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("duel")}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    mode === "duel"
                      ? "bg-accent text-white border-accent"
                      : "bg-bg-alt text-muted border-border hover:text-ink"
                  }`}
                >
                  <Users className="w-4 h-4" />
                  {lang === "en" ? "2-Team Duel" : "Duel 2 Tim"}
                </button>
                <button
                  type="button"
                  onClick={() => setMode("solo")}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    mode === "solo"
                      ? "bg-accent text-white border-accent"
                      : "bg-bg-alt text-muted border-border hover:text-ink"
                  }`}
                >
                  <User className="w-4 h-4" />
                  {lang === "en" ? "Solo / Classical" : "Solo / Klasikal"}
                </button>
              </div>
            </div>

            {/* Team Names */}
            <div className={`grid gap-2.5 ${mode === "duel" ? "grid-cols-2" : "grid-cols-1"}`}>
              <div>
                <label className="block text-xs font-bold text-muted mb-1">
                  {mode === "solo" ? (lang === "en" ? "Player / Class Name" : "Nama Pemain / Kelas") : lang === "en" ? "Team 1 Name" : "Nama Tim 1"}
                </label>
                <input
                  type="text"
                  value={teamNames[0]}
                  onChange={(e) => setTeamNames([e.target.value, teamNames[1]])}
                  className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs font-semibold text-ink focus:outline-none focus:border-accent"
                />
              </div>
              {mode === "duel" && (
                <div>
                  <label className="block text-xs font-bold text-muted mb-1">
                    {lang === "en" ? "Team 2 Name" : "Nama Tim 2"}
                  </label>
                  <input
                    type="text"
                    value={teamNames[1]}
                    onChange={(e) => setTeamNames([teamNames[0], e.target.value])}
                    className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs font-semibold text-ink focus:outline-none focus:border-accent"
                  />
                </div>
              )}
            </div>

            {/* Character selection for Panjat Pinang */}
            {arena === "pinang" && (
              <div className={`grid gap-2.5 ${mode === "duel" ? "grid-cols-2" : "grid-cols-1"}`}>
                {(mode === "duel" ? ([0, 1] as const) : ([0] as const)).map((idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-bg-alt border border-border">
                    <div className="text-[11px] font-bold text-muted mb-1.5">
                      {lang === "en" ? `Climber ${idx + 1}` : `Karakter ${mode === "solo" ? "" : `Tim ${idx + 1}`}`}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["putra", "putri"] as BioQuizzCharId[]).map((ck) => (
                        <button
                          key={ck}
                          type="button"
                          onClick={() => {
                            const next: [BioQuizzCharId, BioQuizzCharId] = [...teamChars];
                            next[idx] = ck;
                            setTeamChars(next);
                          }}
                          className={`flex flex-col items-center p-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            teamChars[idx] === ck
                              ? "border-accent bg-accent/15 text-accent"
                              : "border-transparent bg-surface text-muted"
                          }`}
                        >
                          <img src={CLIMB_SPRITES[ck].previewSrc} alt={ck} className="w-8 h-8 object-contain" />
                          {lang === "en" ? CLIMB_SPRITES[ck].labelEn : CLIMB_SPRITES[ck].labelId}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Target & Timer */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-muted mb-1">
                  {mode === "solo"
                    ? lang === "en"
                      ? "Total Questions"
                      : "Jumlah Soal"
                    : lang === "en"
                    ? "Target Points"
                    : "Target Poin"}
                </label>
                <select
                  value={targetScore}
                  onChange={(e) => setTargetScore(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs font-semibold text-ink"
                >
                  {[5, 8, 10, 12, 15].map((n) => (
                    <option key={n} value={n}>
                      {n} {mode === "solo" ? (lang === "en" ? "Questions" : "Soal") : lang === "en" ? "Points" : "Poin"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-muted mb-1">
                  {lang === "en" ? "Timer" : "Batas Waktu"}
                </label>
                <select
                  value={timerLimit}
                  onChange={(e) => setTimerLimit(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border text-xs font-semibold text-ink"
                >
                  <option value={120}>2 {lang === "en" ? "Minutes" : "Menit"}</option>
                  <option value={180}>3 {lang === "en" ? "Minutes" : "Menit"}</option>
                  <option value={300}>5 {lang === "en" ? "Minutes" : "Menit"}</option>
                  <option value={0}>{lang === "en" ? "No Limit" : "Tanpa Batas"}</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSetupOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-muted hover:text-ink bg-bg-alt cursor-pointer"
              >
                {lang === "en" ? "Cancel" : "Batal"}
              </button>
              <button
                type="button"
                disabled={loadingDeck}
                onClick={fetchAndStartGame}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-dark text-white text-xs font-extrabold shadow cursor-pointer disabled:opacity-60"
              >
                {loadingDeck ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {lang === "en" ? "Start Game!" : "Mulai Lomba!"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= WINNER MODAL ================= */}
      {showWinnerModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-2xl w-full max-w-md p-6 text-center shadow-2xl space-y-4 animate-fade-in-up">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-yellow/15 text-yellow flex items-center justify-center">
              <Trophy className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-ink">
                {winnerIdx === -1
                  ? lang === "en"
                    ? "It's a Draw!"
                    : "Hasil Seri!"
                  : mode === "solo"
                  ? lang === "en"
                    ? "Session Complete!"
                    : "Sesi Selesai!"
                  : `🎉 ${activeTeamNames[winnerIdx]} ${lang === "en" ? "Wins!" : "Menang!"}`}
              </h3>
              <p className="text-xs text-muted mt-1">
                {isTimeUpWin
                  ? lang === "en"
                    ? "Time is up!"
                    : "Waktu habis!"
                  : lang === "en"
                  ? "Target reached!"
                  : "Target tercapai!"}
              </p>
            </div>

            {wonPrize && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent/10 border border-accent/30 text-xs font-bold text-ink">
                <span className="text-xl">{wonPrize.icon}</span>
                <span>
                  {lang === "en" ? "Prize:" : "Hadiah:"}{" "}
                  <strong>{lang === "en" ? wonPrize.nameEn : wonPrize.nameId}</strong>
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 text-left bg-bg-alt border border-border rounded-xl p-3.5 text-xs">
              <div className="flex justify-between font-bold text-ink">
                <span>{activeTeamNames[0]}</span>
                <span>
                  {scores[0]} {lang === "en" ? "pts" : "poin"} (
                  {attempts[0] > 0 ? Math.round((corrects[0] / attempts[0]) * 100) : 0}%)
                </span>
              </div>
              {mode === "duel" && (
                <div className="flex justify-between font-bold text-ink">
                  <span>{activeTeamNames[1]}</span>
                  <span>
                    {scores[1]} {lang === "en" ? "pts" : "poin"} (
                    {attempts[1] > 0 ? Math.round((corrects[1] / attempts[1]) * 100) : 0}%)
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowReviewModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-alt border border-border text-xs font-bold text-ink hover:border-accent cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                {lang === "en" ? "Review Answers" : "Review Soal"}
              </button>
              <button
                type="button"
                onClick={fetchAndStartGame}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold hover:bg-accent-dark cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {lang === "en" ? "Play Again" : "Main Lagi"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowWinnerModal(false);
                  setScreen("menu");
                  bioQuizzAudio.pauseBgm();
                }}
                className="px-4 py-2 rounded-xl bg-bg-alt text-xs font-bold text-muted hover:text-ink cursor-pointer"
              >
                {lang === "en" ? "Back to Menu" : "Ke Menu"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= REVIEW MODAL ================= */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-2xl w-full max-w-2xl max-h-[82vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h3 className="text-base font-extrabold text-ink">
                {lang === "en" ? "Session Answer Review" : "Review Jawaban Sesi Ini"} ({history.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="text-xs font-bold text-muted hover:text-ink cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {history.map((h, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-bg-alt border border-border space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-accent">{h.team}</span>
                    {h.isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-green">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {lang === "en" ? "Correct" : "Benar"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red">
                        <XCircle className="w-3.5 h-3.5" /> {lang === "en" ? "Wrong" : "Salah"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-ink">{h.question}</p>
                  {h.correctAnswer && (
                    <p className="text-[11px] text-green font-semibold">
                      {lang === "en" ? "Answer:" : "Jawaban:"} {h.correctAnswer}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= CUSTOM QUESTIONS MODAL ================= */}
      {customModalOpen && (
        <CustomQuestionsModal
          onClose={() => setCustomModalOpen(false)}
          questions={localQuestions}
          onSave={setLocalQuestions}
          lang={lang}
        />
      )}
    </div>
  );
}
