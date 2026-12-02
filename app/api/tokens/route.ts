import { getQuotes, getTicker, normaliseSymbol } from "@/lib/view";

export const dynamic = "force-dynamic";

// GET /api/tokens?symbol=NVDA[&quotes=0]
// Same data the page renders, as JSON. Quotes are included unless quotes=0.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const symbol = normaliseSymbol(url.searchParams.get("symbol"));
  const view = await getTicker(symbol);
  const withQuotes = url.searchParams.get("quotes") !== "0" && !view.error;
  const quotes = withQuotes ? await getQuotes(view) : null;
  return Response.json(
    {
      attribution: { text: "Data provided by CoinGecko", url: "https://www.coingecko.com" },
      ...view,
      quotes,
      quotedAt: quotes ? Date.now() : null,
    },
    { status: view.error ? 502 : 200, headers: { "cache-control": "no-store" } },
  );
}
