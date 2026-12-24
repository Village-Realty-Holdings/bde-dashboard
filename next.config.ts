import type { NextConfig } from "next";

// Writes src/generated/ from bde-view/page.html (byte for byte) before every next dev/build/typegen.
import "./scripts/embed-bde-page.mjs";

const nextConfig: NextConfig = {
	// v1 served the page at /index.html as well as /.
	async rewrites() {
		return [{ source: "/index.html", destination: "/" }];
	},
};

export default nextConfig;

// added by create cloudflare to enable calling `getCloudflareContext()` in `next dev`
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
