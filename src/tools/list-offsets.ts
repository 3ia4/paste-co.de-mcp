import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWithBrowser, openPage } from "../browser.js";
import { readOffsets } from "../parsers/offsets.js";

export function addListOffsetsTool(server: McpServer) {
  server.tool(
    "list_offsets",
    "List community-submitted offsets from paste-co.de/community-offsets. Returns game, date, filename, download URL, and rep/report metadata.",
    {},
    async () => {
      return runWithBrowser(async () => {
        try {
          const url = "https://paste-co.de/community-offsets";
          const { page } = await openPage(url);
          await page.waitForSelector('a[href*="/api/community-offsets/download"]', { timeout: 8000 }).catch(() => null);
          await new Promise((done) => setTimeout(done, 800));
          const html = await page.content();
          const offsets = readOffsets(html);
          return { content: [{ type: "text" as const, text: JSON.stringify({ url, count: offsets.length, offsets }, null, 2) }] };
        } catch (err) {
          return { content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
        }
      });
    }
  );
}
