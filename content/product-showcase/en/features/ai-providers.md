---
title: "AI providers"
navTitle: "AI providers"
description: "Connect Claude Code, Codex, Gemini or Pi to power your agents, set a default model or pick another per thread, and keep your project setup unchanged."
eyebrow: "Feature · Intelligence layer"
pageType: "feature"
---

## Choose the provider for your work

Toone works with Claude Code, OpenAI Codex and Google Gemini through your own account, and with Pi through your own API key. Gemini and Pi are in the Mac app only; the Windows beta works with Claude Code and Codex. Connect the provider you want to use during setup before creating and testing your first agent.

Settings also lets you choose a default model for new conversations and routine runs, or defer to the provider CLI’s own default. An active thread can still select a different model when the work requires it.

```toone-ui
settings-default-model
```

## Keep the project model stable

The provider powers agent work, while Toone maintains the surrounding project: agent roles, routines, tools, files, knowledge, and run context. This separates the model connection from the structure used to operate the work.

```toone-ui
composer-model-menu
```

## Define agents independently

An agent should still have a clear purpose and responsibility regardless of the provider behind it. Test the agent’s behavior with a small request before placing it inside a larger routine.

```toone-ui
spotlight-chat-panel
```

## Understand the data boundary

Project files and working context are designed around the local workspace, while model requests necessarily leave the device for the selected provider. Consider the provider’s own account and data policies when deciding what an agent should receive.

Toone keeps Claude Code and Codex up to date and warns you when one is too old to work.

```toone-ui
settings-provider-versions
```

Return to the [feature directory](/how-to/features) or begin with [Install and connect](/how-to/getting-started/install-and-connect).
