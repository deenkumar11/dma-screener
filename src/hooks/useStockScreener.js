import { useState, useCallback, useRef } from "react";
import { fetchStockData, fetchFundamentalsBatch } from "../utils/stock";

const CONCURRENCY = 8; // be gentle with Yahoo — 100 parallel calls gets rate-limited

export function useStockScreener() {
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [failedCount, setFailedCount] = useState(0);
  const runId = useRef(0);

  const load = useCallback(async (stockList) => {
    if (!stockList || stockList.length === 0) return;
    const myRun = ++runId.current; // lets us discard results from a superseded load
    const isStale = () => myRun !== runId.current;

    setLoading(true);
    setStocks([]);
    setProgress(0);
    setFailedCount(0);
    
    const results = [];
    let done = 0;
    let next = 0;

    const worker = async () => {
      while (next < stockList.length) {
        const s = stockList[next++];
        const r = await fetchStockData(s);
        if (isStale()) return;
        done++;
        setProgress(Math.round((done / stockList.length) * 100));
        if (r) results.push(r);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (isStale()) return;

    setStocks(results);
    setFailedCount(stockList.length - results.length);
    setLastUpdated(new Date());
    setLoading(false);

    // Fundamentals (P/E, EPS) load in the background and are merged in when ready
    const fundamentals = await fetchFundamentalsBatch(results.map((r) => r.ticker));
    if (isStale()) return;
    setStocks((prev) => prev.map((s) => ({ ...s, ...(fundamentals[s.ticker] || {}) })));
  }, []);

  return { stocks, loading, progress, lastUpdated, failedCount, load };
}
