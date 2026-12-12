import test from "node:test";
import assert from "node:assert/strict";
import { normalize, quoteIsOnPage } from "../lib/quotes";
import { htmlToText, isPrivateAddress, assertPublicUrl } from "../lib/fetchPage";
import { parseInput } from "../lib/input";
import { findLibraryMatch, guides } from "../lib/guides";
import { claimsOf, sanitizeAgentGuide, validateGuide } from "../lib/validate";
import { applyEvidence, fastModels, hostedDocs, isOfficial, settleHeadline, writerModels, type Reviews } from "../lib/agent";
import { decodeGuide, encodeGuide } from "../lib/share";
import { hasShape, sharedGuideSchema } from "../lib/schema";
import { guideToMarkdown } from "../lib/markdown";
import { splitLead } from "../lib/text";
import type { Guide } from "../lib/types";

const page = normalize(htmlToText("<p>Apps are <b>capped</b> at 25&nbsp;installs until they&#39;re listed.</p><p>Review takes 10 business days.</p>"));

test("a quote must be on the page word for word", () => {
  assert.ok(quoteIsOnPage("Apps are capped at 25 installs until they're listed.", page));
  assert.ok(quoteIsOnPage("capped at 25 installs ... takes 10 business days", page));
  assert.ok(!quoteIsOnPage("Apps are capped at 50 installs until they're listed.", page), "changed number");
  assert.ok(!quoteIsOnPage("takes 10 business days ... capped at 25 installs", page), "wrong order");
  assert.ok(!quoteIsOnPage("installs until", page), "too short to prove anything");
  assert.ok(!quoteIsOnPage("", page));
});

test("private and non-https addresses are refused", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "64:ff9b::a9fe:a9fe"])
    assert.ok(isPrivateAddress(ip), ip);
  for (const ip of ["8.8.8.8", "2606:4700::1111", "64:ff9b::808:808", "::ffff:8.8.8.8"]) assert.ok(!isPrivateAddress(ip), ip);
  for (const url of ["http://example.com", "https://127.0.0.1/", "https://[::1]/", "https://2130706433/", "https://localhost/", "https://u:p@example.com/", "https://example.com:8443/"])
    await assert.rejects(assertPublicUrl(url), Error, url);
});

test("the main field takes a name or a website", () => {
  assert.deepEqual(parseInput("Zoom", ""), { app: "Zoom", website: undefined });
  assert.deepEqual(parseInput("https://calendly.com", ""), { app: undefined, website: "https://calendly.com" });
  assert.deepEqual(parseInput("monday.com", ""), { app: "monday.com", website: "https://monday.com" });
  assert.deepEqual(parseInput("", "zoom.us"), { app: undefined, website: "https://zoom.us" });
  assert.ok("error" in parseInput("", ""));
  assert.ok("error" in parseInput("Zoom", "not a site"));
});

test("library matching uses whole names and hosts", () => {
  assert.equal(findLibraryMatch("gmail")?.slug, "gmail");
  assert.equal(findLibraryMatch("https://www.notion.so/product")?.slug, "notion");
  assert.equal(findLibraryMatch("xero.com")?.slug, "xero");
  for (const q of ["x", "com", "go", "google.com", "Google Drive", ""]) assert.equal(findLibraryMatch(q), undefined, q);
});

test("only the provider's own hosts count as official", () => {
  assert.ok(isOfficial("https://developers.zoom.us/docs", ["zoom.us"]));
  assert.ok(!isOfficial("https://evilzoom.us/docs", ["zoom.us"]));
  assert.ok(!isOfficial("https://zoom.us.example.com/", ["zoom.us"]));
  const links = ["https://acme.readme.io/docs", "https://other.readme.io/", "https://acme-help.zendesk.com/x", "https://acme.github.io/"].map((url) => ({ url }));
  assert.deepEqual(hostedDocs(links, ["acme.com"]), ["acme.readme.io", "acme-help.zendesk.com"]);
});

