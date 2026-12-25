/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: payload rows are positional arrays */
import { BDE } from "@/lib/bde/engine"

import type { Row } from "./store"

/* ---------- rep view: every number is one rep's (2026 BDE roster) ----------
   A deal belongs to the shop's primary BDE for the month it was signed; open deals belong to today's
   primary BDE; everything else to the month it was created. Budget follows the same roster months.
   Ported line for line from the v1 page (bde-view/tests/fixtures/v1-page.html, script 2). */
export const ymIdx = (ym: any) => +String(ym).slice(0, 4) * 12 + (+String(ym).slice(5, 7) - 1)
export const dayYm = (n: number) => { const [y, m] = BDE.ymd(n); return y * 12 + m }
export function rosterIdx(raw: Row) {
	const by: Record<string, Row[]> = {}
	for (const [shop, rep, label, guess, conf, f, t] of raw.roster || []) (by[shop] ||= []).push({ rep, label, guess, conf, f: ymIdx(f), t: ymIdx(t) })
	for (const k in by) by[k].sort((a, b) => a.f - b.f)
	const exact = (shop: string, m: number) => (by[shop] || []).find((x) => m >= x.f && m <= x.t) || null
	const at = (shop: string, m: number) => { const runs = by[shop]; if (!runs || !runs.length) return null; const e = exact(shop, m); if (e) return e; let p = null; for (const x of runs) if (x.t < m) p = x; return p || runs.find((x) => x.f > m) || null }
	return { by, exact, at }
}
export type Roster = ReturnType<typeof rosterIdx>
export function ownerDay(r: any[], today: number) {
	if (r[6] != null) return r[6]
	if (r[3] === "Rental Agreement Signed" && r[17] != null) return r[17]
	if (r[4] === "open" && BDE.OPEN_STAGES.includes(r[3])) return today
	return r[5]
}
export function repPayload(raw: Row, fRegion: string, fShop: string) {
	const R = rosterIdx(raw), today = BDE.localToday(), dim: Row = Object.fromEntries((raw.shops || []).map((s: Row) => [s.shop, s]))
	const okShop = (s: string) => !!dim[s] && (!fShop || s === fShop) && (!fRegion || dim[s].region === fRegion)
	const repOf = (shop: string, day: number) => { const x = R.at(shop, dayYm(day)); return x ? x.rep : null }
	const home = new Map(), info: Record<string, Set<string>> = {}, touch = (rep: string, shop: string) => (info[rep] ||= new Set()).add(shop)
	const rows = []
	for (const r of raw.rows || []) { if (!okShop(r[1])) continue; const rep = repOf(r[1], ownerDay(r, today)); if (!rep) continue; const x = r.slice(); x[1] = rep; rows.push(x); home.set(r[0], r[1]) }
	const bud = new Map()
	for (const [shop, ym, u] of raw.budget || []) { if (!okShop(shop)) continue; const x = R.at(shop, ymIdx(ym)); if (!x) continue; const k = JSON.stringify([x.rep, ym]); bud.set(k, (bud.get(k) || 0) + (Number(u) || 0)) }
	for (const [shop, runs] of Object.entries(R.by)) if (okShop(shop)) for (const x of runs) touch(x.rep, shop)
	const remap = (list: any[], si: number, di: number) => (list || []).filter((x) => okShop(x[si])).map((x) => { const rep = repOf(x[si], x[di]); if (!rep) return null; const y = x.slice(); y[si] = rep; return y }).filter(Boolean)
	const nowM = dayYm(today)
	const shops = Object.entries(info).map(([rep, set]) => {
		const codes = [...set].sort(), d = codes.map((c) => dim[c])
		const cur = d.filter((x) => (R.exact(x.shop, nowM) || {}).rep === rep), lead = cur[0] || d[d.length - 1] || {}
		return { shop: rep, shop_name: rep, codes, current: cur.map((x) => x.shop), names: d.map((x) => `${x.shop_name || x.shop} (${x.shop})`),
			region: [...new Set(d.map((x) => x.region).filter(Boolean))].join(", "), bdm: lead.bdm, rvp: lead.rvp, geography: lead.geography }
	}).sort((a, b) => a.shop.localeCompare(b.shop))
	return { ...raw, rows, shops, budget: [...bud].map(([k, v]) => [...JSON.parse(k), v]), notfit: remap(raw.notfit, 0, 1), rproj: remap(raw.rproj, 1, 2), calls: remap(raw.calls, 0, 1), __home: home, __R: R }
}
