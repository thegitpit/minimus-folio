import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, readdir, realpath } from "node:fs/promises";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { articlePlainText } from "../article-package.js";
import { intakeIdentity, profileAllowsPublish, profileFields } from "../article-profile.js";
import { compileCenterReview } from "../center-folder.js";
import { notesWithStartedBy, startedByNote } from "../review-bundle.js";
import { parseImportedMarkdown } from "../draft-portability.js";
import {
  gitBookOwnedFiles, looksLikeGitBookFiles, looksLikeHelpScoutExport, looksLikeIntercomExport, readConfluenceZip, readDocx, readGitBookExport,
  readHelpScoutExport, readIntercomExport, readOpenApi, readSavedArticleHtml, readTicketText, readZendeskBackup, readZip,
  resolveExportImage, splitChangelog,
} from "./inbox-sources.mjs";
import { inspectWriterLocalImageFile, writerLocalImageAssetId } from "../local-image-drop.js";
import { compileRevisionComparison } from "../revision-compare.js";
import { appWorkflowStatus, checkAppWorkflow, draftAppWorkflow } from "./app-workflow.mjs";
import { checkSearchGaps, draftSearchGaps } from "./search-gaps.mjs";
import { draftIssueExport } from "./issue-export.mjs";
import { exportDeskArticles } from "./desk-export.mjs";
import { listInboxFiles } from "./inbox-files.mjs";
import { initHelpCenter } from "./init-center.mjs";
import { matchMovedFiles } from "./moved-files.mjs";
import { describeChecks, findAgedPictures, summarizeFacts } from "./center-checks.mjs";
import { localDate } from "./screenshot-slot.js";
import { generateReleaseNotes, releaseNoteSkipsIntake, releaseNoteVersion } from "./generate-release-notes.mjs";
import { ownsPatternReference, patternReferenceFile, patternReferenceRule, patternReferenceSource, renderPatternReference } from "./pattern-reference.mjs";
import { canonicalJSONString } from "./canonical-json.js";
import { documentPlainText, publicationContent, SEARCH_DRAFT_STUB } from "./publication-revision.js";
import { reviewChanges, reviewText, SHORT_REVISION_LENGTH, visible } from "./short-review.mjs";
import { watchLocalWorkflow } from "./watch-local.mjs";
import {
  approveCenterArticle, approveLockedCenterArticle, collectHashes, imageExtension, PATTERN_REFERENCE_ID, publicationRevision, publishCenter, publishSitePaths,
  readApprovedSnapshot, readCenterRevisions, readPublishedArticles, replaceCenterInput, resolveExistingParents, rollbackCenter, withLocalCenterLock,
} from "./publish-center.mjs";

const REPORT_FORMAT = "minimus-folio-local-run.v1";
const EDITED_AFTER_IMPORT = "The center article was edited after import. Use reconcile to compare the two copies and keep one.";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "");
const contains = (parent, child) => parent === child || child.startsWith(parent.endsWith(sep) ? parent : parent + sep);
const json = (value) => JSON.stringify(value, null, 2) + "\n";

const readText = async (path) => {
  try {
    if (!(await lstat(path)).isFile()) throw new Error(`Expected a regular file at ${path}.`);
    return await readFile(path, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return null;
  }
};

const setHeadingAnchors = (document) => {
  const anchors = new Set();
  for (const block of document.content) {
    if (block.type !== "heading") continue;
    const stem = slug(articlePlainText(block)) || "section";
    let anchor = stem;
    let suffix = 2;
    while (anchors.has(anchor)) anchor = `${stem}-${suffix++}`;
    anchors.add(anchor);
    block.attrs.stableAnchor = anchor;
  }
};

const categoryFromFrontMatter = (value) => {
  const text = String(value || "").replace(/\s+/gu, " ").trim();
  if (!text) return "";
  if (text.length > 80 || /[\u0000-\u001f]/u.test(text)) {
    throw new Error("Use a short category name in front matter.");
  }
  return text;
};

const catalogOwnsReleaseNote = (catalog, version) => {
  const prefix = `release-${slug(version)}-`;
  return catalog.articles.some((row) => typeof row?.id === "string" && row.id.startsWith(prefix));
};

const articlePathFor = (relativeFile, pathPrefix) => {
  const parts = relativeFile.replace(/\.(?:md|markdown|html|docx|txt)$/iu, "").split("/");
  if (/^(?:index|readme)$/iu.test(parts.at(-1) || "")) parts.pop();
  const slugged = parts.map((part) => slug(part)).filter(Boolean);
  if (!slugged.length) return "";
  return `${pathPrefix}/${slugged.join("/")}`;
};

// Where a picture came from, for the check that a merged pull request showed it.
const pictureSource = ({ inbox, source, src, path, hash }) => ({
  hash, path: relative(inbox, path).split(sep).join("/"), linked: resolve(dirname(join(inbox, source)), src) !== path,
});

const textBlock = (text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });

const isRemoteImageSrc = (src) => /^https?:/iu.test(src) || String(src || "").startsWith("//");

const skippedDropName = (src, used) => {
  let raw = "";
  try {
    const parsed = URL.parse(String(src).startsWith("//") ? `https:${src}` : src);
    const last = (parsed?.pathname || String(src)).split("/").filter(Boolean).at(-1) || "";
    raw = decodeURIComponent(last.split("?")[0].split("#")[0]);
  } catch {
    raw = basename(String(src).split("?")[0].split("#")[0]);
  }
  raw = basename(raw).replace(/[^\w.\-]+/gu, "-").replace(/^\.+/, "") || "image";
  if (!/\.(?:png|jpe?g|gif|webp)$/iu.test(raw)) {
    const extra = extname(raw);
    raw = `${extra ? raw.slice(0, -extra.length) : raw}.png`;
  }
  const stem = raw.replace(/\.[^.]+$/u, "");
  const extension = raw.slice(stem.length).toLowerCase();
  let name = `${stem}${extension}`;
  let next = 2;
  while (used.has(name.toLowerCase())) name = `${stem}-${next++}${extension}`;
  used.add(name.toLowerCase());
  return name;
};

const skippedImageRecords = (skipped = []) => {
  const used = new Set();
  return skipped.map((item) => {
    const src = typeof item === "string" ? item : String(item?.src || "");
    const alt = typeof item === "object" && item?.alt ? String(item.alt) : "";
    const dropAs = typeof item === "object" && item?.dropAs ? String(item.dropAs) : skippedDropName(src, used);
    if (typeof item === "object" && item?.dropAs) used.add(dropAs.toLowerCase());
    return { src, dropAs, ...(alt ? { alt } : {}) };
  }).filter((item) => item.src);
};

