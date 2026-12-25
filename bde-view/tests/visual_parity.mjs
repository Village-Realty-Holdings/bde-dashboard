// Renders the OLD and NEW sites with the SAME data and compares what users see, tab by tab, rep by rep.
// Both pages get /api/data and /api/comm answered from one captured snapshot (data/payload.json, data/comm.json),
// so any difference is caused by the page or its hosting (CSP, fonts, base path), not by data timing.
// 1) Capture once from the old host:  node bde-view/tests/capture_old.mjs  (writes data/payload.json and data/comm.json)
//    (These files hold deal names and pay rates: they are gitignored; delete data/ and out/ after the test.)
// 2) NEW="http://localhost:3000/" NEW_STATE=bde-view/tests/new.auth.json [REPS="A,B"] node bde-view/tests/visual_parity.mjs
//    The old host and its key come from .env (see _env.mjs). REPS defaults to five reps from the captured roster.
import { chromium } from "playwright";
import { readFileSync, mkdirSync } from "node:fs";
import { NEW_BASE, oldUrl, redact } from "./_env.mjs";
const payload = readFileSync("data/payload.json", "utf8"), comm = readFileSync("data/comm.json", "utf8");
const REPS = process.env.REPS ? process.env.REPS.split(",") : [...new Set(JSON.parse(payload).roster.map((r) => r[1]))].sort().filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 5)) === 0).slice(0, 5);
const TABS = ["month", "card", "todo", "pipe", "closing", "lost", "comm"], FRAMES = ["mtd", "lq", "ty"];
mkdirSync("out", { recursive: true });
async function snap(base, label, statePath) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, colorScheme: "light", timezoneId: "America/Denver", ...(statePath ? { storageState: statePath } : {}) });
  await ctx.route("**/api/data**", (r) => r.fulfill({ contentType: "application/json", body: payload }));
  await ctx.route("**/api/comm**", (r) => r.fulfill({ contentType: "application/json", body: comm }));
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(redact(e.message)));
  const out = {};
  for (const rep of REPS) for (const frame of FRAMES) {
    const u = new URL(base); u.searchParams.set("rep", rep);
    await page.addInitScript((f) => { try { localStorage.setItem("bde:frame", f); localStorage.removeItem("bde:fRegion"); localStorage.removeItem("bde:fShop"); } catch {} }, frame);
    await page.goto(u.toString(), { waitUntil: "networkidle" });
    await page.waitForFunction(() => { const m = document.getElementById("mastSub"); return m && m.textContent !== "Loading…"; }, null, { timeout: 30000 });
    for (const tab of TABS) {
      await page.click(`[data-tab="${tab}"]`); await page.waitForTimeout(tab === "comm" ? 1500 : 300);
      out[`${rep}|${frame}|${tab}`] = await page.evaluate(() => document.querySelector("header").innerText + "\n" + document.getElementById("view").innerText);
      if (frame === "lq") await page.screenshot({ path: `out/${label}-${rep.replace(/\W+/g, "_")}-${tab}.png`, fullPage: true });
    }
  }
  await browser.close();
  return { out, errors };
}
const a = await snap(oldUrl(), "old"), b = await snap(NEW_BASE, "new", process.env.NEW_STATE);
let bad = 0;
for (const k of Object.keys(a.out)) if (a.out[k] !== b.out[k]) { bad++; console.error("DIFF", k); }
console.log("page errors old:", a.errors, "new:", b.errors);
console.log(bad ? `FAIL: ${bad} of ${Object.keys(a.out).length} views differ (screenshots in out/)` : `PASS: all ${Object.keys(a.out).length} views identical (screenshots in out/ for a visual check)`);
process.exit(bad || b.errors.length ? 1 : 0);
