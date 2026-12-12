import { generateGuide, type AgentEvent } from "@/lib/agent";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  let body: { app?: unknown; website?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Send JSON with an app name." }, { status: 400 });
  }
  const app = typeof body.app === "string" ? body.app.trim().slice(0, 80) : "";
  const websiteRaw = typeof body.website === "string" ? body.website.trim().slice(0, 200) : "";
  if (!app) return Response.json({ error: "Enter an app name." }, { status: 400 });
  if (websiteRaw && !/^https?:\/\/[^\s]+$/.test(websiteRaw)) {
    return Response.json({ error: "The website should start with https://" }, { status: 400 });
  }
  if (!process.env.ANTHROPIC_API_KEY || !process.env.CLAUDE_MODEL) {
    return Response.json(
      { error: "Live generation is not set up on this deployment. Set ANTHROPIC_API_KEY and CLAUDE_MODEL." },
      { status: 503 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: AgentEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        const guide = await generateGuide({ app, website: websiteRaw || undefined }, emit);
        emit({ type: "guide", guide });
      } catch (err) {
        emit({ type: "error", message: (err as Error).message || "Something went wrong." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
