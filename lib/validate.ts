import type { Guide } from "./types";

const EVIDENCE = ["tested", "sourced", "uncertain"];

/** Returns a list of problems. An empty list means the guide is usable. */
export function validateGuide(g: Guide): string[] {
  const problems: string[] = [];
  const ids = new Set(g.sources.map((s) => s.id));
  for (const s of g.sources) {
    if (!/^https:\/\//.test(s.url)) problems.push(`source ${s.id} is not an https URL`);
  }
  const items = [
    ...g.blockers.map((b) => ({ label: `blocker "${b.title}"`, ...b })),
    ...g.steps.map((st) => ({ label: `step "${st.title}"`, ...st })),
  ];
  for (const it of items) {
    if (!EVIDENCE.includes(it.evidence)) problems.push(`${it.label} has evidence "${it.evidence}"`);
    if (it.evidence === "sourced" && it.sourceIds.length === 0) problems.push(`${it.label} is marked sourced but cites no source`);
    for (const id of it.sourceIds) if (!ids.has(id)) problems.push(`${it.label} cites unknown source "${id}"`);
  }
  if (g.generatedBy === "agent") {
    for (const it of items) if (it.evidence === "tested") problems.push(`${it.label} is marked tested, but the agent cannot test`);
  }
  return problems;
}

/** Agent output is downgraded rather than rejected: anything it cannot back up becomes uncertain. */
export function sanitizeAgentGuide(g: Guide): Guide {
  const ids = new Set(g.sources.filter((s) => /^https:\/\//.test(s.url)).map((s) => s.id));
  const fix = <T extends { evidence: string; sourceIds: string[] }>(x: T): T => {
    const sourceIds = x.sourceIds.filter((id) => ids.has(id));
    let evidence = x.evidence;
    if (evidence === "tested") evidence = sourceIds.length ? "sourced" : "uncertain";
    if (evidence === "sourced" && sourceIds.length === 0) evidence = "uncertain";
    return { ...x, sourceIds, evidence };
  };
  return {
    ...g,
    sources: g.sources.filter((s) => ids.has(s.id)),
    blockers: g.blockers.map(fix),
    steps: g.steps.map(fix),
    generatedBy: "agent",
  };
}
