import { compileArticleMarkdown } from "./article-markdown.js";
import { patternLines, searchContent } from "./search-content.js";
export { searchContent };
import { createHash, randomUUID } from "node:crypto";
import { link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, rmdir, unlink, writeFile } from "node:fs/promises";
import { hostname, uptime } from "node:os";
import { basename, dirname, join, posix, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJSONString, contentFingerprint } from "./canonical-json.js";
import { documentPlainText, publicationCanonicalJSON, publicationContent, relatedNames, SEARCH_DRAFT_STUB } from "./publication-revision.js";
import {
  parseScreenshotSlots,
  PREVIEW_FIGURE_ALT,
  previewFigureContent,
  previewFigureSlot,
  revisionScreenshots,
  slotsForArticle,
} from "./screenshot-slot.js";

const PAGE_CSP = "default-src 'self'; base-uri 'none'; connect-src 'none'; form-action 'none'; img-src 'self' data: blob:; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'";
const NO_MATCH_MESSAGE = "No articles match that search.";
const CATALOG_PATH = /^\/[A-Za-z0-9]+(?:[/-][A-Za-z0-9]+)*$/u;
const CENTER_ID = /^[a-z0-9-]+$/u;
const IMAGE_HASH = /^[a-f0-9]{64}$/u;
const REVISION_ID = /^[a-f0-9]{12,64}$/u;
const SITE_MANIFEST = ".folio-publish-manifest";
const SITE_FORMAT = "minimus-folio-public-site.v1";
// Files a web host or a Git checkout keeps in the site folder. A publish carries them to the new build.
const HOST_FILES = new Map([[".git", ["file", "directory"]], ["CNAME", ["file"]], [".nojekyll", ["file"]]]);
// macOS writes this file when a person opens the folder.
const FINDER_FILE = ".DS_Store";
export const PATTERN_REFERENCE_ID = "inbox-section-pattern-reference";

const escapeHTML = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const normalizeBase = (value) => {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || trimmed === "/") return "/";
  if (!trimmed.startsWith("/") || trimmed.includes("\\") || trimmed.includes("..") || trimmed.includes("//") || /\s/u.test(trimmed)) {
    throw new Error("The base path must be a single absolute path, such as / or /minimus-folio/.");
  }
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
};

const pathHead = (value) => {
  const text = String(value ?? "");
  const end = text.search(/[?#]/u);
  return end === -1 ? text : text.slice(0, end);
};

const repeatedBase = (base, catalogPath) => {
  if (base === "/") return false;
  const prefix = base.slice(0, -1);
  const pathname = pathHead(catalogPath);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
};

const joinBase = (base, catalogPath) => {
  const suffix = catalogPath.startsWith("/") ? catalogPath : `/${catalogPath}`;
  if (repeatedBase(base, suffix)) return suffix;
  const prefix = base === "/" ? "" : base.slice(0, -1);
  return `${prefix}${suffix}`;
};

const supportConfidenceBlocksPublish = (raw) => raw?.profile === "support" && raw?.confidence !== "validated";

const clipDescription = (value) => {
  const text = String(value || "").replace(/\s+/gu, " ").trim();
  if (!text || /[\u0000-\u001f\u007f]/u.test(text)) return "";
  if (text.length <= 160) return text;
  const sliced = text.slice(0, 157);
  const space = sliced.lastIndexOf(" ");
  const cut = space >= 80 ? sliced.slice(0, space) : sliced;
  return `${cut.trimEnd()}...`;
};

const plainNode = (node) => {
  if (!node || typeof node !== "object") return "";
  if (node.type === "text") return String(node.text || "");
  if (node.type === "hardBreak") return " ";
  return (Array.isArray(node.content) ? node.content : []).map(plainNode).join(node.type === "paragraph" ? "" : " ");
};

const articleLead = (document) => {
  const content = Array.isArray(document?.content) ? document.content : [];
  for (const node of content) {
    if (!node || node.type === "heading" || node.attrs?.templateGuidance === true) continue;
    const text = plainNode(node).replace(/\s+/gu, " ").trim();
    if (text) return clipDescription(text);
  }
  return "";
};

const normalizeCatalogPath = (value) => {
  const path = String(value ?? "").trim().replace(/\/+$/u, "");
  return CATALOG_PATH.test(path) ? path : "";
};

// The file a host serves at an address when the site is mounted at its base.
const fileForHref = (base, href) => [...href.slice(base.length).split("/").filter(Boolean), "index.html"].join("/");

const categorySlug = (name) => String(name ?? "")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/gu, "-")
  .replace(/^-+|-+$/gu, "");

// Some hosts add a slash to the end of a page address and some do not, so an address
// relative to the page would point to a different place on each.
const siteFileHref = (base, file) => `${base}${file}`;

const categoryHref = (base, slug) => siteFileHref(base, `categories/${slug}`);

// Article Markdown sits beside the HTML folder: /help/cash is help/cash.md.
const markdownFileForHref = (base, href) => `${href.slice(base.length).split("/").filter(Boolean).join("/")}.md`;

const markdownHref = (href) => `${href}.md`;

const jsonLdScript = (data) => {
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  return `<script type="application/ld+json">${json}</script>\n`;
};

const breadcrumbList = (crumbs) => ({
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map((crumb, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: crumb.title,
    ...(crumb.href ? { item: crumb.href } : {}),
  })),
});

const publishedMarkdownDocument = (document, { base, imageFiles }) => {
  const rewrite = (node) => {
    if (!node || typeof node !== "object") return node;
    const next = Array.isArray(node) ? node.map(rewrite) : { ...node };
    if (Array.isArray(node.content)) next.content = node.content.map(rewrite);
    if (Array.isArray(node.marks)) {
      next.marks = node.marks.map((mark) => {
        if (mark?.type !== "link") return mark;
        const href = publishedLink(mark.attrs?.href, base);
        return href ? { ...mark, attrs: { ...mark.attrs, href } } : { type: mark.type };
      });
    }
    if (node.type === "assetBlock") {
      const hash = String(node.attrs?.contentHash || node.attrs?.assetId || "");
      const image = imageFiles.get(hash);
      next.attrs = {
        ...node.attrs,
        assetId: hash || node.attrs?.assetId,
        ...(image ? { src: siteFileHref(base, image.file), filename: siteFileHref(base, image.file) } : {}),
      };
    }
    return next;
  };
  return rewrite(document);
};

const publishedMarkdownAssets = (imageFiles, base) => [...imageFiles.entries()].map(([hash, image]) => ({
  id: hash,
  filename: siteFileHref(base, image.file),
  src: siteFileHref(base, image.file),
}));

const llmsLinkTitle = (value) => String(value ?? "").replaceAll("[", "\\[").replaceAll("]", "\\]");

const insideDirectory = (parent, child) => {
  const boundary = parent.endsWith(sep) ? parent : `${parent}${sep}`;
  return child === parent || child.startsWith(boundary);
};

export const resolveExistingParents = async (path) => {
  try {
    return await realpath(path);
  } catch (error) {
    const parent = dirname(path);
    if (error?.code !== "ENOENT" || parent === path) throw error;
    return join(await resolveExistingParents(parent), basename(path));
  }
};

export const imageExtension = (bytes) => {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "gif";
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "webp";
  return "bin";
};

const updatedStamp = (value) => {
  const text = String(value ?? "").trim();
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : "";
};

const publishedLink = (href, base) => {
  const value = String(href ?? "").trim();
  if (!value || /[\s\u0000-\u001f]/u.test(value) || value.startsWith("//")) return "";
  if (value.startsWith("#") || value.startsWith("?") || value.startsWith("./") || value.startsWith("../")) return value;
  if (value.startsWith("/")) return joinBase(base, value);
  if (/^(?:mailto|tel):.+/iu.test(value)) return value;
  if (/^https?:\/\//iu.test(value)) {
    try {
      const parsed = new URL(value);
      if (parsed.hostname && ["http:", "https:"].includes(parsed.protocol)) return value;
    } catch {
      return "";
    }
    return "";
  }
  if (/^[a-z][a-z0-9+.-]*:/iu.test(value)) return "";
  return value;
};

const renderInline = (nodes, { base, links }) => {
  if (!Array.isArray(nodes)) return "";
  let previousLink;
  return nodes.map((node, index) => {
    if (!node || typeof node !== "object") return "";
    if (node.type === "hardBreak") return "<br>";
    if (node.type !== "text") return escapeHTML(node.text || "");
    const label = String(node.text || "");
    let text = escapeHTML(label);
    for (const mark of Array.isArray(node.marks) ? node.marks : []) {
      if (mark?.type === "bold" || mark?.type === "strong") text = `<strong>${text}</strong>`;
      else if (mark?.type === "italic" || mark?.type === "em") text = `<em>${text}</em>`;
      else if (mark?.type === "underline") text = `<u>${text}</u>`;
      else if (mark?.type === "code") text = `<code>${text}</code>`;
      else if (mark?.type === "link") {
        const destination = String(mark.attrs?.href ?? "").trim();
        const href = publishedLink(destination, base);
        if (href) {
          if (previousLink?.index === index - 1 && previousLink.link.destination === destination) {
            previousLink.link.linkText += label;
            previousLink.index = index;
          } else {
            const link = { href, destination, linkText: label };
            links.push(link);
            previousLink = { index, link };
          }
          text = `<a href="${escapeHTML(href)}">${text}</a>`;
        }
      }
    }
    return text;
  }).join("");
};

const renderBlocks = (nodes, context) => {
  if (!Array.isArray(nodes)) return "";
  return nodes.map((node) => renderBlock(node, context)).filter(Boolean).join("\n");
};

const renderBlock = (node, context) => {
  if (!node || typeof node !== "object") return "";
  switch (node.type) {
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 2));
      const text = renderInline(node.content, context).trim();
      if (!text) return "";
      const anchor = node.attrs?.stableAnchor;
      const hasAnchor = typeof anchor === "string" && anchor && !/[\u0000-\u0020\u007f]/u.test(anchor);
      if (hasAnchor) context.anchors.add(anchor);
      const id = hasAnchor ? ` id="${escapeHTML(anchor)}"` : "";
      return `<h${level}${id}>${text}</h${level}>`;
    }
    case "paragraph": {
      if (node.attrs?.templateGuidance === true) return "";
      const text = renderInline(node.content, context).trim();
      return text ? `<p>${text}</p>` : "";
    }
    case "bulletList":
      return renderList(node, context, "ul");
    case "orderedList":
      return renderList(node, context, "ol");
    case "listItem":
      return renderBlocks(node.content, context);
    case "blockquote": {
      const inner = renderBlocks(node.content, context);
      return inner ? `<blockquote>${inner}</blockquote>` : "";
    }
    case "codeBlock": {
      const code = (Array.isArray(node.content) ? node.content : [])
        .map((child) => child?.text || "")
        .join("");
      return `<pre><code>${escapeHTML(code)}</code></pre>`;
    }
    case "horizontalRule":
      return "<hr>";
    case "assetBlock":
      return renderImage(node.attrs, context.imageSrc);
    case "patternBlock":
      return patternLines(node.attrs).map((line) => `<p>${escapeHTML(line)}</p>`).join("\n");
    case "managedBlock": {
      const title = String(node.attrs?.title || "").trim();
      const description = String(node.attrs?.description || "").trim();
      return [title, description].filter(Boolean).map((line) => `<p>${escapeHTML(line)}</p>`).join("\n");
    }
    case "table":
      return renderTable(node, context);
    default:
      return renderBlocks(node.content, context);
  }
};

