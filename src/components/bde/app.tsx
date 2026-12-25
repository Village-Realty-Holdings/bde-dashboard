/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: S, rows and models are the engine's dynamic shapes */
"use client"

import { Component, Fragment, memo, useEffect, useLayoutEffect, useRef, type ErrorInfo, type ReactNode } from "react"

import { BDE } from "@/lib/bde/engine"

import { api, closeDrill, csvDrill, drillRows, htmlText, resetDrills, type Col } from "./lib"
import { dayYm, repPayload } from "./rep"
import { qs, render, S, setCommLoader, store, TABS, update, useBde, type Row } from "./store"
import { viewCard } from "./views/card"
import { viewClosing } from "./views/closing"
import { viewComm } from "./views/comm"
import { viewLost } from "./views/lost"
import { viewMonth } from "./views/month"
import { viewPipe } from "./views/pipe"
import { viewTodo } from "./views/todo"

// BDE View, ported from the v1 page (bde-view/tests/fixtures/v1-page.html). The markup, class names and ids are v1's, so the v1
// stylesheet applies unchanged; data, events and rules follow v1's script line for line.

function buildRep() {
	const p = repPayload(S.raw, "", "")
	S.payload = p; S.E = BDE.createEngine(p as any)
	for (const o of S.E.D.opps) o.sh = p.__home.get(o.id) || ""
}
const drawFilters = () => { S.filtersDrawn = true }
function onFilterChange(id: "fRegion" | "fShop", value: string) {
	if (!S.raw) return
	if (id === "fRegion") { S.fRegion = value; if (S.fShop && ((S.raw.shops.find((s: Row) => s.shop === S.fShop) || {}).region !== S.fRegion) && S.fRegion) S.fShop = "" }
	else S.fShop = value
	store.set("fRegion", S.fRegion); store.set("fShop", S.fShop)
	drawFilters(); initShops(); render()
}

// v1's tab and time-frame click handler.
function pick(k: string, isTab: boolean) { if (!S.E) return; if (isTab) S.tab = k; else { S.frame = k; store.set("frame", S.frame) } render() }

/* ---------- data ---------- */
async function load(force?: boolean) {
	try {
		const r = await fetch(api("/api/data", force ? "&refresh=1" : ""))
		const j: any = await r.json(); if (!r.ok) throw new Error(j.error || r.status)
		S.raw = j; S.commModel = null; if (force) { S.comm = null; S.commErr = null; S.commRefresh = true }
		if (S.fRegion == null) { S.fRegion = store.get("fRegion") || ""; S.fShop = store.get("fShop") || "" }
		if (S.fShop && !(j.shops || []).some((x: Row) => x.shop === S.fShop)) S.fShop = ""
		buildRep(); drawFilters(); initShops(); render()
	} catch (e: any) { S.viewMsg = { cls: "err", text: `The data didn't load: ${e.message}. Check that your link includes its access key, then select Refresh.` }; update() }
}
function initShops() {
	const reg = Object.fromEntries((S.raw.shops || []).map((x: Row) => [x.shop, x.region]))
	const reps = S.E.D.shops.filter((s: Row) => (!S.fShop || s.codes.includes(S.fShop)) && (!S.fRegion || s.codes.some((c: string) => reg[c] === S.fRegion)))
	let want = S.shop || qs().get("rep") || store.get("rep")
	if (!S.shop && qs().get("shop")) { const x = S.payload.__R.at(qs().get("shop"), dayYm(BDE.localToday())); if (x) want = x.rep }
	S.shop = reps.some((s: Row) => s.shop === want) ? want : (reps[0] || {}).shop || null
	S.shopList = reps; drawShopBtn()
}
async function loadComm() {
	try { const r = await fetch(api("/api/comm", S.commRefresh ? "&refresh=1" : "")); S.commRefresh = false; const j: any = await r.json(); if (!r.ok) throw new Error(j.error || r.status); S.comm = j; S.commErr = null }
	catch (e: any) { S.commErr = e.message }
	if (S.tab === "comm") render()
}
setCommLoader(loadComm)

