"use client";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import type { RoomView } from "@/game/types";
import { getSocket } from "@/lib/client";
import { sfx, unlockAudio } from "@/lib/sound";
import { Pig } from "./art";

const REVEAL_START = 1.3;
const REVEAL_STEP = 0.55;
const MEDALS = ["🥇", "🥈", "🥉"];

export default function Results({ view }: { view: RoomView }) {
  const router = useRouter();
  const s = getSocket();
  const rows = view.results ?? [];
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const n = rows.length;
  const maxRank = Math.max(...rows.map((r) => r.rank));
  const winnerAt = REVEAL_START + (n - 1) * REVEAL_STEP;
  const isHost = view.you === view.hostId;
  const mine = rows.find((r) => r.playerId === view.you);
  const iWon = mine?.rank === 1;
  const iButa = !!mine && maxRank > 1 && mine.rank === maxRank;
  const [burst, fireBurst] = useBurst();

  useEffect(() => {
    // 下位から順に発表 → 最後に優勝者でファンファーレ
    const timers = Array.from({ length: Math.max(0, n - 1) }, (_, k) => setTimeout(() => sfx.place(), (REVEAL_START + k * REVEAL_STEP) * 1000));
    timers.push(
      setTimeout(() => {
        sfx.fanfare();
        fireBurst();
      }, winnerAt * 1000),
    );
    return () => timers.forEach(clearTimeout);
  }, [n, winnerAt, fireBurst]);

  const title = iWon ? (
    "あなたの勝ち！"
  ) : iButa ? (
    <>
      今日のぶたは…
      <br />
      あなた！
    </>
  ) : (
    "けっか発表"
  );

  return (
    <motion.div className="results-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.4 }}>
      <canvas ref={burst} className="confetti" />
      <motion.div
        className="panel results-panel"
        initial={{ y: 80, scale: 0.85, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ delay: 1.0, type: "spring", stiffness: 220, damping: 18 }}
      >
        <div className="flex flex-col items-center">
          <motion.div
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: winnerAt + 0.1, type: "spring", stiffness: 300, damping: 10 }}
          >
            <Pig size={84} mood={iButa ? "shock" : "wink"} />
          </motion.div>
          <motion.h2
            className="font-display mt-1 text-center text-2xl leading-tight text-[var(--pink-d)] sm:text-3xl"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: winnerAt + 0.2 }}
          >
            {title}
          </motion.h2>
          <p className="mt-1 text-xs font-black text-[var(--ink-2)]">
            {view.endReason === "limit" ? `全員が${view.moveLimit}手を終えました・` : view.endReason === "tail" ? "しっぽがなくなりました・" : ""}
            手札が少ない人ほど上位です
          </p>
        </div>

        <ol className="mt-5 space-y-2.5">
          {rows.map((r, i) => {
            const p = byId.get(r.playerId);
            const delay = REVEAL_START + (n - 1 - i) * REVEAL_STEP;
            const winner = r.rank === 1;
            const buta = maxRank > 1 && r.rank === maxRank;
            return (
              <motion.li
                key={r.playerId}
                className={`result-row ${winner ? "winner" : ""}`}
                initial={{ opacity: 0, x: i % 2 ? 60 : -60, scale: 0.8 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ delay, type: "spring", stiffness: 260, damping: 18 }}
              >
                <span className="result-rank">{MEDALS[r.rank - 1] ?? r.rank}</span>
                <span className="text-3xl">{p?.avatar ?? "❔"}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-black">
                    {p?.name ?? "？"}
                    {r.playerId === view.you && <span className="ml-1 text-xs text-[var(--pink-d)]">(あなた)</span>}
                  </p>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#f1e5d3]">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: winner ? "linear-gradient(90deg,#ffcf4a,#ff9d00)" : "linear-gradient(90deg,#ff9bbd,#ff5c93)" }}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, (r.cards / 52) * 100)}%` }}
                      transition={{ delay: delay + 0.2, duration: 0.6 }}
                    />
                  </div>
                </div>
                <span className="font-display text-xl">
                  {r.cards}
                  <small className="ml-0.5 text-xs">枚</small>
                </span>
                {buta && (
                  <motion.span
                    className="buta-stamp"
                    initial={{ scale: 3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: delay + 0.35, type: "spring", stiffness: 500, damping: 18 }}
                  >
                    🐷 今日のぶた
                  </motion.span>
                )}
                {winner && (
                  <motion.span
                    className="absolute -top-4 left-3 text-2xl"
                    initial={{ y: -30, opacity: 0, rotate: -30 }}
                    animate={{ y: 0, opacity: 1, rotate: -12 }}
                    transition={{ delay: delay + 0.25, type: "spring", stiffness: 400, damping: 10 }}
                  >
                    👑
                  </motion.span>
                )}
              </motion.li>
            );
          })}
        </ol>

        <motion.div className="mt-6 flex flex-col gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: winnerAt + 0.6 }}>
          {isHost ? (
            <>
              <button
                className="btn btn-lg btn-shine"
                onClick={() => {
                  unlockAudio();
                  s.emit("room:toLobby");
                  s.emit("room:start");
                }}
              >
                🔁 同じメンバーでもう一回！
              </button>
              <button className="btn btn-sm btn-ghost !text-[var(--ink)] !shadow-[inset_0_0_0_1.5px_var(--cream-d)]" onClick={() => s.emit("room:toLobby")}>
                ルールを変える（ロビーへ）
              </button>
            </>
          ) : (
            <p className="text-center text-sm font-black text-[var(--ink-2)]">
              ホストの「もう一回」を待っています
              <span className="dots">
                <span>.</span>
                <span>.</span>
                <span>.</span>
              </span>
            </p>
          )}
          <button className="mt-1 text-xs font-bold text-[var(--ink-2)] underline" onClick={() => router.push("/")}>
            トップへもどる
          </button>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** 紙吹雪（canvas）。戻り値の ref を canvas に付け、fire() で発射 */
function useBurst(): [React.RefObject<HTMLCanvasElement | null>, () => void] {
  const ref = useRef<HTMLCanvasElement>(null);
  const fire = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const colors = ["#ff5c93", "#ffcf4a", "#3ee0a1", "#2a6ff2", "#ffffff", "#ff9bbd"];
    const parts = Array.from({ length: 160 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const ang = (fromLeft ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9;
      const sp = 9 + Math.random() * 10;
      return {
        x: fromLeft ? -10 : innerWidth + 10,
        y: innerHeight * 0.75,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        c: colors[i % colors.length],
        heart: Math.random() < 0.15,
      };
    });
    const start = performance.now();
    const step = (t: number) => {
      const el = t - start;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of parts) {
        p.vy += 0.28;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, 1 - el / 4200);
        ctx.fillStyle = p.c;
        if (p.heart) {
          ctx.font = "16px sans-serif";
          ctx.fillText("♥", -6, 6);
        } else {
          ctx.scale(1, Math.cos(p.r * 2));
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      if (el < 4200) requestAnimationFrame(step);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    };
    requestAnimationFrame(step);
  }, []);
  return [ref, fire];
}