const renderList = (node, context, tag) => {
  const items = (Array.isArray(node.content) ? node.content : [])
    .map((item) => {
      const inner = renderBlocks(item?.content, context);
      return inner ? `<li>${inner}</li>` : "";
    })
    .filter(Boolean)
    .join("");
  return items ? `<${tag}>${items}</${tag}>` : "";
};

const renderTable = (node, context) => {
  const cellContext = { ...context, imageSrc: () => null };
  const rows = (Array.isArray(node.content) ? node.content : [])
    .filter((row) => row?.type === "tableRow")
    .map((row) => {
      const cells = (Array.isArray(row.content) ? row.content : []).map((cell) => {
        const tag = cell?.type === "tableHeader" ? "th" : "td";
        const inner = renderBlocks(cell?.content, cellContext);
        return `<${tag}>${inner}</${tag}>`;
      }).join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");
  return rows ? `<table>${rows}</table>` : "";
};

const renderImage = (attrs, imageSrc) => {
  const hash = String(attrs?.contentHash || "");
  const src = imageSrc(hash);
  if (!src) return "";
  const alt = escapeHTML(attrs?.alt || "");
  return `<img src="${escapeHTML(src)}" alt="${alt}">`;
};

const publicArticleBlocks = ({ id, document }) => {
  const blocks = document?.content;
  if (id !== PATTERN_REFERENCE_ID || !Array.isArray(blocks)) return blocks;
  const heading = blocks.findIndex((block) => block.type === "heading" && block.attrs?.stableAnchor === "section-patterns");
  const list = blocks[heading + 1];
  if (heading === -1 || list?.type !== "bulletList" || !list.content?.length) return blocks;
  const rows = [];
  const cell = (text, type = "tableCell") => ({
    type, content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
  rows.push({ type: "tableRow", content: [cell("Pattern", "tableHeader"), cell("Description", "tableHeader")] });
  for (const item of list.content) {
    const [paragraph] = item.content || [];
    const [name, description] = paragraph?.content || [];
    if (item.content?.length !== 1 || paragraph?.type !== "paragraph" || paragraph.content?.length !== 2
        || name?.type !== "text" || name.marks?.length !== 1 || name.marks[0].type !== "bold"
        || description?.type !== "text" || description.marks?.length
        || !description.text?.startsWith(" — ")) return blocks;
    rows.push({ type: "tableRow", content: [cell(name.text), cell(description.text.slice(3))] });
  }
  return blocks.map((block, index) => index === heading + 1 ? { type: "table", content: rows } : block);
};

// The passages of a page Folio published, read back from its HTML. Related article titles are not part of the text.
const publishedPassages = (body) => body
  .replace(/<nav class="related-articles"[\s\S]*?<\/nav>/gu, "")
  .replace(/<img [^>]*alt="([^"]*)"[^>]*>/gu, "<p>$1</p>")
  .replace(/<br>/gu, " ")
  .replace(/<\/?(?:strong|em|u|code|a)(?: [^>]*)?>/gu, "")
  .split(/<[^>]*>/u)
  .map((text) => text.replaceAll("&quot;", '"').replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&")
    .replace(/\s+/gu, " ").trim())
  .filter(Boolean);

export const collectHashes = (document) => {
  const hashes = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "assetBlock") {
      const hash = String(node.attrs?.contentHash || "");
      if (IMAGE_HASH.test(hash) && !hashes.includes(hash)) hashes.push(hash);
    }
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  walk(document);
  return hashes;
};

const readCenterCatalog = async (centerRoot) => {
  let text;
  try {
    text = await readFile(join(centerRoot, "catalog.json"), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error("The center folder has no catalog.json.");
    throw error;
  }
  let catalog;
  try {
    catalog = JSON.parse(text);
  } catch {
    throw new Error("catalog.json is not valid JSON.");
  }
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    throw new Error("catalog.json must be a JSON object.");
  }
  if (!Array.isArray(catalog.articles)) throw new Error("catalog.json must include an articles array.");
  const title = typeof catalog.title === "string" ? catalog.title.trim() : "";
  const descriptions = catalog.categoryDescriptions;
  if (descriptions !== undefined
      && (!descriptions || typeof descriptions !== "object" || Array.isArray(descriptions)
        || Object.values(descriptions).some((value) => typeof value !== "string"))) {
    throw new Error("catalog.json categoryDescriptions must map category names to text.");
  }
  const headerLink = (url) => typeof url === "string" && /^(?:\/(?!\/)|https?:\/\/|mailto:)/iu.test(url)
    && !url.includes("\\") && Boolean(publishedLink(url, "/"));
  const helpUrl = catalog.helpUrl;
  if (helpUrl !== undefined && !headerLink(helpUrl)) {
    throw new Error("catalog.json helpUrl must be an HTTP, HTTPS, mailto, or root-relative link.");
  }
  const siteLinks = catalog.siteLinks ?? [];
  if (!Array.isArray(siteLinks)
      || siteLinks.some((link) => typeof link?.label !== "string" || !link.label.trim() || !headerLink(link.url))) {
    throw new Error("catalog.json siteLinks must list a label and an HTTP, HTTPS, mailto, or root-relative url for each link.");
  }
  const locale = typeof catalog.locale === "string" && /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u.test(catalog.locale)
    ? catalog.locale
    : "";
  const description = typeof catalog.description === "string" ? clipDescription(catalog.description) : "";
  return {
    articles: catalog.articles,
    title: title || "Help Center",
    locale,
    description,
    categoryDescriptions: new Map(
      Object.entries(descriptions || {}).map(([name, value]) => [name.replace(/\s+/gu, " ").trim(), value.trim()]),
    ),
    helpUrl,
    siteLinks: siteLinks.map(({ label, url }) => ({ label: label.trim(), url })),
  };
};

const readScreenshotSlotFile = async (centerRoot) => {
  try {
    return parseScreenshotSlots(await readFile(join(centerRoot, "images", "slots.json"), "utf8")).slots;
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
};

const classifyRows = async (centerRoot, articles, { approvalId, includeDrafts = false } = {}) => {
  const screenshotSlotFile = await readScreenshotSlotFile(centerRoot);
  const normalized = articles.map((row) => ({
    row: row && typeof row === "object" && !Array.isArray(row) ? row : null,
    id: String(row?.id ?? "").trim(),
    path: normalizeCatalogPath(row?.path),
  }));
  const pathCounts = new Map();
  for (const entry of normalized) {
    if (!entry.path) continue;
    pathCounts.set(entry.path, (pathCounts.get(entry.path) || 0) + 1);
  }
  const seenIds = new Set();
  const skipped = [];
  const accepted = [];
  const addressable = [];
  for (const entry of normalized) {
    const { id, path } = entry;
    if (!entry.row) {
      skipped.push({ id: "", path: "", reason: "catalog row is not an object" });
      continue;
    }
    if (!CENTER_ID.test(id)) {
      skipped.push({ id, path, reason: "catalog id is not a center id" });
      continue;
    }
    if (seenIds.has(id)) {
      skipped.push({ id, path, reason: "catalog id is already used" });
      continue;
    }
    seenIds.add(id);
    if (!path) {
      skipped.push({ id, path: String(entry.row.path ?? ""), reason: "catalog path is missing" });
      continue;
    }
    if (pathCounts.get(path) > 1) {
      skipped.push({ id, path, reason: "duplicate catalog path" });
      continue;
    }
    const reviewPath = join(centerRoot, "articles", `${id}.json`);
    let raw;
    let reviewText;
    try {
      reviewText = await readFile(reviewPath, "utf8");
      raw = JSON.parse(reviewText);
    } catch (error) {
      if (error?.code === "ENOENT") {
        skipped.push({ id, path, reason: "review file is missing" });
        continue;
      }
      if (error instanceof SyntaxError) {
        skipped.push({ id, path, reason: "review file is not readable" });
        continue;
      }
      throw error;
    }
    const documentId = String(raw?.article?.local_document_id ?? "").trim();
    if (documentId !== id) {
      skipped.push({ id, path, reason: "catalog id does not match local_document_id" });
      continue;
    }
    const title = typeof raw?.article?.title === "string" && raw.article.title.trim() ? raw.article.title.trim() : id;
    const related = relatedNames(raw?.related);
    addressable.push({ id, path, title });
    if (raw?.publishable !== true && !includeDrafts && id !== approvalId) {
      skipped.push({ id, path, reason: "not publishable" });
      continue;
    }
    const bodyText = documentPlainText(raw?.document?.value);
    if (bodyText === SEARCH_DRAFT_STUB && id !== approvalId) {
      skipped.push({ id, path, reason: "the search page has no answer yet" });
      continue;
    }
    if (supportConfidenceBlocksPublish(raw) && !includeDrafts && id !== approvalId) {
      skipped.push({ id, path, reason: "support confidence is not validated" });
      continue;
    }
    const category = String(entry.row.category ?? "").replace(/\s+/gu, " ").trim();
    const screenshotSlots = slotsForArticle(screenshotSlotFile, id);
    const screenshots = [];
    for (const record of revisionScreenshots(screenshotSlots, id)) {
      const image = await loadImageFile(centerRoot, record.hash);
      // A recorded hash whose bytes are missing stays out of the approved picture.
      screenshots.push(image.error ? { ...record, hash: "" } : record);
    }
    accepted.push({
      id,
      path,
      title,
      category,
      updated: updatedStamp(entry.row.updated),
      document: raw?.document?.value && typeof raw.document.value === "object" ? raw.document.value : { type: "doc", content: [] },
      related,
      ...(Array.isArray(entry.row.movedFrom) ? { movedFrom: entry.row.movedFrom.map(normalizeCatalogPath).filter(Boolean) } : {}),
      publishable: raw.publishable === true,
      profile: raw.profile,
      confidence: raw.confidence,
      approvedRevision: raw.approved_revision,
      approvalPolicy: raw.approval_policy,
      dismissed: raw.dismissed,
      screenshotSlots,
      screenshots,
      ...(id === approvalId ? { reviewText } : {}),
    });
  }
  return { skipped, accepted, addressable };
};

const addressCollisions = (articles) => {
  const byFile = Map.groupBy(articles, (article) => article.file);
  return articles.flatMap(({ id, path, file }) => {
    if (file === "index.html") return [{ id, path, reason: "address is the help center home page" }];
    return byFile.get(file).length > 1 ? [{ id, path, reason: "address is used by another article" }] : [];
  });
};

const assignCategoryPaths = (articles) => {
  const slugFor = new Map();
  const used = new Set();
  const articleFiles = new Set(articles.map((article) => article.file));
  for (const article of articles) {
    if (!article.category || slugFor.has(article.category)) continue;
    const slug = categorySlug(article.category);
    if (!slug) continue;
    let unique = slug;
    let count = 2;
    while (used.has(unique) || articleFiles.has(`categories/${unique}/index.html`)) {
      unique = `${slug}-${count}`;
      count += 1;
    }
    used.add(unique);
    slugFor.set(article.category, unique);
  }
  return slugFor;
};

const loadImageFile = async (centerRoot, hash) => {
  if (!IMAGE_HASH.test(hash)) return { error: "missing sidecar" };
  const imagesDir = join(centerRoot, "images");
  const source = join(imagesDir, hash);
  if (!insideDirectory(imagesDir, source)) return { error: "missing sidecar" };
  let imagesRoot = "";
  try {
    imagesRoot = await realpath(imagesDir);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return { error: "missing sidecar" };
  }
  let stats;
  try {
    stats = await lstat(source);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return { error: "missing sidecar" };
  }
  if (!stats.isFile()) return { error: "sidecar is not a regular file" };
  let realSource;
  try {
    realSource = await realpath(source);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return { error: "missing sidecar" };
  }
  if (!insideDirectory(imagesRoot, realSource)) return { error: "sidecar is outside the image directory" };
  let bytes;
  try {
    bytes = await readFile(source);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return { error: "missing sidecar" };
  }
  if (createHash("sha256").update(bytes).digest("hex") !== hash) {
    return { error: "sidecar hash does not match its bytes" };
  }
  return { file: `images/${hash}.${imageExtension(bytes)}`, bytes };
};

const copyImages = async (centerRoot, accepted) => {
  const files = new Map();
  const omittedImages = [];
  const noted = new Set();
  const noteOmitted = (article, hash, reason = "missing sidecar") => {
    const key = `${article.id}:${hash}`;
    if (noted.has(key)) return;
    noted.add(key);
    omittedImages.push({ id: article.id, hash, reason });
  };
  for (const article of accepted) {
    const slotHashes = (article.screenshotSlots || [])
      .map((slot) => slot.hash)
      .filter((hash) => IMAGE_HASH.test(hash));
    for (const hash of [...collectHashes(article.document), ...slotHashes]) {
      if (files.has(hash)) continue;
      const image = await loadImageFile(centerRoot, hash);
      if (image.error) {
        noteOmitted(article, hash, image.error);
        continue;
      }
      files.set(hash, image);
    }
  }
  return { files, omittedImages };
};

const DEFAULT_THEME = Object.freeze({
  background: "#f2ead3",
  text: "#323631",
  link: "#2f6567",
  font: "serif",
  layout: "stack",
  logo: "",
});

const THEME_LAYOUTS = new Set(["stack", "sidebar", "preview"]);
const themeLayout = (value) => (THEME_LAYOUTS.has(value) ? value : "stack");

const themeColor = (value, fallback) => (
  typeof value === "string" && /^#[0-9A-Fa-f]{6}$/u.test(value.trim()) ? value.trim() : fallback
);

const readTheme = async (centerRoot) => {
  let text;
  try {
    text = await readFile(join(centerRoot, "theme.json"), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return { ...DEFAULT_THEME, source: "default" };
    throw error;
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ...DEFAULT_THEME, source: "default", ignored: "theme.json is not valid JSON." };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_THEME, source: "default", ignored: "theme.json must be a JSON object." };
  }
  return {
    background: themeColor(raw.background, DEFAULT_THEME.background),
    text: themeColor(raw.text, DEFAULT_THEME.text),
    link: themeColor(raw.link, DEFAULT_THEME.link),
    font: raw.font === "sans" || raw.font === "serif" ? raw.font : DEFAULT_THEME.font,
    layout: themeLayout(raw.layout),
    logo: typeof raw.logo === "string" && (raw.logo.trim() === "" || IMAGE_HASH.test(raw.logo.trim()))
      ? raw.logo.trim()
      : "",
    source: "theme.json",
  };
};

// This function runs as a standalone script in the published help center.
const searchClient = (index, noMatchMessage) => {
  const wordPattern = /[\p{L}\p{M}\p{N}]+/gu;
  const commonWords = new Set("a an and are be can could do does for from how i in is it my of on or should that the this to what when where which with would you your".split(" "));
  const normalize = (word) => word.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const term = (word) => word.replace(/^(\p{L}{4,})(?<![isu])s$/u, "$1");
  const words = (text) => (text.match(wordPattern) || [])
    .map(normalize).filter((word) => word && !commonWords.has(word)).map(term);
  const titleKey = (title) => normalize(title).replace(/\s+/gu, " ").trim();
  const wordSet = (text) => new Set(words(text));
  const searchable = index.map(({ title, href, category, headings, passages }) => ({
    title, href, category,
    normalizedTitle: titleKey(title),
    titleWords: wordSet(title),
    headingWords: wordSet(headings.join(" ")),
    categoryWords: wordSet(category),
    bodyWords: wordSet(passages.join(" ")),
    passages,
  }));

  const excerptFor = (passages, terms) => {
    let best = { passage: passages[0] || "", hits: 0, offset: 0 };
    for (const passage of passages) {
      const matches = Array.from(passage.matchAll(wordPattern)).filter(([word]) => terms.has(term(normalize(word))));
      const hits = new Set(matches.map(([word]) => term(normalize(word)))).size;
      if (hits > best.hits) best = { passage, hits, offset: matches[0].index };
    }
    const limit = 160;
    if (best.passage.length <= limit) return best.passage;
    const offset = Math.max(0, best.offset - 45);
    const start = offset ? best.passage.lastIndexOf(" ", offset) + 1 : 0;
    const end = Math.min(start + limit, best.passage.length);
    const text = best.passage.slice(start, end);
    const excerpt = end < best.passage.length ? text.replace(/\s+\S*$/u, "") : text;
    return `${start ? "…" : ""}${excerpt}${end < best.passage.length ? "…" : ""}`;
  };

  const folioSearch = (query) => {
    const text = String(query ?? "").trim();
    if (!text) return { matches: [], message: "" };
    const terms = new Set(words(text));
    const exactTitle = titleKey(text);
    const ranked = [];
    for (const article of searchable) {
      let coverage = 0;
      let score = 0;
      for (const word of terms) {
        const weight = article.titleWords.has(word) ? 8
          : article.headingWords.has(word) ? 4
          : article.categoryWords.has(word) ? 2
          : article.bodyWords.has(word) ? 1 : 0;
        if (weight) coverage += 1;
        score += weight;
      }
      const exact = article.normalizedTitle === exactTitle;
      if (exact || (terms.size && coverage >= Math.ceil(terms.size / 2))) ranked.push({ article, exact, coverage, score });
    }
    ranked.sort((a, b) => Number(b.exact) - Number(a.exact) || b.coverage - a.coverage || b.score - a.score);
    const hasFullMatch = ranked.some(({ exact, coverage }) => exact || coverage === terms.size);
    const matches = ranked
      .filter(({ exact, coverage }) => !hasFullMatch || exact || coverage === terms.size)
      .map(({ article: { title, href, category, passages } }) => ({
        title, href, category, excerpt: excerptFor(passages, terms),
      }));
    return { matches, message: matches.length ? "" : noMatchMessage };
  };

  globalThis.folioSearch = folioSearch;
  const bindCenterSearch = () => {
    const input = document.querySelector("[data-center-search]");
    const results = document.querySelector("[data-center-search-results]");
    const empty = document.querySelector("[data-center-search-empty]");
    const status = document.querySelector("[data-center-search-status]");
    if (!input || !results || !empty) return;
    const apply = () => {
      const outcome = folioSearch(input.value);
      const rows = outcome.matches.map((match) => {
        const row = document.createElement("li");
        const link = document.createElement("a");
        const category = document.createElement("span");
        link.href = match.href;
        link.textContent = match.title;
        category.textContent = match.category;
        row.append(link, category);
        if (match.excerpt) {
          const excerpt = document.createElement("p");
          excerpt.textContent = match.excerpt;
          row.append(excerpt);
        }
        return row;
      });
      results.replaceChildren(...rows);
      empty.hidden = outcome.message === "";
      if (status) {
        const count = rows.length;
        status.textContent = count ? `${count} ${count === 1 ? "article matches" : "articles match"}.` : outcome.message;
      }
    };
    input.addEventListener("input", apply);
    input.closest?.("form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      apply();
    });
    if (input.value) apply();
  };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindCenterSearch);
    else bindCenterSearch();
  }
};

