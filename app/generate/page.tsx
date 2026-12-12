"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Guide } from "@/lib/types";
import type { AgentEvent } from "@/lib/agent";
import { findLibraryMatch } from "@/lib/guides";
import { GuideView } from "@/components/GuideView";
import { Row } from "@/components/ui";

const EXAMPLES = ["Zoom", "Shopify", "Airtable", "Calendly", "QuickBooks"];
const PHASES = [
  ["find", "Read the official pages"],
  ["write", "Write the guide"],
  ["check", "Check every quote"],
] as const;
type Phase = (typeof PHASES)[number][0];

function GenerateWorkspace() {
  const searchParams = useSearchParams();
  const [app, setApp] = useState(searchParams.get("app") ?? "");
  const [website, setWebsite] = useState("");
  const [askSite, setAskSite] = useState(false);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState<Phase>("find");
  const [pages, setPages] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!running) return;
    setElapsed(0);
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const match = findLibraryMatch(app);
  const ready = Boolean(app.trim() || website.trim());

  async function start(targetApp: string, targetWebsite: string) {
    if (!(targetApp.trim() || targetWebsite.trim()) || running) return;
    setRunning(true);
    setError("");
    setPhase("find");
    setPages(0);
    setLog([]);
    setGuide(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app: targetApp, website: targetWebsite }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let finished = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as AgentEvent;
          if (ev.type === "status") {
            if (ev.phase) setPhase(ev.phase);
            setLog((l) => [...l, ev.message]);
          }
          if (ev.type === "fetch") {
            if (ev.ok) setPages((n) => n + 1);
            setLog((l) => [...l, ev.ok ? `  read     ${ev.url}` : `  skipped  ${ev.url} (${ev.note})`]);
          }
          if (ev.type === "guide") {
            finished = true;
            setGuide(ev.guide);
          }
          if (ev.type === "error") throw new Error(ev.message);
        }
      }
      if (!finished) throw new Error("The connection closed too early. Please try again.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  }

  const current = PHASES.findIndex(([key]) => key === phase);

  return (
    <>
      <h1 className="lead">Research any app</h1>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          void start(app, website);
        }}
      >
        <input type="text" placeholder="Any app or website" value={app} onChange={(e) => setApp(e.target.value)} aria-label="App name or website" maxLength={200} disabled={running} />
        <button type="submit" disabled={running || !ready}>
          {running ? `${elapsed}s` : "Research it"}
        </button>
      </form>

      {askSite && (
        <div className="search" style={{ marginTop: 8 }}>
          <input type="text" inputMode="url" placeholder="Its website, e.g. mercury.com" value={website} onChange={(e) => setWebsite(e.target.value)} aria-label="Website" maxLength={200} disabled={running} autoFocus />
        </div>
      )}

      {!running && !guide && !error && (
        <p className="hint">
          {match ? (
            <>
              We already have this one. <Link href={`/guides/${match.slug}`}>Open {match.app}</Link>
            </>
          ) : (
            <>
              Try{" "}
              {EXAMPLES.map((name, i) => (
                <span key={name}>
                  {i > 0 && ", "}
                  <button type="button" className="text" onClick={() => setApp(name)}>
                    {name}
                  </button>
                </span>
              ))}
              {!askSite && (
                <>
                  . Common name?{" "}
                  <button type="button" className="text" onClick={() => setAskSite(true)}>
                    Add its website
                  </button>
                </>
              )}
            </>
          )}
        </p>
      )}

      {running && (
        <div className="list run" aria-live="polite">
          {PHASES.map(([key, label], i) => (
            <div key={key} className="run-step" data-state={i < current ? "done" : i === current ? "now" : "next"}>
              <i aria-hidden="true" />
              <span>{label}</span>
              {key === "find" && pages > 0 && <span className="count">{pages} read</span>}
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="problem" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void start(app, website)}>
            Try again
          </button>
          <Link href="/" className="btn secondary">
            See the library
          </Link>
        </div>
      )}

      {log.length > 0 && (
        <div className="list">
          <Row title="Research log" meta={`${pages} pages`}>
            <pre className="log-lines" tabIndex={0}>
              {log.join("\n")}
            </pre>
          </Row>
        </div>
      )}

      {guide && <GuideView guide={guide} shareMode="fragment" />}
    </>
  );
}

export default function GeneratePage() {
  return (
    <Suspense fallback={null}>
      <GenerateWorkspace />
    </Suspense>
  );
}
