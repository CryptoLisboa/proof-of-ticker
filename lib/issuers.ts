import "server-only";
import { cached, fetchJson } from "./cache";
import { findProgramAddress } from "./pda";
import type { MintInfo } from "./solana";
import type { ListStatus } from "./types";

// Official issuer sources, and how this app checks that a Solana mint
// belongs to the issuer. Every check runs live on the server.

export type IssuerKey = "xstocks" | "ondo" | "backpack";

export interface IssuerDef {
  key: IssuerKey;
  name: string;
  /** CoinGecko issuer_details.id values that map to this issuer. */
  coingeckoIssuerIds: string[];
  /** Short label for the list chip. */
  listLabel: string;
  /** Where the official source lives (shown in the UI). */
  sourceUrl: string;
  /** One-line description of the check, shown in the UI. */
  method: string;
  /** Any limitation of the check, shown in the UI. */
  limitation?: string;
  color: string;
}

const ONDO_PROGRAM = "XzTT4XB8m7sLD2xi6snefSasaswsKCxx5Tifjondogm";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export const ISSUERS: IssuerDef[] = [
  {
    key: "xstocks",
    name: "xStocks",
    coingeckoIssuerIds: ["xstocks-ecosystem"],
    listLabel: "xStocks list",
    sourceUrl: "https://api.xstocks.fi/api/v1/token",
    method: "Mint appears as a Solana deployment in the xStocks token API.",
    color: "#0e7c66",
  },
  {
    key: "backpack",
    name: "Backpack Securities",
    coingeckoIssuerIds: ["backpack-securities-ecosystem"],
    listLabel: "Backpack list",
    sourceUrl: "https://api.backpack.exchange/api/v1/assets",
    method: "Mint appears as a Solana contract address in the Backpack assets API.",
    color: "#111827",
  },
  {
    key: "ondo",
    name: "Ondo Global Markets",
    coingeckoIssuerIds: ["ondo-tokenized-assets"],
    listLabel: "Ondo program",
    sourceUrl: "https://github.com/ondoprotocol/global-markets-solana",
    method:
      "Token-2022 mint whose mint, scaled-amount and pause authorities all equal the mint_authority address derived from Ondo's Global Markets program " +
      `(${ONDO_PROGRAM}).`,
    limitation:
      "Ondo publishes its full mint list as a downloadable file at docs.ondo.finance/addresses, not as a public API, so this app checks on-chain authorities instead. That is weaker than a list: anyone creating a mint could assign these authorities to Ondo's address.",
    color: "#1e40af",
  },
];

export function issuerFor(coingeckoIssuerId: string | undefined): IssuerDef | null {
  if (!coingeckoIssuerId) return null;
  return ISSUERS.find((i) => i.coingeckoIssuerIds.includes(coingeckoIssuerId)) ?? null;
}

const LIST_TTL_MS = 30 * 60_000;

interface XstocksResponse {
  nodes?: { symbol: string; isTradingHalted?: boolean; deployments?: { address: string; network: string }[] }[];
}

async function xstocksMints() {
  return cached("list:xstocks", LIST_TTL_MS, async () => {
    const body = await fetchJson<XstocksResponse>(ISSUERS[0].sourceUrl, {}, 20_000);
    const set = new Map<string, { halted: boolean }>();
    for (const n of body.nodes ?? []) {
      for (const d of n.deployments ?? []) {
        if (d.network === "Solana") set.set(d.address.replace(/^svm:/, ""), { halted: n.isTradingHalted === true });
      }
    }
    if (set.size === 0) throw new Error("xStocks list came back empty");
    return set;
  });
}

interface BackpackAsset {
  tokens?: { blockchain: string; contractAddress: string | null }[];
}

async function backpackMints() {
  return cached("list:backpack", LIST_TTL_MS, async () => {
    const body = await fetchJson<BackpackAsset[]>(ISSUERS[1].sourceUrl, {}, 20_000);
    const set = new Set<string>();
    for (const a of body) {
      for (const t of a.tokens ?? []) {
        if (t.blockchain === "Solana" && t.contractAddress) set.add(t.contractAddress);
      }
    }
    if (set.size === 0) throw new Error("Backpack list came back empty");
    return set;
  });
}

let ondoAuthority: string | null = null;
export function ondoMintAuthority(): string {
  ondoAuthority ??= findProgramAddress([new TextEncoder().encode("mint_authority")], ONDO_PROGRAM);
  return ondoAuthority;
}


/** Check one mint against its issuer's official source. */
export async function checkListed(issuer: IssuerDef | null, mint: string, info: MintInfo | null): Promise<ListStatus> {
  const now = Date.now();
  if (!issuer) return { state: "unknown", label: "No list source", reason: "Issuer has no list configured", checkedAt: now };
  try {
    if (issuer.key === "xstocks") {
      const r = await xstocksMints();
      const hit = r.value.get(mint);
      if (!hit) return { state: "off", label: "Not on xStocks list", checkedAt: r.fetchedAt };
      return { state: "on", label: issuer.listLabel, note: hit.halted ? "Issuer marks trading halted" : undefined, checkedAt: r.fetchedAt };
    }
    if (issuer.key === "backpack") {
      const r = await backpackMints();
      return r.value.has(mint)
        ? { state: "on", label: issuer.listLabel, checkedAt: r.fetchedAt }
        : { state: "off", label: "Not on Backpack list", checkedAt: r.fetchedAt };
    }
    // Ondo: on-chain mint authority check.
    if (!info) return { state: "unknown", label: "Check unavailable", reason: "Mint account not readable", checkedAt: now };
    const pda = ondoMintAuthority();
    const ok =
      info.owner === TOKEN_2022 &&
      info.mintAuthority === pda &&
      info.extensionAuthorities.length > 0 &&
      info.extensionAuthorities.every((a) => a === pda);
    return ok
      ? { state: "on", label: issuer.listLabel, checkedAt: now }
      : { state: "off", label: "Not minted by Ondo program", checkedAt: now };
  } catch (err) {
    return {
      state: "unknown",
      label: "Check unavailable",
      reason: err instanceof Error ? err.message : "List fetch failed",
      checkedAt: now,
    };
  }
}
