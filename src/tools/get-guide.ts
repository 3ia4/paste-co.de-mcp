import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runWithBrowser, openPage } from "../browser.js";
import * as cheerio from "cheerio";

export function addGetGuideTool(server: McpServer) {
  server.tool(
    "get_guide",
    "Fetch a paste-co.de guide/article page and return its title, description, and text content.",
    {
      url: z.string().describe("Guide URL (e.g. https://paste-co.de/guides/...) or path"),
      max_chars: z.number().int().min(500).max(200000).default(50000).describe("Max characters of content to return"),
    },
    async ({ url, max_chars }) => {
      return runWithBrowser(async () => {
        try {
          const fullUrl = url.startsWith("http") ? url : `https://paste-co.de${url.startsWith("/") ? "" : "/"}${url}`;
          const { page } = await openPage(fullUrl);
          await page.waitForSelector("main, article, h1", { timeout: 8000 }).catch(() => null);
          await new Promise((done) => setTimeout(done, 800));
          const html = await page.content();
          const $ = cheerio.load(html);
          $("script, style, noscript, svg").remove();
          const title = $("h1").first().text().replace(/\s+/g, " ").trim() || $("title").text().trim();
          const description = $('meta[name="description"]').attr("content")?.trim();
          const mainBox = $("main").first().length ? $("main").first() : $("body");
          let content = mainBox.text().replace(/\n{3,}/g, "\n\n").replace(/[ \t]+/g, " ").trim();
          const cut = content.length > max_chars;
          if (cut) content = content.slice(0, max_chars) + "\n\n... [cut]";
          return { content: [{ type: "text" as const, text: JSON.stringify({ url: fullUrl, title, description, cut, content }, null, 2) }] };
        } catch (err) {
          return { content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
        }
      });
    }
  );
}
