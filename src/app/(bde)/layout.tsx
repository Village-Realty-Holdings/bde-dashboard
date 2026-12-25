import type { Metadata } from "next"

// Root layout for BDE View only. It reproduces the <head> of v1 (bde-view/tests/fixtures/v1-page.html) and loads none of the
// app's Tailwind styles or fonts, so the page renders pixel for pixel like v1. v1's stylesheet is linked as a
// static file (public/bde-view/v1.css) because importing it would let Next's CSS minifier rewrite its rules.
export const metadata: Metadata = { title: "BDE View" }

export default function BdeLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang="en">
			<head>
				<link rel="preconnect" href="https://fonts.googleapis.com" />
				{/* v1 loads Manrope from Google Fonts; next/font would self-host it with different metrics. */}
				{/* eslint-disable-next-line @next/next/no-page-custom-font */}
				<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" />
				{/* eslint-disable-next-line @next/next/no-css-tags -- deliberately untransformed, see above */}
				<link rel="stylesheet" href="/bde-view/v1.css" />
			</head>
			<body>{children}</body>
		</html>
	)
}
