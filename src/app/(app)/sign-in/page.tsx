import { returnPath } from "@village-realty-holdings/awayday-id/server"
import { SIGN_IN_ERROR_MESSAGES, type SignInErrorCode } from "@village-realty-holdings/awayday-id/shared"

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams
  const redirectTo = returnPath(typeof params.redirectTo === "string" ? params.redirectTo : undefined)
  const code = typeof params.error === "string" ? params.error : undefined
  const message = code
    ? Object.hasOwn(SIGN_IN_ERROR_MESSAGES, code)
      ? SIGN_IN_ERROR_MESSAGES[code as SignInErrorCode]
      : "Sign-in didn't complete. Try again."
    : null

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">BDE Dashboard</h1>
      {message ? <p role="alert">{message}</p> : null}
      <a
        className="rounded-full bg-foreground px-5 py-3 font-medium text-background"
        href={`/auth/start?redirectTo=${encodeURIComponent(redirectTo)}`}
      >
        Sign in with Microsoft
      </a>
    </main>
  )
}
