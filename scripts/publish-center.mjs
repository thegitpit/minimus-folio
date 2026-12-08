import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const PAGE_CSP = "default-src 'self'; base-uri 'none'; connect-src 'none'; form-action 'none'; img-src 'self' data: blob:; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'";
const NO_MATCH_MESSAGE = "No articles match that search.";
const CATALOG_PATH = /^\/[A-Za-z0-9]+(?:[/-][A-Za-z0-9]+)*$/u;
const CENTER_ID = /^[a-z0-9-]+$/u;
const IMAGE_HASH = /^[a-f0-9]{64}$/u;
const PATTERN_TEXT_KEYS = new Set([
  "message", "body", "featureName", "readerOutcome", "importantLimit",
  "question", "answer", "heading", "title", "summary", "purpose",
  "whatToAdd", "instruction", "action", "startingArea", "destination",
  "relatedArticle", "caption", "label", "text",
]);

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

const joinBase = (base, catalogPath) => {
  const prefix = base === "/" ? "" : base.slice(0, -1);
  const suffix = catalogPath.startsWith("/") ? catalogPath : `/${catalogPath}`;
  return `${prefix}${suffix}`;
};

const normalizeCatalogPath = (value) => {
  const path = String(value ?? "").trim().replace(/\/+$/u, "");
  return CATALOG_PATH.test(path) ? path : "";
};

const fileForCatalogPath = (catalogPath) => {
  const parts = catalogPath.split("/").filter(Boolean);
  if (!parts.length || parts.some((part) => part === "." || part === "..")) return "";
  return `${parts.join("/")}/index.html`;
};

const categorySlug = (name) => String(name ?? "")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/gu, "-")
  .replace(/^-+|-+$/gu, "");

const siteRelative = (fromFile, toFile) => {
  const relative = posix.relative(posix.dirname(fromFile), toFile);
  return relative || posix.basename(toFile);
};

const insideDirectory = (parent, child) => {
  const boundary = parent.endsWith(sep) ? parent : `${parent}${sep}`;
  return child === parent || child.startsWith(boundary);
};

const imageExtension = (bytes) => {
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

const patternLines = (attrs) => {
  const lines = [];
  const push = (value) => {
    const text = String(value ?? "").replace(/\s+/gu, " ").trim();
    if (!text || lines.includes(text)) return;
    lines.push(text);
  };
  push(attrs?.message);
  const walk = (value, key) => {
    if (typeof value === "string") {
      if (!key || PATTERN_TEXT_KEYS.has(key)) push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, key);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [childKey, child] of Object.entries(value)) {
      if (childKey === "__proto__" || childKey === "constructor" || childKey === "prototype") continue;
      walk(child, childKey);
    }
  };
  const data = attrs?.patternData;
  if (typeof data === "string") {
    try {
      walk(JSON.parse(data), "");
    } catch {
      push(data);
    }
  } else {
    walk(data, "");
  }
  return lines;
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

const renderInline = (nodes, base) => {
  if (!Array.isArray(nodes)) return "";
  return nodes.map((node) => {
    if (!node || typeof node !== "object") return "";
    if (node.type === "hardBreak") return "<br>";
    if (node.type !== "text") return escapeHTML(node.text || "");
    let text = escapeHTML(node.text || "");
    for (const mark of Array.isArray(node.marks) ? node.marks : []) {
      if (mark?.type === "bold" || mark?.type === "strong") text = `<strong>${text}</strong>`;
      else if (mark?.type === "italic" || mark?.type === "em") text = `<em>${text}</em>`;
      else if (mark?.type === "underline") text = `<u>${text}</u>`;
      else if (mark?.type === "code") text = `<code>${text}</code>`;
      else if (mark?.type === "link") {
        const href = publishedLink(mark.attrs?.href, base);
        if (href) text = `<a href="${escapeHTML(href)}">${text}</a>`;
      }
    }
    return text;
  }).join("");
};

const renderBlocks = (nodes, base, imageSrc) => {
  if (!Array.isArray(nodes)) return "";
  return nodes.map((node) => renderBlock(node, base, imageSrc)).filter(Boolean).join("\n");
};

const renderBlock = (node, base, imageSrc) => {
  if (!node || typeof node !== "object") return "";
  switch (node.type) {
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 2));
      const text = renderInline(node.content, base).trim();
      return text ? `<h${level}>${text}</h${level}>` : "";
    }
    case "paragraph": {
      if (node.attrs?.templateGuidance === true) return "";
      const text = renderInline(node.content, base).trim();
      return text ? `<p>${text}</p>` : "";
    }
    case "bulletList":
      return renderList(node, base, imageSrc, "ul");
    case "orderedList":
      return renderList(node, base, imageSrc, "ol");
    case "listItem":
      return renderBlocks(node.content, base, imageSrc);
    case "blockquote": {
      const inner = renderBlocks(node.content, base, imageSrc);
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
      return renderImage(node.attrs, imageSrc);
    case "patternBlock":
      return patternLines(node.attrs).map((line) => `<p>${escapeHTML(line)}</p>`).join("\n");
    case "managedBlock": {
      const title = String(node.attrs?.title || "").trim();
      const description = String(node.attrs?.description || "").trim();
      return [title, description].filter(Boolean).map((line) => `<p>${escapeHTML(line)}</p>`).join("\n");
    }
    case "table":
      return renderTable(node, base);
    default:
      return renderBlocks(node.content, base, imageSrc);
  }
};

