/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: rows and models are the engine's dynamic shapes */
import type { ReactNode } from "react"

import { BDE } from "@/lib/bde/engine"

import { col, cp, dealDrill, drill, fmtDay, fmtMoney, fmtN, type Col } from "../lib"
import { S, type Row } from "../store"

/* ---------- To-do ---------- (v1 viewTodo, line for line) */
export function viewTodo() {
	const E = S.E, t = E.today, open = E.openDeals(S.shop)
	const fu = open.filter((o: Row) => o.stage === "Follow-up At a Later Time" && o.due != null)
	const overdue = fu.filter((o: Row) => o.due < t), soon = fu.filter((o: Row) => o.due >= t && o.due <= t + 14)
	const nc = E.freshNotContacted(S.shop), ag = E.activeAgreements(S.shop), qc = E.quarterCoverage(S.shop)
	const tile = (label: string, list: Row[], note: string, extra: Col[], sortK: string, val?: ReactNode) => <button className="tile" {...drill(() => dealDrill(label, note, list, [[label, fmtN(list.length), ""]], extra, sortK))}><b className={list.length ? "c-warn" : "c-good"}>{val ?? fmtN(list.length)}</b><span>{label}</span></button>
	const ageCol = col("age", "Days old", (v, o) => t - o.c, { sv: (o) => o.c })
	const dueCol = col("due", "Due", fmtDay, { day: 1 })
	const tbl = (list: Row[], extra: [string, (o: Row) => any][]) => list.length ? <><div className="tw"><table><thead><tr><th>Deal</th><th className="l">Stage</th><th className="l">Lead source</th><th>Created</th>{extra.map((e, i) => <th key={i}>{e[0]}</th>)}<th>Value</th></tr></thead><tbody>{list.slice(0, 25).map((o, j) => <tr key={j}><td>{cp(o)}</td><td className="l">{String(o.stage ?? "")}</td><td className="l">{String(o.src ?? "")}</td><td>{fmtDay(o.c)}</td>{extra.map((e, i) => <td key={i}>{String(e[1](o))}</td>)}<td>{o.v ? fmtMoney(o.v) : "–"}</td></tr>)}</tbody></table></div>{list.length > 25 ? <p className="note" style={{ marginTop: "8px" }}>{`Showing 25 of ${list.length}. Click the tile above for all of them.`}</p> : null}</> : <div className="empty">You&apos;re clear here.</div>
	const buckets = [[0, 30], [31, 90], [91, 180], [181, 1e9]], bl = ["0–30 days", "31–90", "91–180", "180+"]
	const stageRows = (BDE.OPEN_STAGES as string[]).map((st) => { const l = open.filter((o: Row) => o.stage === st); return <tr key={st}><td>{st}</td>{buckets.map(([a, b], i) => { const x = l.filter((o: Row) => t - o.c >= a && t - o.c <= b); return <td key={i} {...drill(() => dealDrill(`${st}, ${bl[i]}`, "Open deals by days since created.", x, [], [ageCol]))}>{fmtN(x.length)}</td> })}<td {...drill(() => dealDrill(st, "All open deals in this stage.", l, [], [ageCol]))}><b>{fmtN(l.length)}</b></td></tr> })
	const [yr] = BDE.ymd(t), clean = E.cleanup(S.shop, BDE.toDay(yr, 0, 1), t)
	const qcDr = drill(() => dealDrill("Quota coverage this quarter", "Fresh open opportunities (open stage, created in the last 90 days) ÷ units still needed this quarter.", E.fresh90(S.shop), [["Coverage", qc.value == null ? "Budget met" : qc.value.toFixed(1) + "×", `${fmtN(qc.fresh)} ÷ ${fmtN(qc.gap, 1)}`], ["Quarter budget", fmtN(qc.budget, 1), ""], ["Signed this quarter", fmtN(qc.signed), ""]], [ageCol]))
	return <>
		<div className="tiles">{tile("Follow-ups past due", overdue.sort((a: Row, b: Row) => a.due - b.due), "Follow-up at a later time with a due date that has passed.", [dueCol], "due")}
			{tile("Due in the next 14 days", soon.sort((a: Row, b: Row) => a.due - b.due), "Follow-ups due today through 14 days out.", [dueCol], "due")}
			{tile("Not contacted yet", nc, "Open opportunities from the last 30 days with no manual call or text logged.", [ageCol], "c")}
			{tile("Agreements out", ag.active, "Rental agreement sent in the last 60 days.", [col("age", "Days out", (v) => v)], "age")}
			<button className="tile" {...qcDr}><b className={`c-${qc.value == null ? "good" : qc.value >= 3 ? "good" : qc.value >= 2 ? "warn" : "bad"}`}>{qc.value == null ? "Met" : qc.value.toFixed(1) + "×"}</b><span>Quota coverage this quarter</span></button></div>
		<div className="grid g2e"><section className="panel"><h2>Follow-ups past due</h2><p className="note">Call, then update the due date or the stage in ContactPoint.</p>{tbl(overdue, [["Due", (o) => fmtDay(o.due)]])}</section>
			<section className="panel"><h2>Not contacted yet</h2><p className="note">Created in the last 30 days with no manual call or text.</p>{tbl(nc.sort((a: Row, b: Row) => a.c - b.c), [["Days old", (o) => t - o.c]])}</section></div>
		<div className="grid g2e"><section className="panel"><h2>Agreements out</h2><p className="note">Oldest first. After 60 days an agreement counts as stale.</p>{tbl(ag.active.sort((a: Row, b: Row) => b.age - a.age), [["Days out", (o) => o.age]])}</section>
			<section className="panel"><h2>Due in the next 14 days</h2><p className="note">Plan these calls now.</p>{tbl(soon, [["Due", (o) => fmtDay(o.due)]])}</section></div>
		<section className="panel" style={{ marginBottom: "14px" }}><h2>Open pipeline by stage and age</h2><p className="note">Every open deal in an open stage, by days since created.</p><div className="tw"><table><thead><tr><th>Stage</th>{bl.map((b) => <th key={b}>{b}</th>)}<th>Total</th></tr></thead><tbody>{stageRows}</tbody></table></div></section>
		<section className="panel"><h2>Clean up in ContactPoint <span className="tf">{String(yr)}</span></h2><p className="note">Records that change how your numbers count. Fixes show up here after the next data load.</p>
			{clean.length ? <div className="bars">{clean.map((c: Row, i: number) => <div key={i} className="bar click" {...drill(() => dealDrill(c.what, "Fix these in ContactPoint.", c.list))}><span className="lab">{c.what}</span><span className="tr"><i style={{ width: `${Math.min(100, c.list.length * 5)}%`, background: "var(--warn)" }}></i></span><span className="val"><b>{String(c.list.length)}</b> records</span></div>)}</div> : <div className="empty">Nothing to fix.</div>}</section>
	</>
}
