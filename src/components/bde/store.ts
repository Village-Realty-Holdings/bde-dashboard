/* eslint-disable @typescript-eslint/no-explicit-any -- ported v1 page code: S, rows and models are the engine's dynamic shapes */
import { useSyncExternalStore } from "react"

import { BDE } from "@/lib/bde/engine"

// Client state for BDE View, ported from the v1 page (bde-view/tests/fixtures/v1-page.html, script 2). The v1 code keeps one mutable
// object S and redraws from it; the React port keeps the same object so every rule stays line for line.
// render() is v1's render(): it remounts the current view (v1 replaced #view's innerHTML). update() is a lighter redraw
// for the parts v1 patched in place (deals table, drill dialog, rep picker, data-table toggles).
export type Row = Record<string, any>

export const S: Row = {
	tab: "month",
	frame: "mtd",
	shop: null,
	fRegion: null,
	fShop: null,
	raw: null,
	comm: null,
	commErr: null,
	E: null,
	payload: null,
	// What v1 wrote straight into #view outside render(): the first "Loading…", "Refreshing…" or a load error.
	viewMsg: { cls: "loading", text: "Loading your numbers…" } as { cls: string; text: string } | null,
	shell: null as null | { shopName: string; mastSub: string; tab: string; frame: string; fixed: boolean; foot: string },
	filtersDrawn: false,
	shopBtnDrawn: false,
	renderN: 0,
	tt: {} as Record<string, boolean>,
	afterRender: [] as (() => void)[],
	DR: null as Row | null,
	drLast: null as Row | null,
	drOpenN: 0,
	shopOpen: false,
	shopQ: "",
	shopAct: 0,
	shopMatches: [] as Row[],
}

export const qs = () => new URLSearchParams(typeof location === "undefined" ? "" : location.search)
export const KEY = () => qs().get("k") || ""
export const TABS: [string, string][] = [["month", "Summary"], ["card", "BD scorecard"], ["todo", "To-do"], ["pipe", "Active pipeline"], ["closing", "Signed"], ["lost", "Lost deals"], ["comm", "Commission"]]
export const store = {
	get(k: string) { try { return localStorage.getItem("bde:" + k) } catch { return null } },
	set(k: string, v: any) { try { localStorage.setItem("bde:" + k, v) } catch {} },
}

let version = 0
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export function update() { version++; for (const l of listeners) l() }
export const useBde = () => useSyncExternalStore(subscribe, () => version, () => 0)

const fmtT = (x: any) => (x ? new Date(x).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "–")
let commLoader: () => void = () => {}
export const setCommLoader = (f: () => void) => { commLoader = f }

export function render() {
	const E = S.E, sh = E.D.shops.find((s: Row) => s.shop === S.shop) || {}
	S.shell = {
		shopName: S.shop || "No reps match",
		mastSub: [(sh.current && sh.current.length ? sh.current : sh.codes || []).join(", "), sh.region, sh.bdm ? "BDM " + sh.bdm : "", sh.rvp ? "RVP " + sh.rvp : "", "ContactPoint data as of " + fmtT(S.payload.dataLoadedAt)].filter(Boolean).join(" · "),
		tab: S.tab,
		frame: S.frame,
		fixed: S.tab === "card" || S.tab === "todo" || S.tab === "pipe",
		foot: `Speed to lead refreshed ${fmtT(S.payload.touchRefreshedAt)}. Every number follows the BD Dashboard's rules, and ranks are among all ${E.shopsAll.length} reps. Each deal belongs to the shop's primary BDE for that month (2026 BDE roster).`,
	}
	S.viewMsg = null
	S.tt = {}
	if (S.shop && S.tab === "comm" && !S.comm && !S.commErr) commLoader()
	S.renderN++
	update()
}

export const frameLabel = (k: string = S.frame) => (BDE.FRAMES as any[]).find((f) => f[0] === k)[1]
