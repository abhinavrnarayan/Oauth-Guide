// Reads public documentation pages for the agent and for `check-guides --live`.
// The URLs come from a model or a visitor, so every hop is checked before it is opened.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

export interface Page {
  url: string; // final URL, after redirects
  title: string;
  text: string;
  links: { url: string; text: string }[];
}
export type PageResult = { ok: true; page: Page } | { ok: false; url: string; reason: string };

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 3_000_000;
const HEADERS = {
  "user-agent": "Mozilla/5.0 (compatible; OAuthReadinessGuides/1.0)",
  accept: "text/html,text/markdown,text/plain;q=0.9,*/*;q=0.5",
  "accept-language": "en",
};

const blocked = new BlockList();
const V4: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
];
const V6: [string, number][] = [["::", 128], ["::1", 128], ["64:ff9b:1::", 48], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]];
for (const [net, bits] of V4) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of V6) blocked.addSubnet(net, bits, "ipv6");

export function isPrivateAddress(ip: string): boolean {
  // IPv4 inside IPv6: mapped (::ffff:) and NAT64 (64:ff9b::), which many mobile networks return for every IPv4 site.
  const inner = ip.match(/^(?:::ffff:|64:ff9b::)(.+)$/i)?.[1];
  if (inner) {
    const hex = inner.match(/^(?:([0-9a-f]{1,4}):)?([0-9a-f]{1,4})$/i);
    const v4 = hex ? [hex[1] ?? "0", hex[2]].flatMap((h) => [parseInt(h, 16) >> 8, parseInt(h, 16) & 255]).join(".") : inner;
    return isIP(v4) === 4 ? blocked.check(v4, "ipv4") : true;
  }
  return blocked.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
}

/** Only public https hosts. Stops a supplied URL from reaching the server's own network. */
// Known limit: DNS is checked before fetch, so a rebinding host could still slip through. Pin the address in a custom dispatcher if this ever runs inside a private network.
export async function assertPublicUrl(raw: string): Promise<void> {
  const u = new URL(raw);
  if (u.protocol !== "https:" || u.username || u.password || u.port) throw new Error("not a plain https URL");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("not a public address");
}

/** fetch with the public-address check repeated on every redirect. */
export async function safeFetch(raw: string, init: RequestInit = {}): Promise<{ res: Response; url: string }> {
  let url = raw;
  for (let hop = 0; hop < 6; hop++) {
    await assertPublicUrl(url);
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const res = await fetch(url, {
      ...init,
      headers: { ...HEADERS, ...(init.headers as Record<string, string>) },
      redirect: "manual",
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
    });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next || (init.method ?? "GET") !== "GET") return { res, url };
    await res.body?.cancel();
    url = new URL(next, url).href;
  }
  throw new Error("too many redirects");
}

export async function readCapped(res: Response, max = MAX_BYTES): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let out = "";
  for (let size = 0; size < max; ) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.byteLength;
    out += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return out;
}

const char = (n: number, fallback: string) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : fallback);
const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => char(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d) => char(Number(d), m))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;|&[lr]dquo;/g, '"')
    .replace(/&[lr]squo;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

// Docs sites ship their page data as huge one-line JSON or code. It is not readable text.
const dropBlobs = (t: string) =>
  t
    .split("\n")
    .filter((l) => l.length < 4000 || !/\{"|_jsxs?\(|=>/.test(l))
    .join("\n");

export function htmlToText(html: string): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|li|h[1-6]|tr|div|td|th|pre|section|dt|dd)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return dropBlobs(decodeEntities(text))
    .replace(/[ \t\r\f\v ​]+/g, " ")
    .replace(/ ?\n[ \n]*/g, "\n")
    .trim();
}

function extractLinks(body: string, base: string, isHtml: boolean): Page["links"] {
  const found: [string, string][] = isHtml
    ? [...body.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => [m[1], m[2]])
    : [...body.matchAll(/\[([^\]]+)\]\((https?:[^)\s]+|\/[^)\s]*)\)/g)].map((m) => [m[2], m[1]]);
  const seen = new Map<string, string>();
  for (const [href, label] of found) {
    try {
      const u = new URL(decodeEntities(href), base);
      u.hash = "";
      if (u.protocol === "https:" && !seen.has(u.href)) seen.set(u.href, htmlToText(label).replace(/\n/g, " ").slice(0, 100));
    } catch {
      // Not a usable link
    }
  }
  return [...seen].map(([url, text]) => ({ url, text }));
}

