# DMA Screener

A free, real-time stock screener for global indices that identifies stocks trading below their 50-, 100-, or 200-day moving average — with live prices, DMA gap analysis, sparkline charts, and the latest news per stock.


**Completely free. No API keys. No login. No cost.**

---

## Features

- Complete constituent universes for Nifty 100, Nasdaq 100, S&P 500, FTSE 100, and Nikkei 225; a broad equity list for MSCI World
- Live 50, 100, and 200 DMA filters — fetches 1 year of daily prices and calculates each simple moving average in real time
- Sparkline charts — 30-day price trend on every card
- News per stock — click any card to pull latest headlines from Yahoo Finance
- Sector filter — Banking, IT, Auto, Pharma, FMCG, Metal, Energy, Infra, Telecom
- Smart sorting — by % below DMA, daily change, price, or volume ratio
- Progress loader — shows % fetched while the stocks load
- Dark sleek UI — React 18 + Tailwind CSS v3

---

## Tech Stack

| Layer     | Choice                          |
|-----------|---------------------------------|
| Framework | React 18 (Vite)                 |
| Styling   | Tailwind CSS v3                 |
| Data      | Yahoo Finance public API (free) |
| Deploy    | Vercel / Netlify (free tier)    |

---

## Project Structure

```
dma-screener/
├── api/                    # Vercel serverless proxies to Yahoo Finance
│   ├── _yahoo.js           # shared headers + crumb/cookie session
│   ├── chart.js            # GET /api/chart?symbol=TCS.NS&interval=1d&range=1y
│   ├── quote.js            # GET /api/quote?symbols=A,B,C  (P/E, EPS, mkt cap)
│   └── search.js           # GET /api/search?q=...         (news)
├── src/
│   ├── components/         # Navbar, IndexSelector, StatsRow, FiltersBar, StockCard, StockModal, ...
│   ├── data/indices.js     # All indices, tickers, sectors, sector colours
│   ├── hooks/useStockScreener.js
│   ├── utils/stock.js      # fetching, SMA maths, formatters
│   ├── App.jsx
│   └── main.jsx
├── vite.config.js          # runs /api/*.js locally in dev, same as Vercel in prod
└── vercel.json
```

---

## Getting Started

```bash
# Install
npm install

# Dev server
npm run dev
# → http://localhost:5173  (the /api routes run locally via a Vite plugin)

# Production build
npm run build
```

---

## Deploy for Free

### Vercel
1. Push to GitHub
2. vercel.com → Import → Deploy (done in ~60s)

### Netlify
1. Push to GitHub
2. app.netlify.com → New site → Build: `npm run build` → Publish: `dist`

---

## Adding More Stocks

Edit `src/data/indices.js`:
```js
{ ticker: "ADANIENT.NS", name: "Adani Enterprises", sector: "Infra" },
```
Any `.NS` suffix = NSE stock on Yahoo Finance.

## Refreshing Index Constituents

Run `npm run sync:indices` to regenerate `src/data/full-constituents.json` from the public constituent sources in `scripts/sync-index-constituents.mjs`. This refresh does not require an API key.

---

## Disclaimer

For educational purposes only. Not financial advice.

## License

MIT
