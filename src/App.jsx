import { useState, useEffect, useMemo } from "react";
import Navbar from "./components/Navbar";
import IndexSelector from "./components/IndexSelector";
import StatsRow from "./components/StatsRow";
import FiltersBar from "./components/FiltersBar";
import StockCard from "./components/StockCard";
import StockModal from "./components/StockModal";
import Loader from "./components/Loader";
import { useStockScreener } from "./hooks/useStockScreener";
import { INDICES } from "./data/indices";

export default function App() {
  const { stocks, loading, progress, lastUpdated, failedCount, load } = useStockScreener();
  const [activeIndex, setActiveIndex] = useState(INDICES[0]);
  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("All");
  const [sort, setSort] = useState("pct");
  const [dmaPeriod, setDmaPeriod] = useState(200);
  const [selected, setSelected] = useState(null);

  // Load stocks whenever the active index changes
  useEffect(() => {
    load(activeIndex.stocks);
  }, [activeIndex, load]);

  const handleIndexChange = (idx) => {
    setActiveIndex(idx);
    setSector("All");
    setSearch("");
    setSelected(null);
  };

  // Attach the selected period's DMA + gap to every stock
  const withPeriod = useMemo(
    () =>
      stocks.map((stock) => ({
        ...stock,
        dma: stock[`dma${dmaPeriod}`],
        pctBelow: stock[`pctBelow${dmaPeriod}`],
      })),
    [stocks, dmaPeriod]
  );

  // Every stock below the chosen DMA, most beaten-down first (drives the stats row)
  const screenedStocks = useMemo(
    () =>
      withPeriod
        .filter((s) => s.dma != null && s.pctBelow != null && s.pctBelow < 0)
        .sort((a, b) => a.pctBelow - b.pctBelow),
    [withPeriod]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return screenedStocks
      .filter((s) => {
        const matchQ = !q || s.name.toLowerCase().includes(q) || s.ticker.toLowerCase().includes(q);
        const matchS = sector === "All" || s.sector === sector;
        return matchQ && matchS;
      })
      .sort((a, b) => {
        if (sort === "pct") return a.pctBelow - b.pctBelow;
        if (sort === "change") return a.change - b.change;
        if (sort === "price") return a.price - b.price;
        if (sort === "volume") return (b.volume / (b.avgVol || 1)) - (a.volume / (a.avgVol || 1));
        return 0;
      });
  }, [screenedStocks, search, sector, sort]);

  const loadFailed = !loading && stocks.length === 0 && failedCount > 0;

  return (
    <div className="min-h-screen bg-[#0e0f11]">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* Page header */}
        <div className="mb-6">
          <h1 className="text-xl font-medium text-[#e8e6e1] mb-1">
            Global DMA Screener
          </h1>
          <p className="text-sm text-[#888780]">
            Real-time screener across major world indices. Select an index below, then click any stock card for analysis and latest news.
          </p>
        </div>

        {/* Index selector buttons */}
        <IndexSelector activeId={activeIndex.id} onChange={handleIndexChange} />

        <div className="flex gap-2 my-4" role="group" aria-label="Moving average period">
          {[50, 100, 200].map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => setDmaPeriod(period)}
              aria-pressed={dmaPeriod === period}
              className={dmaPeriod === period
                ? "bg-brand-red text-white border border-brand-red text-sm font-medium px-4 py-2 rounded-lg"
                : "btn-ghost"}
            >
              {period} DMA
            </button>
          ))}
        </div>

        {/* Stats */}
        <StatsRow
          stocks={screenedStocks}
          loading={loading}
          lastUpdated={lastUpdated}
          totalCount={activeIndex.stocks.length}
          indexLabel={activeIndex.label}
          dmaPeriod={dmaPeriod}
        />

        {/* Filters */}
        <FiltersBar
          search={search} setSearch={setSearch}
          sector={sector} setSector={setSector}
          sort={sort} setSort={setSort}
          onRefresh={() => load(activeIndex.stocks)}
          loading={loading}
          sectors={activeIndex.sectors}
        />

        {/* Stock grid */}
        {loading ? (
          <Loader progress={progress} dmaPeriod={dmaPeriod} />
        ) : loadFailed ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-[#888780]">
            <p className="text-sm">Couldn't load constituent data for {activeIndex.label}.</p>
            <p className="text-xs text-[#5F5E5A]">Yahoo Finance may be rate-limiting or unreachable. Try again in a moment.</p>
            <button className="btn-ghost" onClick={() => load(activeIndex.stocks)}>Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-2 text-[#888780]">
            <svg className="w-8 h-8 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm">
              {screenedStocks.length === 0
                ? `No stocks in ${activeIndex.label} are below ${dmaPeriod} DMA right now`
                : "Nothing matches your filters"}
            </p>
            <p className="text-xs text-[#5F5E5A]">
              {screenedStocks.length === 0
                ? `All stocks are trading above their ${dmaPeriod}-day moving average`
                : "No results match your search / sector filter"}
            </p>
          </div>
        ) : (
          <>
            <p className="text-xs text-[#5F5E5A] mb-3">
              {activeIndex.flag} {activeIndex.label} — {filtered.length} stock{filtered.length !== 1 ? "s" : ""} below {dmaPeriod} DMA
            </p>
            {failedCount > 0 && !loading && (
              <p className="text-xs text-amber-400/80 mb-3">
                {failedCount.toLocaleString()} symbols did not return enough price history from Yahoo Finance.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((s) => (
                <StockCard key={s.ticker} stock={s} dmaPeriod={dmaPeriod} onClick={setSelected} />
              ))}
            </div>
          </>
        )}

        <footer className="mt-12 py-5 border-t border-white/5 flex justify-between items-center flex-wrap gap-3">
          <p className="text-xs text-[#5F5E5A]">
            © 2026 DMA Screener · Global indices · Data via Yahoo Finance · Educational purposes only
          </p>
          <p className="text-xs text-[#5F5E5A]">Not financial advice · Always do your own research</p>
        </footer>
      </main>

      {selected && (
        <StockModal
          stock={selected}
          dmaPeriod={dmaPeriod}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
