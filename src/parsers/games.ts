import * as cheerio from "cheerio";
import type { GameUpdate } from "../types.js";

export function readGames(html: string): GameUpdate[] {
  const $ = cheerio.load(html);
  const games: GameUpdate[] = [];

  $("article").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (!text) return;

    const nameMatch = text.match(/^(.+?)\s+Updated\s+/i);
    const name = nameMatch ? nameMatch[1].trim() : text.split(/\s{2,}/)[0]?.trim();
    if (!name) return;

    const updated = text.match(/Updated\s+([A-Za-z]{3,9}\s+\d{1,2},\s+\d{4})/i)?.[1];
    const version = text.match(/VERSION\s+([^\s]+(?:\s+[^\s]+)*?)(?:\s+Anti-cheat|\s+Win\b|\s+Mac\b|\s+Android\b|$)/i)?.[1]?.trim();
    const antiCheat = text.match(/Anti-cheat\s+([^\s]+)/i)?.[1];
    const link = $(el).find("a[href]").first().attr("href");

    games.push({ name, version, antiCheat, updated, url: link });
  });

  if (games.length === 0) {
    $("div, li").each((_, el) => {
      const text = $(el).text().replace(/\s+/g, " ").trim();
      if (!/^.+\s+Updated\s+/i.test(text) || text.length > 300) return;
      const name = text.match(/^(.+?)\s+Updated\s+/i)?.[1]?.trim();
      if (!name) return;
      const updated = text.match(/Updated\s+([A-Za-z]{3,9}\s+\d{1,2},\s+\d{4})/i)?.[1];
      const version = text.match(/VERSION\s+([^\s]+)/i)?.[1]?.trim();
      const antiCheat = text.match(/Anti-cheat\s+([^\s]+)/i)?.[1];
      if (!games.some((item) => item.name === name)) games.push({ name, version, antiCheat, updated });
    });
  }

  return games;
}
