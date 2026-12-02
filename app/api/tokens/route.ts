import { getQuotes, getTicker, parseSymbol } from "@/lib/view";

export const dynamic = "force-dynamic";

// GET /api/tokens?symbol=NVDA[&quotes=0]
// Same data the page renders, as JSON. Quotes are included unless quotes=0.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = parseSymbol(url.searchParams.get("symbol"));
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  const view = await getTicker(parsed.symbol);
  const withQuotes = url.searchParams.get("quotes") !== "0" && !view.error;
  const quotes = withQuotes ? await getQuotes(view) : null;
  return Response.json(
    {
      attribution: { text: "Data provided by CoinGecko", url: "https://www.coingecko.com" },
      ...view,
      quotes,
      quotedAt: quotes ? Date.now() : null,
    },
    { status: view.errorKind === "not-found" ? 404 : view.error ? 502 : 200, headers: { "cache-control": "no-store" } },
  );
}