/* ---------- rep picker ---------- */
const shopLabel = (s: Row) => `${s.shop}${s.codes && s.codes.length ? " (" + s.codes.join(", ") + ")" : ""}`
const drawShopBtn = () => { S.shopBtnDrawn = true }
function shopMatches() {
	const q = S.shopQ.trim().toLowerCase()
	const list = (S.shopList || []).filter((s: Row) => !q || [s.shop, (s.codes || []).join(" "), (s.names || []).join(" "), s.region, s.bdm, s.rvp].join(" ").toLowerCase().includes(q))
	S.shopAct = Math.min(S.shopAct || 0, Math.max(list.length - 1, 0)); S.shopMatches = list
	return list
}
function openShops(open: boolean) { S.shopOpen = open; if (open) { S.shopQ = ""; S.shopAct = 0 } update() }
function pickShop(code: string) { S.shop = code; store.set("rep", code); openShops(false); drawShopBtn(); render() }

function RepPicker() {
	useBde()
	const q = useRef<HTMLInputElement>(null)
	const btn = useRef<HTMLButtonElement>(null)
	const s = (S.shopList || []).find((x: Row) => x.shop === S.shop)
	const list = S.shopOpen ? shopMatches() : S.shopMatches
	useEffect(() => { if (S.shopOpen) q.current?.focus() }, [S.shopOpen]) // eslint-disable-line react-hooks/exhaustive-deps
	useLayoutEffect(() => { if (S.scrollAct) { S.scrollAct = false; document.querySelector("#shopOpts .act")?.scrollIntoView({ block: "nearest" }) } })
	return (
		<div className="ms" id="shopMs">
			<button type="button" id="shopBtn" aria-haspopup="listbox" ref={btn} onClick={() => openShops(!S.shopOpen)}>{S.shopBtnDrawn ? (s ? shopLabel(s) : "Choose a rep") : "Loading…"}</button>
			<div className="pop" id="shopPop" hidden={!S.shopOpen}>
				<input type="search" id="shopQ" placeholder="Search rep, shop or region" aria-label="Search reps" autoComplete="off" ref={q} value={S.shopQ}
					onChange={(e) => { S.shopQ = e.target.value; S.shopAct = 0; update() }}
					onKeyDown={(e) => {
						const n = (S.shopMatches || []).length
						if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (n) { S.shopAct = (S.shopAct + (e.key === "ArrowDown" ? 1 : n - 1)) % n; S.scrollAct = true; update() } }
						else if (e.key === "Enter") { e.preventDefault(); const m = (S.shopMatches || [])[S.shopAct]; if (m) pickShop(m.shop) }
						else if (e.key === "Escape") { openShops(false); btn.current?.focus() }
					}} />
				<div className="opts" id="shopOpts" role="listbox">
					{S.shopOpen || S.shopMatches.length ? (list.length ? list.map((x: Row, i: number) => (
						<button key={x.shop} type="button" data-shop={x.shop} className={`${i === S.shopAct ? "act" : ""}${x.shop === S.shop ? " cur" : ""}`} onClick={() => pickShop(x.shop)}>
							{x.shop} <small>{(x.codes || []).join(", ")}{x.region ? " · " + x.region : ""}</small>
						</button>
					)) : <div className="empty" style={{ padding: "12px" }}>No reps match.</div>) : null}
				</div>
			</div>
		</div>
	)
}

