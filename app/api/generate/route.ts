import { generateGuide, type AgentEvent } from "@/lib/agent";
import { parseInput } from "@/lib/input";
import type { Guide } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

// Known limit: both maps live in one server instance. Use a shared store such as Redis if this gets real traffic.
const CACHE_MS = 60 * 60 * 1000;
const cache = new Map<string, { at: number; guide: Guide }>();
const WINDOW_MS = 60 * 60 * 1000;
const PER_VISITOR = 10;
const visits = new Map<string, number[]>();

function overLimit(visitor: string): boolean {
  const now = Date.now();
  const recent = (visits.get(visitor) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_VISITOR) return true;
  if (visits.size > 5000) visits.clear();
  visits.set(visitor, [...recent, now]);
  return false;
}

export async function POST(req: Request) {
  let body: { app?: unknown; website?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object") return Response.json({ error: "Send JSON with an app name or a website." }, { status: 400 });
  const input = parseInput(typeof body.app === "string" ? body.app : "", typeof body.website === "string" ? body.website : "");
  if ("error" in input) return Response.json(input, { status: 400 });
  if (!process.env.GEMINI_API_KEY) {
    return Response.json(
      { error: "Live generation is not set up on this deployment. Set GEMINI_API_KEY (a free key from Google AI Studio)." },
      { status: 503 }
    );
  }

  const key = JSON.stringify([input.app?.toLowerCase(), input.website?.toLowerCase()]);
  const hit = cache.get(key);
  const cached = hit && Date.now() - hit.at < CACHE_MS ? hit : undefined;
  if (!cached && overLimit(req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local")) {
    return Response.json({ error: `You can generate ${PER_VISITOR} guides an hour. Please try again later.` }, { status: 429 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: AgentEvent) => {
        if (!req.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      };
      try {
        if (cached) {
          emit({ type: "status", message: `Using the guide the agent wrote ${Math.max(1, Math.round((Date.now() - cached.at) / 60000))} min ago` });
          emit({ type: "guide", guide: cached.guide });
        } else {
          const guide = await generateGuide(input, emit, req.signal);
          if (cache.size > 200) cache.clear();
          cache.set(key, { at: Date.now(), guide });
          emit({ type: "guide", guide });
        }
      } catch (err) {
        emit({ type: "error", message: (err as Error).message || "Something went wrong." });
      } finally {
        if (!req.signal.aborted) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
