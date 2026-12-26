import { canonicalJSONString, compileArticlePackage, contentFingerprint } from "./article-package.js";
import { isCenterArticleId, upsertCenterArticle } from "./center-library.js";
import { isCustomDraftId } from "./draft-library.js";
import { profileAllowsPublish, profileFields } from "./article-profile.js";
import { parseImportedDraftJSON } from "./draft-portability.js";
import { persistableWriterDocumentJSON, writerLocalImageContentHash } from "./local-image-drop.js";
import {
  compileScreenshotSlot,
  parseScreenshotSlots,
  SCREENSHOT_SLOTS_PATH,
  serializeScreenshotSlots,
  upsertScreenshotSlot,
} from "./scripts/screenshot-slot.js";
import { compileLocalReviewData, normalizeReviewNotes, reviewPublishable, serializeLocalReviewJSON } from "./review-bundle.js";
import {
  applySharedSectionReplacement,
  findPatternInstance,
  mapPatternInstance,
  planSharedSectionReplacement,
  sharedSectionRecordFromInstance,
  sharedSectionSource,
  withSharedSectionSource,
} from "./shared-sections.js";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const CATALOG_PATH = "catalog.json";
const THEME_PATH = "theme.json";
const THEME_TEMP_PATH = "theme.json.tmp";
const THEME_COLOR = /^#[0-9A-Fa-f]{6}$/u;
const THEME_IMAGE_HASH = /^[a-f0-9]{64}$/u;
const THEME_KEYS = new Set(["version", "background", "text", "link", "font", "layout", "logo"]);
const articlePath = (id) => `articles/${id}.json`;
const imagePath = (hash) => `images/${hash}`;
const reviewTempPath = (id) => `articles/${id}.json.tmp`;
const CATALOG_TEMP_PATH = "catalog.json.tmp";

let pendingCenterWrite = Promise.resolve();

const withCenterWriteLock = (filesystem, write) => {
  if (filesystem.withWriteLock) return filesystem.withWriteLock(write);
  const result = pendingCenterWrite.then(write);
  pendingCenterWrite = result.catch(() => {});
  return result;
};

const replaceCenterFile = async (filesystem, path, tempPath, bytes) => {
  if (filesystem.replaceFile) return filesystem.replaceFile(path, bytes);
  await filesystem.writeFile(tempPath, bytes);
  await filesystem.rename(tempPath, path);
};

const asBytes = (value) => {
  if (typeof value === "string") return textEncoder.encode(value);
  if (value instanceof Uint8Array) return new Uint8Array(value);
  return new Uint8Array(value || []);
};

const sha256 = (bytes) => writerLocalImageContentHash(asBytes(bytes));

const decode = (bytes) => textDecoder.decode(asBytes(bytes));

const stampFrom = (now) => {
  const parsed = Date.parse(now || "");
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString();
};

const relativePath = (value) => String(value || "").replaceAll("\\", "/").replace(/^\/+/u, "");

const ROOT_RELATIVE_CENTER_PATH = /^\/[A-Za-z0-9]+(?:[/-][A-Za-z0-9]+)*$/u;

const normalizeCenterPath = (value) => {
  const path = String(value ?? "").trim().replace(/\/+$/u, "");
  return ROOT_RELATIVE_CENTER_PATH.test(path) ? path : "";
};

const centerPathsMatch = (existing, path) => {
  const normalized = normalizeCenterPath(existing);
  if (normalized) return normalized === path;
  return String(existing ?? "").trim() === path;
};

const cleanCenterCategory = (value) => String(value ?? "").replace(/\s+/gu, " ").trim().slice(0, 80);

const refusedAdd = (scratchId, error) => ({
  ok: false,
  wrote: false,
  openId: null,
  scratchId: String(scratchId || ""),
  error,
});

// Decides whether a scratch draft may join the center. It does not write.
export const decideAddToCenter = ({
  id,
  path,
  category,
  articles = [],
  scratchId,
} = {}) => {
  const scratch = String(scratchId || "");
  if (!isCustomDraftId(scratch)) {
    return { ok: false, scratchId: scratch, error: "Only a scratch draft can be added to the center." };
  }
  const centerId = String(id ?? "").trim();
  if (!isCenterArticleId(centerId)) {
    return {
      ok: false,
      scratchId: scratch,
      error: "Choose a center id made of lowercase letters, numbers, and hyphens. Sample guides, templates, and draft- ids stay out of the center.",
    };
  }
  const centerPath = normalizeCenterPath(path);
  if (!centerPath) {
    return { ok: false, scratchId: scratch, error: "Use a path that starts with /." };
  }
  const centerCategory = cleanCenterCategory(category);
  if (!centerCategory) {
    return { ok: false, scratchId: scratch, error: "Add a category before this draft joins the center." };
  }
  const rows = Array.isArray(articles) ? articles : [];
  if (rows.some((row) => row && String(row.id || "").trim() === centerId)) {
    return { ok: false, scratchId: scratch, error: "That center id is already in the folder." };
  }
  if (rows.some((row) => row && centerPathsMatch(row.path, centerPath))) {
    return { ok: false, scratchId: scratch, error: "That path is already used by another center article." };
  }
  return {
    ok: true,
    id: centerId,
    path: centerPath,
    category: centerCategory,
    openId: centerId,
    scratchId: scratch,
  };
};

const sniffContentType = (bytes) => {
  const view = asBytes(bytes);
  if (view.length >= 8 && view[0] === 0x89 && view[1] === 0x50 && view[2] === 0x4e && view[3] === 0x47) return "image/png";
  if (view.length >= 3 && view[0] === 0xff && view[1] === 0xd8 && view[2] === 0xff) return "image/jpeg";
  if (view.length >= 6 && view[0] === 0x47 && view[1] === 0x49 && view[2] === 0x46) return "image/gif";
  if (view.length >= 12 && view[0] === 0x52 && view[1] === 0x49 && view[2] === 0x46 && view[3] === 0x46) return "image/webp";
  return "application/octet-stream";
};

