import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cheapestIndex,
  effectiveMultiplier,
  effectivePrice,
  extraCost,
  premium,
  toUiAmount,
  usdcToBaseUnits,
} from "./math.ts";

const close = (a: number | null, b: number, eps = 1e-9) => {
  assert.ok(a != null, "expected a number");
  assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
};

test("usdcToBaseUnits uses 6 decimals", () => {
  assert.equal(usdcToBaseUnits(100), "100000000");
  assert.equal(usdcToBaseUnits(10_000), "10000000000");
});

test("toUiAmount applies decimals and multiplier", () => {
  close(toUiAmount("250000000", 8), 2.5);
  close(toUiAmount(2_000_000n, 6, 1.5), 3);
});

test("effectiveMultiplier switches once the new multiplier is live", () => {
  const s = { multiplier: 1, newMultiplier: 10, newMultiplierEffectiveTimestamp: 1000 };
  assert.equal(effectiveMultiplier(s, 999), 1);
  assert.equal(effectiveMultiplier(s, 1000), 10);
  assert.equal(effectiveMultiplier({ ...s, newMultiplierEffectiveTimestamp: 0 }, 5000), 1);
  assert.equal(effectiveMultiplier(null, 5000), 1);
});

test("effectivePrice is USDC in over tokens out", () => {
  close(effectivePrice(1000, 4), 250);
  assert.equal(effectivePrice(1000, 0), null);
  assert.equal(effectivePrice(0, 4), null);
});

test("premium and discount against the reference", () => {
  close(premium(101, 100), 0.01);
  close(premium(99, 100), -0.01);
  assert.equal(premium(null, 100), null);
  assert.equal(premium(100, null), null);
  assert.equal(premium(100, 0), null);
});

test("extraCost is the share of the order paid over reference", () => {
  // Paying 1% over on $1,010 buys $1,000 of reference value: $10 extra.
  close(extraCost(0.01, 1010), 10);
  close(extraCost(-0.02, 980), -20);
  assert.equal(extraCost(null, 100), null);
});

test("cheapestIndex skips missing quotes", () => {
  assert.equal(cheapestIndex([null, 101, 100.5, null]), 2);
  assert.equal(cheapestIndex([null, null]), -1);
});
