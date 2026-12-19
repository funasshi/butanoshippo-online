// ゲームロジック本体（純粋なロジック。通信やタイマーは持たない）
import { matchReason, SUITS } from "./cards";
import { MOVES_PER_PLAYER, type Card, type LastAction, type MatchReason, type PileCard, type ResultRow, type Settings, type TailSlot } from "./types";

export type Rng = () => number;

const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";
function randomId(rng: Rng, len = 10): string {
  let s = "";
  for (let i = 0; i < len; i++) s += ID_CHARS[Math.floor(rng() * ID_CHARS.length)];
  return s;
}

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createDeck(rng: Rng): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (let rank = 1; rank <= 13; rank++) deck.push({ id: randomId(rng), suit, rank });
  return shuffle(deck, rng);
}

/**
 * カードを「ぶたのしっぽ」のように外側から内側へ巻く渦巻き状に並べる。
 * 弧長がほぼ等間隔になるよう角度刻みを調整する。
 */
export function layoutTail(n: number, rng: Rng): Omit<TailSlot, "id">[] {
  const rOuter = 37;
  const rInner = 16.5;
  const turns = 2.05;
  const totalTheta = turns * Math.PI * 2;
  const k = (rOuter - rInner) / totalTheta;
  const thetaFor = (s: number) => {
    let t = 0;
    for (let i = 1; i < n; i++) t += s / Math.max(rOuter - k * t, 1);
    return t;
  };
  // 弧長ステップ s を二分探索
  let lo = 0.1;
  let hi = 20;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (thetaFor(mid) > totalTheta) hi = mid;
    else lo = mid;
  }
  const s = lo;
  const start = -Math.PI / 2;
  const slots: Omit<TailSlot, "id">[] = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    const r = rOuter - k * t;
    const ang = start + t;
    const jitter = () => (rng() - 0.5) * 1.1;
    slots.push({
      x: 50 + r * Math.cos(ang) + jitter(),
      y: 50 + r * Math.sin(ang) + jitter(),
      rot: (ang * 180) / Math.PI + 90 + (rng() - 0.5) * 14,
      order: i,
    });
    t += s / Math.max(r, 1);
  }
  return slots;
}

export interface TailEntry {
  slot: TailSlot;
  card: Card;
}

export type ActionResult = { ok: true; matched: MatchReason | null } | { ok: false; error: string };

export class Game {
  readonly settings: Settings;
  readonly order: string[];
  tail: TailEntry[];
  pile: PileCard[] = [];
  hands = new Map<string, Card[]>();
  /** 手札をシャッフル（IDを振り直し）した回数。クライアントの演出用 */
  handSeq = new Map<string, number>();
  turnIndex: number;
  taking: { by: string; reason: MatchReason } | null = null;
  lastAction: LastAction | null = null;
  /** 全員合計の手数 */
  moves = 0;
  readonly movesPerPlayer: number;
  private seq = 0;
  private rng: Rng;

  constructor(playerIds: string[], settings: Settings, rng: Rng = Math.random, startIndex?: number, movesPerPlayer = MOVES_PER_PLAYER) {
    if (playerIds.length < 1) throw new Error("no players");
    this.rng = rng;
    this.settings = settings;
    this.order = [...playerIds];
    for (const id of playerIds) {
      this.hands.set(id, []);
      this.handSeq.set(id, 0);
    }
    const deck = createDeck(rng);
    const slots = layoutTail(deck.length, rng);
    this.tail = deck.map((card, i) => ({ card, slot: { ...slots[i], id: card.id } }));
    this.turnIndex = startIndex ?? Math.floor(rng() * playerIds.length);
    this.movesPerPlayer = movesPerPlayer;
  }

  get turnPlayerId(): string | null {
    if (this.isOver) return null;
    return this.order[this.turnIndex] ?? null;
  }

  get top(): PileCard | undefined {
    return this.pile[this.pile.length - 1];
  }

  get isOver(): boolean {
    return this.endReason !== null;
  }

  /** しっぽがなくなるか、全員が上限の手数を終えたら終了 */
  get endReason(): "tail" | "limit" | null {
    if (this.taking) return null;
    if (this.tail.length === 0) return "tail";
    if (this.moves >= this.movesPerPlayer * this.order.length) return "limit";
    return null;
  }

  /** いま何手目か（1人あたり、1始まり） */
  get turnNo(): number {
    return Math.min(this.movesPerPlayer, Math.floor(this.moves / this.order.length) + 1);
  }

  hand(pid: string): Card[] {
    return this.hands.get(pid) ?? [];
  }