const filenameForHash = (document, hash) => {
  let filename = "";
  const visit = (node) => {
    if (filename || !node || typeof node !== "object") return;
    if (node.type === "assetBlock" && node.attrs?.contentHash === hash) {
      filename = String(node.attrs.title || node.attrs.filename || "");
    }
    for (const child of node.content || []) visit(child);
  };
  visit(document);
  return filename;
};

export const centerDocumentImageHashes = (document) => {
  const hashes = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    const hash = node.type === "assetBlock" ? String(node.attrs?.contentHash || "") : "";
    if (/^[a-f0-9]{64}$/u.test(hash) && !hashes.includes(hash)) hashes.push(hash);
    for (const child of node.content || []) visit(child);
  };
  visit(document);
  return hashes;
};

const contentProjection = ({ id, title, document, notes, publishable }) => ({
  id: String(id || ""),
  title: String(title || ""),
  document: document ? persistableWriterDocumentJSON(document) : null,
  notes: normalizeReviewNotes(notes),
  publishable: publishable === true,
});

export const reviewFingerprint = (parts) => contentFingerprint(contentProjection(parts));

const hashCatalogRow = (row) => sha256(canonicalJSONString(row));

// These match the publisher's built-in page. A missing theme file keeps this cream page.
export const CENTER_THEME_DEFAULTS = Object.freeze({
  background: "#f2ead3",
  text: "#323631",
  link: "#2f6567",
  font: "serif",
  layout: "stack",
  logo: "",
});

const THEME_LAYOUTS = new Set(["stack", "sidebar", "preview"]);

const themeLayout = (value) => (THEME_LAYOUTS.has(value) ? value : CENTER_THEME_DEFAULTS.layout);

const themeText = (value, fallback) => (typeof value === "string" ? value.trim() : fallback);

export const readCenterTheme = async (filesystem) => {
  const builtIn = (notes = []) => ({
    source: "default",
    values: { ...CENTER_THEME_DEFAULTS },
    notes,
  });
  if (!filesystem?.readFile) return builtIn();
  const bytes = await filesystem.readFile(THEME_PATH);
  if (!bytes || !asBytes(bytes).byteLength) return builtIn();
  let raw;
  try {
    raw = JSON.parse(decode(bytes));
  } catch {
    return builtIn(["theme.json is not valid JSON, so these are the built-in colors."]);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return builtIn(["theme.json must be a JSON object, so these are the built-in colors."]);
  }
  const notes = [];
  if (Object.keys(raw).some((key) => !THEME_KEYS.has(key))) {
    notes.push("Other theme settings are left out when you save.");
  }
  const colorValue = (label, value, fallback) => {
    if (typeof value !== "string" || !value.trim()) return fallback;
    const trimmed = value.trim();
    if (!THEME_COLOR.test(trimmed)) {
      notes.push(`${label} is not a six-digit hex color. Saving keeps ${fallback} unless you replace it.`);
    }
    return trimmed;
  };
  const font = raw.font === "sans" || raw.font === "serif" ? raw.font : CENTER_THEME_DEFAULTS.font;
  if (raw.font != null && raw.font !== "" && font !== raw.font) notes.push("Font stayed serif.");
  const layout = themeLayout(raw.layout);
  if (raw.layout != null && raw.layout !== "" && layout !== raw.layout) notes.push("Layout stayed stack.");
  return {
    source: "theme.json",
    values: {
      background: colorValue("Background", raw.background, CENTER_THEME_DEFAULTS.background),
      text: colorValue("Text", raw.text, CENTER_THEME_DEFAULTS.text),
      link: colorValue("Link", raw.link, CENTER_THEME_DEFAULTS.link),
      font,
      layout,
      logo: typeof raw.logo === "string" ? raw.logo.trim() : "",
    },
    notes,
  };
};

export const listCenterImageHashes = async (filesystem) => {
  if (!filesystem?.list) return [];
  let names = [];
  try {
    names = await filesystem.list("images");
  } catch {
    names = [];
  }
  return [...new Set((names || []).map((name) => String(name).toLowerCase()).filter((name) => THEME_IMAGE_HASH.test(name)))].sort();
};

const themeColorOrDefault = (label, value, fallback, notes) => {
  const trimmed = String(value ?? "").trim();
  if (THEME_COLOR.test(trimmed)) return trimmed;
  notes.push(`${label} was not a six-digit hex color, so it stayed ${fallback}.`);
  return fallback;
};

export const compileCenterTheme = ({ background, text, link, font, layout, logo, imageHashes } = {}) => {
  const notes = [];
  const nextFont = font === "sans" ? "sans" : "serif";
  if (font != null && font !== "" && font !== "sans" && font !== "serif") {
    notes.push("Font stayed serif.");
  }
  const nextLayout = themeLayout(layout);
  if (layout != null && layout !== "" && nextLayout !== layout) {
    notes.push("Layout stayed stack.");
  }
  let nextLogo = String(logo ?? "").trim().toLowerCase();
  if (!nextLogo) nextLogo = "";
  else if (!THEME_IMAGE_HASH.test(nextLogo)) {
    notes.push("Logo was left empty because it is not an image hash.");
    nextLogo = "";
  } else if (Array.isArray(imageHashes) && !imageHashes.includes(nextLogo)) {
    notes.push("Logo was left empty because that image is not in this folder.");
    nextLogo = "";
  }
  const theme = {
    version: 1,
    background: themeColorOrDefault("Background", background, CENTER_THEME_DEFAULTS.background, notes),
    text: themeColorOrDefault("Text", text, CENTER_THEME_DEFAULTS.text, notes),
    link: themeColorOrDefault("Link", link, CENTER_THEME_DEFAULTS.link, notes),
    font: nextFont,
    layout: nextLayout,
    logo: nextLogo,
  };
  return {
    theme,
    notes,
    bytes: textEncoder.encode(`${JSON.stringify(theme, null, 2)}\n`),
  };
};

export const centerThemeWritable = (filesystem) => (
  Boolean(filesystem)
  && filesystem.kind !== "picked-files"
  && typeof filesystem.writeFile === "function"
);

