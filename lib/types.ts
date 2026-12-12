export type Evidence = "tested" | "sourced" | "uncertain";
export type Difficulty = "easy" | "medium" | "hard";
export type Phase = "testing" | "production";
export type Owner = "you" | "provider";

export interface Source {
  id: string;
  title: string;
  url: string;
  readOn: string; // YYYY-MM-DD
}

export interface Blocker {
  title: string;
  detail: string;
  evidence: Evidence;
  sourceIds: string[];
}

export interface Step {
  phase: Phase;
  owner: Owner; // "you" = the developer does it, "provider" = the provider reviews or waits
  title: string;
  detail: string;
  evidence: Evidence;
  sourceIds: string[];
}

export interface Check {
  claim: string;
  result: "confirmed" | "corrected" | "unverified";
  note: string;
}

export interface Guide {
  slug: string;
  app: string;
  website: string;
  developerPortal: string;
  composioManaged: "yes" | "no" | "unknown";
  difficulty: Difficulty;
  verdict: string;
  timeToTesting: string;
  timeToProduction: string;
  dataAccessNote: string;
  blockers: Blocker[];
  steps: Step[];
  sources: Source[];
  checks: Check[];
  lastChecked: string; // YYYY-MM-DD
  generatedBy: "library" | "agent";
}
