"use client";

import { useEffect, useRef } from "react";
import {
  BioQuizzArenaId,
  BioQuizzCharId,
  BioQuizzMode,
  CLIMB_SPRITES,
  PINANG_PRIZES,
} from "@/lib/bioquizz-data";

export interface FloatingText {
  team: number;
  text: string;
  life: number;
  color: string;
}

export interface FxDrop {
  team: number;
  vx: number;
  vy: number;
  life: number;
  xOff: number;
  yOff: number;
}

export interface ArenaAnimState {
  arena: BioQuizzArenaId;
  mode: BioQuizzMode;
  target: number;
  scores: [number, number];
  teamNames: [string, string];
  teamChars: [BioQuizzCharId, BioQuizzCharId];
  ropePos: number;
  animPos: [number, number];
  climbStartPos: [number, number];
  climbTargetPos: [number, number];
  climbProgress: [number, number];
  slipProgress: [number, number];
  bounceT: [number, number];
  animRope: number;
  floatingTexts: FloatingText[];
  fxDrops: FxDrop[];
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function ArenaCanvas({
  animRef,
  arena,
  mode,
  teamNames,
  awaitingPrize,
  winnerName,
  onPickPrize,
  lang,
}: {
  animRef: React.MutableRefObject<ArenaAnimState>;
  arena: BioQuizzArenaId;
  mode: BioQuizzMode;
  teamNames: [string, string];
  awaitingPrize: boolean;
  winnerName: string;
  onPickPrize: (prize: (typeof PINANG_PRIZES)[number]) => void;
  lang: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const climbImgsRef = useRef<Partial<Record<BioQuizzCharId, HTMLImageElement>>>({});

  useEffect(() => {
    (["putra", "putri"] as BioQuizzCharId[]).forEach((key) => {
      const img = new Image();
      img.src = CLIMB_SPRITES[key].src;
      climbImgsRef.current[key] = img;
    });
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    let simTime = 0;

    const drawCartoonPerson = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      shirtColor: string,
      pose: "climb" | "row" | "pull",
      flip = false
    ) => {
      ctx.save();
      ctx.translate(x, y);
      if (flip) ctx.scale(-1, 1);

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      if (pose === "climb") {
        ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(-10, 22); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(5, 10); ctx.lineTo(10, 22); ctx.stroke();
      } else if (pose === "pull") {
        ctx.beginPath(); ctx.moveTo(-4, 12); ctx.lineTo(-12, 26); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(4, 12); ctx.lineTo(8, 26); ctx.stroke();
      }

      ctx.fillStyle = shirtColor;
      ctx.beginPath();
      ctx.roundRect(-10, -8, 20, 22, 6);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 4.5;
      if (pose === "climb") {
        ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-4, -18); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(4, -18); ctx.stroke();
      } else if (pose === "row") {
        ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(14, 4); ctx.stroke();
      } else if (pose === "pull") {
        ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(18, 2); ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(0, -18, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#fde68a";
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(0, -21, 11, Math.PI, Math.PI * 2);
      ctx.fill();

      // BioLearn violet-teal headband
      ctx.fillStyle = "#6c5ce7";
      ctx.fillRect(-11, -24, 22, 3.5);
      ctx.fillStyle = "#00cec9";
      ctx.fillRect(-11, -20.5, 22, 2.5);

      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(-3.5, -16, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3.5, -16, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -14, 3.5, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.restore();
    };

    const drawBunting = (ctx: CanvasRenderingContext2D, w: number, yTop: number) => {
      const count = Math.floor(w / 28);
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count);
        const x = t * w;
        const y = yTop + Math.sin(t * Math.PI) * 8;
        ctx.fillStyle = i % 2 === 0 ? "#6c5ce7" : "#00cec9";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 16, y + 2);
        ctx.lineTo(x + 8, y + 18);
        ctx.closePath();
        ctx.fill();
      }
    };

    const drawPinang = (ctx: CanvasRenderingContext2D, w: number, h: number, s: ArenaAnimState) => {
      drawBunting(ctx, w, 4);
      const groundY = h * 0.87;
      const poles = s.mode === "solo" ? [0] : [0, 1];
      const polesX = s.mode === "solo" ? [w * 0.5] : [w * 0.3, w * 0.7];
      const topY = h * 0.24;
      const botY = groundY;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetPoleW = 16 * dpr;

      poles.forEach((idx) => {
        const px = polesX[idx];
        const color = idx === 0 ? "#6c5ce7" : "#f97316";

        ctx.save();
        const shGrad = ctx.createRadialGradient(px, botY + 2, 2, px, botY + 2, 34 * dpr);
        shGrad.addColorStop(0, "rgba(15, 23, 42, 0.42)");
        shGrad.addColorStop(1, "rgba(15, 23, 42, 0.0)");
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(px, botY + 2, 34 * dpr, 9 * dpr, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const poleGrad = ctx.createLinearGradient(px - targetPoleW / 2, 0, px + targetPoleW / 2, 0);
        poleGrad.addColorStop(0.0, "#3a1a0d");
        poleGrad.addColorStop(0.22, "#8f5a38");
        poleGrad.addColorStop(0.45, "#b17b4c");
        poleGrad.addColorStop(0.75, "#693f27");
        poleGrad.addColorStop(1.0, "#2d0f04");
        ctx.fillStyle = poleGrad;
        ctx.fillRect(px - targetPoleW / 2, topY, targetPoleW, botY - topY);

        ctx.strokeStyle = "#2d0f04";
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.moveTo(px - targetPoleW / 2, topY);
        ctx.lineTo(px - targetPoleW / 2, botY);
        ctx.moveTo(px + targetPoleW / 2, topY);
        ctx.lineTo(px + targetPoleW / 2, botY);
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 245, 220, 0.24)";
        for (let sy = topY + 25; sy < botY - 30; sy += 75) {
          ctx.beginPath();
          ctx.roundRect(px - targetPoleW * 0.12, sy, targetPoleW * 0.16, 28, 4);
          ctx.fill();
        }

        const spread = Math.min(92 * dpr, w * 0.13);
        const rx = spread + 14 * dpr;
        const ry = 13 * dpr;

        // Bamboo cross-spokes inside the prize wheel
        ctx.save();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2.5 * dpr;
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(ang) * rx, topY - Math.sin(ang) * ry);
          ctx.lineTo(px + Math.cos(ang) * rx, topY + Math.sin(ang) * ry);
          ctx.stroke();
        }
        ctx.restore();

        // Outer bamboo wheel rim (Roda Bambu)
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 5 * dpr;
        ctx.beginPath();
        ctx.ellipse(px, topY, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Hanging prizes dangling from the wheel like a real Panjat Pinang!
        const prizeCount = PINANG_PRIZES.length;
        const nearTop = s.animPos[idx] >= 0.92;
        const stringBaseLen = Math.min(26 * dpr, h * 0.08);
        const badgeR = Math.min(13 * dpr, h * 0.045);

        PINANG_PRIZES.forEach((prize, pIdx) => {
          const t = prizeCount > 1 ? pIdx / (prizeCount - 1) : 0.5;
          const anchorX = px + (t * 2 - 1) * (rx * 0.86);
          const anchorY = topY + Math.sqrt(Math.max(0, 1 - Math.pow((t * 2 - 1) * 0.86, 2))) * ry;
          const lenJitter = (pIdx % 2 === 0 ? 1 : 0.72) * stringBaseLen;
          const swayAmp = nearTop ? 5.5 * dpr : 2.6 * dpr;
          const swaySpeed = nearTop ? 4.2 : 1.9;
          const sway = Math.sin(simTime * swaySpeed + idx * 1.3 + pIdx * 1.1) * swayAmp;
          const hangX = anchorX + sway;
          const hangY = anchorY + lenJitter;

          // Hemp string / tali rafia
          ctx.save();
          ctx.strokeStyle = "#fde68a";
          ctx.lineWidth = 1.6 * dpr;
          ctx.beginPath();
          ctx.moveTo(anchorX, anchorY);
          ctx.lineTo(hangX, hangY);
          ctx.stroke();

          // Prize tag medallion
          if (nearTop) {
            ctx.shadowColor = "#facc15";
            ctx.shadowBlur = 10 * dpr;
          } else {
            ctx.shadowColor = "rgba(15,23,42,0.28)";
            ctx.shadowBlur = 4 * dpr;
          }
          ctx.fillStyle = nearTop ? "#fef9c3" : "#ffffff";
          ctx.beginPath();
          ctx.arc(hangX, hangY + badgeR * 0.85, badgeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1.8 * dpr;
          ctx.strokeStyle = nearTop ? "#f59e0b" : idx === 0 ? "#6c5ce7" : "#f97316";
          ctx.stroke();

          // Emoji prize icon
          ctx.shadowBlur = 0;
          ctx.font = `${Math.round(badgeR * 1.3)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(prize.icon, hangX, hangY + badgeR * 0.9);
          ctx.restore();
        });

        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(px, topY - 46);
        ctx.lineTo(px, topY);
        ctx.stroke();
        ctx.fillStyle = "#6c5ce7";
        ctx.fillRect(px, topY - 46, 26, 9);
        ctx.fillStyle = "#00cec9";
        ctx.fillRect(px, topY - 37, 26, 9);

        const charKey = s.teamChars[idx];
        const meta = CLIMB_SPRITES[charKey];
        const img = climbImgsRef.current[charKey];
        const drawH = Math.min(126 * dpr, h * 0.34);
        const spriteScale = drawH / meta.h;

        const minCy = topY + stringBaseLen + badgeR * 1.5 + drawH * 0.38;
        const maxCy = botY - drawH * 0.45;
        const climbRange = Math.max(40, maxCy - minCy);

        const isClimbing = s.climbProgress[idx] < 1;
        const isSlipping = s.slipProgress[idx] < 1;
        const isAtPeak = s.animPos[idx] >= 0.99 && !isClimbing;

        let rot = 0;
        let scaleX = 1;
        let scaleY = 1;
        let extraY = 0;

        if (isClimbing) {
          const p = s.climbProgress[idx];
          const stroke = Math.sin(p * Math.PI * 6);
          extraY = -stroke * 3.5;
          rot = Math.sin(p * Math.PI * 5) * 0.044;
          scaleY = 1 + 0.045 * stroke;
          scaleX = 1 - 0.025 * stroke;
        } else if (isSlipping) {
          const sp = s.slipProgress[idx];
          extraY = Math.sin(sp * Math.PI) * 18;
          rot = Math.sin(sp * Math.PI * 5) * 0.044;
        } else if (isAtPeak) {
          extraY = -Math.abs(Math.sin(simTime * 4.5)) * 6;
          scaleY = 1 + Math.sin(simTime * 4.5) * 0.028;
        } else {
          scaleY = 1 + Math.sin(simTime * 2.2 + idx) * 0.014;
          extraY = Math.sin(simTime * 1.4 + idx * 1.7) * 2.5;
        }

        const cy = maxCy - climbRange * s.animPos[idx] + extraY;
        const needsFlip = (idx === 0 && charKey === "putra") || (idx === 1 && charKey === "putri");

        if (img && img.complete && img.naturalWidth > 0) {
          ctx.save();
          ctx.translate(px, cy);
          if (needsFlip) ctx.scale(-1, 1);
          ctx.rotate(rot);
          ctx.scale(scaleX * spriteScale, scaleY * spriteScale);
          ctx.shadowColor = color;
          ctx.shadowBlur = 7;
          ctx.drawImage(img, -meta.poleCenterX, -meta.h / 2);
          ctx.restore();
        } else {
          drawCartoonPerson(ctx, px, cy, color, "climb");
        }

        s.fxDrops.forEach((d) => {
          if (d.team === idx) {
            ctx.save();
            ctx.globalAlpha = d.life;
            ctx.fillStyle = "#fef08a";
            ctx.beginPath();
            ctx.arc(px + d.xOff, cy + d.yOff, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        });

        s.floatingTexts.forEach((ft) => {
          if (ft.team === idx) {
            ctx.save();
            ctx.globalAlpha = ft.life;
            ctx.font = "900 14px sans-serif";
            ctx.fillStyle = ft.color;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 3;
            const ty = cy - drawH * 0.45 - (1 - ft.life) * 26;
            ctx.strokeText(ft.text, px, ty);
            ctx.fillText(ft.text, px, ty);
            ctx.restore();
          }
        });

        ctx.save();
        const tName = s.mode === "solo" ? s.teamNames[0] : s.teamNames[idx];
        ctx.font = "bold 11px sans-serif";
        const tw = ctx.measureText(tName).width + 18;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(px - tw / 2, botY + 7, tw, 20, 999);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.fillText(tName, px, botY + 21);
        ctx.restore();
      });
    };

    const drawJukung = (ctx: CanvasRenderingContext2D, w: number, h: number, s: ArenaAnimState) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      sky.addColorStop(0, "#a29bfe");
      sky.addColorStop(1, "#e0f2fe");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      drawBunting(ctx, w, 4);

      ctx.fillStyle = "#86efac";
      ctx.beginPath();
      ctx.arc(w * 0.22, h * 0.5, 65, Math.PI, 0);
      ctx.fill();

      ["#38bdf8", "#0284c7"].forEach((col, idx) => {
        const baseY = h * (0.48 + idx * 0.22);
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 18) {
          ctx.lineTo(x, baseY + Math.sin(x * 0.025 + simTime * (2.5 + idx) + idx) * 6);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
      });

      const startX = w * 0.08;
      const finishX = w * 0.9;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(finishX, h * 0.26);
      ctx.lineTo(finishX, h * 0.94);
      ctx.stroke();
      ctx.fillStyle = "#6c5ce7";
      ctx.fillRect(finishX, h * 0.26, 24, 9);
      ctx.fillStyle = "#00cec9";
      ctx.fillRect(finishX, h * 0.26 + 9, 24, 9);

      const lanes = s.mode === "solo" ? [0] : [0, 1];
      lanes.forEach((idx) => {
        const x = startX + (finishX - startX - 60) * s.animPos[idx];
        const y = (s.mode === "solo" ? h * 0.65 : h * (0.53 + idx * 0.25)) + Math.sin(simTime * 4 + idx) * 3;
        const col = idx === 0 ? "#6c5ce7" : "#f97316";

        drawCartoonPerson(ctx, x - 8, y - 4, col, "row");
        ctx.beginPath();
        ctx.moveTo(x - 40, y);
        ctx.lineTo(x + 46, y);
        ctx.lineTo(x + 30, y + 16);
        ctx.lineTo(x - 28, y + 16);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    };

    const drawTambang = (ctx: CanvasRenderingContext2D, w: number, h: number, s: ArenaAnimState) => {
      ctx.fillStyle = "#e0e7ff";
      ctx.fillRect(0, 0, w, h * 0.66);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(0, h * 0.66, w, h * 0.34);
      drawBunting(ctx, w, 4);

      const cx = w * 0.5;
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(cx, h * 0.25);
      ctx.lineTo(cx, h * 0.96);
      ctx.stroke();
      ctx.setLineDash([]);

      const shift = (s.animRope / Math.max(1, s.target)) * (w * 0.22);
      const ropeCenter = cx + shift;
      const ropeY = h * 0.6;

      ctx.strokeStyle = "#92400e";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(ropeCenter - w * 0.33, ropeY);
      ctx.lineTo(ropeCenter + w * 0.33, ropeY);
      ctx.stroke();
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(ropeCenter - 6, ropeY - 12, 12, 24);

      [-1, 1].forEach((side, idx) => {
        const col = idx === 0 ? "#6c5ce7" : "#f97316";
        for (let p = 0; p < 3; p++) {
          drawCartoonPerson(ctx, ropeCenter + side * (w * 0.13 + p * 42), ropeY + 2, col, "pull", side > 0);
        }
      });
    };

    const drawKarung = (ctx: CanvasRenderingContext2D, w: number, h: number, s: ArenaAnimState) => {
      ctx.fillStyle = "#ede9fe";
      ctx.fillRect(0, 0, w, h * 0.58);
      ctx.fillStyle = "#fde68a";
      ctx.fillRect(0, h * 0.58, w, h * 0.42);
      drawBunting(ctx, w, 4);

      const startX = w * 0.08;
      const finishX = w * 0.9;
      ctx.strokeStyle = "#6c5ce7";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(finishX, h * 0.25);
      ctx.lineTo(finishX, h * 0.95);
      ctx.stroke();
      ctx.setLineDash([]);

      const lanes = s.mode === "solo" ? [0] : [0, 1];
      lanes.forEach((idx) => {
        const x = startX + (finishX - startX - 40) * s.animPos[idx];
        const baseY = s.mode === "solo" ? h * 0.68 : h * (0.56 + idx * 0.25);
        const hop = Math.abs(Math.sin(simTime * 5 + idx)) * 9 + Math.sin(s.bounceT[idx] * Math.PI) * 24;
        const y = baseY - hop;
        drawCartoonPerson(ctx, x, y - 6, idx === 0 ? "#6c5ce7" : "#f97316", "climb");
        ctx.fillStyle = "#b45309";
        ctx.beginPath();
        ctx.roundRect(x - 14, y - 2, 28, 28, 6);
        ctx.fill();
      });
    };

    const tick = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      simTime = ts / 1000;

      const canvas = canvasRef.current;
      if (canvas && canvas.parentElement) {
        const rect = canvas.parentElement.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(200, Math.floor(rect.width * dpr));
        const h = Math.max(160, Math.floor(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const s = animRef.current;
          for (let i = 0; i < 2; i++) {
            if (s.arena === "pinang") {
              if (s.climbProgress[i] < 1) {
                s.climbProgress[i] = Math.min(1, s.climbProgress[i] + dt / 0.85);
                const e = easeInOutCubic(s.climbProgress[i]);
                s.animPos[i] = s.climbStartPos[i] + (s.climbTargetPos[i] - s.climbStartPos[i]) * e;
              } else {
                const targetP = Math.min(1, s.scores[i] / Math.max(1, s.target));
                s.animPos[i] += (targetP - s.animPos[i]) * 0.14;
              }
              if (s.slipProgress[i] < 1) {
                s.slipProgress[i] = Math.min(1, s.slipProgress[i] + dt / 0.75);
              }
            } else {
              const targetP = Math.min(1, s.scores[i] / Math.max(1, s.target));
              s.animPos[i] += (targetP - s.animPos[i]) * 0.14;
            }
            s.bounceT[i] = Math.max(0, s.bounceT[i] - dt * 2.2);
          }

          for (let i = s.floatingTexts.length - 1; i >= 0; i--) {
            s.floatingTexts[i].life -= dt * 1.1;
            if (s.floatingTexts[i].life <= 0) s.floatingTexts.splice(i, 1);
          }
          for (let i = s.fxDrops.length - 1; i >= 0; i--) {
            const d = s.fxDrops[i];
            d.xOff += d.vx * dt;
            d.yOff += d.vy * dt;
            d.vy += 120 * dt;
            d.life -= dt * 1.5;
            if (d.life <= 0) s.fxDrops.splice(i, 1);
          }
          s.animRope += (s.ropePos - s.animRope) * 0.14;

          ctx.clearRect(0, 0, w, h);
          if (s.arena === "pinang") drawPinang(ctx, w, h, s);
          else if (s.arena === "jukung") drawJukung(ctx, w, h, s);
          else if (s.arena === "tambang") drawTambang(ctx, w, h, s);
          else drawKarung(ctx, w, h, s);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animRef]);

  const isPinang = arena === "pinang";

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-border bg-surface-2 ${
        isPinang ? "h-[240px] sm:h-[310px]" : "h-[180px] sm:h-[220px]"
      }`}
      style={
        isPinang
          ? {
              backgroundImage: "url('/games/bioquizz/pinang-bg.jpg')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined
      }
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Interactive Prize Wheel when winning Panjat Pinang */}
      {isPinang && awaitingPrize && (
        <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center p-4 z-10 animate-fade-in-up">
          <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 max-w-md w-full text-center shadow-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-1">
              {lang === "en" ? "Reached the Top!" : "Puncak Tercapai!"}
            </p>
            <h3 className="text-base sm:text-lg font-extrabold text-ink mb-3">
              🎉 {winnerName} — {lang === "en" ? "Pick Your Prize!" : "Pilih Hadiahmu!"}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {PINANG_PRIZES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPickPrize(p)}
                  className="flex flex-col items-center gap-1 p-2.5 rounded-xl bg-bg-alt hover:bg-accent/15 border border-border hover:border-accent transition-all cursor-pointer group"
                >
                  <span className="text-2xl group-hover:scale-110 transition-transform">{p.icon}</span>
                  <span className="text-[11px] font-semibold text-ink">
                    {lang === "en" ? p.nameEn : p.nameId}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {mode === "duel" && !isPinang && (
        <div className="absolute bottom-2 left-3 right-3 flex justify-between pointer-events-none">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6c5ce7] text-white shadow">
            {teamNames[0]}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#f97316] text-white shadow">
            {teamNames[1]}
          </span>
        </div>
      )}
    </div>
  );
}