const renderSearchScript = (articles) => {
  const index = articles.map(({ title, href, category, document }) => ({
    title, href, category, ...searchContent(document),
  }));
  const literal = JSON.stringify(index)
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029")
    .replaceAll("<", "\\u003c");
  return `"use strict";\n(${searchClient})(${literal}, ${JSON.stringify(NO_MATCH_MESSAGE)});\n`;
};

const renderBreadcrumbs = (crumbs) => crumbs.length
  ? `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${crumbs.map(({ title, href }) => href
    ? `<li><a href="${escapeHTML(href)}">${escapeHTML(title)}</a></li>`
    : `<li aria-current="page">${escapeHTML(title)}</li>`).join("")}</ol></nav>`
  : "";

const themeFont = (font) => (
  font === "sans" ? "system-ui, sans-serif" : 'Georgia, "Times New Roman", serif'
);

const renderPage = ({
  title, siteTitle, main, searchSrc, homeHref, categoryLinks, helpHref, siteLinks = [], crumbs = [],
  theme = DEFAULT_THEME, logoSrc = "",
  lang = "en", description = "", canonical = "", listed = true,
  markdownHref: markdownAlternate = "", llmsHref = "", jsonLd = null,
}) => {
  const logo = logoSrc
    ? `<img class="site-logo" src="${escapeHTML(logoSrc)}" alt="">`
    : "";
  const helpLink = helpHref ? `<a href="${escapeHTML(helpHref)}">Get help</a>` : "";
  // A center without siteLinks keeps the header it already publishes.
  const headerLinks = siteLinks.length
    ? `<nav aria-label="Site">${siteLinks
      .map(({ label, href }) => `<a href="${escapeHTML(href)}">${escapeHTML(label)}</a>`).join("")}${helpLink}</nav>`
    : helpLink;
  const layout = themeLayout(theme.layout);
  const descriptionTag = description ? `<meta name="description" content="${escapeHTML(description)}">\n` : "";
  const canonicalTag = canonical ? `<link rel="canonical" href="${escapeHTML(canonical)}">\n` : "";
  const markdownTag = markdownAlternate
    ? `<link rel="alternate" type="text/markdown" href="${escapeHTML(markdownAlternate)}">\n`
    : "";
  const llmsTag = llmsHref ? `<link rel="describedby" href="${escapeHTML(llmsHref)}">\n` : "";
  const robots = listed ? "" : `<meta name="robots" content="noindex">\n`;
  const openGraph = [
    `<meta property="og:title" content="${escapeHTML(title)}">`,
    description ? `<meta property="og:description" content="${escapeHTML(description)}">` : "",
  ].filter(Boolean).join("\n");
  const structured = jsonLd ? jsonLdScript(jsonLd) : "";
  return `<!doctype html>
<html lang="${escapeHTML(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">
<title>${escapeHTML(title)}</title>
${descriptionTag}${canonicalTag}${markdownTag}${llmsTag}${robots}${openGraph}${structured}
<style>
  :root { --folio-background: ${theme.background}; --folio-text: ${theme.text}; --folio-link: ${theme.link}; --folio-font: ${themeFont(theme.font)}; }
  body { margin: 0; background: var(--folio-background); color: var(--folio-text); font: 1.05rem/1.5 var(--folio-font); }
  header, .site-columns { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
  header { padding-top: 1.25rem; }
  .site-columns { padding-bottom: 1.25rem; }
  a { color: var(--folio-link); }
  nav { display: flex; flex-wrap: wrap; gap: 0.75rem; margin: 0.75rem 0; }
  form { display: flex; flex-wrap: wrap; align-items: baseline; gap: .35rem .5rem; margin: .75rem 0 0; }
  input, button { font: inherit; }
  input[type="search"] { max-width: 100%; min-width: 0; }
  form label { display: flex; align-items: baseline; gap: .5rem; min-width: 0; }
  ul, ol { padding-left: 1.25rem; }
  img { max-width: 100%; height: auto; }
  .site-heading { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: .5rem 1rem; }
  .site-name { font-weight: bold; display: inline-flex; align-items: center; gap: .5rem; }
  .site-logo { height: 1.5rem; width: auto; }
  .breadcrumbs { font-size: .9rem; }
  .breadcrumbs ol { display: flex; flex-wrap: wrap; gap: .25rem .75rem; list-style: none; margin: 0; padding: 0; }
  .breadcrumbs li + li { border-inline-start: 1px solid #867f70; padding-inline-start: .75rem; }
  [data-center-search-results] { list-style: none; padding: 0; margin: .75rem 0 0; }
  [data-center-search-results]:empty { margin: 0; }
  [data-center-search-results] li { border-top: 1px solid #b9ad93; padding: .65rem 0; overflow-wrap: anywhere; }
  [data-center-search-results] a { font-weight: bold; }
  [data-center-search-results] span { display: block; font-size: .85rem; }
  [data-center-search-results] p { margin: .2rem 0 0; font-size: .95rem; }
  [data-center-search-status] { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
  .related-articles { margin-top: 2rem; }
  .related-articles h2 { font-size: 1.15rem; }
  .preview-figure { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 8rem; margin: 1.5rem 0 0; padding: 1rem; border: 1px dashed #867f70; }
  .preview-figure figcaption { margin: 0; }
  .preview-figure img { max-width: 100%; height: auto; }
  body.layout-sidebar header, body.layout-sidebar .site-columns { max-width: 56rem; }
  body.layout-sidebar .site-columns { display: grid; grid-template-columns: 12rem minmax(0, 40rem); column-gap: 1.5rem; align-items: start; }
  body.layout-sidebar .site-columns > nav { flex-direction: column; align-items: flex-start; gap: .35rem; margin: .75rem 0 0; }
  @media (max-width: 720px) {
    body.layout-sidebar header, body.layout-sidebar .site-columns { max-width: 40rem; }
    body.layout-sidebar .site-columns { display: block; }
    body.layout-sidebar .site-columns > nav { flex-direction: row; }
  }
</style>
</head>
<body class="layout-${layout}">
<header>
  <div class="site-heading">
    <a class="site-name" href="${escapeHTML(homeHref)}">${logo}<span>${escapeHTML(siteTitle)}</span></a>
    ${headerLinks}
  </div>
</header>
<div class="site-columns">
  <nav aria-label="Categories">${categoryLinks}</nav>
  <main>
    <form role="search">
      <label>Search <input type="search" data-center-search></label>
      <button type="submit">Search</button>
    </form>
    <div data-center-search-status role="status"></div>
    <p data-center-search-empty hidden>${NO_MATCH_MESSAGE}</p>
    <ul data-center-search-results aria-label="Search results" role="list"></ul>
${renderBreadcrumbs(crumbs)}
${main}
  </main>
</div>
<script src="${escapeHTML(searchSrc)}"></script>
</body>
</html>
`;
};

