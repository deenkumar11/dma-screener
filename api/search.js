import { BASE_HEADERS } from "./_yahoo.js";

export default async function handler(req, res) {
  try {
    const params = new URLSearchParams(req.query).toString();
    const url = `https://query2.finance.yahoo.com/v1/finance/search?${params}`;
    const response = await fetch(url, { headers: BASE_HEADERS });
    const data = await response.json().catch(() => ({}));

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "s-maxage=300");
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
