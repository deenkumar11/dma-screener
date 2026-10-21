import { useState, useEffect } from "react";
import { fmtPrice, fmt2, fmtVol, timeAgo, currencySymbol, fetchStockNews, fetchFundamentals } from "../utils/stock";
import { SECTOR_COLORS } from "../data/indices";
import Sparkline from "./Sparkline";

const CURRENCY_LABELS = {
  INR: "₹ INR", USD: "$ USD", GBp: "p GBX",
  GBP: "£ GBP", JPY: "¥ JPY", EUR: "€ EUR",
  CHF: "CHF", AUD: "A$ AUD", CAD: "C$ CAD", HKD: "HK$ HKD",
};

function StatBox({ label, value, color }) {
  return (
    <div className="bg-[#0e0f11] rounded-lg px-3 py-2.5 text-center">
      <p className="text-[10px] text-[#5F5E5A] uppercase tracking-wider">{label}</p>
      <p className={`text-sm font-medium mt-0.5 ${color || "text-[#e8e6e1]"}`}>{value}</p>
    </div>
  );
}

function NewsItem({ item }) {
  return (
    <a href={item.link} target="_blank" rel="noopener noreferrer"
      className="block py-3 border-b border-white/5 last:border-0 -mx-5 px-5 rounded transition-colors hover:bg-white/3 group">
      <p className="text-sm font-medium text-[#e8e6e1] leading-snug group-hover:text-brand-red transition-colors">
        {item.title}
      </p>
      <div className="flex items-center gap-2 mt-1">
        <span className="text-xs text-[#5F5E5A]">{item.publisher}</span>
        {item.time && <span className="text-xs text-[#5F5E5A]">· {timeAgo(item.time)}</span>}
      </div>
      {item.summary && (
        <p className="text-xs text-[#888780] mt-1.5 leading-relaxed line-clamp-2">{item.summary}</p>
      )}
    </a>
  );
}

function fmtMarketCap(n, currency) {
  if (!n) return "—";
  const sym = currencySymbol(currency).trim();
  if (currency === "INR") {
    if (n >= 1e12) return sym + (n / 1e12).toFixed(2) + "T";
    if (n >= 1e7) return sym + (n / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 0 }) + " Cr";
    return sym + n.toLocaleString("en-IN");
  }
  if (n >= 1e12) return sym + (n / 1e12).toFixed(2) + "T";
  if (n >= 1e9) return sym + (n / 1e9).toFixed(1) + "B";
  return sym + (n / 1e6).toFixed(1) + "M";
}

