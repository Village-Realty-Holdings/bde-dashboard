import { createHash, timingSafeEqual } from "node:crypto"

import { safeMessage } from "@/lib/bde/db"
import { parity } from "@/lib/bde/parity"

export const dynamic = "force-dynamic"

// Called only by the daily scheduler (custom-worker.ts, cron 35 14 * * * UTC) with the shared secret in
// x-parity-secret. Listed in publicPaths so it skips Entra sign-in; this check is its access policy.
const digest = (value: string) => createHash("sha256").update(value).digest()

function authorized(request: Request) {
	const secret = process.env.PARITY_SECRET
	const given = request.headers.get("x-parity-secret")
	return Boolean(secret && given) && timingSafeEqual(digest(given!), digest(secret!))
}

export async function POST(request: Request) {
	if (!authorized(request)) return Response.json({ error: "forbidden" }, { status: 403 })
	try {
		return Response.json(await parity())
	} catch (error) {
		const message = safeMessage(error)
		console.error("parity", message)
		return Response.json({ error: message }, { status: 500 })
	}
}