export const saveCenterTheme = async (input = {}) => {
  const filesystem = input.filesystem;
  const imageHashes = await listCenterImageHashes(filesystem);
  const compiled = compileCenterTheme({ ...input, imageHashes });
  if (!centerThemeWritable(filesystem)) {
    return {
      ok: false,
      wrote: false,
      ...compiled,
      error: "This center folder is read-only. Download theme.json and place it beside catalog.json.",
    };
  }
  try {
    await withCenterWriteLock(filesystem, () => replaceCenterFile(filesystem, THEME_PATH, THEME_TEMP_PATH, compiled.bytes));
  } catch {
    return { ok: false, wrote: false, ...compiled, error: "theme.json could not be saved." };
  }
  return { ok: true, wrote: true, ...compiled };
};

const memoryFilesystem = (files) => {
  const map = new Map();
  for (const file of files || []) {
    const path = relativePath(file?.path || file?.name);
    if (!path) continue;
    map.set(path, asBytes(file.bytes));
  }
  return {
    kind: "picked-files",
    async readFile(path) {
      const key = relativePath(path);
      return map.has(key) ? map.get(key) : null;
    },
    async writeFile() {
      throw new Error("Picked center files cannot be written back to the folder.");
    },
    async rename() {
      throw new Error("Picked center files cannot be written back to the folder.");
    },
    async list(directory) {
      const prefix = relativePath(directory);
      const base = prefix ? `${prefix}/` : "";
      const names = new Set();
      for (const path of map.keys()) {
        if (base && !path.startsWith(base)) continue;
        const rest = base ? path.slice(base.length) : path;
        const name = rest.split("/")[0];
        if (name) names.add(name);
      }
      return [...names];
    },
  };
};

const catalogFromBytes = (bytes) => {
  if (!bytes) return { ok: false, error: "The center folder has no catalog.json." };
  let catalog;
  try {
    catalog = JSON.parse(decode(bytes));
  } catch {
    return { ok: false, error: "catalog.json is not valid JSON." };
  }
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    return { ok: false, error: "catalog.json must be a JSON object." };
  }
  const articles = Array.isArray(catalog.articles) ? catalog.articles : [];
  return { ok: true, catalog, articles };
};

const readCatalogFile = async (filesystem) => catalogFromBytes(await filesystem.readFile(CATALOG_PATH));

const skipped = (id, reason, path = "") => ({ id: String(id || ""), path: String(path || ""), reason });

const searchGap = (raw) => {
  const gap = raw?.search_gap;
  const query = typeof gap?.query === "string" ? gap.query.replace(/\s+/gu, " ").trim() : "";
  if (!query || query.length > 120 || /[\u0000-\u001f\u007f]/u.test(query)) return null;
  return { query };
};

const centerReviewMetadata = (raw) => {
  const metadata = Object.fromEntries(
    ["approved_revision", "approval_policy", "inbox_source", "profile", "confidence", "release_notice", "related", "dismissed"].filter((key) => raw && Object.hasOwn(raw, key)).map((key) => [key, raw[key]]),
  );
  const gap = searchGap(raw);
  if (gap) metadata.search_gap = gap;
  return metadata;
};

const reviewMetadataFromBytes = (bytes) => {
  try {
    return centerReviewMetadata(JSON.parse(decode(bytes)));
  } catch {
    return {};
  }
};

export const compileCenterReview = ({ id, title, document, notes, publishable, metadata }) => {
  const articlePackage = compileArticlePackage({
    documentId: id,
    title: title || "",
    editorJSON: persistableWriterDocumentJSON(document) || { type: "doc", content: [{ type: "paragraph" }] },
    entryMode: id,
    breadcrumb: "Minimus Folio › Help Center",
    kicker: "Help Center",
    meta: "Draft",
    source: { kind: "center-article" },
  });
  const review = compileLocalReviewData(
    articlePackage,
    notes === undefined ? undefined : notes,
    publishable,
  );
  const savedMetadata = centerReviewMetadata(metadata);
  if (publishable === false) delete savedMetadata.approved_revision;
  return { ...review, ...savedMetadata };
};

const readReviewFile = async (filesystem, id) => {
  const bytes = await filesystem.readFile(articlePath(id));
  if (!bytes) return { ok: false, missing: true };
  const text = decode(bytes);
  let raw = null;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const imported = parseImportedDraftJSON(text, { maxBytes: Number.MAX_SAFE_INTEGER });
  if (!imported.ok) return { ok: false, missing: false, bytes, raw };
  return {
    ok: true,
    bytes,
    raw,
    imported,
    publishable: reviewPublishable(raw),
    reviewHash: await sha256(bytes),
  };
};

const hydrateImages = async (filesystem, document, imageStore) => {
  const images = [];
  for (const contentHash of centerDocumentImageHashes(document)) {
    let record = null;
    try {
      record = imageStore?.get ? await imageStore.get(contentHash) : null;
    } catch {
      record = null;
    }
    if (record?.bytes && asBytes(record.bytes).byteLength) {
      const bytes = asBytes(record.bytes);
      images.push({
        contentHash,
        bytes,
        contentType: record.contentType || sniffContentType(bytes),
        filename: record.filename || filenameForHash(document, contentHash) || "image",
      });
      continue;
    }
    const sidecar = await filesystem.readFile(imagePath(contentHash));
    if (!sidecar || !asBytes(sidecar).byteLength) continue;
    const bytes = asBytes(sidecar);
    images.push({
      contentHash,
      bytes,
      contentType: sniffContentType(bytes),
      filename: filenameForHash(document, contentHash) || "image",
    });
  }
  return images;
};

const stageImages = async (images) => {
  const staged = [];
  for (const image of images || []) {
    if (!image?.bytes) continue;
    const bytes = asBytes(image.bytes);
    const hash = await writerLocalImageContentHash(bytes);
    if (image.contentHash && image.contentHash !== hash) {
      return { ok: false, error: "Image bytes do not match the content hash." };
    }
    staged.push({
      hash,
      bytes,
      contentType: image.contentType || sniffContentType(bytes),
      filename: image.filename || "image",
    });
  }
  return { ok: true, staged };
};

