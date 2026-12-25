// Equivalence test: the TypeScript engine ports (src/lib/bde/engine.ts, commission.ts) against the engines inlined in
// bde-view/tests/fixtures/v1-page.html (inline scripts 0 and 1), run on a captured /api/data payload and /api/comm response.
// Every engine function is called with the same arguments on both sides and the results are deep-compared
// (key order, Map/Set contents, NaN, ±Infinity, -0 and undefined all count). The test holds no data: it prints only
// counts, PASS/FAIL and, for a failure, the function, an argument description and the first differing path.
// Usage: node bde-view/tests/engine_equivalence.mjs [payload.json] [comm.json]
//   defaults: bde-view/tests/data/payload.json and bde-view/tests/data/comm.json. Skips (exit 0) without a payload.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const payloadPath = process.argv[2] || fileURLToPath(new URL("bde-view/tests/data/payload.json", root));
const commPath = process.argv[3] || fileURLToPath(new URL("bde-view/tests/data/comm.json", root));
if (!existsSync(payloadPath)) {
  console.log(`SKIP: no payload at ${payloadPath} (capture /api/data there to run this test).`);
  process.exit(0);
}

const { BDE: TBDE } = await import("../../src/lib/bde/engine.ts");
const { COMM: TCOMM } = await import("../../src/lib/bde/commission.ts");

// Legacy engines: inline scripts 0 and 1 of the page, run exactly as the browser would.
const html = readFileSync(new URL("bde-view/tests/fixtures/v1-page.html", root), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const G = {};
new Function("window", "globalThis", scripts[0])(G, G);
new Function("window", "globalThis", scripts[1])(G, G);
const L = { BDE: G.BDE, COMM: G.COMM }, T = { BDE: TBDE, COMM: TCOMM };
if (!L.BDE || !L.COMM) throw new Error("legacy engines not found in bde-view/tests/fixtures/v1-page.html");

const raw = JSON.parse(readFileSync(payloadPath, "utf8"));
const comm = existsSync(commPath) ? JSON.parse(readFileSync(commPath, "utf8")) : null;

/* ---------- comparison ---------- */
// Keys that are real names or codes are masked in printed paths.
const SENSITIVE = new Set();
for (const s of raw.shops || []) for (const v of Object.values(s)) if (typeof v === "string") SENSITIVE.add(v);
for (const r of raw.roster || []) for (const v of r) if (typeof v === "string") SENSITIVE.add(v);
if (comm) {
  for (const r of comm.rates || []) if (typeof r[0] === "string") SENSITIVE.add(r[0]);
  for (const [k, v] of Object.entries((comm.config || {}).aliases || {})) { SENSITIVE.add(k); SENSITIVE.add(String(v)); }
}
const safeKey = (k) => (SENSITIVE.has(k) || !/^[\w$.-]{1,40}$/.test(k) ? "<key>" : k);
const kind = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : v instanceof Map ? "map" : v instanceof Set ? "set" : v instanceof Date ? "date" : typeof v);
const describe = (v) => { const k = kind(v); return k === "string" ? `string(${v.length})` : k === "array" ? `array(${v.length})` : k === "number" ? (Number.isNaN(v) ? "NaN" : Number.isFinite(v) ? "number" : "±Infinity") : k; };

