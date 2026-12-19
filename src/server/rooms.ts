// ルーム管理（すべてメモリ上。DBは使わない）
import { randomInt, randomUUID } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { takeTier } from "../game/cards";
import { Game } from "../game/engine";
import {
  AVATARS,
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  REACTIONS,
  type ClientToServer,
  type Phase,
  type PublicRoomState,
  type ResultRow,
  type RoomView,
  type ServerToClient,
  type Settings,
} from "../game/types";

type IO = Server<ClientToServer, ServerToClient>;
type Sock = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

interface SocketData {
  token: string;
  roomId?: string;
  lastReact?: number;
  name?: string;
  avatar?: string;
}

interface Player {
  id: string;
  token: string;
  name: string;
  avatar: string;
  isBot: boolean;
  sockets: Set<string>;
  leaveTimer?: NodeJS.Timeout;
}

/** 引き取り演出の長さ。大量に引き取るほど派手な演出を見せるため長くする */
const TAKE_DELAY_MS = [1600, 2100, 2800, 3500] as const;
const OFFLINE_AUTO_MS = 4000;
const LOBBY_GRACE_MS = 30_000;
const ROOM_IDLE_MS = 15 * 60_000;
const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BOT_NAMES = ["ぶたロボ", "トンキチ", "ブーちゃん", "こぶた先生", "ハムハム", "ポーク卿"];

const secureRng = () => randomInt(0, 2 ** 32) / 2 ** 32;

function cleanName(name: unknown): string {
  const s = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 12) : "";
  return s || "ななし";
}
function cleanAvatar(a: unknown): string {
  return typeof a === "string" && (AVATARS as readonly string[]).includes(a) ? a : AVATARS[0];
}

class Room {
  readonly id: string;
  hostId = "";
  settings: Settings = { ...DEFAULT_SETTINGS };
  players: Player[] = [];
  spectators = new Set<string>();
  game: Game | null = null;
  results: ResultRow[] | null = null;
  round = 0;
  turnDeadline: number | null = null;
  lastActive = Date.now();
  private timer?: NodeJS.Timeout;
  private takeTimer?: NodeJS.Timeout;

  constructor(
    id: string,
    private io: IO,
    private onEmpty: (id: string) => void,
  ) {
    this.id = id;
  }

  get phase(): Phase {
    if (this.results) return "ended";
    if (!this.game) return "lobby";
    return this.game.taking ? "taking" : "playing";
  }

  player(id: string) {
    return this.players.find((p) => p.id === id);
  }
  byToken(token: string) {
    return this.players.find((p) => p.token === token);
  }
  online(p: Player) {
    return p.isBot || p.sockets.size > 0;
  }

  // ---------- 入退室 ----------

  join(sock: Sock, name: string, avatar: string): { ok: true } | { ok: false; error: string } {
    this.lastActive = Date.now();
    sock.data.name = name;
    sock.data.avatar = avatar;
    const token = sock.data.token;
    let p = this.byToken(token);
    if (p) {
      clearTimeout(p.leaveTimer);
      p.sockets.add(sock.id);
      if (this.phase === "lobby") {
        p.name = name;
        p.avatar = avatar;
      }
    } else if (this.phase === "lobby" && this.players.length < MAX_PLAYERS) {
      p = { id: randomUUID().slice(0, 8), token, name, avatar, isBot: false, sockets: new Set([sock.id]) };
      this.players.push(p);
      if (!this.hostId || !this.player(this.hostId)) this.hostId = p.id;
    } else {
      this.spectators.add(sock.id);
    }
    sock.join(this.id);
    sock.data.roomId = this.id;
    this.ensureHost();
    this.broadcast();
    return { ok: true };
  }

  /** 明示的な退室 or 切断 */
  detach(sock: Sock, explicit: boolean) {
    sock.leave(this.id);
    sock.data.roomId = undefined;
    this.spectators.delete(sock.id);
    const p = this.byToken(sock.data.token);
    if (p) {
      p.sockets.delete(sock.id);
      if (p.sockets.size === 0) {
        if (this.phase === "lobby") {
          clearTimeout(p.leaveTimer);
          if (explicit) this.removePlayer(p.id);
          else p.leaveTimer = setTimeout(() => this.removePlayer(p!.id), LOBBY_GRACE_MS);
        } else if (this.game?.turnPlayerId === p.id) {
          // 手番中に落ちたら少し待って自動で進める
          this.scheduleTurn();
        }
      }
    }
    this.ensureHost();
    this.broadcast();
    if (this.humanConnections() === 0) this.lastActive = Date.now();
  }

  removePlayer(id: string) {
    const idx = this.players.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const [p] = this.players.splice(idx, 1);
    clearTimeout(p.leaveTimer);
    for (const sid of p.sockets) {
      const s = this.io.sockets.sockets.get(sid);
      if (s) {
        s.emit("toast", "部屋から外されました");
        s.leave(this.id);
        s.data.roomId = undefined;
      }
    }
    this.ensureHost();
    this.broadcast();
    if (this.players.filter((x) => !x.isBot).length === 0 && this.spectators.size === 0) this.onEmpty(this.id);
  }