const writeSidecars = async (filesystem, staged) => {
  for (const image of staged) {
    const path = imagePath(image.hash);
    const existing = await filesystem.readFile(path);
    if (existing && asBytes(existing).byteLength) continue;
    await filesystem.writeFile(path, image.bytes);
  }
};

export const readScreenshotSlots = async (filesystem) => {
  if (!filesystem?.readFile) return [];
  let bytes = null;
  try {
    bytes = await filesystem.readFile(SCREENSHOT_SLOTS_PATH);
  } catch {
    return [];
  }
  if (!bytes || !asBytes(bytes).byteLength) return [];
  return parseScreenshotSlots(decode(bytes)).slots;
};

const screenshotSlotWritable = (filesystem) => (
  Boolean(filesystem)
  && filesystem.kind !== "picked-files"
  && typeof filesystem.writeFile === "function"
);

// Records the slot and, when bytes are passed, the image hash under images/.
// It does not write the article, so new or changed bytes do not approve the revision.
// checked is the date a capture looked at the page. It is not part of the revision.
export const saveScreenshotSlot = async ({ filesystem, article, step, field, alt, hash, bytes, checked } = {}) => {
  if (!screenshotSlotWritable(filesystem)) {
    return { ok: false, wrote: false, error: "This center folder is read-only. The screenshot slot was not written." };
  }
  const compiled = compileScreenshotSlot({ article, step, field, alt, hash, checked });
  if (!compiled.ok) return { ok: false, wrote: false, error: compiled.error };
  try {
    return await withCenterWriteLock(filesystem, async () => {
      let slot = compiled.slot;
      if (bytes) {
        const view = asBytes(bytes);
        if (!view.byteLength) return { ok: false, wrote: false, error: "Image bytes are empty." };
        const measured = await sha256(view);
        if (slot.hash && slot.hash !== measured) {
          return { ok: false, wrote: false, error: "Image bytes do not match the content hash." };
        }
        const path = imagePath(measured);
        const existing = await filesystem.readFile(path);
        if (existing && asBytes(existing).byteLength) {
          if (await sha256(existing) !== measured) {
            return { ok: false, wrote: false, error: "Existing image fails its content hash." };
          }
        } else {
          await filesystem.writeFile(path, view);
        }
        slot = { ...slot, hash: measured };
      }
      const next = upsertScreenshotSlot(await readScreenshotSlots(filesystem), slot);
      await replaceCenterFile(
        filesystem,
        SCREENSHOT_SLOTS_PATH,
        "images/slots.json.tmp",
        textEncoder.encode(serializeScreenshotSlots(next)),
      );
      return { ok: true, wrote: true, slot };
    });
  } catch {
    return { ok: false, wrote: false, error: "The screenshot slot could not be saved." };
  }
};

export const loadCenterScreenshotFigures = async (filesystem) => {
  const slots = await readScreenshotSlots(filesystem);
  const figures = [];
  for (const slot of slots) {
    if (!slot.hash || !filesystem?.readFile) {
      figures.push({ ...slot });
      continue;
    }
    let bytes = null;
    try {
      bytes = await filesystem.readFile(imagePath(slot.hash));
    } catch {
      bytes = null;
    }
    const view = bytes ? asBytes(bytes) : null;
    if (!view?.byteLength || await sha256(view) !== slot.hash) {
      figures.push({ ...slot });
      continue;
    }
    figures.push({ ...slot, bytes: view, contentType: sniffContentType(view) });
  }
  return figures;
};

const articleImageAlts = (document) => {
  const alts = new Map();
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "assetBlock") {
      const hash = String(node.attrs?.contentHash || "");
      const alt = String(node.attrs?.alt || "").replace(/\s+/gu, " ").trim();
      if (/^[a-f0-9]{64}$/u.test(hash) && alt && !alts.has(hash)) alts.set(hash, alt);
    }
    for (const child of node.content || []) visit(child);
  };
  visit(document);
  return alts;
};

// Images already stored under images/, with alt text taken from an article that uses the hash.
export const readCenterGalleryImages = async (filesystem, articles = []) => {
  const alts = new Map();
  for (const article of articles || []) {
    for (const [hash, alt] of articleImageAlts(article?.document)) alts.set(hash, alts.get(hash) || alt);
  }
  const slots = await readScreenshotSlots(filesystem);
  for (const slot of slots) {
    if (slot.hash && slot.alt && !alts.has(slot.hash)) alts.set(slot.hash, slot.alt);
  }
  const hashes = await listCenterImageHashes(filesystem);
  const images = [];
  for (const hash of hashes) {
    let bytes = null;
    try {
      bytes = await filesystem.readFile(imagePath(hash));
    } catch {
      bytes = null;
    }
    const view = bytes ? asBytes(bytes) : null;
    if (!view?.byteLength || await sha256(view) !== hash) continue;
    images.push({
      hash,
      alt: alts.get(hash) || "",
      contentType: sniffContentType(view),
      bytes: view,
    });
  }
  return images;
};

// Writes one chosen image into images/ by hash. It does not change an article or its approval.
export const saveCenterGalleryImage = async ({ filesystem, bytes } = {}) => {
  if (!screenshotSlotWritable(filesystem)) {
    return { ok: false, wrote: false, error: "This center folder is read-only. The image stays in this browser." };
  }
  const view = asBytes(bytes);
  if (!view.byteLength) return { ok: false, wrote: false, error: "Image bytes are empty." };
  const hash = await sha256(view);
  const path = imagePath(hash);
  try {
    const existing = await filesystem.readFile(path);
    if (existing && asBytes(existing).byteLength) {
      if (await sha256(existing) !== hash) {
        return { ok: false, wrote: false, error: "Existing image fails its content hash." };
      }
      return { ok: true, wrote: false, hash };
    }
    await filesystem.writeFile(path, view);
  } catch {
    return { ok: false, wrote: false, error: "The image could not be saved in the center folder." };
  }
  return { ok: true, wrote: true, hash };
};

