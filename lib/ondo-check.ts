// Pure Ondo checks (no network).
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export interface OndoAuthorities {
  owner: string;
  mintAuthority: string | null;
  scaledUiAuthority: string | null;
  pauseAuthority: string | null;
}

/** All three authorities must be present and equal the derived address. */
export function ondoAuthoritiesOk(a: OndoAuthorities, pda: string): boolean {
  return a.owner === TOKEN_2022 && a.mintAuthority === pda && a.scaledUiAuthority === pda && a.pauseAuthority === pda;
}

/** Split one CSV record, honouring double quotes. */
function splitRow(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Solana mints from Ondo's published CSV (column "Solana Deployed Address"). */
export function parseOndoCsv(text: string): Set<string> {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const head = splitRow(lines[0] ?? "").map((h) => h.trim());
  const col = head.indexOf("Solana Deployed Address");
  const set = new Set<string>();
  if (col < 0) return set;
  for (const l of lines.slice(1)) {
    const v = splitRow(l)[col]?.trim();
    if (v && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) set.add(v);
  }
  return set;
}
