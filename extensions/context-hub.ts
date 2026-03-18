import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { StringEnum } from "@mariozechner/pi-ai";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import {
  DEFAULT_MAX_BYTES,
  DEFAULT_MAX_LINES,
  formatSize,
  truncateHead,
} from "@mariozechner/pi-coding-agent";
import { Type } from "@sinclair/typebox";

const TOOL_NAME = "context_hub";
const API_HINT_RE =
  /\b(api|sdk|library|package|client|integration|webhook|endpoint|oauth|auth|stripe|openai|anthropic|github|aws|azure|gcp|firebase|supabase|vercel|cloudflare|slack|notion|twilio|pinecone)\b/i;
const ACTION_HINT_RE = /\b(use|call|integrate|implement|build|write|generate|debug|fix|refactor|add)\b/i;

const ContextHubParams = Type.Object({
  action: StringEnum(["search", "get", "annotate", "annotations", "feedback", "update"] as const),
  query: Type.Optional(Type.String({ description: "Search query for action=search. Omit to list everything." })),
  id: Type.Optional(Type.String({ description: "Exact Context Hub id such as openai/chat or stripe/api." })),
  lang: Type.Optional(Type.String({ description: "Language variant such as py, js, ts, or go." })),
  note: Type.Optional(Type.String({ description: "Annotation text for action=annotate." })),
  vote: Type.Optional(StringEnum(["up", "down"] as const)),
  label: Type.Optional(Type.String({ description: "Optional feedback label such as outdated, inaccurate, incomplete, helpful." })),
});

type ContextHubParams = {
  action: "search" | "get" | "annotate" | "annotations" | "feedback" | "update";
  query?: string;
  id?: string;
  lang?: string;
  note?: string;
  vote?: "up" | "down";
  label?: string;
};

function requireField(value: string | undefined, field: string, action: string): string {
  const trimmed = value?.trim();
  if (!trimmed) throw new Error(`context_hub action=${action} requires ${field}`);
  return trimmed;
}

