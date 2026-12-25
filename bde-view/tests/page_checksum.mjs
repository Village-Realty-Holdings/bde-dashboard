// Proves the v1 reference page is the expected, unmodified file. The React page and its tests
// (engine_equivalence.mjs, react_parity.mjs) use it as the baseline; it is not served by the app.
// Usage: node bde-view/tests/page_checksum.mjs
// Expected md5: 60d569289b0544c5937c6b0d5861cd9d (195,321 characters, UTF-8).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const EXPECTED = "60d569289b0544c5937c6b0d5861cd9d";
const local = readFileSync(new URL("fixtures/v1-page.html", import.meta.url), "utf8");
const md5 = createHash("md5").update(local, "utf8").digest("hex");
console.log("bde-view/tests/fixtures/v1-page.html md5", md5, local.length, "chars");
if (md5 !== EXPECTED) { console.error(`FAIL: bde-view/tests/fixtures/v1-page.html md5 is not ${EXPECTED}`); process.exit(1); }
console.log("PASS: bde-view/tests/fixtures/v1-page.html is the expected file");
