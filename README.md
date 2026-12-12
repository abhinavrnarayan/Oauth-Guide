# OAuth Readiness Guides

Your users want to connect an app to your AI agent. Before that works, you may need to register an OAuth app with the provider and get it approved. This project tells you what that takes: whether you need approval, how long it takes, what can block you, and what to do next.

## What it does

- **Library:** seven ready guides for Gmail, Slack, Docusign, HubSpot, Xero, Notion and Linear. Their setup problems are different, so they show a range from easy to hard.
- **Live agent:** type any app name or website. The agent reads the provider's official pages and writes a guide. In our tests this took 20 to 102 seconds.
- **Sharing:** every guide has a share link and a Markdown copy.

Each guide opens with one answer, "Do you need approval?", and then the time, the blockers and the steps. Each line is short, and opens if you want the reason, the advice and the source. Each step says who does it: your agent, you, or the provider.

### How the agent works

1. It finds the provider's official pages and reads them.
2. It writes the guide, with an exact quote for each claim.
3. Code checks that each quote is really on the page. A second AI pass checks that the page supports the claim.
4. It tries what it can without an account, such as the provider's token endpoint.

If a claim has no proof, the guide marks it **Uncertain**. If we ran the step ourselves, it is marked **Tested**.

## How to run it

You need Node.js 22 or later.

```bash
npm install
cp .env.example .env.local   # add your GEMINI_API_KEY here
npm run dev
```

Open http://localhost:3000. The library works without a key. The live agent needs a Gemini key, and a free one from [Google AI Studio](https://aistudio.google.com/api-keys) is enough.

To check the project:

```bash
npm test                          # unit tests
npm run check-guides -- --live    # checks every quote against the live pages
npm run build
```

## How I did it

**1. First draft, with Claude.** I made the first version: a small library of guides, and an agent that writes new ones.

**2. Reading it as a user, with Gemini.** I read the draft as any user would, whatever their field, and changed what was not clear. I used Gemini's Carbon model for this round, and it gave me a good draft.

**3. Refining and finishing, with Claude.** We checked the guides against the providers' own pages, corrected them, rebuilt the agent, simplified the design and tested the result.

### Three points of view

During every build, I checked the project as three different people:

| Reader | The question | What it led to |
| :--- | :--- | :--- |
| **Someone new, who knows nothing about it** | Can I understand this without help? | One clear answer first. Longer text opens only when you click. |
| **An engineer** | Is it true, and does it work? | Each claim has a quote that code checks. Wrong facts were corrected. |
| **A product manager** | Does it help someone launch? | Blockers come before steps. Your work and the waiting time are separate. |

### What we learned and corrected

- **An AI can agree with itself and still be wrong.** An early version "confirmed" facts that were not on the page it cited. That is why code now checks the quotes.
- **Gmail:** sending mail does not need the yearly security assessment. Reading mail on a server does.
- **Slack:** you need 10 active workspaces before you can apply for the Marketplace.
- **Docusign:** an app for other companies' accounts must join the Docusign Partner Program.
- **Xero:** only the first 5 connections are free.

### What we tested for real

In my own Linear and Notion accounts, we created an app, approved it, got a token, read data, refreshed the token and revoked it. Every step worked, and we deleted the test apps afterwards. We learned two things:

- **Linear** does not need the client secret if you use PKCE.
- **Notion** asks by default to edit pages and to see users' emails. Turn off what you do not need.

We also found a shortcut. The MCP servers of Linear and Notion let an agent register its own OAuth app, with no account or review. We tested this up to the sign-in page. The live agent now looks for this shortcut in every app.

### Limits

- Only Linear and Notion have Tested steps, and only in my own workspaces. The other five guides rest on official pages.
- Guides from the live agent are drafts, and they say so. The agent can miss a page.
- A free Gemini key has a small daily limit.
- The time to test and the hands-on work are estimates.
- Pages that need JavaScript are read through a public service, [r.jina.ai](https://jina.ai/reader/). It receives only the page's address.
