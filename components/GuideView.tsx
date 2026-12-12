"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Evidence, Guide, Owner } from "@/lib/types";
import { claimsOf } from "@/lib/validate";
import { encodeGuide } from "@/lib/share";
import { guideToMarkdown } from "@/lib/markdown";
import { splitLead } from "@/lib/text";
import { CopyButton, Proof, Row, safe } from "./ui";

const COMPOSIO_CALLBACK = "https://backend.composio.dev/api/v3/toolkits/auth/callback";
const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
const OWNER: Record<Owner, string> = { agent: "Agent", you: "You", provider: "Wait" };
const MANAGED = { yes: "Composio managed app", no: "Bring your own app", unknown: "Composio status unknown" } as const;

const day = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

/** Sourced is the normal case, so it has no label. Only the exceptions get one. */
function Flag({ value }: { value: Evidence }) {
  if (value === "sourced") return null;
  return <span className={`tag tag-${value}`}>{value === "tested" ? "Tested" : "Uncertain"}</span>;
}

export function GuideView({ guide: g, shareMode = "canonical", fromLink = false }: { guide: Guide; shareMode?: "canonical" | "fragment"; fromLink?: boolean }) {
  const root = useRef<HTMLElement>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [allOpen, setAllOpen] = useState(false);
  const storageKey = `oauth-guide-done:${g.slug}`;

  useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(storageKey) ?? "{}"));
    } catch {
      // Progress is a convenience. The guide works without storage.
    }
  }, [storageKey]);

  // A tick is the reader's own progress. It never changes the evidence.
  const toggleStep = (title: string) => {
    const next = { ...done, [title]: !done[title] };
    setDone(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const toggleAll = () => {
    root.current?.querySelectorAll<HTMLDetailsElement>("details.item").forEach((r) => (r.open = !allOpen));
    setAllOpen(!allOpen);
  };

  const claims = claimsOf(g);
  const quoted = claims.filter((c) => c.claim.evidence !== "uncertain").length;
  const doneCount = g.steps.filter((s) => done[s.title]).length;
  const [start, startMore] = splitLead(g.recommendedPath);
  const artifact = g.setupArtifact;
  const openUrl = artifact?.openWith ? safe(artifact.openWith + encodeURIComponent(artifact.code)) : undefined;
  const share = async () => (shareMode === "fragment" ? `${location.origin}/share#${await encodeGuide(g)}` : `${location.origin}/guides/${g.slug}`);

  return (
    <article ref={root} className="guide">
      <header className="guide-head">
        <div>
          <h1>{g.app}</h1>
          <p className="meta">
            <span className={`level level-${g.difficulty}`}>{DIFFICULTY[g.difficulty]}</span>
            <span>{MANAGED[g.composioManaged]}</span>
            <span>Checked {day(g.lastChecked)}</span>
          </p>
        </div>
        <div className="actions">
          <CopyButton label="Markdown" title="Copy this guide as Markdown" text={() => guideToMarkdown(g)} />
          <CopyButton label="Share" title="Copy a link to this guide" text={share} />
          {(openUrl ?? safe(g.developerPortal)) && (
            <a className="btn" href={openUrl ?? safe(g.developerPortal)} target="_blank" rel="noreferrer noopener">
              {openUrl ? `Create in ${g.app}` : "Open portal"} ↗
            </a>
          )}
        </div>
      </header>

      {g.generatedBy === "agent" && (
        <div className="list notice">
          <Row title={fromLink ? "Shared link. Not reviewed." : "AI draft. Not reviewed."} meta={`${quoted} of ${claims.length} claims backed`}>
            {fromLink ? (
              <p>
                An agent writes guides like this one, but anyone can edit a link. Open the sources before you rely on it, or{" "}
                <Link href={`/generate?app=${encodeURIComponent(g.app)}`}>generate a new one</Link>.
              </p>
            ) : (
              <p>Each backed claim has a quote that code found on an official page. Claims marked Uncertain need your own check.</p>
            )}
          </Row>
        </div>
      )}

      <div className="list answer">
        <Row
          className="item-answer"
          title={
            <>
              <small>Do you need approval?</small>
              {g.approval.answer}
            </>
          }
          meta={<Flag value={g.approval.evidence} />}
        >
          <p>{g.approval.summary}</p>
          <Proof claim={g.approval} sources={g.sources} />
        </Row>
        <dl className="facts">
          <div>
            <dt>Test in</dt>
            <dd>{g.timeToTesting}</dd>
          </div>
          <div>
            <dt>Your work</dt>
            <dd>{g.effort}</dd>
          </div>
          <div>
            <dt>Launch in</dt>
            <dd>{g.timeToProduction}</dd>
          </div>
        </dl>
      </div>

      <div className="list">
        <Row
          title={
            <>
              <small>Start here</small>
              {start}
            </>
          }
        >
          {startMore && <p>{startMore}</p>}
          <p>{g.verdict}</p>
        </Row>
        {g.shortcut && (
          <Row
            title={
              <>
                <small>Shortcut</small>
                {g.shortcut.title}
              </>
            }
            meta={<Flag value={g.shortcut.evidence} />}
          >
            <p>{g.shortcut.detail}</p>
            <Proof claim={g.shortcut} sources={g.sources} />
          </Row>
        )}
      </div>

      <section>
        <div className="section-head">
          <h2>What can block you</h2>
          <button type="button" className="quiet" onClick={toggleAll}>
            {allOpen ? "Close all" : "Open all"}
          </button>
        </div>
        <div className="list">
          {g.blockers.map((b, i) => (
            <Row key={i} title={b.title} meta={<Flag value={b.evidence} />}>
              <p>{b.detail}</p>
              {b.workaround && (
                <p className="do">
                  <b>Do this</b> {b.workaround}
                </p>
              )}
              <Proof claim={b} sources={g.sources} />
            </Row>
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Steps</h2>
          <span className="progress" aria-label={`${doneCount} of ${g.steps.length} steps done`}>
            <i style={{ transform: `scaleX(${g.steps.length ? doneCount / g.steps.length : 0})` }} />
          </span>
          <span className="count">
            {doneCount}/{g.steps.length}
          </span>
        </div>
        {(["testing", "production"] as const).map((phase) => (
          <div key={phase} className="list">
            <h3>{phase === "testing" ? "Test" : "Launch"}</h3>
            {g.steps
              .filter((s) => s.phase === phase)
              .map((s, i) => (
                <div key={i} className={`step ${done[s.title] ? "is-done" : ""}`}>
                  <input type="checkbox" checked={Boolean(done[s.title])} onChange={() => toggleStep(s.title)} aria-label={`Done: ${s.title}`} />
                  <Row
                    title={s.title}
                    meta={
                      <>
                        <Flag value={s.evidence} />
                        <span className={`owner owner-${s.owner}`}>{OWNER[s.owner]}</span>
                      </>
                    }
                  >
                    <p>{s.detail}</p>
                    <Proof claim={s} sources={g.sources} />
                  </Row>
                </div>
              ))}
          </div>
        ))}
      </section>

      <section>
        <div className="section-head">
          <h2>More</h2>
        </div>
        <div className="list">
          {artifact && (
            <Row title="Setup file">
              <p>{artifact.label}</p>
              <div className="code">
                <CopyButton label="Copy" text={() => artifact.code} />
                <pre tabIndex={0}>{artifact.code}</pre>
              </div>
              <div className="code code-line">
                <CopyButton label="Copy" text={() => COMPOSIO_CALLBACK} />
                <pre tabIndex={0}>{COMPOSIO_CALLBACK}</pre>
              </div>
              <p>The second line is the redirect URI for Composio users.</p>
            </Row>
          )}
          <Row title="Who does what">
            <div className="split">
              <div>
                <h4>Your agent can</h4>
                <ul>
                  {g.agentHandoff.agentCanDo.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4>Only you can</h4>
                <ul>
                  {g.agentHandoff.humanMustDo.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Row>
          <Row title="Scopes and limits">
            <p>{g.dataAccessNote}</p>
          </Row>
          {g.attempts.length > 0 && (
            <Row title="What we tried" meta={g.attempts.length}>
              <ul className="log">
                {g.attempts.map((a, i) => (
                  <li key={i}>
                    <span className={`tag tag-${a.result}`}>{a.result}</span>
                    <div>
                      <b>{a.what}</b>
                      <p>{a.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Row>
          )}
          {g.checks.length > 0 && (
            <Row title={g.generatedBy === "agent" ? "How the claims were checked" : "What we corrected"} meta={g.checks.length}>
              <ul className="log">
                {g.checks.map((c, i) => (
                  <li key={i}>
                    <span className={`tag tag-${c.result}`}>{c.result}</span>
                    <div>
                      <b>{c.claim}</b>
                      <p>{c.note}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Row>
          )}
          <Row title="Sources" meta={g.sources.length}>
            <ul className="links">
              {g.sources.map((s) => (
                <li key={s.id}>
                  <a href={safe(s.url)} target="_blank" rel="noreferrer noopener">
                    {s.title} ↗
                  </a>
                </li>
              ))}
            </ul>
            <p>A claim with no label has a quote from one of these pages. Times to test and your work are our estimates.</p>
          </Row>
        </div>
      </section>
    </article>
  );
}
