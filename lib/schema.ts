// JSON Schemas for the agent's answers. Gemini is asked to follow them, and hasShape checks every reply.
const evidence = { type: "string", enum: ["sourced", "uncertain"] };
const quotes = {
  type: "array",
  description: "One or two quotes. Leave empty when evidence is uncertain and no page covers it.",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["sourceId", "text"],
    properties: {
      sourceId: { type: "string", description: "id of a source in sources" },
      text: { type: "string", description: "One sentence copied word for word from that page. It must state the claim by itself." },
    },
  },
};

export const guideInputSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "app",
    "category",
    "website",
    "developerPortal",
    "authorizeUrl",
    "tokenUrl",
    "difficulty",
    "verdict",
    "approval",
    "recommendedPath",
    "timeToTesting",
    "timeToProduction",
    "effort",
    "dataAccessNote",
    "agentHandoff",
    "blockers",
    "steps",
    "sources",
  ],
  properties: {
    app: { type: "string", description: "The app's name as developers know it." },
    category: { type: "string", description: "Short category, e.g. Email, Messaging, CRM, Accounting, Project Management, eSignature." },
    website: { type: "string" },
    developerPortal: { type: "string", description: "Full https URL where developers create the OAuth app." },
    authorizeUrl: { type: "string", description: "Full https OAuth authorization URL from the docs, without query parameters. Empty string if the pages do not show it." },
    tokenUrl: { type: "string", description: "Full https OAuth token URL from the docs. Empty string if the pages do not show it." },
    difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
    verdict: { type: "string", description: "One sentence, at most 16 words: what it takes to launch." },
    approval: {
      type: "object",
      additionalProperties: false,
      required: ["answer", "summary", "evidence", "quotes"],
      properties: {
        answer: { type: "string", description: "Answer to 'Do you need approval?' in 2 to 6 words, e.g. 'Only after 25 installs', 'Yes, before any customer', 'No', 'Not stated in the docs'." },
        summary: { type: "string", description: "One or two sentences: must the provider review or approve the app before users outside the developer's own account can connect, and at what point?" },
        evidence,
        quotes,
      },
    },
    recommendedPath: { type: "string", description: "Two short sentences. The first says what to do today, in at most 16 words. The second says how to order testing and approval." },
    timeToTesting: { type: "string", description: "Your estimate, e.g. '45 min'." },
    timeToProduction: { type: "string", description: "At most 5 words, e.g. 'Same day' or 'Up to 12 weeks'. Use the review time the provider publishes. Write 'Not published' if it is not on the pages." },
    effort: { type: "string", description: "Your estimate of hands-on work, at most 4 words, e.g. '2 to 4 hours'. Not the waiting time." },
    dataAccessNote: { type: "string", description: "Key scope tiers, rate limits, or permission constraints." },
    agentHandoff: {
      type: "object",
      additionalProperties: false,
      required: ["agentCanDo", "humanMustDo"],
      properties: {
        agentCanDo: {
          type: "array",
          items: { type: "string" },
          description: "2 to 4 concrete setup tasks a coding or AI agent can prepare automatically (manifests, callback URLs, minimal scopes, token exchange, review drafts).",
        },
        humanMustDo: {
          type: "array",
          items: { type: "string" },
          description: "2 to 4 exact console gates where the human developer must take over (SSO/2FA login, legal terms, DNS verification, demo video, paid account or audit).",
        },
      },
    },
    blockers: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "detail", "workaround", "evidence", "quotes"],
        properties: {
          title: { type: "string", description: "At most 7 words. It must make sense alone, because the detail is hidden until opened." },
          detail: { type: "string", description: "One or two short sentences." },
          workaround: { type: "string", description: "Actionable guidance on how to proceed or unblock right now when hitting this blocker." },
          evidence,
          quotes,
        },
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["phase", "owner", "title", "detail", "evidence", "quotes"],
        properties: {
          phase: { type: "string", enum: ["testing", "production"] },
          owner: { type: "string", enum: ["agent", "you", "provider"] },
          title: { type: "string", description: "At most 7 words. It must make sense alone, because the detail is hidden until opened." },
          detail: { type: "string", description: "One or two short sentences." },
          evidence,
          quotes,
        },
      },
    },
    sources: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "title", "url"],
        properties: { id: { type: "string" }, title: { type: "string" }, url: { type: "string" } },
      },
    },
  },
} as const;

