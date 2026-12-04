import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWithBrowser, openPage } from "../browser.js";
import { readGames } from "../parsers/games.js";

export function addListGamesTool(server: McpServer) {
  server.tool(
    "list_games",
    "List game update entries from paste-co.de/games (game name, version, anti-cheat version, last updated date).",
    {},
    async () => {
      return runWithBrowser(async () => {
        try {
          const url = "https://paste-co.de/games";
          const { page } = await openPage(url);
          await page.waitForSelector("article", { timeout: 8000 }).catch(() => null);
          await new Promise((done) => setTimeout(done, 800));
          const html = await page.content();
          const games = readGames(html);
          return { content: [{ type: "text" as const, text: JSON.stringify({ url, count: games.length, games }, null, 2) }] };
        } catch (err) {
          return { content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
        }
      });
    }
  );
}
