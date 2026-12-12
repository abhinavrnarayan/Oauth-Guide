import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = {
  title: "OAuth Readiness Guides",
  description: "How hard is it to get an approved OAuth app with each provider, and what will block you.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site">
          <nav>
            <Link href="/" className="brand">OAuth Readiness Guides</Link>
            <Link href="/">Library</Link>
            <Link href="/generate">Generate a guide</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
