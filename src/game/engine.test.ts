// 実行: npm test
import assert from "node:assert/strict";
import { matchReason } from "./cards";
import { Game } from "./engine";
import { DEFAULT_SETTINGS } from "./types";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

test("マッチ判定: suit ルールでは数字一致は無視", () => {
  assert.equal(matchReason({ suit: "H", rank: 3 }, { suit: "S", rank: 3 }, "suit"), null);
  assert.equal(matchReason({ suit: "H", rank: 3 }, { suit: "H", rank: 9 }, "suit"), "suit");
});

test("マッチ判定: suitOrRank ルール", () => {
  assert.equal(matchReason({ suit: "H", rank: 3 }, { suit: "S", rank: 3 }, "suitOrRank"), "rank");
  assert.equal(matchReason({ suit: "H", rank: 3 }, { suit: "H", rank: 3 }, "suitOrRank"), "both");
  assert.equal(matchReason({ suit: "H", rank: 3 }, { suit: "C", rank: 4 }, "suitOrRank"), null);
  assert.equal(matchReason(undefined, { suit: "C", rank: 4 }, "suitOrRank"), null);
});

test("52枚が配置され、IDは一意", () => {
  const g = new Game(["a", "b"], DEFAULT_SETTINGS, seeded(1));
  assert.equal(g.tail.length, 52);
  assert.equal(new Set(g.tail.map((e) => e.card.id)).size, 52);
});

test("手番以外は操作できない", () => {
  const g = new Game(["a", "b"], DEFAULT_SETTINGS, seeded(2), 0);
  const r = g.flip("b", g.tail[0].card.id);
  assert.equal(r.ok, false);
});

for (const rule of ["suit", "suitOrRank"] as const) {
  test(`全カードを使い切るまで遊べて、枚数が保存される (${rule})`, () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = new Game(["a", "b", "c"], { ...DEFAULT_SETTINGS, rule }, seeded(seed));
      let guard = 0;
      while (!g.isOver && guard++ < 1000) {
        if (g.taking) {
          const top = g.pile[g.pile.length - 1];
          const prev = g.pile[g.pile.length - 2];
          assert.ok(matchReason(prev, top, rule), "引き取りは一致したときだけ");
          g.resolveTake();
          continue;
        }
        const r = g.autoMove(g.turnPlayerId!);
        assert.ok(r.ok);
      }
      assert.ok(g.isOver);
      const total = g.tail.length + g.pile.length + [...g.hands.values()].reduce((s, h) => s + h.length, 0);
      assert.equal(total, 52);
      const res = g.results();
      assert.equal(res[0].rank, 1);
      for (let i = 1; i < res.length; i++) assert.ok(res[i].cards >= res[i - 1].cards);
    }
  });
}

test("手札があるときはしっぽからめくれない", () => {
  const g = new Game(["a", "b"], DEFAULT_SETTINGS, seeded(3), 0);
  g.hands.get("a")!.push({ id: "x", suit: "S", rank: 1 });
  assert.equal(g.flip("a", g.tail[0].card.id).ok, false);
  assert.equal(g.playHand("a", "x").ok, true);
});

test("引き取りでは自分が出した1枚が場に残る", () => {
  const g = new Game(["a", "b"], { ...DEFAULT_SETTINGS, rule: "suit" }, seeded(4), 0);
  g.pile.push({ id: "p1", suit: "H", rank: 2, by: "b", from: "tail", dx: 0, dy: 0, rot: 0 });
  g.pile.push({ id: "p2", suit: "S", rank: 5, by: "b", from: "tail", dx: 0, dy: 0, rot: 0 });
  g.hands.get("a")!.push({ id: "x", suit: "S", rank: 9 });
  const r = g.playHand("a", "x");
  assert.deepEqual(r, { ok: true, matched: "suit" });
  g.resolveTake();
  assert.equal(g.pile.length, 1);
  assert.equal(g.pile[0].suit, "S");
  assert.equal(g.pile[0].rank, 9);
  assert.equal(g.hand("a").length, 2);
  // 引き取ったカードはIDが振り直され、場で見えていたIDとは一致しない
  assert.ok(!g.hand("a").some((c) => c.id === "p1" || c.id === "p2"));
});

test("自分の番が来ると手札のIDが振り直される", () => {
  const g = new Game(["a", "b"], DEFAULT_SETTINGS, seeded(5), 0);
  g.hands.get("b")!.push({ id: "y1", suit: "C", rank: 3 }, { id: "y2", suit: "D", rank: 4 });
  const before = g.handSeq.get("b");
  g.autoMove("a");
  if (!g.taking) {
    assert.equal(g.turnPlayerId, "b");
    assert.equal(g.handSeq.get("b"), before! + 1);
    assert.ok(!g.hand("b").some((c) => c.id === "y1" || c.id === "y2"));
  }
});

test("全員が上限の手数を終えたら終了する（2人で終わらない展開でも止まる）", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = new Game(["a", "b"], DEFAULT_SETTINGS, seeded(seed), undefined, 100);
    let guard = 0;
    while (!g.isOver && guard++ < 10000) {
      if (g.taking) g.resolveTake();
      else assert.ok(g.autoMove(g.turnPlayerId!).ok);
    }
    assert.ok(g.isOver);
    assert.ok(g.moves <= 200);
    if (g.endReason === "limit") assert.equal(g.moves, 200);
  }
});

console.log(`\n${passed} tests passed`);