const text = { type: "string" };
const table = (keys: string[]) => ({
  type: "array",
  items: { type: "object", required: keys, properties: Object.fromEntries(keys.map((k) => [k, text])) },
});
/** A whole guide, as it arrives in a share link. */
export const sharedGuideSchema = {
  type: "object",
  required: [...guideInputSchema.required, "slug", "composioManaged", "lastChecked", "attempts", "checks"],
  properties: {
    ...guideInputSchema.properties,
    slug: text,
    lastChecked: text,
    composioManaged: { type: "string", enum: ["yes", "no", "unknown"] },
    attempts: table(["what", "result", "detail", "on"]),
    checks: table(["claim", "result", "note"]),
  },
};

/** First call: what the model already knows, used only to choose which pages to open. */
export const planSchema = {
  type: "object",
  additionalProperties: false,
  required: ["recognized", "app", "website", "officialDomains", "urls"],
  properties: {
    recognized: { type: "string", enum: ["yes", "no"], description: "yes only if you know this product, or the home page text shows what it is" },
    app: { type: "string", description: "The product name as developers know it" },
    website: { type: "string", description: "https home page" },
    officialDomains: { type: "array", items: { type: "string" }, description: "Registrable domains the provider itself controls and publishes on, e.g. zoom.us. Never shared hosts such as github.com or medium.com." },
    urls: { type: "array", items: { type: "string" }, description: "Up to 12 likely https pages on those domains" },
  },
} as const;

export const pickSchema = {
  type: "object",
  additionalProperties: false,
  required: ["urls"],
  properties: { urls: { type: "array", items: { type: "string" } } },
} as const;

/** Repair call: find the right words for a claim whose quote was not on its page. */
export const requoteSchema = {
  type: "object",
  additionalProperties: false,
  required: ["quotes"],
  properties: {
    quotes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "sourceId", "text"],
        properties: { id: { type: "string" }, sourceId: { type: "string" }, text: { type: "string", description: "One sentence copied word for word, or an empty string if no page states the claim" } },
      },
    },
  },
} as const;

/** Last call: does each quote really support the claim next to it? */
export const reviewSchema = {
  type: "object",
  additionalProperties: false,
  required: ["reviews"],
  properties: {
    reviews: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "supported", "reason", "rewrite"],
        properties: {
          id: { type: "string" },
          supported: { type: "string", enum: ["yes", "partly", "no"] },
          reason: { type: "string", description: "One short sentence. For partly or no, say what the passage does not show." },
          rewrite: { type: "string", description: "Only for partly: the claim's text again, keeping only what the passage supports. Otherwise an empty string." },
        },
      },
    },
  },
} as const;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);

export type ShapeSchema = { required: readonly string[]; properties: Obj };

/** Checks model output against the schema's required keys, types and allowed values, so a truncated or malformed answer is caught. */
export function hasShape(input: unknown, schema: ShapeSchema): boolean {
  if (!isObj(input)) return false;
  for (const key of schema.required) {
    if (!(key in input)) return false;
    const prop = schema.properties[key] as Obj;
    const val = input[key];
    if (prop.type === "string" && typeof val !== "string") return false;
    if (Array.isArray(prop.enum) && !prop.enum.includes(val)) return false;
    if (prop.type === "object") {
      if (!hasShape(val, prop as ShapeSchema)) return false;
    }
    if (prop.type === "array") {
      if (!Array.isArray(val)) return false;
      const items = prop.items as Obj;
      if (items.type === "object") {
        for (const it of val) if (!hasShape(it, items as ShapeSchema)) return false;
      }
      if (items.type === "string" && !val.every((v) => typeof v === "string")) return false;
    }
  }
  return true;
}
