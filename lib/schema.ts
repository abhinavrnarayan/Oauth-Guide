// JSON Schema for the guide the agent returns. It is shown to the model in the
// prompt, used for Gemini structured output when a reply needs reformatting,
// and checked on every reply with hasShape.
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
