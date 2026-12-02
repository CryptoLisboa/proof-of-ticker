import { test } from "node:test";
import assert from "node:assert/strict";
import { createLimiter } from "./limiter.ts";

test("limiter never runs more than max at once", async () => {
  const limit = createLimiter(2);
  let active = 0;
  let peak = 0;
  const task = () =>
    limit(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    });
  await Promise.all(Array.from({ length: 8 }, task));
  assert.equal(peak, 2);
});

test("limiter releases the slot when a task throws", async () => {
  const limit = createLimiter(1);
  await assert.rejects(limit(async () => { throw new Error("x"); }));
  assert.equal(await limit(async () => 7), 7);
});
