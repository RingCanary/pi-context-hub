# pi-context-hub

A [pi-coding-agent](https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent) package that integrates Andrew Ng's [Context Hub](https://github.com/andrewyng/context-hub) (`chub`) as a native pi tool, command, and skill.

## What it adds

- `context_hub` tool for `search`, `get`, `annotate`, `annotations`, `feedback`, and `update`
- `/chub` slash command for directly running `chub ...` from pi
- `get-api-docs` skill for triggering Context Hub when working with third-party APIs and SDKs
- Turn-level system prompt hinting for API/integration tasks

## Requirements

Install Context Hub first:

```bash
npm install -g @aisuite/chub
chub update
```

Install pi if you have not already:

```bash
npm install -g @mariozechner/pi-coding-agent
```

## Install this package

### Local path

```bash
pi install /absolute/path/to/pi-context-hub
```

### GitHub

```bash
pi install https://github.com/RingCanary/pi-context-hub
```

## Usage

### Let pi use the native tool

Ask pi to use Context Hub before writing code against an external API:

```text
Use Context Hub before writing code for the Stripe API.
```

The extension exposes a native `context_hub` tool with actions like:

- `search` — find doc IDs
- `get` — fetch docs
- `annotate` — save a local note
- `annotations` — list saved notes
- `feedback` — rate a doc
- `update` — refresh the local registry

### Slash command

```text
/chub search openai
/chub get openai/chat --lang py
/chub annotate stripe/api "Needs raw body for webhook verification"
```

### Skill

```text
/skill:get-api-docs
```

## Development smoke test

```bash
pi --no-session -e ./extensions/context-hub.ts -p \
  "Use the context_hub tool to search for OpenAI docs, fetch the Python chat docs, and reply with the best doc id only."
```

## Notes

- `feedback` should only be sent after the user agrees.
- If the `context_hub` tool is not available, the bundled skill falls back to `bash` with the `chub` CLI.
- Core pi packages are declared as optional peer dependencies so git installs do not pull a large local dependency tree into the package clone.
- This package is intentionally minimal and follows pi's extension/package model.
