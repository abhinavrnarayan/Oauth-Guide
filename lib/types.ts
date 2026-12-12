export type Evidence = "tested" | "sourced" | "uncertain";
export type Difficulty = "easy" | "medium" | "hard";
export type Phase = "testing" | "production";
export type Owner = "agent" | "you" | "provider";

export interface Source {
  id: string;
  title: string;
  url: string;
  readOn: string; // YYYY-MM-DD
}

/** Exact words copied from a source page. Code checks that the words are on the page. */
export interface Quote {
  sourceId: string;
  text: string;
}

/** Anything that carries an evidence label. "sourced" needs at least one quote. */
export interface Claim {
  evidence: Evidence;
  quotes: Quote[];
}

/** The fact the difficulty rating rests on: must the provider approve the app, and when? */
export interface Approval extends Claim {
  answer: string; // A few words, e.g. "Only after 25 installs"
  summary: string;
}

/** A faster route that skips the console or the review. */
export interface Shortcut extends Claim {
  title: string;
  detail: string;
}

export interface Blocker extends Claim {
  title: string;
  detail: string;
  workaround: string; // Our advice, not a provider statement
}

export interface Step extends Claim {
  phase: Phase;
  owner: Owner; // "agent" = AI/coding agent can prepare, "you" = human takeover, "provider" = provider review/wait
  title: string;
  detail: string;
}

export interface AgentHandoff {
  agentCanDo: string[];
  humanMustDo: string[];
}

export interface SetupArtifact {
  label: string;
  language: string;
  code: string;
  openWith?: string; // Provider URL that takes the URL-encoded code and opens a prefilled "create app" page
}

export interface Check {
  claim: string;
  result: "confirmed" | "corrected" | "unverified";
  note: string;
}

/** Something that was really run against the provider, without an account. */
export interface Attempt {
  what: string;
  result: "worked" | "blocked" | "failed";
  detail: string;
  on: string; // YYYY-MM-DD
  byHand?: boolean; // Run once by us. The weekly check does not repeat it.
}

export interface Guide {
  slug: string;
  app: string;
  category?: string;
  website: string;
  developerPortal: string;
  authorizeUrl: string; // "" when not found
  tokenUrl: string; // "" when not found
  composioManaged: "yes" | "no" | "unknown";
  difficulty: Difficulty;
  verdict: string;
  approval: Approval;
  shortcut?: Shortcut;
  recommendedPath: string; // The first sentence is shown, the rest opens
  timeToTesting: string; // our estimate
  timeToProduction: string;
  effort: string; // our estimate
  dataAccessNote: string;
  agentHandoff: AgentHandoff;
  setupArtifact?: SetupArtifact;
  blockers: Blocker[];
  steps: Step[];
  sources: Source[];
  attempts: Attempt[];
  checks: Check[];
  lastChecked: string; // YYYY-MM-DD
  generatedBy: "library" | "agent";
}
