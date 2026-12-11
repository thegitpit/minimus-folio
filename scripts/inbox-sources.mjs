import { inflateRawSync } from "node:zlib";
import { supportDocument } from "../article-profile.js";

const decodeEntities = (value) => value
  .replace(/&nbsp;/gu, " ")
  .replace(/&amp;/gu, "&")
  .replace(/&lt;/gu, "<")
  .replace(/&gt;/gu, ">")
  .replace(/&quot;/gu, "\"")
  .replace(/&#39;|&apos;/gu, "'");

const plainText = (html) => decodeEntities(String(html || "").replace(/<[^>]+>/gu, " ")).replace(/\s+/gu, " ").trim();

const regionByClass = (html, className) => {
  const open = new RegExp(`<([a-z0-9]+)\\b[^>]*\\bclass\\s*=\\s*["'][^"']*\\b${className}\\b[^"']*["'][^>]*>`, "iu").exec(html);
  if (!open) return null;
  const tag = open[1].toLowerCase();
  let index = open.index + open[0].length;
  let depth = 1;
  const token = new RegExp(`<(/?)${tag}\\b[^>]*>`, "giu");
  token.lastIndex = index;
  let match = token.exec(html);
  while (match) {
    depth += match[1] ? -1 : 1;
    if (depth === 0) return html.slice(index, match.index);
    match = token.exec(html);
  }
  return null;
};

const attr = (tag, name) => {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "iu").exec(tag);
  return decodeEntities(match?.[1] || match?.[2] || match?.[3] || "").trim();
};

const htmlBlocks = (html) => {
  const blocks = [];
  let index = 0;
  const source = String(html || "");
  const skip = new Set(["script", "style", "noscript"]);
  const readTag = () => {
    if (source[index] !== "<") return null;
    if (source.startsWith("<!--", index)) {
      const end = source.indexOf("-->", index + 4);
      index = end < 0 ? source.length : end + 3;
      return { comment: true };
    }
    const end = source.indexOf(">", index + 1);
    if (end < 0) return null;
    const raw = source.slice(index, end + 1);
    index = end + 1;
    const parsed = /^<\s*(\/)?\s*([a-z0-9]+)/iu.exec(raw);
    if (!parsed) return { comment: true };
    return { name: parsed[2].toLowerCase(), closing: Boolean(parsed[1]), selfClosing: /\/>\s*$/u.test(raw), raw };
  };
  const collect = (name) => {
    const start = index;
    let depth = 1;
    while (index < source.length && depth > 0) {
      const cursor = index;
      const tag = readTag();
      if (!tag) {
        index += 1;
        continue;
      }
      if (tag.comment) continue;
      if (tag.name !== name) continue;
      if (tag.closing) depth -= 1;
      else if (!tag.selfClosing) depth += 1;
      if (depth === 0) return source.slice(start, cursor);
    }
    return source.slice(start);
  };
  let loose = "";
  const flush = () => {
    const text = plainText(loose);
    loose = "";
    if (text) blocks.push({ type: "paragraph", text });
  };
  while (index < source.length) {
    if (source[index] !== "<") {
      loose += source[index];
      index += 1;
      continue;
    }
    const tag = readTag();
    if (!tag || tag.comment) continue;
    if (tag.closing) continue;
    if (skip.has(tag.name)) {
      if (!tag.selfClosing) collect(tag.name);
      continue;
    }
    if (tag.name === "img") {
      flush();
      blocks.push({ type: "image", src: attr(tag.raw, "src"), alt: attr(tag.raw, "alt") });
      continue;
    }
    if (/^h[1-6]$/u.test(tag.name)) {
      flush();
      const text = plainText(tag.selfClosing ? "" : collect(tag.name));
      if (text) blocks.push({ type: "heading", level: Number(tag.name[1]), text });
      continue;
    }
    if (tag.name === "li" || tag.name === "p") {
      flush();
      const inner = tag.selfClosing ? "" : collect(tag.name);
      const text = plainText(inner);
      if (text) blocks.push({ type: "paragraph", text });
      for (const image of inner.matchAll(/<img\b[^>]*>/giu)) {
        blocks.push({ type: "image", src: attr(image[0], "src"), alt: attr(image[0], "alt") });
      }
      continue;
    }
    if (!tag.selfClosing) continue;
  }
  flush();
  return blocks;
};

// Zendesk Guide renders the article in `article-title` and `article-body`.
// Confirmed against the Copenhagen article template, which uses those class names.
export const readSavedArticleHtml = (html) => {
  const source = String(html || "");
  const title = plainText(regionByClass(source, "article-title") || "")
    || plainText((/<title>([\s\S]*?)<\/title>/iu.exec(source) || [])[1] || "");
  const body = regionByClass(source, "article-body");
  if (body == null) return { ok: false, error: "This HTML file has no Zendesk article body." };
  const blocks = htmlBlocks(body);
  if (!blocks.some((block) => block.type !== "image" && block.text)) {
    return { ok: false, error: "The Zendesk article body is empty." };
  }
  return { ok: true, title: title.slice(0, 240) || "Untitled article", blocks };
};

