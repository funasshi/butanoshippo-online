"use client";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { useRouter } from "next/navigation";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { cardLabel } from "@/game/cards";
import { REACTIONS, type MatchReason, type PileCard, type PublicPlayer, type RoomView, type TailSlot } from "@/game/types";
import { getSocket } from "@/lib/client";
import { isMuted, setMuted, sfx, unlockAudio } from "@/lib/sound";
import { CardBack, CardDefs, CardFaces, Pig } from "./art";
import Results from "./Results";
import type { Reaction } from "./RoomClient";

const PILE_SCALE = 1.75;
const SEAT_R = 45.5;
const EASE = [0.22, 0.9, 0.25, 1] as const;

type Pos = { x: number; y: number };
type ExitTarget = (Pos & { n: number }) | null;

const REASON_TEXT: Record<MatchReason, string> = {
  suit: "同じマーク！",
  rank: "同じ数字！",
  both: "マークも数字も！",
};

export default function GameTable({ view, reactions }: { view: RoomView; reactions: Reaction[] }) {
  const s = getSocket();
  const router = useRouter();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const me = view.you;
  const myTurn = !!me && view.turnPlayerId === me && view.phase === "playing";
  const [sending, setSending] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [banner, setBanner] = useState<number | null>(null);
  const [gain, setGain] = useState<{ seq: number; by: string; count: number } | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [dealIn] = useState(() => view.tail.length === 52 && view.pile.length === 0);

  const playersById = useMemo(() => new Map(view.players.map((p) => [p.id, p])), [view.players]);
  const nameOf = (id: string | undefined | null) => (id ? (playersById.get(id)?.name ?? "？") : "？");

  // 自分が常に下に来るように席を配置
  const seatPos = useMemo(() => {
    const n = view.players.length;
    const youIdx = Math.max(0, view.players.findIndex((p) => p.id === me));
    const map = new Map<string, Pos>();
    view.players.forEach((p, i) => {
      const k = (i - youIdx + n) % n;
      const a = ((90 + (k * 360) / n) * Math.PI) / 180;
      map.set(p.id, { x: 50 + SEAT_R * Math.cos(a), y: 50 + SEAT_R * Math.sin(a) });
    });
    return map;
  }, [view.players, me]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMutedState(isMuted());
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setClockOffset(view.serverNow - Date.now());
  }, [view.serverNow]);

  // ---- アクションごとの演出と効果音 ----
  const lastSeq = useRef<number | null>(view.lastAction?.seq ?? null);
  useEffect(() => {
    const a = view.lastAction;
    if (!a || a.seq === lastSeq.current) return;
    lastSeq.current = a.seq;
    setSending(false);
    if (a.kind === "take") {
      sfx.sweep(a.count);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGain({ seq: a.seq, by: a.by, count: a.count });
      return;
    }
    sfx.flip();
    const t1 = setTimeout(() => sfx.place(), 380);
    let t2: ReturnType<typeof setTimeout> | undefined;
    if (a.matched) {
      t2 = setTimeout(() => {
        sfx.oink();
        if (scope.current) animate(scope.current, { x: [0, -10, 9, -7, 6, -3, 0], y: [0, 4, -4, 3, -2, 0, 0] }, { duration: 0.5 });
        if (a.by === me) navigator.vibrate?.([60, 40, 120]);
      }, 560);
    }
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [view.lastAction, me, animate, scope]);

  // ---- 自分の番の告知 ----
  const prevTurn = useRef(view.turnPlayerId);
  useEffect(() => {
    if (view.turnPlayerId === prevTurn.current) return;
    prevTurn.current = view.turnPlayerId;
    if (view.turnPlayerId && view.turnPlayerId === me) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBanner(Date.now());
      sfx.turn();
    }
  }, [view.turnPlayerId, me]);

  // 一時表示は、それ自体の寿命で消す（次のアクションで取り消されないように）
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 1300);
    return () => clearTimeout(t);
  }, [banner]);
  useEffect(() => {
    if (!gain) return;
    const t = setTimeout(() => setGain(null), 1700);
    return () => clearTimeout(t);
  }, [gain]);

  useEffect(() => {
    const base = "ぶたのしっぽ オンライン";
    document.title = myTurn ? "▶ あなたの番！ | " + base : base;
    return () => {
      document.title = base;
    };
  }, [myTurn]);

  // 残り5秒のカウント音
  useEffect(() => {
    if (!myTurn || !view.turnDeadline) return;
    const iv = setInterval(() => {
      const left = view.turnDeadline! - (Date.now() + clockOffset);
      if (left <= 5200 && left > 0) sfx.tick();
    }, 1000);
    return () => clearInterval(iv);
  }, [myTurn, view.turnDeadline, clockOffset]);

  // ゲーム開始音
  useEffect(() => {
    if (dealIn) sfx.start();
  }, [dealIn]);

  const flip = (id: string) => {
    if (!myTurn || sending) return;
    unlockAudio();
    setSending(true);
    s.emit("game:flip", id);
    setTimeout(() => setSending(false), 1500);
  };
  const playHand = (id: string) => {
    if (!myTurn || sending) return;
    unlockAudio();
    setSending(true);
    s.emit("game:hand", id);
    setTimeout(() => setSending(false), 1500);
  };

  const takeBy = view.lastAction?.kind === "take" ? view.lastAction.by : null;
  const exitPos = takeBy ? seatPos.get(takeBy) : undefined;
  const exitTarget: ExitTarget = exitPos ? { ...exitPos, n: view.lastAction?.kind === "take" ? view.lastAction.count : 0 } : null;
  const handEntry = view.lastAction?.kind === "hand" ? view.lastAction : null;
  const glowIds = view.taking ? new Set(view.pile.slice(-2).map((c) => c.id)) : null;
  // 手札があるときは手札から出さなければならない
  const tailClickable = myTurn && !sending && view.hand.length === 0;

  const turnPlayer = view.turnPlayerId ? playersById.get(view.turnPlayerId) : undefined;
  const feed = feedText(view, nameOf);

  return (
    <div className="game">
      <CardDefs />
      <header className="hud">
        <button
          className="icon-btn"
          aria-label="退出"
          onClick={() => {
            if (view.phase === "ended" || !me || confirm("ゲームを抜けますか？（あなたの番は自動で進みます）")) router.push("/");
          }}
        >
          ←
        </button>
        <div className="feed">
          <AnimatePresence mode="popLayout" initial={false}>
            {feed && view.phase !== "ended" && (
              <motion.div
                key={view.lastAction?.seq ?? 0}
                className="feed-item"
                initial={{ opacity: 0, y: -14, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
              >
                {feed}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button
          className="icon-btn"
          aria-label={muted ? "音を出す" : "ミュート"}
          onClick={() => {
            unlockAudio();
            setMuted(!muted);
            setMutedState(!muted);
          }}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </header>

      <div className="stage-wrap">
        <div className="stage" ref={scope}>
          <div className="table-rim" />
          <div className="table-felt">
            <div className="table-emblem">
              ぶたの
              <br />
              しっぽ
            </div>
          </div>

          <AnimatePresence custom={exitTarget}>
            {view.tail.map((slot) => (
              <TailCard key={slot.id} slot={slot} clickable={tailClickable} deal={dealIn} onFlip={flip} />
            ))}
            {view.pile.map((c, i) => (
              <PileCardView
                key={c.id}
                card={c}
                index={i}
                total={view.pile.length}
                glow={!!glowIds?.has(c.id)}
                from={handEntry?.cardId === c.id ? seatPos.get(handEntry.by) : undefined}
              />
            ))}
          </AnimatePresence>

          <AnimatePresence>
            {view.pile.length >= 2 && !view.taking && (
              <motion.div
                key="pc"
                className={`pile-count ${view.pile.length >= 8 ? "hot" : ""}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.6 }}
              >
                場に<motion.b key={view.pile.length} initial={{ scale: 1.8 }} animate={{ scale: 1 }} className="inline-block">
                  {view.pile.length}
                </motion.b>
                枚{view.pile.length >= 8 ? " 🔥" : ""}
              </motion.div>
            )}
          </AnimatePresence>

          {view.players.map((p) => (
            <Seat
              key={p.id}
              player={p}
              pos={seatPos.get(p.id)!}
              me={p.id === me}
              host={p.id === view.hostId}
              turn={p.id === view.turnPlayerId && view.phase !== "ended"}
              deadline={p.id === view.turnPlayerId ? view.turnDeadline : null}
              total={view.settings.turnSeconds * 1000}
              clockOffset={clockOffset}
              reactions={reactions.filter((r) => r.playerId === p.id)}
            />
          ))}

          <AnimatePresence>
            {gain && seatPos.get(gain.by) && (
              <motion.div
                key={gain.seq}
                className="float-gain"
                style={{ left: `${seatPos.get(gain.by)!.x}%`, top: `${seatPos.get(gain.by)!.y}%` }}
                initial={{ opacity: 0, scale: 0.3, y: 0 }}
                animate={{ opacity: 1, scale: 1, y: -50 }}
                exit={{ opacity: 0, y: -80 }}
                transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.35 }}
              >
                +{gain.count}枚
              </motion.div>
            )}
          </AnimatePresence>

          <div className="corner corner-tl">
            <span className="corner-label">へや</span>
            <span className="font-display tracking-widest">{view.roomId}</span>
            <span className="corner-rule">{view.settings.rule === "suit" ? "マーク一致" : "マーク or 数字"}</span>
          </div>
          <div className="corner corner-tr">
            <span className="corner-label">しっぽ残り</span>
            <motion.span key={view.tail.length} className="font-display corner-big" initial={{ scale: 1.5, color: "#ffcf4a" }} animate={{ scale: 1, color: "#fff6ea" }}>
              {view.tail.length}
            </motion.span>
            {view.moveLimit > 0 && (
              <span className={`corner-turn ${view.moveLimit - view.turnNo < 10 ? "hot" : ""}`}>
                <motion.b key={view.turnNo} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="inline-block">
                  {view.turnNo}
                </motion.b>
                <span> / {view.moveLimit} 手目</span>
              </span>
            )}
          </div>

          <AnimatePresence>
            {view.taking && <Splash key="splash" reason={view.taking.reason} name={nameOf(view.taking.by)} isMe={view.taking.by === me} count={view.pile.length - 1} />}
          </AnimatePresence>

          <AnimatePresence>
            {banner && (
              <motion.div
                key={banner}
                className="turn-banner"
                initial={{ scale: 0, rotate: -12, opacity: 0 }}
                animate={{ scale: 1, rotate: -3, opacity: 1 }}
                exit={{ scale: 1.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 15 }}
              >
                あなたの番！
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Dock
        view={view}
        myTurn={myTurn && !sending}
        turnPlayer={turnPlayer}
        onPlay={playHand}
        onReact={(e) => {
          unlockAudio();
          sfx.pop();
          s.emit("react", e);
        }}
      />

      {view.phase === "ended" && view.results && <Results view={view} />}
    </div>
  );
}

function feedText(view: RoomView, nameOf: (id: string) => string): string | null {
  const a = view.lastAction;
  if (!a) return null;
  if (a.kind === "take") return `${nameOf(a.by)} が ${a.count}枚 引き取り！`;
  const c = view.pile.find((p) => p.id === a.cardId);
  const label = c ? cardLabel(c) : "";
  return a.kind === "flip" ? `${nameOf(a.by)} が ${label} をめくった` : `${nameOf(a.by)} が 手札から ${label}`;
}

// ------------------------------------------------------------
// ステージ上のカード
// ------------------------------------------------------------

const TailCard = memo(function TailCard({
  slot,
  clickable,
  deal,
  onFlip,
}: {
  slot: TailSlot;
  clickable: boolean;
  deal: boolean;
  onFlip: (id: string) => void;
}) {
  return (
    <motion.div
      className={`stage-card tail-card ${clickable ? "clickable" : ""}`}
      style={{ x: "-50%", y: "-50%", transformPerspective: 900, zIndex: 10 + slot.order, "--o": slot.order } as never}
      initial={deal ? { left: "50%", top: "50%", rotate: 0, rotateY: 180, scale: 0.4, opacity: 0 } : false}
      animate={{ left: `${slot.x}%`, top: `${slot.y}%`, rotate: slot.rot, rotateY: 180, scale: 1, opacity: 1 }}
      transition={{ duration: 0.55, ease: EASE, delay: deal ? 0.25 + slot.order * 0.018 : 0 }}
      onClick={clickable ? () => onFlip(slot.id) : undefined}
      role={clickable ? "button" : undefined}
      aria-label={clickable ? "このカードをめくる" : undefined}
    >
      <div className="card-inner">
        <CardFaces />
      </div>
    </motion.div>
  );
});

const PileCardView = memo(function PileCardView({
  card,
  index,
  total,
  glow,
  from,
}: {
  card: PileCard;
  index: number;
  total: number;
  glow: boolean;
  from?: Pos;
}) {
  return (
    <motion.div
      className={`stage-card pile-card ${glow ? "glow" : ""}`}
      style={{ x: "-50%", y: "-50%", transformPerspective: 900, zIndex: 100 + index }}
      initial={from ? { left: `${from.x}%`, top: `${from.y}%`, rotate: 0, rotateY: 180, scale: 1.2, opacity: 0 } : false}
      animate={{
        left: `${50 + card.dx}%`,
        top: `${50 + card.dy}%`,
        rotate: card.rot,
        rotateY: 0,
        scale: glow ? [PILE_SCALE, PILE_SCALE * 1.18, PILE_SCALE * 1.06] : [null, PILE_SCALE * 1.45, PILE_SCALE],
        opacity: 1,
      }}
      transition={{
        duration: 0.6,
        ease: EASE,
        scale: glow ? { duration: 0.45, delay: 0.5 } : { duration: 0.6, times: [0, 0.45, 1], ease: "easeOut" },
      }}
      variants={{
        exit: (t: ExitTarget) =>
          t
            ? {
                left: `${t.x}%`,
                top: `${t.y}%`,
                scale: 0.35,
                rotate: card.rot + 220,
                opacity: [1, 1, 0],
                transition: { duration: 0.55, ease: "easeIn", delay: Math.max(0, total - 1 - index) * 0.03 },
              }
            : { opacity: 0, scale: 0.5, transition: { duration: 0.3 } },
      }}
      exit="exit"
    >
      <div className="card-inner">
        <CardFaces card={card} />
      </div>
    </motion.div>
  );
});

// ------------------------------------------------------------
// 席
// ------------------------------------------------------------

function Seat({
  player,
  pos,
  me,
  host,
  turn,
  deadline,
  total,
  clockOffset,
  reactions,
}: {
  player: PublicPlayer;
  pos: Pos;
  me: boolean;
  host: boolean;
  turn: boolean;
  deadline: number | null;
  total: number;
  clockOffset: number;
  reactions: Reaction[];
}) {
  return (
    <div
      className={`seat ${me ? "me" : ""} ${turn ? "turn" : ""} ${player.online ? "" : "offline"}`}
      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
    >
      <div className="seat-av">
        {turn && deadline && total > 0 && <TimerRing key={deadline} deadline={deadline} total={total} clockOffset={clockOffset} />}
        <motion.span
          animate={turn ? { y: [0, -6, 0], rotate: [0, -6, 6, 0] } : { y: 0, rotate: 0 }}
          transition={turn ? { duration: 0.9, repeat: Infinity } : { duration: 0.2 }}
        >
          {player.avatar}
        </motion.span>
        {host && <span className="seat-host">👑</span>}
        <motion.span
          key={player.handCount}
          className={`seat-count ${player.handCount === 0 ? "zero" : ""}`}
          initial={{ scale: 1.8 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 12 }}
        >
          {player.handCount}
        </motion.span>
        <AnimatePresence>
          {reactions.map((r, i) => (
            <motion.span
              key={r.id}
              className="seat-bubble"
              initial={{ opacity: 0, y: 10, x: "-50%", scale: 0.3 }}
              animate={{ opacity: 1, y: -40 - i * 6, x: `${-50 + (i % 3) * 30 - 30}%`, scale: 1 }}
              exit={{ opacity: 0, y: -90, scale: 0.8 }}
              transition={{ type: "spring", stiffness: 260, damping: 14 }}
            >
              {r.emoji}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
      <div className="seat-name">
        {player.isBot ? "🤖 " : ""}
        {me ? "あなた" : player.name}
        {!player.online && " 💤"}
      </div>
    </div>
  );
}

function TimerRing({ deadline, total, clockOffset }: { deadline: number; total: number; clockOffset: number }) {
  // マウント時点の残り時間を固定値として使う（key=deadline で再マウント）
  const [remaining] = useState(() => Math.max(0, deadline - (Date.now() + clockOffset)));
  const frac = Math.min(1, remaining / total);
  const warnAt = Math.max(0, (remaining - 5000) / Math.max(remaining, 1));
  return (
    <svg className="seat-ring" viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="7" />
      <motion.circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        initial={{ pathLength: frac, stroke: "#ffcf4a" }}
        animate={{ pathLength: 0, stroke: ["#ffcf4a", "#ffcf4a", "#ff4d4d"] }}
        transition={{ duration: remaining / 1000, ease: "linear", stroke: { duration: remaining / 1000, times: [0, warnAt, Math.min(1, warnAt + 0.02)] } }}
      />
    </svg>
  );
}

// ------------------------------------------------------------
// 演出
// ------------------------------------------------------------

function Splash({ reason, name, isMe, count }: { reason: MatchReason; name: string; isMe: boolean; count: number }) {
  return (
    <motion.div className="splash" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <motion.div className="splash-burst" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: "spring", stiffness: 200, damping: 12 }} />
      <div className="relative flex flex-col items-center">
        <motion.div
          initial={{ scale: 0, y: 40, rotate: -30 }}
          animate={{ scale: 1, y: 0, rotate: [0, -10, 10, 0] }}
          transition={{ delay: 0.5, type: "spring", stiffness: 380, damping: 10 }}
          style={{ width: "22cqmin" }}
        >
          <Pig size="100%" mood="shock" />
        </motion.div>
        <motion.div
          className="splash-text"
          initial={{ scale: 3, opacity: 0, rotate: -15 }}
          animate={{ scale: 1, opacity: 1, rotate: -6 }}
          transition={{ delay: 0.55, type: "spring", stiffness: 500, damping: 13 }}
        >
          ブヒッ！
        </motion.div>
        <motion.div className="splash-sub" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.75 }}>
          {REASON_TEXT[reason]} {isMe ? "あなた" : name} が {count}枚 ゲット…
        </motion.div>
      </div>
    </motion.div>
  );
}

// ------------------------------------------------------------
// 手札とリアクション
// ------------------------------------------------------------

function Dock({
  view,
  myTurn,
  turnPlayer,
  onPlay,
  onReact,
}: {
  view: RoomView;
  myTurn: boolean;
  turnPlayer: PublicPlayer | undefined;
  onPlay: (id: string) => void;
  onReact: (e: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const hand = view.hand;
  const n = hand.length;
  const playable = myTurn && n > 0;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // シャッフル音（自分の手札が混ぜられたとき）
  const prevSeq = useRef(view.handSeq);
  useEffect(() => {
    if (view.handSeq !== prevSeq.current && view.hand.length > 1) sfx.shuffle();
    prevSeq.current = view.handSeq;
  }, [view.handSeq, view.hand.length]);

  const cardW = width < 420 ? 64 : 72;
  const ideal = -cardW * 0.35;
  const fit = n > 1 ? (width - 24 - cardW) / (n - 1) - cardW : 0;
  const ml = n > 1 ? Math.max(-cardW * 0.82, Math.min(ideal, fit)) : 0;
  const step = cardW + ml;

  let hint = "";
  if (view.phase === "taking" || view.phase === "ended") hint = "";
  else if (!view.you) hint = "👀 観戦中";
  else if (myTurn) hint = n > 0 ? "手札から1枚えらんで出そう！（中身はナイショ）" : "しっぽから1枚めくろう！";
  else if (turnPlayer) hint = `${turnPlayer.name} の番です…`;

  return (
    <div className="dock">
      <AnimatePresence mode="wait">
        <motion.div key={hint} className="hand-hint" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          {hint}
          {view.you && n > 0 && (
            <span className="hand-count">
              手札 <b>{n}</b> 枚
            </span>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="hand-wrap" ref={wrapRef}>
        {view.you && n === 0 ? (
          <div className="hand-empty">手札 0枚 — このままキープ！ ✨</div>
        ) : (
          // handSeq が変わる（シャッフルされる）たびに作り直して、混ぜて配り直す演出にする
          <div key={view.handSeq} className={`hand ${playable ? "playable" : "dim"}`}>
            <AnimatePresence>
              {hand.map((c, i) => (
                <HandCard
                  key={c.id}
                  i={i}
                  n={n}
                  ml={i === 0 ? 0 : ml}
                  toCenter={((n - 1) / 2 - i) * step}
                  width={cardW}
                  playable={playable}
                  onClick={() => playable && onPlay(c.id)}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
      {view.you && (
        <div className="react-bar">
          {REACTIONS.map((e) => (
            <button key={e} className="react-btn" onClick={() => onReact(e)} aria-label={`リアクション ${e}`}>
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function HandCard({
  i,
  n,
  ml,
  toCenter,
  width,
  playable,
  onClick,
}: {
  i: number;
  n: number;
  ml: number;
  toCenter: number;
  width: number;
  playable: boolean;
  onClick: () => void;
}) {
  const mid = (n - 1) / 2;
  const spread = Math.min(3, 36 / Math.max(n, 1));
  const rot = (i - mid) * spread;
  const lift = Math.min(14, Math.abs(i - mid) * Math.abs(i - mid) * spread * 0.06);
  // 真ん中に集まった山から、ばらばらの角度で広がる
  const [jitter] = useState(() => (Math.random() - 0.5) * 50);
  return (
    <motion.div
      className="hand-card"
      style={{ marginLeft: ml, width, zIndex: i }}
      initial={{ x: toCenter, y: -10, rotate: jitter, scale: 0.92 }}
      animate={{ x: 0, y: lift, rotate: rot, scale: 1 }}
      whileHover={playable ? { y: lift - 22, scale: 1.08, rotate: 0 } : undefined}
      whileTap={playable ? { scale: 0.94 } : undefined}
      exit={{ y: -220, opacity: 0, scale: 1.2, transition: { duration: 0.3 } }}
      transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.12 + Math.min(i, 26) * 0.022 }}
      onClick={onClick}
      role={playable ? "button" : undefined}
      aria-label={playable ? "この手札を出す" : undefined}
    >
      <CardBack />
    </motion.div>
  );
}
