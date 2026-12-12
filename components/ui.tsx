"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Claim, Source } from "@/lib/types";

export const safe = (u: string) => (/^https:\/\//.test(u) ? u : undefined);

/** The one way this site explains something: a line you can read at a glance, which opens. */
export function Row({ title, meta, className = "", children }: { title: ReactNode; meta?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <details className={`item ${className}`}>
      <summary>
        <span className="item-title">{title}</span>
        {meta && <span className="item-meta">{meta}</span>}
        <svg className="chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="item-body">{children}</div>
    </details>
  );
}

/** The exact words behind a claim, each with a link to its page. */
export function Proof({ claim, sources }: { claim: Claim; sources: Source[] }) {
  const found = claim.quotes.flatMap((q) => {
    const source = sources.find((s) => s.id === q.sourceId);
    return source ? [{ text: q.text, source }] : [];
  });
  if (!found.length) return null;
  return (
    <details className="proof">
      <summary>{found.length > 1 ? `${found.length} sources` : "Source"}</summary>
      <div>
        {found.map((f, i) => (
          <blockquote key={i}>
            &ldquo;{f.text}&rdquo;
            <a href={safe(f.source.url)} target="_blank" rel="noreferrer noopener">
              {f.source.title} ↗
            </a>
          </blockquote>
        ))}
      </div>
    </details>
  );
}

/** Confirms on the button itself, where the reader is already looking. */
export function CopyButton({ label, title, text }: { label: string; title?: string; text: () => string | Promise<string> }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(await text());
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1600);
  };

  return (
    <button type="button" className="secondary swap" title={title} data-state={state} onClick={copy}>
      <span aria-hidden={state !== "idle"}>{label}</span>
      <span aria-hidden={state === "idle"} role="status">
        {state === "failed" ? "Blocked" : state === "copied" ? "Copied" : ""}
      </span>
    </button>
  );
}
