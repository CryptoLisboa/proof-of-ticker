import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSymbol } from "./symbol.ts";

test("parseSymbol: empty defaults, valid passes, invalid errors", () => {
  assert.deepEqual(parseSymbol(null), { ok: true, symbol: "NVDA", defaulted: true });
  assert.deepEqual(parseSymbol("  "), { ok: true, symbol: "NVDA", defaulted: true });
  assert.deepEqual(parseSymbol("brk.b"), { ok: true, symbol: "BRK.B", defaulted: false });
  assert.equal(parseSymbol("1ABC").ok, false);
  assert.equal(parseSymbol("A;DROP").ok, false);
  assert.equal(parseSymbol("TOOLONGSYMBOL").ok, false);
});
