/* ---------- Commission estimate engine ----------
   computePlan is a direct port of Appendix A of the BD Commissions & Accelerator spec
   (same operation order, first-match lookups, quirks kept). Units come from ContactPoint;
   each unit is credited to the shop's primary BDE for its RA month (2026 BDE roster).
   TypeScript port of inline script 1 of bde-view/tests/fixtures/v1-page.html (window.COMM); bde-view/tests/engine_equivalence.mjs
   checks it against the page. Only erasable TypeScript syntax is used so Node can run this file directly. */

/** A signed unit fed to computePlan. Extra fields are copied onto the plan row untouched. */
export interface CommUnit {
  unitKey?: unknown;
  shop: string;
  propertyName?: unknown;
  /** ISO date (YYYY-MM-DD) the rental agreement was signed */
  raDate?: string | null;
  rep?: unknown;
  bedrooms?: unknown;
  bedsOverride?: unknown;
  value?: unknown;
  saveKeep?: unknown;
  struck?: unknown;
  accelOnly?: unknown;
  splitPct?: unknown;
  primaryRow?: unknown;
  sortOrder?: unknown;
  rowNo?: unknown;
  [key: string]: unknown;
}

export interface CommConfig {
  planYear: number;
  lotAmount: number;
  elpRate: number;
  bandPct: number[];
  bandMult: number[];
  /** rate per bedroom for a rep on an ISO date; undefined = not on the master */
  rateFor: (rep: string, d: string | null) => unknown;
  specialPay: { name: unknown; rule: string }[];
  tadTier: { beds: number; perBed: number }[];
  payOverrides: { pay: unknown; name: unknown; shop: unknown }[];
  shops: { tabAgentKey: unknown; code: string }[];
  bdes: { quarter: string; code: string; bde: unknown }[];
  quotas: { code: string; quarter: string; budget: unknown }[];
  saveCredit: { shop: unknown; credit: number }[];
  accelRemap: { quarter: unknown; rep: unknown; fromCode: unknown; toCode: unknown }[];
  accelCredit: { creditKey: unknown; countToward: unknown }[];
  formerBDE: unknown[];
}

/** One computed plan row: the unit's own fields plus everything computePlan derives. */
export interface PlanRow extends CommUnit {
  rowNo: number;
  rep: string;
  creditKey: string;
  quotaCode: string;
  rateRule: string;
  payOverride: string;
  struckY: boolean;
  raDateOK: boolean;
  eligible: boolean;
  bedsUsed: unknown;
  bedsNum: number;
  hasBeds: boolean;
  isLot: boolean;
  rate: number;
  calcCommission: number;
  commission: number;
  month: string;
  quarter: string;
  isSave: boolean;
  isAdd: boolean;
  shopAdd: boolean;
  sellerElig: boolean;
  accelCode: string;
  seqKey: string;
  shopQtrKey: string;
  isBDE: boolean;
  isAnyBDE: boolean;
  countsForBDE: boolean;
  orderKey: number;
  qtrQuota: number;
  saveCredit: number;
  isHelper: boolean;
  seqNo: number | "";
  helperCounts: boolean;
  saveCounts: boolean;
  saveCreditUsed: number;
  helperCredit: number;
  saveCreditBefore: number;
  quotaPosition: number | "";
  finalPosition: number | "";
  tierReached: number;
  unitTier: number;
  band: number;
  multiplier: number;
  accelAmount: number;
}

export type PlanMemo = Map<number, PlanRow[]>;

export interface QuarterAccel { q: string; accel: number; qtd: number }
export interface Pay {
  commission: number;
  accelerator: number;
  total: number;
  rows: PlanRow[];
  allRows: PlanRow[];
  byQ: QuarterAccel[];
  planAt: (d: number) => PlanRow[];
}

