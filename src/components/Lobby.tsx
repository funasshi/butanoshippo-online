"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { MAX_PLAYERS, MIN_PLAYERS, MOVES_PER_PLAYER, type RoomView, type Settings } from "@/game/types";
import { getSocket } from "@/lib/client";
import { sfx, unlockAudio } from "@/lib/sound";
import { Pig } from "./art";

export default function Lobby({ view, toast }: { view: RoomView; toast: (m: string) => void }) {
  const s = getSocket();
  const isHost = view.you === view.hostId;
  const canStart = view.players.length >= MIN_PLAYERS;
  const prevCount = useRef(view.players.length);

  useEffect(() => {
    if (view.players.length > prevCount.current) sfx.join();
    prevCount.current = view.players.length;
  }, [view.players.length]);

  const set = (patch: Partial<Settings>) => {
    unlockAudio();
    sfx.click();
    s.emit("room:settings", patch);
  };

  const url = typeof window !== "undefined" ? `${location.origin}/room/${view.roomId}` : "";

  const share = async () => {
    unlockAudio();
    sfx.pop();
    const text = "ぶたのしっぽで遊ぼう！🐷";
    if (navigator.share) {
      try {
        await navigator.share({ title: "ぶたのしっぽ", text, url });
        return;
      } catch {
        /* キャンセル時はコピーにフォールバックしない */
        return;
      }
    }
    await navigator.clipboard.writeText(url);
    toast("招待リンクをコピーしました！");
  };

  const copy = async () => {
    unlockAudio();
    sfx.pop();
    await navigator.clipboard.writeText(url);
    toast("招待リンクをコピーしました！");
  };

  const seats = Array.from({ length: MAX_PLAYERS }, (_, i) => view.players[i] ?? null);

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 pb-10 pt-4">
      <header className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2" aria-label="トップへ">
          <Pig size={40} />
          <span className="font-display text-lg text-[var(--pink-l)]">ぶたのしっぽ</span>
        </Link>
        {view.spectators > 0 && <span className="chip">👀 観戦 {view.spectators}</span>}
      </header>

      <motion.section className="panel mt-4 p-5 text-center" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <p className="text-xs font-black tracking-[0.2em] text-[var(--ink-2)]">へやコード</p>
        <div className="code-tiles mt-2">
          {view.roomId.split("").map((ch, i) => (
            <motion.span
              key={i}
              className="code-tile"
              initial={{ rotateX: 90, opacity: 0 }}
              animate={{ rotateX: 0, opacity: 1 }}
              transition={{ delay: 0.1 + i * 0.06, type: "spring", stiffness: 300, damping: 15 }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
        <div className="mt-4 flex justify-center gap-2">
          <button className="btn btn-sm btn-gold" onClick={share}>
            📨 友だちを招待
          </button>
          <button className="btn btn-sm btn-ghost !text-[var(--ink)] !shadow-[inset_0_0_0_1.5px_var(--cream-d)]" onClick={copy}>
            🔗 リンクをコピー
          </button>
        </div>
      </motion.section>

      <motion.section className="panel mt-4 p-5" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08 }}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-black">
            プレイヤー <span className="text-[var(--pink-d)]">{view.players.length}</span>
            <span className="text-sm text-[var(--ink-2)]"> / {MAX_PLAYERS}</span>
          </h2>
          {isHost && view.players.length < MAX_PLAYERS && (
            <button
              className="btn btn-sm btn-mint"
              onClick={() => {
                unlockAudio();
                s.emit("room:addBot");
              }}
            >
              🤖 CPUを追加
            </button>
          )}
        </div>
        <div className="seat-grid">
          {seats.map((p, i) =>
            p ? (
              <motion.div
                key={p.id}
                layout
                className={`seat-card ${p.id === view.you ? "me" : ""}`}
                initial={{ scale: 0.4, opacity: 0, rotate: -8 }}
                animate={{ scale: 1, opacity: p.online ? 1 : 0.5, rotate: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 16 }}
              >
                {p.id === view.hostId && <span className="seat-tag">👑 ホスト</span>}
                {p.isBot && <span className="seat-tag cpu">CPU</span>}
                {isHost && p.id !== view.you && (
                  <button className="seat-kick" onClick={() => s.emit("room:kick", p.id)} aria-label={`${p.name}を外す`}>
                    ✕
                  </button>
                )}
                <motion.span
                  className="seat-emoji"
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 1.6 + (i % 3) * 0.3, repeat: Infinity, ease: "easeInOut" }}
                >
                  {p.avatar}
                </motion.span>
                <span className="max-w-full truncate px-1 text-sm font-black">{p.name}</span>
                {p.id === view.you && <span className="text-[10px] font-black text-[var(--pink-d)]">あなた</span>}
              </motion.div>
            ) : (
              <div key={`empty-${i}`} className="seat-card empty">
                <span className="text-2xl opacity-60">＋</span>
                あいてます
              </div>
            ),
          )}
        </div>
      </motion.section>

      <motion.section className="panel mt-4 space-y-4 p-5" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.16 }}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black">ルール</h2>
          {!isHost && <span className="text-xs font-bold text-[var(--ink-2)]">ホストが決めます</span>}
        </div>
        <div>
          <span className="label">引き取りになるのは？</span>
          <div className="seg">
            <button className={view.settings.rule === "suit" ? "on" : ""} disabled={!isHost} onClick={() => set({ rule: "suit" })}>
              同じマーク
              <small>ふつうのルール</small>
            </button>
            <button className={view.settings.rule === "suitOrRank" ? "on" : ""} disabled={!isHost} onClick={() => set({ rule: "suitOrRank" })}>
              マーク or 数字
              <small>ローカルルール・波乱あり</small>
            </button>
          </div>
        </div>
        <ul className="space-y-1 rounded-2xl bg-[#f6ecdd] p-3 text-xs leading-relaxed font-bold text-[var(--ink-2)]">
          <li>🎴 手札があるときは、必ず手札から出す（裏向きのまま選ぶ）</li>
          <li>🔀 手札は自分の番が来るたびにシャッフル</li>
          <li>🐷 そろったら、自分が出した1枚を残して場のカードを引き取り</li>
          <li>🏁 しっぽがなくなるか、全員が{MOVES_PER_PLAYER}手を終えたら終了</li>
        </ul>
        <div>
          <span className="label">持ち時間</span>
          <div className="seg">
            {[0, 10, 20, 30].map((t) => (
              <button key={t} className={view.settings.turnSeconds === t ? "on" : ""} disabled={!isHost} onClick={() => set({ turnSeconds: t })}>
                {t === 0 ? "なし" : `${t}秒`}
              </button>
            ))}
          </div>
        </div>
      </motion.section>

      <div className="mt-6 text-center">
        {isHost ? (
          <>
            <motion.button
              className="btn btn-lg btn-shine w-full max-w-sm"
              disabled={!canStart}
              onClick={() => {
                unlockAudio();
                s.emit("room:start");
              }}
              animate={canStart ? { scale: [1, 1.04, 1] } : { scale: 1 }}
              transition={{ duration: 1.4, repeat: canStart ? Infinity : 0 }}
            >
              🎴 ゲームスタート！
            </motion.button>
            <AnimatePresence>
              {!canStart && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 text-sm font-bold opacity-75">
                  あと{MIN_PLAYERS - view.players.length}人で始められます。CPUを追加してもOK！
                </motion.p>
              )}
            </AnimatePresence>
          </>
        ) : view.you ? (
          <p className="font-black opacity-85">
            ホストの開始を待っています
            <span className="dots">
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          </p>
        ) : (
          <p className="font-black opacity-85">満員のため観戦モードです 👀</p>
        )}
      </div>
    </main>
  );
}
