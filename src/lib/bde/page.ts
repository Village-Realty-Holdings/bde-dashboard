import { PAGE_HTML, SCRIPT_HASHES } from "@/generated/bde-page"

// GET / serves bde-view/page.html byte for byte (BDE View handoff, sections 0 and 4.2).
// The page appends ?k= to its own API calls; the server ignores it. Entra sign-in in proxy.ts gates this route.
const CSP = [
	`script-src 'self' ${SCRIPT_HASHES.map((h) => `'${h}'`).join(" ")}`,
	"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
	"font-src https://fonts.gstatic.com",
	"connect-src 'self'",
	"img-src 'self' data:",
].join("; ")

export function servePage() {
	return new Response(PAGE_HTML, {
		headers: {
			"content-type": "text/html; charset=utf-8",
			"cache-control": "no-cache",
			"x-robots-tag": "noindex",
			"referrer-policy": "no-referrer",
			"content-security-policy": CSP,
		},
	})
}
