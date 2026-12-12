"use client";
import { useState } from "react";
import type { Guide } from "@/lib/types";
import { guideToMarkdown } from "@/lib/markdown";
import { encodeGuide } from "@/lib/share";

export function GuideActions({ guide, shareLink }: { guide: Guide; shareLink?: boolean }) {
  const [done, setDone] = useState("");
  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setDone(what);
    setTimeout(() => setDone(""), 2000);
  };
  return (
    <div className="row">
      <button className="secondary" onClick={() => copy(guideToMarkdown(guide), "Markdown copied")}>Copy as Markdown</button>
      {shareLink && (
        <button className="secondary" onClick={() => copy(`${location.origin}/share#${encodeGuide(guide)}`, "Link copied")}>
          Copy share link
        </button>
      )}
      <span className="muted small">{done}</span>
    </div>
  );
}