function diff(a, b, path, seen) {
  if (Object.is(a, b)) return null;
  const ka = kind(a), kb = kind(b);
  if (ka !== kb) return `${path} (${describe(a)} vs ${describe(b)})`;
  if (ka === "function") return null; // accessors such as li.get and pay.planAt; their results are compared directly
  if (ka !== "object" && ka !== "array" && ka !== "map" && ka !== "set" && ka !== "date") return `${path} (${describe(a)} vs ${describe(b)}, values differ)`;
  let s = seen.get(a);
  if (s && s.has(b)) return null;
  if (!s) seen.set(a, (s = new Set()));
  s.add(b);
  if (ka === "date") return Object.is(a.getTime(), b.getTime()) ? null : `${path} (date differs)`;
  if (ka === "map" || ka === "set") return diff([...a], [...b], `${path}<${ka}>`, seen);
  if (ka === "array") {
    if (a.length !== b.length) return `${path} (length ${a.length} vs ${b.length})`;
    for (let i = 0; i < a.length; i++) { const d = diff(a[i], b[i], `${path}[${i}]`, seen); if (d) return d; }
    const ea = Object.keys(a).filter((k) => !/^\d+$/.test(k)), eb = Object.keys(b).filter((k) => !/^\d+$/.test(k));
    return ea.join() === eb.join() ? null : `${path} (extra array keys differ)`;
  }
  const ak = Object.keys(a), bk = Object.keys(b);
  if (ak.length !== bk.length || ak.some((k, i) => k !== bk[i])) {
    const i = ak.findIndex((k, j) => k !== bk[j]);
    return `${path} (keys differ at #${i < 0 ? Math.min(ak.length, bk.length) : i}: ${ak.length} vs ${bk.length} keys)`;
  }
  for (const k of ak) { const d = diff(a[k], b[k], `${path}.${safeKey(k)}`, seen); if (d) return d; }
  return null;
}

const stats = new Map();
let failures = 0, ctx = "";
const MAX_REPORTED = 25;
function run(f, side) {
  try { return { ok: f(side) }; } catch (e) { return { threw: e instanceof Error ? e.constructor.name + ":" + e.message : String(e) }; }
}
// cmp(area, description, f): f(side) is called once with the legacy side and once with the TS side.
function cmp(area, desc, f, sides = [L, T]) {
  const st = stats.get(area) || { n: 0, fail: 0, ms: 0 };
  stats.set(area, st);
  st.n++;
  const t1 = performance.now();
  const a = run(f, sides[0]), b = run(f, sides[1]);
  const d = diff(a, b, "$", new Map());
  st.ms += performance.now() - t1;
  if (d) {
    st.fail++;
    if (++failures <= MAX_REPORTED) console.log(`FAIL ${area} :: ${ctx}${desc} :: first difference at ${d}`);
  }
}

/* ---------- pure helpers and formatters ---------- */
const BAT = [null, undefined, NaN, Infinity, -Infinity, 0, -0, 1, -1, 0.5, -0.5, 0.004, 0.005, 0.015, 0.125, 1.005, 2.5, -2.5, 59.4, 59.5, 60, 1439.9, 1440, 1e6 + 0.5, 123456789.987, -98765.4321, 1e21, -1e21, Number.MAX_SAFE_INTEGER, Number.MIN_VALUE, 0.9999, 0.8, 0.79999, 1.0000001];
const fmtExtra = ["12", "abc", "", true, false, [], {}];
for (const v of [...BAT, ...fmtExtra]) {
  for (const dp of [undefined, 0, 1, 2, 3]) {
    cmp("formatters", `fmtN v#${BAT.indexOf(v)} dp ${dp}`, (X) => X.BDE.fmtN(v, dp));
    cmp("formatters", `fmtP v#${BAT.indexOf(v)} dp ${dp}`, (X) => X.BDE.fmtP(v, dp));
  }
  for (const cap of [undefined, false, true]) cmp("formatters", `fmtMin v#${BAT.indexOf(v)} cap ${cap}`, (X) => X.BDE.fmtMin(v, cap));
  cmp("formatters", `fmtMoney v#${BAT.indexOf(v)}`, (X) => X.BDE.fmtMoney(v));
  cmp("formatters", `health v#${BAT.indexOf(v)}`, (X) => X.BDE.health(v));
  cmp("formatters", `fmtDay v#${BAT.indexOf(v)}`, (X) => X.BDE.fmtDay(v));
}
for (let n = -800; n <= 22000; n += 17) cmp("formatters", `fmtDay ${n}`, (X) => X.BDE.fmtDay(n));

