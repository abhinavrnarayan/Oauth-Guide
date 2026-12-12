/** Splits off the first sentence. It is shown, and the rest opens on demand. */
export function splitLead(text: string): [string, string] {
  const m = text.trim().match(/^([\s\S]+?[.!?])\s+(?=["'“A-Z0-9])([\s\S]+)$/);
  return m ? [m[1], m[2]] : [text.trim(), ""];
}
