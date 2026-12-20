// サーバーを起動した状態で実行: npx tsx scripts/smoke.ts [url]
// 人間2人 + CPU1人で1ゲーム最後まで自動プレイし、整合性を確認する
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { io, type Socket } from "socket.io-client";
import type { ClientToServer, RoomView, ServerToClient } from "../src/game/types";

const URL = process.argv[2] ?? "http://localhost:3000";
type S = Socket<ServerToClient, ClientToServer>;

function client(): S {
  return io(URL, { auth: { token: randomBytes(16).toString("hex") }, transports: ["websocket"] });
}

async function main() {
  const a = client();
  const b = client();
  await Promise.all([a, b].map((s) => new Promise((r) => s.on("connect", () => r(null)))));

  const roomId = await new Promise<string>((res, rej) =>
    a.emit("room:create", { name: "A", avatar: "🐷" }, (r) => (r.ok ? res(r.roomId) : rej(new Error(r.error)))),
  );
  console.log("room", roomId);

  const views = new Map<S, RoomView>();
  let ended: RoomView | null = null;
  let actions = 0;
  let takes = 0;

  const done = new Promise<void>((resolve) => {
    for (const [s, name] of [
      [a, "A"],
      [b, "B"],
    ] as const) {
      // 操作が拒否されたら内容を出す（拒否されると自分の番のまま止まるため）
      s.on("toast", (m) => console.log("toast", name, m));
      s.on("disconnect", (why) => console.log("disconnect", name, why));
      s.on("room:state", (v) => {
        views.set(s, v);
        // 裏向きカードに中身が漏れていないか
        for (const t of v.tail) assert.ok(!("suit" in t) && !("rank" in t), "tail leaks card info");
        // 手札の中身は本人にも送られない
        for (const h of v.hand) assert.deepEqual(Object.keys(h), ["id"], "hand leaks card info");
        // 手札の枚数が公開情報と一致
        const me = v.players.find((p) => p.id === v.you);
        if (me && v.phase !== "lobby") assert.equal(v.hand.length, me.handCount, `${name} hand mismatch`);
        if (v.lastAction?.kind === "take") takes = Math.max(takes, v.lastAction.seq);
        if (v.phase === "ended") {
          ended = v;
          resolve();
          return;
        }
        if (v.phase === "playing" && v.turnPlayerId === v.you) {
          setTimeout(() => {
            actions++;
            if (v.hand.length > 0) s.emit("game:hand", v.hand[Math.floor(Math.random() * v.hand.length)].id);
            else s.emit("game:flip", v.tail[Math.floor(Math.random() * v.tail.length)].id);
          }, 20);
        }
      });
    }
  });

  const join = (s: S, name: string) =>
    new Promise<void>((res, rej) => s.emit("room:join", { roomId, name, avatar: "🐰" }, (r) => (r.ok ? res() : rej(new Error(r.ok ? "" : r.error)))));
  await join(a, "A");
  await join(b, "B");
  a.emit("room:addBot");
  a.emit("room:settings", { turnSeconds: 0 });
  await new Promise((r) => setTimeout(r, 200));
  const lobby = views.get(b)!;
  assert.equal(lobby.players.length, 3);
  assert.equal(lobby.settings.turnSeconds, 0);
  // ホスト以外は設定を変えられない
  b.emit("room:settings", { turnSeconds: 30 });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(views.get(a)!.settings.turnSeconds, 0);

  // 自分の番のまま3秒以上状態が変わらなければ、もう一度出す
  const lastSeen = new Map<S, { key: string; at: number }>();
  const retry = setInterval(() => {
    for (const s of [a, b]) {
      const v = views.get(s);
      if (!v || v.phase !== "playing" || v.turnPlayerId !== v.you) continue;
      const key = `${v.lastAction?.seq}:${v.handSeq}`;
      const seen = lastSeen.get(s);
      if (!seen || seen.key !== key) {
        lastSeen.set(s, { key, at: Date.now() });
        continue;
      }
      if (Date.now() - seen.at < 3000) continue;
      console.log("retry", s === a ? "A" : "B", key);
      seen.at = Date.now();
      if (v.hand.length > 0) s.emit("game:hand", v.hand[Math.floor(Math.random() * v.hand.length)].id);
      else s.emit("game:flip", v.tail[Math.floor(Math.random() * v.tail.length)].id);
    }
  }, 1000);

  a.emit("room:start");
  const timeout = setTimeout(() => {
    console.error("timeout", views.get(a)?.phase, views.get(a)?.tail.length);
    process.exit(1);
  }, 900_000);
  await done;
  clearTimeout(timeout);
  clearInterval(retry);

  const v = ended! as RoomView;
  const total = v.players.reduce((n, p) => n + p.handCount, 0) + v.pile.length + v.tail.length;
  console.log("results", v.results, "pile", v.pile.length, "tail", v.tail.length, "end", v.endReason, "turnNo", v.turnNo, "actions", actions);
  assert.equal(total, 52, "card count conserved");
  assert.equal(v.results!.length, 3);

  // もう一回
  a.emit("room:toLobby");
  a.emit("room:start");
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(views.get(b)!.phase === "playing" || views.get(b)!.phase === "taking", true);
  assert.equal(views.get(b)!.round, 2);

  a.close();
  b.close();
  console.log("SMOKE OK");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
