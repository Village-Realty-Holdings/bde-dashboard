import loadBdeEngine from "@/generated/bde-engine"

import { getData, sql } from "./db"
import { PARITY_SQL } from "./sql"

// Ported from parity() in the Neon Function (v1 source/index.mjs). Runs the page's own engine (inline script 0
// of bde-view/page.html, extracted at build time because Workers cannot run new Function) on a fresh payload and
// compares it with the BD Dashboard's saved pace (bd_dashboard.pace_snapshot) and with independent SQL for YTD
// signups, opportunities, time to sale and response time. Writes one row to bde_dashboard.parity_log.

/* eslint-disable @typescript-eslint/no-explicit-any -- the engine is untyped page JavaScript */
type Row = Record<string, any>

// The Neon server read every column as text; the driver here parses json columns itself.
const parsed = (value: unknown, fallback: unknown[]) =>
	value == null ? fallback : typeof value === "string" ? JSON.parse(value) : value

let parityAt = 0
export async function parity() {
	if (Date.now() - parityAt < 10 * 60 * 1000) return { skipped: "ran in the last 10 minutes" }
	parityAt = Date.now()
	const G: Row = {}
	loadBdeEngine(G, G)
	const B = G.BDE
	const md = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date())
	const [y, m, d] = md.split("-").map(Number),
		today = B.toDay(y, m - 1, d)
	const payload = JSON.parse(await getData(true))
	const E = B.createEngine(payload, today)
	const day = (s: unknown) => {
		const [a, b, c] = String(s).slice(0, 10).split("-").map(Number)
		return B.toDay(a, b - 1, c)
	}
	const snap = (
		await sql(
			`SELECT json_agg(json_build_object('shop',shop,'period',period,'ps',period_start,'pe',period_end,'signed',signed,'expected',expected,'budget',budget,'loaded',data_loaded_at)) FROM bd_dashboard.pace_snapshot WHERE snapshot_date = $1::date`,
			[md],
			{ readOnly: true },
		)
	)[0][0]
	const snaps: Row[] = parsed(snap, [])
	const bad: Row[] = [],
		tot: Row = {}
	let checks = 0
	for (const r of snaps) {
		if (!E.byShop[r.shop]) {
			bad.push({ check: "pace_snapshot", shop: r.shop, issue: "shop not in payload" })
			continue
		}
		const w = E.windowFor(day(r.ps), day(r.pe)),
			P = E.pace(r.shop, w)
		const t = (tot[r.period] ||= { signed: [0, 0], expected: [0, 0], budget: [0, 0] })
		t.signed[0] += P.signed
		t.signed[1] += r.signed
		t.expected[0] += P.expected
		t.expected[1] += Number(r.expected)
		t.budget[0] += P.budget
		t.budget[1] += r.budget
		for (const [k, mine, theirs, tol] of [
			["signed", P.signed, r.signed, 0],
			["expected", P.expected, Number(r.expected), 0.02],
			["budget", P.budget, r.budget, 0.5],
		]) {
			checks++
			if (Math.abs(mine - theirs) > tol)
				bad.push({ check: "pace_snapshot", shop: r.shop, period: r.period, metric: k, bde: Math.round(mine * 1000) / 1000, bd: theirs })
		}
	}
	const sq: Row[] = parsed((await sql(PARITY_SQL, [], { readOnly: true }))[0][0], [])
	const a = B.toDay(y, 0, 1),
		mins = E.shopsAll.map((s: string) => E.eligibleMins(E.byShop[s], a, today)),
		cap = E.responseCap(mins)
	for (const r of sq) {
		const opps = E.byShop[r.shop]
		if (!opps) continue
		const sig = E.signups(opps, a, today),
			i = E.shopsAll.indexOf(r.shop)
		const mine: Row = { sig: sig.length, opp: E.created(opps, a, today).length, tts: B.median(E.signDays(sig)), resp: E.cappedMedian(mins[i], cap) }
		for (const k of ["sig", "opp", "tts", "resp"]) {
			checks++
			const x = mine[k],
				yv = r[k] == null ? null : Number(r[k])
			if (!((x == null && yv == null) || (x != null && yv != null && Math.abs(x - yv) <= 0.01)))
				bad.push({ check: "ytd_sql", shop: r.shop, metric: k, bde: x, sql: yv })
		}
	}
	const summary = { today: md, payloadLoadedAt: payload.dataLoadedAt, snapshotLoadedAt: snaps[0]?.loaded || null, snapshotRows: snaps.length, totals: tot, ytdCap: cap }
	await sql(
		`INSERT INTO bde_dashboard.parity_log (today, checks, mismatches, summary, details) VALUES ($1::date, $2, $3, $4::jsonb, $5::jsonb)`,
		[md, checks, bad.length, JSON.stringify(summary), JSON.stringify(bad.slice(0, 300))],
	)
	return { checks, mismatches: bad.length, summary }
}
