// ─── Currency formatting ──────────────────────────────────────────────────────

const CURRENCY_CONFIG = {
  INR: { symbol: "₹", locale: "en-IN", decimals: 2 },
  USD: { symbol: "$", locale: "en-US", decimals: 2 },
  GBp: { symbol: "", suffix: "p", locale: "en-GB", decimals: 2 }, // LSE quotes in pence
  GBP: { symbol: "£", locale: "en-GB", decimals: 2 },
  JPY: { symbol: "¥", locale: "ja-JP", decimals: 0 },
  EUR: { symbol: "€", locale: "de-DE", decimals: 2 },
  CHF: { symbol: "CHF ", locale: "de-CH", decimals: 2 },
  HKD: { symbol: "HK$", locale: "en-HK", decimals: 2 },
  AUD: { symbol: "A$", locale: "en-AU", decimals: 2 },
  CAD: { symbol: "C$", locale: "en-CA", decimals: 2 },
  SGD: { symbol: "S$", locale: "en-SG", decimals: 2 },
};

export function currencySymbol(currency = "USD") {
  if (currency === "GBp") return "£";
  return (CURRENCY_CONFIG[currency]?.symbol ?? currency + " ");
}

export function fmtPrice(n, currency = "USD") {
  if (n == null || Number.isNaN(Number(n))) return "—";
  const cfg = CURRENCY_CONFIG[currency] || { symbol: currency + " ", locale: "en-US", decimals: 2 };
  const formatted = Number(n).toLocaleString(cfg.locale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  });
  return cfg.symbol + formatted + (cfg.suffix || "");
}

export const fmtINR = (n) => fmtPrice(n, "INR");

export const fmt2 = (n) => (n != null ? Number(n).toFixed(2) : "—");

export function fmtVol(n, currency = "USD") {
  if (!n) return "—";
  if (currency === "INR") {
    if (n >= 1e7) return (n / 1e7).toFixed(1) + " Cr";
    if (n >= 1e5) return (n / 1e5).toFixed(1) + "L";
    return n.toLocaleString("en-IN");
  }
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return n.toLocaleString("en-US");
}

export const timeAgo = (ts) => {
  const s = Math.floor((Date.now() - ts * 1000) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
};

// ─── Moving-average maths ─────────────────────────────────────────────────────

const PERIODS = [50, 100, 200];

// Simple moving average of the last `n` values; null if not enough history.
export function sma(values, n) {
  if (values.length < n) return null;
  let sum = 0;
  for (let i = values.length - n; i < values.length; i++) sum += values[i];
  return sum / n;
}

// ─── Data fetching ────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, tries = 3) {
  let lastErr;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
      // 429 / 5xx are worth retrying; other 4xx (e.g. 404 bad ticker) are not
      if (res.status !== 429 && res.status < 500) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
    await sleep(600 * (attempt + 1));
  }
  throw lastErr;
}

export async function fetchStockData(stock) {
  try {
    const res = await fetchWithRetry(
      `/api/chart?symbol=${encodeURIComponent(stock.ticker)}&interval=1d&range=1y&includePrePost=false`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const r = data?.chart?.result?.[0];
    const quote = r?.indicators?.quote?.[0];
    if (!r || !quote) return null;

    // Keep close & volume aligned, dropping days with no close
    const closes = [];
    const vols = [];
    (quote.close || []).forEach((c, i) => {
      if (c != null) {
        closes.push(c);
        vols.push(quote.volume?.[i] ?? 0);
      }
    });
    if (closes.length < 30) return null;

    const currency = r.meta?.currency || "USD";
    const price = closes[closes.length - 1];
    const prev = closes[closes.length - 2];
    const change = prev ? ((price - prev) / prev) * 100 : 0;

    const result = { ...stock, price, prev, change, currency };

    // dmaN / pctBelowN for every period. null when there isn't enough history
    // (e.g. recently listed stocks) rather than a misleading shorter average.
    for (const p of PERIODS) {
      const avg = sma(closes, p);
      result[`dma${p}`] = avg;
      result[`pctBelow${p}`] = avg != null ? ((price - avg) / avg) * 100 : null;
    }

    const volume = vols[vols.length - 1] || 0;
    const last20 = vols.slice(-20);
    const avgVol = last20.length ? last20.reduce((a, b) => a + b, 0) / last20.length : 0;

    result.volume = volume;
    result.avgVol = avgVol;
    result.sparkline = closes.slice(-30).map((c, i) => ({ i, v: c }));
    return result;
  } catch {
    return null;
  }
}

function parseQuote(q) {
  return {
    trailingPE: q.trailingPE ?? null,
    forwardPE: q.forwardPE ?? null,
    trailingEPS: q.epsTrailingTwelveMonths ?? null,
    forwardEPS: q.epsForward ?? null,
    marketCap: q.marketCap ?? null,
    // Yahoo's `dividendYield` is already a percentage; the trailing-annual one is a fraction.
    divYield:
      q.dividendYield != null
        ? q.dividendYield
        : q.trailingAnnualDividendYield != null
        ? q.trailingAnnualDividendYield * 100
        : null,
  };
}

// Fundamentals for many tickers at once → { [ticker]: {...} }
export async function fetchFundamentalsBatch(tickers) {
  const out = {};
  const CHUNK = 40;
  for (let i = 0; i < tickers.length; i += CHUNK) {
    const chunk = tickers.slice(i, i + CHUNK);
    try {
      const res = await fetch(`/api/quote?symbols=${encodeURIComponent(chunk.join(","))}`);
      if (!res.ok) continue;
      const data = await res.json();
      for (const q of data?.quoteResponse?.result || []) {
        out[q.symbol] = parseQuote(q);
      }
    } catch {
      /* fundamentals are best-effort */
    }
  }
  return out;
}

export async function fetchFundamentals(stock) {
  const map = await fetchFundamentalsBatch([stock.ticker]);
  return map[stock.ticker] || {};
}

export async function fetchStockNews(stock) {
  try {
    const res = await fetch(
      `/api/search?q=${encodeURIComponent(stock.name)}&newsCount=8&quotesCount=0`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.news || []).map((n) => ({
      title: n.title,
      link: n.link,
      publisher: n.publisher,
      time: n.providerPublishTime,
      summary: n.summary || "",
    }));
  } catch {
    return [];
  }
}
