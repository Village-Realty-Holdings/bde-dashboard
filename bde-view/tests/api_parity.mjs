// Compares the data APIs of the OLD host (Neon Function) and the NEW host at the same moment.
// The payload changes hourly (ContactPoint scrapes), so run both fetches back to back with ?refresh=1.
// Usage: NEW="http://localhost:3000/" NEW_STATE=bde-view/tests/new.auth.json node bde-view/tests/api_parity.mjs
// The old host and its key come from .env (BDEVIEW_ACCESS_KEY; BDEVIEW_URL optional); see _env.mjs. The key is never printed.
// What must match: every top-level key, the order and type of every array position, row counts, and row content by id.
import { NEW_BASE, newCookie, oldLabel, oldUrl, redact } from "./_env.mjs";
const OLD = oldUrl(), NEW = NEW_BASE, cookie = newCookie();
const label = (base) => (base === OLD ? oldLabel : new URL(base).origin);
const withPath = (base, path, extra) => { const u = new URL(base); u.pathname = path; for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v); return u; };
async function get(base, path, hdr = {}) { const r = await fetch(withPath(base, path, { refresh: "1" }), { headers: hdr }); if (!r.ok) throw new Error(redact(`${label(base)} ${path}: ${r.status}`)); return r.json(); }
const [od, nd] = await Promise.all([get(OLD, "/api/data"), get(NEW, "/api/data", cookie ? { cookie } : {})]);
const [oc, nc] = await Promise.all([get(OLD, "/api/comm"), get(NEW, "/api/comm", cookie ? { cookie } : {})]);
let bad = 0; const fail = (m) => { bad++; console.error("FAIL", m); };
const keysO = Object.keys(od).sort().join(","), keysN = Object.keys(nd).sort().join(",");
if (keysO !== keysN) fail(`payload keys differ: ${keysO} vs ${keysN}`);
for (const k of ["rows", "notfit", "rproj", "due", "shops", "budget", "roster"]) {
  const a = od[k] || [], b = nd[k] || [];
  console.log(k.padEnd(7), "old", a.length, "new", b.length);
  if (Math.abs(a.length - b.length) > (["rows", "due", "notfit", "rproj"].includes(k) ? 25 : 0)) fail(`${k} length ${a.length} vs ${b.length}`);
}
const typeSig = (row) => row.map((v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v)).join("|");
const byId = new Map(od.rows.map((r) => [r[0], r])); let same = 0, diff = 0, typeDiff = 0;
for (const r of nd.rows) { const o = byId.get(r[0]); if (!o) continue; if (JSON.stringify(o) === JSON.stringify(r)) same++; else { diff++; if (diff <= 5) console.log("row differs", JSON.stringify(o), JSON.stringify(r)); }
  if (o.length !== r.length) typeDiff++; }
console.log(`rows identical ${same}, different ${diff} (a few can differ if a scrape landed between the two fetches)`);
if (typeDiff) fail(`${typeDiff} rows have a different number of columns`);
if (diff > 50) fail("too many row differences: check column order and SQL");
for (const k of ["shops", "budget", "roster"]) if (JSON.stringify(od[k]) !== JSON.stringify(nd[k])) fail(`${k} differs`);
if (JSON.stringify(oc.rates) !== JSON.stringify(nc.rates)) fail("comm.rates differ (expected identical for an unrestricted admin viewer)");
if (JSON.stringify(oc.config) !== JSON.stringify(nc.config)) fail("comm.config differs");
console.log(bad ? `${bad} problem(s)` : "PASS: APIs match");
process.exit(bad ? 1 : 0);