  private ensureHost() {
    const host = this.player(this.hostId);
    if (host && !host.isBot && this.online(host)) return;
    const next = this.players.find((p) => !p.isBot && this.online(p)) ?? this.players.find((p) => !p.isBot);
    if (next) this.hostId = next.id;
  }

  humanConnections() {
    return this.players.reduce((n, p) => n + (p.isBot ? 0 : p.sockets.size), 0) + this.spectators.size;
  }

  // ---------- ロビー操作 ----------

  isHost(sock: Sock) {
    return this.byToken(sock.data.token)?.id === this.hostId;
  }

  updateSettings(sock: Sock, patch: Partial<Settings>) {
    if (!this.isHost(sock) || this.phase !== "lobby") return;
    if (patch.rule === "suit" || patch.rule === "suitOrRank") this.settings.rule = patch.rule;
    if (typeof patch.turnSeconds === "number" && [0, 10, 20, 30].includes(patch.turnSeconds)) {
      this.settings.turnSeconds = patch.turnSeconds;
    }
    this.broadcast();
  }

  addBot(sock: Sock) {
    if (!this.isHost(sock) || this.phase !== "lobby" || this.players.length >= MAX_PLAYERS) return;
    const used = new Set(this.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `CPU${this.players.length}`;
    const avatar = AVATARS[randomInt(0, AVATARS.length)];
    this.players.push({ id: randomUUID().slice(0, 8), token: randomUUID(), name, avatar, isBot: true, sockets: new Set() });
    this.broadcast();
  }

  kick(sock: Sock, id: string) {
    if (!this.isHost(sock) || this.phase !== "lobby" || id === this.hostId) return;
    this.removePlayer(id);
  }

  start(sock: Sock) {
    if (!this.isHost(sock) || this.phase !== "lobby") return;
    if (this.players.length < MIN_PLAYERS) {
      sock.emit("toast", `${MIN_PLAYERS}人以上で始められます（CPUも追加できます）`);
      return;
    }
    this.round++;
    this.results = null;
    this.game = new Game(
      this.players.map((p) => p.id),
      { ...this.settings },
      secureRng,
    );
    this.scheduleTurn();
    this.broadcast();
  }

  toLobby(sock: Sock) {
    if (!this.isHost(sock) || this.phase !== "ended") return;
    this.game = null;
    this.results = null;
    this.turnDeadline = null;
    // ロビーに戻る時点でいないプレイヤーは外す
    for (const p of [...this.players]) if (!this.online(p)) this.removePlayer(p.id);
    // 観戦していた人を空いた席に入れる
    for (const sid of [...this.spectators]) {
      if (this.players.length >= MAX_PLAYERS) break;
      const s = this.io.sockets.sockets.get(sid) as Sock | undefined;
      if (!s || this.byToken(s.data.token)) continue;
      this.spectators.delete(sid);
      this.players.push({
        id: randomUUID().slice(0, 8),
        token: s.data.token,
        name: s.data.name ?? "ななし",
        avatar: s.data.avatar ?? AVATARS[0],
        isBot: false,
        sockets: new Set([sid]),
      });
    }
    this.broadcast();
  }

  // ---------- ゲーム進行 ----------

  act(sock: Sock, kind: "flip" | "hand", cardId: string) {
    const g = this.game;
    const p = this.byToken(sock.data.token);
    if (!g || !p || typeof cardId !== "string") return;
    const r = kind === "flip" ? g.flip(p.id, cardId) : g.playHand(p.id, cardId);
    if (!r.ok) {
      sock.emit("toast", r.error);
      return;
    }
    this.lastActive = Date.now();
    this.afterAction();
  }

  private afterAction() {
    const g = this.game!;
    clearTimeout(this.timer);
    this.turnDeadline = null;
    if (g.taking) {
      clearTimeout(this.takeTimer);
      this.takeTimer = setTimeout(() => {
        g.resolveTake();
        this.afterAction();
      }, TAKE_DELAY_MS[takeTier(g.pile.length - 1)]);
    } else if (g.isOver) {
      this.results = g.results();
    } else {
      this.scheduleTurn();
    }
    this.broadcast();
  }

  /** 手番開始時：CPU・切断中・時間切れの自動進行をセット */
  private scheduleTurn() {
    clearTimeout(this.timer);
    this.turnDeadline = null;
    const g = this.game;
    if (!g || g.isOver || g.taking) return;
    const pid = g.turnPlayerId!;
    const p = this.player(pid);
    let delay: number | null = null;
    if (!p) delay = 300;
    else if (p.isBot) delay = 900 + randomInt(0, 900);
    else if (!this.online(p)) delay = OFFLINE_AUTO_MS;
    else if (this.settings.turnSeconds > 0) {
      delay = this.settings.turnSeconds * 1000;
      this.turnDeadline = Date.now() + delay;
    }
    if (delay === null) return;
    const turnAt = g.lastAction?.seq;
    this.timer = setTimeout(() => {
      if (this.game !== g || g.lastAction?.seq !== turnAt || g.turnPlayerId !== pid) return;
      const r = g.autoMove(pid);
      if (r.ok) this.afterAction();
    }, delay);
  }

  react(sock: Sock, emoji: string) {
    if (!(REACTIONS as readonly string[]).includes(emoji)) return;
    const now = Date.now();
    if (sock.data.lastReact && now - sock.data.lastReact < 350) return;
    sock.data.lastReact = now;
    const p = this.byToken(sock.data.token);
    if (!p) return;
    this.io.to(this.id).emit("react", { playerId: p.id, emoji, id: randomUUID() });
  }

  // ---------- 配信 ----------

  private publicState(): PublicRoomState {
    const g = this.game;
    return {
      roomId: this.id,
      hostId: this.hostId,
      settings: g?.settings ?? this.settings,
      phase: this.phase,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        isBot: p.isBot,
        online: this.online(p),
        handCount: g ? g.hand(p.id).length : 0,
      })),
      spectators: this.spectators.size,
      tail: g ? g.tail.map((e) => e.slot) : [],
      pile: g ? g.pile : [],
      turnPlayerId: g && !this.results ? g.turnPlayerId : null,
      turnDeadline: this.turnDeadline,
      serverNow: Date.now(),
      lastAction: g?.lastAction ?? null,
      taking: g?.taking ?? null,
      results: this.results,
      turnNo: g?.turnNo ?? 0,
      moveLimit: g?.movesPerPlayer ?? 0,
      endReason: this.results ? (g?.endReason ?? null) : null,
      round: this.round,
    };
  }

  broadcast() {
    const pub = this.publicState();
    const sockets = this.io.sockets.adapter.rooms.get(this.id);
    if (!sockets) return;
    for (const sid of sockets) {
      const s = this.io.sockets.sockets.get(sid) as Sock | undefined;
      if (!s) continue;
      const p = this.byToken(s.data.token);
      const view: RoomView = {
        ...pub,
        you: p?.id ?? null,
        // 手札は本人にも中身を送らない（裏向きで選ぶルール）。ID と枚数だけ
        hand: p && this.game ? this.game.hand(p.id).map((c) => ({ id: c.id })) : [],
        handSeq: p && this.game ? (this.game.handSeq.get(p.id) ?? 0) : 0,
      };
      s.emit("room:state", view);
    }
  }

  dispose() {
    clearTimeout(this.timer);
    clearTimeout(this.takeTimer);
    for (const p of this.players) clearTimeout(p.leaveTimer);
  }
}

