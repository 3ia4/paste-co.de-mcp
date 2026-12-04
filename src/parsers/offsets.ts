import * as cheerio from "cheerio";
import type { CommunityOffset } from "../types.js";

const siteUrl = "https://paste-co.de";

export function readOffsets(html: string): CommunityOffset[] {
  const $ = cheerio.load(html);
  const offsets: CommunityOffset[] = [];

  $("article, li, tr, div").each((_, el) => {
    const box = $(el);
    const downloadLink = box.find('a[href*="/api/community-offsets/download"]').first();
    if (!downloadLink.length) return;

    const href = downloadLink.attr("href") || "";
    const idMatch = href.match(/[?&]id=(\d+)/);
    if (!idMatch) return;

    const id = idMatch[1];
    const downloadUrl = href.startsWith("http") ? href : `${siteUrl}${href.startsWith("/") ? "" : "/"}${href}`;
    const text = box.text().replace(/\s+/g, " ").trim();

    const game = text.match(/\d+\s+\d+\s+(.+?)\s+\d{1,2}\/\d{1,2}\/\d{4}/)?.[1]?.trim()
      || box.find("h2,h3,h4,strong").first().text().replace(/\s+/g, " ").trim()
      || "Unknown";

    const date = text.match(/(\d{1,2}\/\d{1,2}\/\d{4})/)?.[1];
    const fileName = text.match(/(\b[\w.-]+\.(?:hpp|h|json|txt|cs|cpp|lua|py|js|ts|ini|cfg)\b)/i)?.[1];
    const author = text.match(/\b([a-zA-Z0-9_]{2,32})\s+\d+\s+Report$/)?.[1];

    const numbers = text.match(/\b\d+\b/g)?.map(Number) ?? [];
    const positiveRep = numbers.length >= 1 ? numbers[0] : undefined;
    const negativeRep = numbers.length >= 2 ? numbers[1] : undefined;
    const reports = numbers.length >= 2 ? numbers[numbers.length - 2] : undefined;

    if (!offsets.some((item) => item.id === id)) {
      offsets.push({ id, game, date, fileName, downloadUrl, author, positiveRep, negativeRep, reports });
    }
  });

  return offsets;
}
