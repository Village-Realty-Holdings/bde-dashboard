// Opens a browser on the new site so you can sign in yourself, then saves the session for the parity tests.
// Usage: NEW="http://localhost:3000/" node bde-view/tests/save_auth_state.mjs bde-view/tests/new.auth.json
// The file holds a live session cookie: it is gitignored (*.auth.json). Delete it when you are done.
import { chromium } from "playwright";
import { NEW_BASE } from "./_env.mjs";
const out = process.argv[2] || new URL("./new.auth.json", import.meta.url).pathname;
const browser = await chromium.launch({ headless: false });
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(NEW_BASE);
console.log("Sign in in the browser window. Waiting for the BDE View to load (10 minutes max)...");
// The BDE View (v1 or React) has loaded once the header shows the rep instead of "Loading…".
await page.waitForFunction(() => { const m = document.getElementById("mastSub"); return m && m.textContent !== "Loading…"; }, null, { timeout: 600000 });
await ctx.storageState({ path: out });
await browser.close();
console.log(`Saved the session to ${out}`);
