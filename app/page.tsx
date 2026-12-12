import Link from "next/link";
import { guides } from "@/lib/guides";
import { Difficulty } from "@/components/Evidence";

export default function Home() {
  const order = { hard: 0, medium: 1, easy: 2 };
  const sorted = [...guides].sort((a, b) => order[a.difficulty] - order[b.difficulty]);
  return (
    <>
      <h1>How hard is it to get an approved OAuth app?</h1>
      <p className="muted">
        Each guide leads with the difficulty, the time to a working test app and to production, and what will block you.
        Every claim is marked <strong>Tested</strong>, <strong>Sourced</strong> (from the provider&apos;s own docs, linked) or <strong>Uncertain</strong>.
      </p>
      <p>
        Not in the library? <Link href="/generate">Generate a guide</Link> for any app from its name or website.
      </p>
      <div className="grid">
        {sorted.map((g) => (
          <Link key={g.slug} href={`/guides/${g.slug}`} className="card" style={{ color: "inherit", textDecoration: "none" }}>
            <div className="row">
              <strong style={{ fontSize: "1.05rem" }}>{g.app}</strong>
              <Difficulty value={g.difficulty} />
              <span className="muted small">{g.composioManaged === "yes" ? "Composio managed app available" : "Bring your own app"}</span>
            </div>
            <div className="muted small" style={{ marginTop: 4 }}>{g.verdict}</div>
            <div className="small" style={{ marginTop: 6 }}>Production: {g.timeToProduction}</div>
          </Link>
        ))}
      </div>
      <h2>How difficulty is rated</h2>
      <ul className="small">
        <li><strong>Easy:</strong> self serve, no review needed for production.</li>
        <li><strong>Medium:</strong> works at small scale, but production needs a listing or review, or has caps until then.</li>
        <li><strong>Hard:</strong> mandatory review with a wait of weeks or more, a security assessment, or partner approval.</li>
      </ul>
    </>
  );
}
