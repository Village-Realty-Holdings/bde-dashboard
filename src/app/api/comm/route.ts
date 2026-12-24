import { databaseError, getComm, json } from "@/lib/bde/db"

export const dynamic = "force-dynamic"

// Pay data. Phase 1 serves it to every signed-in user with app:access; phase 2 filters it per viewer.
export async function GET(request: Request) {
	try {
		return json(await getComm(new URL(request.url).searchParams.get("refresh") === "1"))
	} catch (error) {
		return databaseError(error)
	}
}
