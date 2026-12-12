import gmail from "@/data/guides/gmail.json";
import slack from "@/data/guides/slack.json";
import hubspot from "@/data/guides/hubspot.json";
import notion from "@/data/guides/notion.json";
import xero from "@/data/guides/xero.json";
import type { Guide } from "./types";

export const guides = [gmail, slack, hubspot, notion, xero] as Guide[];

export function getGuide(slug: string): Guide | undefined {
  return guides.find((g) => g.slug === slug);
}