/** Every page a docs host lists in its sitemap. This is how the agent finds pages without a search engine. */
export async function sitemapLinks(host: string, signal?: AbortSignal): Promise<string[]> {
  const locs = async (url: string): Promise<string[]> => {
    try {
      const { res } = await safeFetch(url, { signal });
      if (!res.ok) return [];
      return [...(await readCapped(res)).matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*(https:[^<\]\s]+)/g)].map((m) => decodeEntities(m[1]));
    } catch {
      return [];
    }
  };
  const top = await locs(`https://${host}/sitemap.xml`);
  const children = top.filter((u) => /\.xml(\?|$)/.test(u)).sort((a, b) => Number(/doc|dev|api|help|en/i.test(b)) - Number(/doc|dev|api|help|en/i.test(a)));
  const nested = await Promise.all(children.slice(0, 4).map(locs));
  return [...top, ...nested.flat()].filter((u) => !/\.xml(\?|$)/.test(u));
}

export async function fetchPage(raw: string, signal?: AbortSignal): Promise<PageResult> {
  const fail = (reason: string): PageResult => ({ ok: false, url: raw, reason });
  try {
    const { res, url } = await safeFetch(raw, { signal });
    const type = res.headers.get("content-type") ?? "";
    if (res.status === 404 || res.status === 410 || (res.ok && !/text|html|json|xml/.test(type))) {
      await res.body?.cancel();
      return fail(res.ok ? `not a text page (${type || "unknown type"})` : `HTTP ${res.status}`);
    }
    const body = await readCapped(res);
    const isHtml = /html/.test(type) || /^\s*<(!doctype|html)/i.test(body);
    let text = isHtml ? htmlToText(body) : dropBlobs(body);
    const links = extractLinks(body, url, isHtml);
    let title = (isHtml ? htmlToText(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") : text.match(/^#\s+(.+)$/m)?.[1]) || new URL(url).pathname;
    // Some docs (Xero, for example) are empty until JavaScript runs, and some refuse plain clients.
    if (!res.ok || text.length < 600) {
      const rendered = await readRendered(url, signal);
      if (rendered) {
        text = rendered;
        title = rendered.match(/^Title: (.+)$/m)?.[1] ?? title;
        links.push(...extractLinks(rendered, url, false));
      } else if (!res.ok) return fail(`HTTP ${res.status}`);
    }
    // Some sites answer 200 for a missing page and only say so in the text.
    const missing = /couldn['’]t find (the|that|this) page|page (you['’]re looking for|you requested|was not found|could not be found|doesn['’]t exist|does not exist)/i;
    if (/^(404|page not found|not found)\b/i.test(title) || (text.length < 8000 && missing.test(text))) return fail("page not found");
    if (text.length < 80) return fail("no readable text");
    return { ok: true, page: { url, title: title.slice(0, 160), text, links } };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "could not open");
  }
}

/** r.jina.ai runs a public page's JavaScript and returns its text. It only ever receives public documentation URLs. */
async function readRendered(url: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const timeout = AbortSignal.timeout(30_000);
    const res = await fetch(`https://r.jina.ai/${url}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    const text = res.ok ? await readCapped(res) : "";
    return text.length > 400 && !/^Warning: Target URL returned error/m.test(text) ? text : null;
  } catch {
    return null;
  }
}
