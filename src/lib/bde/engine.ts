/* BDE View calculation engine. Pure functions, no DOM.
   Every rule follows DATA-AND-METRICS-GUIDE V2 (BD Dashboard, 1 Dec 2026). Section numbers in comments.
   TypeScript port of inline script 0 of bde-view/tests/fixtures/v1-page.html (window.BDE): same functions, same order, same
   floating-point evaluation order. bde-view/tests/engine_equivalence.mjs checks it against the page. Only
   erasable TypeScript syntax is used so Node can run this file directly. */

/** A day number: whole days since 1970-01-01 (UTC calendar date). */
export type Day = number;

/** One row of payload.rows as the API sends it (positional; see decode). */
export type PayloadRow = readonly unknown[];

/** One entry of payload.shops. Only `shop` is read by the engine; the UI reads the rest. */
export interface ShopDim {
  shop: string;
  [key: string]: unknown;
}

/** The /api/data payload (or a rep payload built from it). */
export interface Payload {
  rows: PayloadRow[];
  shops: ShopDim[];
  due?: readonly (readonly [string, Day])[] | null;
  budget?: readonly (readonly [string, string, unknown])[] | null;
  calls?: readonly PayloadRow[] | null;
  rproj?: readonly PayloadRow[] | null;
  notfit?: readonly PayloadRow[] | null;
  generatedAt?: unknown;
  dataLoadedAt?: unknown;
  touchRefreshedAt?: unknown;
  [key: string]: unknown;
}

/** A decoded opportunity (payload.rows entry). */
export interface Opp {
  id: string;
  shop: string;
  name: string;
  stage: string;
  status: string;
  /** created day */
  c: Day;
  /** signed day */
  s: Day | null;
  /** agreement-sent day */
  ra: Day | null;
  v: unknown;
  beds: unknown;
  lost: unknown;
  src: string;
  slk: unknown;
  /** first-touch minutes */
  ft: number | null;
  prior: boolean;
  bulk: boolean;
  lsb: boolean;
  sr: Day | null;
  loc: unknown;
  due: Day | null;
  /** home shop code, set by the page on rep payloads (not by the engine) */
  sh?: string;
}

export type CallKey = "overall" | "rapport" | "diagnosis" | "cash" | "care" | "communication" | "closing";
export interface Call {
  shop: string;
  d: Day;
  overall: unknown;
  rapport: unknown;
  diagnosis: unknown;
  cash: unknown;
  care: unknown;
  communication: unknown;
  closing: unknown;
}
export interface RealtorProjection {
  id: unknown;
  shop: string;
  d: Day;
  name: unknown;
  v: unknown;
  loc: unknown;
}
export interface NotFit {
  shop: string;
  d: Day;
  src: unknown;
  n: number;
}
export interface Decoded {
  opps: Opp[];
  budget: Record<string, Record<string, number>>;
  calls: Call[];
  rproj: RealtorProjection[];
  notfit: NotFit[];
  shops: ShopDim[];
  generatedAt: unknown;
  dataLoadedAt: unknown;
  touchRefreshedAt: unknown;
}

/** A time window (7.3). */
export interface Period {
  key: string;
  start: Day;
  end: Day;
  asOf: Day;
  elapsedEnd: Day;
  ongoing: boolean;
}

const DAY = 86400000;
const OPEN_STAGES: string[] = ["Leads - Not Contacted", "Contacted Leads", "Follow-up At a Later Time", "Overdue", "Rental Agreement Sent"];
const SGL: string[] = ["Internal Referral", "Addition or Return", "Cold Outreach", "Owner Referral", "HOA/CAM", "Realtor Referral", "Events"];
const MGL: string[] = ["Direct Mail", "Online", "Ads", "Email Mktg", "Physical Ads", "Previous Guest"];

