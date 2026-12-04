import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runWithBrowser, openPage } from "../browser.js";
import { readProjectCards } from "../parsers/project.js";

export function addSearchProjectsTool(server: McpServer) {
  server.tool(
    "search_projects",
    "Search the paste-co.de archive for projects (cheat sources, tools, scripts). Returns project IDs, titles, URLs, and detected badges/game metadata. Use get_project to fetch full code/details for a result.",
    {
      query: z.string().describe("Search query (e.g. 'minecraft', 'imgui menu', 'fortnite')"),
      limit: z.number().int().min(1).max(100).default(30).describe("Max results to return"),
    },
    async ({ query, limit }) => {
      return runWithBrowser(async () => {
        try {
          const url = `https://paste-co.de/?q=${encodeURIComponent(query)}`;
          const { page } = await openPage(url);
          await page.waitForSelector('a[href*="/project/"]', { timeout: 8000 }).catch(() => null);
          const html = await page.content();
          const projects = readProjectCards(html).slice(0, limit);
          return {
            content: [{
              type: "text" as const,
              text: JSON.stringify({
                query,
                url,
                count: projects.length,
                projects,
                note: projects.length === 0 ? "No projects found or page layout changed." : "Use get_project with an id or url for full details.",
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
