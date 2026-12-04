import * as cheerio from "cheerio";
import type { ProjectSummary, ProjectDetail } from "../types.js";

const siteUrl = "https://paste-co.de";

export function readProjectCards(html: string): ProjectSummary[] {
  const $ = cheerio.load(html);
  const found: ProjectSummary[] = [];
  const seenIds = new Set<string>();

  $('a[href*="/project/"]').each((_, el) => {
    const href = $(el).attr("href") || "";
    const idMatch = href.match(/\/project\/(\d+)/);
    if (!idMatch) return;
    const id = idMatch[1];
    const url = href.startsWith("http") ? href : `${siteUrl}/project/${id}`;
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (!text) return;

    const oldOne = found.find((item) => item.id === id);
    if (oldOne) {
      if (text.length > oldOne.title.length && !/^(view code|download|report)$/i.test(text)) {
        oldOne.title = text;
      }
      return;
    }

    if (/^(view code|download|report|\d+)$/i.test(text)) return;

    const card = $(el).closest("article, li, div").first();
    const cardText = (card.text() || text).replace(/\s+/g, " ").trim();
    const badges: string[] = [];
    for (const badgeName of ["CLEAN", "LOW", "MEDIUM", "HIGH", "INFO", "DETECTED"]) {
      if (new RegExp(`\\b${badgeName}\\b`).test(cardText)) badges.push(badgeName);
    }

    const gameLine = card.find("p, span").map((__, node) => $(node).text().replace(/\s+/g, " ").trim()).get()
      .find((line) => line.includes("/") && line.length < 60);

    let game: string | undefined;
    let category: string | undefined;
    if (gameLine) {
      const parts = gameLine.split("/").map((part) => part.trim());
      if (parts.length >= 2) {
        game = parts[0];
        category = parts.slice(1).join(" / ");
      }
    }

    found.push({ id, url, title: text.slice(0, 200), badges, game, category });
  });

  const cleanList: ProjectSummary[] = [];
  for (const item of found) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    cleanList.push(item);
  }
  return cleanList;
}

export function readProjectPage(html: string, pageUrl: string): ProjectDetail {
  const $ = cheerio.load(html);

  const title = $("h1").first().text().replace(/\s+/g, " ").trim()
    || $('meta[property="og:title"]').attr("content")?.replace(/\s*[-\u2014]\s*paste-co\.de\s*$/, "").trim()
    || "Untitled";

  const description = $('meta[name="description"]').attr("content")?.trim()
    || $('meta[property="og:description"]').attr("content")?.trim();

  const idMatch = pageUrl.match(/\/project\/(\d+)/);
  const id = idMatch ? idMatch[1] : "";

  let code = "";
  const codeBox = $(".code-surface").first();
  if (codeBox.length) {
    code = pullCodeText($, codeBox);
  }
  if (!code) {
    const pre = $("pre").first();
    if (pre.length) code = pre.text();
  }
  if (!code) {
    const codeTag = $("code").first();
    if (codeTag.length) code = codeTag.text();
  }
  code = code.replace(/\r\n/g, "\n").replace(/\u00a0/g, " ");

  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const lineMatch = bodyText.match(/(\d+)\s+lines?/i);
  const codeLines = lineMatch ? Number(lineMatch[1]) : (code ? code.split("\n").length : undefined);

  const views = readNumber(bodyText, /([\d,.]+)\s*VIEWS/i);
  const downloads = readNumber(bodyText, /([\d,.]+)\s*DOWNLOADS/i);
  const uploaded = readText(bodyText, /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}/i);

  let game: string | undefined;
  let category: string | undefined;
  const gameLine = $("p, span, div").map((_, node) => $(node).text().replace(/\s+/g, " ").trim()).get()
    .find((line) => /^[A-Za-z0-9 ._-]{2,40}\s*\/\s*[A-Za-z0-9 ._-]{2,40}$/.test(line) && !line.includes("paste-co.de"));
  if (gameLine) {
    const parts = gameLine.split("/").map((part) => part.trim());
    game = parts[0];
    category = parts.slice(1).join(" / ");
  }

  const badges: string[] = [];
  for (const badgeName of ["CLEAN", "LOW", "MEDIUM", "HIGH", "INFO", "DETECTED"]) {
    if (new RegExp(`\\b${badgeName}\\b`, "i").test(bodyText.slice(0, 2000))) badges.push(badgeName);
  }

  let notes: string | undefined;
  const notesTitle = $("h2, h3, h4, button").filter((_, el) => /info and notes|notes/i.test($(el).text()));
  if (notesTitle.length) {
    const box = notesTitle.first().parent();
    const text = box.text().replace(/\s+/g, " ").trim();
    if (text && text.length < 5000) notes = text;
  }

  return { id, url: pageUrl, title, description, game, category, badges, views, downloads, uploaded, code: code || undefined, codeLines, notes };
}

function pullCodeText($: cheerio.CheerioAPI, codeBox: cheerio.Cheerio<any>): string {
  const lineNodes = codeBox.find("[data-line], .line, .code-line");
  if (lineNodes.length > 0) {
    return lineNodes.map((_, el) => $(el).text()).get().join("\n");
  }
  let text = codeBox.text();
  text = text.replace(/^\s*\d+\s+lines?\s*Copy\s*/i, "");
  const fixedText = fixNumberedLines(text);
  return fixedText || text;
}

function fixNumberedLines(text: string): string {
  if (text.includes("\n")) {
    return text.split("\n").map((line) => line.replace(/^\d+\t/, "")).join("\n");
  }
  const parts = text.split(/(?:(?<=\S)\s+)(?=\d{1,5}\t)/g);
  if (parts.length > 5) {
    return parts.map((part) => part.replace(/^\d{1,5}\t/, "")).join("\n");
  }
  return text;
}

function readNumber(text: string, pattern: RegExp): number | undefined {
  const match = text.match(pattern);
  if (!match) return undefined;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) ? value : undefined;
}

function readText(text: string, pattern: RegExp): string | undefined {
  const match = text.match(pattern);
  return match ? match[0].trim() : undefined;
}
