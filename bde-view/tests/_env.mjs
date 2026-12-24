// Shared helper for the parity tests: the old Neon host and the new host, without ever printing the access key.
// Reads .env from the repo root: BDEVIEW_ACCESS_KEY (the old site's key; never put it on the command line) and,
// optionally, BDEVIEW_URL to point at a different old host.
import { existsSync, readFileSync } from "node:fs";
const envFile = new URL("../../.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const OLD_BASE = process.env.BDEVIEW_URL || "https://br-morning-union-b5yznxmz-bdeview.compute.c-7.us-east-2.aws.neon.tech/";
export const NEW_BASE = process.env.NEW || "http://localhost:3000/";

// The old host's URL with ?k=<key>. Pass it to fetch/goto only; print oldLabel instead.
export function oldUrl() {
  const key = process.env.BDEVIEW_ACCESS_KEY;
  if (!key) throw new Error("BDEVIEW_ACCESS_KEY is not set in .env");
  const u = new URL(OLD_BASE); u.searchParams.set("k", key); return u.toString();
}
export const oldLabel = new URL(OLD_BASE).origin;
export const redact = (s) => { const key = process.env.BDEVIEW_ACCESS_KEY; return key ? String(s).split(key).join("<key>").split(encodeURIComponent(key)).join("<key>") : String(s); };

// Cookie header for the new host: NEW_COOKIE, or the cookies in a Playwright storage state (NEW_STATE,
// written by save_auth_state.mjs after you sign in yourself).
export function newCookie() {
  if (process.env.NEW_COOKIE) return process.env.NEW_COOKIE;
  const path = process.env.NEW_STATE;
  if (!path) return "";
  const host = new URL(NEW_BASE).hostname;
  return JSON.parse(readFileSync(path, "utf8")).cookies.filter((c) => host === c.domain.replace(/^\./, "") || host.endsWith(c.domain)).map((c) => `${c.name}=${c.value}`).join("; ");
}

// Errors (for example a failed page.goto) can include the old URL with its key: print them redacted.
for (const event of ["uncaughtException", "unhandledRejection"]) {
  process.on(event, (e) => { console.error(redact(e?.stack || e)); process.exit(1); });
}
