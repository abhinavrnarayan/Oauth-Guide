"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Difficulty, Guide } from "@/lib/types";
import { findLibraryMatch } from "@/lib/guides";
import { Row } from "./ui";

const LEVELS: { key: Difficulty | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "easy", label: "Easy" },
  { key: "medium", label: "Medium" },
  { key: "hard", label: "Hard" },
];
const ORDER = { easy: 0, medium: 1, hard: 2 };
const LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" };

export function LibraryExplorer({ guides }: { guides: Guide[] }) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<Difficulty | "all">("all");
  const router = useRouter();

  const typed = query.trim();
  const q = typed.toLowerCase();
  const match = findLibraryMatch(typed);
  const shown = [...guides]
    .sort((a, b) => ORDER[a.difficulty] - ORDER[b.difficulty] || a.app.localeCompare(b.app))
    .filter((g) => (level === "all" || g.difficulty === level) && (!q || g === match || `${g.app} ${g.category ?? ""}`.toLowerCase().includes(q)));

  return (
    <>
      <h1 className="lead">Will your OAuth app need approval?</h1>

      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (match) router.push(`/guides/${match.slug}`);
          else if (typed) router.push(`/generate?app=${encodeURIComponent(typed)}`);
        }}
      >
        <input type="text" placeholder="Any app or website" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="App name or website" maxLength={200} />
        <button type="submit" disabled={!typed}>
          {match ? "Open guide" : "Research it"}
        </button>
      </form>

      <div className="filters" role="group" aria-label="Filter by difficulty">
        {LEVELS.map((l) => (
          <button key={l.key} type="button" aria-pressed={level === l.key} onClick={() => setLevel(l.key)}>
            {l.label}
          </button>
        ))}
      </div>

      {shown.length > 0 ? (
        <ul className="list apps">
          <li className="apps-head" aria-hidden="true">
            <span>App</span>
            <span>Approval</span>
            <span>Launch</span>
            <span>Difficulty</span>
          </li>
          {shown.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`}>
                <b>{g.app}</b>
                <span className="apps-answer">{g.approval.answer === "No" ? "No approval" : g.approval.answer}</span>
                <span className="apps-time">{g.timeToProduction}</span>
                <span className={`level level-${g.difficulty}`}>{LABEL[g.difficulty]}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{typed ? "Not in the library yet. The agent can research it now." : "No guides at this level."}</p>
      )}

      <div className="list" style={{ marginTop: 28 }}>
        <Row title="How we rate apps">
          <dl className="terms">
            <dt className="level level-easy">Easy</dt>
            <dd>Any customer can connect. No review.</dd>
            <dt className="level level-medium">Medium</dt>
            <dd>You can start now. A cap, a fee or a listing comes later.</dd>
            <dt className="level level-hard">Hard</dt>
            <dd>The provider must approve you before customers can connect.</dd>
          </dl>
        </Row>
        <Row title="How we prove it">
          <dl className="terms">
            <dt>No label</dt>
            <dd>An official page says it. Code checked that the quote is on that page.</dd>
            <dt>
              <span className="tag tag-tested">Tested</span>
            </dt>
            <dd>We ran it. The guide shows what we did.</dd>
            <dt>
              <span className="tag tag-uncertain">Uncertain</span>
            </dt>
            <dd>The official pages do not settle it.</dd>
          </dl>
        </Row>
      </div>
    </>
  );
}
