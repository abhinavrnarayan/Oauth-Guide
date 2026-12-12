# OAuth Readiness Guides

A developer wants their users to connect an app. This tool tells them whether the provider must approve their OAuth app first, how long that takes, what will block them, and what to do next.

- **Library:** seven reviewed guides: Gmail, Slack, Docusign, HubSpot, Xero, Notion and Linear.
- **Live agent (`/generate`):** enter any app name or website. The agent reads the provider's own pages and writes a guide you can share.
- **Proof for each claim:** open any line to see the exact words from an official page. Code checks that those words are really on that page.
- **Shortcut finder:** some providers let an agent register its own OAuth app, with no console and no review. The agent looks for this in every app.

## Run it

Needs Node.js 22 or later.

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY for live generation
npm run dev
```

The library, search, Markdown copy and share links work without a key. Live generation needs a Gemini key from [Google AI Studio](https://aistudio.google.com/api-keys). A free key works, with no billing account.

```bash
npm test                          # unit tests
npm run check-guides              # structure of the library guides
npm run check-guides -- --live    # opens every source and finds every quote on its page
npm run build
```

To deploy on Vercel, set `GEMINI_API_KEY`. The generate route asks for up to 300 seconds.

## The problem, and what we decided

Two things are easy to confuse. The **provider OAuth app** is registered once by the developer. It holds the client ID, the redirect URI and the approval status. A **user connection** is made by each user, and it depends on that app. Composio offers [managed OAuth apps](https://docs.composio.dev/toolkits/managed-auth) for many toolkits. Developers bring their own app when there is no managed one, or when they need their own brand, scopes or limits.

To create a test app usually takes less than an hour. The trouble comes later, when the app must serve other companies' users. So:

1. **The first answer is "Do you need approval?"** It has its own evidence label, because the difficulty rating depends on it. If no page settles it, the guide says so.
2. **Hands-on effort and waiting time are separate.** A two-hour job with a ten-week queue needs a different plan from a two-day job with no queue.
3. **Blockers come before setup steps.** Each one has a "What to do". We do not suggest ways around a provider's terms.
4. **Each step has an owner:** automatable, console work for a person, or a provider wait. Slack and Linear guides can open the provider's "create app" page with the settings filled in.
5. **No evidence, no claim.** A normal claim has no label, because it has a quote. Only the exceptions are marked: Tested or Uncertain.
6. **One line first, the rest on demand.** A guide opens with about 160 words. Each line makes sense alone, and opens to the reason, the advice and the source. Text limits are checked in `npm run check-guides`, so guides cannot grow back into walls of text.

## How the agent works

1. **Find pages.** A model suggests likely pages. The agent also reads the docs site's `sitemap.xml`, `llms.txt` and links, then chooses what to open to fill the gaps. It opens pages only on the provider's own domains, plus Composio's page for that toolkit.
2. **Write.** A stronger model writes the guide from those pages only. Each claim must include a quote.
3. **Check the words (code).** If a quote is not on its page word for word, the agent gets one chance to find the right sentence. If that fails, the claim becomes Uncertain.
4. **Check the meaning (second model call).** Does the page support the whole claim? Extra facts are cut. Unsupported claims become Uncertain.
5. **Try it.** The agent opens the developer portal signed out, and sends a fake client ID to the token endpoint. A reply such as `invalid_client` shows that the endpoint is live. It also looks for an MCP server that accepts new OAuth clients from any agent.

Composio's managed status is read from Composio's page, not guessed by a model. If a Gemini model is missing, busy or out of quota, the next one is used.

The first version used Gemini's Google Search tool and asked a model to check its own sources. That failed in two ways. Search is not included in our free quota, so every run stopped. And in a test on Calendly, the model "confirmed" three claims from a home page that contained none of them. That is why code now checks the words.

## What we checked and corrected

We compared the first version of the library with the providers' pages. These were the most important errors:

| App | Rating | What the first version got wrong |
| :--- | :--- | :--- |
| Gmail | Hard | It put sending mail in the Restricted tier. `gmail.send` is Sensitive: about 10 business days and no security assessment. It also missed that Google allows Gmail scopes only for approved use cases. |
| Slack | Hard | It missed the entry rule: 10 active workspaces before you can submit. It also repeated a GitHub issue about old installs that Slack's own page contradicts. |
| Docusign | Hard, was Medium | It missed that a public integration must join the Docusign Partner Program. |
| HubSpot | Medium | It recommended Composio's managed app for scale. That app still awaits HubSpot approval and shows users a warning. It also missed the extra rule for AI connectors. |
| Xero | Medium | It missed the plans: 5 free connections, then 35 AUD a month. It also missed the ban on AI training with Xero data. |
| Notion | Easy | It listed a requirement from a page that no longer exists. |
| Linear | Easy | It marked "no review" as confirmed from a page that does not say it. It also missed that `actor=app` needs a workspace admin. |

On 12 December 2026, all 102 quotes in the library were on their live pages, all 7 token endpoints answered, and the Linear manifest passed Linear's JSON Schema. A weekly GitHub Action repeats the live check, so a changed page shows up as a failed run.

## What we ran for real

Developer portals stop an agent at sign-in. So we looked for a route that does not need one, and found it for two of the seven apps. The MCP servers of **Linear** and **Notion** let an agent register its own OAuth client.

We did this on both, with no account:

| | Linear | Notion |
| :--- | :--- | :--- |
| Register a new OAuth client | Client ID in 0.4 s | Client ID in 0.5 s |
| Open the authorization page with it | Consent page shows our app's name | Goes on to Notion's sign-in and consent |
| Control: an ID that is not registered | Refused (HTTP 400) | Refused (HTTP 400) |

Then we did the normal route in a real account, on both apps: create the app, approve it, exchange the code, read the API, refresh the token and revoke it. Every step worked, and a revoked token was refused. It taught us three things that we added to the guides:

- **Linear:** the prefilled setup link works, and with PKCE the client secret is not needed.
- **Notion:** a new connection asks by default to edit pages and to see users' emails. Turn that off before customers see the consent screen.
- **Notion:** the form does not ask for privacy or terms URLs, which our first version claimed.

We deleted both apps afterwards.

For an agent builder, the self-registration route can turn "create an app, then wait" into one request. The access covers the tools on the MCP server. Docusign, HubSpot, Slack and Xero also run MCP servers, but they do not offer self-registration. Slack says so in its docs.

## Limitations

- **Only Linear and Notion have Tested steps.** We connected the workspace that owns each app, not a second company's workspace. For the MCP shortcut, we stopped at sign-in. The other five guides rest on official pages, and "What we tried" shows how far we got without an account.
- **Effort and time to test are our estimates.** The page says so. Review times are the providers' own figures, and real reviews can take longer.
- **Agent guides are drafts.** They carry a permanent label. The quotes are checked, but the summary, the estimates and the advice are the model's. The agent can also miss a page that matters.
- **Free quota.** On our free key, each stronger Gemini model allows 20 requests a day. After that the agent uses a lighter model, which works but writes less detail. A run took 20 to 102 seconds in our tests.
- **Pages that need JavaScript** (Xero, for example) are read through [r.jina.ai](https://jina.ai/reader/), a public service. It receives only the URL of the page.
- **Share links hold the whole guide** (about 3,500 characters), so nothing is stored on a server. Anyone can edit a link, so a shared guide says that it is not reviewed.
- **The cache and the limit of 10 guides an hour for each visitor are in memory.** They reset when the server restarts and are not shared between servers.

## From 7 guides to 100

1. Run the agent on the 100 toolkits with the most bring-your-own connections. Keep only guides whose approval answer is Sourced.
2. Do each test app for real, as we did for Linear and Notion, and mark those steps Tested.
3. Use the weekly check to find guides that need a new look.
