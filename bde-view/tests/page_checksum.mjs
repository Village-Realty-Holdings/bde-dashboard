// Proves the page users get is byte-identical to bde-view/page.html.
// Usage: node bde-view/tests/page_checksum.mjs [<url-of-new-site>]  [--cookie "name=value"]  [--state new.auth.json]  [--header "Name: value"]
// Without a URL it only checks the repo copy. --state reads the cookie from save_auth_state.mjs.
// Expected md5 of source/page.html: 60d569289b0544c5937c6b0d5861cd9d (195,321 characters, UTF-8).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const EXPECTED = "60d569289b0544c5937c6b0d5861cd9d";
const args = process.argv.slice(2), url = args[0], headers = {};
for (let i = 1; i < args.length; i += 2) {
  if (args[i] === "--cookie") headers.cookie = args[i + 1];
  if (args[i] === "--state") { const host = new URL(url).hostname; headers.cookie = JSON.parse(readFileSync(args[i + 1], "utf8")).cookies.filter((c) => host.endsWith(c.domain.replace(/^\./, ""))).map((c) => `${c.name}=${c.value}`).join("; "); }
  if (args[i] === "--header") { const [k, ...v] = args[i + 1].split(":"); headers[k.trim()] = v.join(":").trim(); }
}
const md5 = (s) => createHash("md5").update(s, "utf8").digest("hex");
const local = readFileSync(new URL("../page.html", import.meta.url), "utf8");
console.log("bde-view/page.html md5", md5(local), local.length, "chars");
if (md5(local) !== EXPECTED) { console.error(`FAIL: bde-view/page.html md5 is not ${EXPECTED}`); process.exit(1); }
if (!url) console.log("PASS: bde-view/page.html is the expected file");
if (url) {
  const r = await fetch(url, { headers, redirect: "manual" });
  const body = await r.text();
  console.log("served", r.status, r.headers.get("content-type"), md5(body), body.length, "chars");
  if (md5(body) !== md5(local)) { console.error("FAIL: served page differs from bde-view/page.html"); process.exit(1); }
  console.log("PASS: served page is byte-identical");
}