const catalogArticles = (catalog) => (Array.isArray(catalog?.articles) ? catalog.articles : []);

const replaceCatalogRow = (catalog, id, row) => {
  const articles = catalogArticles(catalog).map((item) => item);
  const index = articles.findIndex((item) => item && item.id === id);
  if (index >= 0) articles[index] = row;
  else articles.push(row);
  return { ...(catalog && typeof catalog === "object" && !Array.isArray(catalog) ? catalog : { version: 1 }), articles };
};

const confirmMessageFor = (title, id) =>
  `The folder copy of "${title || id}" differs from the copy in this browser. Load the folder copy, or keep the browser copy?`;

const openedArticle = async ({ port, id, row, review, browserCopy, imageStore }) => {
  const notes = review.imported.reviewNotes;
  const folderParts = {
    id,
    title: review.imported.title,
    document: review.imported.document,
    notes,
    publishable: review.publishable === true,
  };
  const needsConfirm = Boolean(browserCopy) && reviewFingerprint(folderParts) !== reviewFingerprint({
    id: browserCopy.id || id,
    title: browserCopy.title,
    document: browserCopy.document,
    notes: browserCopy.notes,
    publishable: browserCopy.publishable === true,
  });
  return {
    id,
    title: review.imported.title,
    document: review.imported.document,
    notes,
    publishable: review.publishable,
    metadata: centerReviewMetadata(review.raw),
    fingerprint: reviewFingerprint(folderParts),
    reviewHash: review.reviewHash,
    catalogRowHash: await hashCatalogRow(row),
    catalogRow: row,
    images: await hydrateImages(port, review.imported.document, imageStore),
    needsConfirm,
    confirmMessage: needsConfirm ? confirmMessageFor(review.imported.title, id) : "",
  };
};

// Reads one article again, because the folder and the browser copy can both have changed
// since the folder was opened.
export const readCenterArticle = async ({ filesystem, id, browserCopy = null, imageStore } = {}) => {
  const unread = { ok: false, error: "This article could not be read from the folder. Open the center folder again." };
  try {
    const catalogFile = await readCatalogFile(filesystem);
    const row = catalogFile.ok ? catalogFile.articles.find((item) => item && item.id === id) : null;
    if (!row) return unread;
    const review = await readReviewFile(filesystem, id);
    if (!review.ok || review.imported.documentId !== id) return unread;
    return { ok: true, article: await openedArticle({ port: filesystem, id, row, review, browserCopy, imageStore }) };
  } catch {
    return unread;
  }
};

export const openCenterFolder = async ({ filesystem, files, browserCopies = {}, imageStore } = {}) => {
  const port = filesystem || (files ? memoryFilesystem(files) : null);
  if (!port) return { ok: false, error: "Choose a center folder to open.", articles: [], skipped: [] };
  const catalogFile = await readCatalogFile(port);
  if (!catalogFile.ok) return { ok: false, error: catalogFile.error, articles: [], skipped: [] };

  const rows = catalogFile.articles.filter((row) => row && typeof row === "object" && !Array.isArray(row));
  const pathCounts = new Map();
  for (const row of rows) {
    const path = typeof row.path === "string" ? row.path : "";
    if (!path) continue;
    pathCounts.set(path, (pathCounts.get(path) || 0) + 1);
  }

  const skippedRows = [];
  const loaded = [];
  const catalogIds = new Set();

  for (const row of rows) {
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const path = typeof row.path === "string" ? row.path : "";
    if (!id) {
      skippedRows.push(skipped("(missing id)", "unreadable-review", path));
      continue;
    }
    catalogIds.add(id);
    if (path && pathCounts.get(path) > 1) {
      skippedRows.push(skipped(id, "duplicate-path", path));
      continue;
    }
    const review = await readReviewFile(port, id);
    if (review.missing) {
      skippedRows.push(skipped(id, "missing-review-file", path));
      continue;
    }
    if (!review.ok) {
      skippedRows.push(skipped(id, "unreadable-review", path));
      continue;
    }
    if (review.imported.documentId !== id) {
      skippedRows.push(skipped(id, "id-mismatch", path));
      continue;
    }
    loaded.push(await openedArticle({ port, id, row, review, browserCopy: browserCopies?.[id], imageStore }));
  }

  let names = [];
  try {
    names = await port.list("articles");
  } catch {
    names = [];
  }
  for (const name of names || []) {
    if (!String(name).endsWith(".json") || String(name).endsWith(".json.tmp")) continue;
    const id = String(name).slice(0, -".json".length);
    if (!id || catalogIds.has(id)) continue;
    skippedRows.push(skipped(id, "review-not-in-catalog", articlePath(id)));
  }

  return {
    ok: true,
    filesystem: port,
    catalog: catalogFile.catalog,
    articles: loaded,
    galleryImages: await readCenterGalleryImages(port, loaded),
    skipped: skippedRows,
  };
};

export const resolveCenterOpen = ({ article, browserCopy = null, choice, storage } = {}) => {
  if (!article) return { ok: false, error: "There is no center article to open." };
  const browserDocument = browserCopy?.document ?? null;
  const browserNotes = browserCopy?.notes ?? null;
  const browserTitle = browserCopy?.title || "";
  if (article.needsConfirm && choice !== "load-folder" && choice !== "keep-browser") {
    return {
      ok: true,
      needsConfirm: true,
      applied: null,
      id: article.id,
      title: browserTitle,
      document: browserDocument,
      notes: browserNotes,
      message: article.confirmMessage,
    };
  }
  if (choice === "keep-browser") {
    return {
      ok: true,
      needsConfirm: false,
      applied: "browser",
      id: article.id,
      title: browserTitle,
      document: browserDocument,
      notes: browserNotes,
    };
  }
  if (storage) {
    upsertCenterArticle(storage, {
      id: article.id,
      title: article.title || "",
      updatedAt: article.catalogRow?.updated || new Date().toISOString(),
    });
  }
  return {
    ok: true,
    needsConfirm: false,
    applied: "folder",
    id: article.id,
    title: article.title || "",
    document: article.document,
    notes: article.notes ?? null,
    publishable: article.publishable,
    reviewHash: article.reviewHash,
    catalogRowHash: article.catalogRowHash,
    catalogRow: article.catalogRow,
    images: article.images || [],
  };
};