// A static host cannot answer an old address with a redirect, so a small page sends readers on. A page refresh drops the
// part after #, which names a heading. The script keeps it, and the link works without either.
const MOVED_SCRIPT = `const link = document.querySelector("link[rel=canonical]");
if (link && location.hash) location.replace(link.href + location.hash);
`;
const renderMoved = ({ title, siteTitle, href, scriptSrc, lang }) => `<!doctype html>
<html lang="${escapeHTML(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">
<title>${escapeHTML(title)} · ${escapeHTML(siteTitle)}</title>
<link rel="canonical" href="${escapeHTML(href)}">
<meta name="robots" content="noindex">
<script src="${escapeHTML(scriptSrc)}"></script>
<meta http-equiv="refresh" content="0; url=${escapeHTML(href)}">
</head>
<body>
<p>This page moved to <a href="${escapeHTML(href)}">${escapeHTML(title)}</a>.</p>
</body>
</html>
`;

const fileHash = (contents) => createHash("sha256").update(contents).digest("hex");

export const publicationRevision = (article) => fileHash(publicationCanonicalJSON(article));

export const readCenterRevisions = async (center) => {
  const root = await realpath(center);
  const { articles } = await readCenterCatalog(root);
  return classifyRows(root, articles, { includeDrafts: true });
};

const lstatIfPresent = async (path) => {
  try {
    return await lstat(path);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return null;
  }
};

const CENTER_LOCK = ".folio-local-lock";
const LOCK_TOKEN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const heldLocks = new Set();

// Returns undefined when there is no lock, and null when a lock does not say who made it.
const readLockOwner = async (path) => {
  try {
    const owner = JSON.parse(await readFile(path, "utf8"));
    return LOCK_TOKEN.test(owner?.token) && Number.isInteger(owner.pid) && owner.pid > 0 ? owner : null;
  } catch (error) {
    // Earlier versions of Folio left an empty directory, which does not say who made it.
    if (error?.code === "ENOENT") return undefined;
    if (error?.code === "EISDIR" || error instanceof SyntaxError) return null;
    throw error;
  }
};

// True only when the process that made the lock is known to be gone. A lock from another computer is never cleared.
const lockIsAbandoned = (owner) => {
  if (!owner || owner.host !== hostname() || heldLocks.has(owner.token)) return false;
  // A restart can hand the same process ID to another program, or to this one inside a container.
  if (owner.pid === process.pid) return true;
  if (Date.parse(owner.started) < Date.now() - uptime() * 1000 - 60_000) return true;
  try {
    process.kill(owner.pid, 0);
    return false;
  } catch (error) {
    return error?.code === "ESRCH";
  }
};

// Links a file that already names its owner, so a lock is never seen without one. Returns the token, or null when taken.
const linkLock = async (lock) => {
  const mine = { pid: process.pid, host: hostname(), started: new Date().toISOString(), token: randomUUID() };
  const staged = `${lock}-${mine.token}`;
  heldLocks.add(mine.token);
  let linked = false;
  try {
    await writeFile(staged, `${JSON.stringify(mine)}\n`, { flag: "wx" });
    try {
      await link(staged, lock);
      linked = true;
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
    } finally {
      await unlink(staged);
    }
  } finally {
    if (!linked) heldLocks.delete(mine.token);
  }
  return linked ? mine.token : null;
};

const releaseLock = async (lock, token) => {
  try {
    if ((await readLockOwner(lock))?.token === token) await unlink(lock);
  } finally {
    heldLocks.delete(token);
  }
};

// Only the process that holds this guard may remove an abandoned lock, and it looks again first. Without the guard, a
// process that read the old owner could remove the lock a second process had just taken. A crash here can leave the
// guard behind. It names its own owner, so it is cleared the same way.
const clearAbandonedLock = async (lock, owner) => {
  const guard = join(dirname(lock), `${CENTER_LOCK}-clearing-${owner.token}`);
  const { token } = await takeLock(guard);
  if (!token) return false;
  try {
    if ((await readLockOwner(lock))?.token !== owner.token) return false;
    await unlink(lock);
    return true;
  } finally {
    await releaseLock(guard, token);
  }
};

const takeLock = async (lock) => {
  let owner;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const token = await linkLock(lock);
    if (token) return { token };
    owner = await readLockOwner(lock);
    if (lockIsAbandoned(owner)) {
      if (await clearAbandonedLock(lock, owner)) {
        const reclaimed = await linkLock(lock);
        if (reclaimed) return { token: reclaimed, cleared: owner };
      }
      owner = await readLockOwner(lock);
    }
    // A lock that was released while it was being read is free to take.
    if (owner !== undefined) return { owner };
  }
  return { owner };
};

const describeLockOwner = (owner) => {
  if (owner === undefined) return "Other commands keep taking it. Try again.";
  if (!owner) return "It does not say which process made it. If no Folio command is running, remove it.";
  if (owner.host !== hostname()) return `It was made on ${owner.host}. If no Folio command is running there, remove it.`;
  return `Process ${owner.pid} is using it.`;
};

export const withLocalCenterLock = async (centerRoot, action, { onCleared } = {}) => {
  const lock = join(centerRoot, CENTER_LOCK);
  const { token, owner, cleared } = await takeLock(lock);
  if (!token) {
    const busy = new Error(`Another local center operation holds ${lock}. ${describeLockOwner(owner)}`);
    busy.code = "FOLIO_CENTER_BUSY";
    throw busy;
  }
  try {
    if (cleared) onCleared?.(cleared);
    return await action();
  } finally {
    await releaseLock(lock, token);
  }
};

