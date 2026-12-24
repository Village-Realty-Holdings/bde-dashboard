import { connection } from "next/server"

import { BdeApp } from "@/components/bde/app"

// BDE View. Rendered per request so the proxy's CSP nonce reaches Next's scripts.
export default async function Page() {
	await connection()
	return <BdeApp />
}
