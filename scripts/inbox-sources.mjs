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

export const blocksFromHtml = (html) => htmlBlocks(html);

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
      throw new Error("This zip uses a layout Folio cannot read.");
    }
    const payload = data.subarray(start, start + compressedSize);
    if (payload.length !== compressedSize) throw new Error("This zip is incomplete.");
    let content = payload;
    if (method === 8) content = inflateRawSync(payload);
    else if (method !== 0) throw new Error("This zip uses a compression Folio cannot read.");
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

const regionById = (html, id) => {
  const open = new RegExp(`<([a-z0-9]+)\\b[^>]*\\bid\\s*=\\s*["']${id}["'][^>]*>`, "iu").exec(html);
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

const confluenceTitle = (html, filename) => {
  const titled = plainText(regionById(html, "title-text") || "");
  if (titled) return titled.slice(0, 240);
  const fromTag = plainText((/<title>([\s\S]*?)<\/title>/iu.exec(html) || [])[1] || "")
    .replace(/\s+[-–].*$/u, "")
    .trim();
  if (fromTag) return fromTag.slice(0, 240);
  return filename.replace(/\.html$/iu, "").split("/").at(-1).replace(/[-_]+/gu, " ").trim().slice(0, 240) || "Untitled page";
};

export const readConfluenceZip = (bytes) => {
  let files;
  try {
    files = readZip(bytes);
  } catch (error) {
    return { ok: false, error: error.message };
  }
  const pages = [];
  for (const [name, content] of files) {
    if (!/\.html?$/iu.test(name) || /(^|\/)index\.html?$/iu.test(name)) continue;
    const html = content.toString("utf8");
    const body = regionByClass(html, "wiki-content") || regionById(html, "main-content") || regionById(html, "content");
    if (body == null) continue;
    const blocks = [];
    const skippedImages = [];
    for (const block of htmlBlocks(body)) {
      if (block.type !== "image") {
        blocks.push(block);
        continue;
      }
      if (!block.src || /^https?:/iu.test(block.src) || block.src.startsWith("//")) {
        if (block.src) {
          skippedImages.push(block.src);
          blocks.push({ type: "image", src: block.src, alt: block.alt || "" });
        }
        continue;
      }
      let decoded = block.src.split("?")[0].split("#")[0];
      try { decoded = decodeURIComponent(decoded); } catch { /* keep the literal path */ }
      const dir = name.includes("/") ? name.slice(0, name.lastIndexOf("/") + 1) : "";
      const parts = [];
      for (const segment of `${dir}${decoded.replace(/^\.\//u, "")}`.split("/")) {
        if (!segment || segment === ".") continue;
        if (segment === "..") parts.pop();
        else parts.push(segment);
      }
      const media = files.get(parts.join("/"));
      if (!media) {
        skippedImages.push(block.src);
        blocks.push({ type: "image", src: block.src, alt: block.alt || "" });
        continue;
      }
      blocks.push({ type: "image-bytes", alt: block.alt || "Image", filename: parts.at(-1) || "image.png", bytes: media });
    }
    if (!blocks.some((block) => block.type !== "image-bytes" && block.type !== "image" && block.text)) continue;
    pages.push({ title: confluenceTitle(html, name), blocks, skippedImages });
  }
  if (!pages.length) return { ok: false, error: "This zip has no Confluence page." };
  return { ok: true, pages, files };
};

const unquote = (value) => {
  const text = String(value || "").trim();
  if ((text.startsWith("\"") && text.endsWith("\"")) || (text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1);
  }
  return text;
};

const yamlScalar = (value) => {
  const text = unquote(value);
  if (text === "true") return true;
  if (text === "false") return false;
  if (text === "null" || text === "~" || text === "") return text === "" ? "" : null;
  if (/^-?\d+$/u.test(text)) return Number(text);
  return text;
};

export const parseSimpleYaml = (source) => {
  const lines = String(source || "").replace(/\r\n?/gu, "\n").split("\n")
    .filter((line) => line.trim() && !/^\s*#/u.test(line));
  let index = 0;
  const indentOf = (line) => line.match(/^ */u)[0].length;
  const parse = (level) => {
    let map = null;
    let list = null;
    while (index < lines.length) {
      const line = lines[index];
      const indent = indentOf(line);
      if (indent < level) break;
      if (indent > level) throw new Error("This OpenAPI file has a YAML indent Folio cannot read.");
      const body = line.slice(indent);
      if (body.startsWith("- ")) {
        if (map) throw new Error("This OpenAPI file mixes a list into a map Folio cannot read.");
        list = list || [];
        index += 1;
        const rest = body.slice(2).trim();
        const keyed = /^([^:#][^:]*):\s*(.*)$/u.exec(rest);
        if (!keyed) {
          list.push(yamlScalar(rest));
          continue;
        }
        const key = unquote(keyed[1]);
        const inline = keyed[2].trim();
        const item = {};
        if (inline === "|" || inline === ">") {
          const chunk = [];
          while (index < lines.length && indentOf(lines[index]) > indent) {
            chunk.push(lines[index].slice(indent + 2));
            index += 1;
          }
          item[key] = chunk.join(inline === "|" ? "\n" : " ").trim();
        } else if (inline === "") {
          item[key] = parse(indent + 2);
        } else {
          item[key] = yamlScalar(inline);
        }
        if (index < lines.length && indentOf(lines[index]) === indent + 2 && !lines[index].trim().startsWith("- ")) {
          const more = parse(indent + 2);
          if (more && typeof more === "object" && !Array.isArray(more)) Object.assign(item, more);
        }
        list.push(item);
        continue;
      }
      const keyed = /^([^:#][^:]*):\s*(.*)$/u.exec(body);
      if (!keyed) throw new Error("This OpenAPI file has a YAML line Folio cannot read.");
      if (list) throw new Error("This OpenAPI file mixes a map into a list Folio cannot read.");
      map = map || {};
      index += 1;
      const key = unquote(keyed[1]);
      const inline = keyed[2].trim();
      if (inline === "|" || inline === ">") {
        const chunk = [];
        while (index < lines.length && indentOf(lines[index]) > indent) {
          chunk.push(lines[index].slice(indent + 2));
          index += 1;
        }
        map[key] = chunk.join(inline === "|" ? "\n" : " ").trim();
      } else if (inline === "") {
        map[key] = parse(indent + 2);
      } else {
        map[key] = yamlScalar(inline);
      }
    }
    return list || map || {};
  };
  return parse(0);
};

const openApiDocument = (spec) => {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return null;
  if (!spec.openapi && !spec.swagger) return null;
  return spec;
};

const operationArticles = (spec) => {
  const paths = spec.paths && typeof spec.paths === "object" ? spec.paths : {};
  const methods = ["get", "post", "put", "patch", "delete"];
  const articles = [];
  for (const [route, item] of Object.entries(paths)) {
    if (!item || typeof item !== "object") continue;
    for (const method of methods) {
      const operation = item[method];
      if (!operation || typeof operation !== "object") continue;
      const summary = String(operation.summary || `${method.toUpperCase()} ${route}`).trim();
      const blocks = [];
      if (operation.description) blocks.push({ type: "paragraph", text: String(operation.description).trim() });
      const parameters = Array.isArray(operation.parameters) ? operation.parameters : [];
      if (parameters.length) {
        blocks.push({ type: "heading", level: 2, text: "Parameters" });
        for (const parameter of parameters) {
          if (!parameter?.name) continue;
          const detail = [parameter.name, parameter.in ? `(${parameter.in})` : "", parameter.description ? `: ${parameter.description}` : ""]
            .filter(Boolean).join(" ");
          blocks.push({ type: "paragraph", text: detail.replace(/\s+/gu, " ").trim() });
        }
      }
      const responses = operation.responses && typeof operation.responses === "object" ? operation.responses : {};
      const codes = Object.keys(responses);
      if (codes.length) {
        blocks.push({ type: "heading", level: 2, text: "Responses" });
        for (const code of codes) {
          const response = responses[code] || {};
          blocks.push({ type: "paragraph", text: `${code}: ${response.description || ""}`.trim() });
        }
      }
      if (!blocks.length) blocks.push({ type: "paragraph", text: summary });
      if (!blocks.some((block) => block.type === "heading")) {
        blocks.unshift({ type: "heading", level: 2, text: "Overview" });
      }
      articles.push({
        title: summary.slice(0, 240),
        slug: `${method}-${String(route).replace(/[{}]/gu, "")}`,
        blocks,
      });
    }
  }
  return articles;
};

export const readOpenApi = (raw) => {
  const text = String(raw || "").trim();
  if (!text) return { ok: false, error: "This OpenAPI file is empty." };
  let spec;
  try {
    spec = text.startsWith("{") ? JSON.parse(text) : parseSimpleYaml(text);
  } catch (error) {
    return { ok: false, error: error.message || "This OpenAPI file could not be read." };
  }
  const document = openApiDocument(spec);
  if (!document) return { ok: false, error: "This file is not an OpenAPI document." };
  const articles = operationArticles(document);
  if (!articles.length) return { ok: false, error: "This OpenAPI file has no operations." };
  return { ok: true, articles };
};

export const readZendeskBackup = (raw) => {
  let parsed;
  try {
    parsed = JSON.parse(String(raw || ""));
  } catch {
    return { ok: false, error: "This JSON file is not a Zendesk article backup." };
  }
  const articles = Array.isArray(parsed) ? parsed : parsed?.articles;
  if (!Array.isArray(articles) || !articles.some((article) => article && typeof article.title === "string" && typeof article.body === "string")) {
    return { ok: false, error: "This JSON file is not a Zendesk article backup." };
  }
  const kept = [];
  let skippedDrafts = 0;
  for (const article of articles) {
    if (!article || typeof article.title !== "string") continue;
    if (article.draft === true) {
      skippedDrafts += 1;
      continue;
    }
    const blocks = blocksFromHtml(String(article.body || ""));
    if (!blocks.some((block) => block.type !== "image" && block.text)) continue;
    kept.push({ title: article.title.slice(0, 240), blocks, id: article.id });
  }
  if (!kept.length) return { ok: false, error: "This Zendesk backup has no published article." };
  return { ok: true, articles: kept, skippedDrafts };
};

export const splitChangelog = (raw) => {
  const lines = String(raw || "").replace(/\r\n?/gu, "\n").split("\n");
  const sections = [];
  let title = "";
  let buf = [];
  const flush = () => {
    const body = buf.join("\n").trim();
    const clean = title.replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1").replace(/^\[|\]$/gu, "").trim();
    if (clean && body) sections.push({ title: clean.slice(0, 240), body });
    buf = [];
  };
  for (const line of lines) {
    const heading = /^##\s+(.+?)\s*$/u.exec(line);
    if (heading) {
      flush();
      title = heading[1];
      continue;
    }
    if (title) buf.push(line);
  }
  flush();
  return sections;
};

const catalogPathFromUrl = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  let path = text;
  try {
    path = text.startsWith("/") ? text.split("?")[0].split("#")[0] : new URL(text).pathname;
  } catch {
    return "";
  }
  path = path.replace(/\/+$/u, "");
  return /^\/[A-Za-z0-9]+(?:[/-][A-Za-z0-9]+)*$/u.test(path) ? path : "";
};

const htmlOrMarkdownBlocks = (html, markdown) => {
  const body = String(html || "").trim();
  if (body) return htmlBlocks(body);
  const text = String(markdown || "").trim();
  if (!text) return [];
  return text.split(/\n{2,}/u).map((part) => part.replace(/\s+/gu, " ").trim()).filter(Boolean)
    .map((part) => ({ type: "paragraph", text: part }));
};

const keptArticle = (title, blocks, extra = {}) => {
  if (!blocks.some((block) => block.type !== "image" && block.text)) return null;
  return { title: String(title || "Untitled article").slice(0, 240), blocks, ...extra };
};

const parseJson = (raw, error) => {
  try {
    return { ok: true, value: JSON.parse(String(raw || "")) };
  } catch {
    return { ok: false, error };
  }
};

const intercomArticles = (parsed) => {
  if (!parsed || typeof parsed !== "object") return null;
  if (Array.isArray(parsed)) return parsed;
  if (parsed.type === "article" || (parsed.title && (parsed.body != null || parsed.body_markdown != null) && parsed.state)) {
    return [parsed];
  }
  if (Array.isArray(parsed.data) && (parsed.type === "list" || parsed.data.some((item) => item?.type === "article"))) {
    return parsed.data;
  }
  if (Array.isArray(parsed.articles) && parsed.articles.some((item) => item?.type === "article" || item?.state)) {
    return parsed.articles;
  }
  return null;
};

export const looksLikeIntercomExport = (raw) => {
  const parsed = parseJson(raw, "");
  return parsed.ok && Boolean(intercomArticles(parsed.value)?.some((article) => article && (article.type === "article" || article.state)));
};

export const readIntercomExport = (raw) => {
  const parsed = parseJson(raw, "This JSON file is not an Intercom article export.");
  if (!parsed.ok) return parsed;
  const articles = intercomArticles(parsed.value);
  if (!articles) return { ok: false, error: "This JSON file is not an Intercom article export." };
  const kept = [];
  let skippedDrafts = 0;
  let missingBody = 0;
  for (const article of articles) {
    if (!article || typeof article !== "object") continue;
    if (article.state === "draft") {
      skippedDrafts += 1;
      continue;
    }
    const blocks = htmlOrMarkdownBlocks(article.body, article.body_markdown);
    if (!blocks.length) {
      missingBody += 1;
      continue;
    }
    const item = keptArticle(article.title, blocks, {
      id: article.id,
      movedFrom: catalogPathFromUrl(article.url),
    });
    if (item) kept.push(item);
  }
  if (!kept.length) {
    return {
      ok: false,
      error: missingBody
        ? "This Intercom export has no article body. Save each article, not only the list."
        : "This Intercom export has no published article.",
    };
  }
  return { ok: true, articles: kept, skippedDrafts };
};

const helpScoutArticles = (parsed) => {
  if (!parsed || typeof parsed !== "object") return null;
  if (Array.isArray(parsed)) return parsed;
  if (parsed.article && typeof parsed.article === "object") return [parsed.article];
  if (Array.isArray(parsed.articles)) return parsed.articles;
  if (Array.isArray(parsed.articles?.items)) return parsed.articles.items;
  if (parsed.name && (parsed.text != null || parsed.publicUrl || parsed.collectionId)) return [parsed];
  return null;
};

export const looksLikeHelpScoutExport = (raw) => {
  const parsed = parseJson(raw, "");
  if (!parsed.ok) return false;
  const articles = helpScoutArticles(parsed.value);
  return Boolean(articles?.some((article) => article && (article.text != null || article.publicUrl || article.collectionId) && (article.name || article.slug)));
};

export const readHelpScoutExport = (raw) => {
  const parsed = parseJson(raw, "This JSON file is not a Help Scout article export.");
  if (!parsed.ok) return parsed;
  const articles = helpScoutArticles(parsed.value);
  if (!articles) return { ok: false, error: "This JSON file is not a Help Scout article export." };
  const kept = [];
  let skippedDrafts = 0;
  let missingBody = 0;
  for (const article of articles) {
    if (!article || typeof article !== "object") continue;
    if (article.status === "notpublished") {
      skippedDrafts += 1;
      continue;
    }
    const text = String(article.text || "");
    if (!text.trim()) {
      missingBody += 1;
      continue;
    }
    const blocks = /<[a-z][\s\S]*>/iu.test(text) ? htmlBlocks(text) : [{ type: "paragraph", text: text.replace(/\s+/gu, " ").trim() }];
    const item = keptArticle(article.name || article.title, blocks, {
      id: article.id || article.number || article.slug,
      movedFrom: catalogPathFromUrl(article.publicUrl),
    });
    if (item) kept.push(item);
  }
  if (!kept.length) {
    return {
      ok: false,
      error: missingBody
        ? "This Help Scout export has no article text. Save each article, not only the list."
        : "This Help Scout export has no published article.",
    };
  }
  return { ok: true, articles: kept, skippedDrafts };
};

const zipPath = (name) => String(name || "").replaceAll("\\", "/").replace(/^\.\//u, "");

const gitBookRoot = (files) => {
  const names = [...files.keys()].map(zipPath);
  const summary = names.find((name) => /(^|\/)SUMMARY\.md$/iu.test(name));
  if (summary) return summary.includes("/") ? summary.slice(0, summary.lastIndexOf("/") + 1) : "";
  const yaml = names.find((name) => /(^|\/)\.gitbook\.yaml$/iu.test(name));
  if (yaml) return yaml.includes("/") ? yaml.slice(0, yaml.lastIndexOf("/") + 1) : "";
  return null;
};

export const looksLikeGitBookFiles = (files) => gitBookRoot(filesByPath(files)) != null;

export const gitBookOwnedFiles = (input) => {
  const files = filesByPath(input);
  const root = gitBookRoot(files);
  if (root == null) return [];
  const listed = files.has(`${root}SUMMARY.md`)
    ? summaryPages(files.get(`${root}SUMMARY.md`).toString("utf8"), root).map((page) => page.file)
    : [...files.keys()].filter((name) => name.startsWith(root) && /\.md$/iu.test(name) && !/^SUMMARY\.md$/iu.test(name.slice(root.length)));
  return [...new Set([`${root}SUMMARY.md`, ...listed])];
};

const joinZip = (root, relative) => {
  const parts = [];
  for (const segment of `${root}${String(relative || "").replace(/^\.\//u, "")}`.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") parts.pop();
    else parts.push(segment);
  }
  return parts.join("/");
};

const gitBookMarkdown = (raw) => String(raw || "")
  .replace(/\{%\s*hint\b[^%]*%\}/giu, "")
  .replace(/\{%\s*endhint\s*%\}/giu, "")
  .replace(/\{%\s*embed\b[^%]*url=["']([^"']+)["'][^%]*%\}/giu, "\n\n$1\n\n")
  .replace(/<img\b[^>]*>/giu, (tag) => {
    const src = attr(tag, "src");
    const alt = attr(tag, "alt") || "Image";
    return src ? `\n\n![${alt}](${src})\n\n` : "";
  });

const summaryPages = (raw, root) => {
  const pages = [];
  let category = "";
  for (const line of String(raw || "").replace(/\r\n?/gu, "\n").split("\n")) {
    const group = /^##\s+(.+?)\s*$/u.exec(line);
    if (group) {
      category = group[1].replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1").trim();
      continue;
    }
    const link = /^\s*[-*+]\s+\[([^\]]+)\]\(([^)]+)\)/u.exec(line);
    if (!link) continue;
    const href = link[2].trim().split(/\s+/u)[0].replace(/^<|>$/gu, "");
    if (!href || /^https?:/iu.test(href) || href.startsWith("//") || href.startsWith("#")) continue;
    pages.push({ title: link[1].trim(), file: joinZip(root, href.split("#")[0]), category });
  }
  return pages;
};

const yamlRedirects = (raw) => {
  const redirects = [];
  let inRedirects = false;
  for (const line of String(raw || "").replace(/\r\n?/gu, "\n").split("\n")) {
    if (/^redirects\s*:/u.test(line)) {
      inRedirects = true;
      continue;
    }
    if (inRedirects && /^\S/u.test(line) && !/^\s/u.test(line)) break;
    if (!inRedirects) continue;
    const match = /^\s+([^:#][^:]*):\s*(.+?)\s*$/u.exec(line);
    if (!match) continue;
    redirects.push({ from: unquote(match[1]).replace(/^\.\//u, ""), to: unquote(match[2]).replace(/^\.\//u, "") });
  }
  return redirects;
};

const gitBookMovedFrom = (file, root, redirects) => {
  const relative = file.startsWith(root) ? file.slice(root.length) : file;
  const paths = [];
  const page = `/${relative.replace(/\.md$/iu, "").replace(/\/README$/iu, "").replace(/\/index$/iu, "")}`.replace(/\/+$/u, "") || "/";
  const catalog = catalogPathFromUrl(page === "/" ? "" : page);
  if (catalog) paths.push(catalog);
  for (const redirect of redirects) {
    const target = joinZip(root, redirect.to);
    if (target !== file && target !== relative) continue;
    const from = catalogPathFromUrl(redirect.from.startsWith("/") ? redirect.from : `/${redirect.from.replace(/\.md$/iu, "")}`);
    if (from) paths.push(from);
  }
  return [...new Set(paths)];
};

const filesByPath = (files) => {
  const mapped = new Map();
  for (const [name, content] of files) mapped.set(zipPath(name), content);
  return mapped;
};

export const readGitBookExport = (input) => {
  const files = filesByPath(input);
  const root = gitBookRoot(files);
  if (root == null) return { ok: false, error: "This export has no GitBook SUMMARY.md." };
  const listed = files.has(`${root}SUMMARY.md`)
    ? summaryPages(files.get(`${root}SUMMARY.md`).toString("utf8"), root)
    : [];
  const markdownNames = [...files.keys()].filter((name) => {
    if (!name.startsWith(root) || !/\.md$/iu.test(name)) return false;
    const local = name.slice(root.length);
    return local && !/^SUMMARY\.md$/iu.test(local) && !local.startsWith(".gitbook/");
  });
  const order = listed.length ? listed : markdownNames.map((file) => ({ title: "", file, category: "" }));
  const redirects = files.has(`${root}.gitbook.yaml`) ? yamlRedirects(files.get(`${root}.gitbook.yaml`).toString("utf8")) : [];
  const pages = [];
  const seen = new Set();
  for (const entry of order) {
    const file = zipPath(entry.file);
    if (!file || seen.has(file)) continue;
    seen.add(file);
    const content = files.get(file);
    if (!content) continue;
    const markdown = gitBookMarkdown(content.toString("utf8"));
    if (!markdown.trim()) continue;
    pages.push({
      title: entry.title,
      file,
      category: entry.category || "",
      markdown,
      movedFrom: gitBookMovedFrom(file, root, redirects),
    });
  }
  if (!pages.length) return { ok: false, error: "This GitBook export has no page." };
  return { ok: true, pages, files, root };
};

export const resolveExportImage = (input, pageFile, src) => {
  if (!src || /^https?:/iu.test(src) || src.startsWith("//")) return null;
  const files = input instanceof Map && [...input.keys()].every((name) => zipPath(name) === name) ? input : filesByPath(input);
  let decoded = src.split("?")[0].split("#")[0];
  try { decoded = decodeURIComponent(decoded); } catch { /* keep the literal path */ }
  const dir = pageFile.includes("/") ? pageFile.slice(0, pageFile.lastIndexOf("/") + 1) : "";
  const path = joinZip(dir, decoded);
  const media = files.get(path);
  return media ? { path, bytes: media, filename: path.split("/").at(-1) || "image.png" } : null;
};
