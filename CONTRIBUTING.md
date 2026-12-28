# Contributing

Thanks for helping. The most useful thing you can send is a clear bug report or an idea.

## Report a problem or suggest something

Look through the [issues](https://github.com/io-hexagonal/Toone/issues) first, then open a new one. Say what you did, what happened, what you expected, your Toone version and your system. Leave out private data, and check screenshots for it too.

Security problems go through [SECURITY.md](SECURITY.md), not a public issue.

## Change the website

This repository holds the source of trytoone.com and a copy of the Safari extension. The apps are not in it. For anything bigger than a typo, open an issue before you start.

Use Node.js 24. Run `npm ci`, then `npm run dev`. Before you open a pull request, `npm test` and `npm run build` must pass. Keep the description short: what changes for a visitor, and how you checked it.

Be kind.
