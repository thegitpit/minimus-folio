// Browser-safe page content. The publisher and Site Design preview share this HTML.
// Keep Node imports out of this file.

import { patternLines } from "./search-content.js";
import { relatedNames } from "./publication-revision.js";
import {
  PREVIEW_FIGURE_ALT,
  previewFigureContent,
  previewFigureSlot,
} from "./screenshot-slot.js";
import { escapeHTML, themeLayout } from "./reader-frame.js";

const CATALOG_PATH = /^\/[A-Za-z0-9]+(?:[/-][A-Za-z0-9]+)*$/u;
const CENTER_ID = /^[a-z0-9-]+$/u;

export const updatedStamp = (value) => {
  const text = String(value ?? "").trim();
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : "";
};

export const clipDescription = (value) => {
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

export const articleLead = (document) => {
  const content = Array.isArray(document?.content) ? document.content : [];
  for (const node of content) {
    if (!node || node.type === "heading" || node.attrs?.templateGuidance === true) continue;
    const text = plainNode(node).replace(/\s+/gu, " ").trim();
    if (text) return clipDescription(text);
  }
  return "";
};

export const PATTERN_REFERENCE_ID = "inbox-section-pattern-reference";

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

const siteFileHref = (base, file) => `${base}${file}`;

const categorySlug = (name) => String(name ?? "")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/gu, "-")
  .replace(/^-+|-+$/gu, "");

const categoryHref = (base, slug) => siteFileHref(base, `categories/${slug}`);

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

const UNPUBLISHED_RELATED_REASONS = new Set(["not publishable", "support confidence is not validated"]);

const relatedLookup = (rows, moved, byId) => ({
  byId,
  // A name that is an article's old address leads to the article.
  byPath: new Map([...moved.map(({ from, id }) => [from, byId.get(id)]), ...rows.map((item) => [item.path, item])]),
});

const relatedMatch = (name, lookup) => (
  (CENTER_ID.test(name) ? lookup.byId.get(name) : null) || (CATALOG_PATH.test(name) ? lookup.byPath.get(name) : null)
);

const stripPublishBase = (name, base) => {
  const value = String(name || "");
  if (!base || base === "/") return value;
  const prefix = base.endsWith("/") ? base.slice(0, -1) : base;
  if (value === prefix) return "/";
  if (value.startsWith(`${prefix}/`)) return value.slice(prefix.length) || "/";
  return value;
};

const relatedMatchAny = (name, lookup, base) => {
  const direct = relatedMatch(name, lookup);
  if (direct) return direct;
  const stripped = stripPublishBase(name, base);
  return stripped !== name ? relatedMatch(stripped, lookup) : null;
};

const liveRelatedPages = (published, slugFor, base) => {
  const pages = [...published];
  if (!slugFor) return pages;
  for (const [name, slug] of slugFor) {
    pages.push({
      id: "",
      path: `/categories/${slug}`,
      title: name,
      href: categoryHref(base || "/", slug),
    });
  }
  return pages;
};

// Public related links name only pages readers can open. Catalog titles for unpublished
// or unresolved targets stay in private warnings.
const resolveRelatedTargets = (article, { published = [], addressable = [], moved = [], unpublished = new Set(), slugFor, base } = {}) => {
  const names = relatedNames(article.related);
  const livePages = liveRelatedPages(published, slugFor, base);
  const live = relatedLookup(livePages, moved, new Map(published.map((item) => [item.id, item])));
  const catalog = relatedLookup(addressable, moved, new Map(addressable.map((item) => [item.id, item])));
  const links = [];
  const issues = [];
  const seen = new Set();
  for (const name of names) {
    const page = relatedMatchAny(name, live, base);
    if (page?.id && page.id === article.id) continue;
    if (page) {
      if (seen.has(page.path)) continue;
      seen.add(page.path);
      links.push({ destination: page.path, linkText: page.title, href: page.href });
      continue;
    }
    const match = relatedMatchAny(name, catalog, base);
    if (match?.id === article.id) continue;
    const destination = match?.path || name;
    if (seen.has(destination)) continue;
    seen.add(destination);
    issues.push({
      source: { id: article.id, path: article.path, title: article.title },
      linkText: match?.title || name,
      destination,
      reason: match && (unpublished.has(match.id) || unpublished.has(match.path))
        ? "target is not publishable"
        : "target is missing from the published site",
    });
  }
  return { links, issues };
};

const renderRelatedArticles = (article, context, relatedIndex) => {
  const names = relatedNames(article.related);
  if (!names.length) return "";
  const { links, issues } = resolveRelatedTargets(article, { ...relatedIndex, base: relatedIndex?.base || context.base });
  context.unresolvedRelated.push(...issues);
  const items = [];
  for (const { href, destination, linkText } of links) {
    const publicHref = href || publishedLink(destination, context.base);
    if (!publicHref) continue;
    context.links.push({ href: publicHref, destination, linkText });
    items.push(`<li><a href="${escapeHTML(publicHref)}">${escapeHTML(linkText)}</a></li>`);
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

export {
  CATALOG_PATH,
  CENTER_ID,
  joinBase,
  siteFileHref,
  categorySlug,
  categoryHref,
  publishedLink,
  renderInline,
  renderBlocks,
  publicArticleBlocks,
  resolveRelatedTargets,
  renderRelatedArticles,
  renderEmptyRelatedArticles,
  renderPreviewFigure,
};

export const renderCategoryMain = ({ name, description, articles }) => {
  const links = articles
    .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
    .join("");
  const lead = description ? `<p>${escapeHTML(description)}</p>` : "";
  return `<h1>${escapeHTML(name)}</h1>\n${lead}<ul>${links}</ul>`;
};

export const renderHomeMain = ({ siteTitle, groups, loose }) => {
  const grouped = groups.map(({ name, href, description, articles }) => {
    const links = articles
      .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
      .join("");
    const lead = description ? `<p>${escapeHTML(description)}</p>` : "";
    return `<section><h2><a href="${escapeHTML(href)}">${escapeHTML(name)}</a></h2>${lead}<ul>${links}</ul></section>`;
  }).join("\n");
  const looseLinks = loose
    .map((article) => `<li><a href="${escapeHTML(article.href)}">${escapeHTML(article.title)}</a></li>`)
    .join("");
  return `<h1>${escapeHTML(siteTitle)}</h1>\n${grouped}${looseLinks ? `<ul>${looseLinks}</ul>` : ""}`;
};

export const renderArticleMain = ({ article, body, related, layout, context }) => {
  const updated = article.updated
    ? `<p>Updated <time datetime="${escapeHTML(article.updated)}">${escapeHTML(article.updated.slice(0, 10))}</time></p>`
    : "";
  let main = `<h1>${escapeHTML(article.title)}</h1>
${updated}
${body}`;
  if (themeLayout(layout) === "preview") {
    if (!related) main += `\n${renderEmptyRelatedArticles(context)}`;
    main += `\n${renderPreviewFigure(article, context)}`;
  }
  return main;
};
