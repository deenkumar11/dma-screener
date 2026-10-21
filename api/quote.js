import { BASE_HEADERS, getSession } from "./_yahoo.js";

// GET /api/quote?symbols=TCS.NS,INFY.NS   (comma separated, batch friendly)
async function callYahoo(params, s) {
  const url = `https://query1.finance.yahoo.com/v7/finance/quote?${params}&crumb=${encodeURIComponent(s.crumb)}`;
  return fetch(url, { headers: { ...BASE_HEADERS, Cookie: s.cookie } });
}

export default async function handler(req, res) {
  try {
    const { symbols } = req.query;
    if (!symbols) return res.status(400).json({ error: "Missing symbols" });
    const params = new URLSearchParams({ symbols }).toString();

    let s = await getSession();
    let response = await callYahoo(params, s);
    if (response.status === 401 || response.status === 403) {
      s = await getSession(true); // crumb expired — refresh once
      response = await callYahoo(params, s);
    }
    const data = await response.json().catch(() => ({}));

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "s-maxage=900"); // PE/EPS rarely change
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
