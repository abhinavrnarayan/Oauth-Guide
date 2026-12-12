// What can be tried against a provider without an account. Each function makes one harmless request.
import type { Attempt } from "./types";
import { readCapped, safeFetch } from "./fetchPage";

const today = () => new Date().toISOString().slice(0, 10);
const why = (err: unknown) => (err instanceof Error ? err.message : "unknown error");

/**
 * Sends an obviously fake client to the token endpoint. An OAuth error such as invalid_client
 * shows that the endpoint is live and speaks OAuth. No real credential is involved.
 */
export async function probeTokenEndpoint(url: string, signal?: AbortSignal): Promise<Attempt> {
  const what = `Sent a fake client ID to the token endpoint (${url})`;
  const on = today();
  try {
    const { res } = await safeFetch(url, {
      method: "POST",
      signal,
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: "readiness-probe",
        client_secret: "not-a-secret",
        code: "not-a-real-code",
        redirect_uri: "https://example.com/callback",
      }).toString(),
    });
    const body = await readCapped(res, 20_000);
    const code = body.match(/"(?:error|status|errorType|code|message)"\s*:\s*"([^"\\]{3,80})"/)?.[1];
    if (code && res.status !== 404)
      return { what, result: "worked", detail: `The endpoint is live. It rejected the fake request with "${code}" (HTTP ${res.status}), as it should.`, on };
    return { what, result: "failed", detail: `HTTP ${res.status} with no OAuth error in the reply, so this does not confirm the endpoint.`, on };
  } catch (err) {
    return { what, result: "failed", detail: `No usable reply: ${why(err)}.`, on };
  }
}

/**
 * Some providers run an MCP server that lets any agent register its own OAuth client (RFC 7591).
 * This only reads the public metadata. It returns null when there is no such server.
 */
export async function probeMcp(domains: string[], signal?: AbortSignal): Promise<{ attempt: Attempt; selfRegister: boolean; host: string } | null> {
  for (const domain of domains.slice(0, 4)) {
    const host = `mcp.${domain}`;
    try {
      const { res } = await safeFetch(`https://${host}/.well-known/oauth-authorization-server`, { signal });
      if (!res.ok) continue;
      const meta = JSON.parse(await readCapped(res, 50_000)) as { issuer?: unknown; registration_endpoint?: unknown };
      if (typeof meta.issuer !== "string") continue;
      const selfRegister = typeof meta.registration_endpoint === "string";
      return {
        host,
        selfRegister,
        attempt: {
          what: `Looked for an MCP server (https://${host})`,
          result: selfRegister ? "worked" : "blocked",
          detail: selfRegister ? "It exists, and it lets an agent register its own OAuth client." : "It exists, but it does not offer self-registration.",
          on: today(),
        },
      };
    } catch {
      // No MCP server on this domain
    }
  }
  return null;
}

/** Opens the developer portal signed out, to see how far an agent gets without an account. */
export async function probePortal(url: string, signal?: AbortSignal): Promise<Attempt> {
  const what = `Opened the developer portal signed out (${url})`;
  const on = today();
  try {
    const { res, url: end } = await safeFetch(url, { signal });
    const body = await readCapped(res, 400_000);
    const at = new URL(end);
    if (res.status === 404) return { what, result: "failed", detail: "The page returned HTTP 404.", on };
    if (end !== url && /login|signin|sign-in|accounts?\.|identity|\/auth\b|sso/i.test(at.host + at.pathname))
      return { what, result: "blocked", detail: `It redirected to a sign-in page on ${at.host}. A person must sign in here.`, on };
    if (res.status === 401 || res.status === 403) return { what, result: "blocked", detail: `HTTP ${res.status} without a signed-in session.`, on };
    if (/sign ?in|log ?in/i.test(body)) return { what, result: "blocked", detail: `The page opens (HTTP ${res.status}) and shows a sign-in prompt. An agent stops here without an account.`, on };
    return { what, result: "worked", detail: `The page opens (HTTP ${res.status}). A plain request cannot tell whether it asks for sign-in later.`, on };
  } catch (err) {
    return { what, result: "failed", detail: `Could not open it: ${why(err)}.`, on };
  }
}
