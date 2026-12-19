// クライアントとサーバーで共有する型定義

export type Suit = "S" | "H" | "D" | "C";

export interface Card {
  /** カード固有ID（裏向きの間は中身を推測できないランダム値） */
  id: string;
  suit: Suit;
  /** 1(A) 〜 13(K) */
  rank: number;
}

/** suit: 同じマークのみ / suitOrRank: 同じマーク or 同じ数字（ローカルルール） */
export type RuleMode = "suit" | "suitOrRank";

export interface Settings {
  rule: RuleMode;
  /** 1手の持ち時間（秒）。0 = 無制限 */
  turnSeconds: number;
}

export const DEFAULT_SETTINGS: Settings = {
  rule: "suitOrRank",
  turnSeconds: 20,
};

/** 1人あたりの手数の上限。全員がこの手数を終えたらゲーム終了 */
export const MOVES_PER_PLAYER = 100;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** 円（しっぽ）に並んだ裏向きカード。中身は含まない */
export interface TailSlot {
  id: string;
  /** ステージ中央を(50,50)とした%座標 */
  x: number;
  y: number;
  rot: number;
  /** 渦の外側からの並び順 */
  order: number;
}

export interface PileCard extends Card {
  /** 場での散らばり */
  dx: number;
  dy: number;
  rot: number;
  /** 誰が出したか */
  by: string;
  from: "tail" | "hand";
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  online: boolean;
  handCount: number;
}

export type MatchReason = "suit" | "rank" | "both";

export type LastAction =
  | { seq: number; kind: "flip" | "hand"; by: string; cardId: string; matched: MatchReason | null }
  | { seq: number; kind: "take"; by: string; cardIds: string[]; count: number };

export type Phase = "lobby" | "playing" | "taking" | "ended";

export interface ResultRow {
  playerId: string;
  rank: number;
  cards: number;
}

export interface PublicRoomState {
  roomId: string;
  hostId: string;
  settings: Settings;
  phase: Phase;
  players: PublicPlayer[];
  spectators: number;
  tail: TailSlot[];
  pile: PileCard[];
  turnPlayerId: string | null;
  /** サーバー時刻基準の締切(ms epoch)。クライアントは serverNow との差で補正 */
  turnDeadline: number | null;
  serverNow: number;
  lastAction: LastAction | null;
  /** 引き取り演出中の情報 */
  taking: { by: string; reason: MatchReason } | null;
  results: ResultRow[] | null;
  /** 何手目か（1人あたり。1始まり）と上限 */
  turnNo: number;
  moveLimit: number;
  /** 終了理由 */
  endReason: "tail" | "limit" | null;
  round: number;
}

/** 各クライアント向けに個別に付与される情報 */
export interface PrivateView {
  you: string | null;
  /** 自分の手札。本人にも裏向きなので ID だけ（シャッフルのたびに振り直される） */
  hand: { id: string }[];
  /** 手札をシャッフルした回数（演出用） */
  handSeq: number;
}

export type RoomView = PublicRoomState & PrivateView;

export interface ClientToServer {
  "room:create": (
    payload: { name: string; avatar: string },
    ack: (res: { ok: true; roomId: string } | { ok: false; error: string }) => void,
  ) => void;
  "room:join": (
    payload: { roomId: string; name: string; avatar: string },
    ack: (res: { ok: true } | { ok: false; error: string }) => void,
  ) => void;
  "room:leave": () => void;
  "room:settings": (patch: Partial<Settings>) => void;
  "room:addBot": () => void;
  "room:kick": (playerId: string) => void;
  "room:start": () => void;
  "room:toLobby": () => void;
  "game:flip": (cardId: string) => void;
  "game:hand": (cardId: string) => void;
  react: (emoji: string) => void;
}

export interface ServerToClient {
  "room:state": (view: RoomView) => void;
  react: (payload: { playerId: string; emoji: string; id: string }) => void;
  toast: (message: string) => void;
}

export const REACTIONS = ["🐷", "😂", "😱", "👏", "🔥", "🙏"] as const;
export const AVATARS = ["🐷", "🐰", "🐻", "🦊", "🐼", "🐸", "🐱", "🐶", "🐨", "🐯"] as const;
