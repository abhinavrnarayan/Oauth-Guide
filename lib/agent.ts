import { ApiError, GoogleGenAI, UrlRetrievalStatus, type GenerateContentResponse, type Tool } from "@google/genai";
import type { Guide, Check } from "./types";
import { guideInputSchema, checksInputSchema, hasShape, type ShapeSchema } from "./schema";
import { sanitizeAgentGuide } from "./validate";

export type AgentEvent =
  | { type: "status"; message: string }
  | { type: "search"; query: string }
  | { type: "fetch"; url: string }
  | { type: "guide"; guide: Guide }
  | { type: "error"; message: string };

type Emit = (e: AgentEvent) => void;

/**
 * Gemini 2.5 Flash-Lite is the default because, on the Gemini API free tier,
 * it is the model whose pricing page lists Grounding with Google Search as free
 * (up to 500 requests a day). Newer Flash models are free for tokens but list
 * Search grounding as not available on the free tier. Override with GEMINI_MODEL.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";

const COMPOSIO_MANAGED_LIST = "https://docs.composio.dev/toolkits/managed-auth";

const RESEARCH_SYSTEM = `You write OAuth app setup and approval guides for developers who need to connect their product to a third party app.

A developer reads the guide to decide how hard it is to get a working, approved OAuth app with this provider, how long it takes, and what will block them. Lead with that.

Research rules:
- Use the provider's own developer documentation, changelog and help center. Search with Google, then read the actual pages with the URL context tool. Do not rely on search snippets or on what you remember.
- Look for: how to create the OAuth app, consent or app review, scope tiers (sensitive or restricted scopes), user or install caps before approval, security assessments, marketplace or listing requirements, rate limits that differ for unapproved apps, and published review times.
- Read ${COMPOSIO_MANAGED_LIST} to see whether Composio offers a managed OAuth app for this toolkit. Answer "unknown" if you cannot tell.
- Prefer recent pages. If two sources disagree, use the provider's own page and say so in the detail.

Evidence rules, for every blocker and step:
- "sourced": an official page you read says it. List that page's source id.
- "uncertain": you inferred it, only a third party says it, or you could not find it. Say so in the detail.
- Never claim anything was tested. You cannot run the setup.

Sources:
- A source is a page you actually read. Copy its full https URL exactly. Never build or guess a URL, and never use a search redirect link.
- Give each source a short id like "s1".

Difficulty:
- easy: self serve, no review needed for production.
- medium: works at small scale, but production needs a listing or review, or has caps or reduced limits until then.
- hard: mandatory review with a wait of weeks or more, a security assessment, or partner approval.

Write plainly. Keep the verdict to two sentences. Steps are concrete actions in order, split into the testing phase and the production phase, and say whether "you" (the developer) or the "provider" does each one.

Answer with one JSON object and nothing else, in a \`\`\`json code block, with exactly these keys:
${schemaSketch(guideInputSchema)}`;

const CHECK_SYSTEM = `You fact check an OAuth setup guide another model wrote. Pick the three claims a developer would most rely on (difficulty, review time, caps or blockers). For each, read the cited page with the URL context tool and check the exact claim.
Result "confirmed" if the page says it, "corrected" if the page says something different (give the correct fact in the note), "unverified" if you cannot reach or find it.
Answer with one JSON object and nothing else, in a \`\`\`json code block, shaped like {"checks":[{"claim":"...","result":"confirmed|corrected|unverified","note":"..."}]}.`;

/** A compact description of the schema for the prompt, so the model sees every key and allowed value. */
function schemaSketch(schema: object): string {
  const walk = (s: Record<string, unknown>): unknown => {
    if (s.type === "object") {
      const props = s.properties as Record<string, Record<string, unknown>>;
      return Object.fromEntries(Object.entries(props).map(([k, v]) => [k, walk(v)]));
    }
    if (s.type === "array") return [walk(s.items as Record<string, unknown>)];
    if (Array.isArray(s.enum)) return (s.enum as string[]).join(" | ");
    return typeof s.description === "string" ? `string: ${s.description}` : "string";
  };
  return JSON.stringify(walk(schema as Record<string, unknown>), null, 2);
}