/* ---------- drill dialog ---------- */
function Drill() {
	useBde()
	const close = useRef<HTMLButtonElement>(null)
	useLayoutEffect(() => { if (S.drOpenN) close.current?.focus() }, [S.drOpenN]) // eslint-disable-line react-hooks/exhaustive-deps
	const DR = S.DR || S.drLast
	const calc: any[] = DR?.calc || []
	const cols: Col[] = DR?.cols || []
	const rows = DR ? drillRows(DR) : []
	const cell = (c: Col, r: Row): ReactNode => (c.html ? c.html(r) : c.f ? htmlText(c.f(r[c.k], r)) : String(r[c.k] ?? "–"))
	return (
		<div className="dr-back" id="dr" hidden={!S.DR} onClick={(e) => { if ((e.target as Element).id === "dr") closeDrill() }}>
			<div className="dr" role="dialog" aria-modal="true" aria-labelledby="drTitle">
				<div className="dr-head"><div><h2 id="drTitle">{DR?.title}</h2><p id="drSub">{DR ? DR.sub || "" : ""}</p></div><button className="btn" id="drClose" ref={close} onClick={closeDrill}>Close</button></div>
				<div className="dr-calc" id="drCalc" hidden={!calc.length}>{calc.map(([label, val, how], i) => <div key={i}>{label}<b>{htmlText(val)}</b>{how ? <i>{how}</i> : null}</div>)}</div>
				<div className="drviews" id="drViews" hidden={!(DR && DR.views)}>{DR && DR.views ? DR.views.map((v: Row, i: number) => (
					<button key={i} type="button" className="btn" data-dv={i} aria-pressed={DR.vi === i}
						onClick={() => { if (S.DR && S.DR.views) { const w = S.DR.views[i]; Object.assign(S.DR, { rows: w.rows, cols: w.cols, sortK: w.sortK ?? null, dir: -1, vi: i }); update() } }}>{v.label}</button>
				)) : null}</div>
				<div className="dr-tools" hidden={!cols.length}><input className="search" id="drSearch" type="search" placeholder="Search" value={DR?.q ?? ""} onChange={(e) => { if (S.DR) { S.DR.q = e.target.value; update() } }} /><span className="grow"></span><span className="dim" id="drCount">{DR ? `${rows.length} ${rows.length === 1 ? "record" : "records"}` : ""}</span><button className="btn" id="drCsv" onClick={() => { if (S.DR) csvDrill() }}>Download CSV</button></div>
				<div className="dr-body"><table id="drTbl">{cols.length ? <>
					<thead><tr>{cols.map((c) => (
						<th key={c.k} className={c.l ? "l" : ""} data-k={c.k} data-dir={DR!.sortK === c.k ? (DR!.dir > 0 ? "asc" : "desc") : undefined}
							onClick={() => { const D = S.DR; if (!D) return; if (D.sortK === c.k) D.dir = -D.dir; else { D.sortK = c.k; D.dir = 1 } update() }}>{c.label}</th>
					))}</tr></thead>
					<tbody>{rows.length ? rows.slice(0, 1500).map((r: Row, i: number) => <tr key={i} className={r.__me ? "me" : undefined}>{cols.map((c) => <td key={c.k} className={c.l ? "l" : ""}>{cell(c, r)}</td>)}</tr>) : <tr><td colSpan={cols.length} className="empty">No records.</td></tr>}</tbody>
				</> : null}</table></div>
			</div>
		</div>
	)
}

/* ---------- view ---------- */
class ViewError extends Component<{ children: ReactNode }, { error: Error | null }> {
	state = { error: null as Error | null }
	static getDerivedStateFromError(error: Error) { return { error } }
	componentDidCatch(error: Error, info: ErrorInfo) { console.error(error, info) }
	render() { return this.state.error ? <div className="err">{`This view hit a problem: ${this.state.error.message}`}</div> : this.props.children }
}
const VIEWS: Record<string, () => ReactNode> = { month: viewMonth, card: viewCard, todo: viewTodo, pipe: viewPipe, closing: viewClosing, lost: viewLost, comm: viewComm }
function ViewBody() {
	resetDrills()
	return <>{VIEWS[S.tab]()}</>
}
// Recomputed only on render(), as v1 rebuilt #view only there; keyed so each render() starts fresh like innerHTML did.
const ViewHost = memo(function ViewHost({ n }: { n: number }) {
	useLayoutEffect(() => { const fns = S.afterRender.splice(0); for (const f of fns) f() }, [n])
	if (!S.shop) return <div className="empty">No reps match these filters. Pick another region or shop.</div>
	return <ViewError key={n}><ViewBody /></ViewError>
})

