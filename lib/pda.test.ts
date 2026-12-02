import { test } from "node:test";
import assert from "node:assert/strict";
import { findProgramAddress } from "./pda.ts";

test("Ondo Global Markets mint_authority PDA", () => {
  // Matches the mint authority read on-chain from Ondo's NVDAon mint.
  const pda = findProgramAddress([new TextEncoder().encode("mint_authority")], "XzTT4XB8m7sLD2xi6snefSasaswsKCxx5Tifjondogm");
  assert.equal(pda, "9foMHsSDq7nMg4WPusSz9eY7tyxyukqborA8GyU5cUxD");
});
