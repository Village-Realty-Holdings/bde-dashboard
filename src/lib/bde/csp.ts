// CSP for the React BDE View page (/). Same sources as v1 (bde-view/tests/fixtures/v1-page.html, handoff section 4.2), but scripts
// are allowed by a per-request nonce instead of v1's inline-script hashes, which Next's scripts can't match.
// style-src keeps 'unsafe-inline' (v1 uses inline style attributes); adding a nonce there would disable it.
export function bdePageCsp(nonce: string, dev = process.env.NODE_ENV === "development") {
	return [
		// React needs eval in development only, for its debugging stacks.
		`script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ""}`,
		"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
		// Next's development error overlay loads its own fonts from this origin.
		`font-src https://fonts.gstatic.com${dev ? " 'self'" : ""}`,
		"connect-src 'self'",
		"img-src 'self' data:",
		"object-src 'none'",
		"base-uri 'none'",
	].join("; ")
}

// The BDE View URLs that render the React page. /index.html is rewritten to / in next.config.ts, as v1 served both.
export const BDE_PAGE_PATHS = new Set(["/", "/index.html"])

// Response headers v1 sent with the page, besides content-type and the CSP.
export const BDE_PAGE_HEADERS = { "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } as const