/** Gemini's structured output takes a JSON Schema subset; drop keys it may not accept. */
function toGeminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);
  if (schema && typeof schema === "object") {
    return Object.fromEntries(
      Object.entries(schema as Record<string, unknown>)
        .filter(([k]) => k !== "additionalProperties")
        .map(([k, v]) => [k, toGeminiSchema(v)])
    );
  }
  return schema;
}

function client() {
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

export function model(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

/** Turns API failures into messages a developer using the page can act on. */
function friendly(err: unknown): Error {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      return new Error("The Gemini free tier limit was reached. Wait a minute, or try again tomorrow if the daily limit is used up.");
    }
    if (err.status === 400 && /search|grounding|tool/i.test(err.message)) {
      return new Error(`This Gemini model (${model()}) does not accept Google Search on this key's tier. Set GEMINI_MODEL to ${DEFAULT_GEMINI_MODEL}.`);
    }
    if (err.status === 401 || err.status === 403) return new Error("The Gemini API key was rejected. Check GEMINI_API_KEY.");
    if (err.status === 404) return new Error(`The Gemini model "${model()}" was not found. Check GEMINI_MODEL.`);
  }
  return err instanceof Error ? err : new Error("Something went wrong.");
}

/** URL statuses seen across calls. A URL counts as readable once any call read it. */
type UrlLog = Map<string, "ok" | "failed">;

async function call(opts: {
  system: string;
  userText: string;
  tools?: Tool[];
  jsonSchema?: unknown;
  emit: Emit;
  urls: UrlLog;
}): Promise<string> {
  let res: GenerateContentResponse;
  try {
    res = await client().models.generateContent({
      model: model(),
      contents: opts.userText,
      config: {
        systemInstruction: opts.system,
        temperature: 0.2,
        maxOutputTokens: 16000,
        ...(opts.tools ? { tools: opts.tools } : {}),
        ...(opts.jsonSchema ? { responseMimeType: "application/json", responseJsonSchema: opts.jsonSchema } : {}),
      },
    });
  } catch (err) {
    throw friendly(err);
  }

  if (res.promptFeedback?.blockReason) {
    throw new Error("Gemini declined this request. Try a different app name or website.");
  }
  const cand = res.candidates?.[0];
  for (const q of cand?.groundingMetadata?.webSearchQueries ?? []) opts.emit({ type: "search", query: q });
  for (const m of cand?.urlContextMetadata?.urlMetadata ?? []) {
    if (!m.retrievedUrl) continue;
    const ok = m.urlRetrievalStatus === UrlRetrievalStatus.URL_RETRIEVAL_STATUS_SUCCESS;
    if (ok) {
      if (opts.urls.get(m.retrievedUrl) !== "ok") opts.emit({ type: "fetch", url: m.retrievedUrl });
      opts.urls.set(m.retrievedUrl, "ok");
    } else if (!opts.urls.has(m.retrievedUrl)) {
      opts.urls.set(m.retrievedUrl, "failed");
    }
  }
  const reason = cand?.finishReason;
  if (reason === "SAFETY" || reason === "PROHIBITED_CONTENT" || reason === "BLOCKLIST") {
    throw new Error("Gemini declined this request. Try a different app name or website.");
  }
  if (reason === "MAX_TOKENS") throw new Error("The agent ran out of room before finishing. Please try again.");
  return res.text ?? "";
}

/** Pulls the JSON object out of a reply, whether it is fenced or bare. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/**
 * Small, safe repairs before validation: allowed values are lowercased, and "tested"
 * becomes "sourced" so the guide is not thrown away. sanitizeAgentGuide then makes it
 * uncertain if it cites nothing valid. The agent can still never mark anything Tested.
 */