const conflictResult = () => ({
  ok: false,
  conflict: true,
  wrote: false,
  choices: ["keep-browser", "load-folder"],
});

const loadFolderCopy = async (filesystem, id, imageStore) => {
  const review = await readReviewFile(filesystem, id);
  if (!review.ok) {
    return { ok: false, conflict: true, wrote: false, error: "The folder review file could not be read." };
  }
  const catalogFile = await readCatalogFile(filesystem);
  const row = catalogFile.ok ? catalogFile.articles.find((item) => item && item.id === id) : null;
  return {
    ok: true,
    conflict: true,
    wrote: false,
    applied: "folder",
    id,
    title: review.imported.title,
    document: review.imported.document,
    notes: review.imported.reviewNotes,
    publishable: review.publishable,
    metadata: centerReviewMetadata(review.raw),
    images: await hydrateImages(filesystem, review.imported.document, imageStore),
    reviewHash: review.reviewHash,
    catalogRowHash: row ? await hashCatalogRow(row) : "",
    catalogRow: row,
  };
};

const writeCenterArticle = async ({
  filesystem,
  id,
  title,
  document,
  notes,
  images = [],
  imageStore,
  expectedReviewHash,
  expectedCatalogRowHash,
  choice,
  now,
  publishable,
  catalogRow,
  profile,
  confidence,
} = {}) => {
  if (choice === "load-folder") return loadFolderCopy(filesystem, id, imageStore);
  const reviewOnDisk = await filesystem.readFile(articlePath(id));
  const catalogFile = await readCatalogFile(filesystem);
  const missingCatalog = catalogFile.error === "The center folder has no catalog.json.";
  if (!catalogFile.ok && (!missingCatalog || expectedCatalogRowHash)) {
    return { ok: false, wrote: false, conflict: false, error: catalogFile.error };
  }
  const currentReviewHash = reviewOnDisk ? await sha256(reviewOnDisk) : "";
  const diskRow = catalogFile.ok ? catalogFile.articles.find((item) => item && item.id === id) : null;
  const currentRowHash = diskRow ? await hashCatalogRow(diskRow) : "";
  const metadata = { ...reviewMetadataFromBytes(reviewOnDisk), ...profileFields(profile, confidence) };
  const nextPublishable = metadata.profile === "support" && !profileAllowsPublish(metadata.profile, metadata.confidence)
    ? false
    : publishable;
  const review = compileCenterReview({ id, title, document, notes, publishable: nextPublishable, metadata });
  const reviewBytes = textEncoder.encode(serializeLocalReviewJSON(review));
  const reviewHash = await sha256(reviewBytes);
  // A previous attempt may have replaced the review but failed to write the catalog.
  const conflict = currentRowHash !== expectedCatalogRowHash
    || (currentReviewHash !== expectedReviewHash && currentReviewHash !== reviewHash);

  if (conflict && choice !== "keep-browser") return conflictResult();

  const staged = await stageImages(images);
  if (!staged.ok) return { ok: false, wrote: false, conflict: false, error: staged.error };
  const referenced = centerDocumentImageHashes(document);
  if (referenced.some((hash) => !staged.staged.some((image) => image.hash === hash))) {
    return { ok: false, wrote: false, conflict: false, error: "An image in this article has no bytes to save." };
  }

  // Sidecars first, then the review file, then the catalog.
  await writeSidecars(filesystem, staged.staged);
  if (currentReviewHash !== reviewHash) {
    await replaceCenterFile(filesystem, articlePath(id), reviewTempPath(id), reviewBytes);
  }

  const stamp = stampFrom(now);
  const sourceRow = choice === "keep-browser" && catalogRow ? catalogRow : (diskRow || catalogRow || { id });
  const writtenRow = { ...sourceRow, id, updated: stamp };
  const nextCatalog = replaceCatalogRow(catalogFile.ok ? catalogFile.catalog : { version: 1, articles: [] }, id, writtenRow);
  const catalogBytes = textEncoder.encode(`${JSON.stringify(nextCatalog, null, 2)}\n`);
  await replaceCenterFile(filesystem, CATALOG_PATH, CATALOG_TEMP_PATH, catalogBytes);

  return {
    ok: true,
    wrote: true,
    conflict: false,
    applied: choice === "keep-browser" ? "browser" : undefined,
    id,
    review,
    metadata: centerReviewMetadata(review),
    reviewHash,
    catalogRowHash: await hashCatalogRow(writtenRow),
    catalogRow: writtenRow,
  };
};

export const saveCenterDismissal = async ({ filesystem, id, dismissed } = {}) => {
  if (!filesystem || filesystem.kind === "picked-files" || typeof filesystem.writeFile !== "function") {
    return { ok: false, error: "This center folder is read-only. The dismissal was not written." };
  }
  if (!id) return { ok: false, error: "Name the center article to dismiss." };
  return withCenterWriteLock(filesystem, async () => {
    const review = await readReviewFile(filesystem, id);
    if (!review.ok || !review.raw) return { ok: false, error: "The center article could not be read." };
    const raw = review.raw;
    if (dismissed && typeof dismissed === "object" && Object.keys(dismissed).length) raw.dismissed = dismissed;
    else delete raw.dismissed;
    const bytes = textEncoder.encode(`${JSON.stringify(raw, null, 2)}\n`);
    await replaceCenterFile(filesystem, articlePath(id), reviewTempPath(id), bytes);
    return { ok: true, reviewHash: await sha256(bytes), metadata: centerReviewMetadata(raw) };
  });
};