const findDroppedImage = async (inbox, source, dropAs) => {
  const candidates = [join(dirname(join(inbox, source)), dropAs), join(inbox, dropAs)];
  for (const candidate of candidates) {
    try {
      const path = await realpath(candidate);
      if (contains(inbox, path) && (await lstat(path)).isFile()) return path;
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  return "";
};

const imagePlaceholders = (document) => {
  const found = [];
  const visit = (node) => {
    if (node?.type === "assetBlock" && !node.attrs?.contentHash) found.push(node);
    for (const child of node?.content || []) visit(child);
  };
  visit(document);
  return found;
};

const dropEmptyImages = (document) => {
  const visit = (node) => {
    if (!Array.isArray(node?.content)) return;
    node.content = node.content.filter((child) => !(child.type === "assetBlock" && !child.attrs?.contentHash));
    for (const child of node.content) visit(child);
  };
  visit(document);
  if (!document.content.length) document.content.push(textBlock(""));
};

const settleSkippedImages = async (prepared, source, inbox) => {
  const skipped = skippedImageRecords(prepared.skippedImages);
  const images = prepared.images instanceof Map ? prepared.images : new Map();
  const pictures = [...(prepared.pictures || [])];
  if (!skipped.length) {
    dropEmptyImages(prepared.document);
    return { ...prepared, images, pictures, skippedImages: [] };
  }
  const placeholders = imagePlaceholders(prepared.document);
  const remaining = [];
  for (let index = 0; index < skipped.length; index += 1) {
    const record = skipped[index];
    const node = placeholders[index];
    const path = await findDroppedImage(inbox, source, record.dropAs);
    if (!path || !node) {
      remaining.push(record);
      continue;
    }
    const info = inspectWriterLocalImageFile({ name: basename(path), size: (await lstat(path)).size });
    if (!info.ok) throw new Error(`${record.dropAs}: ${info.reason}`);
    const bytes = await readFile(path);
    if (imageExtension(bytes) === "bin") throw new Error(`Unrecognized image bytes: ${record.dropAs}`);
    const hash = digest(bytes);
    images.set(hash, bytes);
    pictures.push(pictureSource({ inbox, source, src: record.dropAs, path, hash }));
    node.attrs = {
      ...node.attrs,
      src: "",
      assetId: writerLocalImageAssetId(hash),
      localStaged: true,
      contentHash: hash,
      filename: basename(path),
      alt: node.attrs.alt || record.alt || basename(path),
    };
  }
  dropEmptyImages(prepared.document);
  return { ...prepared, images, pictures, skippedImages: remaining };
};

const prepareMarkdown = async (source, raw, inbox, sourcePaths) => {
  const parsed = parseImportedMarkdown(raw, { filename: source });
  if (!parsed.ok) throw new Error(parsed.error);
  const { document, title } = parsed;
  const identity = intakeIdentity(parsed.profile, parsed.job);
  const namedCategory = categoryFromFrontMatter(parsed.category);
  setHeadingAnchors(document);
  const images = new Map();
  const pictures = [];
  const skippedImages = [];
  const visit = async (node) => {
    for (const mark of node.marks || []) {
      if (mark.type !== "link" || !mark.attrs?.href) continue;
      const href = mark.attrs.href;
      if (href.startsWith("/") || URL.parse(href)) continue;
      const folder = source.includes("/") ? `${source.slice(0, source.lastIndexOf("/"))}/` : "";
      const url = URL.parse(href, `https://inbox.invalid/${folder}`);
      if (url?.origin !== "https://inbox.invalid") continue;
      let key = url.pathname.replace(/^\/+/u, "");
      try {
        key = decodeURIComponent(key);
      } catch {
        continue;
      }
      const path = key && !key.split("/").includes("..") ? sourcePaths.get(key) : "";
      if (path) mark.attrs.href = path + url.search + url.hash;
    }
    if (node.type === "assetBlock") {
      const src = node.attrs?.src || "";
      if (isRemoteImageSrc(src)) {
        skippedImages.push({ src, alt: node.attrs.alt || "" });
        node.attrs = { ...node.attrs, src: "" };
      } else if (!src || src.startsWith("/") || src.includes("\\") || URL.parse(src)) {
        throw new Error("Image sources must be paths inside the Markdown inbox.");
      } else {
        let decoded = src;
        try {
          decoded = decodeURIComponent(src);
        } catch {
          throw new Error("Image sources must be paths inside the Markdown inbox.");
        }
        const path = await realpath(resolve(dirname(join(inbox, source)), decoded));
        if (!contains(inbox, path) || !(await lstat(path)).isFile()) {
          throw new Error(`Image must be a regular file inside the Markdown inbox: ${src}`);
        }
        const info = inspectWriterLocalImageFile({ name: basename(path), size: (await lstat(path)).size });
        if (!info.ok) throw new Error(`${src}: ${info.reason}`);
        const bytes = await readFile(path);
        if (imageExtension(bytes) === "bin") throw new Error(`Unrecognized image bytes: ${src}`);
        const hash = digest(bytes);
        images.set(hash, bytes);
        pictures.push(pictureSource({ inbox, source, src: decoded, path, hash }));
        node.attrs = {
          ...node.attrs,
          src: "",
          assetId: writerLocalImageAssetId(hash),
          localStaged: true,
          contentHash: hash,
          filename: basename(path),
        };
      }
    }
    for (const child of node.content || []) await visit(child);
  };
  await visit(document);
  return { document, title, images, pictures, skippedImages, ...identity, category: namedCategory, related: parsed.related || [] };
};

const blocksToDocument = (blocks) => ({
  type: "doc",
  content: blocks.map((block) => {
    if (block.type === "heading") {
      const level = block.level <= 2 ? 2 : 3;
      return { type: "heading", attrs: { level }, content: [{ type: "text", text: block.text }] };
    }
    if (block.type === "image") {
      return {
        type: "assetBlock",
        attrs: {
          assetId: "", title: block.alt || "Image", alt: block.alt || "", src: block.src || "",
          width: "50", wrap: "none", crop: "original", focal: "center",
        },
      };
    }
    return textBlock(block.text || "");
  }),
});

const stageLocalImage = async (src, source, inbox) => {
  if (!src || src.startsWith("/") || src.includes("\\") || URL.parse(src) || /^https?:/iu.test(src) || src.startsWith("//")) {
    return { skipped: src || "" };
  }
  let decoded = src;
  try {
    decoded = decodeURIComponent(src.split("?")[0].split("#")[0]);
  } catch {
    return { skipped: src };
  }
  const path = await realpath(resolve(dirname(join(inbox, source)), decoded));
  if (!contains(inbox, path) || !(await lstat(path)).isFile()) {
    throw new Error(`Image must be a regular file inside the Markdown inbox: ${src}`);
  }
  const info = inspectWriterLocalImageFile({ name: basename(path), size: (await lstat(path)).size });
  if (!info.ok) throw new Error(`${src}: ${info.reason}`);
  const bytes = await readFile(path);
  if (imageExtension(bytes) === "bin") throw new Error(`Unrecognized image bytes: ${src}`);
  const hash = digest(bytes);
  return { hash, bytes, filename: basename(path), alt: "", picture: pictureSource({ inbox, source, src: decoded, path, hash }) };
};

const stageBlockImages = async (document, source, inbox) => {
  const images = new Map();
  const pictures = [];
  const skippedImages = [];
  const visit = async (node, parent, index) => {
    if (node.type === "assetBlock" && node.attrs?.src) {
      const staged = await stageLocalImage(node.attrs.src, source, inbox);
      if (staged.skipped) {
        skippedImages.push({ src: staged.skipped, alt: node.attrs.alt || "" });
        node.attrs = { ...node.attrs, src: "" };
        return;
      }
      images.set(staged.hash, staged.bytes);
      pictures.push(staged.picture);
      node.attrs = {
        ...node.attrs,
        src: "",
        assetId: writerLocalImageAssetId(staged.hash),
        localStaged: true,
        contentHash: staged.hash,
        filename: staged.filename,
        alt: node.attrs.alt || staged.filename,
      };
    }
    for (const child of node.content || []) await visit(child, node, 0);
  };
  await visit(document, null, 0);
  if (!document.content.length) document.content.push(textBlock(""));
  return { images, pictures, skippedImages };
};

const prepareSavedHtml = async (source, raw, inbox) => {
  const parsed = readSavedArticleHtml(raw);
  if (!parsed.ok) throw new Error(parsed.error);
  const document = blocksToDocument(parsed.blocks);
  setHeadingAnchors(document);
  const staged = await stageBlockImages(document, source, inbox);
  return { document, title: parsed.title, ...staged, profile: "product" };
};

const prepareDocx = async (bytes) => {
  const parsed = readDocx(bytes);
  if (!parsed.ok) throw new Error(parsed.error);
  const images = new Map();
  const blocks = [];
  for (const block of parsed.blocks) {
    if (block.type !== "image-bytes") {
      blocks.push(block);
      continue;
    }
    if (imageExtension(block.bytes) === "bin") throw new Error(`Unrecognized image bytes: ${block.filename}`);
    const hash = digest(block.bytes);
    images.set(hash, Buffer.from(block.bytes));
    blocks.push({
      type: "image",
      src: "",
      alt: block.alt,
      hash,
      filename: block.filename,
    });
  }
  const document = blocksToDocument(blocks);
  const embedded = blocks.filter((block) => block.hash);
  let cursor = 0;
  for (const node of document.content) {
    if (node.type !== "assetBlock") continue;
    const sourceBlock = embedded[cursor++];
    if (!sourceBlock) continue;
    node.attrs = {
      ...node.attrs,
      src: "",
      assetId: writerLocalImageAssetId(sourceBlock.hash),
      localStaged: true,
      contentHash: sourceBlock.hash,
      filename: sourceBlock.filename,
    };
  }
  setHeadingAnchors(document);
  return { document, title: parsed.title, images, skippedImages: [], profile: "product" };
};

const materializeBlocks = (blocks, skippedImages = [], profile = "product") => {
  const images = new Map();
  const skipped = [...skippedImages];
  const next = [];
  for (const block of blocks) {
    if (block.type === "image") {
      if (block.src) skipped.push({ src: block.src, alt: block.alt || "" });
      next.push({ type: "image", src: "", alt: block.alt || "Image" });
      continue;
    }
    if (block.type !== "image-bytes") {
      next.push(block);
      continue;
    }
    if (imageExtension(block.bytes) === "bin") throw new Error(`Unrecognized image bytes: ${block.filename}`);
    const hash = digest(block.bytes);
    images.set(hash, Buffer.from(block.bytes));
    next.push({ type: "image", src: "", alt: block.alt || "Image", hash, filename: block.filename });
  }
  const document = blocksToDocument(next);
  const embedded = next.filter((block) => block.type === "image");
  let cursor = 0;
  for (const node of document.content) {
    if (node.type !== "assetBlock") continue;
    const sourceBlock = embedded[cursor++];
    if (!sourceBlock?.hash) continue;
    node.attrs = {
      ...node.attrs,
      src: "",
      assetId: writerLocalImageAssetId(sourceBlock.hash),
      localStaged: true,
      contentHash: sourceBlock.hash,
      filename: sourceBlock.filename,
    };
  }
  setHeadingAnchors(document);
  return { document, images, pictures: [], skippedImages: skipped, profile };
};

const piece = (path, title, prepared) => ({ path, prepared: { ...prepared, title } });

const hostedPieces = async (articles, prefix, file, inbox) => Promise.all(articles.map(async (article) => piece(
  `${prefix}-${slug(String(article.id || article.title))}`,
  article.title,
  await settleSkippedImages({
    ...materializeBlocks(article.blocks),
    ...(article.movedFrom ? { movedFrom: [article.movedFrom] } : {}),
  }, file, inbox),
)));

const readInboxTree = async (inbox, root) => {
  const files = new Map();
  const walk = async (directory, folder) => {
    const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
      if (error?.code === "ENOENT") return [];
      throw error;
    });
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(join(directory, entry.name), path);
      else if (entry.isFile()) files.set(path, await readFile(join(inbox, path)));
    }
  };
  await walk(root ? join(inbox, root) : inbox, root);
  return files;
};

