import { awaydayId } from "@/lib/awayday-id";

// The BDE View page (/) is served byte for byte and has no sign-out control, so it lives here.
export default async function Account() {
	const session = await awaydayId.getSession().catch(() => null);

	return (
		<main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-sm">
			<p>Signed in as {session?.displayName ?? session?.email ?? session?.awaydayId}</p>
			<div className="flex items-center gap-6">
				{/* "/" is a route handler serving the static BDE View page, so it needs a full page load, not <Link>. */}
				{/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
				<a href="/" className="underline underline-offset-4">
					Back to BDE View
				</a>
				<form method="post" action="/api/awayday/id/sign-out">
					<input type="hidden" name="redirectTo" value="/sign-in" />
					<button type="submit" className="underline underline-offset-4">
						Sign out
					</button>
				</form>
			</div>
		</main>
	);
}