for (let y = 1969; y <= 2031; y++) for (let m = -14; m <= 26; m += 2) for (const d of [-1, 0, 1, 15, 28, 29, 30, 31, 32]) cmp("days", `toDay ${y},${m},${d}`, (X) => X.BDE.toDay(y, m, d));
for (const args of [[2026.5, 1, 1], [2026, 1.5, 1], [NaN, 1, 1], [2026, 0, 1.5]]) cmp("days", `toDay ${args}`, (X) => X.BDE.toDay(...args));
for (let n = -1500; n <= 25000; n += 13) {
  cmp("days", `ymd ${n}`, (X) => X.BDE.ymd(n));
  cmp("days", `mStart ${n}`, (X) => X.BDE.mStart(n));
  cmp("days", `mEnd ${n}`, (X) => X.BDE.mEnd(n));
  for (const k of [-25, -13, -12, -1, 0, 1, 3, 11, 12, 24]) cmp("days", `addMonths ${n},${k}`, (X) => X.BDE.addMonths(n, k));
  for (const span of [-3, -1, 0, 1, 2, 4, 5, 6, 7, 13, 30, 31, 364, 365]) cmp("days", `wd ${n},${n + span}`, (X) => X.BDE.wd(n, n + span));
}
cmp("days", "localToday", (X) => X.BDE.localToday());
for (const arr of [[], [5], [2, 1], [3, 1, 2], [1, 2, 3, 4], [0.1, 0.2, 0.3], [-1, -5, 10, 3.5], [1, 1, 1, 2], [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0], [1e21, -1e21, 3], [Infinity, 1, -Infinity], [0.1 + 0.2, 0.3]])
  cmp("days", `median len ${arr.length}`, (X) => { const c = arr.slice(); const r = X.BDE.median(c); return [r, c]; });
for (const k of ["FRAMES", "OPEN_STAGES", "SGL", "MGL"]) cmp("constants", k, (X) => X.BDE[k]);
cmp("constants", "BDE keys", (X) => Object.keys(X.BDE));
cmp("constants", "COMM keys", (X) => Object.keys(X.COMM));

const toDay = L.BDE.toDay, ymd = L.BDE.ymd, mEnd = L.BDE.mEnd, mStart = L.BDE.mStart, addMonths = L.BDE.addMonths;
const FRAME_KEYS = [...L.BDE.FRAMES.map((f) => f[0]), "ly", "bogus"];
for (let t = toDay(2024, 11, 20); t <= toDay(2027, 1, 10); t += 3) {
  for (const k of FRAME_KEYS) cmp("periods", `periodFor ${k} @${t}`, (X) => X.BDE.periodFor(k, t));
  for (const [s, e] of [[t - 40, t - 10], [t - 10, t], [t - 10, t + 10], [t, t + 30], [t + 1, t + 30]]) {
    cmp("periods", `windowFor ${s}-${e} @${t}`, (X) => X.BDE.windowFor(s, e, t));
    cmp("periods", `windowFor ${s}-${e} @${t} key`, (X) => X.BDE.windowFor(s, e, t, "m"));
  }
}

/* ---------- decode ---------- */
for (const [desc, bad] of [["null", null], ["empty", {}], ["no shops", { rows: [] }], ["no rows", { shops: [] }], ["rows not array", { rows: {}, shops: [] }]])
  cmp("decode", `error ${desc}`, (X) => X.BDE.decode(bad));
cmp("decode", "raw payload", (X) => X.BDE.decode(raw));

/* ---------- payload variants ---------- */
// Synthetic rep-like payload: every row moved to one of 23 hash-bucket labels (a few to an unknown label so the
// decode filter is exercised), with shops, budget, calls, rproj and notfit rebuilt on the same labels.
const fnv = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
const bucket = (s) => "R" + (fnv(s) % 23);
function hashPayload(p) {
  const rows = p.rows.map((r) => { const x = r.slice(); const h = fnv(r[0]); x[1] = h % 97 === 0 ? "RX" : "R" + (h % 23); return x; });
  const bud = new Map();
  for (const [shop, ym, u] of p.budget || []) { const k = JSON.stringify([bucket(shop), ym]); bud.set(k, (bud.get(k) || 0) + (Number(u) || 0)); }
  const relabel = (list, si) => (list || []).map((x, i) => { const y = x.slice(); y[si] = bucket(String(x[si]) + "|" + i); return y; });
  const shops = Array.from({ length: 23 }, (_, i) => ({ shop: "R" + i, shop_name: "R" + i, codes: [], current: [], names: [], region: "" })).sort((a, b) => a.shop.localeCompare(b.shop));
  return { ...p, rows, shops, budget: [...bud].map(([k, v]) => [...JSON.parse(k), v]), notfit: relabel(p.notfit, 0), rproj: relabel(p.rproj, 1), calls: relabel(p.calls, 0) };
}

