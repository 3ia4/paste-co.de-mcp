import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runWithBrowser, openPage } from "../browser.js";
import { readProjectPage } from "../parsers/project.js";

export function addGetProjectCodeTool(server: McpServer) {
  server.tool(
    "get_project_code",
    "Fetch only the code/snippet content from a paste-co.de project. Convenience wrapper around get_project for when you only need the code.",
    {
      project: z.string().describe("Project URL (https://paste-co.de/project/123), /project/123, or numeric ID"),
      max_code_chars: z.number().int().min(500).max(200000).default(100000).describe("Max characters of code to return"),
    },
    async ({ project, max_code_chars }) => {
      return runWithBrowser(async () => {
        try {
          const input = project.trim();
          const pageUrl = /^\d+$/.test(input)
            ? `https://paste-co.de/project/${input}`
            : input.startsWith("http") ? input : `https://paste-co.de${input.startsWith("/") ? "" : "/"}${input}`;

          const { page } = await openPage(pageUrl);
          await page.waitForSelector('h1, .code-surface, [class*="code"]', { timeout: 8000 }).catch(() => null);
          await new Promise((done) => setTimeout(done, 800));
          const html = await page.content();
          const projectInfo = readProjectPage(html, pageUrl);

          let code = projectInfo.code ?? "";
          const cut = code.length > max_code_chars;
          if (cut) code = code.slice(0, max_code_chars) + "\n\n... [cut]";

          return {
            content: [{
              type: "text" as const,
              text: JSON.stringify({
                id: projectInfo.id,
                url: projectInfo.url,
                title: projectInfo.title,
                codeLines: projectInfo.codeLines,
                codeLength: projectInfo.code?.length ?? 0,
                cut,
                code,
              }, null, 2),
            }],
          };
        } catch (err) {
          return { content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
        }
      });
    }
  );
}
