"use client";

class BioQuizzAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmEl: HTMLAudioElement | null = null;
  private customUrl: string | null = null;
  private sfxEnabled = true;
  private bgmEnabled = false;

  private ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setSfxEnabled(v: boolean) {
    this.sfxEnabled = v;
  }

  setBgmEnabled(v: boolean) {
    this.bgmEnabled = v;
    if (v) {
      this.playBgm();
    } else {
      this.pauseBgm();
    }
  }

  setCustomBgmFile(file: File) {
    if (this.customUrl) URL.revokeObjectURL(this.customUrl);
    this.customUrl = URL.createObjectURL(file);
    if (this.bgmEl) {
      this.bgmEl.src = this.customUrl;
      if (this.bgmEnabled) this.playBgm();
    }
  }

  syncPlaybackRate(urgent: boolean) {
    if (this.bgmEl) {
      this.bgmEl.playbackRate = urgent ? 1.1 : 1.0;
    }
  }

  playBgm() {
    if (typeof window === "undefined" || !this.bgmEnabled) return;
    if (!this.bgmEl) {
      this.bgmEl = new Audio(this.customUrl || "/games/bioquizz/bgm-default.mp3");
      this.bgmEl.loop = true;
      this.bgmEl.volume = 0.28;
    }
    this.bgmEl.play().catch(() => {});
  }

  pauseBgm() {
    if (this.bgmEl) {
      this.bgmEl.pause();
    }
  }

  destroy() {
    this.pauseBgm();
    if (this.customUrl) {
      URL.revokeObjectURL(this.customUrl);
      this.customUrl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private playTone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  sfxCorrect() {
    this.playTone(523.25, 0.1, "triangle", 0.22, 0);
    this.playTone(659.25, 0.12, "triangle", 0.22, 0.07);
    this.playTone(783.99, 0.18, "triangle", 0.24, 0.14);
  }

  sfxWrong() {
    this.playTone(220, 0.14, "sawtooth", 0.14, 0);
    this.playTone(175, 0.22, "sawtooth", 0.14, 0.11);
  }

  sfxWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, i === notes.length - 1 ? 0.35 : 0.14, "triangle", 0.25, i * 0.11);
    });
  }

  sfxClick() {
    this.playTone(440, 0.05, "sine", 0.12, 0);
  }
}

export const bioQuizzAudio = new BioQuizzAudioEngine();
