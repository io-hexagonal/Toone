[![Toone: use your AI like a pro. A routine shown as a graph of steps, from reading what changed to publishing the page, the email and the posts.](.github/images/toone.jpg)](https://trytoone.com/en)

# Toone

Toone runs the work you repeat as routines on your own computer. You describe a job, Toone drafts the steps, and you check them. Fixed steps run as scripts and use no AI. Steps that need judgment go to AI agents, on the AI plan you already have.

<picture><source media="(prefers-color-scheme: dark)" srcset=".github/images/icon-mac-dark.svg"><img src=".github/images/icon-mac.svg" width="16" height="16" alt=""></picture> **[Download for Mac](https://trytoone.com/en/downloads)** · <img src=".github/images/icon-windows.svg" width="16" height="16" alt=""> **[Windows 11 beta](https://trytoone.com/en/windows)** · [Ready-made routines](https://trytoone.com/en/explore) · [Pricing](https://trytoone.com/en/pricing) · [Toone vs n8n, Make and Zapier](https://trytoone.com/en/compare)

![The Toone window on a Mac: conversations on the left, a chat that plans a bakery's holiday week in the middle, and the built-in browser on the right.](.github/images/workspace.webp)

## New in 1.1

- **Always On.** Your routines run on your own Linux server, day and night, with your Mac closed.
- **Toone in Claude.** See what's running, start a routine or answer a question from Claude, also on your phone. Needs Toone Pro.
- **Gemini and Pi.** Use them for chats and routines, next to Claude Code and Codex.
- **Auto-fix.** New routines fix a failed step and carry on.

These are in the Mac app. [Read about 1.1](https://trytoone.com/en/journal/toone-1-1).

## <img src=".github/images/icon-windows.svg" width="16" height="16" alt=""> On Windows

The public beta runs your chats and routines on a Windows 11 PC, with Claude Code or Codex. Your files stay in their own folders. [Get the Windows beta](https://trytoone.com/en/windows).

![The Toone beta on a Windows 11 desktop: a chat that plans a bakery's holiday week on the left, and a routine on the right with two steps done, three running at the same time and two still to come.](.github/images/windows.webp)

## How a routine works

1. **Describe the job** in plain words: what goes in, what should come out, and when it runs.
2. **Check the draft.** Toone lays out the steps as a graph. A step is either a script or an agent.
3. **Watch it run.** Open any step to see what it is doing. Pause it, change it and carry on from there.
4. **Run it again.** The next run remembers what the last one already handled.

A step that sends, posts or pays can wait for you first:

![A routine that looks into a bug report. Every step is done up to "Check with you", which waits before anything is answered on GitHub.](.github/images/check-with-you.webp)

## Your Mac can sleep

Always On puts Toone on a Linux server of your own too. You choose the projects that live there, and a chat in Toone sets it up with you.

![A routine that starts at 07:00: it fetches 40 pages, compares them with yesterday, and three agents read the prices, the features and the words.](.github/images/always-on.webp)

## Bring your own AI

Toone uses the account you already have, so there is no second AI plan to buy.

![Setup on a Mac: choose Anthropic, OpenAI, Google or Pi.](.github/images/choose-your-ai.webp)

| | <picture><source media="(prefers-color-scheme: dark)" srcset=".github/images/icon-mac-dark.svg"><img src=".github/images/icon-mac.svg" width="16" height="16" alt=""></picture> Mac | <img src=".github/images/icon-windows.svg" width="16" height="16" alt=""> Windows beta |
| --- | --- | --- |
| Claude Code | Yes | Yes |
| Codex | Yes | Yes |
| Gemini | Yes | Not yet |
| Pi, with your own API key | Yes | Not yet |

## Start from a ready-made routine

[Explore](https://trytoone.com/en/explore) is the library of routines people have shared. You open them in the Mac app. A few good ones:

- [Find Funding](https://trytoone.com/en/explore/routines/find-funding-hn64ep4n) finds grants, prizes, accelerators and cloud credits that fit your startup, checked on official pages.
- [Find and Apply to Grants](https://trytoone.com/en/explore/bundles/find-and-apply-to-grants-tf7lj72j) adds a dated plan and drafts, and submits only what you approve.
- [Reddit Radar](https://trytoone.com/en/explore/routines/reddit-radar-rz2orlfe) watches the subreddits you choose, drafts replies in your voice and posts only the ones you approve.
- [Product Launch Essentials](https://trytoone.com/en/explore/bundles/product-launch-essentials-trwv3k5g) prepares your launch profiles and runs launch-day outreach with your approval.

## Get Toone

| | You need | Where |
| --- | --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset=".github/images/icon-mac-dark.svg"><img src=".github/images/icon-mac.svg" width="16" height="16" alt=""></picture> **Mac** | macOS 14 or later. The Liquid Glass version needs macOS 26 or later. | [Download page](https://trytoone.com/en/downloads) |
| <img src=".github/images/icon-windows.svg" width="16" height="16" alt=""> **Windows, public beta** | Windows 11, 64-bit, Intel or AMD | [Windows page](https://trytoone.com/en/windows) |

You need a free [Toone account](https://trytoone.com/en/create-account). With it you can create 2 routines and run them as often as you like. Toone Pro removes the limit on creating: $17 a month, $163 a year, or a [$67 lifetime code on AppSumo](https://appsumo.com/pl/dqCSEZkGYF/).

The Windows beta runs routines with Claude Code or Codex. Always On, Toone in Claude, Explore, Auto-fix, meetings, calendar and phone are Mac only for now.

## Help

- Something broken, or an idea? [Open an issue](https://github.com/io-hexagonal/Toone/issues).
- Questions: [hello@trytoone.com](mailto:hello@trytoone.com).
- A security problem: see [SECURITY.md](SECURITY.md).

## What is in this repository

The source of [trytoone.com](https://trytoone.com/en), the release notes and the issues. The [Safari extension](safari-extension) that comes with Toone for Mac is here too, so you can check what it reads and when. The apps are proprietary and are built elsewhere. The [Toone connector](https://github.com/io-hexagonal/toone-connector) for Claude Code has its own repository.

To run the website, use Node.js 24:

```sh
npm ci
npm run dev
npm test
```

The website's code is under the [MIT License](LICENSE). The Safari extension has [its own license](safari-extension/LICENSE): you may read and check it, but not reuse it. The Toone name and logo are not covered by it.