// The page's own rep payload (script 2, repPayload), with today passed in instead of read from the clock.
const ymIdx = (ym) => +String(ym).slice(0, 4) * 12 + (+String(ym).slice(5, 7) - 1);
const dayYm = (n) => { const [y, m] = ymd(n); return y * 12 + m; };
function rosterIdx(rawP) {
  const by = {};
  for (const [shop, rep, label, guess, conf, f, t] of rawP.roster || []) (by[shop] ||= []).push({ rep, label, guess, conf, f: ymIdx(f), t: ymIdx(t) });
  for (const k in by) by[k].sort((a, b) => a.f - b.f);
  const exact = (shop, m) => (by[shop] || []).find((x) => m >= x.f && m <= x.t) || null;
  const at = (shop, m) => { const runs = by[shop]; if (!runs || !runs.length) return null; const e = exact(shop, m); if (e) return e; let p = null; for (const x of runs) if (x.t < m) p = x; return p || runs.find((x) => x.f > m) || null; };
  return { by, exact, at };
}
function ownerDay(r, today) {
  if (r[6] != null) return r[6];
  if (r[3] === "Rental Agreement Signed" && r[17] != null) return r[17];
  if (r[4] === "open" && L.BDE.OPEN_STAGES.includes(r[3])) return today;
  return r[5];
}
function repPayload(rawP, today) {
  const R = rosterIdx(rawP), dim = Object.fromEntries((rawP.shops || []).map((s) => [s.shop, s]));
  const okShop = (s) => !!dim[s];
  const repOf = (shop, day) => { const x = R.at(shop, dayYm(day)); return x ? x.rep : null; };
  const info = {}, touch = (rep, shop) => (info[rep] ||= new Set()).add(shop);
  const rows = [];
  for (const r of rawP.rows || []) { if (!okShop(r[1])) continue; const rep = repOf(r[1], ownerDay(r, today)); if (!rep) continue; const x = r.slice(); x[1] = rep; rows.push(x); }
  const bud = new Map();
  for (const [shop, ym, u] of rawP.budget || []) { if (!okShop(shop)) continue; const x = R.at(shop, ymIdx(ym)); if (!x) continue; const k = JSON.stringify([x.rep, ym]); bud.set(k, (bud.get(k) || 0) + (Number(u) || 0)); }
  for (const [shop, runs] of Object.entries(R.by)) if (okShop(shop)) for (const x of runs) touch(x.rep, shop);
  const remap = (list, si, di) => (list || []).filter((x) => okShop(x[si])).map((x) => { const rep = repOf(x[si], x[di]); if (!rep) return null; const y = x.slice(); y[si] = rep; return y; }).filter(Boolean);
  const nowM = dayYm(today);
  const shops = Object.entries(info).map(([rep, set]) => {
    const codes = [...set].sort(), d = codes.map((c) => dim[c]);
    const cur = d.filter((x) => (R.exact(x.shop, nowM) || {}).rep === rep), lead = cur[0] || d[d.length - 1] || {};
    return { shop: rep, shop_name: rep, codes, current: cur.map((x) => x.shop), names: d.map((x) => `${x.shop_name || x.shop} (${x.shop})`),
      region: [...new Set(d.map((x) => x.region).filter(Boolean))].join(", "), bdm: lead.bdm, rvp: lead.rvp, geography: lead.geography };
  }).sort((a, b) => a.shop.localeCompare(b.shop));
  return { ...rawP, rows, shops, budget: [...bud].map(([k, v]) => [...JSON.parse(k), v]), notfit: remap(rawP.notfit, 0, 1), rproj: remap(rawP.rproj, 1, 2), calls: remap(rawP.calls, 0, 1) };
}

