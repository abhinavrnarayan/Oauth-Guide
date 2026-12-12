"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { decodeGuide } from "@/lib/share";
import { sanitizeAgentGuide } from "@/lib/validate";
import { hasShape, sharedGuideSchema } from "@/lib/schema";
import { GuideView } from "@/components/GuideView";
import type { Guide } from "@/lib/types";

export default function SharePage() {
  const [guide, setGuide] = useState<Guide | null | undefined>(undefined);

  useEffect(() => {
    const load = async () => {
      const raw = await decodeGuide(location.hash.slice(1));
      // Anyone can edit a link, so it is checked like agent output and always carries the agent label.
      if (!hasShape(raw, sharedGuideSchema)) return setGuide(null);
      // The config is code that people paste, so it is not taken from a link.
      // The shortcut is set by code after a live test, and a link cannot prove a test.
      setGuide(sanitizeAgentGuide({ ...(raw as Guide), setupArtifact: undefined, shortcut: undefined }));
    };
    void load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, []);

  if (guide === undefined) {
    return null;
  }

  if (guide === null) {
    return (
      <>
        <h1 className="lead">This link is cut short</h1>
        <p style={{ marginBottom: 18 }}>The whole guide is inside the link, and some chat tools shorten long links. Ask for it again, or for the Markdown copy.</p>
        <div className="actions">
          <Link href="/" className="btn secondary">
            See the library
          </Link>
          <Link href="/generate" className="btn">
            Research an app
          </Link>
        </div>
      </>
    );
  }

  return <GuideView guide={guide} shareMode="fragment" fromLink />;
}
