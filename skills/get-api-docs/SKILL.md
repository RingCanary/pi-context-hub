---
name: get-api-docs
description: Fetch current third-party API, SDK, and library documentation with Context Hub before writing code that depends on external services. Prefer the native context_hub tool; fall back to the chub CLI if needed.
---

# Get API Docs with Context Hub

Use this skill when you need documentation for a third-party library, SDK, or API before writing or fixing code that uses it.

Examples:
- "Use the OpenAI API"
- "Add Stripe webhook verification"
- "Integrate the Anthropic SDK"
- "Call the GitHub API"
- "Debug a Supabase client issue"

## Preferred path in pi

If the `context_hub` tool is available, use it instead of raw `bash`.

### 1. Search for the right doc

Use the `context_hub` tool with action `search` and a focused query.

Examples:
- query: `openai`
- query: `stripe webhooks`
- query: `anthropic python sdk`

Choose the best matching Context Hub ID such as `openai/chat`, `openai/package`, or `stripe/api`.

### 2. Fetch the doc

Use the `context_hub` tool with action `get`.

Prefer a language variant that matches the user's codebase:
- `py`
- `js`
- `ts`
- `go`

### 3. Use the doc, not memory

Read the fetched content and follow it closely. Prefer current docs over memorized API shapes.

### 4. Save any durable gotcha

If you discover a useful workaround or missing detail, save it with action `annotate`.

Keep notes concise and actionable.

### 5. Ask before feedback

If you want to send feedback with action `feedback`, ask the user first.

## Fallback path

If the `context_hub` tool is unavailable, use the `chub` CLI via `bash`:

```bash
chub search "openai" --json
chub get openai/chat --lang py
chub annotate openai/chat "Example note"
```

## Quick reference

| Goal | Preferred path |
|------|----------------|
| Find docs | `context_hub` with action `search` |
| Fetch docs | `context_hub` with action `get` |
| Save note | `context_hub` with action `annotate` |
| List notes | `context_hub` with action `annotations` |
| Send feedback | `context_hub` with action `feedback` |
| Update registry | `context_hub` with action `update` |

## Requirement

Context Hub CLI must be installed:

```bash
npm install -g @aisuite/chub
chub update
```
