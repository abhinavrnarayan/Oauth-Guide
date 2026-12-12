import type { Evidence as E } from "@/lib/types";

const label: Record<E, string> = { tested: "Tested", sourced: "Sourced", uncertain: "Uncertain" };

export function Evidence({ value }: { value: E }) {
  return <span className={`pill ev-${value}`} title={hint[value]}>{label[value]}</span>;
}

const hint: Record<E, string> = {
  tested: "Someone did this hands-on",
  sourced: "Stated on the provider's own page, linked",
  uncertain: "Inferred, third party, or not found",
};

export function Difficulty({ value }: { value: "easy" | "medium" | "hard" }) {
  return <span className={`pill d-${value}`}>{value}</span>;
}