export const replaceCenterInput = async (path, contents, expected) => {
  const work = await mkdtemp(join(dirname(path), ".folio-write-"));
  try {
    const staged = join(work, "file");
    await writeFile(staged, contents);
    if (expected === null) {
      await link(staged, path);
      return;
    }
    const current = await lstatIfPresent(path);
    if (!current?.isFile() || await readFile(path, "utf8") !== expected) {
      throw new Error(`The center file changed while Folio was preparing it: ${path}`);
    }
    await rename(staged, path);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
};

const approvedSnapshotPath = (folder, revision) => join(folder, `${revision}.json`);

export const readApprovedSnapshot = async (center, revision) => {
  if (typeof revision !== "string" || !IMAGE_HASH.test(revision)) throw new Error("Use a valid approval revision.");
  const folder = join(center, ".folio-approved");
  const directory = await lstatIfPresent(folder);
  if (!directory) return null;
  if (!directory.isDirectory()) throw new Error("Use a regular .folio-approved directory inside the center.");
  const path = approvedSnapshotPath(folder, revision);
  const file = await lstatIfPresent(path);
  if (!file) return null;
  if (!file.isFile()) throw new Error(`Expected a regular approved snapshot for ${revision}.`);
  const snapshot = JSON.parse(await readFile(path, "utf8"));
  if (!snapshot || publicationRevision(snapshot) !== revision) {
    throw new Error(`The approved snapshot failed verification for ${revision}.`);
  }
  return snapshot;
};

const saveApprovedSnapshot = async (center, article, revision, { policy, onInputWrite }) => {
  if (await readApprovedSnapshot(center, revision)) return;
  const folder = join(center, ".folio-approved");
  await mkdir(folder, { recursive: true });
  if (!(await lstat(folder)).isDirectory()) throw new Error("Use a regular .folio-approved directory inside the center.");
  const snapshot = publicationContent(article);
  // The date readers see, for when this copy stands in for a newer one that is waiting for approval.
  if (article.updated) snapshot.updated = article.updated;
  if (policy) snapshot.approval_policy = { ...policy, revision };
  const path = approvedSnapshotPath(folder, revision);
  const contents = `${JSON.stringify(snapshot, null, 2)}\n`;
  await replaceCenterInput(path, contents, null);
  onInputWrite?.(path, contents);
};

export const approveCenterArticle = async ({ center, id, expectedRevision }) => {
  if (typeof id !== "string" || !CENTER_ID.test(id)) throw new Error("Use a valid center article id.");
  if (expectedRevision !== undefined && (typeof expectedRevision !== "string" || !REVISION_ID.test(expectedRevision))) {
    throw new Error("Supply the revision ID from the review, or at least its first 12 characters.");
  }
  const root = await realpath(center);
  return withLocalCenterLock(root, () => approveLockedCenterArticle({ root, id, expectedRevision }));
};

// The local workflow already holds the center lock.
export const approveLockedCenterArticle = async ({ root, id, expectedRevision, policy, onInputWrite }) => {
  if (!(await lstat(join(root, "articles"))).isDirectory()) throw new Error("Use a regular articles directory inside the center.");
  const { articles } = await readCenterCatalog(root);
  const { accepted } = await classifyRows(root, articles, { approvalId: id });
  const article = accepted.find((entry) => entry.id === id);
  if (!article) throw new Error(`No consistent center article with id ${id}.`);
  if (supportConfidenceBlocksPublish(article)) {
    throw new Error(`The support article ${id} is still ${article.confidence || "work in progress"}, so it cannot be approved for the public site.`);
  }
  const approvedRevision = publicationRevision(article);
  if (expectedRevision !== undefined && !approvedRevision.startsWith(expectedRevision)) {
    throw new Error(`The review revision changed for ${id}. Current revision: ${approvedRevision}. Open the diff again before approving.`);
  }
  await saveApprovedSnapshot(root, article, approvedRevision, { policy, onInputWrite });
  const review = JSON.parse(article.reviewText);
  if (review.publishable !== true || review.approved_revision !== approvedRevision) {
    const updated = { ...review, publishable: true, approved_revision: approvedRevision };
    delete updated.approval_policy;
    if (review.content_fingerprint?.algorithm === "fnv1a32-non-security") {
      const body = { ...updated };
      delete body.content_fingerprint;
      delete body.approved_revision;
      delete body.inbox_source;
      delete body.approval_policy;
      updated.content_fingerprint = { ...review.content_fingerprint, value: contentFingerprint(body) };
    }
    if (policy) updated.approval_policy = { ...policy, revision: approvedRevision };
    const path = join(root, "articles", `${id}.json`);
    const contents = `${JSON.stringify(updated, null, 2)}\n`;
    await replaceCenterInput(path, contents, article.reviewText);
    onInputWrite?.(path, contents);
  }
  return { id, path: article.path, approvedRevision };
};

const isSitePath = (path) => !path.includes("\\")
  && path.split("/").every((part) => part && part !== "." && part !== "..");

const entryKind = (entry) => (entry.isFile() ? "file" : entry.isDirectory() ? "directory" : "other");

// Reads a site folder against its manifest. A site that does not match comes back with the first problem found.
const readSite = async (root) => {
  const problem = (text) => ({ manifest: null, hostFiles: [], problem: text });
  const manifestPath = join(root, SITE_MANIFEST);
  const info = await lstatIfPresent(manifestPath);
  if (!info?.isFile()) return problem("it has no Folio publish manifest");
  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) return problem("its Folio publish manifest is not readable");
    throw error;
  }
  const invalid = problem("its Folio publish manifest is not valid");
  if (manifest?.format !== SITE_FORMAT || !manifest.files
      || typeof manifest.files !== "object" || Array.isArray(manifest.files)) return invalid;
  if (Object.hasOwn(manifest, "articles") && (!Array.isArray(manifest.articles)
      || manifest.articles.some((article) => typeof article?.id !== "string"
        || typeof article.path !== "string" || typeof article.revision !== "string"))) return invalid;
  const expected = new Map(Object.entries(manifest.files));
  if (!expected.has("index.html") || !expected.has("search-index.js") || expected.has(SITE_MANIFEST)) return invalid;
  const directories = new Set();
  for (const [path, hash] of expected) {
    if (!isSitePath(path) || typeof hash !== "string" || !IMAGE_HASH.test(hash)) return invalid;
    for (let dir = posix.dirname(path); dir !== "."; dir = posix.dirname(dir)) directories.add(dir);
  }
  const hostFiles = [];
  const firstMismatch = async (folder = "") => {
    for (const entry of await readdir(join(root, folder), { withFileTypes: true })) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      const kind = entryKind(entry);
      if (path === SITE_MANIFEST && kind === "file") continue;
      if (entry.name === FINDER_FILE && kind === "file") continue;
      if (!expected.has(path) && !directories.has(path) && HOST_FILES.get(path)?.includes(kind)) {
        hostFiles.push(path);
        continue;
      }
      if (kind === "directory" && directories.has(path)) {
        const nested = await firstMismatch(path);
        if (nested) return nested;
        continue;
      }
      if (kind !== "file" || !expected.has(path)) return `Folio did not write ${path}`;
      if (fileHash(await readFile(join(root, path))) !== expected.get(path)) return `${path} was changed after Folio wrote it`;
      expected.delete(path);
    }
    return "";
  };
  const mismatch = await firstMismatch();
  if (mismatch) return problem(mismatch);
  if (expected.size) return problem(`${expected.keys().next().value} is missing`);
  return { manifest, hostFiles: hostFiles.toSorted() };
};

const readOutput = async (outRoot) => {
  const existing = await lstatIfPresent(outRoot);
  if (!existing) return { existing: false, manifest: null, hostFiles: [] };
  let problem = "it is not a directory";
  if (existing.isDirectory()) {
    const entries = (await readdir(outRoot, { withFileTypes: true })).filter(({ name }) => name !== FINDER_FILE);
    if (entries.every((entry) => HOST_FILES.get(entry.name)?.includes(entryKind(entry)))) {
      return { existing: true, manifest: null, hostFiles: entries.map(({ name }) => name).toSorted() };
    }
    const site = await readSite(outRoot);
    if (site.manifest) return { existing: true, ...site };
    problem = site.problem;
  }
  throw new Error(`The output directory contains files Folio cannot replace safely: ${problem}. Choose a new or empty directory, or undo that change: ${outRoot}`);
};

// What readers can open now, by article id. The manifest vouches for the file, so an edited site is refused.
export const readPublishedArticles = async (out) => {
  const outRoot = await resolveOutputRoot(out);
  const { manifest } = await readOutput(outRoot);
  if (!manifest) return new Map();
  if (!Object.hasOwn(manifest.files, "articles.json")) {
    throw new Error("This site was published by an earlier version of Folio. Publish it again, then check its status.");
  }
  const { articles } = JSON.parse(await readFile(join(outRoot, "articles.json"), "utf8"));
  return new Map(articles.map(({ id, title, body }) => [id, { title, passages: publishedPassages(body) }]));
};

export const publishSitePaths = (outRoot) => {
  const prefix = join(dirname(outRoot), `.${basename(outRoot)}`);
  return { lock: `${prefix}.folio-publish-lock`, retained: `${prefix}.folio-previous` };
};

const resolveOutputRoot = async (out) => {
  const path = resolve(out);
  const name = basename(path);
  if (!name || /^\..+\.folio-(?:publish-lock|previous)$/u.test(name)) {
    throw new Error("Choose an output directory outside Folio's retained build and recovery paths.");
  }
  return join(await resolveExistingParents(dirname(path)), name);
};

const readRetainedSite = async (path) => {
  const directory = await lstatIfPresent(path);
  if (!directory) return null;
  const { manifest, problem } = directory.isDirectory() ? await readSite(path) : { problem: "it is not a directory" };
  if (!manifest) throw new Error(`The retained build failed verification: ${path} (${problem}). Move it aside before publishing again.`);
  return manifest;
};

const replacePublishedSite = async ({ staged, outRoot, baseline, rollback = false }) => {
  const { lock, retained } = publishSitePaths(outRoot);
  const previous = join(lock, "previous");
  const retired = join(lock, "retired");
  try {
    await mkdir(lock);
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    throw new Error(`Another publish is active or left a recovery directory at ${lock}.`, { cause: error });
  }
  let keepLock = false;
  try {
    const current = await readOutput(outRoot);
    if (JSON.stringify(current) !== JSON.stringify(baseline)) throw new Error("The public output changed while Folio was preparing it. Run the command again.");
    const saved = current.manifest ? await readRetainedSite(retained) : null;
    if (rollback && !saved) throw new Error(`No retained build is available for rollback at ${retained}.`);

    const moves = [];
    const move = async (from, to) => {
      await rename(from, to);
      moves.push({ from, to });
    };
    try {
      if (saved && !rollback) await move(retained, retired);
      if (current.existing) await move(outRoot, previous);
      await move(rollback ? retained : staged, outRoot);
      for (const name of current.hostFiles) await move(join(previous, name), join(outRoot, name));
      if (current.manifest) await move(previous, retained);
    } catch (error) {
      try {
        for (const { from, to } of moves.reverse()) await rename(to, from);
      } catch (restoreError) {
        keepLock = true;
        throw new Error(`Could not undo the site replacement. Inspect ${outRoot}, ${retained}, and the recovery directory at ${lock}.`, {
          cause: new AggregateError([error, restoreError]),
        });
      }
      throw error;
    }
    try {
      if (saved && !rollback) await rm(retired, { recursive: true });
      if (current.existing && !current.manifest) {
        await rm(join(previous, FINDER_FILE), { force: true });
        await rmdir(previous);
      }
    } catch (error) {
      keepLock = true;
      throw new Error(`The site was installed at ${outRoot}. Cleanup failed in the recovery directory at ${lock}.`, { cause: error });
    }
    return saved;
  } finally {
    if (!keepLock) await rmdir(lock);
  }
};

export const rollbackCenter = async ({ out }) => {
  const outRoot = await resolveOutputRoot(out);
  const baseline = await readOutput(outRoot);
  if (!baseline.manifest) throw new Error(`Rollback requires an intact published site at ${outRoot}.`);
  const restored = await replacePublishedSite({ outRoot, baseline, rollback: true });
  return {
    status: "complete",
    operation: "rollback",
    out: outRoot,
    retained: publishSitePaths(outRoot).retained,
    changes: comparePlan(baseline.manifest, restored),
  };
};

