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

- It runs on Google's Gemini API free tier. It uses Grounding with Google Search to find pages and the URL context tool to read them, and is told to read the provider's own pages rather than rely on snippets or memory.
- Its answer is checked against a fixed JSON schema (keys, types and allowed values). If the reply does not match, one extra call with no tools reformats it under Gemini's structured output, using only what the first reply said.
- Its output is cleaned before display: it can never mark anything Tested, a claim marked Sourced that cites no valid https source becomes Uncertain, and invalid sources are dropped.
- A second pass picks the three claims a developer would rely on most and checks each against its cited page, recording confirmed, corrected or unverified.
- Any cited page that Gemini's URL context tool tried and failed to open is removed, and claims that relied only on it become Uncertain. This catches made-up or dead links.
- Shared links carry the whole guide in the URL fragment, so nothing is stored on the server. Anything loaded from a link is cleaned the same way.

## Run it

Requires Node 20 or later.

```bash
npm install
cp .env.example .env.local   # then add your Gemini API key
npm run dev
```

- The library works with no keys.
- Live generation needs `GEMINI_API_KEY`, a free key from [Google AI Studio](https://aistudio.google.com/api-keys). No billing account is needed.
- `GEMINI_MODEL` is optional and defaults to `gemini-2.5-flash-lite`. On the free tier, [Gemini's pricing page](https://ai.google.dev/gemini-api/docs/pricing) lists Grounding with Google Search as free for Gemini 2.5 Flash-Lite (up to 500 requests a day) and as not available for the newer Flash models, so a newer model would fail at the search step unless the key has billing turned on.
- `npm run check-guides` checks every library guide for evidence labels, source references and https links.
- Deploys to Vercel as is. The generate route allows up to 300 seconds.

Add a guide by dropping a JSON file in `data/guides/` and adding it to `lib/guides.ts`. The format is in `lib/types.ts`.

## Limitations

- **Nothing is Tested yet.** Library guides are Sourced from official docs read on 2026-12-12. Turning claims into Tested means creating apps on real developer accounts.
- **Review times are what providers publish,** not what developers experience. Real waits can be longer.
- **The agent can be wrong.** The fact check catches some errors, but a "corrected" check does not rewrite the guide. Read it before relying on it.
- **Generation takes about a minute or two** and runs two to four Gemini calls, one of them with Google Search. The free tier has per-minute and daily request limits, so heavy use will hit them and the page will say so. There is no rate limiting or caching yet.
- **Free tier data use.** On the Gemini API free tier, Google says prompts and responses are used to improve its products. The prompts here hold only public app names and public docs, but a deployment that takes private input should use a paid key.
- **A small, fast model.** Gemini 2.5 Flash-Lite is chosen because its free tier includes Search. A larger model would likely write better guides; set `GEMINI_MODEL` on a key with billing turned on.
- **The model can decline a request.** The app shows an error and asks for a different input.
- **Composio managed status** is read from Composio's public list and can go out of date.

## What I'd build next

- A freshness job that re-checks each guide's sources weekly and flags changes.
- Save generated guides into the library after a person reviews them.
- A "Tested" workflow: a short checklist a person completes when they actually create the app, which upgrades claims.
- Rank the 546 bring your own toolkits by demand and generate those first.

<!-- [ARN: add a line on why you chose this approach, or anything from your own setup attempts] -->
