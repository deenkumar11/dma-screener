import { BASE_HEADERS } from "./_yahoo.js";

// GET /api/chart?symbol=JD.L&interval=1d&range=1y
// The symbol is a query param (not a path segment) so tickers containing
// dots, dashes or ampersands (JD.L, BRK-B, M&M.NS) never confuse routing.
export default async function handler(req, res) {
  try {
    const { symbol, ...rest } = req.query;
    if (!symbol) return res.status(400).json({ error: "Missing symbol" });

    const params = new URLSearchParams(rest).toString();
    const url =
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
      (params ? `?${params}` : "");

    const response = await fetch(url, { headers: BASE_HEADERS });
    const data = await response.json().catch(() => ({}));

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch from Yahoo Finance", detail: err.message });
  }
}
