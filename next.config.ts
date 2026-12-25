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
initOpenNextCloudflareForDev();
