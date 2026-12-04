import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runWithBrowser, openPage } from "../browser.js";

export function addCheckStatusTool(server: McpServer) {
  server.tool(
    "check_status",
    "Check whether paste-co.de is reachable and Cloudflare is cleared in the browser session. Use this first if other tools fail with a challenge/block error.",
    {},
    async () => {
      return runWithBrowser(async () => {
        try {
          const { page, html } = await openPage("https://paste-co.de/");
          const title = await page.title();
          const blocked = html.includes("Just a moment") || html.includes("cf-browser-verification");
          return {
            content: [{
              type: "text" as const,
              text: JSON.stringify({
                ok: !blocked,
                url: "https://paste-co.de/",
                title,
                blocked,
                message: blocked ? "Cloudflare challenge is still there. Solve it in Chrome and try again." : "Site is reachable and ready.",
              }, null, 2),
            }],
          };
        } catch (err) {
          return {
            content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }, null, 2) }],
            isError: true,
          };
        }
      });
    }
  );
}
