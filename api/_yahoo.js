// Shared helpers for the Yahoo Finance proxy functions.
// Files starting with "_" inside /api are NOT deployed as routes by Vercel.

export const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export const BASE_HEADERS = {
  "User-Agent": UA,
  Accept: "application/json,text/plain,*/*",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: "https://finance.yahoo.com/",
};

// ── Crumb + cookie (needed by Yahoo's /v7/finance/quote) ─────────────────────
let session = null; // { cookie, crumb, at }
const SESSION_TTL = 30 * 60 * 1000;

export async function getSession(force = false) {
  if (!force && session && Date.now() - session.at < SESSION_TTL) return session;

  const first = await fetch("https://fc.yahoo.com", {
    headers: { "User-Agent": UA },
    redirect: "manual",
  });
  const setCookies =
    typeof first.headers.getSetCookie === "function"
      ? first.headers.getSetCookie()
      : [first.headers.get("set-cookie") || ""];
  const cookie = setCookies
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ");

  const crumbRes = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
  });
  const crumb = (await crumbRes.text()).trim();
  if (!crumbRes.ok || !crumb || crumb.includes("<")) {
    throw new Error("Could not obtain Yahoo crumb");
  }
  session = { cookie, crumb, at: Date.now() };
  return session;
}
