import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runWithBrowser, openPage, getBrowserPage } from "../browser.js";

export function addDownloadOffsetTool(server: McpServer) {
  server.tool(
    "download_offset",
    "Download a community offset file from paste-co.de by its numeric ID (from list_offsets). Fetches the file content through the browser session to preserve Cloudflare/session state.",
    {
      id: z.union([z.string(), z.number()]).describe("Offset ID (e.g. 4)"),
      max_chars: z.number().int().min(500).max(500000).default(200000).describe("Max characters to return"),
    },
    async ({ id, max_chars }) => {
      return runWithBrowser(async () => {
        try {
          const offsetId = String(id).trim();
          if (!/^\d+$/.test(offsetId)) throw new Error("Offset id must be a number");
          const downloadUrl = `https://paste-co.de/api/community-offsets/download?id=${offsetId}`;

          const page = await getBrowserPage();
          const pageUrl = page.url();
          if (!pageUrl.includes("paste-co.de")) {
            await openPage("https://paste-co.de/");
          }

          const result = await page.evaluate(async (url) => {
            const res = await fetch(url, { credentials: "include" });
            const contentType = res.headers.get("content-type") || "";
            const disposition = res.headers.get("content-disposition") || "";
            const body = await res.text();
            return { ok: res.ok, status: res.status, contentType, disposition, body };
          }, downloadUrl);

          if (!result.ok) {
            return {
              content: [{ type: "text" as const, text: JSON.stringify({ ok: false, id: offsetId, downloadUrl, status: result.status, contentType: result.contentType, bodyPreview: result.body.slice(0, 500) }, null, 2) }],
              isError: true,
            };
          }

          let body = result.body;
          const cut = body.length > max_chars;
          if (cut) body = body.slice(0, max_chars) + "\n\n... [cut]";

          const nameMatch = result.disposition.match(/filename\*?=(?:UTF-8''|"?)([^";\n]+)/i);
          const fileName = nameMatch ? decodeURIComponent(nameMatch[1].replace(/"$/, "")) : undefined;

          return {
            content: [{
              type: "text" as const,
              text: JSON.stringify({
                ok: true,
                id: offsetId,
                downloadUrl,
                fileName,
                contentType: result.contentType,
                bytes: result.body.length,
                cut,
                content: body,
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
