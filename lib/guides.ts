import gmail from "@/data/guides/gmail.json";
import slack from "@/data/guides/slack.json";
import docusign from "@/data/guides/docusign.json";
import hubspot from "@/data/guides/hubspot.json";
import xero from "@/data/guides/xero.json";
import notion from "@/data/guides/notion.json";
import linear from "@/data/guides/linear.json";
import type { Guide } from "./types";
import { toSite } from "./input";

export const guides = [gmail, slack, docusign, hubspot, xero, notion, linear] as unknown as Guide[];

export function getGuide(slug: string): Guide | undefined {
  return guides.find((g) => g.slug === slug);
}

export function findLibraryMatch(query: string): Guide | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const site = toSite(q);
  const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");
  return guides.find(
    (g) =>
      g.slug === q ||
      g.app.toLowerCase() === q ||
      g.app.toLowerCase().startsWith(q + " ") ||
      // Compare whole host names. A part match would send "x" to Xero and "com" to the first guide.
      // google.com is many products, so Google's site alone does not mean Gmail.
      (site !== undefined && host(site) !== "google.com" && [host(g.website), host(g.developerPortal)].includes(host(site)))
  );
}
