import { test } from "node:test";
import assert from "node:assert/strict";
import { BUSY, createBoundedQueue } from "./quote-queue.ts";

test("queue returns BUSY beyond max pending, without throwing", async () => {
  const q = createBoundedQueue(2, () => 0);
  const gate = new Promise<void>((r) => setTimeout(r, 20));
  const a = q.run("a", async () => (await gate, 1));
  const b = q.run("b", async () => (await gate, 2));
  const c = await q.run("c", async () => 3);
  assert.equal(c, BUSY);
  assert.deepEqual(await Promise.all([a, b]), [1, 2]);
  assert.equal(await q.run("c", async () => 3), 3);
});

test("queue coalesces identical in-flight keys", async () => {
  const q = createBoundedQueue(5, () => 0);
  let calls = 0;
  const fn = async () => (calls++, "x");
  const r = await Promise.all([q.run("k", fn), q.run("k", fn), q.run("k", fn)]);
  assert.deepEqual(r, ["x", "x", "x"]);
  assert.equal(calls, 1);
  assert.equal(q.pending, 0);
});

test("a failing run does not block the next one", async () => {
  const q = createBoundedQueue(5, () => 0);
  await assert.rejects(q.run("a", async () => { throw new Error("no"); }));
  assert.equal(await q.run("b", async () => 2), 2);
});
