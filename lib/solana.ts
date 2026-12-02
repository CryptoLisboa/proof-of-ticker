import "server-only";
import { cached, fetchJson, type Cached } from "./cache";
import type { ScaledUi } from "./math";

// Mint accounts via Solana JSON-RPC (getMultipleAccounts, jsonParsed).
// Gives decimals, the Token-2022 scaled UI multiplier, pause state and
// mint authority. SOLANA_RPC_URL overrides the public endpoint.

export interface MintInfo {
  /** Owning token program id. */
  owner: string;
  decimals: number;
  /** Authority of the scaled UI amount extension, when present. */
  scaledUiAuthority: string | null;
  /** Authority of the pausable extension, when present. */
  pauseAuthority: string | null;
  mintAuthority: string | null;
  scaledUi: ScaledUi | null;
  paused: boolean;
}

interface ParsedMint {
  decimals: number;
  mintAuthority: string | null;
  extensions?: { extension: string; state?: Record<string, unknown> }[];
}

interface RpcResult {
  result?: { value: ({ owner: string; data: { parsed?: { info?: ParsedMint } } } | null)[] };
  error?: { message: string };
}

function rpcUrl(): string {
  return process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

export async function mintInfos(mints: string[]): Promise<Cached<Record<string, MintInfo | null>>> {
  const sorted = [...mints].sort();
  return cached(`rpc:mints:${sorted.join(",")}`, 60_000, async () => {
    const body = await fetchJson<RpcResult>(rpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getMultipleAccounts",
        params: [sorted, { encoding: "jsonParsed" }],
      }),
    });
    if (!body.result) throw new Error(body.error?.message ?? "RPC error");
    const out: Record<string, MintInfo | null> = {};
    sorted.forEach((mint, i) => {
      const acct = body.result!.value[i];
      const info = acct?.data?.parsed?.info;
      if (!info) {
        out[mint] = null;
        return;
      }
      const ext = (name: string) => info.extensions?.find((e) => e.extension === name)?.state;
      const s = ext("scaledUiAmountConfig");
      const p = ext("pausableConfig");
      out[mint] = {
        owner: acct!.owner,
        decimals: info.decimals,
        scaledUiAuthority: typeof s?.authority === "string" ? s.authority : null,
        pauseAuthority: typeof p?.authority === "string" ? p.authority : null,
        mintAuthority: info.mintAuthority ?? null,
        scaledUi: s
          ? {
              multiplier: Number(s.multiplier),
              newMultiplier: Number(s.newMultiplier),
              newMultiplierEffectiveTimestamp: Number(s.newMultiplierEffectiveTimestamp ?? 0),
            }
          : null,
        paused: p?.paused === true,
      };
    });
    return out;
  });
}
