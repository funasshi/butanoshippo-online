// イラスト類（ぶたのマスコット、トランプの表/裏）。すべて SVG で描画
import { memo } from "react";
import { rankLabel, SUIT_COLOR, SUIT_SYMBOL } from "@/game/cards";
import type { Suit } from "@/game/types";

/** テキスト表示を強制（iOS で絵文字化しないように） */
const sym = (s: Suit) => SUIT_SYMBOL[s] + "\uFE0E";

export function Pig({
  size = 120,
  mood = "happy",
  className = "",
}: {
  size?: number | string;
  mood?: "happy" | "shock" | "wink";
  className?: string;
}) {
  return (
    <svg viewBox="0 0 140 120" width={size} height={typeof size === "number" ? (size * 120) / 140 : undefined} className={`pig ${className}`} aria-hidden>
      <defs>
        <radialGradient id="pigHead" cx="45%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffd3e0" />
          <stop offset="0.7" stopColor="#ffa3bf" />
          <stop offset="1" stopColor="#f58aae" />
        </radialGradient>
        <radialGradient id="pigSnout" cx="45%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffb0c7" />
          <stop offset="1" stopColor="#f0779d" />
        </radialGradient>
      </defs>
      {/* しっぽ */}
      <path className="pig-tail" d="M118 78 q 14 -4 10 -14 q -4 -8 -11 -2 q -5 6 3 8 q 8 1 9 -8" fill="none" stroke="#f58aae" strokeWidth="5" strokeLinecap="round" />
      {/* 耳 */}
      <path className="pig-ear pig-ear-l" d="M30 34 L22 6 Q 44 10 54 26 Z" fill="#f58aae" stroke="#e0628c" strokeWidth="2" strokeLinejoin="round" />
      <path className="pig-ear pig-ear-r" d="M110 34 L118 6 Q 96 10 86 26 Z" fill="#f58aae" stroke="#e0628c" strokeWidth="2" strokeLinejoin="round" />
      {/* 顔 */}
      <ellipse cx="70" cy="64" rx="52" ry="46" fill="url(#pigHead)" stroke="#e0628c" strokeWidth="2.5" />
      {/* ほっぺ */}
      <ellipse cx="36" cy="76" rx="9" ry="6" fill="#ff7aa2" opacity="0.45" />
      <ellipse cx="104" cy="76" rx="9" ry="6" fill="#ff7aa2" opacity="0.45" />
      {/* 目 */}
      {mood === "shock" ? (
        <>
          <circle cx="47" cy="52" r="9" fill="#fff" stroke="#3a1e2a" strokeWidth="2.5" />
          <circle cx="93" cy="52" r="9" fill="#fff" stroke="#3a1e2a" strokeWidth="2.5" />
          <circle cx="47" cy="53" r="3.5" fill="#3a1e2a" />
          <circle cx="93" cy="53" r="3.5" fill="#3a1e2a" />
        </>
      ) : (
        <g className="pig-eyes">
          <ellipse cx="47" cy="52" rx="5.5" ry="7" fill="#3a1e2a" />
          {mood === "wink" ? (
            <path d="M86 53 q 7 -7 14 0" stroke="#3a1e2a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          ) : (
            <ellipse cx="93" cy="52" rx="5.5" ry="7" fill="#3a1e2a" />
          )}
          <circle cx="49" cy="49" r="2" fill="#fff" />
          {mood !== "wink" && <circle cx="95" cy="49" r="2" fill="#fff" />}
        </g>
      )}
      {/* 鼻 */}
      <ellipse cx="70" cy="76" rx="21" ry="14" fill="url(#pigSnout)" stroke="#e0628c" strokeWidth="2.5" />
      <ellipse cx="62" cy="76" rx="4" ry="6" fill="#b8456b" />
      <ellipse cx="78" cy="76" rx="4" ry="6" fill="#b8456b" />
      {/* 口 */}
      {mood === "shock" ? (
        <ellipse cx="70" cy="99" rx="6" ry="5" fill="#7a2944" />
      ) : (
        <path d="M60 96 q 10 8 20 0" stroke="#b8456b" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** ゲーム画面に1回だけ置く共通定義（52枚ぶんの SVG で使い回す） */
export function CardDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <defs>
        <linearGradient id="cardFace" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#fffefa" />
          <stop offset="1" stopColor="#f4eee2" />
        </linearGradient>
        <linearGradient id="cardBack" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5a8f" />
          <stop offset="0.55" stopColor="#d6286a" />
          <stop offset="1" stopColor="#9f1450" />
        </linearGradient>
        <pattern id="backPattern" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="transparent" />
          <rect x="3.5" y="3.5" width="3" height="3" fill="#ffffff" opacity="0.18" />
        </pattern>
        {(["S", "H", "D", "C"] as Suit[]).map((s) => (
          <linearGradient key={s} id={`court-${s}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={SUIT_COLOR[s]} stopOpacity="0.85" />
            <stop offset="1" stopColor={SUIT_COLOR[s]} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

export const CardBack = memo(function CardBack() {
  return (
    <svg viewBox="0 0 100 140" className="card-svg" aria-hidden>
      <rect x="1" y="1" width="98" height="138" rx="10" fill="url(#cardBack)" />
      <rect x="1" y="1" width="98" height="138" rx="10" fill="url(#backPattern)" />
      <rect x="7" y="7" width="86" height="126" rx="6" fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="2.5" />
      <circle cx="50" cy="70" r="22" fill="#fff3f7" stroke="#ffd6e4" strokeWidth="3" />
      {/* ぶたのしっぽの渦 */}
      <path
        d="M 50 70 a 3 3 0 0 1 6 0 a 6 6 0 0 1 -12 0 a 9 9 0 0 1 18 0 a 12 12 0 0 1 -24 0 a 15 15 0 0 1 28 -4"
        fill="none"
        stroke="#e83e7c"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <rect x="1" y="1" width="98" height="138" rx="10" fill="none" stroke="#7d0f3e" strokeOpacity="0.35" strokeWidth="1.5" />
    </svg>
  );
});

function CourtArt({ suit, rank }: { suit: Suit; rank: number }) {
  const color = SUIT_COLOR[suit];
  return (
    <g>
      <rect x="22" y="30" width="56" height="80" rx="8" fill={`url(#court-${suit})`} />
      <rect x="25.5" y="33.5" width="49" height="73" rx="5" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.5" />
      {/* 王冠 */}
      <path d="M36 56 l4 -14 l7 9 l3 -12 l3 12 l7 -9 l4 14 z" fill="#ffd257" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      <text x="50" y="94" textAnchor="middle" fontSize="38" fontWeight="900" fill="#fff" fontFamily="var(--font-display), sans-serif">
        {rankLabel(rank)}
      </text>
      <text x="50" y="104" textAnchor="middle" fontSize="12" fill="#fff" opacity="0.9">
        {sym(suit)}
      </text>
      <rect x="22" y="30" width="56" height="80" rx="8" fill="none" stroke={color} strokeWidth="1.5" />
    </g>
  );
}

export const CardFront = memo(function CardFront({ suit, rank }: { suit: Suit; rank: number }) {
  const color = SUIT_COLOR[suit];
  const label = rankLabel(rank);
  const isCourt = rank >= 11;
  const corner = (
    <>
      <text x="13" y="30" textAnchor="middle" fontSize={label.length > 1 ? 22 : 26} fontWeight="900" fill={color} fontFamily="var(--font-display), sans-serif" letterSpacing="-1.5">
        {label}
      </text>
      <text x="13" y="50" textAnchor="middle" fontSize="20" fill={color}>
        {sym(suit)}
      </text>
    </>
  );
  return (
    <svg viewBox="0 0 100 140" className="card-svg" aria-label={`${label}`}>
      <rect x="1" y="1" width="98" height="138" rx="10" fill="url(#cardFace)" stroke="#d9cfbd" strokeWidth="1.5" />
      {corner}
      <g transform="rotate(180 50 70)">{corner}</g>
      {isCourt ? (
        <CourtArt suit={suit} rank={rank} />
      ) : rank === 1 ? (
        <>
          <circle cx="50" cy="72" r="28" fill="none" stroke={color} strokeOpacity="0.25" strokeWidth="2" strokeDasharray="3 4" />
          <text x="50" y="96" textAnchor="middle" fontSize="68" fill={color}>
            {sym(suit)}
          </text>
        </>
      ) : (
        <Pips suit={suit} rank={rank} />
      )}
    </svg>
  );
});

// 数字カードのマーク配置（[x, y]、viewBox 100x140）。下半分は逆さに描く
const C1 = 38;
const C2 = 50;
const C3 = 62;
const T = 31;
const B = 111;
const M = 71;
const PIPS: Record<number, [number, number][]> = {
  2: [[C2, T], [C2, B]],
  3: [[C2, T], [C2, M], [C2, B]],
  4: [[C1, T], [C3, T], [C1, B], [C3, B]],
  5: [[C1, T], [C3, T], [C2, M], [C1, B], [C3, B]],
  6: [[C1, T], [C3, T], [C1, M], [C3, M], [C1, B], [C3, B]],
  7: [[C1, T], [C3, T], [C2, 50], [C1, M], [C3, M], [C1, B], [C3, B]],
  8: [[C1, T], [C3, T], [C2, 50], [C1, M], [C3, M], [C2, 92], [C1, B], [C3, B]],
  9: [[C1, T], [C3, T], [C1, 57.3], [C3, 57.3], [C2, M], [C1, 84.7], [C3, 84.7], [C1, B], [C3, B]],
  10: [[C1, T], [C3, T], [C2, 43.7], [C1, 57.3], [C3, 57.3], [C1, 84.7], [C3, 84.7], [C2, 98.3], [C1, B], [C3, B]],
};

function Pips({ suit, rank }: { suit: Suit; rank: number }) {
  const color = SUIT_COLOR[suit];
  const size = rank <= 3 ? 25 : rank <= 8 ? 21 : 18;
  return (
    <g fill={color} fontSize={size} textAnchor="middle">
      {PIPS[rank].map(([x, y], i) => (
        <text key={i} x={x} y={y + size * 0.36} transform={y > M ? `rotate(180 ${x} ${y})` : undefined}>
          {sym(suit)}
        </text>
      ))}
    </g>
  );
}

/** 両面を持つカード（親要素の rotateY で表裏が切り替わる） */
export function CardFaces({ card }: { card?: { suit: Suit; rank: number } | null }) {
  return (
    <>
      <div className="card-face card-front">{card ? <CardFront suit={card.suit} rank={card.rank} /> : null}</div>
      <div className="card-face card-back">
        <CardBack />
      </div>
    </>
  );
}