export function attachGameServer(io: IO) {
  const rooms = new Map<string, Room>();

  const removeRoom = (id: string) => {
    rooms.get(id)?.dispose();
    rooms.delete(id);
  };

  const newRoomId = () => {
    for (;;) {
      let id = "";
      for (let i = 0; i < 5; i++) id += ROOM_CHARS[randomInt(0, ROOM_CHARS.length)];
      if (!rooms.has(id)) return id;
    }
  };

  // 誰もいない部屋を掃除
  setInterval(() => {
    const now = Date.now();
    for (const [id, room] of rooms) {
      if (room.humanConnections() === 0 && now - room.lastActive > ROOM_IDLE_MS) removeRoom(id);
    }
  }, 60_000).unref();

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string" || token.length < 16 || token.length > 64) return next(new Error("bad token"));
    (socket as Sock).data.token = token;
    next();
  });

  io.on("connection", (raw) => {
    const sock = raw as Sock;

    const current = () => (sock.data.roomId ? rooms.get(sock.data.roomId) : undefined);
    const leaveCurrent = (explicit: boolean) => current()?.detach(sock, explicit);

    sock.on("room:create", (payload, ack) => {
      if (typeof ack !== "function") return;
      leaveCurrent(true);
      const id = newRoomId();
      const room = new Room(id, io, removeRoom);
      rooms.set(id, room);
      ack({ ok: true, roomId: id });
      void payload;
    });

    sock.on("room:join", (payload, ack) => {
      if (typeof ack !== "function") return;
      const id = String(payload?.roomId ?? "").toUpperCase();
      const room = rooms.get(id);
      if (!room) return ack({ ok: false, error: "部屋が見つかりません。期限切れか、コードが違うかもしれません。" });
      if (sock.data.roomId && sock.data.roomId !== id) leaveCurrent(true);
      ack(room.join(sock, cleanName(payload.name), cleanAvatar(payload.avatar)));
    });

    sock.on("room:leave", () => leaveCurrent(true));
    sock.on("room:settings", (patch) => current()?.updateSettings(sock, patch ?? {}));
    sock.on("room:addBot", () => current()?.addBot(sock));
    sock.on("room:kick", (id) => current()?.kick(sock, String(id)));
    sock.on("room:start", () => current()?.start(sock));
    sock.on("room:toLobby", () => current()?.toLobby(sock));
    sock.on("game:flip", (cardId) => current()?.act(sock, "flip", cardId));
    sock.on("game:hand", (cardId) => current()?.act(sock, "hand", cardId));
    sock.on("react", (emoji) => current()?.react(sock, emoji));
    sock.on("disconnect", () => leaveCurrent(false));
  });

  return { rooms };
}
