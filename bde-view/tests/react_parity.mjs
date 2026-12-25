// Compares the v1 page (fixtures/v1-page.html, byte for byte) with the React port (/) on the SAME origin and the SAME data.
// The app no longer serves v1: the harness answers <BASE>legacy with the fixture and v1's original headers (including its
// inline-script hash CSP), so both pages share the origin, localStorage and the API intercepts.
// Both pages get /api/data and /api/comm answered from one captured snapshot (data/payload.json, data/comm.json),
// so any difference comes from the port, not from data timing.
// Run from bde-view/tests against a signed-in session or an ungated local copy that is never committed:
//   BASE="http://localhost:3000/" [STATE=new.auth.json] [REPS="A,B"] [FRAMES="mtd,lq,ty"] [TABS="month,pipe"] [QUICK=1] node react_parity.mjs
// Checks, per rep × frame × tab × viewport × colour scheme:
//   - DOM: tags, attributes, inline styles, form values and text (whitespace-only text nodes and data-drill ids ignored)
//   - visible text (innerText of the header and the view), exactly
//   - pixels: full-page screenshots must match exactly (any differing pixel is reported with its count)
// and for a sample of drill dialogs: dialog DOM, pixels and the downloaded CSV bytes.
// data/ and out/ hold deal and pay data: they are gitignored; delete both after the run.
import { chromium } from "playwright";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3000/";
const payload = readFileSync("data/payload.json", "utf8"), comm = readFileSync("data/comm.json", "utf8");
const V1 = readFileSync(new URL("fixtures/v1-page.html", import.meta.url));
if (createHash("md5").update(V1).digest("hex") !== "60d569289b0544c5937c6b0d5861cd9d") throw new Error("fixtures/v1-page.html is not the v1 page");
// v1's response headers (handoff section 4.2): the CSP allows exactly the page's three inline scripts.
const V1_HEADERS = {
	"content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-robots-tag": "noindex", "referrer-policy": "no-referrer",
	"content-security-policy": [`script-src 'self' ${[...V1.toString("utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1], "utf8").digest("base64")}'`).join(" ")}`, "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src https://fonts.gstatic.com", "connect-src 'self'", "img-src 'self' data:"].join("; "),
};
const LEGACY_PATH = new URL("legacy", BASE).pathname;
const serveV1 = (ctx) => ctx.route((u) => u.pathname === LEGACY_PATH, (r) => r.fulfill({ status: 200, headers: V1_HEADERS, body: V1 }));
const REPS = process.env.REPS ? process.env.REPS.split(",") : [...new Set(JSON.parse(payload).roster.map((r) => r[1]))].sort().filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 5)) === 0).slice(0, 5);
const TABS = (process.env.TABS || "month,card,todo,pipe,closing,lost,comm").split(",");
const FRAMES = (process.env.FRAMES || "mtd,lq,ty").split(",");
const VIEWPORTS = { desktop: { width: 1440, height: 1000 }, phone: { width: 390, height: 844 } };
const QUICK = !!process.env.QUICK;
mkdirSync("out", { recursive: true });

const results = { pass: 0, fail: 0, failures: [] };
const fail = (key, what, detail) => { results.fail++; results.failures.push({ key, what, detail }); console.log(`FAIL ${key} ${what}${detail ? ": " + detail : ""}`); };

// Serialises the DOM under `sel` into a stable, comparable form.
function domOf(sel) {
	const out = [];
	const walk = (n, d) => {
		if (n.nodeType === 3) { const t = n.data.replace(/\s+/g, " "); if (t.trim()) out.push(d + "#" + t.trim()); return; }
		if (n.nodeType !== 1) return;
		const at = [...n.attributes].filter((a) => a.name !== "style" && a.name !== "value" && a.name !== "selected").map((a) => a.name === "data-drill" ? "data-drill" : `${a.name}=${a.value}`).sort();
		if (n.style && n.style.cssText) at.push("style=" + n.style.cssText);
		if ("value" in n && (n.tagName === "INPUT" || n.tagName === "SELECT" || n.tagName === "TEXTAREA")) at.push("value=" + n.value);
		out.push(d + "<" + n.tagName.toLowerCase() + " " + at.join(" "));
		if (n.hidden) return;
		// merge adjacent text so JSX node splitting does not matter
		let buf = "";
		const flush = () => { const t = buf.replace(/\s+/g, " ").trim(); if (t) out.push(d + " #" + t); buf = ""; };
		for (const c of n.childNodes) { if (c.nodeType === 3) buf += c.data; else { flush(); walk(c, d + " "); } }
		flush();
	};
	// "body" means v1's four top-level regions; Next adds its own hidden nodes, scripts and route announcer to <body>.
	for (const s of sel === "body" ? ["header.mast", ".filters", "main", "#dr"] : [sel]) { const r = document.querySelector(s); out.push(r ? "@" + s : "@missing " + s); if (r) walk(r, ""); }
	return out.join("\n");
}

async function settle(page) {
	await page.waitForFunction(() => { const m = document.getElementById("mastSub"); const v = document.getElementById("view"); return m && v && m.textContent !== "Loading…" && !v.querySelector(".loading, .thinking"); }, null, { timeout: 30000 });
	let last = "", same = 0;
	for (let i = 0; i < 60 && same < 3; i++) { const h = await page.evaluate(() => document.body.innerHTML.length + ":" + document.getElementById("view").innerHTML); if (h === last) same++; else { same = 0; last = h; } await page.waitForTimeout(150); }
	await page.evaluate(() => document.fonts.ready);
}

// Chromium keeps tiles painted earlier, so anti-aliased edges can depend on paint history (legacy differs from
// itself this way). Resizing by one pixel and back forces a fresh paint of the whole page before every screenshot.
async function repaint(p) {
	const vp = p.viewportSize();
	await p.setViewportSize({ width: vp.width + 1, height: vp.height }); await p.waitForTimeout(50);
	await p.setViewportSize(vp); await p.waitForTimeout(100);
}

async function pixels(a, b, name) {
	const [A, B] = await Promise.all([a, b].map((x) => sharp(x).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
	if (A.info.width !== B.info.width || A.info.height !== B.info.height) return `size ${A.info.width}x${A.info.height} vs ${B.info.width}x${B.info.height}`;
	let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const w = A.info.width;
	for (let i = 0; i < A.data.length; i += 4) if (A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2]) { n++; const p = i / 4, x = p % w, y = (p - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
	if (n && name) { writeFileSync(`out/${name}.legacy.png`, a); writeFileSync(`out/${name}.react.png`, b); }
	return n ? `${n} pixels differ in box (${x0},${y0})-(${x1},${y1})` : "";
}

async function context(browser, vp, scheme) {
	const ctx = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1, colorScheme: scheme, reducedMotion: "reduce", timezoneId: "America/Denver", acceptDownloads: true, ...(process.env.STATE ? { storageState: process.env.STATE } : {}) });
	await ctx.route("**/api/data**", (r) => r.fulfill({ contentType: "application/json", body: payload }));
	await ctx.route("**/api/comm**", (r) => r.fulfill({ contentType: "application/json", body: comm }));
	await serveV1(ctx);
	return ctx;
}

async function open(ctx, path, rep, frame, tab) {
	const page = await ctx.newPage(), errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
	await page.addInitScript((f) => { try { localStorage.clear(); localStorage.setItem("bde:frame", f); } catch {} }, frame);
	const u = new URL(path, BASE); u.searchParams.set("rep", rep); u.searchParams.set("tab", tab);
	await page.goto(u.toString(), { waitUntil: "networkidle" });
	await settle(page);
	return { page, errors };
}

async function compareState(browser, vp, scheme, rep, frame, tab, withDialogs) {
	const key = `${rep}|${frame}|${tab}|${vp}|${scheme}`;
	const ctx = await context(browser, vp, scheme);
	const L = await open(ctx, "legacy", rep, frame, tab), R = await open(ctx, "./", rep, frame, tab);
	let ok = true;
	for (const [p, name] of [[L, "legacy"], [R, "react"]]) if (p.errors.length) { ok = false; fail(key, `${name} errors`, p.errors.slice(0, 3).join(" | ")); }
	const [ld, rd] = await Promise.all([L.page.evaluate(domOf, "body"), R.page.evaluate(domOf, "body")]);
	if (ld !== rd) { ok = false; const a = ld.split("\n"), b = rd.split("\n"); let i = 0; while (i < a.length && a[i] === b[i]) i++; fail(key, "DOM", `line ${i}: legacy «${(a[i] || "").slice(0, 160)}» react «${(b[i] || "").slice(0, 160)}»`); writeFileSync(`out/${key.replace(/\W+/g, "_")}.dom.txt`, ld + "\n=====\n" + rd); }
	const txt = (p) => p.evaluate(() => document.querySelector("header").innerText + "\n" + document.querySelector(".filters").innerText + "\n" + document.querySelector("main").innerText);
	if ((await txt(L.page)) !== (await txt(R.page))) { ok = false; fail(key, "text"); }
	const shot = async (p) => (await repaint(p), p.screenshot({ fullPage: true, animations: "disabled", caret: "hide" }));
	let px = await pixels(await shot(L.page), await shot(R.page), key.replace(/\W+/g, "_"));
	// Chromium's glyph rasterisation occasionally flips between two anti-aliasing results for the same page (the
	// legacy page differs from itself across loads the same way). Re-load both pages up to twice; the threshold stays 0.
	for (let t = 0; px && t < 2; t++) {
		const L2 = await open(ctx, "legacy", rep, frame, tab), R2 = await open(ctx, "./", rep, frame, tab);
		const again = await pixels(await shot(L2.page), await shot(R2.page), key.replace(/\W+/g, "_"));
		await L2.page.close(); await R2.page.close();
		results.retried = (results.retried || 0) + 1;
		if (!again) { console.log(`note ${key}: pixel mismatch (${px}) cleared on reload ${t + 1}`); px = ""; } else px = again;
	}
	if (px) { ok = false; fail(key, "pixels", px); }
	const reload = async () => [(await open(ctx, "legacy", rep, frame, tab)).page, (await open(ctx, "./", rep, frame, tab)).page];
	if (withDialogs) ok = (await compareDialogs(key, L.page, R.page, reload)) && ok;
	await ctx.close();
	if (ok) results.pass++;
}

async function compareDialogs(key, lp, rp, reload) {
	let ok = true;
	const n = Math.min(await lp.locator("#view [data-drill]:visible").count(), QUICK ? 3 : 8);
	if (n !== Math.min(await rp.locator("#view [data-drill]:visible").count(), QUICK ? 3 : 8)) { fail(key, "drill count"); return false; }
	const total = await lp.locator("#view [data-drill]:visible").count();
	for (let k = 0; k < n; k++) {
		const i = Math.floor((k * total) / n), dk = `${key}|drill${i}`;
		try {
		for (const p of [lp, rp]) { await p.locator("#view [data-drill]:visible").nth(i).evaluate((el) => el.click()); await p.waitForTimeout(150); }
		const [lh, rh] = await Promise.all([lp.evaluate(domOf, "#dr"), rp.evaluate(domOf, "#dr")]);
		if (lh !== rh) { ok = false; fail(dk, "dialog DOM"); }
		const open = await lp.evaluate(() => !document.getElementById("dr").hidden);
		if (open) {
			const dshot = async (p) => (await repaint(p), p.screenshot({ animations: "disabled", caret: "hide" }));
			let px = await pixels(await dshot(lp), await dshot(rp));
			for (let t = 0; px && t < 2; t++) { // same raster-noise reload as for full pages; threshold stays 0
				const [l2, r2] = await reload();
				for (const p of [l2, r2]) { await p.locator("#view [data-drill]:visible").nth(i).evaluate((el) => el.click()); await p.waitForTimeout(150); }
				const again = await pixels(await dshot(l2), await dshot(r2)); await l2.close(); await r2.close();
				results.retried = (results.retried || 0) + 1;
				if (!again) { console.log(`note ${dk}: dialog pixel mismatch (${px}) cleared on reload ${t + 1}`); px = ""; } else px = again;
			}
			if (px) { ok = false; fail(dk, "dialog pixels", px); }
			const csv = async (p) => { const [d] = await Promise.all([p.waitForEvent("download"), p.click("#drCsv")]); return { name: d.suggestedFilename(), body: readFileSync(await d.path()) }; };
			const [lv, rv] = [await lp.isVisible("#drCsv"), await rp.isVisible("#drCsv")];
			if (lv !== rv) { ok = false; fail(dk, "CSV button visibility"); }
			const [lc, rc] = lv && rv ? [await csv(lp), await csv(rp)] : [{ name: "", body: Buffer.alloc(0) }, { name: "", body: Buffer.alloc(0) }];
			if (lc.name !== rc.name || !lc.body.equals(rc.body)) { ok = false; fail(dk, "CSV bytes", `${lc.name} ${lc.body.length}B vs ${rc.name} ${rc.body.length}B`); }
			// sort by the first header and search, then compare again
			if (lv) for (const p of [lp, rp]) { const th = p.locator("#drTbl th").first(); if (await th.count()) await th.click(); await p.fill("#drSearch", "a"); await p.waitForTimeout(100); }
			const [ls, rs] = await Promise.all([lp.evaluate(domOf, "#dr"), rp.evaluate(domOf, "#dr")]);
			if (ls !== rs) { ok = false; fail(dk, "dialog DOM after sort+search"); }
			for (const p of [lp, rp]) { await p.keyboard.press("Escape"); await p.waitForTimeout(100); }
		}
		} catch (e) { ok = false; fail(dk, "dialog error", String(e.message).split("\n")[0]); for (const p of [lp, rp]) await p.keyboard.press("Escape").catch(() => {}); }
	}
	return ok;
}

// Shell interactions: the same steps on both pages, comparing DOM, localStorage and URL after each step.
async function compareInteractions(browser) {
	const ctx = await context(browser, "desktop", "light");
	const shopCode = JSON.parse(payload).shops[0].shop;
	const pages = [await open(ctx, "legacy", REPS[0], FRAMES[0], "month"), await open(ctx, "./", REPS[0], FRAMES[0], "month")];
	const state = (p) => p.evaluate(() => JSON.stringify({ ls: Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]), q: location.search, active: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }));
	const check = async (name) => {
		const key = `interact|${name}`;
		const [ld, rd] = await Promise.all(pages.map((x) => x.page.evaluate(domOf, "body")));
		const [ls, rs] = await Promise.all(pages.map((x) => state(x.page)));
		let ok = true;
		if (ld !== rd) { ok = false; const a = ld.split("\n"), b = rd.split("\n"); let i = 0; while (i < a.length && a[i] === b[i]) i++; fail(key, "DOM", `line ${i}: legacy «${(a[i] || "").slice(0, 160)}» react «${(b[i] || "").slice(0, 160)}»`); }
		if (ls !== rs) { ok = false; fail(key, "state", `legacy ${ls.replace(/"ls":\[.*?\]\],?/, "ls…,").slice(0, 200)} react ${rs.replace(/"ls":\[.*?\]\],?/, "ls…,").slice(0, 200)}${JSON.parse(ls).ls.join() === JSON.parse(rs).ls.join() ? " (localStorage same)" : " (localStorage differs)"}`); }
		if (ok) results.pass++;
	};
	const both = async (fn) => { for (const x of pages) { await fn(x.page); await x.page.waitForTimeout(250); } };
	await both((p) => p.click("#shopBtn")); await check("picker open");
	await both((p) => p.fill("#shopQ", "a")); await check("picker search");
	await both(async (p) => { await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); }); await check("picker arrows");
	await both((p) => p.keyboard.press("Enter")); await check("picker pick");
	await both((p) => p.click("#shopBtn")); await both((p) => p.keyboard.press("Escape")); await check("picker escape");
	await both((p) => p.selectOption("#fRegion", { index: 1 })); await check("region filter");
	await both((p) => p.selectOption("#fShop", { index: 1 })); await check("shop filter");
	await both((p) => p.selectOption("#fRegion", { index: 0 })); await check("region reset");
	await both((p) => p.selectOption("#fShop", { index: 0 })); await check("shop reset");
	const nf = await pages[0].page.locator("#frames button").count();
	for (let i = 0; i < nf; i++) { await both((p) => p.locator("#frames button").nth(i).click()); await check(`frame ${i}`); }
	for (const t of TABS) { await both((p) => p.click(`[data-tab="${t}"]`)); await both((p) => settle(p)); await check(`tab ${t}`); }
	await both((p) => p.click("#refreshBtn")); await both((p) => settle(p)); await check("refresh");
	for (const x of pages) await x.page.close();
	// ?shop= picks the rep who owns that shop today
	const S1 = [], u = (path) => { const x = new URL(path, BASE); x.searchParams.set("shop", shopCode); return x.toString(); };
	for (const path of ["legacy", "./"]) { const p = await ctx.newPage(); await p.goto(u(path), { waitUntil: "networkidle" }); await settle(p); S1.push(p); }
	pages.splice(0, 2, { page: S1[0] }, { page: S1[1] }); await check("shop param");
	for (const x of pages) await x.page.close();
	await ctx.close();
	// data error: the API answers 503 like the server does when the database is unreachable
	const ectx = await browser.newContext({ viewport: VIEWPORTS.desktop, deviceScaleFactor: 1, reducedMotion: "reduce", timezoneId: "America/Denver", ...(process.env.STATE ? { storageState: process.env.STATE } : {}) });
	await serveV1(ectx);
	await ectx.route("**/api/data**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Database unavailable", detail: "test" }) }));
	const E = [];
	for (const path of ["legacy", "./"]) { const p = await ectx.newPage(); await p.goto(new URL(path, BASE).toString(), { waitUntil: "networkidle" }); await p.waitForTimeout(800); E.push(p); }
	pages.splice(0, 2, { page: E[0] }, { page: E[1] }); await check("data error");
	await ectx.close();
}

const browser = await chromium.launch();
console.log(`reps=${REPS.length} frames=${FRAMES.join(",")} tabs=${TABS.length}`);
for (const rep of REPS) for (const frame of FRAMES) for (const tab of TABS) {
	await compareState(browser, "desktop", "light", rep, frame, tab, rep === REPS[0] && frame === FRAMES[0]);
}
if (!QUICK) for (const vp of ["desktop", "phone"]) for (const scheme of ["light", "dark"]) {
	if (vp === "desktop" && scheme === "light") continue;
	for (const tab of TABS) await compareState(browser, vp, scheme, REPS[1 % REPS.length], FRAMES[0], tab, vp === "phone" && scheme === "dark");
}
if (!process.env.NO_INTERACT) await compareInteractions(browser);
await browser.close();
writeFileSync("out/react_parity.json", JSON.stringify(results, null, 1));
console.log(`\n${results.pass} states identical, ${results.fail} failures, ${results.retried || 0} pixel reloads`);
process.exit(results.fail ? 1 : 0);