  /**
   * 手札を混ぜ、IDも振り直す。
   * 手札は本人にも裏向きなので、並び順やIDからどのカードか推測できないようにする。
   */
  shuffleHand(pid: string) {
    const hand = this.hand(pid);
    if (hand.length === 0) return;
    const mixed = shuffle(hand, this.rng).map((c) => ({ ...c, id: randomId(this.rng) }));
    this.hands.set(pid, mixed);
    this.handSeq.set(pid, (this.handSeq.get(pid) ?? 0) + 1);
  }

  private check(pid: string): string | null {
    if (this.isOver) return "ゲームは終了しています";
    if (this.taking) return "引き取り中です";
    if (this.turnPlayerId !== pid) return "あなたの番ではありません";
    return null;
  }

  private place(card: Card, by: string, from: PileCard["from"]): MatchReason | null {
    const matched = matchReason(this.top, card, this.settings.rule);
    this.pile.push({
      ...card,
      by,
      from,
      dx: (this.rng() - 0.5) * 5,
      dy: (this.rng() - 0.5) * 5,
      rot: (this.rng() - 0.5) * 56,
    });
    return matched;
  }

  private afterPlace(pid: string, matched: MatchReason | null) {
    if (matched) {
      this.taking = { by: pid, reason: matched };
    } else {
      this.advance();
    }
  }

  /** しっぽからめくる（手札がない人だけ） */
  flip(pid: string, cardId: string): ActionResult {
    const err = this.check(pid);
    if (err) return { ok: false, error: err };
    if (this.hand(pid).length > 0) return { ok: false, error: "手札があるときは手札から出してください" };
    const idx = this.tail.findIndex((e) => e.card.id === cardId);
    if (idx < 0) return { ok: false, error: "そのカードはありません" };
    const [entry] = this.tail.splice(idx, 1);
    const matched = this.place(entry.card, pid, "tail");
    this.moves++;
    this.lastAction = { seq: ++this.seq, kind: "flip", by: pid, cardId, matched };
    this.afterPlace(pid, matched);
    return { ok: true, matched };
  }

  /** 手札から出す（裏向きのまま選ぶ） */
  playHand(pid: string, cardId: string): ActionResult {
    const err = this.check(pid);
    if (err) return { ok: false, error: err };
    const hand = this.hand(pid);
    const idx = hand.findIndex((c) => c.id === cardId);
    if (idx < 0) return { ok: false, error: "そのカードは手札にありません" };
    const [card] = hand.splice(idx, 1);
    const matched = this.place(card, pid, "hand");
    this.moves++;
    this.lastAction = { seq: ++this.seq, kind: "hand", by: pid, cardId, matched };
    this.afterPlace(pid, matched);
    return { ok: true, matched };
  }

  /**
   * 引き取り演出が終わったらサーバーから呼ぶ。
   * 自分が出した1枚（場のいちばん上）は場に残し、それ以外をすべて引き取る。
   */
  resolveTake(): boolean {
    if (!this.taking) return false;
    const by = this.taking.by;
    const keep = this.pile[this.pile.length - 1];
    const taken = this.pile.slice(0, -1).map(({ id, suit, rank }) => ({ id, suit, rank }));
    this.hand(by).push(...taken);
    this.pile = keep ? [keep] : [];
    this.taking = null;
    this.lastAction = { seq: ++this.seq, kind: "take", by, cardIds: taken.map((c) => c.id), count: taken.length };
    // 引き取ったカードも裏向きの手札に混ぜる
    this.shuffleHand(by);
    this.advance();
    return true;
  }

  private advance() {
    this.turnIndex = (this.turnIndex + 1) % this.order.length;
    // 自分の番が来たら手札をシャッフル
    const next = this.order[this.turnIndex];
    if (next && !this.isOver) this.shuffleHand(next);
  }

  /** 時間切れ・CPU・切断時の自動手：手札があれば手札から、なければしっぽからランダムに */
  autoMove(pid: string): ActionResult {
    const hand = this.hand(pid);
    if (hand.length > 0) return this.playHand(pid, hand[Math.floor(this.rng() * hand.length)].id);
    if (this.tail.length === 0) return { ok: false, error: "no cards" };
    const e = this.tail[Math.floor(this.rng() * this.tail.length)];
    return this.flip(pid, e.card.id);
  }

  results(): ResultRow[] {
    const rows = this.order.map((pid) => ({ playerId: pid, cards: this.hand(pid).length, rank: 0 }));
    rows.sort((a, b) => a.cards - b.cards);
    rows.forEach((r, i) => {
      r.rank = i > 0 && rows[i - 1].cards === r.cards ? rows[i - 1].rank : i + 1;
    });
    return rows;
  }
}