const gitBookRootOf = (file) => file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "";

const prepareGitBookPages = async (parsed, source, inbox, pathPrefix) => Promise.all(parsed.pages.map(async (page) => {
  const markdown = parseImportedMarkdown(page.markdown, { filename: page.file });
  if (!markdown.ok) throw new Error(markdown.error);
  const title = (page.title || markdown.title || "Untitled article").slice(0, 240);
  setHeadingAnchors(markdown.document);
  const images = new Map();
  const skippedImages = [];
  const visit = (node) => {
    if (node.type === "assetBlock") {
      const src = node.attrs?.src || "";
      if (isRemoteImageSrc(src)) {
        skippedImages.push({ src, alt: node.attrs.alt || "" });
        node.attrs = { ...node.attrs, src: "" };
      } else {
        const found = resolveExportImage(parsed.files, page.file, src);
        if (!found) throw new Error(`Image must be a file inside the GitBook export: ${src}`);
        if (imageExtension(found.bytes) === "bin") throw new Error(`Unrecognized image bytes: ${src}`);
        const hash = digest(found.bytes);
        images.set(hash, Buffer.from(found.bytes));
        node.attrs = {
          ...node.attrs,
          src: "",
          assetId: writerLocalImageAssetId(hash),
          localStaged: true,
          contentHash: hash,
          filename: found.filename,
          alt: node.attrs.alt || found.filename,
        };
      }
    }
    for (const child of node.content || []) visit(child);
  };
  visit(markdown.document);
  const stem = page.file.replace(/\.md$/iu, "").replace(/\/README$/iu, "").replaceAll("/", "-");
  return piece(
    `${pathPrefix}/gitbook-${slug(stem) || slug(title)}`,
    title,
    await settleSkippedImages({
      document: markdown.document,
      images,
      pictures: [],
      skippedImages,
      profile: "product",
      category: page.category || "",
      ...(page.movedFrom?.length ? { movedFrom: page.movedFrom } : {}),
    }, source, inbox),
  );
}));

const expandInboxFile = async (file, bytes, inbox, sourcePaths, pathPrefix) => {
  const base = basename(file);
  const extension = extname(file).toLowerCase();
  if (/^changelog\.(?:md|markdown)$/iu.test(base)) {
    const sections = splitChangelog(bytes.toString("utf8"));
    if (sections.length) {
      return sections.map((section) => {
        const parsed = parseImportedMarkdown(`# ${section.title}\n\n${section.body}`, { filename: file });
        if (!parsed.ok) throw new Error(parsed.error);
        setHeadingAnchors(parsed.document);
        return piece(`${pathPrefix}/changelog-${slug(section.title)}`, parsed.title || section.title, {
          document: parsed.document, images: new Map(), pictures: [], skippedImages: [], profile: "product",
        });
      });
    }
  }
  if (extension === ".zip") {
    let files;
    try {
      files = readZip(bytes);
    } catch (error) {
      throw new Error(error.message);
    }
    if (looksLikeGitBookFiles(files)) {
      const parsed = readGitBookExport(files);
      if (!parsed.ok) throw new Error(parsed.error);
      return prepareGitBookPages(parsed, file, inbox, pathPrefix);
    }
    const parsed = readConfluenceZip(bytes);
    if (!parsed.ok) throw new Error(parsed.error);
    return Promise.all(parsed.pages.map(async (page) => piece(
      `${pathPrefix}/confluence-${slug(page.title)}`,
      page.title,
      await settleSkippedImages(materializeBlocks(page.blocks), file, inbox),
    )));
  }
  if (/^SUMMARY\.md$/iu.test(base)) {
    const files = await readInboxTree(inbox, gitBookRootOf(file));
    const parsed = readGitBookExport(files);
    if (!parsed.ok) throw new Error(parsed.error);
    return prepareGitBookPages(parsed, file, inbox, pathPrefix);
  }
  if (/^openapi\.(?:json|ya?ml)$/iu.test(base)) {
    const parsed = readOpenApi(bytes.toString("utf8"));
    if (!parsed.ok) throw new Error(parsed.error);
    return Promise.all(parsed.articles.map(async (article) => piece(
      `${pathPrefix}/openapi-${slug(article.slug)}`,
      article.title,
      await settleSkippedImages(materializeBlocks(article.blocks, [], "reference"), file, inbox),
    )));
  }
  if (/^intercom-articles\.json$/iu.test(base) || (/^(?:articles|zendesk-articles)\.json$/iu.test(base) && looksLikeIntercomExport(bytes.toString("utf8")))) {
    const parsed = readIntercomExport(bytes.toString("utf8"));
    if (!parsed.ok) throw new Error(parsed.error);
    return hostedPieces(parsed.articles, `${pathPrefix}/intercom`, file, inbox);
  }
  if (/^helpscout-articles\.json$/iu.test(base) || (/^(?:articles|zendesk-articles)\.json$/iu.test(base) && looksLikeHelpScoutExport(bytes.toString("utf8")))) {
    const parsed = readHelpScoutExport(bytes.toString("utf8"));
    if (!parsed.ok) throw new Error(parsed.error);
    return hostedPieces(parsed.articles, `${pathPrefix}/helpscout`, file, inbox);
  }
  if (/^(?:articles|zendesk-articles)\.json$/iu.test(base)) {
    const parsed = readZendeskBackup(bytes.toString("utf8"));
    if (!parsed.ok) throw new Error(parsed.error);
    return Promise.all(parsed.articles.map(async (article) => piece(
      `${pathPrefix}/zendesk-${slug(String(article.id || article.title))}`,
      article.title,
      await settleSkippedImages(materializeBlocks(article.blocks), file, inbox),
    )));
  }
  const path = articlePathFor(file, pathPrefix);
  const prepared = extension === ".html"
    ? await prepareSavedHtml(file, bytes.toString("utf8"), inbox)
    : extension === ".docx"
      ? await prepareDocx(bytes)
      : extension === ".txt"
        ? prepareTicket(file, bytes.toString("utf8"))
        : await prepareMarkdown(file, bytes.toString("utf8"), inbox, sourcePaths);
  return [{ path, prepared: await settleSkippedImages(prepared, file, inbox) }];
};

