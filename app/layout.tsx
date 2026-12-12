import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = {
  title: "OAuth Readiness",
  description: "Will your OAuth app need approval? What blocks you, how long it takes, and what to do next.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site">
          <nav aria-label="Primary">
            <Link href="/" className="brand">
              OAuth Readiness
            </Link>
            <Link href="/generate" className="btn secondary">
              Research an app
            </Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
