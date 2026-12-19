"use client";
// ブラウザ側の共通処理：プレイヤー識別子、ソケット接続
import { io, type Socket } from "socket.io-client";
import { AVATARS, type ClientToServer, type ServerToClient } from "@/game/types";

export type GameSocket = Socket<ServerToClient, ClientToServer>;

const KEY_TOKEN = "bt:token";
const KEY_NAME = "bt:name";
const KEY_AVATAR = "bt:avatar";

function randomToken() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function getToken(): string {
  let t = localStorage.getItem(KEY_TOKEN);
  if (!t) {
    t = randomToken();
    localStorage.setItem(KEY_TOKEN, t);
  }
  return t;
}

export interface Profile {
  name: string;
  avatar: string;
}

export function loadProfile(): Profile {
  const avatar = localStorage.getItem(KEY_AVATAR);
  return {
    name: localStorage.getItem(KEY_NAME) ?? "",
    avatar: avatar && (AVATARS as readonly string[]).includes(avatar) ? avatar : AVATARS[0],
  };
}

export function saveProfile(p: Profile) {
  localStorage.setItem(KEY_NAME, p.name.trim().slice(0, 12));
  localStorage.setItem(KEY_AVATAR, p.avatar);
}

let socket: GameSocket | null = null;

/** アプリ全体で1本のソケットを共有（ページ遷移しても切れない） */
export function getSocket(): GameSocket {
  if (!socket) {
    socket = io({
      auth: { token: getToken() },
      transports: ["websocket", "polling"],
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });
  }
  return socket;
}