const prepareTicket = (source, raw) => {
  const parsed = readTicketText(raw, basename(source));
  if (parsed.preamble) {
    parsed.document.content.unshift(textBlock(parsed.preamble));
  }
  setHeadingAnchors(parsed.document);
  return {
    document: parsed.document,
    title: parsed.title,
    images: new Map(),
    skippedImages: [],
    profile: "support",
    confidence: "work-in-progress",
    job: "troubleshooting",
  };
};

// The center articles that came from the inbox, with the file each one came from.
const readInboxArticles = async (center, catalog) => {
  const rows = new Map(catalog.articles.map((row) => [row?.id, row]));
  const names = await readdir(join(center, "articles")).catch((error) => {
    if (error?.code !== "ENOENT") throw error;
    return [];
  });
  const found = [];
  for (const name of names) {
    const id = /^([a-z0-9-]+)\.json$/u.exec(name)?.[1];
    if (!id) continue;
    let review;
    try {
      review = JSON.parse(await readText(join(center, "articles", name)));
    } catch {
      // The publisher reports a review file that cannot be read.
      continue;
    }
    const receipt = review?.inbox_source;
    if (typeof receipt?.file === "string" && review.article?.local_document_id === id) found.push({ id, row: rows.get(id), review, receipt });
  }
  return found;
};

// Empty settings make no difference to a reader, and the editor and intake do not always write the same ones.
const withoutEmptySettings = (value) => {
  if (Array.isArray(value)) return value.map(withoutEmptySettings);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutEmptySettings(item)])
    .filter(([, item]) => !["", null, undefined, false].includes(item)
      && !(typeof item === "object" && !Object.keys(item).length)));
};
const sameArticle = (left, right) => (
  canonicalJSONString(withoutEmptySettings(publicationContent(left)))
    === canonicalJSONString(withoutEmptySettings(publicationContent(right)))
);

// `keep` settles a conflict on one article: { id, copy: "inbox" | "center" }.
// `commit` is the commit the inbox came from. An article remembers it, so a later run can ask what changed since.
export const importMarkdownInbox = async ({
  center, inbox, category, pathPrefix, check = false, keep, commit, onConflict, onChange, onInputWrite,
}) => {
  const catalogPath = join(center, "catalog.json");
  const catalogText = await readText(catalogPath);
  const catalog = JSON.parse(catalogText);
  if (!Array.isArray(catalog?.articles)) throw new Error("The center must contain a catalog.json with an articles array.");
  const listed = (await listInboxFiles(inbox)).filter(({ kind }) => kind === "source").map((file) => file.path);
  const gitbookOwned = new Set();
  for (const summary of listed.filter((file) => /^SUMMARY\.md$/iu.test(basename(file)))) {
    const tree = await readInboxTree(inbox, gitBookRootOf(summary));
    for (const ownedFile of gitBookOwnedFiles(tree)) {
      if (ownedFile !== summary) gitbookOwned.add(ownedFile);
    }
  }
  const names = listed.filter((file) => !gitbookOwned.has(file));
  const sourcePaths = new Map(names.map((file) => [file, articlePathFor(file, pathPrefix)]));
  const owned = await readInboxArticles(center, catalog);
  // A link to a file that is gone keeps the address it had. The published page leads from there to where the article is.
  // One file, one article. A changelog or an export has many, and they are named by their titles.
  const isWhole = (file, path) => path === articlePathFor(file, pathPrefix);
  for (const { row, receipt } of owned) {
    if (!sourcePaths.has(receipt.file) && isWhole(receipt.file, row?.path)) sourcePaths.set(receipt.file, row.path);
    for (const { file, path } of receipt.movedFrom || []) if (!sourcePaths.has(file)) sourcePaths.set(file, path);
  }
  const planned = [];
  const articles = [];
  const issues = [];
  const units = [];
  for (const file of names) {
    try {
      const bytes = await readFile(join(inbox, file));
      const text = bytes.toString("utf8");
      const releaseVersion = releaseNoteVersion(text);
      const factsOnly = releaseNoteSkipsIntake(text);
      if (releaseVersion && (factsOnly || catalogOwnsReleaseNote(catalog, releaseVersion))) {
        const reason = !factsOnly
          ? "The release command already created this note."
          : "A facts-only release does not add this file as a center article.";
        articles.push({ file, status: "skipped", reason });
        continue;
      }
      units.push(...(await expandInboxFile(file, bytes, inbox, sourcePaths, pathPrefix)).map((item) => ({ file, bytes, ...item })));
    } catch (error) {
      issues.push({ file, reason: error.message });
    }
  }
  const changes = [];
  const fileReceipts = new Map();
  const counts = new Map();
  for (const unit of units) counts.set(unit.path, (counts.get(unit.path) || 0) + 1);
  const present = new Set(names);
  const gone = owned.filter(({ row, receipt }) => row && !present.has(receipt.file) && isWhole(receipt.file, row.path));
  const ownerOf = new Map(owned.map((article) => [article.receipt.file, article]));
  const moves = matchMovedFiles(
    gone.map(({ receipt, review }) => ({ file: receipt.file, title: review.article.title, document: review.document?.value })),
    units.filter(({ file, path }) => isWhole(file, path) && counts.get(path) === 1 && !ownerOf.has(file))
      .map(({ file, prepared }) => ({ file, title: prepared.title, document: prepared.document })),
  );
  const usedIds = new Set([...catalog.articles.map((row) => row?.id), ...owned.map(({ id }) => id)]);
  // A file keeps the article it made, also after a rename. An ID that a moved article took with it is not used again.
  const idFor = ({ file, path }, usual) => {
    if (!isWhole(file, path)) return usual;
    const owner = ownerOf.get(moves.get(file) ?? file);
    if (owner) return owner.id;
    if (!owned.some(({ id, receipt }) => id === usual && receipt.movedFrom?.length)) return usual;
    let number = 2;
    while (usedIds.has(`${usual}-${number}`)) number += 1;
    usedIds.add(`${usual}-${number}`);
    return `${usual}-${number}`;
  };
  for (const unit of units) {
    const { file, path, prepared, bytes } = unit;
    try {
      const stem = path.slice(pathPrefix.length + 1).replaceAll("/", "-");
      if (!stem || counts.get(path) > 1) throw new Error("The filename needs a unique article slug.");
      const id = idFor(unit, `inbox-${stem}`);
      const from = moves.get(file);
      const entries = catalog.articles.filter((row) => row?.id === id || String(row?.path || "").replace(/\/+$/u, "") === path);
      const row = entries[0];
      if (entries.length > 1 || (row && (row.id !== id || (row.path !== path && !from)))) {
        throw new Error(`The catalog already uses ${id} or ${path}.`);
      }
      const reviewPath = join(center, "articles", `${id}.json`);
      const reviewText = await readText(reviewPath);
      const previous = reviewText === null ? null : JSON.parse(reviewText);
      const receipt = previous?.inbox_source;
      if (receipt?.commit && receipt.file === file && !(Date.parse(fileReceipts.get(file)?.updated) > Date.parse(receipt.updated))) {
        fileReceipts.set(file, receipt);
      }
      if ((row && !previous) || (previous && (previous.article?.local_document_id !== id || receipt?.file !== (from ?? file)))) {
        throw new Error(`An existing article or catalog row already uses ${id}.`);
      }
      const { images, document, title } = prepared;
      const sourceCategory = prepared.category || "";
      const storedCategory = typeof row?.category === "string" && row.category.trim() ? row.category : category;
      const nextCategory = sourceCategory || storedCategory;
      const related = Array.isArray(prepared.related) ? prepared.related : [];
      const placedRow = (stamp) => {
        const next = { ...row, id, path, category: nextCategory, updated: stamp };
        if (prepared.job) next.job = prepared.job;
        else delete next.job;
        if (!Array.isArray(row?.movedFrom) && prepared.movedFrom?.length) next.movedFrom = prepared.movedFrom;
        return next;
      };
      const input = digest(JSON.stringify([
        bytes.toString("utf8"), document, Array.from(images.keys()), nextCategory, path,
        prepared.profile || "", prepared.job || "", prepared.movedFrom || [],
      ]));
      if (previous?.dismissed?.inbox?.[file] === input) {
        articles.push({ file, id, status: "dismissed", reason: "This inbox file was marked not relevant." });
        continue;
      }
      if (receipt?.input === input) {
        const recovered = !row || Date.parse(receipt.updated) > Date.parse(row.updated || 0);
        articles.push({
          file, id, status: recovered ? "recovered" : "unchanged",
          ...(prepared.skippedImages?.length ? { skippedImages: prepared.skippedImages } : {}),
        });
        planned.push({
          row: recovered ? placedRow(receipt.updated) : row,
          images,
          ...(commit && !receipt.commit ? { reviewPath, reviewText, review: { ...previous, inbox_source: { ...receipt, commit } } } : {}),
        });
        continue;
      }
      const profile = profileFields(prepared.profile, prepared.confidence);
      const support = profile.profile === "support";
      const metadata = { ...previous, ...profile };
      if (!support) delete metadata.confidence;
      if (related.length) metadata.related = related;
      else delete metadata.related;
      const notes = previous
        ? previous.notes
        : notesWithStartedBy(null, startedByNote({ source: "Inbox", filename: file }));
      const review = compileCenterReview({
        id, title, document, notes,
        publishable: previous?.publishable === true && (!support || profile.confidence === "validated"),
        metadata,
      });
      const updated = new Date().toISOString();
      const incoming = {
        id, path, category: nextCategory, title: review.article.title, document: review.document.value, related,
      };
      const movedFrom = [...(receipt?.movedFrom || []), ...(from ? [{ file: from, path: row.path }] : [])];
      const place = { file, ...(movedFrom.length ? { movedFrom } : {}) };
      const saved = previous && {
        id, path: from ? row.path : path, category: storedCategory, title: previous.article.title, document: previous.document?.value,
        related: previous.related,
      };
      if (saved && receipt.revision !== publicationRevision(saved) && !(keep?.id === id && keep.copy === "inbox")) {
        const same = sameArticle({ ...saved, path }, incoming);
        if (!same && !(keep?.id === id && keep.copy === "center")) {
          issues.push({ file, id, reason: EDITED_AFTER_IMPORT });
          onConflict?.({ file, id, center: saved, inbox: incoming });
          continue;
        }
        // The center copy stays, with its approval. Unless both copies agree, the next inbox edit is a conflict again.
        const { commit: _, ...source } = receipt;
        const kept = {
          ...previous,
          inbox_source: {
            ...source, ...place, input, ...(same ? { revision: publicationRevision({ ...saved, path }) } : {}), ...(commit ? { commit } : {}),
          },
        };
        planned.push({ row: row && !from ? row : placedRow(receipt.updated), reviewPath, reviewText, review: kept, images: new Map() });
        articles.push({ file, id, status: "kept", ...(from ? { from } : {}) });
        continue;
      }
      const revision = publicationRevision(incoming);
      review.inbox_source = { ...place, input, revision, updated, ...(commit ? { commit } : {}) };
      changes.push({ id, file, from, revision, isNew: !previous, since: receipt?.commit, pictures: prepared.pictures || [] });
      planned.push({
        row: placedRow(updated),
        reviewPath, reviewText, review, images,
      });
      articles.push({
        file, id, status: from ? "moved" : previous ? "updated" : "added", ...(from ? { from } : {}),
        ...(prepared.skippedImages?.length ? { skippedImages: prepared.skippedImages } : {}),
      });
    } catch (error) {
      issues.push({ file, reason: error.message });
    }
  }

  // A file can hold many articles. A new one was not in the file when Folio last read it.
  for (const change of changes) onChange?.(change.isNew ? { ...change, since: fileReceipts.get(change.file)?.commit } : change);
  // The page of a deleted file stays public until a person takes it down.
  const missing = owned.filter(({ row, review, receipt }) => row && review.publishable === true && !present.has(receipt.file)
    && ![...moves.values()].includes(receipt.file)).map(({ id, receipt }) => ({ file: receipt.file, id }));
  const noted = missing.length ? { missing } : {};
  if (check) return { applied: false, articles, issues, ...noted };
  // Settling one article leaves the rest of the inbox for the next run.
  if (keep) planned.splice(0, planned.length, ...planned.filter((item) => item.row.id === keep.id));
  if (!planned.length) return { applied: issues.length === 0, articles, issues, ...noted };
  for (const name of ["articles", "images"]) {
    const folder = join(center, name);
    await mkdir(folder, { recursive: true });
    if (!(await lstat(folder)).isDirectory()) throw new Error(`Use a regular center directory at ${folder}.`);
  }
  const rows = new Map(planned.map((item) => [item.row.id, item.row]));
  const write = async (path, contents, expected) => {
    await replaceCenterInput(path, contents, expected);
    onInputWrite?.(path, contents);
  };
  for (const item of planned) {
    for (const [hash, bytes] of item.images) {
      const target = join(center, "images", hash);
      const existing = await readFile(target).catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return null;
      });
      if (existing && digest(existing) !== hash) throw new Error(`Existing image fails its content hash: ${hash}`);
      if (!existing) await write(target, bytes, null);
    }
    if (item.review) await write(item.reviewPath, json(item.review), item.reviewText);
  }
  const next = catalog.articles.map((row) => {
    const replacement = rows.get(row?.id);
    rows.delete(row?.id);
    return replacement || row;
  }).concat([...rows.values()]);
  if (JSON.stringify(next) !== JSON.stringify(catalog.articles)) {
    await write(catalogPath, json({ ...catalog, articles: next }), catalogText);
  }
  return { applied: true, articles, issues, ...noted };
};