function shellSplit(input: string): string[] {
  const matches = input.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  return matches.map((token) => token.replace(/^['"]|['"]$/g, ""));
}

function writeTempOutput(prefix: string, output: string): string {
  const dir = join(tmpdir(), "pi-context-hub");
  mkdirSync(dir, { recursive: true });
  const hash = createHash("sha256").update(output).digest("hex").slice(0, 12);
  const path = join(dir, `${prefix}-${Date.now()}-${hash}.txt`);
  writeFileSync(path, output, "utf8");
  return path;
}

function prepareOutput(prefix: string, output: string): { text: string; tempFile?: string; truncated: boolean } {
  const normalized = output.trim().length > 0 ? output : "(no output)";
  const truncation = truncateHead(normalized, {
    maxLines: DEFAULT_MAX_LINES,
    maxBytes: DEFAULT_MAX_BYTES,
  });

  if (!truncation.truncated) {
    return { text: truncation.content, truncated: false };
  }

  const tempFile = writeTempOutput(prefix, normalized);
  const note = `\n\n[Output truncated: ${truncation.outputLines} of ${truncation.totalLines} lines (${formatSize(
    truncation.outputBytes,
  )} of ${formatSize(truncation.totalBytes)}). Full output saved to: ${tempFile}]`;

  return {
    text: truncation.content + note,
    tempFile,
    truncated: true,
  };
}

async function runChub(pi: ExtensionAPI, args: string[], prefix: string, signal?: AbortSignal) {
  const result = await pi.exec("chub", args, { signal });
  const combined = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
  const prepared = prepareOutput(prefix, combined || `(chub exited with code ${result.code})`);

  if (result.code !== 0) {
    throw new Error(prepared.text);
  }

  return {
    result,
    prepared,
    combined,
  };
}

function buildArgs(params: ContextHubParams): string[] {
  switch (params.action) {
    case "search": {
      return params.query?.trim() ? ["search", params.query.trim()] : ["search"];
    }
    case "get": {
      const id = requireField(params.id, "id", params.action);
      const args = ["get", id];
      if (params.lang?.trim()) args.push("--lang", params.lang.trim());
      return args;
    }
    case "annotate": {
      const id = requireField(params.id, "id", params.action);
      const note = requireField(params.note, "note", params.action);
      return ["annotate", id, note];
    }
    case "annotations": {
      return ["annotate", "--list"];
    }
    case "feedback": {
      const id = requireField(params.id, "id", params.action);
      const vote = requireField(params.vote, "vote", params.action);
      const args = ["feedback", id, vote];
      if (params.label?.trim()) args.push("--label", params.label.trim());
      return args;
    }
    case "update": {
      return ["update"];
    }
  }
}

export default function contextHubExtension(pi: ExtensionAPI) {
  pi.on("session_start", async (_event, ctx) => {
    try {
      await pi.exec("chub", ["help"]);
      if (ctx.hasUI) ctx.ui.notify("pi-context-hub loaded: chub detected", "success");
    } catch {
      if (ctx.hasUI) ctx.ui.notify("pi-context-hub loaded, but chub is not available in PATH", "warning");
    }
  });

  pi.on("before_agent_start", async (event) => {
    const prompt = event.prompt ?? "";
    if (!ACTION_HINT_RE.test(prompt) || !API_HINT_RE.test(prompt)) return;

    return {
      systemPrompt:
        event.systemPrompt +
        "\n\nIf this task depends on a third-party API, SDK, or library, use the context_hub tool before writing code. Prefer current Context Hub docs over memory.",
    };
  });

  pi.registerTool({
    name: TOOL_NAME,
    label: "Context Hub",
    description:
      "Search, fetch, annotate, and rate Context Hub docs for third-party APIs, SDKs, and packages. Use this before writing code against external services.",
    promptSnippet: "Search and fetch up-to-date API docs from Context Hub before coding against third-party services",
    promptGuidelines: [
      "Use context_hub before writing code that depends on a third-party API, SDK, or package.",
      "Prefer action=search before action=get unless you already know the exact Context Hub id.",
      "Match the language variant to the user's codebase when using action=get.",
      "Ask the user before sending action=feedback.",
      "Save concise, durable gotchas with action=annotate when you learn something useful.",
    ],
    parameters: ContextHubParams,
    async execute(_toolCallId, rawParams, signal, _onUpdate, ctx) {
      const params = rawParams as ContextHubParams;

      if (params.action === "feedback" && ctx.hasUI) {
        const ok = await ctx.ui.confirm(
          "Send Context Hub feedback?",
          `Send ${params.vote ?? "(missing vote)"} feedback for ${params.id ?? "(missing id)"}?`,
        );
        if (!ok) {
          return {
            content: [{ type: "text", text: "Feedback not sent because the user declined." }],
            details: { action: params.action, skipped: true },
          };
        }
      }

      const args = buildArgs(params);
      const prefix = `${params.action}-${params.id ?? params.query ?? "context-hub"}`
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "context-hub";

      const { prepared, result } = await runChub(pi, args, prefix, signal);
      return {
        content: [{ type: "text", text: prepared.text }],
        details: {
          tool: TOOL_NAME,
          action: params.action,
          args,
          exitCode: result.code,
          truncated: prepared.truncated,
          fullOutputFile: prepared.tempFile,
        },
      };
    },
  });

  pi.registerCommand("chub", {
    description: "Run the Context Hub CLI directly, e.g. /chub search openai",
    handler: async (args, ctx) => {
      const raw = (args ?? "").trim();
      if (!raw) {
        const usage = "Usage: /chub <arguments>\nExamples: /chub search openai\n          /chub get openai/chat --lang py";
        if (ctx.hasUI) ctx.ui.notify(usage, "info");
        return;
      }

      const argv = shellSplit(raw);
      try {
        const { prepared } = await runChub(pi, argv, "command");
        pi.sendMessage({
          customType: "context-hub-command",
          content: `$ chub ${raw}\n\n${prepared.text}`,
          display: true,
          details: { argv },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        pi.sendMessage({
          customType: "context-hub-command",
          content: `$ chub ${raw}\n\n${message}`,
          display: true,
          details: { argv, error: true },
        });
      }
    },
  });
}
