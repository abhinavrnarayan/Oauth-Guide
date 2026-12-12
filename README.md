# OAuth Readiness Guides

A library of guides that tell a developer, for each provider, how hard it is to get an approved OAuth app, how long it takes, and what will block them. An agent writes new guides live from an app name or website.

- **Library:** Gmail, Slack, HubSpot, Notion and Xero, chosen to cover each difficulty level and both Composio managed and bring your own apps.
- **Live generation:** `/generate` runs an agent that researches the provider's own docs, writes a guide, then fact checks its main claims against the pages it cites. Generated guides can be copied as Markdown or shared by link.

## Why this shape

Composio manages OAuth apps for about 158 toolkits, and developers bring their own for about 546 more ([Composio managed auth](https://docs.composio.dev/toolkits/managed-auth)). Developers also bring their own app when they want their name on the consent screen, custom scopes or their own rate limits. Creating the app is rarely the hard part. The hard part is what happens after: review queues, user caps, security assessments and reduced limits for unapproved apps. So each guide:

1. **Leads with the decision:** difficulty, time to a working test app, time to production, and whether Composio already has a managed app.
2. **Separates testing from production,** because a developer can usually start building the same day, and the approval wait is what they need to plan around.
3. **Puts blockers before steps,** since those are what change a roadmap.
4. **Marks every claim** as **Tested** (someone did it hands-on), **Sourced** (the provider's own page says it, linked) or **Uncertain** (inferred, third party, or not found).
5. **Shows when it was checked,** because these rules change often. Slack's rate limits for non-Marketplace apps changed in May 2025, and HubSpot's install cap arrived in September 2025.

### Difficulty rubric

- **Easy:** self serve, no review needed for production.
- **Medium:** works at small scale, but production needs a listing or review, or has caps or reduced limits until then.
- **Hard:** mandatory review with a wait of weeks or more, a security assessment, or partner approval.

### How the agent stays honest

- It uses web search and web fetch and is told to read the provider's own pages rather than rely on snippets or memory.
- It returns the guide through a strict tool schema, so the output always has the same shape.
- Its output is cleaned before display: it can never mark anything Tested, a claim marked Sourced that cites no valid https source becomes Uncertain, and invalid sources are dropped.
- A second pass picks the three claims a developer would rely on most and checks each against its cited page, recording confirmed, corrected or unverified.
- Shared links carry the whole guide in the URL fragment, so nothing is stored on the server. Anything loaded from a link is cleaned the same way.

## Run it

Requires Node 20 or later.

```bash
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev
```

- The library works with no keys.
- Live generation needs `ANTHROPIC_API_KEY` and `CLAUDE_MODEL`, a current Claude model ID from [Anthropic's models page](https://docs.claude.com/en/docs/about-claude/models).
- `npm run check-guides` checks every library guide for evidence labels, source references and https links.
- Deploys to Vercel as is. The generate route allows up to 300 seconds.

Add a guide by dropping a JSON file in `data/guides/` and adding it to `lib/guides.ts`. The format is in `lib/types.ts`.

## Limitations

- **Nothing is Tested yet.** Library guides are Sourced from official docs read on 2026-12-12. Turning claims into Tested means creating apps on real developer accounts.
- **Review times are what providers publish,** not what developers experience. Real waits can be longer.
- **The agent can be wrong.** The fact check catches some errors, but a "corrected" check does not rewrite the guide. Read it before relying on it.
- **Generation takes one to three minutes** and costs API usage per run. There is no rate limiting or caching yet.
- **The model can decline a request.** The app shows an error and asks for a different input.
- **Composio managed status** is read from Composio's public list and can go out of date.

## What I'd build next

- A freshness job that re-checks each guide's sources weekly and flags changes.
- Save generated guides into the library after a person reviews them.
- A "Tested" workflow: a short checklist a person completes when they actually create the app, which upgrades claims.
- Rank the 546 bring your own toolkits by demand and generate those first.

<!-- [ARN: add a line on why you chose this approach, or anything from your own setup attempts] -->
