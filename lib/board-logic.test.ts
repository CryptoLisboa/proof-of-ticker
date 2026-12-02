import { test } from "node:test";
import assert from "node:assert/strict";
import { pickBest } from "./board-logic.ts";

const on = { state: "on", label: "x", checkedAt: 0 } as const;
const row = (id: string, o: object = {}) => ({ id, paused: false, halted: false, list: on, ...o });

test("paused or halted rows are never Best, even when cheapest", () => {
  const rows = [row("a", { paused: true }), row("b", { halted: true }), row("c")];
  const price: Record<string, number> = { a: 1, b: 2, c: 3 };
  assert.equal(pickBest(rows, (t) => price[t.id])?.id, "c");
});

test("not-on-list and unknown rows are never Best", () => {
  const off = { state: "off", label: "x", checkedAt: 0 } as const;
  const unk = { state: "unknown", label: "x", reason: "r", checkedAt: 0 } as const;
  assert.equal(pickBest([row("a", { list: off }), row("b", { list: unk })], () => 1), null);
});

test("pickBest over an empty (filtered) view returns null", () => {
  assert.equal(pickBest([], () => 1), null);
});