export const readZip = (bytes) => {
  const data = Buffer.from(bytes);
  const files = new Map();
  let offset = 0;
  while (offset + 30 <= data.length && data.readUInt32LE(offset) === 0x04034b50) {
    const method = data.readUInt16LE(offset + 8);
    const flags = data.readUInt16LE(offset + 6);
    const compressedSize = data.readUInt32LE(offset + 18);
    const nameLength = data.readUInt16LE(offset + 26);
    const extraLength = data.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = data.subarray(nameStart, nameStart + nameLength).toString("utf8");
    const start = nameStart + nameLength + extraLength;
    if ((flags & 0x8) && compressedSize === 0) {
      throw new Error("This Word file uses a zip layout Folio cannot read.");
    }
    const payload = data.subarray(start, start + compressedSize);
    if (payload.length !== compressedSize) throw new Error("This Word file is incomplete.");
    let content = payload;
    if (method === 8) content = inflateRawSync(payload);
    else if (method !== 0) throw new Error("This Word file uses a compression Folio cannot read.");
    if (!name.endsWith("/")) files.set(name.replaceAll("\\", "/"), Buffer.from(content));
    offset = start + compressedSize;
  }
  return files;
};

const xmlText = (value) => decodeEntities(String(value || "").replace(/<[^>]+>/gu, ""));

export const readDocx = (bytes) => {
  let files;
  try {
    files = readZip(bytes);
  } catch (error) {
    return { ok: false, error: error.message };
  }
  const document = files.get("word/document.xml");
  if (!document) return { ok: false, error: "This Word file has no document." };
  const xml = document.toString("utf8");
  const rels = files.get("word/_rels/document.xml.rels")?.toString("utf8") || "";
  const targets = new Map();
  for (const relationship of rels.matchAll(/<Relationship\b[^>]*>/gu)) {
    const id = attr(relationship[0], "Id");
    const target = attr(relationship[0], "Target");
    if (id && target) targets.set(id, target.replace(/^\//u, ""));
  }
  const blocks = [];
  let title = "";
  for (const paragraph of xml.split(/<\/w:p>/u)) {
    const style = (/<w:pStyle\b[^>]*w:val="([^"]+)"/u.exec(paragraph) || [])[1] || "";
    const embed = (/<a:blip\b[^>]*r:embed="([^"]+)"/u.exec(paragraph) || [])[1] || "";
    const text = [...paragraph.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gu)].map((match) => xmlText(match[1])).join("").replace(/\s+/gu, " ").trim();
    const heading = /^Heading([1-6])$/u.exec(style);
    if (heading && text) {
      const level = Number(heading[1]);
      if (!title && level === 1) title = text.slice(0, 240);
      else blocks.push({ type: "heading", level: level === 1 ? 2 : Math.min(level, 3), text });
    } else if (text) {
      blocks.push({ type: "paragraph", text });
    }
    if (embed) {
      const target = targets.get(embed) || "";
      const path = target.startsWith("word/") ? target : `word/${target.replace(/^\.\.\//u, "")}`;
      const media = files.get(path) || files.get(`word/${target}`);
      if (media) blocks.push({ type: "image-bytes", alt: text || "Image", filename: path.split("/").at(-1) || "image.png", bytes: media });
    }
  }
  if (!blocks.length) return { ok: false, error: "This Word file has no text." };
  return { ok: true, title: title || blocks.find((block) => block.text)?.text?.slice(0, 240) || "Untitled article", blocks };
};

const PARTS = ["Issue", "Environment", "Resolution", "Cause"];

export const readTicketText = (raw, filename = "ticket.txt") => {
  const sections = new Map(PARTS.map((part) => [part, ""]));
  let current = "";
  const preamble = [];
  for (const line of String(raw || "").replace(/\r\n?/gu, "\n").split("\n")) {
    const match = /^(?:#{1,6}\s+)?(issue|environment|resolution|cause)\s*:?\s*$/iu.exec(line.trim());
    if (match) {
      current = PARTS.find((part) => part.toLowerCase() === match[1].toLowerCase());
      continue;
    }
    if (!current) preamble.push(line);
    else sections.set(current, `${sections.get(current)}${line}\n`);
  }
  const filled = Object.fromEntries(PARTS.map((part) => [part.toLowerCase(), sections.get(part).trim()]));
  const lead = preamble.join("\n").trim().split("\n").find((line) => line.trim()) || "";
  const stem = filename.replace(/\.[^.]+$/u, "").replace(/[-_]+/gu, " ").trim();
  return {
    ok: true,
    title: (lead && lead.length <= 240 ? lead : stem || "Solved ticket").slice(0, 240),
    document: supportDocument(filled),
    preamble: preamble.join("\n").trim(),
  };
};