const parseArgs = (argv) => {
  let center = "";
  let out = "";
  let base;
  let check = false;
  let rollback = false;
  let requireApproval = false;
  let allowRemovals = false;
  let approve;
  let expectedRevision;
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--center") center = argv[++index] ?? "";
    else if (arg.startsWith("--center=")) center = arg.slice("--center=".length);
    else if (arg === "--out") out = argv[++index] ?? "";
    else if (arg.startsWith("--out=")) out = arg.slice("--out=".length);
    else if (arg === "--base") base = argv[++index] ?? "/";
    else if (arg.startsWith("--base=")) base = arg.slice("--base=".length);
    else if (arg === "--check") check = true;
    else if (arg === "--rollback") rollback = true;
    else if (arg === "--require-approval") requireApproval = true;
    else if (arg === "--allow-removals") allowRemovals = true;
    else if (arg === "--approve") approve = argv[++index] ?? "";
    else if (arg === "--revision") expectedRevision = argv[++index] ?? "";
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (rollback) {
    if (!out || center || check || base !== undefined || requireApproval || allowRemovals || approve !== undefined || expectedRevision !== undefined) {
      throw new Error("Use --rollback --out <directory>.");
    }
    return { out, rollback };
  }
  if (!center || (approve === undefined && !out)) throw new Error("Use --center <folder> and --out <directory>.");
  if (approve !== undefined && (!CENTER_ID.test(approve) || out || check || requireApproval || allowRemovals)) {
    throw new Error("Use --center <folder> --approve <article-id>.");
  }
  if (expectedRevision !== undefined && approve === undefined) throw new Error("Use --revision with --approve.");
  return { center, out, base: normalizeBase(base ?? "/"), check, requireApproval, allowRemovals, approve, expectedRevision };
};

// Resolve links as a browser would when an article is served from its index directory.
const checkPublishedLinks = ({ base, articleReferences, slugFor, imageFiles, skipped, moved }) => {
  const origin = "https://folio.invalid";
  const normalizePath = (path) => path.replace(/%[0-9a-f]{2}/giu, (encoded) => {
    const char = String.fromCharCode(Number.parseInt(encoded.slice(1), 16));
    return /[A-Za-z0-9._~-]/u.test(char) ? char : encoded;
  });
  const sitePath = (value) => value.replace(/\/index\.html$/u, "").replace(/\/+$/u, "") || "/";
  const addressOf = (href) => sitePath(normalizePath(new URL(href, origin).pathname));
  const mount = normalizePath(new URL(base, origin).pathname);
  const pages = new Map([[addressOf(base), new Set()]]);
  for (const slug of slugFor.values()) pages.set(addressOf(categoryHref(base, slug)), new Set());
  for (const { article, anchors } of articleReferences) pages.set(addressOf(article.href), anchors);
  for (const { href, to } of moved) pages.set(addressOf(href), pages.get(addressOf(to)));
  const assets = new Set(["search-index.js", ...Array.from(imageFiles.values(), (image) => image.file)]
    .map((file) => addressOf(siteFileHref(base, file))));
  const unpublished = new Set(skipped.filter((row) => (
    row.reason === "not publishable" || row.reason === "support confidence is not validated"
  )).map((row) => addressOf(joinBase(base, row.path))));
  const warnings = [];
  for (const { article, links } of articleReferences) {
    const sourceURL = new URL(`${article.href}/`, origin);
    for (const { href, destination, linkText } of links) {
      if (URL.parse(href)) continue;
      const url = URL.parse(href, sourceURL);
      if (url?.origin !== origin) continue;
      const pathname = normalizePath(url.pathname);
      if (pathname !== mount.slice(0, -1) && !pathname.startsWith(mount)) continue;
      const address = sitePath(pathname);
      if (assets.has(address)) continue;
      const anchors = pages.get(address);
      let reason;
      if (!anchors) {
        reason = unpublished.has(address) ? "target is not publishable" : "target is missing from the published site";
      } else {
        let fragment = url.hash.slice(1).split(":~:", 1)[0];
        try { fragment = decodeURIComponent(fragment); } catch { /* Keep the literal identifier. */ }
        if (fragment && fragment.toLowerCase() !== "top" && !anchors.has(fragment)) {
          reason = "heading anchor is missing";
        }
      }
      if (reason) {
        const { id, path: sourcePath, title } = article;
        warnings.push({ source: { id, path: sourcePath, title }, linkText: linkText.trim(), destination, reason });
      }
    }
  }
  return warnings;
};

const renderRelatedArticles = (article, context, addressable, moved) => {
  const names = relatedNames(article.related);
  if (!names.length) return "";
  const byId = new Map(addressable.map((item) => [item.id, item]));
  // A name that is an article's old address leads to the article.
  const byPath = new Map([...moved.map(({ from, id }) => [from, byId.get(id)]), ...addressable.map((item) => [item.path, item])]);
  const items = [];
  const seen = new Set();
  for (const name of names) {
    const match = (CENTER_ID.test(name) ? byId.get(name) : null) || (CATALOG_PATH.test(name) ? byPath.get(name) : null);
    if (match?.id === article.id) continue;
    const destination = match?.path || (CATALOG_PATH.test(name) ? name : "") || (CENTER_ID.test(name) ? `/${name}` : "");
    const key = destination || name;
    if (seen.has(key)) continue;
    seen.add(key);
    const linkText = match?.title || name;
    if (!CATALOG_PATH.test(destination)) {
      context.unresolvedRelated.push({
        source: { id: article.id, path: article.path, title: article.title },
        linkText,
        destination: name,
        reason: "target is missing from the published site",
      });
      continue;
    }
    const href = publishedLink(destination, context.base);
    if (!href) continue;
    context.links.push({ href, destination, linkText });
    items.push(`<li><a href="${escapeHTML(href)}">${escapeHTML(linkText)}</a></li>`);
  }
  if (!items.length) return "";
  let anchor = "related-articles";
  if (context.anchors.has(anchor)) anchor = "related-articles-list";
  context.anchors.add(anchor);
  return `<nav class="related-articles" aria-label="Related articles">\n<h2 id="${escapeHTML(anchor)}">Related articles</h2>\n<ul>\n${items.join("\n")}\n</ul>\n</nav>`;
};

const renderEmptyRelatedArticles = (context) => {
  let anchor = "related-articles";
  if (context.anchors.has(anchor)) anchor = "related-articles-list";
  context.anchors.add(anchor);
  return `<nav class="related-articles" aria-label="Related articles">\n<h2 id="${escapeHTML(anchor)}">Related articles</h2>\n<ul>\n</ul>\n</nav>`;
};

const renderPreviewFigure = (article, context) => {
  const slot = previewFigureSlot(article.screenshotSlots || [], article.id);
  const src = slot?.hash ? context.imageSrc(slot.hash) : "";
  const figure = previewFigureContent({ slot, src });
  if (figure.empty) {
    return `<figure class="preview-figure" data-preview-figure data-alt="${escapeHTML(PREVIEW_FIGURE_ALT)}"><figcaption>${escapeHTML(PREVIEW_FIGURE_ALT)}</figcaption></figure>`;
  }
  return `<figure class="preview-figure" data-preview-figure data-alt="${escapeHTML(figure.alt)}"><img src="${escapeHTML(figure.src)}" alt="${escapeHTML(figure.alt)}"><figcaption>${escapeHTML(figure.alt)}</figcaption></figure>`;
};

