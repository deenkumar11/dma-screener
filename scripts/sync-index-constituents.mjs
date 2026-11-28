import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = resolve(root, "src/data/full-constituents.json");
const headers = { "User-Agent": "Mozilla/5.0 (compatible; DMA-Screener/1.0)" };

function decodeHtml(value) {
  return value
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/\s+/g, " ")
    .replace(/\[\d+\]/g, "")
    .trim();
}

function parseHtmlTables(html) {
  return [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map((table) =>
    [...table[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
      [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => decodeHtml(cell[1]))
    )
  );
}

async function getText(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${response.status} fetching ${url}`);
  return response.text();
}

async function getIndexTable(slug) {
  const html = await getText(`https://whichindex.com/indexes/${slug}/`);
  const table = parseHtmlTables(html).find((rows) => rows[0]?.includes("Ticker") && rows[0]?.includes("Company"));
  if (!table) throw new Error(`Could not find the constituent table for ${slug}`);
  const headers = table[0].map((value) => value.toLowerCase());
  const tickerIndex = headers.indexOf("ticker");
  const nameIndex = headers.indexOf("company");
  const sectorIndex = headers.indexOf("sector");
  return table.slice(1).map((row) => ({
    ticker: row[tickerIndex],
    name: row[nameIndex],
    sector: normalizeSector(row[sectorIndex]),
  })).filter((stock) => stock.ticker && stock.name);
}

function normalizeSector(value = "") {
  const normalized = value.toLowerCase();
  if (normalized.includes("technology") || normalized === "information technology" || normalized === "tech") return "Technology";
  if (normalized.includes("financial")) return "Financials";
  if (normalized.includes("health") || normalized.includes("pharma")) return "Healthcare";
  if (normalized.includes("communication")) return "Communication";
  if (normalized.includes("consumer")) return "Consumer";
  if (normalized.includes("industrial") || normalized.includes("capital goods")) return "Industrials";
  if (normalized.includes("energy") || normalized.includes("oil")) return "Energy";
  if (normalized.includes("material") || normalized.includes("mining") || normalized.includes("metal")) return "Materials";
  if (normalized.includes("utilit")) return "Utilities";
  if (normalized.includes("real estate")) return "Real Estate";
  if (normalized.includes("auto")) return "Auto";
  return "Other";
}

function parseCsvLine(line) {
  const fields = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      fields.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  fields.push(value);
  return fields;
}

function parseCsv(text) {
  return text.split(/\r?\n/).filter(Boolean).map(parseCsvLine);
}

async function getNifty100() {
  const rows = parseCsv(await getText("https://www.niftyindices.com/IndexConstituent/ind_nifty100list.csv"));
  const columns = Object.fromEntries(rows[0].map((name, index) => [name, index]));
  const stocks = rows.slice(1).filter((row) => row[columns.Series] === "EQ").map((row) => ({
    ticker: `${row[columns.Symbol]}.NS`,
    name: row[columns["Company Name"]],
    sector: normalizeSector(row[columns.Industry]),
  }));
  assertCount("Nifty 100", stocks, 100);
  return stocks;
}

function normalizeUsTicker(ticker) {
  return ticker.trim().replace(/\./g, "-").replace(/\s+/g, "-");
}

function normalizeUkTicker(ticker) {
  const clean = ticker.trim().replace(/\.$/, "");
  return `${clean}.L`;
}

function normalizeJapanTicker(ticker) {
  return `${ticker.trim().padStart(4, "0")}.T`;
}

function assertCount(label, stocks, expected) {
  if (stocks.length < expected) throw new Error(`${label}: expected at least ${expected} stocks, got ${stocks.length}`);
}

async function getSp500() {
  const rows = parseCsv(await getText("https://raw.githubusercontent.com/datasets/s-and-p-500-companies/master/data/constituents.csv"));
  const columns = Object.fromEntries(rows[0].map((name, index) => [name, index]));
  const stocks = rows.slice(1).map((row) => ({
    ticker: normalizeUsTicker(row[columns.Symbol]),
    name: row[columns.Security],
    sector: normalizeSector(row[columns["GICS Sector"]]),
  }));
  assertCount("S&P 500", stocks, 500);
  return stocks;
}

function normalizeMsciTicker(ticker, exchange, location) {
  const clean = ticker.trim().replace(/\s+/g, "-").replace(/\//g, "-");
  const venue = `${exchange} ${location}`.toLowerCase();
  const suffixes = [
    ["tokyo", ".T"], ["london", ".L"], ["six swiss", ".SW"], ["swiss exchange", ".SW"],
    ["toronto", ".TO"], ["australian", ".AX"], ["sydney", ".AX"], ["amsterdam", ".AS"],
    ["paris", ".PA"], ["euronext paris", ".PA"], ["xetra", ".DE"], ["frankfurt", ".F"],
    ["hong kong", ".HK"], ["singapore", ".SI"], ["stockholm", ".ST"], ["copenhagen", ".CO"],
    ["helsinki", ".HE"], ["oslo", ".OL"], ["milan", ".MI"], ["madrid", ".MC"],
    ["new zealand", ".NZ"], ["tel aviv", ".TA"], ["brussels", ".BR"], ["vienna", ".VI"],
    ["lisbon", ".LS"], ["warsaw", ".WA"],
  ];
  const suffix = suffixes.find(([market]) => venue.includes(market))?.[1];
  return suffix ? `${clean}${suffix}` : clean;
}

async function getMsciWorld() {
  const rows = parseCsv(await getText("https://www.ishares.com/us/products/239696/ishares-msci-world-etf/latest-holdings.csv"));
  const headerIndex = rows.findIndex((row) => row[0] === "Ticker" && row.includes("Asset Class"));
  if (headerIndex < 0) throw new Error("Could not find MSCI World holdings header");
  const columns = Object.fromEntries(rows[headerIndex].map((name, index) => [name, index]));
  const stocks = rows.slice(headerIndex + 1)
    .filter((row) => row[columns["Asset Class"]] === "Equity" && row[columns.Ticker])
    .map((row) => ({
      ticker: normalizeMsciTicker(row[columns.Ticker], row[columns.Exchange], row[columns.Location]),
      name: row[columns.Name],
      sector: normalizeSector(row[columns.Sector]),
    }));
  assertCount("MSCI World", stocks, 1200);
  return stocks;
}

const [nifty100, nasdaq100, sp500, ftse100, nikkei225, msciWorld] = await Promise.all([
  getNifty100(),
  getIndexTable("nasdaq-100").then((stocks) => stocks.map((stock) => ({ ...stock, ticker: normalizeUsTicker(stock.ticker) }))),
  getSp500(),
  getIndexTable("ftse-100").then((stocks) => stocks.map((stock) => ({ ...stock, ticker: normalizeUkTicker(stock.ticker) }))),
  getIndexTable("nikkei-225").then((stocks) => stocks.map((stock) => ({ ...stock, ticker: normalizeJapanTicker(stock.ticker) }))),
  getMsciWorld(),
]);

assertCount("Nasdaq 100", nasdaq100, 100);
assertCount("FTSE 100", ftse100, 100);
assertCount("Nikkei 225", nikkei225, 225);

const data = {
  generatedAt: new Date().toISOString(),
  sources: {
    nifty100: "NSE Indices constituent CSV",
    nasdaq100: "WhichIndex Nasdaq 100 constituents",
    sp500: "S&P 500 constituent CSV dataset",
    ftse100: "WhichIndex FTSE 100 constituents",
    nikkei225: "WhichIndex Nikkei 225 constituents",
    msciWorld: "iShares MSCI World holdings, equities only",
  },
  counts: {
    nifty100: nifty100.length,
    nasdaq100: nasdaq100.length,
    sp500: sp500.length,
    ftse100: ftse100.length,
    nikkei225: nikkei225.length,
    msciWorld: msciWorld.length,
  },
  constituents: { nifty100, nasdaq: nasdaq100, sp500, ftse100, nikkei: nikkei225, msci: msciWorld },
};

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
console.log(JSON.stringify(data.counts, null, 2));
