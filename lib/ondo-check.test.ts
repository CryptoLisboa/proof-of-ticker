import { test } from "node:test";
import assert from "node:assert/strict";
import { ondoAuthoritiesOk, parseOndoCsv, TOKEN_2022 } from "./ondo-check.ts";

const P = "9foMHsSDq7nMg4WPusSz9eY7tyxyukqborA8GyU5cUxD";
const ok = { owner: TOKEN_2022, mintAuthority: P, scaledUiAuthority: P, pauseAuthority: P };

test("Ondo check passes only with all three authorities equal to the PDA", () => {
  assert.equal(ondoAuthoritiesOk(ok, P), true);
  assert.equal(ondoAuthoritiesOk({ ...ok, pauseAuthority: null }, P), false);
  assert.equal(ondoAuthoritiesOk({ ...ok, scaledUiAuthority: null }, P), false);
  assert.equal(ondoAuthoritiesOk({ ...ok, mintAuthority: "x" }, P), false);
  assert.equal(ondoAuthoritiesOk({ ...ok, owner: "x" }, P), false);
});

test("parseOndoCsv reads the Solana column, handles quotes and junk", () => {
  const csv = '﻿Name,Symbol,Solana Deployed Address\r\n"Nvidia, Inc",NVDAon,gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo\nX,Xon,\nY,Yon,not an address\n';
  assert.deepEqual([...parseOndoCsv(csv)], ["gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo"]);
  assert.equal(parseOndoCsv("a,b\n1,2").size, 0);
});