const renderPublicSite = ({
  published, slugFor, imageFiles, base, siteTitle, categoryDescriptions, helpHref, siteLinks = [], locale = "",
  description = "", theme = DEFAULT_THEME, logoFile = "", addressable = [], moved = [],
}) => {
  const files = new Map();
  const articleReferences = [];
  const publicArticles = [];
  const add = (path, contents) => {
    if (!isSitePath(path) || files.has(path)) throw new Error(`Invalid or duplicate public file: ${path}`);
    files.set(path, contents);
  };
  for (const image of imageFiles.values()) add(image.file, image.bytes);
  const homeHref = base;
  const lang = locale || "en";
  const categoryLinks = [...slugFor.entries()].map(([name, slug]) => (
    `<a href="${escapeHTML(categoryHref(base, slug))}">${escapeHTML(name)}</a>`
  )).join("");
  const homeCrumb = { title: "Home", href: homeHref };
  const descriptionFor = (name) => {
    const description = categoryDescriptions.get(name);
    return description ? `<p>${escapeHTML(description)}</p>` : "";
  };
  const searchSrc = siteFileHref(base, "search-index.js");
  const logoSrc = logoFile ? siteFileHref(base, logoFile) : "";
  const llmsHref = siteFileHref(base, "llms.txt");
  const markdownAssets = publishedMarkdownAssets(imageFiles, base);
  for (const article of published) {
    const updated = article.updated
      ? `<p>Updated <time datetime="${escapeHTML(article.updated)}">${escapeHTML(article.updated.slice(0, 10))}</time></p>`
      : "";
    const images = [];
    const context = {
      base,
      imageSrc: (hash) => {
        const image = imageFiles.get(hash);
        if (!image) return "";
        const src = siteFileHref(base, image.file);
        images.push(src);
        return src;
      },
      anchors: new Set(),
      links: [],
      unresolvedRelated: [],
    };
    const articleBody = renderBlocks(publicArticleBlocks(article), context);
    const related = renderRelatedArticles(article, context, addressable, moved);
    const body = [articleBody, related].filter(Boolean).join("\n");
    publicArticles.push({
      id: article.id,
      title: article.title,
      body,
      url: article.href,
      updated: article.updated || "",
      ...(locale ? { locale } : {}),
      draft: false,
    });
    let main = `<h1>${escapeHTML(article.title)}</h1>
${updated}
${body}`;
    if (themeLayout(theme.layout) === "preview") {
      if (!related) main += `\n${renderEmptyRelatedArticles(context)}`;
      main += `\n${renderPreviewFigure(article, context)}`;
    }
    articleReferences.push({
      article, anchors: context.anchors, links: context.links, images, unresolvedRelated: context.unresolvedRelated,
    });
    const crumbs = [homeCrumb, ...(article.categoryHref ? [{ title: article.category, href: article.categoryHref }] : []),
      { title: article.title }];
    const lead = articleLead(article.document);
    add(article.file, renderPage({
      title: `${article.title} · ${siteTitle}`,
      siteTitle,
      main,
      searchSrc,
      homeHref,
      categoryLinks,
      helpHref,
      siteLinks,
      crumbs,
      theme,
      logoSrc,
      lang,
      description: lead,
      canonical: article.href,
      markdownHref: markdownHref(article.href),
      llmsHref,
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Article",
            headline: article.title,
            ...(lead ? { description: lead } : {}),
            url: article.href,
            inLanguage: lang,
            ...(article.updated ? { dateModified: article.updated } : {}),
          },
          breadcrumbList(crumbs),
        ],
      },
    }));
    add(markdownFileForHref(base, article.href), compileArticleMarkdown({
      title: article.title,
      document: publishedMarkdownDocument(
        { type: "doc", content: publicArticleBlocks(article) },
        { base, imageFiles },
      ),
      assets: markdownAssets,
    }));
  }
  for (const [name, slug] of slugFor.entries()) {
    const file = `categories/${slug}/index.html`;
    const links = published
      .filter((article) => article.category === name)
      .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
      .join("");
    const crumbs = [homeCrumb, { title: name }];
    add(file, renderPage({
      title: `${name} · ${siteTitle}`,
      siteTitle,
      main: `<h1>${escapeHTML(name)}</h1>\n${descriptionFor(name)}<ul>${links}</ul>`,
      searchSrc,
      homeHref,
      categoryLinks,
      helpHref,
      siteLinks,
      crumbs,
      theme,
      logoSrc,
      lang,
      description: clipDescription(categoryDescriptions.get(name) || ""),
      canonical: categoryHref(base, slug),
      llmsHref,
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [breadcrumbList(crumbs)],
      },
    }));
  }
  const grouped = [...slugFor].map(([name, slug]) => {
    const links = published
      .filter((article) => article.category === name)
      .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
      .join("");
    const href = categoryHref(base, slug);
    return `<section><h2><a href="${escapeHTML(href)}">${escapeHTML(name)}</a></h2>${descriptionFor(name)}<ul>${links}</ul></section>`;
  }).join("\n");
  const loose = published
    .filter((article) => !slugFor.has(article.category))
    .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
    .join("");
  add("index.html", renderPage({
    title: siteTitle,
    siteTitle,
    main: `<h1>${escapeHTML(siteTitle)}</h1>\n${grouped}${loose ? `<ul>${loose}</ul>` : ""}`,
    searchSrc,
    homeHref,
    categoryLinks,
    helpHref,
    siteLinks,
    theme,
    logoSrc,
    lang,
    description,
    canonical: homeHref,
    llmsHref,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: siteTitle,
      url: homeHref,
      ...(description ? { description } : {}),
      inLanguage: lang,
    },
  }));
  add("404.html", renderPage({
    title: `Page not found · ${siteTitle}`,
    siteTitle,
    main: `<h1>Page not found</h1>\n<p>This address does not have a page. Search for what you need, or start from <a href="${escapeHTML(homeHref)}">the home page</a>.</p>`,
    searchSrc,
    homeHref,
    categoryLinks,
    helpHref,
    siteLinks,
    theme,
    logoSrc,
    lang,
    listed: false,
  }));
  if (moved.length) add("moved.js", MOVED_SCRIPT);
  for (const { file, to, title } of moved) {
    add(file, renderMoved({ title, siteTitle, href: to, scriptSrc: siteFileHref(base, "moved.js"), lang }));
  }
  add("search-index.js", renderSearchScript(published));
  // lastmod is the published article stamp. Home and category rows use the latest stamp of the articles they list.
  // An empty or unreadable stamp is left out, so publish does not invent a date.
  const latestUpdated = (articles) => {
    let latest = "";
    for (const article of articles) {
      const stamp = article.updated || "";
      if (stamp && stamp > latest) latest = stamp;
    }
    return latest;
  };
  const sitemapEntry = (loc, lastmod) => (
    lastmod
      ? `  <url><loc>${escapeHTML(loc)}</loc><lastmod>${escapeHTML(lastmod)}</lastmod></url>`
      : `  <url><loc>${escapeHTML(loc)}</loc></url>`
  );
  const sitemapBody = [
    sitemapEntry(homeHref, latestUpdated(published)),
    ...[...slugFor.entries()].map(([name, slug]) => sitemapEntry(
      categoryHref(base, slug),
      latestUpdated(published.filter((article) => article.category === name)),
    )),
    ...published.map((article) => sitemapEntry(article.href, article.updated || "")),
  ].join("\n");
  add("sitemap.xml", `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapBody}\n</urlset>\n`);
  add("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${siteFileHref(base, "sitemap.xml")}\n`);
  add("articles.json", `${JSON.stringify({
    format: "minimus-folio-public-articles.v1",
    articles: publicArticles,
  }, null, 2)}\n`);
  // llms.txt lists published articles as Markdown. Drafts, old addresses, and a reader MCP stay out.
  const llmsLines = [`# ${siteTitle}`, ""];
  if (description) llmsLines.push(`> ${description.replace(/\s+/gu, " ").trim()}`, "");
  const llmsArticle = (article) => {
    const lead = articleLead(article.document);
    return `- [${llmsLinkTitle(article.title)}](${markdownHref(article.href)})${lead ? `: ${lead}` : ""}`;
  };
  for (const [name] of slugFor.entries()) {
    const rows = published.filter((article) => article.category === name);
    if (!rows.length) continue;
    llmsLines.push(`## ${name}`, "");
    for (const article of rows) llmsLines.push(llmsArticle(article));
    llmsLines.push("");
  }
  const looseArticles = published.filter((article) => !slugFor.has(article.category));
  if (looseArticles.length) {
    llmsLines.push("## Articles", "");
    for (const article of looseArticles) llmsLines.push(llmsArticle(article));
    llmsLines.push("");
  }
  add("llms.txt", `${llmsLines.join("\n").trimEnd()}\n`);
  return { files, articleReferences };
};

const comparePlan = (previous, next) => {
  const baseline = previous ? (Array.isArray(previous.articles) ? "recorded" : "files-only") : "empty";
  const previousArticles = new Map((Array.isArray(previous?.articles) ? previous.articles : []).map((article) => [article.id, article]));
  const articles = { added: [], updated: [], removed: [] };
  const files = { added: [], updated: [], removed: [] };
  for (const { id, path, revision } of baseline === "files-only" ? [] : next.articles) {
    const before = previousArticles.get(id);
    if (!before) articles.added.push({ id, path });
    else if (before.revision !== revision) articles.updated.push({ id, path });
    previousArticles.delete(id);
  }
  for (const { id, path } of previousArticles.values()) articles.removed.push({ id, path });
  const previousFiles = previous?.files || {};
  for (const [file, hash] of Object.entries(next.files)) {
    if (!Object.hasOwn(previousFiles, file)) files.added.push(file);
    else if (previousFiles[file] !== hash) files.updated.push(file);
  }
  files.removed = Object.keys(previousFiles).filter((file) => !Object.hasOwn(next.files, file));
  return { baseline, articles, files };
};

// Removing this many articles, and more than half of the site, is more often a lost folder than a decision.
const REMOVAL_LIMIT = 3;
const STALE_APPROVAL = "approval is stale";
const NO_APPROVAL = "revision has no approval";
const BROKEN_REFERENCE = "a link or picture does not work";
// Rows a person left out on purpose. They never hold anything back.
const LEFT_OUT_ON_PURPOSE = new Set(["not publishable", "the search page has no answer yet"]);

// Old addresses that nothing uses now, each with the page it leads to. An article's own list replaces what Folio found.
const findMoved = ({ published, slugFor, addresses, base }) => {
  // Compared without case, because two such folders are one folder on many computers.
  const taken = new Set(["index.html", ...published.map(({ file }) => file.toLowerCase()), ...[...slugFor.values()].map((slug) => `categories/${slug}/index.html`)]);
  const byId = new Map(published.map((article) => [article.id, article]));
  const latest = new Map();
  for (const { id, from } of [
    ...addresses.filter(({ id }) => byId.has(id) && !byId.get(id).movedFrom),
    ...published.flatMap(({ id, movedFrom = [] }) => movedFrom.map((from) => ({ id, from }))),
  ]) latest.set(from, id);
  const moved = [];
  for (const [from, id] of latest) {
    const { path, href: to, title } = byId.get(id);
    const href = joinBase(base, from);
    const file = fileForHref(base, href);
    if (from === path || taken.has(file.toLowerCase())) continue;
    taken.add(file.toLowerCase());
    moved.push({ id, from, path, href, to, title, file });
  }
  return moved.toSorted((left, right) => (left.from < right.from ? -1 : 1));
};

const manifestRevision = (article, base, imageFiles) => {
  const images = collectHashes(article.document).map((hash) => imageFiles.get(hash)?.file || null);
  return fileHash(JSON.stringify([publicationRevision(article), base, images]));
};

// An approved copy in the shape the page renderer reads. Its pictures are the approved ones, not the current slots.
const approvedCopy = (snapshot, article) => ({
  ...(article?.movedFrom ? { movedFrom: article.movedFrom } : {}),
  ...publicationContent(snapshot),
  related: relatedNames(snapshot.related),
  screenshots: snapshot.screenshots || [],
  screenshotSlots: (snapshot.screenshots || []).map((shot) => ({ ...shot, article: snapshot.id })),
  updated: updatedStamp(snapshot.updated),
});

// What readers can open now. Without this record, a page that would disappear cannot be told from a new one.
const readLivePages = async ({ centerRoot, outRoot, manifest, base }) => {
  const recorded = Array.isArray(manifest?.articles);
  const articles = new Map(recorded ? manifest.articles.map((article) => [article.id, article]) : []);
  const dates = new Map();
  if (manifest && Object.hasOwn(manifest.files, "articles.json")) {
    const { articles: listed } = JSON.parse(await readFile(join(outRoot, "articles.json"), "utf8"));
    for (const { id, updated } of listed) dates.set(id, updated);
  }
  const readApprovals = async () => {
    const folder = join(centerRoot, ".folio-approved");
    const names = (await lstatIfPresent(folder))?.isDirectory() ? await readdir(folder) : [];
    const snapshots = [];
    for (const name of names) {
      const revision = name.replace(/\.json$/u, "");
      if (!IMAGE_HASH.test(revision)) continue;
      // An unreadable copy cannot stand in for a page.
      const snapshot = await readApprovedSnapshot(centerRoot, revision).catch(() => null);
      if (snapshot) snapshots.push(snapshot);
    }
    return snapshots;
  };
  const approvals = await readApprovals();
  const isShown = async (copy) => {
    if (!articles.has(copy.id)) return false;
    const { files } = await copyImages(centerRoot, [copy]);
    return manifestRevision(copy, base, files) === articles.get(copy.id).revision;
  };
  // Readers keep the date they see now. An approval saved by an earlier version of Folio has no date of its own.
  const dated = async (copy) => (await isShown(copy) || !copy.updated ? { ...copy, updated: dates.get(copy.id) || "" } : copy);
  // Every address an article has had: where it was approved, and where readers could open it. The latest one is last, so
  // when two articles have used one address, it leads to the article that had it most recently.
  const addresses = [
    ...approvals.toSorted((left, right) => String(left.updated || "").localeCompare(String(right.updated || ""))),
    ...(Array.isArray(manifest?.moved) ? manifest.moved : []),
    ...articles.values(),
  ].map(({ id, path }) => ({ id: String(id ?? ""), from: normalizeCatalogPath(path) })).filter(({ from }) => from);
  return {
    recorded,
    has: (id) => articles.has(id),
    dated,
    addresses,
    // The approved copy that readers see now, when Folio still has it.
    copy: async (id) => {
      if (!articles.has(id)) return null;
      for (const snapshot of approvals.filter((item) => item.id === id)) {
        const copy = approvedCopy(snapshot);
        if (await isShown(copy)) return dated(copy);
      }
      return null;
    },
  };
};