/* ---------- engine ---------- */
const CALL_KEYS = [undefined, "overall", "rapport", "diagnosis", "cash", "care", "communication", "closing"];
function engineChecks(label, payload, todayArg) {
  const area = (x) => `engine ${x}`;
  ctx = `[${label}] `;
  const E = new Map([[L, L.BDE.createEngine(payload, todayArg)], [T, T.BDE.createEngine(payload, todayArg)]]);
  const e = (f) => (X) => f(E.get(X), X);
  const EL = E.get(L), t = EL.today, [y] = ymd(t);
  const shopIdx = new Map(EL.shopsAll.map((s, i) => [s, i]));
  const sd = (s) => `shop#${shopIdx.get(s)}`;
  for (const k of ["D", "today", "shopsAll", "byShop", "callsBy", "rprojBy", "notfitBy"]) cmp(area("state"), k, e((x) => x[k]));
  cmp(area("state"), "keys", e((x) => Object.keys(x)));

  const wins = [];
  for (const k of FRAME_KEYS) { wins.push([`frame ${k}`, (x) => x.periodFor(k), true]); cmp(area("periodFor"), k, e((x) => x.periodFor(k))); }
  for (let m = 0; m < 12; m++) wins.push([`month ${m}`, (x) => x.windowFor(toDay(y, m, 1), toDay(y, m + 1, 1) - 1)]);
  for (let q = 0; q < 4; q++) wins.push([`quarter ${q}`, (x) => x.windowFor(toDay(y, 3 * q, 1), toDay(y, 3 * q + 3, 1) - 1)]);
  wins.push(["ytd", (x) => x.windowFor(toDay(y, 0, 1), t)], ["prior year", (x) => x.windowFor(toDay(y - 1, 0, 1), toDay(y, 0, 1) - 1)],
    ["next month", (x) => x.windowFor(addMonths(t, 1), mEnd(addMonths(t, 1)))], ["one day", (x) => x.windowFor(t, t)]);
  for (const [wl, wf] of wins) cmp(area("windowFor"), wl, e((x) => wf(x)));

  const curveArgs = [];
  for (let n = 0; n <= 24; n++) for (let k = -1; k <= n + 1; k++) curveArgs.push([k, n]);
  for (const [k, n] of curveArgs) cmp(area("curve"), `${k}/${n}`, e((x) => x.curve(k, n)));
  cmp(area("rpcModel"), "rpcModel", e((x) => x.rpcModel()));
  cmp(area("rpcModel"), "rpcModel again (memo)", e((x) => x.rpcModel()));

  for (const [ra, rb] of [[90, 0], [181, 0], [364, 0]]) cmp(area("liCompute"), `last ${ra}d`, e((x) => x.liCompute(t - ra, t - rb, [mStart(t), mEnd(t)])));
  for (const [wl, wf] of wins) {
    const W = wf(EL);
    cmp(area("liCompute"), wl, e((x) => x.liCompute(W.start, W.asOf, [W.start, W.end])));
    cmp(area("rankBadge"), wl, e((x) => x.rankBadge(W)));
    const mins = EL.shopsAll.map((s) => EL.eligibleMins(EL.byShop[s], W.start, W.asOf));
    cmp(area("responseCap"), wl, e((x) => x.responseCap(x.shopsAll.map((s) => x.eligibleMins(x.byShop[s], W.start, W.asOf)))));
    const cap = EL.responseCap(mins);
    cmp(area("budgetBreakdown"), `all shops ${wl}`, e((x) => x.budgetBreakdown(x.shopsAll, W.start, W.end, W.elapsedEnd)));
    cmp(area("budgetFor"), `all shops ${wl}`, e((x) => x.budgetFor(x.shopsAll, W.start, W.end, W.elapsedEnd)));
    for (const s of EL.shopsAll) {
      const d = `${sd(s)} ${wl}`;
      cmp(area("pace"), d, e((x) => x.pace(s, W)));
      cmp(area("signups"), d, e((x) => x.signups(x.byShop[s], W.start, W.asOf)));
      cmp(area("created"), d, e((x) => x.created(x.byShop[s], W.start, W.asOf)));
      cmp(area("signDays"), d, e((x) => x.signDays(x.signups(x.byShop[s], W.start, W.asOf))));
      cmp(area("eligibleMins"), d, e((x) => x.eligibleMins(x.byShop[s], W.start, W.asOf)));
      cmp(area("eligibleOpps"), d, e((x) => x.eligibleOpps(x.byShop[s], W.start, W.asOf)));
      cmp(area("cappedMedian"), d, e((x) => x.cappedMedian(x.eligibleMins(x.byShop[s], W.start, W.asOf), cap)));
      cmp(area("budgetBreakdown"), d, e((x) => x.budgetBreakdown([s], W.start, W.end, W.elapsedEnd)));
      cmp(area("budgetFor"), d, e((x) => x.budgetFor([s], W.start, W.end, W.elapsedEnd)));
      cmp(area("sufficiency"), d, e((x) => x.sufficiency(s, W.start, W.end)));
      cmp(area("sourcePlan"), d, e((x) => x.sourcePlan(s, W)));
      cmp(area("cleanup"), d, e((x) => x.cleanup(s, W.start, W.asOf)));
      for (const key of CALL_KEYS) cmp(area("callAvg"), `${d} ${key}`, e((x) => x.callAvg(s, W.start, W.asOf, key)));
    }
  }
  // split runs liCompute for every shop: the time frames the UI offers.
  for (const [wl, wf, isFrame] of wins) if (isFrame) { const W = wf(EL); for (const s of EL.shopsAll) cmp(area("split"), `${sd(s)} ${wl}`, e((x) => x.split(s, W))); }
  for (let k = -14; k <= 1; k++) cmp(area("leaderboard"), `month ${k}`, e((x) => x.leaderboard(addMonths(t, k))));
  cmp(area("leaderboard"), "mid-month start", e((x) => x.leaderboard(t - 3)));
  for (const s of EL.shopsAll) {
    const d = sd(s);
    cmp(area("t12"), d, e((x) => x.t12(s)));
    cmp(area("activeAgreements"), d, e((x) => x.activeAgreements(s)));
    cmp(area("openDeals"), d, e((x) => x.openDeals(s)));
    cmp(area("fresh90"), d, e((x) => x.fresh90(s)));
    cmp(area("freshNotContacted"), d, e((x) => x.freshNotContacted(s)));
    cmp(area("quarterCoverage"), d, e((x) => x.quarterCoverage(s)));
    for (const yr of [y - 2, y - 1, y, y + 1]) cmp(area("monthlyGrid"), `${d} ${yr}`, e((x) => x.monthlyGrid(s, yr)));
    cmp(area("cleanup"), `${d} ytd`, e((x) => x.cleanup(s, toDay(y, 0, 1), t)));
    cmp(area("isIntegrated"), d, e((x) => x.byShop[s].map((o) => x.isIntegrated(o))));
    for (const [ps, pe] of [[mStart(t), mEnd(t)], [addMonths(t, 1), mEnd(addMonths(t, 1))], [t - 400, t - 300]]) cmp(area("sufficiency"), `${d} ${ps}-${pe}`, e((x) => x.sufficiency(s, ps, pe)));
  }
  const li = EL.liCompute(t - 90, t, [mStart(t), mEnd(t)]);
  const rankInputs = [[], [1], [null], [NaN, NaN], [3, 1, 2], [1, 1, 2, 2, 3], [null, 2, undefined, 2, NaN, 0, -1], [0.1 + 0.2, 0.3, 0.30000000000000004], [Infinity, -Infinity, 0],
    ...["call", "resp", "sgl", "tts", "suff", "rpc", "att", "conv", "avgRank"].map((k) => li.rows.map((r) => r[k]))];
  for (const [i, v] of rankInputs.entries()) for (const dir of [1, -1, 0]) cmp(area("rankValues"), `input#${i} dir ${dir}`, e((x) => x.rankValues(v, dir)));
  for (let n = 0; n <= 70; n++) for (let r = 0; r <= n + 1; r++) cmp(area("tierOf"), `${r}/${n}`, e((x) => x.tierOf(r, n)));
}

