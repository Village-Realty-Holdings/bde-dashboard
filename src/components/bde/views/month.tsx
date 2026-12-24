/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: rows and models are the engine's dynamic shapes */
import { BDE } from "@/lib/bde/engine"

import { col, dealDrill, drill, fmtMin, fmtMoney, fmtN, fmtP, health, lc, mvChip, openDrill, rankDrill, rkb, suffDrill } from "../lib"
import { frameLabel, S, type Row } from "../store"

/* ---------- Summary ---------- (v1 viewMonth, line for line) */
export function viewMonth() {
	const E = S.E, pr = E.periodFor(S.frame), P = E.pace(S.shop, pr), fl = frameLabel()
	const badge = E.rankBadge(pr), me = badge.get(S.shop)
	const max = Math.max(P.budget, P.signed, P.expected, 1) * 1.05, pos = (v: number) => Math.min(100, (v / max) * 100)
	const ph = P.graded ? health(P.pace) : "mute"
	const bb = () => E.budgetBreakdown([S.shop], pr.start, pr.end, pr.elapsedEnd)
	const expDrill = drill(() => openDrill({ title: `Expected by today, ${fl}`, sub: "Each month's budget × the share of that month's signups that usually land by this work day (month-end-weighted curve from the last 24 complete months).",
		calc: [["Expected by today", fmtN(P.expected, 2), "Sum of the month rows below"], ["Budget for the period", fmtN(P.budget, 2), ""], ["Signed", fmtN(P.signed), ""], ["Pace", fmtP(P.pace), "Signed ÷ expected"]],
		rows: bb(), sortK: "ms", dir: 1, cols: [col("ms", "Month", (v) => new Date(v * 864e5).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }), { l: 1 }), col("budget", "Month budget", (v) => fmtN(v)), col("a1", "Work days in period", (v, r) => `${r.a1 - r.a0} of ${r.wm}`), col("ae", "Work days elapsed", (v, r) => `${Math.max(r.ae - r.a0, 0)}`), col("eShare", "Share expected", (v) => fmtP(v, 1)), col("exp", "Expected", (v) => fmtN(v, 2)), col("full", "Budget in period", (v) => fmtN(v, 2))] }))
	const sigDrill = drill(() => dealDrill(`Signed, ${fl}`, "Stage Rental Agreement Signed with a sign date in the period and Sold/Lost/Keep Unknown. Future sign dates don't count yet.", P.sig,
		[["Signed", fmtN(P.signed), ""], ["Revenue signed", fmtMoney(P.revenue), P.signed ? fmtMoney(P.revenue / P.signed) + " per unit" : ""]], [col("dts", "Days to sign", (v, r) => (r.s > r.c ? r.s - r.c : "–"), { sv: (r) => r.s - r.c })], "s"))
	const oppDrill = drill(() => dealDrill(`Opportunities created, ${fl}`, "Created in the period; Not Fit for Program and Realtor Projections are excluded.", P.opp, [["Opportunities", fmtN(P.opps), ""], ["Same dates last year", fmtN(P.lyOpps), ""]]))
	const ag = E.activeAgreements(S.shop)
	const agDrill = drill(() => dealDrill("Agreements out now", "Stage Rental Agreement Sent, open, sent in the last 60 days. Not limited by the time frame.", ag.active, [["Agreements out", fmtN(ag.active.length), ""], ["If all sign", fmtP(P.ifAllSign), "(signed + agreements out) ÷ budget"]], [col("age", "Days out", (v) => v)], "age"))
	const open = E.openDeals(S.shop), openMed = BDE.median(open.map((o: Row) => E.today - o.c))
	const openDr = drill(() => dealDrill("Open pipeline today", "Open opportunities in one of the five open stages. A snapshot of today; the time frame doesn't apply.", open, [["Open deals", fmtN(open.length), ""], ["Median days open", openMed == null ? "–" : fmtN(openMed), "Today − created"]], [col("age", "Days open", (v, o) => E.today - o.c, { sv: (o) => -o.c })], "c"))
	const projDrill = drill(() => openDrill({ title: `Projected finish, ${fl}`, sub: "Pace × the period's budget. Finished periods show what was signed.", calc: [["Projected finish", fmtN(Math.round(P.projected)), `${fmtP(P.pace)} × ${fmtN(P.budget, 1)}`], ["Still needed", fmtN(Math.round(P.needed)), "Budget − signed"], ["Per work day", fmtN(P.perDay, 1), `${P.remainingWd} work days left`]], cols: [] }))
	const sfW = pr.ongoing ? [pr.start, pr.end, lc(fl)] : [BDE.mStart(E.today), BDE.mEnd(E.today), "this month"]
	const sf = E.sufficiency(S.shop, sfW[0], sfW[1]), sfH = sf.bud > 0 && sf.value != null ? health(sf.value) : "mute", sfDr = drill(() => suffDrill(sfW[0], sfW[1], sfW[2]))
	const rankDr = drill(() => { const rows = badge.rows.map((r: Row) => ({ ...r, ov: r.overall })); rankDrill(`${fl} ranking`, rows, "ov", (v) => v, -1, [col("att", "Attainment", (v) => fmtP(v)), col("resp", "Response", (v) => fmtMin(v)), col("opps", "Opps", (v) => fmtN(v)), col("sig", "Signups", (v) => fmtN(v))]) })
	const hero = (
		<section className="panel pace">
			<div className="pace-head"><span className="big" {...sigDrill}>{fmtN(P.signed)}</span><span className="of" {...expDrill}>{pr.ongoing ? `signed of ${fmtN(P.expected, 1)} expected by today` : `signed of ${fmtN(P.budget, 1)} budgeted`}</span>
				{P.budget > 0 ? <span className={`pill ${ph}`}>{P.graded ? fmtP(pr.ongoing ? P.pace : P.attainment) + (pr.ongoing ? " of pace" : " attainment") : "Not graded yet"}</span> : <span className="pill mute">No budget loaded</span>}
				<span className="tf">{fl}</span><span {...rankDr}>{rkb(me.overall, badge.n, fl + " ranking")}</span></div>
			<div className="track">{P.budget > 0 ? <><div className="fill" style={{ width: `${pos(P.signed)}%` }}></div>{pr.ongoing ? <div className="mk exp" style={{ left: `${pos(P.expected)}%` }}><span>{`Expected ${fmtN(P.expected, 1)}`}</span></div> : null}<div className="mk bud" style={{ left: `${pos(P.budget)}%` }}><span>{`Budget ${fmtN(P.budget, 1)}`}</span></div></> : null}</div>
			<div className="stats">
				<div {...projDrill}><span>{pr.ongoing ? "Projected finish" : "Attainment"}</span><b>{pr.ongoing ? fmtN(Math.round(P.projected)) : fmtP(P.attainment)}</b>{pr.ongoing && P.budget ? <em className={P.projected >= P.budget ? "up" : "down"}>{Math.round(P.projected - P.budget) === 0 ? "On budget" : (P.projected >= P.budget ? "+" : "") + fmtN(Math.round(P.projected - P.budget)) + " vs budget"}</em> : null}</div>
				<div {...projDrill}><span>Still needed</span><b>{fmtN(Math.round(P.needed))}</b>{P.perDay != null ? <em>{`${fmtN(P.perDay, 1)} per work day`}</em> : null}</div>
				<div {...agDrill}><span>Agreements out</span><b>{fmtN(ag.active.length)}</b>{P.ifAllSign != null ? <em>{`${fmtP(P.ifAllSign)} if all sign`}</em> : null}</div>
				<div {...oppDrill}><span>Opportunities created</span><b>{fmtN(P.opps)}</b><em className={P.opps >= P.lyOpps ? "up" : "down"}>{`${fmtN(P.lyOpps)} last year`}</em></div>
				<div {...openDr}><span>Open pipeline today</span><b>{fmtN(open.length)}</b>{openMed != null ? <em>{`median ${fmtN(openMed)} days open`}</em> : null}</div>
				<div {...sfDr}><span>Pipeline sufficiency</span><b className={`c-${sfH}`}>{sf.bud > 0 ? fmtP(sf.value) : "–"}</b><em>{sf.bud > 0 ? `${fmtN(Math.round(sf.signed + sf.exp))} of ${fmtN(Math.round(sf.bud))} budget${pr.ongoing ? "" : ", this month"}` : "No budget"}</em></div>
				<div {...sigDrill}><span>Revenue signed</span><b>{fmtMoney(P.revenue)}</b>{P.signed ? <em>{`${fmtMoney(P.revenue / P.signed)} per unit`}</em> : null}</div>
			</div></section>
	)

	const cards = ([["mtd", "This month"], ["tq", "This quarter"], ["ytd", "Year to date"], ["ty", "Full year"]] as const).map(([k, l]) => {
		const p2 = E.periodFor(k), x = E.pace(S.shop, p2), full = k === "ty"
		const v = full ? x.attainment : x.pace, hh = full ? health(x.attainment) : x.graded ? health(x.pace) : "mute"
		const d = drill(() => dealDrill(`Signed, ${l}`, full ? "Signed ÷ the whole year's budget." : "Signed ÷ expected by today.", x.sig, [["Signed", fmtN(x.signed), ""], ["Expected by today", fmtN(x.expected, 1), ""], ["Budget", fmtN(x.budget, 1), ""]], [], "s"))
		const mx = Math.max(x.budget, x.signed, 1)
		return (
			<div key={k} className="panel att" {...d}><h3>{l}</h3><div className="num"><b className={`c-${hh}`}>{fmtP(v)}</b><span>{full ? "of budget" : "of pace"}</span></div>
				<div className="minitrack"><i style={{ width: `${Math.min(100, (x.signed / mx) * 100)}%`, background: `var(--${hh === "mute" ? "line" : hh})` }}></i>{!full && x.budget ? <u style={{ left: `${Math.min(100, (x.expected / mx) * 100)}%` }}></u> : null}</div>
				<div className="foot2"><span>{`${fmtN(x.signed)} signed`}</span><span>{full ? `budget ${fmtN(x.budget, 1)}` : `${fmtN(x.expected, 1)} expected`}</span></div></div>
		)
	})
	const [yr] = BDE.ymd(E.today)
	const months = E.monthlyGrid(S.shop, yr)
	const heat = (
		<div className="tw"><table className="heat"><thead><tr><th className="l"></th>{months.map((g: Row, i: number) => <th key={i}>{g.label}</th>)}</tr></thead><tbody><tr><td>Attainment</td>{months.map((g: Row, i: number) => {
			const hh = g.future || g.value == null ? "mute" : health(g.value)
			const txt = g.future ? "–" : g.current && g.value == null ? `${g.signed} so far` : fmtP(g.value)
			const d = g.future ? {} : drill(() => { const w = E.windowFor(g.ms, BDE.mEnd(g.ms)); const x = E.pace(S.shop, w); dealDrill(`Signed, ${g.label} ${yr}`, g.current ? "Current month: signed ÷ expected by today." : "Signed ÷ the month's budget.", x.sig, [["Signed", fmtN(x.signed), ""], ["Budget", fmtN(x.budget, 1), ""], ["Expected", fmtN(x.expected, 1), ""]], [], "s") })
			return <td key={i} style={{ background: `var(--${hh}-bg)`, color: `var(--${hh === "mute" ? "muted" : hh})` }} {...d}>{txt}</td>
		})}</tr></tbody></table></div>
	)
	const year = <><div className="grid k4">{cards}</div><section className="panel" style={{ marginBottom: "14px" }}><h2>Monthly attainment <span className="tf">{yr}</span></h2><p className="note">Signed ÷ the month&apos;s budget. The current month compares with expected by today and shows &quot;N so far&quot; while under 1.5 units are expected.</p>{heat}</section></>

	const lm = BDE.addMonths(E.today, -1), lb = E.leaderboard(lm), prev = E.leaderboard(BDE.addMonths(E.today, -2))
	const mine = lb.get(S.shop), mv = prev.get(S.shop).overall - mine.overall
	const mName = new Date(lm * 864e5).toLocaleString("en-US", { month: "long", timeZone: "UTC" })
	const lbRows: [string, string, (v: any) => string, number][] = [["att", "Budget attainment", (v) => fmtP(v), 1], ["resp", "Response time", (v) => fmtMin(v), -1], ["opps", "Opportunities created", (v) => fmtN(v), 1], ["sig", "Signups", (v) => fmtN(v), 1]]
	const board = (
		<section className="panel"><h2>BD leaderboard <span className="tf">{mName}</span></h2><p className="note">Average of four ranks among all reps, re-ranked. Movement compares with the month before.</p>
			<div className="pace-head" style={{ marginBottom: "10px" }}><span className="big" {...drill(() => rankDrill(`${mName} leaderboard`, lb.rows.map((r: Row) => ({ ...r, ov: r.overall })), "ov", (v) => v, -1, lbRows.map(([k, l, f]) => col(k, l, f))))}>{String(mine.overall)}<span className="of">{`/${lb.n}`}</span></span>{mvChip(mv)}</div>
			<div className="tw"><table className="lb"><thead><tr><th>Metric</th><th>Yours</th><th>Rank</th></tr></thead><tbody>
				{lbRows.map(([k, l, f, dir]) => <tr key={k}><td>{l}</td><td>{f(mine[k])}</td><td {...drill(() => rankDrill(`${l}, ${mName}`, lb.rows, k, f, dir))}><div className="rkc"><b>{String(mine.ranks[k])}</b><small>{`of ${lb.n}`}</small></div></td></tr>)}</tbody></table></div></section>
	)
	return <>{hero}{year}{board}</>
}