export const publishCenter = async ({
  center, out, base = "/", check = false, requireApproval = false, blockOnWarnings = false, allowRemovals = false, verifyStaged,
}) => {
  const normalizedBase = normalizeBase(base);
  const centerRoot = await realpath(center);
  const outRoot = await resolveOutputRoot(out);
  const parent = dirname(outRoot);
  const { retained, lock } = publishSitePaths(outRoot);
  if ([outRoot, retained, lock].some((path) => insideDirectory(centerRoot, path) || insideDirectory(path, centerRoot))) {
    throw new Error("The public directory and its retained build and recovery paths must be separate from the center folder.");
  }
  const baseline = await readOutput(outRoot);
  const { articles, title: siteTitle, categoryDescriptions, helpUrl, siteLinks, locale, description } = await readCenterCatalog(centerRoot);
  const theme = await readTheme(centerRoot);
  const { skipped, accepted, addressable } = await classifyRows(centerRoot, articles);
  const live = await readLivePages({ centerRoot, outRoot, manifest: baseline.manifest, base: normalizedBase });
  const blockers = [];
  const held = new Map();
  const pages = new Map();
  // One article that needs a person keeps its public page, or stays out if it is new. The rest of the site goes on.
  const hold = ({ id, path }, reason, copy, details = {}) => {
    if (copy) pages.set(id, copy);
    else pages.delete(id);
    held.set(id, {
      id, path: copy?.path || path, reason: held.get(id)?.reason || reason, page: copy ? "kept" : "left out", ...details,
    });
  };
  for (const article of accepted) {
    const { id, path, approvedRevision } = article;
    pages.set(id, article);
    if (approvedRevision !== undefined && approvedRevision !== publicationRevision(article)) {
      let reason = STALE_APPROVAL;
      const snapshot = await readApprovedSnapshot(centerRoot, approvedRevision).catch((error) => {
        reason = `${STALE_APPROVAL}: ${error.message}`;
        return null;
      });
      if (snapshot?.id === id) hold(article, reason, await live.dated(approvedCopy(snapshot, article)));
      else blockers.push({ id, path, reason });
    } else if (requireApproval && approvedRevision === undefined) {
      if (live.recorded && !live.has(id)) hold(article, NO_APPROVAL);
      else blockers.push({ id, path, reason: NO_APPROVAL });
    }
  }
  if (requireApproval) {
    for (const row of skipped) {
      if (LEFT_OUT_ON_PURPOSE.has(row.reason)) continue;
      const known = row.id && !pages.has(row.id) && live.recorded;
      const copy = known ? await live.copy(row.id) : null;
      if (known && (copy || !live.has(row.id))) hold(row, row.reason, copy);
      else blockers.push(row);
    }
  }

  const compose = async () => {
    // Catalog order. The first row wins when an ID is repeated, as it does above.
    const order = new Map(articles.map((row, index) => [String(row?.id ?? "").trim(), index]).toReversed());
    const placed = [...pages.values()].toSorted((left, right) => order.get(left.id) - order.get(right.id)).map((article) => {
      const href = joinBase(normalizedBase, article.path);
      return { ...article, href, file: fileForHref(normalizedBase, href) };
    });
    const collisions = addressCollisions(placed);
    const colliding = new Set(collisions.map(({ id }) => id));
    const addressed = placed.filter(({ id }) => !colliding.has(id));
    const slugFor = assignCategoryPaths(addressed);
    const published = addressed.map((article) => {
      const slug = slugFor.get(article.category);
      return { ...article, categoryHref: slug ? categoryHref(normalizedBase, slug) : "" };
    });
    const { files: imageFiles, omittedImages } = await copyImages(centerRoot, published);
    let logoFile = "";
    if (theme.logo) {
      const logo = imageFiles.get(theme.logo) || await loadImageFile(centerRoot, theme.logo);
      if (logo && !logo.error) {
        imageFiles.set(theme.logo, logo);
        logoFile = logo.file;
      }
    }
    const moved = findMoved({ published, slugFor, addresses: live.addresses, base: normalizedBase });
    const { files, articleReferences } = renderPublicSite({
      moved,
      published, slugFor, imageFiles, base: normalizedBase, siteTitle, categoryDescriptions,
      helpHref: publishedLink(helpUrl, normalizedBase),
      siteLinks: siteLinks.map(({ label, url }) => ({ label, href: publishedLink(url, normalizedBase) })),
      locale,
      description,
      theme,
      logoFile,
      // A related link names the page readers can open, so a held article keeps its public title and address. The
      // pages come last, because an article whose review file is damaged is not addressable by its catalog row.
      addressable: [...addressable.filter(({ id }) => !pages.has(id)), ...pages.values()],
    });
    const leftOut = [...held.values()].filter(({ page }) => page === "left out").map(({ path }) => ({ path, reason: "not publishable" }));
    const linkWarnings = [
      ...checkPublishedLinks({ base: normalizedBase, articleReferences, slugFor, imageFiles, skipped: [...skipped, ...leftOut], moved }),
      ...articleReferences.flatMap((item) => item.unresolvedRelated),
    ];
    return { collisions, slugFor, published, imageFiles, omittedImages, logoFile, files, articleReferences, linkWarnings, moved };
  };
  let site = await compose();
  // A changed article with a broken link or picture goes back to the page readers have. Each article is tried once.
  const tried = new Set();
  while (blockOnWarnings) {
    const { linkWarnings, omittedImages } = site;
    let changed = false;
    for (const id of new Set([...linkWarnings.map(({ source }) => source.id), ...omittedImages.map((image) => image.id)])) {
      if (tried.has(id)) continue;
      tried.add(id);
      const page = pages.get(id);
      const copy = await live.copy(id);
      if (live.has(id) ? !copy || publicationRevision(copy) === publicationRevision(page) : !live.recorded) continue;
      hold(page, BROKEN_REFERENCE, copy, {
        linkWarnings: linkWarnings.filter(({ source }) => source.id === id),
        omittedImages: omittedImages.filter((image) => image.id === id),
      });
      changed = true;
    }
    if (!changed) break;
    site = await compose();
  }
  const { collisions, slugFor, published, imageFiles, omittedImages, logoFile, files, articleReferences, linkWarnings, moved } = site;
  blockers.unshift(...collisions);
  if (blockOnWarnings && (omittedImages.length || linkWarnings.length)) {
    blockers.push({ reason: "publish policy blocks link or image warnings" });
  }
  const manifestArticles = published.map((article) => ({
    id: article.id, path: article.path, revision: manifestRevision(article, normalizedBase, imageFiles),
  }));
  const manifest = {
    format: SITE_FORMAT,
    files: Object.fromEntries(Array.from(files, ([path, contents]) => [path, fileHash(contents)])),
    articles: manifestArticles,
    // An article published without an approval has no other record of where it was.
    ...(moved.length ? { moved: moved.map(({ id, from }) => ({ id, path: from })) } : {}),
  };
  const changes = comparePlan(baseline.manifest, manifest);
  const removed = changes.articles.removed.length;
  const before = baseline.manifest?.articles?.length || 0;
  if (!allowRemovals && removed >= REMOVAL_LIMIT && removed * 2 > before) {
    blockers.push({ reason: `this would remove ${removed} of the ${before} public articles. Publish with --allow-removals if that is what you want` });
  }
  const report = {
    base: normalizedBase,
    published: published.map(({ id, path, href, file }) => ({ id, path, href, file })),
    held: [...held.values()],
    ...(moved.length ? { moved: moved.map(({ id, from, path }) => ({ id, from, to: path })) } : {}),
    skipped,
    omittedImages,
    linkWarnings,
    blockers,
    theme: {
      source: theme.source,
      font: theme.font,
      layout: themeLayout(theme.layout),
      logo: Boolean(logoFile),
      ...(theme.ignored ? { ignored: theme.ignored } : {}),
    },
    changes,
  };
  const unchanged = canonicalJSONString(baseline.manifest) === canonicalJSONString(manifest);
  if (check || blockers.length || unchanged) {
    if (verifyStaged) {
      report.verification = {
        status: "skipped",
        reason: check ? "read-only plan" : blockers.length ? "publish plan is blocked" : "output is unchanged",
      };
    }
    return report;
  }
  await mkdir(parent, { recursive: true });
  const work = await mkdtemp(join(parent, ".folio-publish-"));
  try {
    const staged = join(work, "site");
    for (const [path, contents] of files) {
      const target = join(staged, path);
      if (!insideDirectory(staged, target)) throw new Error("Refusing to write outside the public directory.");
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, contents, { flag: "wx" });
    }
    await writeFile(join(staged, SITE_MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    if (!(await readSite(staged)).manifest) throw new Error("The staged public site failed verification.");
    if (verifyStaged) {
      const pages = [
        { href: normalizedBase, title: siteTitle },
        ...Array.from(slugFor, ([title, slug]) => ({ href: categoryHref(normalizedBase, slug), title })),
        { href: siteFileHref(normalizedBase, "404.html"), title: "Page not found" },
        ...articleReferences.map(({ article, anchors, images }) => ({
          href: article.href,
          title: article.title,
          anchors: [...anchors],
          images,
        })),
      ];
      try {
        report.verification = await verifyStaged({
          directory: staged,
          base: normalizedBase,
          files: [...files.keys()],
          pages,
          moved: moved.map(({ href, to, title }) => ({ from: href, to, title })),
          searchArticle: published[0] && { title: published[0].title, href: published[0].href },
        });
        if (!["passed", "failed"].includes(report.verification?.status)) {
          throw new Error("The staged site verifier returned an invalid result.");
        }
      } catch (error) {
        report.verification = { status: "failed", failures: [{ check: "browser", message: error.message }] };
      }
      if (report.verification.status === "failed") {
        blockers.push({ reason: "staged site browser verification failed" });
        return report;
      }
      if (!(await readSite(staged)).manifest) throw new Error("The staged public site changed during browser verification.");
    }
    await replacePublishedSite({ staged, outRoot, baseline });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  return report;
};

const isMain = import.meta.main ?? (process.argv[1]
  && import.meta.url === pathToFileURL(await realpath(process.argv[1]).catch(() => resolve(process.argv[1]))).href);
if (isMain) {
  try {
    const args = parseArgs(process.argv);
    const report = args.rollback ? await rollbackCenter(args)
      : args.approve === undefined ? await publishCenter(args)
      : await approveCenterArticle({ center: args.center, id: args.approve, expectedRevision: args.expectedRevision });
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (!args.check && report.blockers?.length) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`${error?.message || "Publish failed."}\n`);
    process.exitCode = 1;
  }
}
