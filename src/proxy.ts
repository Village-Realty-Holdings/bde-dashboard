export { proxy } from "./lib/awayday-id"

// Next.js reads matcher literals from this file, not from an imported config.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico$|api/parity$).*)"],
}