export default function StockModal({ stock, dmaPeriod = 200, onClose }) {
  const [news, setNews] = useState(null);
  const [fundamentals, setFundamentals] = useState(null);

  const currency = stock.currency || "USD";
  const displayTicker = stock.ticker.replace(/\.(NS|L|T|SW|PA|DE|AX|TO)$/, "");
  const isNeg = stock.change < 0;
  const sign = stock.change >= 0 ? "+" : "";
  const sectorCls = SECTOR_COLORS[stock.sector] || "bg-gray-700/40 text-gray-300";
  const barW = Math.min(Math.abs(stock.pctBelow) * 2.5, 100).toFixed(1);
  const currencyLabel = CURRENCY_LABELS[currency] || currency;

  const exchange = stock.ticker.endsWith(".NS") ? "NSE"
    : stock.ticker.endsWith(".L")  ? "LSE"
    : stock.ticker.endsWith(".T")  ? "TSE"
    : stock.ticker.endsWith(".SW") ? "SIX"
    : stock.ticker.endsWith(".PA") ? "Euronext"
    : stock.ticker.endsWith(".DE") ? "XETRA"
    : stock.ticker.endsWith(".AX") ? "ASX"
    : stock.ticker.endsWith(".TO") ? "TSX"
    : "NYSE/Nasdaq";

  useEffect(() => {
    let cancelled = false;
    fetchStockNews(stock).then((n) => !cancelled && setNews(n));
    fetchFundamentals(stock).then((f) => !cancelled && setFundamentals(f));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stock.ticker]);

  useEffect(() => {
    const handler = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  // PE colour coding
  const pe = fundamentals?.trailingPE;
  const peColor = pe == null ? "text-[#888780]"
    : pe < 0    ? "text-[#888780]"   // negative PE = loss-making
    : pe < 15   ? "text-green-400"   // cheap
    : pe < 25   ? "text-amber-400"   // fair
    : "text-red-400";                // expensive

  const fwdPE = fundamentals?.forwardPE;
  const fwdPEColor = fwdPE == null ? "text-[#888780]"
    : fwdPE < 0  ? "text-[#888780]"
    : fwdPE < 15 ? "text-green-400"
    : fwdPE < 25 ? "text-amber-400"
    : "text-red-400";

  return (
    <div className="fixed inset-0 bg-black/60 flex items-start justify-center z-50 p-4 pt-8"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-[#141518] border border-white/15 rounded-2xl w-full max-w-lg max-h-[88vh] flex flex-col shadow-2xl">

        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-medium text-[#e8e6e1]">{displayTicker}</h2>
              <span className={`badge ${sectorCls}`}>{stock.sector}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/8 text-[#888780] border border-white/10">
                {currencyLabel}
              </span>
            </div>
            <p className="text-sm text-[#888780] mt-0.5">{stock.name} · {exchange}</p>
          </div>
          <button onClick={onClose} className="text-[#5F5E5A] hover:text-[#e8e6e1] transition-colors p-1 rounded" aria-label="Close">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">

          {/* Price + sparkline */}
          <div className="flex items-end gap-4 mb-4">
            <div>
              <p className="text-3xl font-medium text-[#e8e6e1]">{fmtPrice(stock.price, currency)}</p>
              <p className={`text-sm mt-1 ${isNeg ? "text-red-400" : "text-green-400"}`}>
                {sign}{fmt2(stock.change)}% today
              </p>
            </div>
            <div className="ml-auto pb-1">
              <Sparkline data={stock.sparkline} color={isNeg ? "#E24B4A" : "#639922"} />
              <p className="text-[10px] text-[#5F5E5A] text-right mt-1">30-day price</p>
            </div>
          </div>

          {/* DMA alert */}
          <div className="bg-brand-red-bg border border-brand-red/20 rounded-xl p-4 mb-4">
            <p className="text-sm text-brand-red-dark leading-relaxed">
              <span className="font-medium">{Math.abs(stock.pctBelow).toFixed(2)}% below {dmaPeriod} DMA</span> — trading
              at {fmtPrice(stock.price, currency)} vs {dmaPeriod}-day avg {fmtPrice(stock.dma, currency)}.
            </p>
            <div className="mt-3 h-1.5 bg-red-200/30 rounded-full overflow-hidden">
              <div className="h-full bg-brand-red rounded-full" style={{ width: barW + "%" }} />
            </div>
          </div>

          {/* Technical stats */}
          <p className="text-xs font-medium text-[#5F5E5A] uppercase tracking-widest mb-2">Technical</p>
          <div className="grid grid-cols-4 gap-2 mb-5">
            <StatBox label="200 DMA" value={fmtPrice(stock.dma200, currency)} />
            <StatBox label="100 DMA" value={fmtPrice(stock.dma100, currency)} />
            <StatBox label="50 DMA"  value={fmtPrice(stock.dma50,  currency)} />
            <StatBox label="Volume"  value={fmtVol(stock.volume, currency)} />
          </div>

          {/* Fundamental stats */}
          <p className="text-xs font-medium text-[#5F5E5A] uppercase tracking-widest mb-2">Fundamentals</p>
          {fundamentals === null ? (
            <div className="flex items-center gap-2 text-xs text-[#888780] mb-5 py-2">
              <svg className="w-3.5 h-3.5 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
              Loading PE, EPS…
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 mb-5">
              <StatBox
                label="P/E (TTM)"
                value={pe != null ? pe.toFixed(1) : "—"}
                color={peColor}
              />
              <StatBox
                label="Fwd P/E"
                value={fwdPE != null ? fwdPE.toFixed(1) : "—"}
                color={fwdPEColor}
              />
              <StatBox
                label="EPS (TTM)"
                value={fundamentals.trailingEPS != null
                  ? fmtPrice(fundamentals.trailingEPS, currency)
                  : "—"}
              />
              <StatBox
                label="Fwd EPS"
                value={fundamentals.forwardEPS != null
                  ? fmtPrice(fundamentals.forwardEPS, currency)
                  : "—"}
              />
              <StatBox
                label="Mkt Cap"
                value={fmtMarketCap(fundamentals.marketCap, currency)}
              />
              <StatBox
                label="Div Yield"
                value={fundamentals.divYield != null
                  ? fundamentals.divYield.toFixed(2) + "%"
                  : "—"}
              />
            </div>
          )}

          {/* PE guide */}
          <div className="flex gap-3 text-[10px] mb-5 flex-wrap">
            <span className="text-green-400">● P/E &lt;15 = cheap</span>
            <span className="text-amber-400">● P/E 15–25 = fair</span>
            <span className="text-red-400">● P/E &gt;25 = expensive</span>
          </div>

          {/* GBp note */}
          {currency === "GBp" && (
            <p className="text-xs text-[#5F5E5A] mb-4 bg-white/3 rounded-lg px-3 py-2 border border-white/5">
              💡 LSE prices in <strong className="text-[#888780]">pence (GBX)</strong>. Divide by 100 for £.
            </p>
          )}

          {/* News */}
          <p className="text-xs font-medium text-[#5F5E5A] uppercase tracking-widest mb-3">Latest news</p>
          {news === null ? (
            <div className="flex items-center gap-2 text-sm text-[#888780] py-4">
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
              Fetching headlines…
            </div>
          ) : news.length === 0 ? (
            <p className="text-sm text-[#888780]">
              No recent news.{" "}
              <a href={`https://finance.yahoo.com/quote/${stock.ticker}/news/`}
                target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                View on Yahoo Finance ↗
              </a>
            </p>
          ) : (
            <div>{news.map((item, i) => <NewsItem key={i} item={item} />)}</div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/10 flex justify-between items-center">
          <p className="text-xs text-[#5F5E5A]">Esc to close · {currencyLabel}</p>
          <a href={`https://finance.yahoo.com/quote/${stock.ticker}/`}
            target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:underline">
            Yahoo Finance ↗
          </a>
        </div>
      </div>
    </div>
  );
}