function computePlan(units: readonly CommUnit[], cfg: CommConfig): PlanRow[] {
  const K = (s: unknown) => (s == null ? "" : String(s)).toLowerCase();
  const T = (s: unknown) => (s == null ? "" : String(s)).trim();
  const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  const blank = (x: unknown) => x === null || x === undefined || x === "";
  const dayNo = (iso: string) => Math.round(Date.parse(iso + "T00:00:00Z") / 86400000);
  const NOT = "Not on master";
  const [P1, P2, P3] = cfg.bandPct, [M1, M2, M3] = cfg.bandMult;
  const tgt = (q: number, p: number) => Math.trunc((q * p) / 100);
  const special = new Map<string, string>(); for (const r of cfg.specialPay) if (!special.has(K(r.name))) special.set(K(r.name), r.rule);
  const shopByKey = new Map<string, string>(); for (const r of cfg.shops) if (!shopByKey.has(K(r.tabAgentKey))) shopByKey.set(K(r.tabAgentKey), r.code);
  const tad = [...cfg.tadTier].sort((a, b) => a.beds - b.beds);
  const bdes = cfg.bdes.filter(b => !blank(b.bde));
  const bdeExact = new Set(bdes.map(b => K(b.quarter + "|" + b.code + "|" + b.bde)));
  const bdeAny = new Set(bdes.map(b => K(b.quarter + "|" + b.bde)));
  const former = new Set(cfg.formerBDE.map(K));
  const quota = new Map<string, number>(); for (const q of cfg.quotas) { const k = K(q.code + "|" + q.quarter); quota.set(k, (quota.get(k) || 0) + (isNum(q.budget) ? q.budget : 0)); }
  const saveCr = new Map<string, number>(); for (const s of cfg.saveCredit) if (!saveCr.has(K(s.shop))) saveCr.set(K(s.shop), s.credit);
  const accCredit = new Map<string, string>(); for (const a of cfg.accelCredit) if (!accCredit.has(K(a.creditKey))) accCredit.set(K(a.creditKey), a.countToward == null ? "" : String(a.countToward));
  const remap = new Map<string, string>(); for (const a of cfg.accelRemap) { const k = K(a.quarter + "|" + a.rep + "|" + a.fromCode); if (!remap.has(k)) remap.set(k, a.toCode == null ? "" : String(a.toCode)); }
  const blocked = (rep: string, shop: unknown) => cfg.payOverrides.some(p => K(p.pay) === "no" && K(p.name) === K(rep) && (K(p.shop) === K(shop) || K(p.shop) === "all shops"));

  const rows = units.map((u, i) => {
    const r = { ...u } as PlanRow;
    r.rowNo = isNum(u.rowNo) ? u.rowNo : i + 1;
    r.rep = u.rep == null ? "" : String(u.rep);
    const d = blank(u.raDate) ? null : (u.raDate as string);
    r.creditKey = (!blank(u.unitKey) ? String(u.unitKey)
      : "MANUAL|" + u.shop + "|" + (d || "nodate") + "|" + T(u.propertyName).toLowerCase()) + "|" + r.rep;
    r.quotaCode = shopByKey.get(K(u.shop + "|" + r.rep)) ?? shopByKey.get(K(u.shop + "|")) ?? u.shop;
    r.rateRule = r.rep === "" ? NOT : special.has(K(r.rep)) ? (special.get(K(r.rep)) as string)
      : (cfg.rateFor(r.rep, d) !== undefined ? "STD" : NOT);
    r.payOverride = r.rep !== "" && blocked(r.rep, u.shop) ? "No" : "";
    r.struckY = K(u.struck) === "y";
    r.raDateOK = d !== null && Number(d.slice(0, 4)) === cfg.planYear;
    r.eligible = r.rateRule !== NOT && r.payOverride !== "No" && !r.struckY && r.raDateOK;
    r.bedsUsed = !blank(u.bedsOverride) ? u.bedsOverride : (blank(u.bedrooms) ? "" : u.bedrooms);
    r.bedsNum = isNum(r.bedsUsed) ? r.bedsUsed : 0;
    r.hasBeds = isNum(r.bedsUsed);
    r.isLot = typeof r.bedsUsed === "string" && T(r.bedsUsed).toLowerCase() === "lot";
    if (r.rateRule === "STD") {
      const v = cfg.rateFor(r.rep, d);
      r.rate = isNum(v) ? v : (T(v) !== "" && Number.isFinite(Number(T(v))) ? Number(T(v)) : 0);
    } else if (r.rateRule === "TAD-TIER" && r.hasBeds) {
      const x = Math.min(10, r.bedsNum); let p: number | null = null;
      for (const t of tad) if (t.beds <= x) p = t.perBed;
      r.rate = p === null ? NaN : p;
    } else r.rate = 0;
    const split = isNum(u.splitPct) ? u.splitPct : 1;
    if (!r.eligible) r.calcCommission = 0;
    else {
      let base: number;
      if (r.isLot) base = cfg.lotAmount;
      else if (r.rateRule === "ELP-PCT") base = (isNum(u.value) && r.hasBeds) ? u.value * r.bedsNum * cfg.elpRate : 0;
      else base = r.bedsNum * r.rate;
      r.calcCommission = base * split;
    }
    r.commission = T(u.accelOnly).toUpperCase() === "Y" ? 0 : r.calcCommission;
    r.month = r.raDateOK ? (d as string).slice(0, 7) : "";
    r.quarter = r.raDateOK ? (d as string).slice(0, 4) + "-Q" + Math.ceil(Number((d as string).slice(5, 7)) / 3) : "";
    r.isSave = T(u.saveKeep).toLowerCase() === "yes";
    r.isAdd = !r.isSave && !r.struckY && r.raDateOK;
    r.shopAdd = r.isAdd && !(isNum(u.primaryRow) && u.primaryRow === 0);
    r.sellerElig = r.isAdd && r.eligible;
    if (r.quarter === "" || r.rep === "") r.accelCode = r.quotaCode;
    else if (accCredit.has(K(r.creditKey))) { const c = accCredit.get(K(r.creditKey)) as string; r.accelCode = c === "" ? r.quotaCode : c; }
    else if (remap.has(K(r.quarter + "|" + r.rep + "|" + r.quotaCode))) { const c = remap.get(K(r.quarter + "|" + r.rep + "|" + r.quotaCode)) as string; r.accelCode = c === "" ? r.quotaCode : c; }
    else r.accelCode = r.quotaCode;
    r.seqKey = K(r.accelCode + "|" + r.rep + "|" + r.quarter);
    r.shopQtrKey = K(r.accelCode + "|" + r.quarter);
    r.isBDE = r.quarter !== "" && r.rep !== "" && bdeExact.has(K(r.quarter + "|" + r.accelCode + "|" + r.rep));
    r.isAnyBDE = r.quarter !== "" && r.rep !== "" && (bdeAny.has(K(r.quarter + "|" + r.rep)) || former.has(K(r.rep)));
    r.countsForBDE = r.sellerElig && r.isBDE;
    r.orderKey = d !== null ? dayNo(d) * 100000 + (isNum(u.sortOrder) ? u.sortOrder : 50000 + r.rowNo) : 0;
    r.qtrQuota = r.quarter === "" ? 0 : (quota.get(K(r.accelCode + "|" + r.quarter)) || 0);
    r.saveCredit = (r.isSave && r.eligible && r.isBDE) ? (saveCr.get(K(u.shop)) ?? 0) : 0;
    return r;
  });

  const cfbUnit = new Set(rows.filter(r => r.countsForBDE).map(r => K(r.shop + "|" + r.raDate + "|" + r.propertyName)));
  for (const r of rows) r.isHelper = r.shopAdd && r.quarter !== "" && !r.isAnyBDE && !cfbUnit.has(K(r.shop + "|" + r.raDate + "|" + r.propertyName));
  const group = (key: "seqKey" | "shopQtrKey") => { const m = new Map<string, PlanRow[]>(); for (const r of rows) { const k = r[key]; if (!m.has(k)) m.set(k, []); (m.get(k) as PlanRow[]).push(r); } return m; };
  const bySeq = group("seqKey"), byShopQtr = group("shopQtrKey");
  const before = (arr: PlanRow[], k: number) => arr.filter(x => x.orderKey < k);
  const maxSeq = (arr: PlanRow[]) => arr.reduce((m, x) => (isNum(x.seqNo) && x.seqNo > m ? x.seqNo : m), 0);
  const sum = (arr: PlanRow[], f: (x: PlanRow) => number) => arr.reduce((s, x) => s + f(x), 0);

  for (const r of rows) r.seqNo = r.countsForBDE ? (bySeq.get(r.seqKey) as PlanRow[]).filter(x => x.countsForBDE && x.orderKey <= r.orderKey).length : "";
  for (const r of rows) {
    if (!r.isHelper) { r.helperCounts = false; continue; }
    const prior = before(byShopQtr.get(r.shopQtrKey) as PlanRow[], r.orderKey);
    const pos = maxSeq(prior.filter(x => x.countsForBDE)) + prior.filter(x => x.isHelper).length + sum(prior, x => x.saveCredit);
    r.helperCounts = pos < r.qtrQuota;
  }
  for (const r of rows) {
    if (!(r.saveCredit > 0)) { r.saveCounts = false; r.saveCreditUsed = 0; continue; }
    const priorQ = before(bySeq.get(r.seqKey) as PlanRow[], r.orderKey), priorS = before(byShopQtr.get(r.shopQtrKey) as PlanRow[], r.orderKey);
    const pos = maxSeq(priorQ) + priorS.filter(x => x.helperCounts).length + sum(priorQ, x => x.saveCredit);
    r.saveCounts = pos < tgt(r.qtrQuota, P1);
    r.saveCreditUsed = r.saveCounts ? r.saveCredit : 0;
  }
  for (const r of rows) {
    if (!r.countsForBDE) { r.helperCredit = 0; r.saveCreditBefore = 0; r.quotaPosition = ""; r.finalPosition = ""; r.tierReached = 0; r.unitTier = 0; r.band = 0; r.multiplier = 0; r.accelAmount = 0; continue; }
    const Q = bySeq.get(r.seqKey) as PlanRow[], S = byShopQtr.get(r.shopQtrKey) as PlanRow[];
    r.helperCredit = before(S, r.orderKey).filter(x => x.helperCounts).length;
    r.saveCreditBefore = sum(before(Q, r.orderKey), x => x.saveCreditUsed);
    r.quotaPosition = (r.seqNo as number) + r.helperCredit + r.saveCreditBefore;
    r.finalPosition = Q.filter(x => x.countsForBDE).length + S.filter(x => x.helperCounts).length + sum(Q, x => x.saveCreditUsed);
    const q = r.qtrQuota, t1 = tgt(q, P1), t2 = tgt(q, P2), t3 = tgt(q, P3);
    r.tierReached = q <= 0 ? 0 : r.finalPosition >= t3 ? 3 : r.finalPosition >= t2 ? 2 : r.finalPosition >= t1 ? 1 : 0;
    r.unitTier = q <= 0 ? 0 : r.quotaPosition > Math.max(t2, t1 + 1, q + 2) ? 3 : r.quotaPosition > Math.max(t1, q + 1) ? 2 : r.quotaPosition > q ? 1 : 0;
    r.band = Math.min(r.unitTier, r.tierReached);
    r.multiplier = [0, M1, M2, M3][r.band];
    r.accelAmount = r.multiplier * r.calcCommission;
  }
  return rows;
}
const round2 = (x: number): number => Math.sign(x) * Math.round(Number((Math.abs(x) * 100).toPrecision(15))) / 100;
const iso = (n: number): string => new Date(n * 864e5).toISOString().slice(0, 10);
const qOf = (isoD: string): string => isoD.slice(0, 4) + "-Q" + Math.ceil(Number(isoD.slice(5, 7)) / 3);
const qStart = (q: string): number => { const y = +q.slice(0, 4), n = +q.slice(6); return Math.round(Date.UTC(y, 3 * (n - 1), 1) / 864e5); };
const qEnd = (q: string): number => { const y = +q.slice(0, 4), n = +q.slice(6); return Math.round(Date.UTC(y, 3 * n, 1) / 864e5) - 1; };
function planAtDay(units: readonly CommUnit[], cfg: CommConfig, d: number, memo: PlanMemo): PlanRow[] { if (!memo.has(d)) { const ds = iso(d); memo.set(d, computePlan(units.filter((u) => u.raDate && u.raDate <= ds), cfg)); } return memo.get(d) as PlanRow[]; }
/* Pay for one rep in [a, b] (day numbers, b <= today). Commission: sum by RA date.
   Accelerator: live run-rate, sum over quarters of A(q, min(b, qEnd)) - A(q, a - 1) (spec 2 and 7.2). */
