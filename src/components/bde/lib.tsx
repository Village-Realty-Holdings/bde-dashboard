/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: S, rows and models are the engine's dynamic shapes */
"use client"

import type { MouseEvent, ReactNode } from "react"

import { BDE } from "@/lib/bde/engine"

import { KEY, S, update, useBde, type Row } from "./store"

// Shared helpers for the BDE View views, ported line for line from the v1 page (bde-view/tests/fixtures/v1-page.html, script 2).
// v1 built HTML strings; here the same helpers return React elements. Column formatters (col().f) still return the
// v1 strings, because the drill dialog's CSV export uses them and must stay byte-identical.
export const { fmtN, fmtP, fmtMin, fmtMoney, fmtDay, health, SGL } = BDE as any

export const esc = (s: any) => String(s ?? "").replace(/[&<>"']/g, (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }) as Row)[c])
// The text a v1 HTML fragment shows, for formatter output that v1 inserted as HTML (plain or escaped text only).
const ENT: Row = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" }
export const htmlText = (s: any) => String(s).replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENT[e])
export const cpUrl = (o: Row) => (o.loc && o.id ? `https://app.contactpoint.ai/v2/location/${encodeURIComponent(o.loc)}/opportunities/${encodeURIComponent(o.id)}?tab=Opportunity+details` : "")
export const cp = (o: Row): ReactNode => { const u = cpUrl(o); return u ? <a href={u} target="_blank" rel="noopener">{o.name || "(no name)"}</a> : o.name || "(no name)" }
export const api = (p: string, extra = "") => `${p}?k=${encodeURIComponent(KEY())}${extra}`
export const quart = (r: number | null, n: number) => (r == null ? "q0" : r <= n / 4 ? "q1" : r <= n / 2 ? "q2" : r <= (3 * n) / 4 ? "q3" : "q4")
export const rkb = (r: number, n: number, label?: string) => <span className={`rkb${r <= n / 4 ? " top" : r > (3 * n) / 4 ? " bot" : ""}`}>{`${r}/${n}${label ? " " + label : ""}`}</span>
export const mvChip = (m: number | null) => (m == null ? <span className="mv na">–</span> : m > 0 ? <span className="mv up">{`▲${m}`}</span> : m < 0 ? <span className="mv dn">{`▼${-m}`}</span> : <span className="mv eq">=</span>)

// v1 tagged clickable numbers with data-drill="dN" (styled by [data-drill]) and ran the innermost one's handler,
// unless the click was on a link inside it.
let dk = 0
export const resetDrills = () => { dk = 0 }
type DrillEvent = { bdeDrill?: boolean }
export const drill = (fn: () => void) => ({
	"data-drill": "d" + ++dk,
	onClick: (e: MouseEvent) => {
		const n = e.nativeEvent as unknown as DrillEvent
		if (n.bdeDrill) return
		n.bdeDrill = true
		if ((e.target as Element).closest("a")) return
		e.preventDefault()
		fn()
	},
})

/* ---------- drill dialog ---------- */
export type Col = { k: string; label: string; f?: ((v: any, r: Row) => any) | null; l?: number; day?: number; sv?: (r: Row) => any; csv?: (r: Row) => any; html?: (r: Row) => ReactNode }
export const DEAL: Col[] = [
	{ k: "name", label: "Deal", l: 1, html: (o) => cp(o), csv: (o) => o.name },
	{ k: "sh", label: "Shop", l: 1 }, { k: "stage", label: "Stage", l: 1 }, { k: "status", label: "Status", l: 1 }, { k: "src", label: "Lead source", l: 1 },
	{ k: "c", label: "Created", f: fmtDay, day: 1 }, { k: "s", label: "Signed", f: fmtDay, day: 1 }, { k: "ra", label: "Agreement sent", f: fmtDay, day: 1 },
	{ k: "v", label: "Value", f: (x) => (x ? fmtMoney(x) : "–") },
]
export const col = (k: string, label: string, f: Col["f"], extra: Partial<Col> = {}): Col => ({ k, label, f, ...extra })
export function openDrill(spec: Row) {
	const DR: Row = { ...spec, sortK: spec.sortK ?? null, dir: spec.dir ?? -1, q: "" }
	if (spec.views) Object.assign(DR, { rows: spec.views[0].rows, cols: spec.views[0].cols, sortK: spec.views[0].sortK ?? null, vi: 0 })
	S.DR = S.drLast = DR
	S.drOpenN++
	update()
}
export function drillRows(DR: Row = S.DR as Row) {
	let rows = DR.rows || []
	if (DR.q) { const q = DR.q.toLowerCase(); rows = rows.filter((r: Row) => DR.cols.some((c: Col) => String(c.csv ? c.csv(r) : r[c.k] ?? "").toLowerCase().includes(q))) }
	if (DR.sortK != null) { const c = DR.cols.find((x: Col) => x.k === DR.sortK); const val = (r: Row) => (c && c.sv ? c.sv(r) : r[DR.sortK]); rows = rows.slice().sort((a: Row, b: Row) => { const x = val(a), y = val(b); if (x == null) return 1; if (y == null) return -1; return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * DR.dir }) }
	return rows
}
export function csvDrill() {
	const DR = S.DR as Row, rows = drillRows(), cols: Col[] = DR.cols, q = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`
	const hasDeal = cols.some((c) => c.k === "name") && rows.some((r: Row) => r.id)
	const head = cols.map((c) => q(c.label)).concat(hasDeal ? [q("ContactPoint link")] : []).join(",")
	const body = rows.map((r: Row) => cols.map((c) => q(c.csv ? c.csv(r) : c.day ? (r[c.k] == null ? "" : new Date(r[c.k] * 864e5).toISOString().slice(0, 10)) : c.f && typeof r[c.k] !== "string" ? c.f(r[c.k], r) : r[c.k])).concat(hasDeal ? [q(cpUrl(r))] : []).join(","))
	const blob = new Blob([[head, ...body].join("\n")], { type: "text/csv" })
	const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = (DR.title || "records").replace(/[^\w]+/g, "_") + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export const closeDrill = () => { S.DR = null; update() }
export const dealDrill = (title: string, sub: string, rows: Row[], calc?: any[], extra: Col[] = [], sortK = "c") => openDrill({ title, sub, calc, rows, cols: DEAL.concat(extra), sortK })

/* ranks among every shop for one metric */
export function rankDrill(title: string, rows: Row[], key: string, fmt: (v: any, r: Row) => any, dir: number, extraCols: Col[] = []) {
	const sh = Object.fromEntries(S.E.D.shops.map((s: Row) => [s.shop, s]))
	const list = rows.map((r) => ({ ...r, shopName: (sh[r.shop] || {}).shop_name || r.shop, region: (sh[r.shop] || {}).region || "", __me: r.shop === S.shop, rk: r.ranks ? r.ranks[key] : r.rank ? r.rank[key] : r.overall }))
	openDrill({ title, sub: `Every rep ranked; ${dir > 0 ? "higher" : "lower"} is better. Your row is highlighted.`, rows: list, sortK: "rk", dir: 1,
		cols: [col("rk", "Rank", (v) => (v == null ? "–" : v)), col("shopName", "Rep", null, { l: 1 }), col("region", "Region", null, { l: 1 }), col(key, "Value", (v, r) => fmt(v, r))].concat(extraCols) })
}

export function suffDrill(ps: number, pe: number, label: string) {
	const E = S.E, t = E.today, s = E.sufficiency(S.shop, ps, pe)
	const vals = E.shopsAll.map((x: string) => E.sufficiency(x, ps, pe).value), ranked = vals.filter((v: any) => v != null).length, rk = E.rankValues(vals, 1)[E.shopsAll.indexOf(S.shop)]
	const open = E.openDeals(S.shop), sig = E.signups(E.byShop[S.shop], ps, Math.min(pe, t)), inSet = new Set(s.deals)
	const age = col("age", "Days old", (v, o) => t - o.c, { sv: (o) => o.c }), due = col("due", "Follow-up due", fmtDay, { day: 1 })
	const nm = (E.D.shops.find((x: Row) => x.shop === S.shop) || {}).shop_name || S.shop
	const gap = Math.max(s.bud - s.signed - s.exp, 0)
	openDrill({ title: `${nm}: pipeline sufficiency`, sub: `${label[0].toUpperCase() + label.slice(1)}, ${fmtDay(ps)} – ${fmtDay(pe)}`,
		calc: [["Unit budget", s.bud > 0 ? fmtN(s.bud, 1) : "No budget", "Budget for the window"],
			["Units signed so far", fmtN(s.signed), ""],
			["Open deals still likely to sign", fmtN(s.counted), `${s.counted} of ${open.length} open deals: younger than your typical days to sign (75th percentile over the last 12 months, ${fmtN(s.p75)} days). Not Contacted, Contacted and Agreement Sent deals always count up to 45 days old. Follow-up deals with a due date count when it falls between today and the end of the window.`],
			["Expected units from open pipeline", fmtN(s.exp, 1), `${fmtN(s.counted)} qualifying open deals × your trailing 12-month conversion (${fmtP(s.conv, 1)})`],
			["Pipeline sufficiency", s.value == null ? "–" : fmtP(s.value, 1), `(${fmtN(s.signed)} signed + ${fmtN(s.exp, 1)} expected) ÷ ${fmtN(s.bud, 1)} budget. 100%+ on track, 80–99% at risk, under 80% short.`],
			["Gap to budget", fmtN(gap, 1), "Budget − signed − expected"],
			["Rank", s.value == null ? "Not ranked" : `#${rk} of ${ranked}`, `Among ${ranked} reps with a budget · higher is better`]],
		views: [
			{ label: `Open deals counted as expected (${s.deals.length})`, rows: s.deals, cols: DEAL.concat([age, due]), sortK: "c" },
			{ label: `All open deals (${open.length})`, rows: open, cols: DEAL.concat([age, due, col("counted", "Counted", (v, o) => (inSet.has(o) ? "Yes" : "No"), { l: 1, sv: (o) => (inSet.has(o) ? 1 : 0) })]), sortK: "c" },
			{ label: `Signups so far (${sig.length})`, rows: sig, cols: DEAL, sortK: "s" }] })
}

