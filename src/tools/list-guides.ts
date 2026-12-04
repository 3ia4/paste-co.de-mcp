import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWithBrowser, openPage } from "../browser.js";
import * as cheerio from "cheerio";

export function addListGuidesTool(server: McpServer) {
  server.tool(
    "list_guides",
    "List guides/articles from paste-co.de/guides. Returns titles, URLs, and short descriptions when available.",
    {},
    async () => {
      return runWithBrowser(async () => {
        try {
          const url = "https://paste-co.de/guides";
          const { page } = await openPage(url);
          await page.waitForSelector('a[href*="/guides/"]', { timeout: 8000 }).catch(() => null);
          await new Promise((done) => setTimeout(done, 800));
          const html = await page.content();
          const $ = cheerio.load(html);
          const guides: Array<{ title: string; url: string; description?: string }> = [];
          const seenLinks = new Set<string>();

          $('a[href*="/guides/"]').each((_, el) => {
            const href = $(el).attr("href") || "";
            if (!href.includes("/guides/")) return;
            const fullUrl = href.startsWith("http") ? href : `https://paste-co.de${href.startsWith("/") ? "" : "/"}${href}`;
            if (seenLinks.has(fullUrl)) return;
            seenLinks.add(fullUrl);
            const title = $(el).text().replace(/\s+/g, " ").trim();
            if (!title || title.length < 3) return;
            const card = $(el).closest("article, li, div").first();
            const desc = card.find("p").first().text().replace(/\s+/g, " ").trim() || undefined;
            guides.push({ title: title.slice(0, 200), url: fullUrl, description: desc?.slice(0, 400) });
          });

          return { content: [{ type: "text" as const, text: JSON.stringify({ url, count: guides.length, guides }, null, 2) }] };
        } catch (err) {
          return { content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
        }
      });
    }
  );
}