const FACT_LIST = "app-workflow.json";

const targetPath = async (path) => join(await resolveExistingParents(dirname(path)), basename(path));

export const readConfig = async (path) => {
  const config = JSON.parse(await readFile(path, "utf8"));
  const folder = dirname(resolve(path));
  for (const key of ["center", "inbox", "out"]) {
    if (typeof config?.[key] !== "string" || !config[key].trim()) throw new Error(`Set ${key} in the local workflow config.`);
  }
  const center = await realpath(resolve(folder, config.center));
  const inbox = await realpath(resolve(folder, config.inbox));
  const out = await targetPath(resolve(folder, config.out));
  const report = await targetPath(resolve(folder, config.report ?? "folio-run-report.json"));
  const directories = [center, inbox, out, ...Object.values(publishSitePaths(out))];
  if (directories.some((dir, index) => directories.some((other, otherIndex) => index !== otherIndex && contains(dir, other)))
      || directories.some((dir) => contains(dir, report))) {
    throw new Error("Choose separate paths for the inbox, center, output, and report, outside Folio's retained build and recovery paths.");
  }
  const pathPrefix = config.pathPrefix ?? "/guides";
  const category = config.category ?? "Guides";
  if (typeof pathPrefix !== "string" || !/^\/[A-Za-z0-9]+(?:[/-][A-Za-z0-9]+)*$/u.test(pathPrefix)
      || typeof category !== "string" || !category.trim()) {
    throw new Error("Use a root-relative pathPrefix such as /guides and a nonempty category.");
  }
  for (const key of ["requireApproval", "blockOnWarnings", "verifySite", "approveMergedChanges"]) {
    if (config[key] !== undefined && typeof config[key] !== "boolean") throw new Error(`${key} must be true or false.`);
  }
  if (config.patternReference !== undefined && !["report", "approve"].includes(config.patternReference)) {
    throw new Error('Set patternReference to "report" or "approve".');
  }
  const { facts } = config;
  if (facts !== undefined && facts !== false && (typeof facts !== "string" || !facts.trim())) {
    throw new Error("Set facts to the path of your fact list, or to false to leave it out of each run.");
  }
  return {
    center, inbox, out, report, pathPrefix,
    // The usual name is enough. A list that the config names has to be there.
    facts: facts === false ? null : resolve(folder, facts ?? FACT_LIST),
    factsRequired: typeof facts === "string",
    category: category.replace(/\s+/gu, " ").trim(),
    base: config.base,
    requireApproval: config.requireApproval ?? true,
    blockOnWarnings: config.blockOnWarnings ?? false,
    approveMergedChanges: config.approveMergedChanges ?? false,
    verifySite: config.patternReference === "approve" || config.verifySite === true,
    patternReference: config.patternReference,
  };
};