/* ---------- days (7.1, 7.2) ---------- */
const toDay = (y: number, m: number, d: number): Day => Math.round(Date.UTC(y, m, d) / DAY);
const ymd = (n: Day): [number, number, number] => { const t = new Date(n * DAY); return [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()]; };
const mStart = (n: Day): Day => { const [y, m] = ymd(n); return toDay(y, m, 1); };
const mEnd = (n: Day): Day => { const [y, m] = ymd(n); return toDay(y, m + 1, 1) - 1; };
const addMonths = (n: Day, k: number): Day => { const [y, m] = ymd(n); return toDay(y, m + k, 1); };
const mKey = (n: Day): string => { const [y, m] = ymd(n); return y + "-" + String(m + 1).padStart(2, "0"); };
const shiftYear = (n: Day): Day => { const [y, m, d] = ymd(n); return toDay(y - 1, m, d); };
const wdBefore = (n: Day): number => { const f = Math.floor(n / 7), r = n - f * 7; return f * 5 + [0, 1, 2, 2, 2, 3, 4, 5][r]; };
const wd = (a: Day, b: Day): number => (b < a ? 0 : wdBefore(b + 1) - wdBefore(a));
const localToday = (): Day => { const d = new Date(); return toDay(d.getFullYear(), d.getMonth(), d.getDate()); };
const median = (arr: readonly number[]): number | null => {
  if (!arr.length) return null;
  const s = arr.slice().sort((a, b) => a - b), h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
const pctIdx = (sorted: readonly number[], p: number): number => sorted[Math.floor(p * (sorted.length - 1))];
const isIntegrated = (o: Opp): boolean => o.s != null && o.s < o.c;

/* ---------- time frames (7.3) ---------- */
const FRAMES: [string, string][] = [["mtd", "This month"], ["lm", "Last month"], ["qtd", "QTD"], ["tq", "This quarter"], ["lq", "Last quarter"], ["ytd", "YTD"], ["ty", "This year"], ["ttm", "TTM"]];
function periodFor(key: string, today: Day): Period {
  const [y, m] = ymd(today), q = Math.floor(m / 3) * 3;
  const r = ({
    mtd: [toDay(y, m, 1), toDay(y, m + 1, 1) - 1],
    lm: [toDay(y, m - 1, 1), toDay(y, m, 1) - 1],
    qtd: [toDay(y, q, 1), toDay(y, m + 1, 1) - 1],
    tq: [toDay(y, q, 1), toDay(y, q + 3, 1) - 1],
    lq: [toDay(y, q - 3, 1), toDay(y, q, 1) - 1],
    ytd: [toDay(y, 0, 1), toDay(y, m + 1, 1) - 1],
    ty: [toDay(y, 0, 1), toDay(y + 1, 0, 1) - 1],
    ly: [toDay(y - 1, 0, 1), toDay(y, 0, 1) - 1],
    ttm: [toDay(y, m - 11, 1), toDay(y, m + 1, 1) - 1],
  } as Record<string, [Day, Day]>)[key] || [toDay(y, m, 1), toDay(y, m + 1, 1) - 1];
  return windowFor(r[0], r[1], today, key);
}
function windowFor(start: Day, end: Day, today: Day, key?: string): Period {
  return { key: key || "custom", start, end, asOf: Math.min(today, end), elapsedEnd: end < today ? end : today - 1, ongoing: end >= today };
}

/* ---------- payload decode (6) ---------- */
function decode(p: Payload): Decoded {
  if (!p || !Array.isArray(p.rows) || !Array.isArray(p.shops)) throw new Error("The data payload is missing rows or shops.");
  const shopSet = new Set(p.shops.map((s) => s.shop));
  const due = new Map((p.due || []).map((d) => [d[0], d[1]]));
  const opps: Opp[] = [];
  for (const r of p.rows) {
    if (r[5] == null || !shopSet.has(r[1] as string)) continue;
    opps.push({ id: r[0] as string, shop: r[1] as string, name: (r[2] as string) || "", stage: r[3] as string, status: r[4] as string, c: r[5] as Day, s: r[6] as Day | null, ra: r[7] as Day | null, v: r[8], beds: r[9], lost: r[10],
      src: (r[11] as string) || "Unknown", slk: r[12], ft: r[13] == null ? null : Number(r[13]), prior: !!Number(r[14] || 0), bulk: !!Number(r[15] || 0), lsb: !!r[16], sr: r[17] as Day | null, loc: r[18], due: due.has(r[0] as string) ? (due.get(r[0] as string) as Day) : null });
  }
  const budget: Record<string, Record<string, number>> = {};
  for (const [shop, month, units] of p.budget || []) { (budget[shop] ||= {})[month] = Number(units) || 0; }
  const calls: Call[] = (p.calls || []).map((c) => ({ shop: c[0] as string, d: c[1] as Day, overall: c[2], rapport: c[3], diagnosis: c[4], cash: c[5], care: c[6], communication: c[7], closing: c[8] }));
  const rproj: RealtorProjection[] = (p.rproj || []).map((r) => ({ id: r[0], shop: r[1] as string, d: r[2] as Day, name: r[3], v: r[4], loc: r[5] }));
  const notfit: NotFit[] = (p.notfit || []).map((n) => ({ shop: n[0] as string, d: n[1] as Day, src: n[2], n: Number(n[3]) || 0 }));
  return { opps, budget, calls, rproj, notfit, shops: p.shops.slice(), generatedAt: p.generatedAt, dataLoadedAt: p.dataLoadedAt, touchRefreshedAt: p.touchRefreshedAt };
}

/* ---------- engine result shapes ---------- */
export interface BudgetMonth { ms: Day; key: string; budget: number; wm: number; a0: number; a1: number; ae: number; fShare: number; eShare: number; full: number; exp: number }
export interface T12 { sig: number; opp: number; conv: number; p75: number }
export interface Sufficiency { bud: number; signed: number; counted: number; conv: number; p75: number; exp: number; value: number | null; deals: Opp[] }
export interface RpcPer {
  p12: number; sent30: number; sig12: number; rrSig12: number; rrLeads12: number;
  ySig: number; share: number; budget3: number; need: number | null; eligible: boolean; coverage: number | null; leadYield: number | null; lowYield: boolean;
}
export interface RpcModel { per: Record<string, RpcPer>; Y: number; YL: number }
export interface LiRanks { call: number; resp: number; sgl: number; tts: number; suff: number; rpc: number | null }
export interface LiRow {
  shop: string;
  call: number | null; resp: number | null; respN: number; respAtCap: boolean; sgl: number | null; sglN: number; tts: number | null;
  suff: number | null; suffD: Sufficiency; rpc: number | null; att: number | null; conv: number | null; signed: number; opps: number; bud: number;
  rank: LiRanks; avgRank: number; overall: number; tier: string;
}
export interface LiResult { rows: LiRow[]; n: number; rpcN: number; cap: number; get: (s: string) => LiRow | undefined }
export interface RankRow {
  shop: string; att: number | null; resp: number | null; conv: number | null; opps: number; sig: number;
  ranks: Record<string, number>; avgRank: number; overall: number;
}
export type RankKey = "att" | "resp" | "conv" | "opps" | "sig";
export interface RankResult { rows: RankRow[]; n: number; get: (s: string) => RankRow | undefined }
export interface Pace {
  signed: number; opps: number; sig: Opp[]; opp: Opp[]; budget: number; expected: number; pace: number | null; graded: boolean;
  attainment: number | null; projected: number | null; vsExpected: number; needed: number; remainingWd: number; perDay: number | null;
  agreementsOut: number; ifAllSign: number | null; conv: number | null; revenue: number; lySigned: number; lyOpps: number;
}
export interface Reason { bad: boolean; text: string }
export interface Split {
  P: Pace; uc: number; needed: number | null; pi: number | null; ci: number | null; graded: boolean; pShort: boolean; cShort: boolean;
  label: string; pipeR: Reason[]; convR: Reason[]; li: LiResult;
}
export type AgedOpp = Opp & { age: number };
export interface SourceRow {
  src: string; sig: number; opp: number; share: number; conv: number; raw: number; alloc: number;
  need: number; expOpps: number; expSig: number; actOpps: number; actSig: number; type: string;
}
export interface GridMonth { ms: Day; label: string; signed: number; budget: number; expected: number; current: boolean; future: boolean; value: number | null }
export interface CleanupItem { what: string; list: Opp[] }

/* ---------- engine ---------- */
function createEngine(payload: Payload, todayArg?: Day | null) {
  const D = decode(payload);
  const today: Day = todayArg == null ? localToday() : todayArg;
  const shopsAll = D.shops.map((s) => s.shop);
  const byShop: Record<string, Opp[]> = {}, callsBy: Record<string, Call[]> = {}, rprojBy: Record<string, RealtorProjection[]> = {}, notfitBy: Record<string, NotFit[]> = {};
  for (const s of shopsAll) { byShop[s] = []; callsBy[s] = []; rprojBy[s] = []; notfitBy[s] = []; }
  for (const o of D.opps) byShop[o.shop].push(o);
  for (const c of D.calls) if (callsBy[c.shop]) callsBy[c.shop].push(c);
  for (const r of D.rproj) if (rprojBy[r.shop]) rprojBy[r.shop].push(r);
  for (const n of D.notfit) if (notfitBy[n.shop]) notfitBy[n.shop].push(n);

  /* 7.5 month-end-weighted signing curve */
  const tm = mStart(today), oldest = addMonths(tm, -24);
  const months = new Map<Day, number[]>();
  for (const o of D.opps) {
    if (o.s == null || o.s < oldest || o.s >= tm) continue;
    const ms = mStart(o.s);
    let rec = months.get(ms); if (!rec) months.set(ms, (rec = []));
    rec.push(wd(ms, o.s) / wd(ms, mEnd(ms)));
  }
  const curveMonths = [...months.values()].filter((a) => a.length >= 20).map((a) => a.sort((x, y) => x - y));
  const curveMemo = new Map<number, number>();
  function curve(e: number, n: number): number {
    if (e <= 0) return 0;
    if (e >= n) return 1;
    if (!curveMonths.length) return e / n;
    const k = e * 100 + n; if (curveMemo.has(k)) return curveMemo.get(k) as number;
    const x = e / n + 1e-9; let sum = 0;
    for (const a of curveMonths) { let lo = 0, hi = a.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid] <= x) lo = mid + 1; else hi = mid; } sum += lo / a.length; }
    const v = sum / curveMonths.length; curveMemo.set(k, v); return v;
  }

  /* 7.6 budget for a window */
  function budgetFor(shops: readonly string[], start: Day, end: Day, elapsedEnd: Day): { full: number; exp: number } {
    let full = 0, exp = 0;
    for (let ms = mStart(start); ms <= end; ms = addMonths(ms, 1)) {
      const me = mEnd(ms), key = mKey(ms);
      let b = 0; for (const s of shops) b += (D.budget[s] && D.budget[s][key]) || 0;
      if (!b) continue;
      const wm = wd(ms, me), first = Math.max(start, ms);
      const a0 = wd(ms, first - 1), a1 = wd(ms, Math.min(end, me));
      const ae = elapsedEnd < first ? a0 : Math.min(wd(ms, Math.min(elapsedEnd, me)), a1);
      full += b * Math.max(curve(a1, wm) - curve(a0, wm), 0);
      exp += b * Math.max(curve(ae, wm) - curve(a0, wm), 0);
    }
    return { full, exp };
  }
  function budgetBreakdown(shops: readonly string[], start: Day, end: Day, elapsedEnd: Day): BudgetMonth[] {
    const out: BudgetMonth[] = [];
    for (let ms = mStart(start); ms <= end; ms = addMonths(ms, 1)) {
      const me = mEnd(ms), key = mKey(ms);
      let b = 0; for (const s of shops) b += (D.budget[s] && D.budget[s][key]) || 0;
      const wm = wd(ms, me), first = Math.max(start, ms);
      const a0 = wd(ms, first - 1), a1 = wd(ms, Math.min(end, me));
      const ae = elapsedEnd < first ? a0 : Math.min(wd(ms, Math.min(elapsedEnd, me)), a1);
      const fShare = Math.max(curve(a1, wm) - curve(a0, wm), 0), eShare = Math.max(curve(ae, wm) - curve(a0, wm), 0);
      out.push({ ms, key, budget: b, wm, a0, a1, ae, fShare, eShare, full: b * fShare, exp: b * eShare });
    }
    return out;
  }
  const hasBudgetMonth = (shop: string, ms: Day): boolean => !!(D.budget[shop] && D.budget[shop][mKey(ms)]);

  /* basic counts (8.1) */
  const inW = (d: Day | null | undefined, a: Day, b: Day): boolean => d != null && d >= a && d <= b;
  const signups = (opps: readonly Opp[], a: Day, b: Day): Opp[] => opps.filter((o) => inW(o.s, a, b));
  const created = (opps: readonly Opp[], a: Day, b: Day): Opp[] => opps.filter((o) => inW(o.c, a, b));
  const signDays = (sigs: readonly Opp[]): number[] => sigs.filter((o) => (o.s as Day) > o.c).map((o) => (o.s as Day) - o.c);

  /* 8.3 response time */
  const eligibleOpps = (opps: readonly Opp[], a: Day, b: Day): Opp[] => opps.filter((o) => inW(o.c, a, b) && o.ft != null && o.ft >= 1 && !o.prior && !o.bulk && !isIntegrated(o));
  const eligibleMins = (opps: readonly Opp[], a: Day, b: Day): number[] => opps.filter((o) => inW(o.c, a, b) && o.ft != null && o.ft >= 1 && !o.prior && !o.bulk && !isIntegrated(o)).map((o) => o.ft as number);
  function responseCap(minsList: readonly (readonly number[])[]): number {
    const all = ([] as number[]).concat(...minsList).sort((x, y) => x - y);
    return all.length ? Math.min(4320, pctIdx(all, 0.95)) : 4320;
  }
  const cappedMedian = (mins: readonly number[], cap: number): number | null => median(mins.map((x) => Math.min(x, cap)));

  /* 8.7 call score */
  function callAvg(shop: string, a: Day, b: Day, key: CallKey = "overall"): { avg: number | null; n: number } {
    const v = callsBy[shop].filter((c) => inW(c.d, a, b) && c[key] != null).map((c) => Number(c[key]));
    return { avg: v.length ? v.reduce((x, y) => x + y, 0) / v.length : null, n: v.length };
  }

  /* 8.9 pipeline sufficiency */
  const t12cache: Record<string, T12> = {};
  function t12(shop: string): T12 {
    if (t12cache[shop]) return t12cache[shop];
    const a = today - 364, opps = byShop[shop];
    const sig = signups(opps, a, today), opp = created(opps, a, today);
    const days = signDays(sig).sort((x, y) => x - y);
    return (t12cache[shop] = { sig: sig.length, opp: opp.length, conv: opp.length ? sig.length / opp.length : 0, p75: days.length ? pctIdx(days, 0.75) : 30 });
  }
  function sufficiency(shop: string, ps: Day, pe: Day): Sufficiency {
    const bud = budgetFor([shop], ps, pe, pe).full;
    const signed = signups(byShop[shop], ps, Math.min(pe, today)).length;
    let counted = 0; const deals: Opp[] = [];
    const t = t12(shop);
    if (pe >= today) {
      for (const o of byShop[shop]) {
        if (o.status !== "open" || !OPEN_STAGES.includes(o.stage)) continue;
        let ok: boolean;
        if (o.stage === "Follow-up At a Later Time" && o.due != null) ok = o.due >= today && o.due <= pe;
        else {
          const win = ["Leads - Not Contacted", "Contacted Leads", "Rental Agreement Sent"].includes(o.stage) ? Math.max(t.p75, 45) : t.p75;
          ok = Math.max(today, ps) - o.c <= win;
        }
        if (ok) { counted++; deals.push(o); }
      }
    }
    const exp = counted * t.conv;
    return { bud, signed, counted, conv: t.conv, p75: t.p75, exp, value: bud > 0 ? (signed + exp) / bud : null, deals };
  }

  /* 8.10 realtor projection coverage */
  let rpcAll: RpcModel | null = null;
  function rpcModel(): RpcModel {
    if (rpcAll) return rpcAll;
    const a = today - 364, a30 = today - 29, per: Record<string, RpcPer> = {};
    let P = 0, RS = 0, RL = 0;
    for (const s of shopsAll) {
      const p12 = rprojBy[s].filter((r) => inW(r.d, a, today)).length;
      const sent30 = rprojBy[s].filter((r) => inW(r.d, a30, today)).length;
      const sig = signups(byShop[s], a, today);
      const rrSig12 = sig.filter((o) => o.src === "Realtor Referral").length;
      const rrLeads12 = created(byShop[s], a, today).filter((o) => o.src === "Realtor Referral").length;
      per[s] = { p12, sent30, sig12: sig.length, rrSig12, rrLeads12 } as RpcPer;
      P += p12; RS += rrSig12; RL += rrLeads12;
    }
    const Y = P ? RS / P : 0, YL = P ? RL / P : 0;
    for (const s of shopsAll) {
      const r = per[s];
      const loaded = Object.values(D.budget[s] || {}).filter((x) => x > 0);
      const avgB = loaded.length ? loaded.reduce((x, y) => x + y, 0) / loaded.length : 0;
      let budget3 = 0;
      for (let k = 1; k <= 3; k++) { const ms = addMonths(tm, k); budget3 += hasBudgetMonth(s, ms) ? D.budget[s][mKey(ms)] : avgB; }
      r.ySig = (r.rrSig12 + 200 * Y) / (r.p12 + 200);
      r.share = r.sig12 ? r.rrSig12 / r.sig12 : 0;
      r.budget3 = budget3;
      r.need = r.ySig > 0 ? (budget3 * r.share) / 3 / r.ySig : null;
      r.eligible = r.share >= 0.05 && (r.need as number) > 0;
      r.coverage = r.eligible ? r.sent30 / (r.need as number) : null;
      r.leadYield = r.p12 ? r.rrLeads12 / r.p12 : null;
      r.lowYield = r.p12 >= 100 && (r.leadYield as number) < YL / 2;
    }
    return (rpcAll = { per, Y, YL });
  }

  /* ranking (8.11) */
  function rankValues(vals: readonly (number | null | undefined)[], dir: number): number[] { // dir 1 = higher is better, -1 = lower is better
    const idx = (vals.map((v, i) => [v, i]) as [number, number][]).filter(([v]) => v != null && !Number.isNaN(v)).sort((x, y) => (dir > 0 ? y[0] - x[0] : x[0] - y[0]));
    const out = vals.map(() => idx.length + 1);
    idx.forEach(([v, i], k) => { out[i] = k > 0 && idx[k - 1][0] === v ? out[idx[k - 1][1]] : k + 1; });
    return out;
  }
  const tierOf = (rank: number, n: number): string => (rank <= Math.ceil(n / 3) ? "Top third" : rank <= Math.ceil((2 * n) / 3) ? "Middle third" : "Bottom third");

  /* leading indicators across every shop for a window */
  function liCompute(a: Day, b: Day, suffRange: readonly Day[]): LiResult {
    const rows = shopsAll.map((s) => ({ shop: s }) as LiRow);
    const mins = shopsAll.map((s) => eligibleMins(byShop[s], a, b));
    const cap = responseCap(mins);
    const rpc = rpcModel();
    rows.forEach((r, i) => {
      const s = r.shop, opps = byShop[s];
      const sig = signups(opps, a, b), opp = created(opps, a, b);
      const bud = budgetFor([s], a, b, b).full;
      r.call = callAvg(s, a, b).avg;
      r.resp = cappedMedian(mins[i], cap); r.respN = mins[i].length; r.respAtCap = r.resp != null && r.resp >= cap;
      r.sgl = bud > 0 ? opp.filter((o) => SGL.includes(o.src)).length / bud : null;
      r.sglN = opp.filter((o) => SGL.includes(o.src)).length;
      r.tts = median(signDays(sig));
      const su = sufficiency(s, suffRange[0], suffRange[1]); r.suff = su.value; r.suffD = su;
      r.rpc = rpc.per[s].coverage;
      r.att = bud > 0 ? sig.length / bud : null;
      r.conv = opp.length ? sig.length / opp.length : null;
      r.signed = sig.length; r.opps = opp.length; r.bud = bud;
    });
    const n = rows.length;
    const rk = { call: rankValues(rows.map((r) => r.call), 1), resp: rankValues(rows.map((r) => r.resp), -1), sgl: rankValues(rows.map((r) => r.sgl), 1),
      tts: rankValues(rows.map((r) => r.tts), -1), suff: rankValues(rows.map((r) => r.suff), 1), rpc: rankValues(rows.map((r) => r.rpc), 1) };
    const rpcN = rows.filter((r) => r.rpc != null).length;
    rows.forEach((r, i) => {
      r.rank = { call: rk.call[i], resp: rk.resp[i], sgl: rk.sgl[i], tts: rk.tts[i], suff: rk.suff[i], rpc: r.rpc != null ? rk.rpc[i] : null };
      const four = rk.resp[i] + rk.sgl[i] + rk.tts[i] + rk.suff[i];
      r.avgRank = r.rpc != null ? (four + rk.rpc[i]) / 5 : four / 4;
    });
    const ov = rankValues(rows.map((r) => r.avgRank), -1);
    rows.forEach((r, i) => { r.overall = ov[i]; r.tier = tierOf(ov[i], n); });
    return { rows, n, rpcN, cap, get: (s) => rows.find((r) => r.shop === s) };
  }

  /* 8.13 rank badge for a time frame */
  function rankBadge(pr: Period): RankResult {
    const a = pr.start, b = pr.asOf;
    const mins = shopsAll.map((s) => eligibleMins(byShop[s], a, b)), cap = responseCap(mins);
    const rows = shopsAll.map((s, i) => {
      const sig = signups(byShop[s], a, b).length, opp = created(byShop[s], a, b).length;
      const bf = budgetFor([s], pr.start, pr.end, pr.elapsedEnd), den = pr.ongoing ? bf.exp : bf.full;
      return { shop: s, att: den > 0 ? sig / den : null, resp: cappedMedian(mins[i], cap), conv: opp ? sig / opp : null, opps: opp, sig } as RankRow;
    });
    return overallRank(rows, [["att", 1], ["resp", -1], ["opps", 1], ["sig", 1]]);
  }
  function overallRank(rows: RankRow[], spec: readonly (readonly [RankKey, number])[]): RankResult {
    const ranks = spec.map(([k, d]) => rankValues(rows.map((r) => r[k]), d));
    rows.forEach((r, i) => { r.ranks = {}; spec.forEach(([k], j) => (r.ranks[k] = ranks[j][i])); r.avgRank = ranks.reduce((t, rr) => t + rr[i], 0) / spec.length; });
    const ov = rankValues(rows.map((r) => r.avgRank), -1);
    rows.forEach((r, i) => (r.overall = ov[i]));
    return { rows, n: rows.length, get: (s) => rows.find((r) => r.shop === s) };
  }

  /* 8.12 BD leaderboard for one calendar month */
  function leaderboard(ms: Day): RankResult {
    const me = mEnd(ms), b = Math.min(me, today);
    const mins = shopsAll.map((s) => eligibleMins(byShop[s], ms, b)), cap = responseCap(mins);
    const rows = shopsAll.map((s, i) => {
      const sig = signups(byShop[s], ms, b).length, opp = created(byShop[s], ms, b).length, bud = budgetFor([s], ms, me, me).full;
      return { shop: s, att: bud > 0 ? sig / bud : null, resp: cappedMedian(mins[i], cap), conv: opp ? sig / opp : null, opps: opp, sig } as RankRow;
    });
    return overallRank(rows, [["att", 1], ["resp", -1], ["opps", 1], ["sig", 1]]);
  }

  /* 8.2 pace for one shop and window */
  function pace(shop: string, pr: Period): Pace {
    const opps = byShop[shop];
    const sig = signups(opps, pr.start, pr.asOf), opp = created(opps, pr.start, pr.asOf);
    const bf = budgetFor([shop], pr.start, pr.end, pr.elapsedEnd);
    const out = activeAgreements(shop).active.length;
    const signed = sig.length, p = bf.exp > 0 ? signed / bf.exp : null;
    const remainingWd = pr.ongoing ? wd(today, pr.end) : 0;
    const needed = Math.max(bf.full - signed, 0);
    const ly = { start: shiftYear(pr.start), asOf: shiftYear(pr.asOf) };
    return { signed, opps: opp.length, sig, opp, budget: bf.full, expected: bf.exp, pace: p, graded: bf.exp >= 1.5,
      attainment: bf.full > 0 ? signed / bf.full : null, projected: pr.ongoing ? (p != null ? p * bf.full : null) : signed,
      vsExpected: signed - bf.exp, needed, remainingWd, perDay: remainingWd ? needed / remainingWd : null,
      agreementsOut: out, ifAllSign: bf.full > 0 ? (signed + out) / bf.full : null,
      conv: opp.length ? signed / opp.length : null, revenue: sig.reduce((t, o) => t + (Number(o.v) || 0), 0),
      lySigned: signups(opps, ly.start, ly.asOf).length, lyOpps: created(opps, ly.start, ly.asOf).length };
  }

  /* 8.14 signups = pipeline x conversion */
  function split(shop: string, pr: Period): Split {
    const P = pace(shop, pr), t = t12(shop);
    const uc = t.conv;
    const needed = P.budget > 0 && uc > 0 ? P.expected / uc : null;
    const pi = needed ? P.opps / needed : null;
    const ci = uc > 0 && P.conv != null ? P.conv / uc : null;
    const graded = P.budget > 0 && P.graded && pi != null && ci != null;
    const pShort = pi != null && pi < 0.95, cShort = ci != null && ci < 0.95;
    const label = !graded ? "Not graded" : pShort && cShort ? "Both short" : pShort ? "Pipeline short" : cShort ? "Conversion short" : "Both healthy";
    const li = liCompute(pr.start, pr.asOf, [pr.start, pr.end]), me = li.get(shop) as LiRow, half = li.n / 2;
    const pipeR: Reason[] = [], convR: Reason[] = [];
    if (needed != null) pipeR.push({ bad: P.opps < needed, text: `${fmtN(P.opps)} ${P.opps === 1 ? "opportunity" : "opportunities"} created vs ${fmtN(needed, 1)} needed for this pace` });
    if (me.rank.sgl > half) pipeR.push({ bad: true, text: `Self-generated leads per budgeted unit ranks ${me.rank.sgl} of ${li.n}` });
    if (P.lyOpps && P.opps < P.lyOpps) pipeR.push({ bad: true, text: `Opportunities down vs same dates last year (${fmtN(P.opps)} vs ${fmtN(P.lyOpps)})` });
    if (me.suff != null && me.suff < 0.8) pipeR.push({ bad: true, text: `Pipeline sufficiency is ${fmtP(me.suff)} for this period` });
    if (P.conv != null && uc > 0) convR.push({ bad: P.conv < uc, text: `Conversion ${fmtP(P.conv)} vs your usual ${fmtP(uc)} (last 12 months)` });
    if (me.rank.resp > half) convR.push({ bad: true, text: `Response time ranks ${me.rank.resp} of ${li.n}` });
    if (me.rank.call > half) convR.push({ bad: true, text: `Call score ranks ${me.rank.call} of ${li.n}` });
    if (me.rank.tts > half) convR.push({ bad: true, text: `Time to sale ranks ${me.rank.tts} of ${li.n}` });
    return { P, uc, needed, pi, ci, graded, pShort, cShort, label, pipeR, convR, li };
  }

  /* 8.5 agreements, fresh and open opportunities */
  function activeAgreements(shop: string): { active: AgedOpp[]; stale: AgedOpp[] } {
    const all = byShop[shop].filter((o) => o.stage === "Rental Agreement Sent" && o.status === "open").map((o) => ({ ...o, age: today - (o.ra ?? o.c) }));
    return { active: all.filter((o) => o.age <= 60), stale: all.filter((o) => o.age > 60) };
  }
  function openDeals(shop: string): Opp[] { return byShop[shop].filter((o) => o.status === "open" && OPEN_STAGES.includes(o.stage)); }
  function fresh90(shop: string): Opp[] { return openDeals(shop).filter((o) => o.c >= today - 89); }
  function freshNotContacted(shop: string): Opp[] { return byShop[shop].filter((o) => o.status === "open" && OPEN_STAGES.includes(o.stage) && o.stage !== "Rental Agreement Sent" && o.c >= today - 29 && o.ft == null); }
  function quarterCoverage(shop: string): { fresh: number; gap: number; signed: number; budget: number; value: number | null } {
    const q = periodFor("tq", today), bf = budgetFor([shop], q.start, q.end, q.elapsedEnd);
    const so = signups(byShop[shop], q.start, today).length, gap = Math.max(bf.full - so, 0), f = fresh90(shop).length;
    return { fresh: f, gap, signed: so, budget: bf.full, value: gap > 0 ? f / gap : null };
  }

  /* 8.15 lead source pacing */
  function sourcePlan(shop: string, pr: Period): { rows: SourceRow[]; budget: number; expected: number } {
    const [y, m, d] = ymd(pr.start), a = toDay(y - 1, m, d), b = pr.start - 1;
    const sigs = signups(byShop[shop], a, b), opps = created(byShop[shop], a, b);
    const srcs = [...new Set([...SGL, ...MGL, "Unknown"])];
    const tot = sigs.length;
    const bf = budgetFor([shop], pr.start, pr.end, pr.elapsedEnd);
    const rows = srcs.map((src) => {
      const sg = sigs.filter((o) => o.src === src).length, op = opps.filter((o) => o.src === src).length;
      return { src, sig: sg, opp: op, share: tot ? sg / tot : 0, conv: op && sg ? Math.min(sg / op, 1) : 0.3 } as SourceRow;
    });
    const total = Math.round(bf.full);
    rows.forEach((r) => { r.raw = total * r.share; r.alloc = Math.floor(r.raw); });
    let left = total - rows.reduce((t, r) => t + r.alloc, 0);
    rows.slice().sort((x, y) => (y.raw - Math.floor(y.raw)) - (x.raw - Math.floor(x.raw))).forEach((r) => { if (left > 0 && r.share > 0) { r.alloc++; left--; } });
    const ratio = bf.full > 0 ? bf.exp / bf.full : 0;
    const ps = signups(byShop[shop], pr.start, pr.asOf), po = created(byShop[shop], pr.start, pr.asOf);
    rows.forEach((r) => {
      r.need = r.alloc / r.conv; r.expOpps = r.need * ratio; r.expSig = r.alloc * ratio;
      r.actOpps = po.filter((o) => o.src === r.src).length; r.actSig = ps.filter((o) => o.src === r.src).length;
      r.type = SGL.includes(r.src) ? "SGL" : MGL.includes(r.src) ? "MGL" : "Unknown";
    });
    return { rows: rows.filter((r) => r.alloc > 0 || r.actOpps > 0 || r.actSig > 0), budget: bf.full, expected: bf.exp };
  }

  /* monthly grid (8.2) */
  function monthlyGrid(shop: string, year: number): GridMonth[] {
    const out: GridMonth[] = [];
    for (let m = 0; m < 12; m++) {
      const ms = toDay(year, m, 1), me = mEnd(ms);
      if (ms > today + 400) break;
      const pr = windowFor(ms, me, today, "m");
      const bf = budgetFor([shop], ms, me, pr.elapsedEnd), sig = signups(byShop[shop], ms, Math.min(me, today)).length;
      const current = ms <= today && today <= me, future = ms > today;
      out.push({ ms, label: new Date(ms * DAY).toLocaleString("en-US", { month: "short", timeZone: "UTC" }), signed: sig, budget: bf.full, expected: bf.exp, current, future,
        value: future ? null : current ? (bf.exp >= 1.5 ? sig / bf.exp : null) : bf.full > 0 ? sig / bf.full : null });
    }
    return out;
  }

  /* data cleanup for the rep (8.15 data quality, this shop) */
  function cleanup(shop: string, a: Day, b: Day): CleanupItem[] {
    const sig = signups(byShop[shop], a, b), out: CleanupItem[] = [];
    const add = (what: string, list: Opp[]) => list.length && out.push({ what, list });
    add("Signed with no contract value", sig.filter((o) => !Number(o.v)));
    add("Signed with no bedrooms", sig.filter((o) => o.beds == null || o.beds === ""));
    add("Signed with no agreement-sent date", sig.filter((o) => o.ra == null));
    add("Lead source blank", created(byShop[shop], a, b).filter((o) => o.lsb));
    add("Signed stage with no sign date", byShop[shop].filter((o) => o.stage === "Rental Agreement Signed" && o.sr == null && inW(o.c, a, b)));
    add("Agreement out 60+ days", activeAgreements(shop).stale);
    return out;
  }

  return { D, today, shopsAll, byShop, callsBy, rprojBy, notfitBy, curve, budgetFor, periodFor: (k: string) => periodFor(k, today), windowFor: (a: Day, b: Day) => windowFor(a, b, today),
    signups, created, signDays, eligibleMins, eligibleOpps, budgetBreakdown, isIntegrated, responseCap, cappedMedian, callAvg, t12, sufficiency, rpcModel, rankValues, liCompute, rankBadge, leaderboard,
    pace, split, activeAgreements, openDeals, fresh90, freshNotContacted, quarterCoverage, sourcePlan, monthlyGrid, cleanup, tierOf };
}