export const saveCenterArticle = async (input = {}) => {
  const { filesystem } = input;
  if (!filesystem || filesystem.kind === "picked-files") {
    return { ok: false, wrote: false, conflict: false, error: "This save cannot re-read the center folder." };
  }
  return withCenterWriteLock(filesystem, () => writeCenterArticle(input));
};

// The scratch library stays untouched. A successful add returns the center id to open
// and the scratch id of the pre-add copy.
const writeScratchDraftToCenter = async ({
  filesystem,
  scratchId,
  id,
  path,
  category,
  title,
  document,
  notes,
  images,
  imageStore,
  now,
  profile,
  confidence,
} = {}) => {
  const catalogFile = await readCatalogFile(filesystem);
  if (!catalogFile.ok && catalogFile.error !== "The center folder has no catalog.json.") {
    return refusedAdd(scratchId, catalogFile.error);
  }
  const articles = catalogFile.ok ? catalogFile.articles : [];
  const decision = decideAddToCenter({ id, path, category, articles, scratchId });
  if (!decision.ok) return refusedAdd(decision.scratchId, decision.error);

  const existingReview = await filesystem.readFile(articlePath(decision.id));
  const catalogHasRow = articles.some((row) => row && String(row.id || "").trim() === decision.id);
  if (existingReview && catalogHasRow) {
    return refusedAdd(decision.scratchId, "That center id is already in the folder.");
  }

  const saved = await writeCenterArticle({
    filesystem,
    id: decision.id,
    title,
    document,
    notes,
    images,
    imageStore,
    expectedReviewHash: existingReview ? await sha256(existingReview) : "",
    expectedCatalogRowHash: "",
    now,
    profile,
    confidence,
    catalogRow: { id: decision.id, path: decision.path, category: decision.category },
  });
  if (!saved.ok || !saved.wrote) {
    return {
      ...refusedAdd(decision.scratchId, saved.error || "This draft was not added to the center."),
      conflict: saved.conflict === true,
    };
  }
  return {
    ok: true,
    wrote: true,
    openId: decision.id,
    scratchId: decision.scratchId,
    reviewHash: saved.reviewHash,
    catalogRowHash: saved.catalogRowHash,
    catalogRow: saved.catalogRow,
  };
};

export const addScratchDraftToCenter = async (input = {}) => {
  const { filesystem, scratchId } = input;
  if (!filesystem || filesystem.kind === "picked-files") {
    return refusedAdd(scratchId, "Open the center folder before adding a draft to it.");
  }
  return withCenterWriteLock(filesystem, () => writeScratchDraftToCenter(input));
};

const downloadNames = (files, folderName) =>
  `Save these files into the ${folderName} folder, replacing ${files.map((file) => file.path).join(", ")}.`;

export const prepareCenterFolderDownload = async ({
  id,
  title,
  document,
  notes,
  images = [],
  folderName = "center",
  now,
  publishable,
  metadata,
  expectedReviewHash,
  pickedReviewBytes,
  pickedCatalogBytes,
  choice,
} = {}) => {
  let comparedReviewFile = false;
  if (pickedReviewBytes) {
    comparedReviewFile = true;
    const pickedHash = await sha256(pickedReviewBytes);
    if (expectedReviewHash && pickedHash !== expectedReviewHash && choice !== "keep-browser") {
      if (choice === "load-folder") {
        const imported = parseImportedDraftJSON(decode(pickedReviewBytes), { maxBytes: Number.MAX_SAFE_INTEGER });
        if (!imported.ok) {
          return { ok: false, wrote: false, conflict: true, comparedFolder: false, comparedReviewFile: true, error: imported.error, files: null };
        }
        return {
          ok: true,
          wrote: false,
          conflict: true,
          comparedFolder: false,
          comparedReviewFile: true,
          applied: "folder",
          files: null,
          id: imported.documentId,
          title: imported.title,
          document: imported.document,
          notes: imported.reviewNotes,
          publishable: imported.publishable,
          metadata: reviewMetadataFromBytes(pickedReviewBytes),
          reviewHash: pickedHash,
        };
      }
      return {
        ...conflictResult(),
        comparedFolder: false,
        comparedReviewFile: true,
        files: null,
      };
    }
  }

  const staged = await stageImages(images);
  if (!staged.ok) {
    return { ok: false, wrote: false, conflict: false, comparedFolder: false, comparedReviewFile, error: staged.error, files: null };
  }
  const originalMetadata = pickedReviewBytes ? reviewMetadataFromBytes(pickedReviewBytes) : metadata;
  const review = compileCenterReview({ id, title, document, notes, publishable, metadata: originalMetadata });
  const reviewBytes = textEncoder.encode(serializeLocalReviewJSON(review));
  const files = [
    ...staged.staged.map((image) => ({ path: imagePath(image.hash), bytes: image.bytes })),
    { path: articlePath(id), bytes: reviewBytes },
  ];
  if (pickedCatalogBytes) {
    const pickedCatalog = catalogFromBytes(pickedCatalogBytes);
    if (!pickedCatalog.ok) {
      return { ok: false, wrote: false, conflict: false, comparedFolder: false, comparedReviewFile, error: pickedCatalog.error, files: null };
    }
    const current = pickedCatalog.articles.find((item) => item && item.id === id) || { id };
    const writtenRow = { ...current, id, updated: stampFrom(now) };
    const nextCatalog = replaceCatalogRow(pickedCatalog.catalog, id, writtenRow);
    files.push({ path: CATALOG_PATH, bytes: textEncoder.encode(`${JSON.stringify(nextCatalog, null, 2)}\n`) });
  }
  return {
    ok: true,
    wrote: false,
    conflict: false,
    comparedFolder: false,
    comparedReviewFile,
    prompt: downloadNames(files, folderName || "center"),
    files,
    review,
  };
};

const SHARED_SECTION_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const sectionPath = (id) => `sections/${id}.json`;

