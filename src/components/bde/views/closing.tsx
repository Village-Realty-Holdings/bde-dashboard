import { BDE } from "@/lib/bde/engine"

import { ageCol2, col, cp, dealDrill, drill, fmtDay, fmtMoney, fmtN, fmtP, lc, legend, lostCol, OUT, outcomeOf, simpleTbl, ttBtn, ttWrap, vbars, vstack } from "../lib"
import { frameLabel, render, S, type Row } from "../store"

/* ---------- Closing ---------- (v1 viewClosing, line for line) */
const TTS_B: [string, number, number][] = [["1–7 days", 1, 7], ["8–14", 8, 14], ["15–30", 15, 30], ["31–60", 31, 60], ["61–90", 61, 90], ["91–120", 91, 120], ["120+", 121, 1e9]]
const PA_B: [string, number, number, string][] = [["0–30 days", 0, 30, "#b9dcdd"], ["31–90", 31, 90, "#3a9c9f"], ["91–180", 91, 180, "#0e4f5f"], ["180+", 181, 1e9, "#cc3f55"]]
export function viewClosing() {
	const E = S.E, t = E.today, pr = E.periodFor(S.frame), fl = frameLabel(), mine = E.byShop[S.shop]
	const sigs: Row[] = E.signups(mine, pr.start, pr.asOf), timed = sigs.filter((o) => o.s > o.c), days = timed.map((o) => o.s - o.c)
	const med = BDE.median(days), raSig = sigs.filter((o) => o.ra != null && o.s >= o.ra), raMed = BDE.median(raSig.map((o) => o.s - o.ra))
	const dtsCol = col("dts", "Days to sign", (v, o) => o.s - o.c, { sv: (o) => o.s - o.c }), raCol = col("rad", "RA sent to signed", (v, o) => (o.ra != null && o.s >= o.ra ? o.s - o.ra : "–"), { sv: (o) => (o.ra != null ? o.s - o.ra : null) })
	const tb = TTS_B.map(([l, a, b]) => ({ label: l, list: timed.filter((o) => o.s - o.c >= a && o.s - o.c <= b) })).map((g) => ({ ...g, val: g.list.length }))
	const tbDr = (g: Row) => dealDrill(`Time to sign · ${g.label}, ${fl}`, "Signups in the time frame that took this many days from created to signed.", g.list, [["Signups", fmtN(g.list.length), ""], ["Share of timed signups", timed.length ? fmtP(g.list.length / timed.length) : "–", ""]], [dtsCol, raCol], "s")
	const left = sigs.length - timed.length
	const tts = (
		<section className="panel" style={{ marginBottom: "14px" }}><div className="cardhead"><div><h2>Time to sign <span className="tf">{fl}</span></h2>
			<p className="note" style={{ margin: "4px 0 0" }}><span {...drill(() => dealDrill(`Signups, ${fl}`, "Every signup in the time frame.", sigs, [["Signups", fmtN(sigs.length), ""], ["Median days to sign", med == null ? "–" : fmtN(med), `${fmtN(timed.length)} timed signups`], ["RA sent to signed, median", raMed == null ? "–" : fmtN(raMed) + " days", `${fmtN(raSig.length)} signups with an RA date`]], [dtsCol, raCol], "s"))} style={{ cursor: "pointer" }}><b>{fmtN(sigs.length)}</b>{` signups in ${lc(fl)}.`}</span> Median <b>{med == null ? "–" : fmtN(med)}</b> days. RA sent to signed median <b>{raMed == null ? "–" : fmtN(raMed)}</b>{` days. Same-day signups and integrated deals are left out of time to sign but still count as signups${left ? ` (${fmtN(left)} here)` : ""}.`}</p></div>
			<div className="cardtools">{ttBtn("tts")}</div></div>{legend([[0, "Signups", "var(--ap)"]])}
			{ttWrap("tts", vbars(tb, (v) => fmtN(v), (g) => tbDr(g)), simpleTbl(["Days to sign", "Signups", "Share"], tb.map((g, i) => <tr key={i}><td className="l" {...drill(() => tbDr(g))}>{g.label}</td><td {...drill(() => tbDr(g))}>{fmtN(g.val)}</td><td>{timed.length ? fmtP(g.val / timed.length) : "–"}</td></tr>)))}</section>
	)

	const open: Row[] = E.openDeals(S.shop)
	const paDr = (st: string, b: string, list: Row[]) => dealDrill(`${st}${b ? ", " + b : ""}`, "Open deals today by days since created. Not limited by the time frame.", list, [["Deals", fmtN(list.length), ""]], [ageCol2()], "c")
	const stRows = (BDE.OPEN_STAGES as string[]).map((st) => ({ st, list: open.filter((o) => o.stage === st) }))
	const mx = Math.max(1, ...stRows.map((r) => r.list.length))
	const pa = (
		<section className="panel" style={{ marginBottom: "14px" }}><div className="cardhead"><div><h2>Open pipeline by stage and age</h2><p className="note" style={{ margin: "4px 0 0" }}>Current open opportunities by days since created, not restricted by the time frame.</p></div><div className="cardtools">{ttBtn("pa")}</div></div>
			{legend(PA_B.map(([l, , , c]) => [0, l, c]))}
			{ttWrap("pa", <div className="hstk">{stRows.map((r) => <div key={r.st} className="r"><span className="lab" {...drill(() => paDr(r.st, "", r.list))} style={{ cursor: "pointer" }}>{r.st}</span><div className="tr" style={{ width: `${Math.max(2, (r.list.length / mx) * 100)}%` }}>{PA_B.map(([l, a, b, c]) => { const x = r.list.filter((o) => t - o.c >= a && t - o.c <= b); return x.length ? <i key={l} style={{ flex: x.length, background: c }} title={`${r.st} · ${l}: ${x.length}`} {...drill(() => paDr(r.st, l, x))}>{String(x.length)}</i> : null })}</div><span className="tot">{fmtN(r.list.length)}</span></div>)}</div>,
				simpleTbl(["Stage"].concat(PA_B.map((b) => b[0]), ["Total"]), stRows.map((r) => <tr key={r.st}><td className="l">{r.st}</td>{PA_B.map(([l, a, b]) => { const x = r.list.filter((o) => t - o.c >= a && t - o.c <= b); return <td key={l} {...drill(() => paDr(r.st, l, x))}>{fmtN(x.length)}</td> })}<td {...drill(() => paDr(r.st, "", r.list))}><b>{fmtN(r.list.length)}</b></td></tr>)))}</section>
	)

	const keys = ["sig", "out", "work", "lost", "oth"].map((k) => [k, OUT[k][0], OUT[k][1]] as [string, string, string])
	const coh: Row[] = []; for (let i = 11; i >= 0; i--) { const ms = BDE.addMonths(t, -i), me = BDE.mEnd(ms), list: Row[] = E.created(mine, ms, me), parts: Row = {}; keys.forEach(([k]) => (parts[k] = list.filter((o) => outcomeOf(o) === k))); coh.push({ ms, label: new Date(ms * 864e5).toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }), list, parts }) }
	const cohDr = (c: Row, k: string, l: string) => dealDrill(`${c.label} opportunities · ${l}`, "Opportunities created in this month, by where they stand today.", c.parts[k], [[l, fmtN(c.parts[k].length), `of ${fmtN(c.list.length)} created`]], [lostCol], "c")
	const cohort = (
		<section className="panel" style={{ marginBottom: "14px" }}><div className="cardhead"><div><h2>Where each month&apos;s opportunities stand today</h2><p className="note" style={{ margin: "4px 0 0" }}>The last 12 creation months, by current status. Recent months haven&apos;t settled yet, so they show more deals still being worked. Click a segment for the deals.</p></div><div className="cardtools">{ttBtn("coh")}</div></div>
			{legend(keys)}
			{ttWrap("coh", vstack(coh, keys, cohDr), simpleTbl(["Created"].concat(keys.map((k) => k[1]), ["Total"]), coh.map((c, i) => <tr key={i}><td className="l">{c.label}</td>{keys.map(([k, l]) => <td key={k} {...drill(() => cohDr(c, k, l))}>{fmtN(c.parts[k].length)}</td>)}<td {...drill(() => dealDrill(`${c.label} opportunities`, "Every opportunity created this month.", c.list, [], [lostCol], "c"))}><b>{fmtN(c.list.length)}</b></td></tr>)))}</section>
	)

	const ag = E.activeAgreements(S.shop), stale = !!S.showStale, list: Row[] = (stale ? ag.active.concat(ag.stale) : ag.active).slice().sort((a: Row, b: Row) => a.age - b.age)
	const agt = (
		<section className="panel"><div className="cardhead"><div><h2>{`Agreements out: ${fmtN(ag.active.length)} active`}</h2><p className="note" style={{ margin: "4px 0 0" }}>{`Current open Rental Agreement Sent deals, newest first. ${fmtN(ag.stale.length)} more have sat over 60 days. * No RA date: age is counted from created.`}</p></div>
			<div className="cardtools"><button type="button" className="btn" data-stale="1" aria-pressed={stale} onClick={() => { if (!S.E) return; S.showStale = !S.showStale; render() }}>{stale ? "Hide stale" : "Show stale"}</button><button type="button" className="btn" {...drill(() => dealDrill("Agreements out", "Open Rental Agreement Sent deals.", list, [["Active", fmtN(ag.active.length), "Sent in the last 60 days"], ["Stale", fmtN(ag.stale.length), "Over 60 days"]], [col("age", "Days out", (v) => v)], "age"))}>Full table and CSV</button></div></div>
			{list.length ? <div className="tw"><table><thead><tr><th className="l">Opportunity</th><th className="l">Source</th><th>RA sent</th><th>Days out</th><th>Value</th></tr></thead><tbody>{list.map((o, i) => <tr key={i} className={o.age > 60 ? "dim" : undefined}><td className="l">{cp(o)}</td><td className="l">{String(o.src ?? "")}</td><td>{o.ra != null ? fmtDay(o.ra) : fmtDay(o.c) + " *"}</td><td>{fmtN(o.age)}</td><td>{o.v ? fmtMoney(o.v) : "–"}</td></tr>)}</tbody></table></div> : <div className="empty">No agreements out right now.</div>}</section>
	)
	return <>{tts}{pa}{cohort}{agt}</>
}
