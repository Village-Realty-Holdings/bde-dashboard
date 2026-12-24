/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: rows and models are the engine's dynamic shapes */
import { Fragment, useLayoutEffect, type ReactNode } from "react"
import { flushSync } from "react-dom"

import { BDE } from "@/lib/bde/engine"

import { ageCol2, col, cp, dealDrill, drill, fmtDay, fmtMoney, fmtN, isActive, isLost, lostCol, niceMax, SHORT_STAGE, simpleTbl } from "../lib"
import { render, S, update, useBde, type Row } from "../store"

/* ---------- Active pipeline ---------- (v1 viewPipe, line for line) */
const AP_BY = [["age", "Age"], ["stage", "Stage"], ["src", "Lead source"], ["val", "Projected value"], ["beds", "Bedrooms"], ["month", "Created month"]]
const AGE_B: [string, number, number][] = [["0–7 days", 0, 7], ["8–30", 8, 30], ["31–60", 31, 60], ["61–90", 61, 90], ["91–180", 91, 180], ["181–365", 181, 365], ["Over 1 year", 366, 1e9]]
const VAL_B: [string, number, number][] = [["No value", -1, 0], ["Under $25K", 1, 24999], ["$25K–50K", 25000, 49999], ["$50K–100K", 50000, 99999], ["$100K–250K", 100000, 249999], ["$250K+", 250000, 1e12]]
const BED_B = ["Studio", "1 bed", "2 beds", "3 beds", "4 beds", "5 beds", "6+ beds", "Unknown"]
const AP_SER: [string, string, string][] = [["act", "Active", "var(--ap)"], ["won", "Won", "var(--c-sig)"], ["lost", "Lost", "var(--c-lost)"]]
const serOf = (o: Row) => (isActive(o) ? "act" : o.s != null ? "won" : "lost")
const OUTC: Row = { act: "Active", won: "Won", lost: "Lost" }
function apKey(o: Row, by: string, t: number): any {
	if (by === "age") { const a = t - o.c; return (AGE_B.find(([, lo, hi]) => a >= lo && a <= hi) || AGE_B[0])[0] }
	if (by === "stage") return o.stage || "Unknown"
	if (by === "src") return o.src || "Unknown"
	if (by === "val") { const v = Number(o.v) || 0; return (VAL_B.find(([, lo, hi]) => v >= lo && v <= hi) || VAL_B[0])[0] }
	if (by === "beds") { const b = o.beds == null || o.beds === "" ? NaN : Number(o.beds); return isNaN(b) ? "Unknown" : b <= 0 ? "Studio" : b >= 6 ? "6+ beds" : b === 1 ? "1 bed" : `${Math.floor(b)} beds` }
	const [y, m] = BDE.ymd(o.c); return y * 100 + m
}
const monthLbl = (k: number) => new Date(Date.UTC(Math.floor(k / 100), k % 100, 1)).toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
function apDeals(): Row[] {
	const E = S.E, t = E.today, all: Row[] = E.byShop[S.shop], ys = BDE.toDay(BDE.ymd(t)[0], 0, 1), set = S.ap.set
	const act = all.filter(isActive), closed = all.filter((o) => !isActive(o) && o.c >= ys && o.c <= t && (o.s != null || isLost(o)))
	return set === "active" ? act : set === "closed" ? closed : act.concat(closed)
}
function apGroups(deals: Row[], by: string, t: number) {
	const m = new Map<any, Row[]>(); for (const o of deals) { const k = apKey(o, by, t); if (!m.has(k)) m.set(k, []); m.get(k)!.push(o) }
	let order: any[]
	if (by === "age") order = AGE_B.map((b) => b[0])
	else if (by === "val") order = VAL_B.map((b) => b[0])
	else if (by === "beds") order = BED_B.filter((b) => m.has(b))
	else if (by === "stage") { const OS: any[] = BDE.OPEN_STAGES; order = OS.concat([...m.keys()].filter((k) => !OS.includes(k)).sort((a, b) => m.get(b)!.length - m.get(a)!.length)).filter((k) => m.has(k) || (S.ap.set !== "closed" && OS.includes(k))) }
	else if (by === "month") order = [...m.keys()].sort((a, b) => a - b)
	else order = [...m.keys()].sort((a, b) => m.get(b)!.length - m.get(a)!.length)
	let g: Row[] = order.map((k) => ({ key: k, label: by === "month" ? monthLbl(k) : by === "stage" ? SHORT_STAGE[k] || k : k, full: by === "month" ? monthLbl(k) : k, list: m.get(k) || [] }))
	if (by === "month" && g.length > 15) { const old = g.slice(0, g.length - 14); g = ([{ key: "earlier", label: "Earlier", full: `Before ${g[g.length - 14].label}`, list: ([] as Row[]).concat(...old.map((x) => x.list)) }] as Row[]).concat(g.slice(-14)) }
	return g
}
function apSel(k: string) {
	const y = scrollY
	S.ap.sel = !k || S.ap.sel === k ? null : k; S.dl.n = 100
	// v1 called scrollTo right after replacing the view, before the deals table was drawn, so Chrome clamped the
	// offset to the shorter page and restored it once drawDeals made the page tall again. React's commit of the table
	// doesn't trigger that restore, so DlTbl repeats the scrollTo after drawing (clamped the same way).
	flushSync(render)
	scrollTo(0, y)
	S.apScrollY = y
}
const TICKS = [0, 0.25, 0.5, 0.75, 1]
function pchart(groups: Row[], sers: [string, string, string][], sel: string | null) {
	const part = (g: Row, k: string) => g.list.filter((o: Row) => serOf(o) === k).length
	const tot = (g: Row) => sers.reduce((s, [k]) => s + part(g, k), 0)
	const m = niceMax(Math.max(0, ...groups.map(tot)))
	return (
		<div className="vchart pch"><div className="yax">{TICKS.map((t, i) => <span key={i} style={{ bottom: `${t * 100}%` }}>{fmtN(m * t)}</span>)}</div>
			<div className="plot">{TICKS.slice(1).map((t, i) => <div key={i} className="gl" style={{ bottom: `${t * 100}%` }}></div>)}<div className="cols">{groups.map((g, i) => (
				<div key={i} className={`col${sel != null && sel !== String(g.key) ? " dimc" : ""}${sel === String(g.key) ? " selc" : ""}`} data-apsel={String(g.key)} title={`${g.full}: ${fmtN(tot(g))}`} onClick={() => apSel(String(g.key))}><span className="v">{tot(g) ? fmtN(tot(g)) : ""}</span><div className="stk" style={{ height: `${(tot(g) / m) * 100}%` }}>{sers.map(([k, l, c]) => (part(g, k) ? <i key={k} style={{ height: `${(part(g, k) / Math.max(tot(g), 1)) * 100}%`, background: c }} title={`${g.full} · ${l}: ${part(g, k)}`}></i> : null))}</div></div>
			))}</div></div>
			<div className="xl">{groups.map((g, i) => <span key={i}>{String(g.label)}</span>)}</div></div>
	)
}
export function viewPipe() {
	const E = S.E, t = E.today, open: Row[] = E.openDeals(S.shop), ap = (S.ap ||= { set: "active", by: "age", sel: null, tbl: false })
	if (!AP_BY.some((x) => x[0] === ap.by)) ap.by = "age"
	const med = BDE.median(open.map((o) => t - o.c)), val = open.reduce((s, o) => s + (Number(o.v) || 0), 0)
	const ag = E.activeAgreements(S.shop), p75 = E.sufficiency(S.shop, BDE.mStart(t), BDE.mEnd(t)).p75
	const past = p75 != null ? open.filter((o) => t - o.c > p75) : []
	const tile = (label: string, list: Row[], b: string, note: string, extra = [ageCol2()], sortK = "c", cls = "") => <button className="tile" {...drill(() => dealDrill(label, note, list, [[label, b, ""]], extra, sortK))}><b className={cls}>{b}</b><span>{label}</span></button>
	const tiles = (
		<div className="tiles">
			{tile("Open deals today", open, fmtN(open.length), "Open opportunities in one of the five open stages.")}
			{tile("Projected value", open, fmtMoney(val), "Sum of the projected value on open opportunities.", [ageCol2()], "v")}
			{tile("Median days open", open, med == null ? "–" : fmtN(med), "Days since created for every open opportunity; the middle value.")}
			{tile("Agreements out", ag.active, fmtN(ag.active.length), "Rental Agreement Sent in the last 60 days.", [col("age", "Days out", (v) => v)], "age")}
			{tile("Older than your usual time to sign", past, fmtN(past.length), p75 == null ? "Not enough signups in the last 12 months to set a usual time to sign." : `Open longer than ${fmtN(p75)} days: 75% of your signups over the last 12 months signed faster than that. Close these out or move them forward.`, [ageCol2()], "c", past.length ? "c-warn" : "c-good")}
		</div>
	)
	const deals = apDeals(), sers = AP_SER.filter(([k]) => (ap.set === "active" ? k === "act" : ap.set === "closed" ? k !== "act" : true))
	const groups = apGroups(deals, ap.by, t)
	if (ap.sel != null && !groups.some((g) => String(g.key) === ap.sel)) ap.sel = null
	const cnt = (k: string) => deals.filter((o) => serOf(o) === k).length
	const yr = BDE.ymd(t)[0]
	const head = <>
		<div className="ph-head"><h2>Deals pipeline</h2><span className="tf">Today</span></div>
		<p className="note" style={{ margin: "6px 0 0" }}><b>Active</b>{" = open today in one of the five open stages (a snapshot of today: the time frame doesn't apply). "}<b>Closed</b>{` = created in ${yr} year to date and now closed: `}<b>Won</b>{" (signed) or "}<b>Lost</b>{" (lost, abandoned or Cold/Missed). Lost deals have no closed date in ContactPoint, so closed deals are counted by the day they were created. Click a bar to show just those deals in the table below."}</p>
		<p className="phsum"><b>{fmtN(deals.length)}</b>{" deals"}{sers.map(([k, l, c]) => <Fragment key={k}>{" · "}<i style={{ background: c }}></i>{`${l} `}<b>{fmtN(cnt(k))}</b></Fragment>)}</p>
	</>
	const ctl = (
		<div className="phctl"><div className="seg">{[["active", "Active"], ["closed", "Closed"], ["both", "Both"]].map(([k, l]) => <button key={k} type="button" data-apset={k} aria-pressed={ap.set === k} onClick={() => { S.ap.set = k; S.ap.sel = null; S.dl.n = 100; render() }}>{l}</button>)}</div>
			<div className="seg">{AP_BY.map(([k, l]) => <button key={k} type="button" data-apby={k} aria-pressed={ap.by === k} onClick={() => { S.ap.by = k; S.ap.sel = null; S.dl.n = 100; render() }}>{l}</button>)}</div></div>
	)
	const byLbl = AP_BY.find((x) => x[0] === ap.by)![1]
	const tbl = simpleTbl([byLbl].concat(sers.map((s) => s[1]), ["Total", "Projected value"]), groups.map((g, i) => <tr key={i} className={ap.sel === String(g.key) ? "ldsel" : ""} data-apsel={String(g.key)} style={{ cursor: "pointer" }} onClick={() => apSel(String(g.key))}><td className="l">{String(g.full)}</td>{sers.map(([k]) => <td key={k}>{fmtN(g.list.filter((o: Row) => serOf(o) === k).length)}</td>)}<td><b>{fmtN(g.list.length)}</b></td><td>{fmtMoney(g.list.reduce((s: number, o: Row) => s + (Number(o.v) || 0), 0))}</td></tr>)
		.concat([<tr key="total"><td className="l"><b>Total</b></td>{sers.map(([k]) => <td key={k}><b>{fmtN(cnt(k))}</b></td>)}<td><b>{fmtN(deals.length)}</b></td><td><b>{fmtMoney(deals.reduce((s, o) => s + (Number(o.v) || 0), 0))}</b></td></tr>]))
	const card = (
		<section className="panel" style={{ marginBottom: "14px" }}>{head}{ctl}
			<div className="phtools"><div className="lgdb">{sers.map(([k, l, c]) => <span key={k} className="btn"><i style={{ background: c }}></i>{l}</span>)}</div><button type="button" className="btn" data-aptbl="1" aria-pressed={!!ap.tbl} onClick={() => { S.ap.tbl = !S.ap.tbl; render() }}>{ap.tbl ? "Chart" : "Data table"}</button></div>
			{deals.length ? (ap.tbl ? tbl : pchart(groups, sers, ap.sel)) : <div className="empty">No deals in this view.</div>}</section>
	)
	const dl = (S.dl ||= { q: "", sortK: "c", dir: -1, n: 100 })
	const selG = ap.sel != null ? groups.find((g) => String(g.key) === ap.sel) : null
	const dtbl = (
		<section className="panel"><div className="cardhead"><div><h2>{"Deals "}<span className="tf">{({ active: "Active", closed: "Closed, " + yr + " YTD", both: "Active + closed " + yr + " YTD" } as Row)[ap.set]}</span></h2><p className="note" style={{ margin: "4px 0 0" }}>The deals behind the chart above. Use Active, Closed or Both to switch, click a bar to narrow, and click a header to sort.</p></div></div>
			<div className="dltools">{selG ? <span className="chip">{`${byLbl}: ${selG.full}`}<button type="button" className="chipx" data-apsel="" aria-label="Clear bar filter" onClick={() => apSel("")}>×</button></span> : null}<input id="dlQ" type="search" placeholder="Search deals, stage, source, reason" defaultValue={dl.q} aria-label="Search deals" onInput={(e) => { S.dl.q = e.currentTarget.value; S.dl.n = 100; update() }} /><DlCount /><span style={{ flex: "1 1 0%" }}></span><button type="button" className="btn" id="dlFull" onClick={dlFull}>Open full table and CSV</button></div>
			<div className="tw"><DlTbl /></div><DlMore /></section>
	)
	// v1 drew the deals table in a setTimeout after render (and after the apsel scrollTo); keep that order.
	const n = S.renderN
	S.afterRender.push(() => setTimeout(() => { if (S.renderN === n) { S.dlDrawn = n; update() } }, 0))
	return <>{tiles}{card}{dtbl}</>
}
type DlCol = [string, string, number, (o: Row) => ReactNode, (o: Row) => any]
const DL_COLS: DlCol[] = [
	["name", "Deal", 1, (o) => cp(o), (o) => o.name],
	["sh", "Shop", 1, (o) => o.sh || "", (o) => o.sh || ""],
	["outc", "Outcome", 1, (o) => { const k = serOf(o); return <span className={`outc ${k === "won" ? "sig" : k === "lost" ? "lost" : "act"}`}>{OUTC[k]}</span> }, (o) => serOf(o)],
	["stage", "Stage", 1, (o) => String(o.stage ?? ""), (o) => o.stage],
	["src", "Lead source", 1, (o) => String(o.src ?? ""), (o) => o.src],
	["c", "Created", 0, (o) => fmtDay(o.c), (o) => o.c],
	["age", "Days open", 0, (o) => (isActive(o) ? fmtN(S.E.today - o.c) : o.s != null && o.s > o.c ? fmtN(o.s - o.c) + " to sign" : "–"), (o) => (isActive(o) ? S.E.today - o.c : o.s != null ? o.s - o.c : null)],
	["s", "Signed", 0, (o) => (o.s != null ? fmtDay(o.s) : "–"), (o) => o.s],
	["v", "Value", 0, (o) => (o.v ? fmtMoney(o.v) : "–"), (o) => Number(o.v) || 0],
	["lost", "Lost reason", 1, (o) => o.lost || "–", (o) => o.lost || ""],
]
function dealList() {
	const dl = S.dl, ap = S.ap, t = S.E.today
	let rows = apDeals()
	if (ap.sel != null) { const g = apGroups(rows, ap.by, t).find((x) => String(x.key) === ap.sel); if (g) rows = g.list.slice() }
	if (dl.q) { const q = dl.q.toLowerCase(); rows = rows.filter((o) => [o.name, o.stage, o.status, o.src, o.lost].join(" ").toLowerCase().includes(q)) }
	const c = DL_COLS.find((x) => x[0] === dl.sortK) || DL_COLS[4]
	return rows.sort((a, b) => { const x = c[4](a), y = c[4](b); if (x == null || x === "") return 1; if (y == null || y === "") return -1; return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * dl.dir })
}
function dlSort(k: string) { if (S.dl.sortK === k) S.dl.dir = -S.dl.dir; else { S.dl.sortK = k; S.dl.dir = ["c", "s", "v", "age"].includes(k) ? -1 : 1 } update() }
function dlMore() { S.dl.n += 200; update() }
// v1's drawDeals patched #dlTbl, #dlCount and #dlMore in place; these subscribe so search, sort and "show more" don't rebuild the view.
const drawn = () => S.dlDrawn === S.renderN
function DlTbl() {
	useBde()
	const isDrawn = drawn()
	useLayoutEffect(() => { if (isDrawn && S.apScrollY != null) { const y = S.apScrollY; S.apScrollY = null; if (scrollY < y) scrollTo(0, y) } }, [isDrawn])
	if (!isDrawn) return <table id="dlTbl"></table>
	const dl = S.dl, rows = dealList(), shown = rows.slice(0, dl.n)
	return (
		<table id="dlTbl"><thead><tr>{DL_COLS.map(([k, l, left]) => <th key={k} className={left ? "l" : ""} data-dlk={k} data-dir={dl.sortK === k ? (dl.dir > 0 ? "asc" : "desc") : undefined} onClick={() => dlSort(k)}>{l}</th>)}</tr></thead>
			<tbody>{shown.length ? shown.map((o, i) => <tr key={i}>{DL_COLS.map(([k, , left, h]) => <td key={k} className={left ? "l" : ""}>{h(o)}</td>)}</tr>) : <tr><td colSpan={DL_COLS.length} className="empty">No deals match.</td></tr>}</tbody></table>
	)
}
function DlCount() {
	useBde()
	if (!drawn()) return <span className="dim" id="dlCount"></span>
	const rows = dealList(), shown = Math.min(rows.length, S.dl.n)
	return <span className="dim" id="dlCount">{`${fmtN(rows.length)} ${rows.length === 1 ? "deal" : "deals"}${rows.length > shown ? `, showing ${fmtN(shown)}` : ""}`}</span>
}
function DlMore() {
	useBde()
	if (!drawn()) return <div id="dlMore"></div>
	const rows = dealList(), shown = Math.min(rows.length, S.dl.n)
	return <div id="dlMore">{rows.length > shown ? <p style={{ margin: "10px 0 0" }}><button type="button" className="btn" data-dlmore="1" onClick={dlMore}>{`Show ${fmtN(Math.min(200, rows.length - shown))} more`}</button></p> : null}</div>
}
function dlFull() {
	const rows = dealList()
	dealDrill("Deals", "Every deal in the current view of the Deals table.", rows, [["Deals", fmtN(rows.length), ""]], [col("outc", "Outcome", (v, o) => OUTC[serOf(o)], { l: 1, sv: serOf }), ageCol2(), lostCol], S.dl.sortK === "name" ? "name" : "c")
}
