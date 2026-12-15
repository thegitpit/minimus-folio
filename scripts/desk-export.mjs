import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { publicationRevision } from "./publish-center.mjs";

const DATA_URI_LIMIT = 200_000;
const HUBSPOT = "HubSpot's HTML allowlist is not published, so this command does not write a HubSpot file.";

const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/gu, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;",
}[char]));

const inline = (nodes) => {
  if (!Array.isArray(nodes)) return "";
  return nodes.map((node) => {
    if (!node || typeof node !== "object") return "";
    if (node.type === "hardBreak") return "<br>";
    if (node.type !== "text") return "";
    let text = escapeHTML(node.text || "");
    for (const mark of Array.isArray(node.marks) ? node.marks : []) {
      if (mark?.type === "bold" || mark?.type === "strong") text = `<strong>${text}</strong>`;
      else if (mark?.type === "italic" || mark?.type === "em") text = `<em>${text}</em>`;
      else if (mark?.type === "code") text = `<code>${text}</code>`;
      else if (mark?.type === "link") {
        const href = String(mark.attrs?.href || "").trim();
        if (/^(https?:|mailto:|\/|#)/iu.test(href) && !/^javascript:/iu.test(href)) {
          text = `<a href="${escapeHTML(href)}">${text}</a>`;
        }
      }
    }
    return text;
  }).join("");
};

const blocks = (nodes) => {
  if (!Array.isArray(nodes)) return "";
  return nodes.map((node) => {
    if (!node || typeof node !== "object") return "";
    if (node.type === "heading") {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 2));
      const text = inline(node.content).trim();
      return text ? `<h${level}>${text}</h${level}>` : "";
    }
    if (node.type === "paragraph") {
      const text = inline(node.content).trim();
      return text ? `<p>${text}</p>` : "";
    }
    if (node.type === "bulletList" || node.type === "orderedList") {
      const tag = node.type === "bulletList" ? "ul" : "ol";
      const items = (node.content || []).map((item) => {
        const inner = blocks(item?.content);
        return inner ? `<li>${inner}</li>` : "";
      }).filter(Boolean).join("");
      return items ? `<${tag}>${items}</${tag}>` : "";
    }
    if (node.type === "blockquote") {
      const inner = blocks(node.content);
      return inner ? `<blockquote>${inner}</blockquote>` : "";
    }
    if (node.type === "assetBlock" || node.type === "image") return "";
    return blocks(node.content);
  }).filter(Boolean).join("\n");
};

const imageSrc = (bytes) => {
  if (!bytes || bytes.byteLength > DATA_URI_LIMIT) return "";
  const type = bytes[0] === 0x89 ? "image/png"
    : bytes[0] === 0xff ? "image/jpeg"
      : bytes[0] === 0x47 ? "image/gif"
        : bytes[0] === 0x52 ? "image/webp"
          : "";
  if (!type) return "";
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
};

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

const inside = (parent, child) => {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !rel.startsWith(".."));
};

// Resolves symlinks in the part of the path that exists, so a folder that is not made yet still compares by its real location.
const realLocation = async (path) => {
  try {
    return await realpath(path);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    const parent = dirname(path);
    if (parent === path) return path;
    return join(await realLocation(parent), basename(path));
  }
};

export const exportDeskArticles = async ({ center, out }) => {
  const centerRoot = await lstat(center).then(async (info) => {
    if (!info.isDirectory()) throw new Error("Use a center folder.");
    return realpath(center);
  }).catch((error) => {
    if (error?.code === "ENOENT") throw new Error("The center folder was not found.");
    throw error;
  });
  const outRoot = await realLocation(out);
  if (inside(centerRoot, outRoot) || inside(outRoot, centerRoot)) {
    throw new Error("Choose an export folder outside the center.");
  }
  const catalog = await readJson(join(centerRoot, "catalog.json"));
  if (!Array.isArray(catalog?.articles)) throw new Error("The center must contain a catalog.json with an articles array.");
  const locale = typeof catalog.locale === "string" && /^[a-z]{2}(?:-[A-Z]{2})?$/u.test(catalog.locale) ? catalog.locale : "en";
  await mkdir(join(outRoot, "images"), { recursive: true });
  const articles = [];
  const omitted = [];
  for (const row of catalog.articles) {
    const id = typeof row?.id === "string" ? row.id : "";
    if (!id) continue;
    let review;
    try {
      review = await readJson(join(centerRoot, "articles", `${id}.json`));
    } catch {
      omitted.push({ id, reason: "The center article has no review file." });
      continue;
    }
    const document = review?.document?.value?.type === "doc" ? review.document.value : null;
    const title = String(review?.article?.title || id);
    if (!document) {
      omitted.push({ id, reason: "The center article has no document." });
      continue;
    }
    const revision = publicationRevision({
      id,
      path: row.path || "",
      title,
      category: String(row.category || ""),
      document,
      related: review.related,
    });
    if (review.publishable !== true || review.approved_revision !== revision) {
      omitted.push({ id, reason: "This article is not the approved revision." });
      continue;
    }
    const images = [];
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      const hash = String(node.attrs?.contentHash || "");
      if ((node.type === "assetBlock" || node.type === "image") && /^[a-f0-9]{64}$/u.test(hash)) {
        images.push({ hash, alt: String(node.attrs?.alt || "") });
      }
      for (const child of node.content || []) walk(child);
    };
    walk(document);
    const attachments = [];
    const figureHtml = [];
    for (const image of images) {
      let bytes = null;
      try {
        bytes = await readFile(join(centerRoot, "images", image.hash));
      } catch {
        bytes = null;
      }
      const alt = escapeHTML(image.alt);
      const src = bytes ? imageSrc(bytes) : "";
      if (src) figureHtml.push(`<figure><img src="${src}" alt="${alt}"><figcaption>${alt}</figcaption></figure>`);
      else figureHtml.push(`<figure><figcaption>${alt}</figcaption></figure>`);
      if (bytes && !src) {
        await writeFile(join(outRoot, "images", image.hash), bytes);
        attachments.push({ hash: image.hash, file: `images/${image.hash}`, alt: image.alt });
      }
      if (!bytes) attachments.push({ hash: image.hash, file: "", alt: image.alt, reason: "The image file is missing." });
    }
    const body = [blocks(document.content), ...figureHtml].filter(Boolean).join("\n");
    if (/<script|<style|javascript:/iu.test(body)) throw new Error(`The article ${id} produced HTML Zendesk would treat as unsafe.`);
    articles.push({ id, title, locale, draft: false, body, ...(attachments.length ? { attachments } : {}) });
  }
  const file = join(outRoot, "zendesk-articles.json");
  await writeFile(file, `${JSON.stringify({
    format: "minimus-folio-zendesk-articles.v1",
    articles,
  }, null, 2)}\n`);
  return {
    format: "minimus-folio-desk-export.v1",
    status: "complete",
    file,
    zendesk: articles.map((article) => article.id),
    omitted,
    hubspot: HUBSPOT,
  };
};
