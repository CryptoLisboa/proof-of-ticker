import { test } from "node:test";
import assert from "node:assert/strict";
import { evictLru, touch } from "./lru.ts";

test("eviction drops the least recently read entry", () => {
  const m = new Map([["a", 1], ["b", 2], ["c", 3]]);
  touch(m, "a");
  evictLru(m, 3);
  assert.deepEqual([...m.keys()], ["c", "a"]);
});

test("eviction skips kept entries", () => {
  const m = new Map([["a", 1], ["b", 2]]);
  evictLru(m, 2, (v) => v === 1);
  assert.deepEqual([...m.keys()], ["a"]);
});
