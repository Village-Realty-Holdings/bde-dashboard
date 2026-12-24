import { databaseError, getData, json } from "@/lib/bde/db"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
	try {
		return json(await getData(new URL(request.url).searchParams.get("refresh") === "1"))
	} catch (error) {
		return databaseError(error)
	}
}