const decidePatternReference = async (config, reference) => {
  const id = PATTERN_REFERENCE_ID;
  const base = { id, rule: patternReferenceRule, sourceFingerprint: reference.sourceFingerprint };
  const { accepted } = await readCenterRevisions(config.center);
  const article = accepted.find((entry) => entry.id === id);
  const revision = article ? publicationRevision(article) : null;
  if (await readText(join(config.inbox, patternReferenceFile)) !== reference.contents) {
    return { ...base, revision, decision: "review-required", reason: "The inbox file differs from the generated reference." };
  }
  const { title, document } = await prepareMarkdown(patternReferenceFile, reference.contents, config.inbox, new Map());
  const generated = compileCenterReview({ id, title, document });
  const expectedRevision = publicationRevision({
    id, title: generated.article.title, document: generated.document.value,
    path: `${config.pathPrefix}/section-pattern-reference`, category: config.category,
  });
  if (revision !== expectedRevision || generated.review.blockers.length) {
    return { ...base, revision, decision: "review-required", reason: "The saved article or its placement differs from the eligible generated revision." };
  }
  if (!article.publishable && article.approvalPolicy?.rule === patternReferenceRule) {
    return { ...base, revision, decision: "review-required", reason: "The reference was unpublished and needs an explicit approval." };
  }
  const decision = article.publishable && article.approvedRevision === revision ? "already-approved" : "would-approve";
  return { ...base, revision, decision };
};

const withoutPictureFiles = (node) => {
  if (Array.isArray(node)) return node.map(withoutPictureFiles);
  if (!node || typeof node !== "object") return node;
  const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, withoutPictureFiles(value)]));
  if (node.type === "assetBlock") for (const key of ["contentHash", "assetId", "filename"]) delete copy.attrs?.[key];
  return copy;
};
const sameWords = (left, right) => canonicalJSONString(withoutPictureFiles(publicationContent(left)))
  === canonicalJSONString(withoutPictureFiles(publicationContent(right)));

// Approves an inbox change that a merged pull request already showed to someone. It needs an article with nothing else
// waiting, because approving it would approve that too.
const approveMergedChanges = async ({ config, before, changes, review, onInputWrite }) => {
  const isCurrent = (article) => article.publishable && article.approvedRevision === publicationRevision(article);
  const earlier = new Map(before.map((article) => [article.id, article]));
  const seen = new Set(before.filter(isCurrent).flatMap((article) => collectHashes(article.document)));
  const current = new Map((await readCenterRevisions(config.center)).accepted.map((article) => [article.id, article]));
  const report = { approved: [], waiting: [] };
  const decide = async (change) => {
    const article = current.get(change.id);
    const last = earlier.get(change.id);
    if (!article) return { reason: "Its catalog row or review file has a problem." };
    if (!change.isNew) {
      if (!last?.publishable) return { reason: "It is not published now, so a person decides." };
      if (!isCurrent(last)) return { reason: "An earlier change to it is still waiting." };
      if (!change.since) return { reason: "Folio does not know which commit was approved. It will from the next approval on." };
    }
    // The pull request showed the inbox. A picture or an edit added in the center was not in it.
    if (publicationRevision({ ...article, screenshots: [] }) !== change.revision
        || canonicalJSONString(article.screenshots) !== canonicalJSONString(last?.screenshots || [])) {
      return { reason: "It has a change that was made in the center." };
    }
    return review({ ...change, sameWords: !change.isNew && sameWords(article, last) }, seen);
  };
  for (const change of changes) {
    const { id } = change;
    // An edit elsewhere in the same file, or one that readers would not see, leaves the approval as it was.
    if (current.has(id) && isCurrent(current.get(id))) continue;
    try {
      const { policy, reason } = await decide(change);
      if (policy) {
        await approveLockedCenterArticle({
          root: config.center, id, expectedRevision: publicationRevision(current.get(id)), policy, onInputWrite,
        });
        report.approved.push({ id, pull: policy.pull, ...(policy.mergedBy ? { mergedBy: policy.mergedBy } : {}) });
      } else report.waiting.push({ id, reason });
    } catch (error) {
      report.waiting.push({ id, reason: error.message });
    }
  }
  return report;
};

const reviewQueueItem = (article) => {
  const { id, title, path, category, publishable, approvedRevision } = article;
  const revision = publicationRevision(article);
  const status = !publishable ? "draft"
    : approvedRevision === undefined ? "unapproved"
      : approvedRevision === revision ? "approved" : "stale-approval";
  return { id, title, path, category, revision, approvedRevision: approvedRevision ?? null, status };
};

// Compares the public pages with a fact list. `plan` is what a publish did, or what the next one would do.
const readFactStatus = async (config, source, plan, articles) => {
  const waiting = config.requireApproval ? ["draft", "unapproved", "stale-approval"] : ["draft", "stale-approval"];
  const needsApproval = new Set(articles.map(reviewQueueItem).filter(({ status }) => waiting.includes(status)).map(({ id }) => id));
  return appWorkflowStatus({ center: config.center, source, pages: await readPublishedArticles(config.out), needsApproval, plan });
};

// The checks each run makes, or null when there is nothing to check. A list that cannot be read is reported and does
// not take the site down with it.
const checkCenter = async (config, plan, { installed = false } = {}) => {
  const { accepted } = await readCenterRevisions(config.center);
  const checks = {};
  const hasFacts = config.facts && (config.factsRequired || await lstat(config.facts).then(() => true, () => false));
  if (hasFacts && plan.changes) {
    // What a run just published is no longer waiting to be published.
    const left = installed ? { ...plan, changes: { articles: { added: [], updated: [] } } } : plan;
    try {
      checks.facts = summarizeFacts(await readFactStatus(config, config.facts, left, accepted), config.facts);
    } catch (error) {
      checks.facts = {
        source: basename(config.facts),
        status: "failed",
        error: error?.code === "ENOENT" && error.path === config.facts ? "The config names this fact list, but it is not there." : error.message,
      };
    }
  }
  const pictures = findAgedPictures(accepted, localDate());
  if (pictures.length) checks.pictures = pictures;
  return Object.keys(checks).length ? checks : null;
};

const runConfiguredWorkflow = async (config, {
  intakeOnly = false, allowRemovals = false, commit, reviewMerged, onInputWrite,
} = {}) => {
  const previousReport = await readText(config.report);
  if (previousReport !== null && JSON.parse(previousReport)?.format !== REPORT_FORMAT) {
    throw new Error(`The report path already contains an unrelated file: ${config.report}`);
  }
  const report = { format: REPORT_FORMAT, status: "complete" };
  try {
    const reference = config.patternReference && await renderPatternReference();
    if (reference) {
      const path = join(config.inbox, patternReferenceFile);
      const previous = await readText(path);
      if (previous !== reference.contents && (previous === null || ownsPatternReference(previous))) {
        await replaceCenterInput(path, reference.contents, previous);
        onInputWrite?.(path, reference.contents);
      }
    }
    const useMerged = config.approveMergedChanges && reviewMerged && !intakeOnly;
    const before = useMerged ? (await readCenterRevisions(config.center)).accepted : null;
    const changes = [];
    report.intake = await importMarkdownInbox({
      ...config, onInputWrite, ...(useMerged ? { commit, onChange: (change) => changes.push(change) } : {}),
    });
    if (changes.length) report.merged = await approveMergedChanges({ config, before, changes, review: reviewMerged, onInputWrite });
    if (reference) {
      const assessment = await decidePatternReference(config, reference);
      report.patternReference = assessment;
      if (assessment.decision === "would-approve" && config.patternReference === "approve"
          && !report.intake.issues.some(({ file }) => file === patternReferenceFile) && !intakeOnly) {
        await approveLockedCenterArticle({
          root: config.center, id: assessment.id, expectedRevision: assessment.revision, onInputWrite,
          policy: { rule: assessment.rule, sourceFingerprint: assessment.sourceFingerprint },
        });
        assessment.decision = "approved";
      }
    }
    // A file that cannot be read in leaves its article as it was, so the other articles still go out.
    if (!intakeOnly) {
      const verifyStaged = config.verifySite ? (await import("./verify-staged-site.mjs")).verifyStagedSite : undefined;
      report.publish = await publishCenter({ ...config, allowRemovals, verifyStaged });
    }
    const checks = intakeOnly ? null : await checkCenter(config, report.publish, { installed: !report.publish.blockers.length });
    if (checks) report.checks = checks;
    if (intakeOnly ? report.intake.issues.length : report.publish.blockers.length) report.status = "blocked";
    else if (report.intake.issues.length || remainingSkippedImages(report.intake) || report.publish?.held.length || describeChecks(report.checks).length) report.status = "needs-attention";
  } catch (error) {
    report.status = "failed";
    report.error = error.message;
  }
  const reportText = json(report);
  if (reportText !== previousReport) {
    await mkdir(dirname(config.report), { recursive: true });
    await replaceCenterInput(config.report, reportText, previousReport);
  }
  return report;
};

