import Anthropic from "@anthropic-ai/sdk";
import type { Guide, Check } from "./types";
import { guideInputSchema, checksInputSchema, hasShape } from "./schema";
import { sanitizeAgentGuide } from "./validate";

export type AgentEvent =
  | { type: "status"; message: string }
  | { type: "search"; query: string }
  | { type: "fetch"; url: string }
  | { type: "guide"; guide: Guide }
  | { type: "error"; message: string };

type Emit = (e: AgentEvent) => void;

const COMPOSIO_MANAGED_LIST = "https://docs.composio.dev/toolkits/managed-auth";

const RESEARCH_SYSTEM = `You write OAuth app setup and approval guides for developers who need to connect their product to a third party app.

A developer reads the guide to decide how hard it is to get a working, approved OAuth app with this provider, how long it takes, and what will block them. Lead with that.

Research rules:
- Use the provider's own developer documentation, changelog and help center. Search, then fetch and read the actual pages. Do not rely on search snippets or on what you remember.
- Look for: how to create the OAuth app, consent or app review, scope tiers (sensitive or restricted scopes), user or install caps before approval, security assessments, marketplace or listing requirements, rate limits that differ for unapproved apps, and published review times.
- Check ${COMPOSIO_MANAGED_LIST} to see whether Composio offers a managed OAuth app for this toolkit. Answer "unknown" if you cannot tell.
- Prefer recent pages. If two sources disagree, use the provider's own page and say so in the detail.

Evidence rules, for every blocker and step:
- "sourced": an official page you fetched says it. List that page's source id.
- "uncertain": you inferred it, only a third party says it, or you could not find it. Say so in the detail.
- Never claim anything was tested. You cannot run the setup.

Difficulty:
- easy: self serve, no review needed for production.
- medium: works at small scale, but production needs a listing or review, or has caps or reduced limits until then.
- hard: mandatory review with a wait of weeks or more, a security assessment, or partner approval.

Write plainly. Keep the verdict to two sentences. Steps are concrete actions in order, split into the testing phase and the production phase, and say whether "you" (the developer) or the "provider" does each one. Give each source a short id like "s1".

When you are done, call submit_guide once with the full guide.`;

const CHECK_SYSTEM = `You fact check an OAuth setup guide another model wrote. Pick the three claims a developer would most rely on (difficulty, review time, caps or blockers). For each, fetch the cited page and check the exact claim.
Result "confirmed" if the page says it, "corrected" if the page says something different (give the correct fact in the note), "unverified" if you cannot reach or find it.
Then call submit_checks once.`;

function client() {
  return new Anthropic();
}

function model(): string {
  const m = process.env.CLAUDE_MODEL;
  if (!m) throw new Error("CLAUDE_MODEL is not set. Add a Claude model ID to your environment.");
  return m;
}

const webTools: Anthropic.ToolUnion[] = [
  { type: "web_search_20260318", name: "web_search", max_uses: 8 },
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 12 },
];

/**
 * Runs one agent loop until the model calls `finalTool`, handling pause_turn
 * (server tools hit their iteration limit) and nudging once if it ends without the tool.
 */
async function runUntilTool(opts: {
  system: string;
  userText: string;
  finalTool: Anthropic.Tool;
  schema: { required: readonly string[]; properties: Record<string, unknown> };
  emit: Emit;
  maxRounds?: number;
}): Promise<unknown> {
  const anthropic = client();
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: opts.userText }];
  let nudged = false;

  for (let round = 0; round < (opts.maxRounds ?? 8); round++) {
    const stream = anthropic.messages.stream({
      model: model(),
      max_tokens: 16000,
      system: opts.system,
      tools: [...webTools, opts.finalTool],
      tool_choice: { type: "auto" },
      messages,
    });

    stream.on("contentBlock", (block) => {
      if (block.type === "server_tool_use") {
        const input = block.input as { query?: string; url?: string };
        if (block.name === "web_search" && input.query) opts.emit({ type: "search", query: input.query });
        if (block.name === "web_fetch" && input.url) opts.emit({ type: "fetch", url: input.url });
      }
    });

    const msg = await stream.finalMessage();

    if (msg.stop_reason === "refusal") {
      throw new Error("The model declined this request. Try a different app name or website.");
    }

    const call = msg.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === opts.finalTool.name
    );
    if (call) {
      if (msg.stop_reason === "max_tokens" || !hasShape(call.input, opts.schema)) {
        throw new Error("The agent's answer was cut off or incomplete. Please try again.");
      }
      return call.input;
    }

    // Keep the full content, including server tool results, for the next round.
    messages.push({ role: "assistant", content: msg.content });

    if (msg.stop_reason === "pause_turn") continue;

    if (msg.stop_reason === "max_tokens") {
      throw new Error("The agent ran out of room before finishing. Please try again.");
    }

    if (nudged) break;
    nudged = true;
    messages.push({ role: "user", content: `Call ${opts.finalTool.name} now with what you have. Mark anything you could not confirm as uncertain.` });
  }
  throw new Error("The agent did not finish the guide.");
}

export async function generateGuide(input: { app: string; website?: string }, emit: Emit): Promise<Guide> {
  const today = new Date().toISOString().slice(0, 10);
  const target = input.website ? `${input.app} (${input.website})` : input.app;

  emit({ type: "status", message: `Researching ${target}` });
  const raw = (await runUntilTool({
    system: RESEARCH_SYSTEM,
    userText: `Write the OAuth app setup and approval guide for: ${target}. Today is ${today}.`,
    finalTool: {
      name: "submit_guide",
      description: "Submit the finished guide. Call once.",
      input_schema: guideInputSchema as unknown as Anthropic.Tool.InputSchema,
      strict: true,
      eager_input_streaming: true,
    },
    schema: guideInputSchema,
    emit,
  })) as Omit<Guide, "slug" | "checks" | "lastChecked" | "generatedBy" | "sources"> & {
    sources: { id: string; title: string; url: string }[];
  };

  let guide: Guide = sanitizeAgentGuide({
    ...raw,
    slug: raw.app.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    sources: raw.sources.map((s) => ({ ...s, readOn: today })),
    checks: [],
    lastChecked: today,
    generatedBy: "agent",
  });

  emit({ type: "status", message: "Checking the main claims against their sources" });
  try {
    const checked = (await runUntilTool({
      system: CHECK_SYSTEM,
      userText: `Guide to check:\n${JSON.stringify(guide, null, 2)}`,
      finalTool: {
        name: "submit_checks",
        description: "Submit the fact check results. Call once.",
        input_schema: checksInputSchema as unknown as Anthropic.Tool.InputSchema,
        strict: true,
        eager_input_streaming: true,
      },
      schema: checksInputSchema,
      emit,
      maxRounds: 5,
    })) as { checks: Check[] };
    guide = { ...guide, checks: checked.checks };
  } catch (err) {
    guide = {
      ...guide,
      checks: [{ claim: "Fact check", result: "unverified", note: `The check did not finish: ${(err as Error).message}` }],
    };
  }

  return guide;
}
