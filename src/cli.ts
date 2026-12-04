#!/usr/bin/env bun
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "path";
import { fileURLToPath } from "url";

const thisFolder = path.dirname(fileURLToPath(import.meta.url));
const serverFile = path.join(thisFolder, "index.ts");

const helpText = `Usage: bun run pcd <command> [key=value ...]

Commands:
  tools                                List available tools
  <tool> [key=value ...]               Call any registered tool
  search <query>                       Shortcut for search_projects
  project <id|url>                     Shortcut for get_project
  code <id|url>                        Shortcut for get_project_code
  games                                Shortcut for list_games
  offsets                              Shortcut for list_offsets
  offset <id>                          Shortcut for download_offset
  guides                               Shortcut for list_guides
  guide <url>                          Shortcut for get_guide
  status                               Shortcut for check_status

Values are parsed as JSON when they look like JSON (numbers, booleans,
arrays, objects); anything else is passed through as a string.`;

function readValue(raw: string): unknown {
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if ((raw.startsWith("{") && raw.endsWith("}")) || (raw.startsWith("[") && raw.endsWith("]"))) {
    try { return JSON.parse(raw); } catch { return raw; }
  }
  return raw;
}

export function readToolArgs(argsList: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const item of argsList) {
    const splitAt = item.indexOf("=");
    if (splitAt === -1) continue;
    const key = item.slice(0, splitAt);
    if (key.length === 0) continue;
    out[key] = readValue(item.slice(splitAt + 1));
  }
  return out;
}

async function runCli(): Promise<void> {
  const args = process.argv.slice(2);
  const [command, ...rest] = args;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(helpText);
    process.exit(command ? 0 : 1);
  }

  const client = new Client({ name: "pcd-cli", version: "0.1.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverFile],
  });
  await client.connect(transport);

  try {
    if (command === "tools") {
      const toolList = await client.listTools();
      console.log(JSON.stringify(toolList.tools.map((tool) => ({ name: tool.name, description: tool.description })), null, 2));
      return;
    }

    let toolName = command;
    let toolArgs: Record<string, unknown>;

    switch (command) {
      case "search":
        toolName = "search_projects";
        toolArgs = { query: rest.filter((part) => !part.includes("=")).join(" "), ...readToolArgs(rest) };
        break;
      case "project":
        toolName = "get_project";
        toolArgs = { project: rest[0], ...readToolArgs(rest.slice(1)) };
        break;
      case "code":
        toolName = "get_project_code";
        toolArgs = { project: rest[0], ...readToolArgs(rest.slice(1)) };
        break;
      case "games":
        toolName = "list_games";
        toolArgs = readToolArgs(rest);
        break;
      case "offsets":
        toolName = "list_offsets";
        toolArgs = readToolArgs(rest);
        break;
      case "offset":
        toolName = "download_offset";
        toolArgs = { id: rest[0], ...readToolArgs(rest.slice(1)) };
        break;
      case "guides":
        toolName = "list_guides";
        toolArgs = readToolArgs(rest);
        break;
      case "guide":
        toolName = "get_guide";
        toolArgs = { url: rest[0], ...readToolArgs(rest.slice(1)) };
        break;
      case "status":
        toolName = "check_status";
        toolArgs = readToolArgs(rest);
        break;
      default:
        toolArgs = readToolArgs(rest);
    }

    const result = await client.callTool({ name: toolName, arguments: toolArgs });
    for (const block of result.content as Array<{ type: string; text?: string }>) {
      if (block.type === "text" && block.text !== undefined) console.log(block.text);
    }
    if (result.isError) process.exitCode = 1;
  } finally {
    await client.close();
  }
}

if (import.meta.main) {
  runCli().catch((err: unknown) => {
    console.error(`[cli] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
