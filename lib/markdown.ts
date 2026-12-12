import type { Claim, Guide, Evidence, Owner } from "./types";
import { claimsOf } from "./validate";

const tag = (e: Evidence) => `[${e}]`;
const ownerLabel: Record<Owner, string> = {
  agent: "agent can prepare",
  you: "you take over",
  provider: "provider review",
};

export function guideToMarkdown(g: Guide): string {
  const src = (c: Claim) => [...new Set(c.quotes.map((q) => q.sourceId))].map((id) => `[^${id}]`).join("");
  const lines: string[] = [];
  lines.push(`# ${g.app}: OAuth App Setup & Approval Guide`);
  lines.push("");
  lines.push(`- **Difficulty:** ${g.difficulty.toUpperCase()}`);
  lines.push(`- **Time to testing (our estimate):** ${g.timeToTesting}`);
  lines.push(`- **Hands-on effort (our estimate):** ${g.effort}`);
  lines.push(`- **Time to production:** ${g.timeToProduction}`);
  lines.push(`- **Composio managed app:** ${g.composioManaged}`);
  lines.push(`- **Developer portal:** ${g.developerPortal}`);
  lines.push(`- **Last checked:** ${g.lastChecked} (${g.generatedBy === "agent" ? "written by an AI agent, not reviewed by a person" : "library guide"})`);
  lines.push("");
  lines.push(`> **Verdict:** ${g.verdict}`);
  lines.push("");
  lines.push(`**Do you need approval?** ${g.approval.answer}. ${tag(g.approval.evidence)} ${g.approval.summary}${src(g.approval)}`);
  lines.push("");
  lines.push(`**Start here:** ${g.recommendedPath}`);
  if (g.shortcut) {
    lines.push("");
    lines.push(`**Shortcut: ${g.shortcut.title}** ${tag(g.shortcut.evidence)}: ${g.shortcut.detail}${src(g.shortcut)}`);
  }
  lines.push("");
  lines.push(`**Data access & limits:** ${g.dataAccessNote}`);
  lines.push("");
  lines.push("## Agent vs. Human Handoff");
  lines.push("### What an agent can prepare");
  for (const item of g.agentHandoff.agentCanDo) lines.push(`- ${item}`);
  lines.push("");
  lines.push("### Where you must take over");
  for (const item of g.agentHandoff.humanMustDo) lines.push(`- ${item}`);
  lines.push("");
  lines.push("## What Will Block You (and How to Proceed)");
  for (const b of g.blockers) {
    lines.push(`- **${b.title}** ${tag(b.evidence)}: ${b.detail}${src(b)}`);
    lines.push(`  - *How to proceed (our advice):* ${b.workaround}`);
  }
  for (const phase of ["testing", "production"] as const) {
    lines.push("");
    lines.push(phase === "testing" ? "## Phase 1: Get to a Working Test App" : "## Phase 2: Get Approved for Production");
    g.steps
      .filter((s) => s.phase === phase)
      .forEach((s, i) =>
        lines.push(`${i + 1}. **${s.title}** *(${ownerLabel[s.owner]})* ${tag(s.evidence)}: ${s.detail}${src(s)}`)
      );
  }
  if (g.setupArtifact) {
    lines.push("");
    lines.push(`## Ready-to-Use Artifact: ${g.setupArtifact.label}`);
    lines.push(`\`\`\`${g.setupArtifact.language}`);
    lines.push(g.setupArtifact.code);
    lines.push("```");
  }
  if (g.attempts.length) {
    lines.push("");
    lines.push("## What we tried without an account");
    for (const a of g.attempts) lines.push(`- **${a.result}** (${a.on}): ${a.what}. ${a.detail}`);
  }
  if (g.checks.length) {
    lines.push("");
    lines.push("## Verification & Fact Checks");
    for (const c of g.checks) lines.push(`- **${c.claim}** (${c.result}): ${c.note}`);
  }
  lines.push("");
  lines.push("## Sources");
  const quotes = claimsOf(g).flatMap((c) => c.claim.quotes);
  for (const s of g.sources) {
    const own = [...new Set(quotes.filter((q) => q.sourceId === s.id).map((q) => `"${q.text}"`))];
    lines.push(`[^${s.id}]: ${s.title}: ${s.url} (read ${s.readOn}). ${own.join(" ")}`);
  }
  return lines.join("\n") + "\n";
}
