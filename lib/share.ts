import type { Guide } from "./types";

// A generated guide is shared by putting the whole guide, compressed, in the URL fragment.
// No database is needed, and the fragment is never sent to the server.
async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());
}

export async function encodeGuide(g: Guide): Promise<string> {
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(g)), new CompressionStream("deflate-raw"));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The result is untrusted. Check its shape before you use it. */
export async function decodeGuide(s: string): Promise<unknown> {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = await pipe(Uint8Array.from(bin, (c) => c.charCodeAt(0)), new DecompressionStream("deflate-raw"));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
