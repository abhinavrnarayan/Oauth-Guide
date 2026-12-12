import type { Guide } from "./types";

// A generated guide is shared by putting the whole guide in the URL fragment,
// so no database is needed and nothing is stored on the server.
export function encodeGuide(g: Guide): string {
  const bytes = new TextEncoder().encode(JSON.stringify(g));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeGuide(s: string): Guide | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Guide;
  } catch {
    return null;
  }
}