/* ---------- formatting ---------- */
function fmtN(v: unknown, dp = 0): string { if (v == null || Number.isNaN(v)) return "–"; return Number(v).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
function fmtP(v: number | null | undefined, dp = 0): string { if (v == null || !isFinite(v)) return "–"; return (v * 100).toLocaleString("en-US", { maximumFractionDigits: dp }) + "%"; }
function fmtMin(m: number | null | undefined, atCap?: boolean): string { if (m == null) return "–"; const p = atCap ? "+" : ""; if (m < 60) return Math.round(m) + " min" + p; if (m < 1440) return (m / 60).toFixed(1) + " hr" + p; return (m / 1440).toFixed(1) + " days" + p; }
function fmtMoney(v: number | null | undefined): string { if (v == null) return "–"; return "$" + Math.round(v).toLocaleString("en-US"); }
function health(v: number | null | undefined): "mute" | "good" | "warn" | "bad" { if (v == null || !isFinite(v)) return "mute"; return v >= 1 ? "good" : v >= 0.8 ? "warn" : "bad"; }
const fmtDay = (n: Day | null | undefined): string => (n == null ? "–" : new Date(n * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }));

export const BDE = { createEngine, decode, periodFor, windowFor, toDay, ymd, wd, mStart, mEnd, addMonths, median, FRAMES, OPEN_STAGES, SGL, MGL, fmtN, fmtP, fmtMin, fmtMoney, fmtDay, health, localToday };

export type Engine = ReturnType<typeof createEngine>;
export type BdeApi = typeof BDE;