const readSharedSectionFile = async (filesystem, id) => {
  const path = sectionPath(id);
  const bytes = filesystem ? await filesystem.readFile(path) : null;
  if (!bytes || !asBytes(bytes).byteLength) return { ok: false, missing: true, path };
  const view = asBytes(bytes);
  let record = null;
  try {
    record = JSON.parse(decode(view));
  } catch {
    return { ok: false, missing: false, path, error: "Shared section file is not valid JSON." };
  }
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { ok: false, missing: false, path, error: "Shared section file must be a JSON object." };
  }
  return { ok: true, missing: false, path, record, sourceHash: await sha256(view) };
};

// Writes sections/<id>.json from the instance already in the article, then stores
// that id and the file hash beside the instance's copy-on-insert provenance.
export const saveSharedSection = async ({ filesystem, document, instanceId, sharedId } = {}) => {
  if (!filesystem || filesystem.kind === "picked-files") {
    return { ok: false, wrote: false, error: "This save cannot write the center folder." };
  }
  const id = String(sharedId || "").trim();
  if (!SHARED_SECTION_ID.test(id)) {
    return { ok: false, wrote: false, error: "Choose a shared section id made of lowercase letters, numbers, and hyphens." };
  }
  const instance = findPatternInstance(document, instanceId);
  if (!instance?.attrs) return { ok: false, wrote: false, error: "That section instance is not in this article." };
  const record = sharedSectionRecordFromInstance(instance.attrs, id);
  const path = sectionPath(id);
  const bytes = textEncoder.encode(`${JSON.stringify(record, null, 2)}\n`);
  await filesystem.writeFile(path, bytes);
  const sourceHash = await sha256(bytes);
  const mapped = mapPatternInstance(document, instanceId, (attrs) => withSharedSectionSource(attrs, { id, sourceHash }));
  if (!mapped.found) return { ok: false, wrote: true, id, path, sourceHash, error: "That section instance is not in this article." };
  return { ok: true, wrote: true, id, path, sourceHash, document: mapped.document };
};

// Reads the shared record and offers replacement when its hash differs.
// The returned document is the one passed in, still unchanged.
export const inspectSharedSection = async ({ filesystem, document, instanceId } = {}) => {
  const instance = findPatternInstance(document, instanceId);
  if (!instance?.attrs) {
    return { ok: false, offer: false, document, error: "That section instance is not in this article." };
  }
  const source = sharedSectionSource(instance.attrs);
  const sharedId = source.sharedSectionId;
  if (!sharedId) return { ok: true, offer: false, document, message: "" };
  const file = await readSharedSectionFile(filesystem, sharedId);
  if (!file.ok) return { ok: true, offer: false, document, message: "", missing: file.missing === true };
  const plan = planSharedSectionReplacement({
    attrs: instance.attrs,
    record: file.record,
    sourceHash: file.sourceHash,
  });
  return {
    ok: true,
    offer: plan.offer === true,
    message: plan.message || "",
    document,
    sharedSectionId: sharedId,
    storedHash: plan.storedHash || source.sharedSourceHash,
    sourceHash: file.sourceHash,
  };
};

// Applies a shared record only when the writer accepts. Publish does not call this.
export const acceptSharedSectionReplacement = async ({ filesystem, document, instanceId } = {}) => {
  const instance = findPatternInstance(document, instanceId);
  if (!instance?.attrs) {
    return { ok: false, document, error: "That section instance is not in this article." };
  }
  const sharedId = sharedSectionSource(instance.attrs).sharedSectionId;
  if (!sharedId) return { ok: false, document, error: "This section is not a shared section." };
  const file = await readSharedSectionFile(filesystem, sharedId);
  if (!file.ok) {
    return {
      ok: false,
      document,
      error: file.missing ? "The shared section record is missing." : file.error,
    };
  }
  const applied = applySharedSectionReplacement(instance.attrs, {
    record: file.record,
    sourceHash: file.sourceHash,
  });
  if (!applied.ok) return { ok: false, document, error: "The shared section was not replaced." };
  const mapped = mapPatternInstance(document, instanceId, () => applied.attrs);
  return {
    ok: mapped.found,
    document: mapped.found ? mapped.document : document,
    sourceHash: file.sourceHash,
    sharedSectionId: sharedId,
  };
};

const missingFile = (error) => error?.name === "NotFoundError";

const directoryHandle = async (root, parts, { create }) => {
  let current = root;
  for (const name of parts) current = await current.getDirectoryHandle(name, { create });
  return current;
};

export const createFileSystemAccessPort = (rootHandle) => {
  if (!rootHandle) throw new Error("A center folder handle is required.");
  const locks = globalThis.navigator?.locks;
  const writeFile = async (path, bytes) => {
    const parts = relativePath(path).split("/").filter(Boolean);
    const name = parts.pop();
    const directory = await directoryHandle(rootHandle, parts, { create: true });
    const handle = await directory.getFileHandle(name, { create: true });
    // Closing the stream commits the replacement. User-picked handles may lack move().
    const writable = await handle.createWritable({ mode: "exclusive" });
    try {
      await writable.write(asBytes(bytes));
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
  };
  return {
    kind: "file-system-access",
    // Folder handles expose no stable path to use as a cross-tab lock name.
    withWriteLock: locks ? (write) => locks.request("minimus-folio:center-write", write) : undefined,
    async readFile(path) {
      const parts = relativePath(path).split("/").filter(Boolean);
      const name = parts.pop();
      if (!name) return null;
      try {
        const directory = await directoryHandle(rootHandle, parts, { create: false });
        const handle = await directory.getFileHandle(name);
        const file = await handle.getFile();
        return new Uint8Array(await file.arrayBuffer());
      } catch (error) {
        if (missingFile(error)) return null;
        throw error;
      }
    },
    writeFile,
    replaceFile: writeFile,
    async list(path) {
      try {
        const directory = await directoryHandle(rootHandle, relativePath(path).split("/").filter(Boolean), { create: false });
        const names = [];
        const iterator = typeof directory.entries === "function" ? directory.entries() : directory.values();
        for await (const entry of iterator) {
          const name = Array.isArray(entry) ? entry[0] : entry?.name;
          if (name) names.push(name);
        }
        return names;
      } catch (error) {
        if (missingFile(error)) return [];
        throw error;
      }
    },
  };
};