const renderList = (node, base, imageSrc, tag) => {
  const items = (Array.isArray(node.content) ? node.content : [])
    .map((item) => {
      const inner = renderBlocks(item?.content, base, imageSrc);
      return inner ? `<li>${inner}</li>` : "";
    })
    .filter(Boolean)
    .join("");
  return items ? `<${tag}>${items}</${tag}>` : "";
};

const renderTable = (node, base) => {
  const rows = (Array.isArray(node.content) ? node.content : [])
    .filter((row) => row?.type === "tableRow")
    .map((row) => {
      const cells = (Array.isArray(row.content) ? row.content : []).map((cell) => {
        const tag = cell?.type === "tableHeader" ? "th" : "td";
        const inner = renderBlocks(cell?.content, base, () => null);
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

const renderDocument = (document, base, imageSrc) => renderBlocks(document?.content, base, imageSrc);

const plainText = (document) => {
  const parts = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "text" && node.text) parts.push(String(node.text));
    if (node.type === "patternBlock") parts.push(...patternLines(node.attrs));
    if (node.type === "assetBlock" && node.attrs?.alt) parts.push(String(node.attrs.alt));
    if (node.type === "managedBlock") {
      if (node.attrs?.title) parts.push(String(node.attrs.title));
      if (node.attrs?.description) parts.push(String(node.attrs.description));
    }
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  walk(document);
  return parts.join(" ").replace(/\s+/gu, " ").trim();
};

const collectHashes = (document) => {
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
  return catalog.articles;
};

const classifyRows = async (centerRoot, articles) => {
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
    try {
      raw = JSON.parse(await readFile(reviewPath, "utf8"));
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
    if (raw?.publishable !== true) {
      skipped.push({ id, path, reason: "not publishable" });
      continue;
    }
    const category = String(entry.row.category ?? "").replace(/\s+/gu, " ").trim();
    accepted.push({
      id,
      path,
      title: typeof raw?.article?.title === "string" && raw.article.title.trim() ? raw.article.title.trim() : id,
      category,
      updated: updatedStamp(entry.row.updated),
      document: raw?.document?.value && typeof raw.document.value === "object" ? raw.document.value : { type: "doc", content: [] },
    });
  }
  return { skipped, accepted };
};

const assignCategoryPaths = (accepted) => {
  const slugFor = new Map();
  const used = new Set();
  const articleFiles = new Set(accepted.map((article) => fileForCatalogPath(article.path)).filter(Boolean));
  for (const article of accepted) {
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

const copyImages = async (centerRoot, accepted) => {
  const files = new Map();
  const omittedImages = [];
  const noted = new Set();
  const imagesDir = join(centerRoot, "images");
  let imagesRoot = "";
  try {
    imagesRoot = await realpath(imagesDir);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const noteMissing = (article, hash) => {
    const key = `${article.id}:${hash}`;
    if (noted.has(key)) return;
    noted.add(key);
    omittedImages.push({ id: article.id, hash, reason: "missing sidecar" });
  };
  for (const article of accepted) {
    for (const hash of collectHashes(article.document)) {
      if (files.has(hash)) continue;
      const source = join(imagesDir, hash);
      if (!insideDirectory(imagesDir, source)) continue;
      let stats;
      try {
        stats = await lstat(source);
      } catch (error) {
        if (error?.code !== "ENOENT") throw error;
        noteMissing(article, hash);
        continue;
      }
      if (!stats.isFile()) continue;
      let realSource;
      try {
        realSource = await realpath(source);
      } catch (error) {
        if (error?.code !== "ENOENT") throw error;
        noteMissing(article, hash);
        continue;
      }
      if (!imagesRoot || !insideDirectory(imagesRoot, realSource)) continue;
      let bytes;
      try {
        bytes = await readFile(source);
      } catch (error) {
        if (error?.code !== "ENOENT") throw error;
        noteMissing(article, hash);
        continue;
      }
      if (createHash("sha256").update(bytes).digest("hex") !== hash) continue;
      files.set(hash, { file: `images/${hash}.${imageExtension(bytes)}`, bytes });
    }
  }
  return { files, omittedImages };
};

const renderSearchScript = (articles) => {
  const index = articles.map((article) => {
    const title = article.title;
    const category = article.category;
    const text = plainText(article.document);
    return {
      title,
      href: article.href,
      category,
      text,
      haystack: [title, category, text].join("\n").toLowerCase(),
    };
  });
  const literal = JSON.stringify(index)
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029")
    .replaceAll("<", "\\u003c");
  return `"use strict";
const folioSearchIndex = ${literal};
const folioNoMatchMessage = ${JSON.stringify(NO_MATCH_MESSAGE)};
const folioSearch = (query) => {
  const needle = String(query ?? "").trim().toLowerCase();
  if (!needle) return { matches: [], message: "" };
  const matches = [];
  for (const article of folioSearchIndex) {
    if (!article.haystack.includes(needle)) continue;
    matches.push({ title: article.title, href: article.href, category: article.category });
  }
  return { matches, message: matches.length ? "" : folioNoMatchMessage };
};
globalThis.folioSearch = folioSearch;
const bindCenterSearch = () => {
  const input = document.querySelector("[data-center-search]");
  const results = document.querySelector("[data-center-search-results]");
  const empty = document.querySelector("[data-center-search-empty]");
  if (!input || !results || !empty) return;
  const apply = () => {
    const outcome = folioSearch(input.value);
    const links = outcome.matches.map((match) => {
      const link = document.createElement("a");
      link.href = match.href;
      link.textContent = match.title;
      return link;
    });
    results.replaceChildren(...links);
    empty.hidden = outcome.message === "";
  };
  input.addEventListener("input", apply);
  if (typeof input.closest === "function") {
    const form = input.closest("form");
    if (form) form.addEventListener("submit", (event) => {
      event.preventDefault();
      apply();
    });
  }
};
if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindCenterSearch);
  else bindCenterSearch();
}
`;
};

const renderPage = ({ title, main, searchSrc, homeHref, categoryLinks }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">
<title>${escapeHTML(title)}</title>
<style>
  body { margin: 0; background: #f2ead3; color: #323631; font: 1.05rem/1.5 Georgia, "Times New Roman", serif; }
  header, main { max-width: 40rem; margin: 0 auto; padding: 1.25rem 1.5rem; }
  a { color: #2f6567; }
  nav { display: flex; flex-wrap: wrap; gap: 0.75rem; margin: 0.75rem 0; }
  form { margin: 0.75rem 0 0; }
  input, button { font: inherit; }
  ul, ol { padding-left: 1.25rem; }
  img { max-width: 100%; height: auto; }
</style>
</head>
<body>
<header>
  <a href="${escapeHTML(homeHref)}">Help Center</a>
  <nav aria-label="Categories">${categoryLinks}</nav>
  <form role="search">
    <label>Search <input type="search" data-center-search></label>
    <button type="submit">Search</button>
  </form>
</header>
<main>
${main}
</main>
<p data-center-search-empty hidden>${NO_MATCH_MESSAGE}</p>
<ul data-center-search-results></ul>
<script src="${escapeHTML(searchSrc)}"></script>
</body>
</html>
`;

const writeSiteFile = async (outRoot, relativePath, contents) => {
  const parts = relativePath.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Refusing to write outside the public directory.");
  }
  const target = join(outRoot, ...parts);
  if (!insideDirectory(outRoot, target)) throw new Error("Refusing to write outside the public directory.");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
};

const parseArgs = (argv) => {
  let center = "";
  let out = "";
  let base = "/";
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--center") center = argv[++index] ?? "";
    else if (arg.startsWith("--center=")) center = arg.slice("--center=".length);
    else if (arg === "--out") out = argv[++index] ?? "";
    else if (arg.startsWith("--out=")) out = arg.slice("--out=".length);
    else if (arg === "--base") base = argv[++index] ?? "/";
    else if (arg.startsWith("--base=")) base = arg.slice("--base=".length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!center || !out) throw new Error("Use --center <folder> and --out <directory>.");
  return { center, out, base: normalizeBase(base) };
};

export const publishCenter = async ({ center, out, base = "/" }) => {
  const normalizedBase = normalizeBase(base);
  const centerRoot = await realpath(center);
  let outResolved = resolve(out);
  try {
    outResolved = await realpath(out);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  if (insideDirectory(centerRoot, outResolved) || insideDirectory(outResolved, centerRoot)) {
    throw new Error("The public directory must be a different directory from the center folder.");
  }
  const articles = await readCenterCatalog(centerRoot);
  const { skipped, accepted } = await classifyRows(centerRoot, articles);
  const slugFor = assignCategoryPaths(accepted);
  const published = accepted.map((article) => {
    const slug = slugFor.get(article.category) || "";
    return {
      ...article,
      href: joinBase(normalizedBase, article.path),
      file: fileForCatalogPath(article.path),
      categoryHref: slug ? joinBase(normalizedBase, `/categories/${slug}`) : "",
      categoryFile: slug ? `categories/${slug}/index.html` : "",
    };
  });
  const { files: imageFiles, omittedImages } = await copyImages(centerRoot, published);
  await rm(outResolved, { recursive: true, force: true });
  await mkdir(outResolved, { recursive: true });
  const outRoot = await realpath(outResolved);
  for (const image of imageFiles.values()) await writeSiteFile(outRoot, image.file, image.bytes);
  const homeHref = normalizedBase;
  const categoryLinks = [...slugFor.entries()].map(([name, slug]) => (
    `<a href="${escapeHTML(joinBase(normalizedBase, `/categories/${slug}`))}">${escapeHTML(name)}</a>`
  )).join("");
  const imageSrcFor = (fromFile) => (hash) => {
    const image = imageFiles.get(hash);
    return image ? siteRelative(fromFile, image.file) : "";
  };
  for (const article of published) {
    const updated = article.updated
      ? `<p>Updated <time datetime="${escapeHTML(article.updated)}">${escapeHTML(article.updated.slice(0, 10))}</time></p>`
      : "";
    const main = `<h1>${escapeHTML(article.title)}</h1>
${updated}
${renderDocument(article.document, normalizedBase, imageSrcFor(article.file))}`;
    await writeSiteFile(outRoot, article.file, renderPage({
      title: `${article.title} · Help Center`,
      main,
      searchSrc: siteRelative(article.file, "search-index.js"),
      homeHref,
      categoryLinks,
    }));
  }
  for (const [name, slug] of slugFor.entries()) {
    const file = `categories/${slug}/index.html`;
    const links = published
      .filter((article) => article.category === name)
      .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
      .join("");
    await writeSiteFile(outRoot, file, renderPage({
      title: `${name} · Help Center`,
      main: `<h1>${escapeHTML(name)}</h1>\n<ul>${links}</ul>`,
      searchSrc: siteRelative(file, "search-index.js"),
      homeHref,
      categoryLinks,
    }));
  }
  const grouped = [...slugFor.keys()].map((name) => {
    const links = published
      .filter((article) => article.category === name)
      .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
      .join("");
    return `<section><h2>${escapeHTML(name)}</h2><ul>${links}</ul></section>`;
  }).join("\n");
  const loose = published
    .filter((article) => !slugFor.has(article.category))
    .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
    .join("");
  await writeSiteFile(outRoot, "index.html", renderPage({
    title: "Help Center",
    main: `<h1>Help Center</h1>\n${grouped}${loose ? `<ul>${loose}</ul>` : ""}`,
    searchSrc: siteRelative("index.html", "search-index.js"),
    homeHref,
    categoryLinks,
  }));
  await writeSiteFile(outRoot, "search-index.js", renderSearchScript(published));
  return {
    base: normalizedBase,
    published: published.map(({ id, path, href, file }) => ({ id, path, href, file })),
    skipped,
    omittedImages,
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = parseArgs(process.argv);
    const report = await publishCenter(args);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error?.message || "Publish failed."}\n`);
    process.exitCode = 1;
  }
}
