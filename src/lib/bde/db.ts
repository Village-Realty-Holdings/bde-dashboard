import { getCloudflareContext } from "@opennextjs/cloudflare"
import { Client } from "pg"

import { COMM_SQL, PAYLOAD_SQL } from "./sql"

// Ported from the Neon Function (v1 source/index.mjs). Same 20-minute cache, same ?refresh=1 bypass,
// same read-only repeatable-read transaction the Neon HTTP endpoint ran with Neon-Batch-Read-Only.
const DATA_TTL = 20 * 60 * 1000

// Through the HYPERDRIVE binding (wrangler.jsonc). In next dev and local previews the binding connects
// straight to CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE (next.config.ts sets it from DATABASE_URL).
async function connect() {
	const { env } = await getCloudflareContext({ async: true })
	const connectionString = env.HYPERDRIVE?.connectionString
	if (!connectionString) throw new Error("the HYPERDRIVE binding is not configured")
	// A client per call, never a pool shared across requests: Workers can't reuse a socket between requests,
	// and Hyperdrive does the pooling.
	const client = new Client({ connectionString })
	await client.connect()
	return client
}

// One statement, returning its rows as arrays. readOnly runs it as a read-only transaction.
export async function sql(query: string, params: unknown[] = [], { readOnly = false } = {}): Promise<unknown[][]> {
	const client = await connect()
	try {
		if (!readOnly) return (await client.query({ text: query, values: params, rowMode: "array" })).rows
		await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
		try {
			const { rows } = await client.query({ text: query, values: params, rowMode: "array" })
			await client.query("COMMIT")
			return rows
		} catch (error) {
			await client.query("ROLLBACK").catch(() => {})
			throw error
		}
	} finally {
		await client.end().catch(() => {})
	}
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

// Error text that is safe to log and return: database drivers can quote the whole connection string, password
// included, in some errors (e.g. a malformed one), so connection strings are replaced.
export function safeMessage(error: unknown) {
	const message = error instanceof Error ? error.message : String(error)
	return message
		.replace(/connection string:[^)]*/gi, "connection string: [redacted]")
		.replace(/postgres(?:ql)?:\/\/[^\s'"`]*/gi, "[connection string redacted]")
}

// The page shows `error` from this exact shape when the database is unreachable.
export function databaseError(error: unknown) {
	const message = safeMessage(error)
	console.error("database error:", message)
	return Response.json({ error: `Could not reach the database (${message}). Try again in a minute.` }, { status: 503 })
}

// Passes the JSON text through unchanged; Cloudflare compresses it on the way out.
export const json = (body: string) =>
	new Response(body, { headers: { "content-type": "application/json", "cache-control": "private, max-age=60" } })
