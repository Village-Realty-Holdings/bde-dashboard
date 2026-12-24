// Captures data/payload.json and data/comm.json from the OLD host for visual_parity.mjs.
// Usage (from the repo root): node bde-view/tests/capture_old.mjs
// These files hold deal names and pay rates: they are gitignored; delete data/ after the test.
import { mkdirSync, writeFileSync } from "node:fs";
import { oldLabel, oldUrl, redact } from "./_env.mjs";
mkdirSync("data", { recursive: true });
for (const [path, file] of [["/api/data", "payload.json"], ["/api/comm", "comm.json"]]) {
  const u = new URL(oldUrl()); u.pathname = path;
  const r = await fetch(u);
  if (!r.ok) throw new Error(redact(`${oldLabel}${path}: ${r.status}`));
  writeFileSync(`data/${file}`, await r.text());
  console.log(`data/${file} from ${oldLabel}${path}`);
}
