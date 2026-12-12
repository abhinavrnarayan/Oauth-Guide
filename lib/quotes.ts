// The evidence check that does not depend on a model: are these exact words on this page?

/** Reduces text to lowercase words, so markup, punctuation and line breaks cannot hide a match. */
export function normalize(s: string): string {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1") // markdown links keep their label
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’']/g, "")
    .replace(/[^\p{L}\p{N}$%]+/gu, " ")
    .trim();
}

const MIN_WORDS = 4;

/** True when the quote is on the page. "..." may join parts, which must appear in the same order. */
export function quoteIsOnPage(quote: string, normalizedPage: string): boolean {
  const parts = quote.split(/\.\.\.|…/).map(normalize).filter(Boolean);
  if (!parts.length) return false;
  const page = ` ${normalizedPage} `;
  let from = 0;
  for (const part of parts) {
    if (part.split(" ").length < MIN_WORDS) return false;
    const at = page.indexOf(` ${part} `, from);
    if (at < 0) return false;
    from = at + part.length;
  }
  return true;
}