export function BdeApp() {
	useBde()
	useEffect(() => {
		const tab = qs().get("tab")
		if (TABS.some((x) => x[0] === tab)) S.tab = tab
		S.frame = (BDE.FRAMES as any[]).some((f) => f[0] === store.get("frame")) ? store.get("frame") : "mtd"
		load(false)
		const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && S.DR) closeDrill() }
		const onDown = (e: MouseEvent) => { if (!(e.target as Element).closest("#shopMs") && S.shopOpen) { S.shopOpen = false; update() } }
		document.addEventListener("keydown", onKey)
		document.addEventListener("mousedown", onDown)
		const timer = setInterval(() => { if (document.visibilityState === "visible" && S.E && !S.DR) load(false) }, 30 * 60 * 1000)
		return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); clearInterval(timer) }
	}, [])
	const sh = S.shell
	const dim: Row[] = S.filtersDrawn ? S.raw.shops || [] : []
	const regs = [...new Set(dim.map((s) => s.region).filter(Boolean))].sort()
	const shops = dim.filter((s) => !S.fRegion || s.region === S.fRegion).sort((a, b) => String(a.shop_name || a.shop).localeCompare(String(b.shop_name || b.shop)))
	return (
		<>
			{/* v1's render() rebuilds the tabs, the time-frame buttons and #view with innerHTML, so the clicked button loses
			    focus and inputs reset. Keying those regions by renderN remounts them the same way; update() keeps them. */}
			<header className="mast"><div className="wrap">
				<div><h1>BDE View<small id="shopName">{sh?.shopName}</small></h1><div className="sub" id="mastSub">{sh ? sh.mastSub : "Loading…"}</div></div>
				<div className="grow"></div>
				<button className="btn" id="refreshBtn" title="Pull the latest data from Neon" onClick={() => { S.viewMsg = { cls: "loading", text: "Refreshing…" }; update(); load(true) }}>Refresh</button>
			</div></header>
			<div className="filters"><div className="wrap">
				<div className="f"><span>Region</span><select className="sel" id="fRegion" aria-label="Region filter" value={S.filtersDrawn ? S.fRegion || "" : ""} onChange={(e) => onFilterChange("fRegion", e.target.value)}><option value="">All regions</option>{regs.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
				<div className="f"><span>Shop</span><select className="sel" id="fShop" aria-label="Shop filter" value={S.filtersDrawn ? S.fShop || "" : ""} onChange={(e) => onFilterChange("fShop", e.target.value)}><option value="">All shops</option>{shops.map((s) => <option key={s.shop} value={s.shop}>{`${s.shop_name || s.shop} (${s.shop})`}</option>)}</select></div>
				<div className="f"><span>Rep</span><RepPicker /></div>
				<div className="f" id="frameBox" hidden={!!sh?.fixed}><span>Time frame</span><div className="seg" id="frames">{sh ? <Fragment key={S.renderN}>{(BDE.FRAMES as any[]).map(([k, l]) => <button key={k} aria-pressed={sh.frame === k} data-frame={k} onClick={() => pick(k, false)}>{l}</button>)}</Fragment> : null}</div></div>
			</div></div>
			<main className="wrap">
				<nav className="tabs" role="tablist" id="tabs">{sh ? <Fragment key={S.renderN}>{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={sh.tab === k} data-tab={k} onClick={() => pick(k, true)}>{l}</button>)}</Fragment> : null}</nav>
				<p className="drhint">Click any number to see how it&apos;s calculated and the deals behind it.</p>
				<div id="view">{S.viewMsg ? <div className={S.viewMsg.cls}>{S.viewMsg.text}</div> : <ViewHost key={S.renderN} n={S.renderN} />}</div>
				<div className="foot" id="foot">{sh?.foot}</div>
			</main>
			<Drill />
		</>
	)
}