function payFor(units: readonly CommUnit[], cfg: CommConfig, rep: unknown, a: number, b: number, memo: PlanMemo = new Map()): Pay {
  const K = (s: unknown) => String(s || "").toLowerCase(), me = K(rep);
  const planAt = (d: number) => planAtDay(units, cfg, d, memo);
  const A = (q: string, d: number) => (d < qStart(q) ? 0 : planAt(d).filter((r) => K(r.rep) === me && r.quarter === q).reduce((s, r) => s + r.accelAmount, 0));
  const nowRows = planAt(b).filter((r) => K(r.rep) === me);
  const inW = nowRows.filter((r) => r.raDateOK && (r.raDate as string) >= iso(a) && (r.raDate as string) <= iso(b));
  const commission = inW.reduce((s, r) => s + r.commission, 0);
  const qs: string[] = []; for (let q = qOf(iso(a)); ; ) { qs.push(q); if (qEnd(q) >= b) break; const y = +q.slice(0, 4), n = +q.slice(6); q = n === 4 ? y + 1 + "-Q1" : y + "-Q" + (n + 1); }
  const byQ = qs.map((q) => { const hi = A(q, Math.min(b, qEnd(q))), lo = A(q, a - 1); return { q, accel: hi - lo, qtd: hi }; });
  const accelerator = byQ.reduce((s, x) => s + x.accel, 0);
  return { commission, accelerator, total: commission + accelerator, rows: inW, allRows: nowRows, byQ, planAt };
}
export const COMM = { computePlan, payFor, planAtDay, round2, iso, qOf, qStart, qEnd };
export type CommApi = typeof COMM;