/* ---------- shared chart helpers ---------- */
export const niceMax = (m: number) => { if (!(m > 4)) return 4; const s = m / 4, p = Math.pow(10, Math.floor(Math.log10(s))), f = s / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p * 4 }
export const lc = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)
export const isLost = (o: Row) => o.status === "lost" || o.status === "abandoned" || o.stage === "Cold/Missed Leads"
export const isActive = (o: Row) => o.status === "open" && BDE.OPEN_STAGES.includes(o.stage)
export const outcomeOf = (o: Row) => (o.s != null ? "sig" : isActive(o) ? (o.stage === "Rental Agreement Sent" ? "out" : "work") : isLost(o) ? "lost" : "oth")
export const OUT: Record<string, [string, string]> = { sig: ["Signed", "var(--c-sig)"], out: ["Agreement out", "var(--c-out)"], work: ["Still being worked", "var(--c-work)"], lost: ["Lost or cold", "var(--c-lost)"], oth: ["Other closed", "var(--c-oth)"] }
export const SHORT_STAGE: Record<string, string> = { "Leads - Not Contacted": "Not contacted", "Contacted Leads": "Contacted", "Follow-up At a Later Time": "Follow-up later", "Overdue": "Overdue", "Rental Agreement Sent": "Agreement sent" }
export const ageCol2 = () => col("age", "Days open", (v, o) => S.E.today - o.c, { sv: (o) => -o.c })
export const lostCol = col("lost", "Lost reason", (v) => esc(v || "–"), { l: 1 })
const TICKS = [0, 0.25, 0.5, 0.75, 1]
/* one-series vertical bars: items [{label, val, list, txt}] */
export function vbars(items: Row[], fmtV: (v: number, axis?: boolean) => string, onClick: (x: Row, i: number) => void) {
	const m = niceMax(Math.max(0, ...items.map((x) => x.val)))
	return (
		<div className="vchart"><div className="yax">{TICKS.map((t, i) => <span key={i} style={{ bottom: `${t * 100}%` }}>{fmtV(m * t, true)}</span>)}</div>
			<div className="plot">{TICKS.slice(1).map((t, i) => <div key={i} className="gl" style={{ bottom: `${t * 100}%` }}></div>)}<div className="cols">{items.map((x, i) => <div key={i} className="col" {...drill(() => onClick(x, i))} title={`${x.label}: ${fmtV(x.val)}`}><span className="v">{x.val ? fmtV(x.val) : ""}</span><div className="b" style={{ height: `${(x.val / m) * 100}%` }}></div></div>)}</div></div>
			<div className="xl">{items.map((x, i) => <span key={i}>{x.label}</span>)}</div></div>
	)
}
/* stacked vertical bars: cols [{label, parts:{key:list}}], keys [[key,label,color]] */
export function vstack(colsData: Row[], keys: [string, string, string][], onClick: (c: Row, k: string, l: string) => void) {
	const tot = (c: Row) => keys.reduce((t, [k]) => t + c.parts[k].length, 0)
	const m = niceMax(Math.max(0, ...colsData.map(tot)))
	return (
		<div className="vchart"><div className="yax">{TICKS.map((t, i) => <span key={i} style={{ bottom: `${t * 100}%` }}>{fmtN(m * t)}</span>)}</div>
			<div className="plot">{TICKS.slice(1).map((t, i) => <div key={i} className="gl" style={{ bottom: `${t * 100}%` }}></div>)}<div className="cols">{colsData.map((c, ci) => <div key={ci} className="col" style={{ cursor: "default" }}><span className="v">{fmtN(tot(c))}</span><div className="stk" style={{ height: `${(tot(c) / m) * 100}%` }}>{keys.map(([k, l, color]) => c.parts[k].length ? <i key={k} style={{ height: `${(c.parts[k].length / Math.max(tot(c), 1)) * 100}%`, background: color }} title={`${c.label} · ${l}: ${c.parts[k].length}`} {...drill(() => onClick(c, k, l))}></i> : null)}</div></div>)}</div></div>
			<div className="xl">{colsData.map((c, i) => <span key={i}>{c.label}</span>)}</div></div>
	)
}
export const legend = (keys: [any, string, string][]) => <div className="lgd">{keys.map(([, l, color], i) => <span key={i}><i style={{ background: color }}></i>{l}</span>)}</div>

// v1's "Data table" toggles flipped aria-pressed and hidden in place; any render() put the chart back.
function TtButton({ id }: { id: string }) {
	useBde()
	return <button type="button" className="btn" data-tt={id} aria-pressed={!!S.tt[id]} onClick={() => { S.tt[id] = !S.tt[id]; update() }}>Data table</button>
}
function TtPanes({ id, chart, table }: { id: string; chart: ReactNode; table: ReactNode }) {
	useBde()
	const on = !!S.tt[id]
	return <><div id={`${id}-c`} hidden={on}>{chart}</div><div id={`${id}-t`} hidden={!on}>{table}</div></>
}
export const ttBtn = (id: string) => <TtButton id={id} />
export const ttWrap = (id: string, chart: ReactNode, table: ReactNode) => <TtPanes id={id} chart={chart} table={table} />
export const simpleTbl = (head: string[], rows: ReactNode[]) => <div className="tw"><table><thead><tr>{head.map((h, i) => <th key={i} className={i ? "" : "l"}>{h}</th>)}</tr></thead><tbody>{rows}</tbody></table></div>
