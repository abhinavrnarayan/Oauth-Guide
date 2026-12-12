// JSON Schema for the submit_guide tool. Strict tool use requires every
// property to be listed in "required" and additionalProperties to be false.
const evidence = { type: "string", enum: ["sourced", "uncertain"] };
const sourceIds = { type: "array", items: { type: "string" } };

export const guideInputSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "app", "website", "developerPortal", "composioManaged", "difficulty", "verdict",
    "timeToTesting", "timeToProduction", "dataAccessNote", "blockers", "steps", "sources",
  ],
  properties: {
    app: { type: "string", description: "The app's name as developers know it." },
    website: { type: "string" },
    developerPortal: { type: "string", description: "Where developers create the OAuth app." },
    composioManaged: { type: "string", enum: ["yes", "no", "unknown"] },
    difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
    verdict: { type: "string", description: "Two sentences: how hard this is and the main reason." },
    timeToTesting: { type: "string" },
    timeToProduction: { type: "string" },
    dataAccessNote: { type: "string" },
    blockers: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["title", "detail", "evidence", "sourceIds"],
        properties: { title: { type: "string" }, detail: { type: "string" }, evidence, sourceIds },
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["phase", "owner", "title", "detail", "evidence", "sourceIds"],
        properties: {
          phase: { type: "string", enum: ["testing", "production"] },
          owner: { type: "string", enum: ["you", "provider"] },
          title: { type: "string" }, detail: { type: "string" }, evidence, sourceIds,
        },
      },
    },
    sources: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["id", "title", "url"],
        properties: { id: { type: "string" }, title: { type: "string" }, url: { type: "string" } },
      },
    },
  },
} as const;

export const checksInputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["checks"],
  properties: {
    checks: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["claim", "result", "note"],
        properties: {
          claim: { type: "string" },
          result: { type: "string", enum: ["confirmed", "corrected", "unverified"] },
          note: { type: "string" },
        },
      },
    },
  },
} as const;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);

/** Checks a tool input against the schema's required keys, so a truncated or malformed input is caught. */
export function hasShape(input: unknown, schema: { required: readonly string[]; properties: Obj }): boolean {
  if (!isObj(input)) return false;
  for (const key of schema.required) {
    if (!(key in input)) return false;
    const prop = schema.properties[key] as Obj;
    const val = input[key];
    if (prop.type === "string" && typeof val !== "string") return false;
    if (prop.type === "array") {
      if (!Array.isArray(val)) return false;
      const items = prop.items as Obj;
      if (items.type === "object") {
        for (const it of val) if (!hasShape(it, items as { required: readonly string[]; properties: Obj })) return false;
      }
    }
  }
  return true;
}
