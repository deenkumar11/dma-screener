export default async function handler(req, res) {
  try {
    // [...ticker] captures everything after /api/chart/ including dots
    // e.g. /api/chart/JD.L?interval=1d  → ticker = ["JD.L"]
    // e.g. /api/chart/BRK-B?interval=1d → ticker = ["BRK-B"]
    const tickerParts = req.query.ticker;
    const ticker = Array.isArray(tickerParts) ? tickerParts.join("/") : tickerParts;

    // Forward all other query params (interval, range, includePrePost, etc.)
    const { ticker: _t, ...rest } = req.query;
    const params = new URLSearchParams(rest).toString();

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}${params ? "?" + params : ""}`;

    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://finance.yahoo.com/",
      },
    });

    const data = await response.json();
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch from Yahoo Finance", detail: err.message });
  }
}
