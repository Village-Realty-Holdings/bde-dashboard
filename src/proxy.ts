import { NextResponse, type NextRequest } from "next/server"

import { proxy as gate } from "./lib/awayday-id"
import { BDE_PAGE_HEADERS, BDE_PAGE_PATHS, bdePageCsp } from "./lib/bde/csp"

// Awayday ID decides who gets in (app:access). When it lets a BDE View page request through, add a per-request
// CSP nonce: Next reads it from the request's Content-Security-Policy header and puts it on its own scripts.
export async function proxy(request: NextRequest) {
	const response = await gate(request)
	if (!BDE_PAGE_PATHS.has(request.nextUrl.pathname) || response.headers.get("x-middleware-next") !== "1") return response
	const nonce = btoa(crypto.randomUUID())
	const csp = bdePageCsp(nonce)
	const headers = new Headers(request.headers)
	headers.set("content-security-policy", csp)
	const next = NextResponse.next({ request: { headers } })
	for (const cookie of response.headers.getSetCookie()) next.headers.append("set-cookie", cookie)
	next.headers.set("content-security-policy", csp)
	for (const [name, value] of Object.entries(BDE_PAGE_HEADERS)) next.headers.set(name, value)
	return next
}

// Next.js reads matcher literals from this file, not from an imported config.
export const config = {
	matcher: ["/((?!_next/static|_next/image|favicon\\.ico$|api/parity$).*)"],
}
