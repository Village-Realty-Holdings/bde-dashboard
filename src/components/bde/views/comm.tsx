/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: rows and models are the engine's dynamic shapes */
import type { ReactNode } from "react"

import { COMM } from "@/lib/bde/commission"
import { BDE } from "@/lib/bde/engine"

import { col, cp, drill, esc, fmtDay, fmtN, htmlText, openDrill, type Col } from "../lib"
import { rosterIdx, dayYm } from "../rep"
import { frameLabel, render, S, type Row } from "../store"

/* ---------- Commission (estimate) ---------- (v1 commModel / viewComm, line for line) */
const bedsOf = (b: any) => { if (b == null || String(b).trim() === "") return ""; const t = String(b).trim(); if (/^lot$/i.test(t)) return "lot"; if (/^studio/i.test(t)) return 0; const m = t.match(/^\d+(\.\d+)?/); return m ? Number(m[0]) : t }
function commModel(): Row {
	if (S.commModel && S.commModel.raw === S.raw && S.commModel.src === S.comm && S.commModel.prev === S.previewRate) return S.commModel
	const raw = S.raw, R = rosterIdx(raw), C = S.comm.config || {}, st = C.settings || {}, year = st.planYear || 2026
	const alias = C.aliases || {}, pay = (n: any) => (n ? alias[n] || n : "")
	const rates = (S.comm.rates || []).map(([rep, rate, f, t]: any[]) => ({ k: String(rep).toLowerCase(), rate: rate == null ? "" : Number(rate), f: f || "0000-01-01", t: t || "9999-12-31" }))
	const rateFor = (rep: any, d?: any) => { const k = String(rep).toLowerCase(), x = rates.find((r: Row) => r.k === k && (d == null || (r.f <= d && d < r.t))); return x ? x.rate : S.previewRate != null ? S.previewRate : undefined }
	const units: Row[] = []
	for (const r of raw.rows || []) {
		if (r[3] !== "Rental Agreement Signed" || r[17] == null || (r[12] !== "Unknown" && r[12] !== "Sold Keep")) continue
		const x = R.at(r[1], dayYm(r[17]))
		units.push({ unitKey: r[0], id: r[0], loc: r[18], name: r[2], shop: r[1], propertyName: r[2], raDate: COMM.iso(r[17]), rep: pay(x ? x.rep : ""), rosterRep: x ? x.rep : "",
			bedrooms: bedsOf(r[9]), bedsRaw: r[9], value: r[8] == null ? "" : Number(r[8]), saveKeep: r[12] === "Sold Keep" ? "yes" : "", struck: r[4] === "lost" || r[4] === "abandoned" ? "Y" : "", c: r[5], src: r[11] })
	}
	units.sort((a, b) => (a.raDate < b.raDate ? -1 : a.raDate > b.raDate ? 1 : a.c - b.c || String(a.id).localeCompare(String(b.id))))
	units.forEach((u, i) => (u.rowNo = i + 1))
	const bdes: Row[] = []
	for (const shop of Object.keys(R.by)) for (let q = 1; q <= 4; q++) {
		const cnt: Record<string, number> = {}; let last = null
		for (let m = 3 * (q - 1); m < 3 * q; m++) { const e = R.exact(shop, year * 12 + m); if (e) { cnt[e.rep] = (cnt[e.rep] || 0) + 1; last = e.rep } }
		const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || +(b === last) - +(a === last))[0]
		if (best) bdes.push({ quarter: `${year}-Q${q}`, code: shop, bde: pay(best) })
	}
	for (const o of C.bdeOverrides || []) { const i = bdes.findIndex((b) => b.quarter === o.quarter && b.code === o.code); if (i >= 0) bdes.splice(i, 1); bdes.push(o) }
	const quotas = (raw.budget || []).map(([shop, ym, u]: any[]) => ({ code: shop, quarter: ym.slice(0, 4) + "-Q" + Math.ceil(+ym.slice(5, 7) / 3), budget: Number(u) || 0 }))
	const cfg = { planYear: year, lotAmount: st.lotAmount ?? 250, elpRate: st.elpRate ?? 0.065, bandPct: st.bandPct || [110, 120, 130], bandMult: st.bandMult || [1, 2, 3], rateFor,
		specialPay: C.specialPay || [], tadTier: C.tadTier || [], payOverrides: C.payOverrides || [], shops: C.shops || [], bdes, quotas, saveCredit: C.saveCredit || [],
		accelRemap: C.accelRemap || [], accelCredit: C.accelCredit || [], formerBDE: C.formerBDE || [] }
	return (S.commModel = { raw, src: S.comm, units, cfg, pay, memo: new Map(), rateCount: rates.length, prev: S.previewRate, hasRate: (rep: any) => rates.some((r: Row) => r.k === String(rep).toLowerCase()) })
}
const usd = (v: any) => (v == null || !Number.isFinite(v) ? "–" : (v < 0 ? "−$" : "$") + Math.abs(COMM.round2(v)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const usd0 = (v: any) => (v == null || !Number.isFinite(v) ? "–" : (v < 0 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("en-US"))
function unitNote(r: Row) {
	if (r.struckY) return "Lost or abandoned in ContactPoint: not paid"
	if (r.rateRule === "Not on master") return "No commission rate on file"
	if (r.payOverride === "No") return "Pay override: not paid"
	if (!r.raDateOK) return "RA date outside the plan year"
	if (r.bedsUsed === "") return "No bedrooms in ContactPoint: $0 until filled in"
	if (!r.hasBeds && !r.isLot) return `Bedrooms "${r.bedsRaw}" not a number: $0`
	if (String(r.bedsRaw).trim() !== String(r.bedsUsed)) return `Bedrooms read as ${r.bedsUsed} from "${r.bedsRaw}"`
	if (r.isSave) return "Save: paid like an add, never accelerated"
	return ""
}
const COMM_COLS: Col[] = [
	col("raDate", "RA signed", (v) => fmtDay(Math.round(Date.parse(v + "T00:00:00Z") / 864e5)), { csv: (r) => r.raDate }),
	col("shop", "Shop", null, { l: 1 }),
	{ k: "name", label: "Deal", l: 1, html: (o) => cp(o), csv: (o) => o.name },
	col("type", "Type", (v, r) => (r.struckY ? "Struck" : r.isSave ? "Save" : "Add"), { l: 1, csv: (r) => (r.struckY ? "Struck" : r.isSave ? "Save" : "Add"), sv: (r) => (r.struckY ? 2 : r.isSave ? 1 : 0) }),
	col("bedsUsed", "Bedrooms", (v, r) => (r.isLot ? "Lot" : r.bedsUsed === "" ? "–" : esc(r.bedsUsed)), { csv: (r) => r.bedsUsed }),
	col("rate", "Rate", (v, r) => (r.isLot ? "$250 lot" : r.rateRule === "Not on master" ? "–" : usd0(v) + "/bed"), { csv: (r) => r.rate }),
	col("commission", "Commission", (v) => usd(v), { csv: (r) => r.commission }),
	col("quotaPosition", "Quota position", (v) => (v === "" ? "–" : fmtN(v, v % 1 ? 1 : 0)), { csv: (r) => r.quotaPosition }),
	col("multiplier", "Multiplier", (v, r) => (r.countsForBDE ? (v ? v + "×" : "0×") : "–"), { csv: (r) => r.multiplier }),
	col("accelAmount", "Accelerator", (v) => usd(v), { csv: (r) => r.accelAmount }),
	col("note", "Note", (v, r) => esc(unitNote(r)), { l: 1, csv: (r) => unitNote(r), sv: (r) => unitNote(r) }),
]
function accelStatus(M: Row, rep: any, q: string, d: number) {
	const K = (x: any) => String(x || "").toLowerCase(), plan: Row[] = COMM.planAtDay(M.units, M.cfg, d, M.memo) as any
	const codes = M.cfg.bdes.filter((b: Row) => b.quarter === q && K(b.bde) === K(rep)).map((b: Row) => b.code)
	return [...new Set<string>(codes)].map((code) => {
		const pool = plan.filter((r) => K(r.accelCode) === K(code) && r.quarter === q), own = pool.filter((r) => r.countsForBDE && K(r.rep) === K(rep))
		const helpers = pool.filter((r) => r.helperCounts), saves = pool.filter((r) => K(r.rep) === K(rep) && r.saveCreditUsed > 0)
		const Q = M.cfg.quotas.filter((x: Row) => K(x.code) === K(code) && x.quarter === q).reduce((s: number, x: Row) => s + x.budget, 0)
		const tg: number[] = M.cfg.bandPct.map((p: number) => Math.trunc((Q * p) / 100))
		const pos = own.length + helpers.length + saves.reduce((s, r) => s + r.saveCreditUsed, 0)
		const tier = Q <= 0 ? 0 : pos >= tg[2] ? 3 : pos >= tg[1] ? 2 : pos >= tg[0] ? 1 : 0
		return { code, Q, tg, pos, tier, own, helpers, saves, accel: own.reduce((s, r) => s + r.accelAmount, 0) }
	})
}
function applyRate() { const v = Number((document.getElementById("cmRate") as HTMLInputElement).value); S.previewRate = v > 0 ? v : null; render() }
export function viewComm(): ReactNode {
	if (S.commErr) return <div className="err">{`The commission settings didn't load: ${S.commErr}. Select Refresh to try again.`}</div>
	if (!S.comm) return <div className="loading">Loading commission settings…</div>
	const E = S.E, M = commModel(), t = E.today, pr = E.periodFor(S.frame), fl = frameLabel(), K = (x: any) => String(x || "").toLowerCase()
	const rep = M.pay(S.shop), nm = S.shop
	const special = (M.cfg.specialPay.find((x: Row) => K(x.name) === K(rep)) || {}).rule, rateNow = M.cfg.rateFor(rep, COMM.iso(t))
	const head = (
		<section className="panel cm-head"><div className="cardhead"><div><h2>Estimated commission <span className="tf">{fl}</span> <span className="tf est">Estimate</span></h2>
			<p className="note" style={{ margin: "4px 0 0" }}>{`${nm}${rep !== nm ? ` (paid as ${rep})` : ""} · ${special === "TAD-TIER" ? "Per-bed tier pay" : special === "ELP-PCT" ? "ELP % pay" : M.hasRate(rep) ? `${usd0(rateNow)} per bedroom` : S.previewRate != null ? `test rate ${usd0(S.previewRate)} per bedroom` : "No rate on file"} · Bedroom commission on every unit you signed, plus the quarterly accelerator once your shop passes quota. Payroll is final.`}</p></div></div></section>
	)
	const real = !!special || M.hasRate(rep), pv = S.previewRate, nl = M.rateCount ? "" : " (Bonus Master rates aren't loaded yet)"
	const warn = real ? null : (
		<div className={pv != null ? "pvbox" : "err"} style={{ marginBottom: "14px" }}>{pv != null ? <><b>Preview:</b>{` no rate is on file for ${rep}${nl}, so these numbers use the test rate you entered, ${usd0(pv)} per bedroom. Nothing is saved. `}</> : `No commission rate is on file for ${rep}${nl}, so amounts show $0 and the accelerator can't run. To check the math now, enter a test rate: `}
			<span className="pvin">$<input id="cmRate" type="number" min="0" step="25" defaultValue={`${pv ?? ""}`} placeholder="350" aria-label="Test rate per bedroom"
				onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); document.getElementById("cmApply")!.click() } }} /> per bedroom <button type="button" className="btn" id="cmApply" onClick={applyRate}>{pv != null ? "Update" : "Preview"}</button>{pv != null ? <>{" "}<button type="button" className="btn" id="cmClear" onClick={() => { S.previewRate = null; render() }}>Clear</button></> : null}</span></div>
	)
	if (pr.start > t) return <>{head}{warn}<div className="empty">This period hasn&apos;t started yet.</div></>
	const a = pr.start, b = Math.min(pr.end, t), P: Row = COMM.payFor(M.units, M.cfg, rep, a, b, M.memo)
	const rows: Row[] = P.rows.slice().sort((x: Row, y: Row) => (x.raDate < y.raDate ? 1 : x.raDate > y.raDate ? -1 : 0))
	const adds = rows.filter((r) => r.isAdd), saves = rows.filter((r) => r.isSave && !r.struckY), beds = rows.filter((r) => r.eligible).reduce((s, r) => s + (r.isLot ? 0 : r.bedsNum), 0)
	const accRows = P.allRows.filter((r: Row) => r.accelAmount && r.raDate >= COMM.iso(a) && r.raDate <= COMM.iso(b))
	const span = `${fmtDay(a)} – ${fmtDay(b)}`
	const cDr = drill(() => openDrill({ title: `Commission, ${fl}`, sub: `Units with an RA signed date ${span}. Commission = bedrooms × your rate on the RA date (lots $250 flat).`, rows, cols: COMM_COLS, sortK: "raDate",
		calc: [["Commission", usd(P.commission), `${fmtN(rows.filter((r) => r.commission).length)} paid units`], ["Bedrooms paid", fmtN(beds), ""], ["Adds", fmtN(adds.length), ""], ["Saves", fmtN(saves.length), "Paid like adds"]] }))
	const aDr = drill(() => openDrill({ title: `Accelerator, ${fl}`, sub: "Live run-rate: accelerator earned this quarter at today's position, minus what was already earned before the period started. Units past quota are paid again × 1, 2 or 3.", rows: accRows, cols: COMM_COLS, sortK: "raDate",
		calc: [["Accelerator", usd(P.accelerator), "Sum over the quarters in the period"]].concat(P.byQ.map((x: Row) => [x.q, usd(x.accel), `Quarter to date ${usd(x.qtd)}`])) }))
	const tile = (label: string, val: ReactNode, dr: Row, cls = "") => <button className="tile" {...dr}><b className={cls}>{val}</b><span>{label}</span></button>
	const tiles = (
		<div className="tiles">{tile("Commission", usd(P.commission), cDr)}{tile("Accelerator", usd(P.accelerator), aDr, P.accelerator < 0 ? "c-bad" : "")}{tile("Estimated total", usd(P.total), cDr, "c-good")}
			{" "}{tile("Units signed", <>{fmtN(adds.length)}{saves.length ? <small>{` + ${fmtN(saves.length)} saves`}</small> : null}</>, cDr)}{tile("Bedrooms paid", fmtN(beds), cDr)}</div>
	)
	const [y] = BDE.ymd(t), qNow = COMM.qOf(COMM.iso(t))
	const per: [string, number, Row][] = ([["Month to date", BDE.mStart(t)], ["Quarter to date", COMM.qStart(qNow)], ["Year to date", BDE.toDay(y, 0, 1)]] as [string, number][]).map(([l, s]) => [l, s, COMM.payFor(M.units, M.cfg, rep, s, t, M.memo) as Row])
	const nine = (
		<section className="panel" style={{ marginBottom: "14px" }}><h2>Pay to date <span className="tf">{`as of ${fmtDay(t)}`}</span></h2><p className="note">Earned basis: commission lands in the month the RA was signed. Accelerator month to date = quarter to date now − quarter to date at last month-end, so it can go down if a unit is struck.</p>
			<div className="tw"><table><thead><tr><th className="l"></th><th>Commission</th><th>Accelerator</th><th>Total</th></tr></thead><tbody>{per.map(([l, s, x], i) => <tr key={i}><td className="l">{l}</td><td {...drill(() => openDrill({ title: `Commission, ${l.toLowerCase()}`, sub: `${fmtDay(s)} – ${fmtDay(t)}`, rows: x.rows, cols: COMM_COLS, sortK: "raDate", calc: [["Commission", usd(x.commission), ""]] }))}>{usd(x.commission)}</td><td>{usd(x.accelerator)}</td><td><b>{usd(x.total)}</b></td></tr>)}</tbody></table></div></section>
	)
	const qs4 = [1, 2, 3, 4].map((n) => `${y}-Q${n}`).filter((q) => COMM.qStart(q) <= t)
	const st = qs4.map((q) => ({ q, d: Math.min(COMM.qEnd(q), t), list: accelStatus(M, rep, q, Math.min(COMM.qEnd(q), t)) }))
	const cur = st.find((x) => x.q === qNow)
	const bar = (s: Row, i: number) => {
		const mx = Math.max(s.tg[2] + 2, s.pos + 1, 1), pct = (v: number) => Math.min(100, (v / mx) * 100)
		const nextT = s.tg.findIndex((x: number) => s.pos < x), need = nextT < 0 ? 0 : s.tg[nextT] - s.pos
		return (
			<div key={i} className="accrow"><div className="acchead"><b>{s.code}</b><span>Position <b>{fmtN(s.pos, s.pos % 1 ? 1 : 0)}</b>{` of quota ${fmtN(s.Q)} · tier ${s.tier} reached · ${usd(s.accel)} so far`}</span></div>
				<div className="accbar"><i style={{ width: `${pct(s.pos)}%` }}></i><u style={{ left: `${pct(s.Q)}%` }} title={`Quota ${s.Q}`}></u>{s.tg.map((x: number, j: number) => <u key={j} className="t" style={{ left: `${pct(x)}%` }} title={`Tier ${j + 1} at ${x}`}></u>)}</div>
				<div className="acclbl"><span>{`${fmtN(s.own.length)} own adds + ${fmtN(s.helpers.length)} other adds counted${s.saves.length ? ` + ${fmtN(s.saves.reduce((q: number, r: Row) => q + r.saveCreditUsed, 0), 1)} save credit` : ""}`}</span><span>{`Tiers at ${s.tg.join(" / ")} (1× / 2× / 3×)${s.Q > 0 ? (nextT < 0 ? " · top tier reached" : ` · ${fmtN(need, need % 1 ? 1 : 0)} more to tier ${nextT + 1}`) : " · no quota this quarter"}`}</span></div></div>
		)
	}
	const qRows = st.flatMap((x) => x.list.map((s, i) => <tr key={`${x.q}-${i}`}><td className="l">{x.q}</td><td className="l">{s.code}</td><td>{fmtN(s.Q)}</td><td>{fmtN(s.pos, s.pos % 1 ? 1 : 0)}</td><td>{String(s.tier)}</td><td {...drill(() => openDrill({ title: `Accelerator, ${x.q} ${s.code}`, sub: "Your accelerated units for the quarter.", rows: s.own, cols: COMM_COLS, sortK: "raDate", calc: [["Accelerator", usd(s.accel), ""], ["Position", fmtN(s.pos, 1), `${s.own.length} own + ${s.helpers.length} other adds + save credit`], ["Quota / tiers", `${s.Q} / ${s.tg.join(" / ")}`, "Tiers = quota × 110 / 120 / 130%, rounded down"]] }))}>{usd(s.accel)}</td></tr>))
	const accel = (
		<section className="panel" style={{ marginBottom: "14px" }}><h2>Accelerator <span className="tf">{qNow}</span></h2><p className="note">Each unit past quota is paid its commission again: 1× in tier 1, 2× in tier 2, 3× in tier 3, capped at the highest tier your quarter has reached. Other adds at your shop (by people who aren&apos;t a BDE) lift your position until the shop hits 100% of quota.</p>
			{cur && cur.list.length ? cur.list.map(bar) : <div className="empty">You aren&apos;t the BDE of a shop with a quota this quarter, so there&apos;s no accelerator.</div>}
			{st.length > 1 ? <div className="tw" style={{ marginTop: "12px" }}><table><thead><tr><th className="l">Quarter</th><th className="l">Shop</th><th>Quota</th><th>Position</th><th>Tier reached</th><th>Accelerator</th></tr></thead><tbody>{qRows.length ? qRows : <tr><td colSpan={6} className="empty">No accelerator quarters yet.</td></tr>}</tbody></table></div> : null}</section>
	)
	const cell = (c: Col, r: Row): ReactNode => (c.html ? c.html(r) : c.f ? htmlText(c.f(r[c.k], r)) : String(r[c.k] ?? "–"))
	const tbl = (
		<section className="panel"><div className="cardhead"><div><h2>Units <span className="tf">{fl}</span></h2><p className="note" style={{ margin: "4px 0 0" }}>{`Every unit credited to you with an RA signed date ${span}. Quota position and multiplier are as of ${fmtDay(b)}.`}</p></div><div className="cardtools"><button type="button" className="btn" {...cDr}>Full table and CSV</button></div></div>
			{rows.length ? <><div className="tw"><table><thead><tr>{COMM_COLS.map((c) => <th key={c.k} className={c.l ? "l" : ""}>{c.label}</th>)}</tr></thead><tbody>{rows.slice(0, 150).map((r, i) => <tr key={i}>{COMM_COLS.map((c) => <td key={c.k} className={c.l ? "l" : ""}>{cell(c, r)}</td>)}</tr>)}</tbody></table></div>{rows.length > 150 ? <p className="note" style={{ marginTop: "8px" }}>{`Showing the newest 150 of ${fmtN(rows.length)}. Use Full table and CSV for all of them.`}</p> : null}</> : <div className="empty">No units credited to you in this period.</div>}</section>
	)
	const foot = <p className="note cm-foot">How this is estimated: units are ContactPoint Rental Agreement Signed deals (Sold/Lost/Keep Unknown = add, Sold Keep = save; lost or abandoned = not paid), credited to the shop&apos;s primary BDE for the RA month on the 2026 BDE roster, then run through the BD commission plan rules (rate in effect on the RA date, quarterly accelerator at 110 / 120 / 130% of quota). Not included: adjustments and one-offs, payroll timing (late adds, true-ups), joint or split credit, and manual corrections made in the Master sheet. Bedrooms that aren&apos;t a plain number in ContactPoint are read as the leading number (&quot;2+loft&quot; = 2) and flagged.</p>
	return <>{head}{warn}{tiles}{nine}{accel}{tbl}{foot}</>
}
