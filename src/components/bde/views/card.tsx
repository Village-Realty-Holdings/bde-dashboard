import { BDE } from "@/lib/bde/engine"

import { col, cp, dealDrill, drill, fmtDay, fmtMin, fmtMoney, fmtN, fmtP, health, openDrill, quart, rankDrill, SGL, suffDrill } from "../lib"
import { S, type Row } from "../store"

/* ---------- BD scorecard ---------- (v1 viewCard, line for line) */
const LI: [string, string, string, number, (r: Row) => string, string][] = [
	["resp", "Response time", "Lower is better", -1, (r) => fmtMin(r.resp, r.respAtCap), "Median minutes to the first manual call or text, capped at the 95th percentile or 72 hours."],
	["sgl", "Self-generated per budgeted unit", "Higher is better", 1, (r) => (r.sgl == null ? "–" : r.sgl.toFixed(2)), "Self-generated opportunities ÷ budget for the window."],
	["tts", "Time to sale", "Lower is better", -1, (r) => (r.tts == null ? "–" : fmtN(r.tts) + " days"), "Median days from created to signed (same-day and integrated deals left out)."],
	["suff", "Pipeline sufficiency", "Higher is better", 1, (r) => fmtP(r.suff), "This month: (signed + units expected from open deals likely to sign) ÷ budget."],
	["rpc", "Realtor projection coverage", "Higher is better", 1, (r) => fmtP(r.rpc), "Projections sent in the last 30 days ÷ projections needed per month."],
]
function liRecords(k: string, r: Row, a: number, b: number) {
	const E = S.E, opps = E.byShop[S.shop]
	const li = S.lastLi
	if (k === "resp") return dealDrill("Response time", "Leads created in the window with a first manual touch of 1+ minutes; prior-touch, bulk-upload and integrated deals are left out.", E.eligibleOpps(opps, a, b).map((o: Row) => ({ ...o, capped: Math.min(o.ft, li.cap) })),
		[["Response time", fmtMin(r.resp, r.respAtCap), "Median of capped minutes"], ["Cap", fmtMin(li.cap), "95th percentile of every shop's leads, max 72 hours"], ["Leads counted", fmtN(r.respN), ""]], [col("ft", "Minutes to first touch", (v) => fmtMin(v)), col("capped", "Counted as", (v) => fmtMin(v))], "ft")
	if (k === "sgl") return dealDrill("Self-generated per budgeted unit", "Self-generated opportunities created in the window ÷ budget for the window.", E.created(opps, a, b).filter((o: Row) => SGL.includes(o.src)),
		[["Per budgeted unit", r.sgl == null ? "–" : r.sgl.toFixed(2), `${r.sglN} ÷ ${fmtN(r.bud, 1)}`]])
	if (k === "tts") return dealDrill("Time to sale", "Median days from created to signed for signups in the window.", E.signups(opps, a, b).filter((o: Row) => o.s > o.c),
		[["Time to sale", r.tts == null ? "–" : fmtN(r.tts, 1) + " days", "Median"]], [col("dts", "Days to sign", (v, o) => o.s - o.c, { sv: (o) => o.s - o.c })], "s")
	if (k === "suff") return suffDrill(BDE.mStart(E.today), BDE.mEnd(E.today), "this month")
	if (k === "rpc") { const m = E.rpcModel().per[S.shop]; return openDrill({ title: "Realtor projection coverage", sub: "Applies when realtor referrals are at least 5% of your signups.", rows: E.rprojBy[S.shop].filter((x: Row) => x.d >= E.today - 29), sortK: "d",
		calc: [["Coverage", m.coverage == null ? "Not applicable" : fmtP(m.coverage), `${fmtN(m.sent30)} sent ÷ ${fmtN(m.need, 1)} needed`], ["Needed per month", fmtN(m.need, 1), `Next 3 months' budget ${fmtN(m.budget3, 1)} × share ${fmtP(m.share, 1)} ÷ 3 ÷ ${fmtP(m.ySig, 2)} signups per projection`], ["Projections, 12 months", fmtN(m.p12), m.lowYield ? "Low yield flag" : ""]],
		cols: [{ k: "name", label: "Projection", l: 1, html: (o: Row) => cp(o), csv: (o: Row) => o.name }, col("d", "Created", fmtDay, { day: 1 }), col("v", "Value", (v) => (v ? fmtMoney(v) : "–"))] }) }
}
export function viewCard() {
	const E = S.E, t = E.today, ms = BDE.mStart(t), me = BDE.mEnd(t)
	const wins = ([[90, "3 mo"], [181, "6 mo"], [364, "12 mo"]] as [number, string][]).map(([d, l]) => ({ d, l, li: E.liCompute(t - d, t, [ms, me]) }))
	const w0 = wins[0], r3 = w0.li.get(S.shop), n = w0.li.n; S.lastLi = w0.li
	const tier = r3.tier === "Top third" ? "top" : r3.tier === "Bottom third" ? "bot" : "mid"
	const cards = LI.map(([k, label, dir, d, f, how]) => {
		const rk = r3.rank[k], nn = k === "rpc" ? w0.li.rpcN : n, q = rk == null ? "q0" : quart(rk, nn), posPct = rk == null ? null : ((rk - 0.5) / nn) * 100
		const recDr = drill(() => liRecords(k, r3, t - 90, t))
		const rankDr = drill(() => rankDrill(`${label}, last 3 months`, w0.li.rows.filter((x: Row) => k !== "rpc" || x.rpc != null), k, (v, rr) => f(rr), d))
		return (
			<div key={k} className="lic"><div {...recDr} style={{ cursor: "pointer" }}><h3>{label}</h3><div className="dir">{dir}</div></div>
				<div className="big"><b {...recDr}>{f(r3)}</b><span className={`badge ${q}`} {...rankDr}>{rk == null ? "–" : String(rk)}<small>{rk == null ? "not ranked" : "of " + nn}</small></span></div>
				<div className="libar">{posPct == null ? null : <i style={{ left: `${posPct}%` }}></i>}</div><div className="libar-l"><span>Top 25%</span><span>Bottom 25%</span></div>
				<div className="lbl">{how}</div>
				{wins.map((w) => { const r = w.li.get(S.shop), rr = r.rank[k], n2 = k === "rpc" ? w.li.rpcN : w.li.n; return <div key={w.l} className="row"><span>{w.l}</span><b {...drill(() => { S.lastLi = w.li; liRecords(k, r, t - w.d, t) })}>{f(r)}<span className={`chip2 ${rr == null ? "q0" : quart(rr, n2)}`}>{rr == null ? "–" : rr + "/" + n2}</span></b></div> })}</div>
		)
	})
	const extra: [string, string, (r: Row) => string][] = [["att", "Budget attainment", (r) => fmtP(r.att)], ["signed", "Signed", (r) => fmtN(r.signed)], ["opps", "Opportunities created", (r) => fmtN(r.opps)]]
	const s1 = E.sufficiency(S.shop, ms, me), nm = BDE.addMonths(t, 1), s2 = E.sufficiency(S.shop, nm, BDE.mEnd(nm))
	const sx = (s: Row, l: string, ps: number, pe: number) => (
		<div className="panel kc" {...drill(() => suffDrill(ps, pe, l.toLowerCase()))}>
			<h3>{l}</h3><b className={`c-${health(s.value)}`}>{s.bud > 0 ? fmtP(s.value) : "No budget"}</b><span className="sub2">{`${fmtN(s.signed)} signed + ${fmtN(s.exp, 1)} expected from ${fmtN(s.counted)} open deals = ${fmtN(s.signed + s.exp, 1)} of ${fmtN(s.bud, 1)}`}</span></div>
	)
	return <>
		<section className="panel" style={{ marginBottom: "14px" }}><div className="lic-head"><div><h2>Leading indicators <span className="tf">Last 3 months</span></h2><div className="meta">{`Ranked among all ${n} reps. Click a value for the records behind it, or a rank for every rep's rank.`}</div></div>
			<div className="ovlvl"><span className="dim">Overall</span><span className="lirk" {...drill(() => rankDrill("Overall leading indicator rank, last 3 months", w0.li.rows.map((r: Row) => ({ ...r, ov: r.overall })), "ov", (v, r) => r.avgRank.toFixed(2) + " avg", -1, [col("tier", "Tier", null, { l: 1 })]))}>{String(r3.overall)}</span><span className="dim">{`of ${n}`}</span><span className={`litier ${tier}`}>{String(r3.tier)}</span>
				<span className="dim">{`6 mo ${wins[1].li.get(S.shop).overall}, 12 mo ${wins[2].li.get(S.shop).overall}`}</span></div></div>
			<div className="lic-grid">{cards}</div>
			<div className="likey"><span><i className="q1"></i>Top 25%</span><span><i className="q2"></i>Second</span><span><i className="q3"></i>Third</span><span><i className="q4"></i>Bottom 25%</span></div></section>
		<section className="panel" style={{ marginBottom: "14px" }}><h2>Shown, not ranked</h2><p className="note">Context for the indicators above.</p><div className="tw"><table><thead><tr><th>Metric</th>{wins.map((w) => <th key={w.l}>{w.l}</th>)}</tr></thead><tbody>
			{extra.map(([k, l, f]) => <tr key={k}><td>{l}</td>{wins.map((w) => { const r = w.li.get(S.shop); return <td key={w.l} {...drill(() => (k === "opps" ? dealDrill(`Opportunities created, ${w.l}`, "", E.created(E.byShop[S.shop], t - w.d, t)) : dealDrill(`Signed, ${w.l}`, "", E.signups(E.byShop[S.shop], t - w.d, t), [["Signed", fmtN(r.signed), ""], ["Budget", fmtN(r.bud, 1), ""], ["Opportunities", fmtN(r.opps), ""]], [], "s")))}>{f(r)}</td> })}</tr>)}</tbody></table></div></section>
		<div className="grid g2e">{sx(s1, "This month", ms, me)}{sx(s2, "Next month", nm, BDE.mEnd(nm))}</div>
	</>
}