test("every library guide is valid, and a claim without a quote is caught", () => {
  for (const g of guides) assert.deepEqual(validateGuide(g), [], g.slug);
  const broken = structuredClone(guides[0]);
  broken.blockers[0].quotes = [];
  assert.equal(validateGuide(broken).length > 0, true);
});

test("evidence that fails either check becomes uncertain", () => {
  const g: Guide = { ...structuredClone(guides[0]), generatedBy: "agent" };
  const [b1, b2, b3, b4] = g.blockers;
  const all = claimsOf(g).map((c) => c.id);
  const pages = new Map(g.sources.map((s) => [s.id, normalize(claimsOf(g).flatMap((c) => c.claim.quotes).filter((q) => q.sourceId === s.id).map((q) => q.text).join(" "))]));
  b1.quotes = [{ sourceId: b1.quotes[0].sourceId, text: "Google never reviews any app at all" }];
  const reviews: Reviews = new Map(all.map((id) => [id, { supported: "yes", reason: "" }]));
  reviews.set("b2", { supported: "no", reason: "different topic" });
  reviews.set("b3", { supported: "partly", reason: "no number", rewrite: "Shorter text." });
  reviews.delete("b4");
  const { guide, checks } = applyEvidence(g, pages, reviews);
  assert.deepEqual(guide.blockers.slice(0, 4).map((b) => b.evidence), ["uncertain", "uncertain", "sourced", "uncertain"]);
  assert.equal(guide.blockers[2].detail, "Shorter text.");
  assert.equal(guide.approval.evidence, "sourced");
  assert.equal(checks.find((c) => c.claim === b3.title)?.result, "corrected");
  assert.equal(checks.filter((c) => [b1.title, b2.title, b4.title].includes(c.claim) && c.result === "unverified").length, 3);
});

test("GEMINI_MODEL is available to every step", () => {
  const before = process.env.GEMINI_MODEL;
  process.env.GEMINI_MODEL = "my-model";
  assert.equal(writerModels()[0], "my-model");
  assert.equal(fastModels().at(-1), "my-model");
  if (before === undefined) delete process.env.GEMINI_MODEL;
  else process.env.GEMINI_MODEL = before;
});

test("the headline is never firmer than its evidence", () => {
  const g = structuredClone(guides.find((x) => x.slug === "notion")!);
  assert.equal(settleHeadline(g).approval.answer, "No");
  g.approval.evidence = "uncertain";
  const settled = settleHeadline(g);
  assert.equal(settled.approval.answer, "Not settled by the docs");
  assert.equal(settled.difficulty, "medium");
});

test("a share link survives the round trip but cannot claim Tested or library status", async () => {
  const forged = structuredClone(guides[1]);
  forged.sources[0].url = "javascript:alert(1)";
  const link = await encodeGuide(forged);
  assert.ok(link.length < 8000, `link is ${link.length} characters`);
  const raw = await decodeGuide(link);
  assert.ok(hasShape(raw, sharedGuideSchema));
  const safe = sanitizeAgentGuide(raw as Guide);
  assert.equal(safe.generatedBy, "agent");
  forged.steps[0].evidence = "tested";
  assert.ok(!hasShape(await decodeGuide(await encodeGuide(forged)), sharedGuideSchema), "a forged Tested label is refused");
  assert.ok(safe.sources.every((s) => s.url.startsWith("https://")));
  for (const bad of ["", "abc", link.slice(0, 200)]) assert.ok(!hasShape(await decodeGuide(bad), sharedGuideSchema));
});

test("the first sentence is split off without breaking names such as gmail.send", () => {
  assert.deepEqual(splitLead("Request gmail.send alone. Then wait 10 days."), ["Request gmail.send alone.", "Then wait 10 days."]);
  assert.deepEqual(splitLead("One sentence only."), ["One sentence only.", ""]);
});

test("the Markdown copy keeps the approval answer, the quotes and the attempts", () => {
  const md = guideToMarkdown(guides.find((g) => g.slug === "hubspot")!);
  assert.match(md, /Do you need approval\?\*\* Only after 25 installs\. \[sourced\]/);
  assert.match(md, /limited to 25 installs/);
  assert.match(md, /What we tried without an account/);
});