const realToday = L.BDE.localToday();
const fixedTodays = [toDay(2026, 10, 18), toDay(2026, 9, 1)];
const variants = [["raw", () => raw], ["hash-bucket", () => hashPayload(raw)]];
if (Array.isArray(raw.roster) && raw.roster.length) variants.push(["rep", (t) => repPayload(raw, t)]);
const t0 = Date.now();
for (const [vl, make] of variants) {
  engineChecks(`${vl} today=local`, make(realToday), undefined);
  for (const ft of fixedTodays) engineChecks(`${vl} today=fixed#${fixedTodays.indexOf(ft)}`, make(ft), ft);
}

ctx = "";

/* ---------- commission ---------- */
const bedsOf = (b) => { if (b == null || String(b).trim() === "") return ""; const t = String(b).trim(); if (/^lot$/i.test(t)) return "lot"; if (/^studio/i.test(t)) return 0; const m = t.match(/^\d+(\.\d+)?/); return m ? Number(m[0]) : t; };
// commModel() of script 2, pared down: S.raw -> rawP, S.comm -> commP, S.previewRate -> previewRate.
function commModel(rawP, commP, previewRate) {
  const R = rosterIdx(rawP), C = commP.config || {}, st = C.settings || {}, year = st.planYear || 2026;
  const alias = C.aliases || {}, pay = (n) => (n ? alias[n] || n : "");
  const rates = (commP.rates || []).map(([rep, rate, f, t]) => ({ k: String(rep).toLowerCase(), rate: rate == null ? "" : Number(rate), f: f || "0000-01-01", t: t || "9999-12-31" }));
  const rateFor = (rep, d) => { const k = String(rep).toLowerCase(), x = rates.find((r) => r.k === k && (d == null || (r.f <= d && d < r.t))); return x ? x.rate : previewRate != null ? previewRate : undefined; };
  const units = [];
  for (const r of rawP.rows || []) {
    if (r[3] !== "Rental Agreement Signed" || r[17] == null || (r[12] !== "Unknown" && r[12] !== "Sold Keep")) continue;
    const x = R.at(r[1], dayYm(r[17]));
    units.push({ unitKey: r[0], id: r[0], loc: r[18], name: r[2], shop: r[1], propertyName: r[2], raDate: L.COMM.iso(r[17]), rep: pay(x ? x.rep : ""), rosterRep: x ? x.rep : "",
      bedrooms: bedsOf(r[9]), bedsRaw: r[9], value: r[8] == null ? "" : Number(r[8]), saveKeep: r[12] === "Sold Keep" ? "yes" : "", struck: r[4] === "lost" || r[4] === "abandoned" ? "Y" : "", c: r[5], src: r[11] });
  }
  units.sort((a, b) => (a.raDate < b.raDate ? -1 : a.raDate > b.raDate ? 1 : a.c - b.c || String(a.id).localeCompare(String(b.id))));
  units.forEach((u, i) => (u.rowNo = i + 1));
  const bdes = [];
  for (const shop of Object.keys(R.by)) for (let q = 1; q <= 4; q++) {
    const cnt = {}; let last = null;
    for (let m = 3 * (q - 1); m < 3 * q; m++) { const e = R.exact(shop, year * 12 + m); if (e) { cnt[e.rep] = (cnt[e.rep] || 0) + 1; last = e.rep; } }
    const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (b === last) - (a === last))[0];
    if (best) bdes.push({ quarter: `${year}-Q${q}`, code: shop, bde: pay(best) });
  }
  for (const o of C.bdeOverrides || []) { const i = bdes.findIndex((b) => b.quarter === o.quarter && b.code === o.code); if (i >= 0) bdes.splice(i, 1); bdes.push(o); }
  const quotas = (rawP.budget || []).map(([shop, ym, u]) => ({ code: shop, quarter: ym.slice(0, 4) + "-Q" + Math.ceil(+ym.slice(5, 7) / 3), budget: Number(u) || 0 }));
  const cfg = { planYear: year, lotAmount: st.lotAmount ?? 250, elpRate: st.elpRate ?? 0.065, bandPct: st.bandPct || [110, 120, 130], bandMult: st.bandMult || [1, 2, 3], rateFor,
    specialPay: C.specialPay || [], tadTier: C.tadTier || [], payOverrides: C.payOverrides || [], shops: C.shops || [], bdes, quotas, saveCredit: C.saveCredit || [],
    accelRemap: C.accelRemap || [], accelCredit: C.accelCredit || [], formerBDE: C.formerBDE || [] };
  return { units, cfg, pay, year, reps: [...new Set((rawP.roster || []).map((r) => r[1]))] };
}

