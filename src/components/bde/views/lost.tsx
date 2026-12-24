/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: rows and models are the engine's dynamic shapes */
import { col, cp, dealDrill, drill, fmtDay, fmtMoney, fmtN, fmtP, isLost, lc, lostCol } from "../lib"
import { frameLabel, S, type Row } from "../store"

/* ---------- Lost deals ---------- (v1 viewLost, line for line) */
const noReason = (r: any) => !r || !String(r).trim() || /^other/i.test(String(r).trim())
export function viewLost() {
	const E = S.E, pr = E.periodFor(S.frame), fl = frameLabel(), mine = E.byShop[S.shop]
	const made: Row[] = E.created(mine, pr.start, pr.asOf), lost = made.filter(isLost)
	const reasons = new Map<string, Row[]>(); for (const o of lost) { const k = o.lost && String(o.lost).trim() ? String(o.lost).trim() : "(blank)"; if (!reasons.has(k)) reasons.set(k, []); reasons.get(k)!.push(o) }
	const rs = [...reasons.entries()].map(([k, list]) => ({ k, list, gray: noReason(k === "(blank)" ? "" : k) })).sort((a, b) => b.list.length - a.list.length)
	const bad = lost.filter((o) => noReason(o.lost)), q = lost.length ? bad.length / lost.length : null
	const rDr = (r: Row) => dealDrill(`Lost: ${r.k}, ${fl}`, "Opportunities created in the time frame that are lost or cold with this reason.", r.list, [["Deals", fmtN(r.list.length), ""], ["Share of lost deals", fmtP(r.list.length / lost.length), ""]], [lostCol], "c")
	const allDr = drill(() => dealDrill(`Lost or cold, ${fl}`, "Created in the time frame and lost, abandoned, or in Cold/Missed Leads.", lost, [["Lost or cold", fmtN(lost.length), `of ${fmtN(made.length)} created`], ["Share", made.length ? fmtP(lost.length / made.length) : "–", "Lost or cold ÷ created"]], [lostCol], "c"))
	const why = (
		<section className="panel"><h2>Why deals are lost <span className="tf">{fl}</span></h2>
			<p className="note"><span {...allDr} style={{ cursor: "pointer" }}><b>{fmtN(lost.length)}</b>{` of ${fmtN(made.length)} opportunities created in ${lc(fl)} are lost or cold${made.length ? ` (${fmtP(lost.length / made.length)})` : ""}.`}</span> Bars show each reason&apos;s share of all lost deals; gray bars carry no usable reason.</p>
			{rs.length ? <div className="bars">{rs.map((r, i) => <div key={i} className="bar click" {...drill(() => rDr(r))} style={{ gridTemplateColumns: "190px minmax(0,1fr) 96px" }}><span className="lab" title={r.k}>{r.k}</span><span className="tr"><i className={r.gray ? "gray" : ""} style={{ width: `${(r.list.length / lost.length) * 100}%`, background: "var(--bad)" }}></i></span><span className="val"><b>{fmtN(r.list.length)}</b>{` · ${fmtP(r.list.length / lost.length)}`}</span></div>)}</div> : <div className="empty">No lost or cold deals in this time frame.</div>}</section>
	)
	const qh = q == null ? "mute" : q < 0.15 ? "good" : q < 0.3 ? "warn" : "bad"
	const qDr = drill(() => dealDrill(`No usable reason, ${fl}`, "Lost or cold deals with a blank reason or one that starts with \"Other\". Add a specific reason in ContactPoint.", bad, [["No usable reason", fmtN(bad.length), `of ${fmtN(lost.length)} lost`]], [lostCol], "c"))
	const srcs = new Map<any, { made: Row[]; lost: Row[] }>(); for (const o of made) { if (!srcs.has(o.src)) srcs.set(o.src, { made: [], lost: [] }); srcs.get(o.src)!.made.push(o); if (isLost(o)) srcs.get(o.src)!.lost.push(o) }
	const sr = [...srcs.entries()].filter(([, v]) => v.made.length >= 3).map(([k, v]) => ({ k, ...v, r: v.lost.length / v.made.length })).sort((a, b) => b.r - a.r || b.made.length - a.made.length)
	const srDr = (x: Row) => dealDrill(`${x.k}: lost or cold, ${fl}`, "Opportunities from this source created in the time frame. Lost rate = lost or cold ÷ created.", x.made, [["Lost rate", fmtP(x.r), `${fmtN(x.lost.length)} ÷ ${fmtN(x.made.length)}`]], [col("outc", "Lost or cold", (v, o) => (isLost(o) ? "Yes" : "No"), { l: 1, sv: (o) => (isLost(o) ? 1 : 0) }), lostCol], "c")
	const side = (
		<div><section className="panel" style={{ marginBottom: "14px" }}><h2>Reason quality</h2><p className="note">Share of lost deals marked &quot;Other&quot; or left blank. These can&apos;t be coached on.</p>
			<div className={`qbig c-${qh}`} {...qDr}>{q == null ? "–" : fmtP(q)}</div><p className="note" style={{ margin: "6px 0 0" }}>{`${fmtN(bad.length)} lost ${bad.length === 1 ? "deal has" : "deals have"} no specific reason. Under 15% is a healthy target.`}</p></section>
			<section className="panel"><h2>Lost rate by lead source</h2><p className="note">Lost or cold ÷ opportunities created, same window. Sources with at least 3 opportunities.</p>
				{sr.length ? <div className="bars">{sr.map((x, i) => <div key={i} className="bar click" {...drill(() => srDr(x))} style={{ gridTemplateColumns: "120px minmax(0,1fr) 92px" }}><span className="lab" title={String(x.k ?? "")}>{String(x.k ?? "")}</span><span className="tr"><i style={{ width: `${x.r * 100}%`, background: "var(--bad)" }}></i></span><span className="val">{`${fmtN(x.lost.length)} / ${fmtN(x.made.length)} · `}<b>{fmtP(x.r)}</b></span></div>)}</div> : <div className="empty">No source has 3+ opportunities in this time frame.</div>}</section></div>
	)
	const tbl = (
		<section className="panel" style={{ marginTop: "14px" }}><div className="cardhead"><div><h2>Lost deals <span className="tf">{fl}</span></h2><p className="note" style={{ margin: "4px 0 0" }}>Every opportunity created in the time frame that is lost or cold. Fix missing reasons in ContactPoint.</p></div><div className="cardtools"><button type="button" className="btn" {...allDr}>Full table and CSV</button></div></div>
			{lost.length ? <><div className="tw"><table><thead><tr><th className="l">Deal</th><th className="l">Lost reason</th><th className="l">Stage</th><th className="l">Status</th><th className="l">Lead source</th><th>Created</th><th>Value</th></tr></thead><tbody>{lost.slice().sort((a, b) => b.c - a.c).slice(0, 100).map((o, i) => <tr key={i}><td className="l">{cp(o)}</td><td className={`l${noReason(o.lost) ? " c-warn" : ""}`}>{String(o.lost || "(blank)")}</td><td className="l">{String(o.stage ?? "")}</td><td className="l">{String(o.status ?? "")}</td><td className="l">{String(o.src ?? "")}</td><td>{fmtDay(o.c)}</td><td>{o.v ? fmtMoney(o.v) : "–"}</td></tr>)}</tbody></table></div>{lost.length > 100 ? <p className="note" style={{ marginTop: "8px" }}>{`Showing the newest 100 of ${fmtN(lost.length)}. Use Full table and CSV for all of them.`}</p> : null}</> : <div className="empty">No lost or cold deals in this time frame.</div>}</section>
	)
	return <><div className="g21">{why}{side}</div>{tbl}</>
}
