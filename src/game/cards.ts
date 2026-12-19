import type { Card, MatchReason, RuleMode, Suit } from "./types";

export const SUITS: Suit[] = ["S", "H", "D", "C"];

export const SUIT_SYMBOL: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
export const SUIT_NAME: Record<Suit, string> = { S: "スペード", H: "ハート", D: "ダイヤ", C: "クラブ" };
/** 4色デッキ：マーク一致ルールで見分けやすくする */
export const SUIT_COLOR: Record<Suit, string> = {
  S: "#1e2235",
  H: "#e0245e",
  D: "#f08a00",
  C: "#0f9b6c",
};

export function rankLabel(rank: number): string {
  return rank === 1 ? "A" : rank === 11 ? "J" : rank === 12 ? "Q" : rank === 13 ? "K" : String(rank);
}

export function cardLabel(c: Pick<Card, "suit" | "rank">): string {
  return `${SUIT_SYMBOL[c.suit]}${rankLabel(c.rank)}`;
}

/** 場の一番上と比べて引き取りになるか */
export function matchReason(
  top: Pick<Card, "suit" | "rank"> | undefined,
  card: Pick<Card, "suit" | "rank">,
  rule: RuleMode,
): MatchReason | null {
  if (!top) return null;
  const suit = top.suit === card.suit;
  const rank = rule === "suitOrRank" && top.rank === card.rank;
  if (suit && rank) return "both";
  if (suit) return "suit";
  if (rank) return "rank";
  return null;
}

export function sortHand(cards: Card[]): Card[] {
  const order: Record<Suit, number> = { S: 0, H: 1, D: 2, C: 3 };
  return [...cards].sort((a, b) => order[a.suit] - order[b.suit] || a.rank - b.rank);
}

/** 場の危険度（0〜4）。場の枚数が増えるほど演出が激しくなる */
export function heatLevel(pileCount: number): 0 | 1 | 2 | 3 | 4 {
  return pileCount >= 11 ? 4 : pileCount >= 8 ? 3 : pileCount >= 5 ? 2 : pileCount >= 3 ? 1 : 0;
}

/** 引き取り枚数の段階（0: 通常 / 1: 5枚〜 / 2: 10枚〜 / 3: 15枚〜） */
export function takeTier(taken: number): 0 | 1 | 2 | 3 {
  return taken >= 15 ? 3 : taken >= 10 ? 2 : taken >= 5 ? 1 : 0;
}
