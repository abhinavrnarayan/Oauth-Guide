// Checks the library guides.
//   npm run check-guides               structure only, no network
//   npm run check-guides -- --live     also opens every source, finds every quote on its page,
//                                      compares the Composio status, and tries each token endpoint and portal
//   npm run check-guides -- --live --write   also saves today's attempt results and read dates
import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020";
import type { Guide } from "../lib/types";
import { claimsOf, validateGuide } from "../lib/validate";
import { fetchPage, safeFetch } from "../lib/fetchPage";
import { normalize, quoteIsOnPage } from "../lib/quotes";
import { composioStatus } from "../lib/agent";
import { probeMcp, probePortal, probeTokenEndpoint } from "../lib/probe";

const live = process.argv.includes("--live");
const write = process.argv.includes("--write");
const dir = path.join(process.cwd(), "data/guides");
const today = new Date().toISOString().slice(0, 10);

async function checkLive(g: Guide): Promise<string[]> {
  const problems: string[] = [];
  const pages = new Map<string, string>();
  for (const s of g.sources) {
    let r = await fetchPage(s.url);
    if (!r.ok) r = await fetchPage(s.url); // one retry, so a network blip does not look like a dead page
    if (r.ok) pages.set(s.id, normalize(r.page.text));
    else problems.push(`source ${s.id} does not open: ${r.reason} (${s.url})`);
  }
  for (const { label, claim } of claimsOf(g)) {
    for (const q of claim.quotes) {
      const page = pages.get(q.sourceId);
      if (page !== undefined && !quoteIsOnPage(q.text, page)) problems.push(`"${label}" quotes words that are not on ${q.sourceId}: "${q.text}"`);
    }
  }
  const { managed } = await composioStatus(g.slug);
  if (managed !== g.composioManaged) problems.push(`Composio managed is "${g.composioManaged}" here but "${managed}" on docs.composio.dev`);

  const attempts = await Promise.all([probePortal(g.developerPortal), probeTokenEndpoint(g.tokenUrl)]);
  const mcp = await probeMcp([new URL(g.website).hostname.replace(/^www\./, "")]);
  if (mcp) attempts.push(mcp.attempt);
  if (g.shortcut && !mcp?.selfRegister) problems.push("the shortcut no longer works: the MCP server does not offer self-registration");
  const artifact = g.setupArtifact;
  if (artifact?.language === "json") {
    const body = JSON.parse(artifact.code) as { $schema?: string };
    if (body.$schema) {
      const { res } = await safeFetch(body.$schema);
      const ajv = new Ajv2020({ strict: false, validateFormats: false });
      const valid = ajv.validate((await res.json()) as object, body);
      if (!valid) problems.push(`artifact does not match its schema: ${ajv.errorsText()}`);
      attempts.push({
        what: `Checked the config file with the provider's JSON Schema (${body.$schema})`,
        result: valid ? "worked" : "failed",
        detail: valid ? "The file is valid." : ajv.errorsText(),
        on: today,
      });
    }
  }
  for (const a of attempts) {
    if (a.result === "failed") problems.push(`attempt failed: ${a.what}. ${a.detail}`);
    console.log(`    ${a.result}: ${a.what}. ${a.detail}`);
  }
  if (write && !problems.length) {
    g.attempts = [...g.attempts.filter((a) => a.byHand), ...attempts];
    g.lastChecked = today;
    for (const s of g.sources) s.readOn = today;
    fs.writeFileSync(path.join(dir, `${g.slug}.json`), JSON.stringify(g, null, 2) + "\n");
  }
  return problems;
}

async function main() {
  let failed = 0;
  let quotes = 0;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
  for (const file of files) {
    const g = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as Guide;
    const problems = validateGuide(g);
    if (`${g.slug}.json` !== file) problems.push(`slug ${g.slug} does not match the file name`);
    if (live) problems.push(...(await checkLive(g)));
    const n = claimsOf(g).reduce((sum, c) => sum + c.claim.quotes.length, 0);
    quotes += n;
    if (problems.length) failed++;
    console.log(problems.length ? `${file}:\n  ${problems.join("\n  ")}` : `${file}: ok (${n} quotes${live ? " found on their pages" : ""}, ${g.sources.length} sources)`);
  }
  console.log(`\n${files.length - failed} of ${files.length} guides passed. ${quotes} quotes ${live ? "checked against live pages" : "present (add --live to check them against the pages)"}.`);
  process.exit(failed ? 1 : 0);
}
void main();
