// Checks every library guide: evidence labels, source references and https links.
// Run with: npm run check-guides
import fs from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "data/guides");
let failed = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const g = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  const problems = [];
  const ids = new Set(g.sources.map((s) => s.id));
  for (const s of g.sources) if (!s.url.startsWith("https://")) problems.push(`source ${s.id} is not https`);
  for (const item of [...g.blockers, ...g.steps]) {
    if (!["tested", "sourced", "uncertain"].includes(item.evidence)) problems.push(`"${item.title}" has bad evidence`);
    if (item.evidence === "sourced" && item.sourceIds.length === 0) problems.push(`"${item.title}" is sourced but cites nothing`);
    for (const id of item.sourceIds) if (!ids.has(id)) problems.push(`"${item.title}" cites unknown source ${id}`);
  }
  if (`${g.slug}.json` !== file) problems.push(`slug ${g.slug} does not match file name`);
  if (problems.length) { failed++; console.log(`${file}:\n  ${problems.join("\n  ")}`); }
  else console.log(`${file}: ok`);
}
process.exit(failed ? 1 : 0);
