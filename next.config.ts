import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// v1 served the page at /index.html as well as /.
	async rewrites() {
		return [{ source: "/index.html", destination: "/" }];
	},
};

export default nextConfig;

// added by create cloudflare to enable calling `getCloudflareContext()` in `next dev`
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
// Only for next dev: with a Hyperdrive binding, Wrangler's local proxy refuses to start without a local
// connection string, which builds (Workers Builds) don't have. Locally the binding connects straight to
// the database in DATABASE_URL (.env, never committed).
if (process.env.NODE_ENV === "development") {
	if (process.env.DATABASE_URL && !process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE) {
		process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = process.env.DATABASE_URL;
	}
	initOpenNextCloudflareForDev();
}
