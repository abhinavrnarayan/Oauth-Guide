export interface AgentInput {
  app?: string;
  website?: string;
}

/** "zoom.us", "https://zoom.us/docs" and "www.zoom.us" are sites. "Zoom" and "Google Drive" are not. */
export function toSite(raw: string): string | undefined {
  const s = raw.trim();
  if (!s || /\s/.test(s)) return undefined;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!/\.[a-z][a-z0-9-]+$/i.test(u.hostname)) return undefined;
    return `https://${u.hostname}${u.pathname === "/" ? "" : u.pathname}`;
  } catch {
    return undefined;
  }
}

/** The main field takes a name or a website. The second field is an optional website. */
export function parseInput(appRaw: string, websiteRaw: string): AgentInput | { error: string } {
  const app = appRaw.trim().slice(0, 200);
  const site = websiteRaw.trim().slice(0, 200);
  const website = site ? toSite(site) : undefined;
  if (site && !website) return { error: "That website does not look right. Use a form such as zoom.us or https://zoom.us." };
  if (!app && !website) return { error: "Enter an app name or a website." };
  const fromApp = toSite(app);
  // "monday.com" is a name and a site, so a bare domain fills both. A full URL is only a site.
  if (fromApp) return { app: /^https?:|\/|^www\./i.test(app) ? undefined : app, website: website ?? fromApp };
  return { app: app.slice(0, 80) || undefined, website };
}