// `base` is where the host serves the site. A base in the config wins.
export const runLocalWorkflow = async (configPath, { base, ...options } = {}) => {
  const config = await readConfig(configPath);
  config.base ??= base;
  return withLocalCenterLock(config.center, () => runConfiguredWorkflow(config, options));
};

const watchConfiguredWorkflow = async (configPath) => {
  const config = await readConfig(configPath);
  const path = resolve(configPath);
  const state = await targetPath(join(dirname(path), `${basename(path, extname(path))}.watch-state.json`));
  if (state === config.report || state === path
      || [config.center, config.inbox, config.out, ...Object.values(publishSitePaths(config.out))].some((folder) => contains(folder, state))) {
    throw new Error("The watcher state needs a path separate from the config, report, inbox, center, and output.");
  }
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    await watchLocalWorkflow({
      config,
      state,
      watchedSource: config.patternReference && patternReferenceSource,
      signal: shutdown.signal,
      run: (onInputWrite) => runConfiguredWorkflow(config, { onInputWrite }),
      onReport: (report) => process.stdout.write(JSON.stringify(report) + "\n"),
      onNotice: (text) => process.stderr.write(`${text}\n`),
    });
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
};

// The approved content of an article, or the reason it cannot be compared.
const readBaseline = async (center, article, { approvedRevision, revision }) => {
  if (article.approvedRevision === undefined) return { snapshot: null };
  try {
    const snapshot = await readApprovedSnapshot(center, approvedRevision);
    if (snapshot) return { snapshot };
    return approvedRevision === revision ? { snapshot: article } : { reason: "The earlier approval has no saved snapshot." };
  } catch (error) {
    return { reason: error.message };
  }
};

const describeReviewDiff = async (center, article, item) => {
  const { id, title, path, category, document, related } = article;
  const current = { id, title, path, category, document, ...(related?.length ? { related } : {}) };
  const { snapshot: approved, reason } = await readBaseline(center, article, item);
  const snapshot = approved === article ? current : approved;
  if (reason) return { baseline: "unavailable", reason, current, comparison: null };
  const before = snapshot || { title: "", document: { type: "doc", content: [] } };
  const comparison = compileRevisionComparison({
    baseline: { ...before, immutable: true, label: snapshot ? "Last approved revision" : "New article" },
    current,
    generatedFrom: { local_document_id: id, entry_mode: "scratch" },
  });
  const relatedList = (value) => (Array.isArray(value?.related) ? value.related : []);
  const placementChanges = ["path", "category"].filter((field) => before[field] !== current[field])
    .map((field) => ({ field, before: before[field] ?? null, after: current[field] }));
  if (JSON.stringify(relatedList(before)) !== JSON.stringify(relatedList(current))) {
    placementChanges.push({ field: "related", before: relatedList(before), after: relatedList(current) });
  }
  return {
    baseline: snapshot ? "approved" : "new",
    before: snapshot,
    current,
    placementChanges,
    comparison: { summary: comparison.summary, changes: comparison.changes },
  };
};

export const reviewLocalWorkflow = async (configPath, id) => {
  const config = await readConfig(configPath);
  const [center, intake, publish] = await Promise.all([
    readCenterRevisions(config.center),
    importMarkdownInbox({ ...config, check: true }),
    publishCenter({ ...config, check: true }).catch((error) => ({ blockers: [{ reason: error.message }] })),
  ]);
  const report = {
    format: "minimus-folio-local-review-queue.v1",
    items: center.accepted.map(reviewQueueItem).filter(({ status }) => status !== "approved"),
    inboxChanges: intake.articles.filter(({ status }) => status !== "unchanged"),
    skippedImages: intake.articles.filter((article) => article.skippedImages?.length).map(({ file, id, skippedImages }) => ({ file, id, skippedImages })),
    inboxIssues: intake.issues,
    inboxMissing: intake.missing || [],
    held: publish.held || [],
    catalogIssues: center.skipped,
    publishBlockers: publish.blockers,
    linkWarnings: publish.linkWarnings || [],
    omittedImages: publish.omittedImages || [],
  };
  const checks = await checkCenter(config, publish);
  if (checks) report.checks = checks;
  if (config.patternReference) {
    report.patternReference = await decidePatternReference(config, await renderPatternReference());
  }
  if (id !== undefined) {
    const article = center.accepted.find((entry) => entry.id === id);
    if (!article) throw new Error(`No consistent center article with id ${id}.`);
    const item = reviewQueueItem(article);
    report.selected = { ...item, diff: await describeReviewDiff(config.center, article, item) };
  }
  return report;
};

const REVIEW_STATUS = {
  draft: "Draft. Approving it also marks it for the public site.",
  unapproved: "Not approved yet.",
  "stale-approval": "Changed since it was approved.",
  approved: "Approved. Nothing is waiting.",
};
const sentence = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
const shellWord = (value) => (/^[\w./:@-]+$/u.test(value) ? value : `'${value.replaceAll("'", "'\\''")}'`);

const commandLine = (...args) => {
  const script = relative(process.cwd(), process.argv[1]);
  return `node ${[script.startsWith("..") ? process.argv[1] : script, ...args].map(shellWord).join(" ")}`;
};

export const describeReferences = ({ linkWarnings = [], omittedImages = [] }) => [
  ...linkWarnings.map(({ source, linkText, destination, reason }) => `${source.id}: "${linkText}" goes to ${destination}. ${sentence(reason)}`),
  ...omittedImages.map(({ id, reason }) => `${id}: a picture is left out. ${sentence(reason)}`),
];

export const describeSkippedImages = (articles = []) => articles.flatMap((article) => (
  (article.skippedImages || []).map((item) => {
    const src = typeof item === "string" ? item : item.src;
    const dropAs = typeof item === "object" && item?.dropAs ? item.dropAs : "";
    const who = article.id || article.file;
    return dropAs
      ? `${who}: a picture was left out. ${src}. Drop a local copy named ${dropAs} in the inbox.`
      : `${who}: a picture was left out. ${src}.`;
  })
));

const remainingSkippedImages = (intake) => (intake?.articles || []).some((article) => article.skippedImages?.length);

// What a person reads before approving one article: the changes since the last approval, or all of a new article.
const describeWaiting = async (config, article) => {
  const item = reviewQueueItem(article);
  const { snapshot, reason } = await readBaseline(config.center, article, item);
  return {
    id: article.id,
    title: article.title,
    status: item.status,
    summary: [REVIEW_STATUS[item.status], reason].filter(Boolean).join(" "),
    revision: item.revision.slice(0, SHORT_REVISION_LENGTH),
    isNew: !snapshot,
    lines: snapshot ? reviewChanges(snapshot, article).flatMap((lines) => ["", ...lines]).slice(1) : reviewText(article),
  };
};

// The articles a person can approve now. An empty search page and an unchecked support article cannot be published yet.
export const readWaitingArticles = async (config) => {
  const { accepted } = await readCenterRevisions(config.center);
  const waiting = accepted.filter((article) => reviewQueueItem(article).status !== "approved"
    && profileAllowsPublish(article.profile, article.confidence) && documentPlainText(article.document) !== SEARCH_DRAFT_STUB);
  return Promise.all(waiting.map((article) => describeWaiting(config, article)));
};

// The review as plain text. Without an article ID it shows what changed in each approved article and names the new ones.
export const shortLocalReview = async (configPath, id) => {
  const config = await readConfig(configPath);
  const [center, { inboxIssues, inboxMissing, held, publishBlockers, linkWarnings, omittedImages, checks, skippedImages }] = await Promise.all([
    readCenterRevisions(config.center),
    reviewLocalWorkflow(configPath),
  ]);
  if (id !== undefined && !center.accepted.some((article) => article.id === id)) {
    throw new Error(`No consistent center article with id ${id}.`);
  }
  const sections = [];
  for (const article of center.accepted) {
    if (id === undefined ? reviewQueueItem(article).status === "approved" : article.id !== id) continue;
    const { title, status, summary, revision, isNew, lines } = await describeWaiting(config, article);
    const whole = !isNew || id !== undefined;
    sections.push([
      title,
      article.id,
      summary,
      ...(whole && lines.length ? ["", ...lines] : []),
      ...(status === "approved" ? [] : ["", whole
        ? `Approve: ${commandLine("approve", configPath, article.id, "--revision", revision)}`
        : `Read all ${lines.length} lines: ${commandLine("review", configPath, article.id, "--short")}`]),
    ]);
  }
  // A blocker with an ID is an article shown above or a catalog row listed here already.
  const problems = [
    ...inboxIssues.map(({ file, id: conflict, reason }) => (
      `${file}: ${reason}${conflict ? ` ${commandLine("reconcile", configPath, conflict)}` : ""}`
    )),
    ...describeSkippedImages(skippedImages),
    ...inboxMissing.map(({ file, id: page }) => `${file} was deleted, but the page of ${page} is still public.`),
    ...held.flatMap(describeReferences),
    ...center.skipped.map((row) => `${row.id || row.path || "catalog.json"}: ${row.reason}`),
    ...publishBlockers.filter(({ id: blocked }) => blocked === undefined).map(({ reason }) => reason),
    ...(publishBlockers.length ? describeReferences({ linkWarnings, omittedImages }) : []),
    ...describeChecks(checks),
  ];
  if (id === undefined && problems.length) sections.push(["Other problems", ...problems]);
  return `${sections.length ? sections.map((lines) => lines.map(visible).join("\n")).join("\n\n---\n\n") : "Nothing is waiting for approval."}\n`;
};

