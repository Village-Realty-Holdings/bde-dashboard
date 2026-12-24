// Worker entry: OpenNext's generated fetch handler plus the daily BDE View parity check
// (https://opennext.js.org/cloudflare/howtos/custom-worker). The cron (35 14 * * * UTC) is in wrangler.jsonc.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore `.open-next/worker.js` is generated at build time
import { default as handler } from "./.open-next/worker.js";

type Env = CloudflareEnv & { PARITY_SECRET?: string };

export default {
	fetch: handler.fetch,

	async scheduled(controller, env, ctx) {
		if (!env.PARITY_SECRET) {
			console.error("parity: PARITY_SECRET is not set; skipping the daily check");
			return;
		}
		// The route checks the same shared secret, so only this scheduler (or someone holding it) can run it.
		const request = new Request("https://bde-dashboard.internal/api/parity", {
			method: "POST",
			headers: { "x-parity-secret": env.PARITY_SECRET },
		});
		const response: Response = await handler.fetch(request, env, ctx);
		const body = await response.text();
		if (!response.ok) throw new Error(`parity ${response.status}: ${body.slice(0, 500)}`);
		console.log(`parity (${controller.cron}): ${body.slice(0, 500)}`);
	},
} satisfies ExportedHandler<Env>;