export function coerce(value: unknown, schema: Record<string, unknown>): unknown {
  if (schema.type === "string" && Array.isArray(schema.enum) && typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "tested" && schema.enum.includes("sourced")) return "sourced";
    return schema.enum.includes(v) ? v : value;
  }
  if (schema.type === "array" && Array.isArray(value)) {
    return value.map((v) => coerce(v, schema.items as Record<string, unknown>));
  }
  if (schema.type === "object" && value && typeof value === "object" && !Array.isArray(value)) {
    const props = schema.properties as Record<string, Record<string, unknown>>;
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, props[k] ? coerce(v, props[k]) : v])
    );
  }
  return value;
}

/**
 * Search grounding on Gemini 2.5 cannot be combined with structured output, so the
 * research call answers in a JSON code block. If that is not valid, one extra call
 * with no tools reformats the same answer under the schema. It adds no facts.
 */
async function toShape(text: string, schema: ShapeSchema, emit: Emit, urls: UrlLog): Promise<unknown> {
  const sch = schema as unknown as Record<string, unknown>;
  const first = coerce(extractJson(text), sch);
  if (hasShape(first, schema)) return first;
  const fixed = await call({
    system: "You convert notes into JSON that matches the given schema. Use only facts and URLs that appear in the notes. Do not add anything.",
    userText: `Notes:\n${text}`,
    jsonSchema: toGeminiSchema(schema),
    emit,
    urls,
  });
  const second = coerce(extractJson(fixed), sch);
  if (hasShape(second, schema)) return second;
  throw new Error("The agent's answer was incomplete. Please try again.");
}

type RawGuide = Omit<Guide, "slug" | "checks" | "lastChecked" | "generatedBy" | "sources"> & {
  sources: { id: string; title: string; url: string }[];
};

export async function generateGuide(input: { app: string; website?: string }, emit: Emit): Promise<Guide> {
  const today = new Date().toISOString().slice(0, 10);
  const target = input.website ? `${input.app} (${input.website})` : input.app;
  const urls: UrlLog = new Map();

  emit({ type: "status", message: `Researching ${target}` });
  const researchText = await call({
    system: RESEARCH_SYSTEM,
    userText: `Write the OAuth app setup and approval guide for: ${target}. Today is ${today}.`,
    tools: [{ googleSearch: {} }, { urlContext: {} }],
    emit,
    urls,
  });
  const raw = (await toShape(researchText, guideInputSchema, emit, urls)) as RawGuide;

  let guide: Guide = sanitizeAgentGuide({
    ...raw,
    slug: raw.app.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    sources: raw.sources.map((s) => ({ ...s, readOn: today })),
    checks: [],
    lastChecked: today,
    generatedBy: "agent",
  });

  emit({ type: "status", message: "Checking the main claims against their sources" });
  let checks: Check[];
  try {
    const sourceList = guide.sources.slice(0, 20).map((s) => `${s.id}: ${s.url}`).join("\n");
    const checkText = await call({
      system: CHECK_SYSTEM,
      userText: `Source pages (read them with the URL context tool):\n${sourceList}\n\nGuide to check:\n${JSON.stringify(guide, null, 2)}`,
      tools: [{ urlContext: {} }],
      emit,
      urls,
    });
    checks = ((await toShape(checkText, checksInputSchema, emit, urls)) as { checks: Check[] }).checks;
  } catch (err) {
    checks = [{ claim: "Fact check", result: "unverified", note: `The check did not finish: ${(err as Error).message}` }];
  }

  // A source that Gemini tried to open and could not, in any call, is dropped, so any claim
  // that leaned only on it becomes uncertain. This catches made-up or dead links.
  const dead = guide.sources.filter((s) => urls.get(s.url) === "failed");
  if (dead.length) {
    const deadIds = new Set(dead.map((s) => s.id));
    guide = sanitizeAgentGuide({ ...guide, sources: guide.sources.filter((s) => !deadIds.has(s.id)) });
    checks.push({
      claim: "Every cited page opens",
      result: "corrected",
      note: `${dead.length} cited page${dead.length > 1 ? "s" : ""} could not be opened and ${dead.length > 1 ? "were" : "was"} removed: ${dead.map((s) => s.url).join(", ")}. Claims that relied only on ${dead.length > 1 ? "them" : "it"} are now marked uncertain.`,
    });
  }

  return { ...guide, checks };
}
