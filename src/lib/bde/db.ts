import { neon } from "@neondatabase/serverless"

import { COMM_SQL, PAYLOAD_SQL } from "./sql"

// Ported from the Neon Function (v1 source/index.mjs). Same 20-minute cache, same ?refresh=1 bypass,
// same read-only repeatable-read transaction the Neon HTTP endpoint ran with Neon-Batch-Read-Only.
const DATA_TTL = 20 * 60 * 1000

function database() {
	const url = process.env.DATABASE_URL
	if (!url) throw new Error("DATABASE_URL is not set")
	return neon(url, { arrayMode: true, fullResults: false })
}

// One statement, returning its rows as arrays. readOnly runs it as a read-only transaction.
export async function sql(query: string, params: unknown[] = [], { readOnly = false } = {}): Promise<unknown[][]> {
	const db = database()
	if (!readOnly) return (await db.query(query, params)) as unknown[][]
	const [rows] = await db.transaction([db.query(query, params)], { readOnly: true, isolationLevel: "RepeatableRead" })
	return rows as unknown[][]
}

type Entry = { val?: string; at?: number; inflight?: Promise<string> | null }
const cache: Record<string, Entry> = {}

function cached(name: string, force: boolean, run: () => Promise<string>): Promise<string> {
	const c = (cache[name] ||= {})
	if (!force && c.val && Date.now() - (c.at ?? 0) < DATA_TTL) return Promise.resolve(c.val)
	c.inflight ||= run()
		.then((text) => {
			c.val = text
			c.at = Date.now()
			return text
		})
		.finally(() => {
			c.inflight = null
		})
	return c.inflight
}

const text = async (query: string) => {
	const value = (await sql(query, [], { readOnly: true }))[0]?.[0]
	if (typeof value !== "string") throw new Error("the query returned no JSON text")
	return value
}

export const getData = (force: boolean) => cached("data", force, () => text(PAYLOAD_SQL))
export const getComm = (force: boolean) => cached("comm", force, () => text(COMM_SQL))

// The page shows `error` from this exact shape when the database is unreachable.
export function databaseError(error: unknown) {
	console.error(error)
	const message = error instanceof Error ? error.message : String(error)
	return Response.json({ error: `Could not reach the database (${message}). Try again in a minute.` }, { status: 503 })
}

// Passes the JSON text through unchanged; Cloudflare compresses it on the way out.
export const json = (body: string) =>
	new Response(body, { headers: { "content-type": "application/json", "cache-control": "private, max-age=60" } })