for (const v of [0, -0, 0.005, 1.005, 2.675, -2.675, 1234.565, -0.004, 1e-7, 123456789.125, NaN, Infinity, -Infinity, 0.1 + 0.2, 350 * 3.3, 4550.0000000001])
  cmp("commission helpers", `round2 #${v}`, (X) => X.COMM.round2(v));
for (let n = 19000; n <= 21000; n += 7) {
  cmp("commission helpers", `iso ${n}`, (X) => X.COMM.iso(n));
  cmp("commission helpers", `qOf ${n}`, (X) => X.COMM.qOf(X.COMM.iso(n)));
}
for (let yq = 2024; yq <= 2028; yq++) for (let q = 1; q <= 4; q++) for (const f of ["qStart", "qEnd"]) cmp("commission helpers", `${f} ${yq}-Q${q}`, (X) => X.COMM[f](`${yq}-Q${q}`));

if (!comm) console.log(`NOTE: no comm.json at ${commPath}; commission payFor/computePlan checks against real data skipped.`);
else {
  for (const preview of [undefined, 350]) {
    const M = commModel(raw, comm, preview), year = M.year, pv = `preview ${preview ?? "none"}`;
    cmp("computePlan", `${pv} all units`, (X) => X.COMM.computePlan(M.units, M.cfg));
    cmp("computePlan", `${pv} first half`, (X) => X.COMM.computePlan(M.units.slice(0, M.units.length >> 1), M.cfg));
    const days = [toDay(year, 0, 1) - 1, toDay(year, 0, 1), toDay(year, 2, 31), toDay(year, 3, 1), toDay(year, 5, 15), toDay(year, 8, 30), toDay(year, 10, 18), realToday, toDay(year, 11, 31)];
    for (const d of days) cmp("planAtDay", `${pv} day ${d}`, (X) => X.COMM.planAtDay(M.units, M.cfg, d, new Map()));
    for (const today of [realToday, toDay(year, 10, 18), toDay(year, 9, 1)]) {
      const memos = new Map([[L, new Map()], [T, new Map()]]);
      const wins = [];
      for (let m = 0; m < 12; m++) wins.push([`month ${m}`, toDay(year, m, 1), toDay(year, m + 1, 1) - 1]);
      for (let q = 1; q <= 4; q++) wins.push([`Q${q}`, L.COMM.qStart(`${year}-Q${q}`), L.COMM.qEnd(`${year}-Q${q}`)]);
      wins.push(["ytd", toDay(year, 0, 1), today], ["month to date", mStart(today), today], ["Q2-Q4", toDay(year, 3, 1), today]);
      for (const [ri, rep] of M.reps.entries()) for (const [wl, a, e] of wins) {
        if (a > today) continue;
        const b = Math.min(e, today);
        cmp("payFor", `${pv} today ${today} rep#${ri} ${wl}`, (X) => X.COMM.payFor(M.units, M.cfg, M.pay(rep), a, b, memos.get(X)));
        if (wl === "ytd" && ri < 4) cmp("payFor", `${pv} today ${today} rep#${ri} ${wl} (fresh memo)`, (X) => { const p = X.COMM.payFor(M.units, M.cfg, M.pay(rep), a, b); return [p, p.planAt(b)]; });
      }
      cmp("payFor", `${pv} today ${today} unknown rep`, (X) => X.COMM.payFor(M.units, M.cfg, "", toDay(year, 0, 1), today, memos.get(X)));
    }
  }
}

/* ---------- report ---------- */
let total = 0;
for (const [area, st] of [...stats].sort((a, b) => a[0].localeCompare(b[0]))) { total += st.n; console.log(`${st.fail ? "FAIL" : "PASS"} ${area}: ${st.n} comparisons${st.fail ? `, ${st.fail} failed` : ""} (${(st.ms / 1000).toFixed(1)}s)`); }
console.log(`${failures ? "FAIL" : "PASS"}: ${total} comparisons, ${failures} failed (${((Date.now() - t0) / 1000).toFixed(1)}s engine+commission).`);
process.exit(failures ? 1 : 0);