// Shows both copies of an article that was edited in the inbox and in the center, or keeps the one that is named.
export const reconcileInboxArticle = async (configPath, id, copy) => {
  const config = await readConfig(configPath);
  return withLocalCenterLock(config.center, async () => {
    let conflict;
    await importMarkdownInbox({ ...config, check: true, onConflict: (found) => { if (found.id === id) conflict = found; } });
    if (!conflict) throw new Error(`${id} was not edited in both the inbox and the center.`);
    if (!copy) {
      return `${[
        conflict.center.title,
        id,
        `Edited in both places. A line that starts with - is in the center and one that starts with + is in ${conflict.file}.`,
        ...reviewChanges(conflict.center, conflict.inbox).flatMap((lines) => ["", ...lines]),
        "",
        `Keep the inbox copy: ${commandLine("reconcile", configPath, id, "--use", "inbox")}`,
        `Keep the center copy: ${commandLine("reconcile", configPath, id, "--use", "center")}`,
      ].map(visible).join("\n")}\n`;
    }
    const { articles } = await importMarkdownInbox({ ...config, keep: { id, copy } });
    if (!articles.some((article) => article.id === id && ["kept", "updated"].includes(article.status))) {
      throw new Error(`${id} changed while Folio was reading it. Compare the two copies again.`);
    }
    return { format: "minimus-folio-reconcile.v1", status: "complete", id, file: conflict.file, kept: copy };
  });
};

export const localWorkflowStatus = async (configPath, source) => {
  const config = await readConfig(configPath);
  const [center, intake, plan] = await Promise.all([
    readCenterRevisions(config.center),
    importMarkdownInbox({ ...config, check: true }),
    publishCenter({ ...config, check: true }),
  ]);
  const report = await readFactStatus(config, source, plan, center.accepted);
  return { ...report, publishBlockers: plan.blockers, held: plan.held, inboxIssues: intake.issues };
};

const isMain = import.meta.main ?? (process.argv[1]
  && import.meta.url === pathToFileURL(await realpath(process.argv[1]).catch(() => resolve(process.argv[1]))).href);
if (isMain) {
  try {
    const [command, config, argument, revisionFlag, expectedRevision, ...extra] = process.argv.slice(2);
    let report;
    if (config && ["intake", "run"].includes(command) && argument === undefined) {
      report = await runLocalWorkflow(config, { intakeOnly: command === "intake" });
    } else if (config && command === "run" && argument === "--allow-removals" && revisionFlag === undefined) {
      report = await runLocalWorkflow(config, { allowRemovals: true });
    } else if (config && command === "reconcile" && argument && (revisionFlag === undefined
        || (revisionFlag === "--use" && ["inbox", "center"].includes(expectedRevision) && !extra.length))) {
      const settled = await reconcileInboxArticle(config, argument, expectedRevision);
      if (typeof settled === "string") process.stdout.write(settled);
      else report = settled;
    } else if (config && command === "init" && (argument === undefined
        || (argument === "--title" && revisionFlag && expectedRevision === undefined))) {
      const { folder, created, kept, next } = await initHelpCenter({ folder: resolve(config), title: revisionFlag, workflow: true });
      process.stdout.write([
        `Help center in ${folder}`,
        ...created.map((file) => `Created ${file}`),
        ...kept.map((file) => `Kept ${file}`),
        "",
        ...next,
        "",
      ].join("\n"));
    } else if (config && command === "watch" && argument === undefined) {
      await watchConfiguredWorkflow(config);
    } else if (config && command === "rollback" && argument === undefined) {
      const { center, out } = await readConfig(config);
      report = await withLocalCenterLock(center, () => rollbackCenter({ out }));
    } else if (config && command === "generate-release" && argument && revisionFlag === undefined) {
      const settings = await readConfig(config);
      const generated = await withLocalCenterLock(settings.center, () => generateReleaseNotes({
        inbox: settings.inbox,
        center: settings.center,
        pathPrefix: settings.pathPrefix,
        category: settings.category,
        source: resolve(argument),
      }));
      report = { ...generated, articleId: `inbox-${slug(basename(generated.file, extname(generated.file)))}` };
    } else if (config && command === "check-workflow" && argument && revisionFlag === undefined) {
      const { center } = await readConfig(config);
      report = await checkAppWorkflow({ center, source: resolve(argument) });
    } else if (config && command === "status" && argument && revisionFlag === undefined) {
      report = await localWorkflowStatus(config, resolve(argument));
    } else if (config && command === "check-searches" && argument && revisionFlag === undefined) {
      const { center } = await readConfig(config);
      report = await checkSearchGaps({ center, source: resolve(argument) });
    } else if (config && command === "draft-searches" && argument && revisionFlag === undefined) {
      const settings = await readConfig(config);
      report = await withLocalCenterLock(settings.center, () => draftSearchGaps({
        center: settings.center,
        source: resolve(argument),
        pathPrefix: settings.pathPrefix,
        category: settings.category,
      }));
    } else if (config && command === "export-desk" && argument && revisionFlag === undefined) {
      const settings = await readConfig(config);
      report = await exportDeskArticles({ center: settings.center, out: resolve(argument) });
    } else if (config && command === "draft-issues" && argument && revisionFlag === "--version" && expectedRevision && !extra.length) {
      const settings = await readConfig(config);
      report = await withLocalCenterLock(settings.center, () => draftIssueExport({
        center: settings.center,
        inbox: settings.inbox,
        pathPrefix: settings.pathPrefix,
        category: settings.category,
        source: resolve(argument),
        version: expectedRevision,
      }));
    } else if (config && command === "draft-workflow" && argument && revisionFlag === "--version" && expectedRevision && !extra.length) {
      const settings = await readConfig(config);
      report = await withLocalCenterLock(settings.center, () => draftAppWorkflow({
        center: settings.center,
        inbox: settings.inbox,
        pathPrefix: settings.pathPrefix,
        category: settings.category,
        source: resolve(argument),
        version: expectedRevision,
      }));
    } else if (config && command === "review" && (argument === "--short" ? revisionFlag === undefined : revisionFlag === "--short") && expectedRevision === undefined) {
      process.stdout.write(await shortLocalReview(config, argument === "--short" ? undefined : argument));
    } else if (config && command === "review" && revisionFlag === undefined) {
      report = await reviewLocalWorkflow(config, argument);
    } else if (config && command === "approve" && argument && revisionFlag === "--revision" && expectedRevision && !extra.length) {
      const { center } = await readConfig(config);
      report = await approveCenterArticle({ center, id: argument, expectedRevision });
    } else {
      throw new Error("Use init <folder> [--title <title>], intake, run, watch, or rollback <config.json>, run <config.json> --allow-removals, review <config.json> [article-id] [--short], reconcile <config.json> <article-id> [--use inbox|center], approve <config.json> <article-id> --revision <revision-id>, generate-release <config.json> <source.json>, check-workflow <config.json> <workflow.json>, status <config.json> <workflow.json>, draft-workflow <config.json> <workflow.json> --version <version>, check-searches <config.json> <searches.json>, draft-searches <config.json> <searches.json>, draft-issues <config.json> <issues.json> --version <version>, or export-desk <config.json> <folder>.");
    }
    if (report) {
      process.stdout.write(json(report));
      if (report.status && !["complete", "current", "needs-attention"].includes(report.status)) process.exitCode = 1;
    }
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
