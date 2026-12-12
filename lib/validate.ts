import type { Claim, Guide } from "./types";

const EVIDENCE = ["tested", "sourced", "uncertain"];
const OWNERS = ["agent", "you", "provider"];
export const isHttps = (u: unknown): u is string => typeof u === "string" && /^https:\/\/[^\s]+$/.test(u);

/** Every claim in a guide that carries an evidence label, with a stable id. */
export function claimsOf(g: Guide): { id: string; label: string; text: string; claim: Claim }[] {
  return [
    { id: "approval", label: "Approval requirement", text: `${g.approval.answer}. ${g.approval.summary}`, claim: g.approval },
    ...(g.shortcut ? [{ id: "shortcut", label: g.shortcut.title, text: g.shortcut.detail, claim: g.shortcut }] : []),
    ...g.blockers.map((b, i) => ({ id: `b${i + 1}`, label: b.title, text: `${b.title}. ${b.detail}`, claim: b })),
    ...g.steps.map((s, i) => ({ id: `s${i + 1}`, label: s.title, text: `${s.title}. ${s.detail}`, claim: s })),
  ];
}

/** Applies fn to every labelled claim and returns a new guide. */
export function mapClaims(g: Guide, fn: <T extends Claim>(claim: T, id: string) => T): Guide {
  return {
    ...g,
    approval: fn(g.approval, "approval"),
    ...(g.shortcut ? { shortcut: fn(g.shortcut, "shortcut") } : {}),
    blockers: g.blockers.map((b, i) => fn(b, `b${i + 1}`)),
    steps: g.steps.map((s, i) => fn(s, `s${i + 1}`)),
  };
}

/** Returns a list of problems. An empty list means the guide is usable. Used on the library. */
export function validateGuide(g: Guide): string[] {
  const problems: string[] = [];
  const ids = new Set(g.sources.map((s) => s.id));
  // These sit in one line on the page, so they must stay short.
  const short: [string, string, number][] = [
    ["approval.answer", g.approval.answer, 32],
    ["verdict", g.verdict, 110],
    ["timeToTesting", g.timeToTesting, 34],
    ["timeToProduction", g.timeToProduction, 34],
    ["effort", g.effort, 34],
    ...[...g.blockers, ...g.steps].map((x): [string, string, number] => ["title", x.title, 60]),
  ];
  for (const [name, value, max] of short) if (!value?.trim() || value.length > max) problems.push(`${name} must be 1 to ${max} characters: "${value}"`);
  if (ids.size !== g.sources.length) problems.push("two sources share an id");
  for (const s of g.sources) if (!isHttps(s.url)) problems.push(`source ${s.id} is not an https URL`);
  if (!g.recommendedPath?.trim()) problems.push("missing recommendedPath");
  if (!g.agentHandoff?.agentCanDo?.length || !g.agentHandoff?.humanMustDo?.length) {
    problems.push("agentHandoff must list both agentCanDo and humanMustDo items");
  }
  for (const b of g.blockers) if (!b.workaround?.trim()) problems.push(`blocker "${b.title}" is missing a workaround`);
  for (const s of g.steps) if (!OWNERS.includes(s.owner)) problems.push(`step "${s.title}" has invalid owner "${s.owner}"`);
  for (const phase of ["testing", "production"]) if (!g.steps.some((s) => s.phase === phase)) problems.push(`no ${phase} steps`);
  for (const { label, claim } of claimsOf(g)) {
    if (!EVIDENCE.includes(claim.evidence)) problems.push(`"${label}" has evidence "${claim.evidence}"`);
    if (claim.evidence === "sourced" && claim.quotes.length === 0) problems.push(`"${label}" is marked sourced but quotes no source`);
    if (claim.evidence === "tested" && !g.attempts.some((a) => a.result === "worked")) problems.push(`"${label}" is marked tested, but no attempt shows it`);
    for (const q of claim.quotes) if (!ids.has(q.sourceId)) problems.push(`"${label}" quotes unknown source "${q.sourceId}"`);
  }
  const used = new Set(claimsOf(g).flatMap((c) => c.claim.quotes.map((q) => q.sourceId)));
  for (const id of ids) if (!used.has(id)) problems.push(`source ${id} is never quoted`);
  return problems;
}

/** Agent output is downgraded rather than rejected: anything it cannot back up becomes uncertain. */
export function sanitizeAgentGuide(g: Guide): Guide {
  const ids = new Set(g.sources.filter((s) => isHttps(s.url)).map((s) => s.id));
  const cleaned = mapClaims(g, (claim) => {
    const quotes = claim.quotes.filter((q) => ids.has(q.sourceId) && q.text.trim());
    return { ...claim, quotes, evidence: claim.evidence !== "uncertain" && quotes.length ? "sourced" : "uncertain" };
  });
  const used = new Set(claimsOf(cleaned).flatMap((c) => c.claim.quotes.map((q) => q.sourceId)));
  const url = (u: string) => (isHttps(u) ? u : "");
  return {
    ...cleaned,
    website: url(g.website),
    developerPortal: url(g.developerPortal),
    authorizeUrl: url(g.authorizeUrl),
    tokenUrl: url(g.tokenUrl),
    sources: g.sources.filter((s) => used.has(s.id) && isHttps(s.url)),
    generatedBy: "agent",
  };
}
