import { canonicalJSONString, compileArticlePackage, contentFingerprint } from "./article-package.js";
import {
  THEME_DEFAULTS as SHARED_THEME_DEFAULTS,
  decodeTheme,
  encodeTheme,
  encodeThemeV1,
  resolveTheme,
  themeRepairLosses,
  themeWriteBlocked,
} from "./scripts/site-theme.js";
import { checkLogoPixels, inspectIconImage, inspectLogoImage, isCleanPng } from "./scripts/logo-image.js";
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
const THEME_IMAGE_HASH = /^[a-f0-9]{64}$/u;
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
export const CENTER_THEME_DEFAULTS = SHARED_THEME_DEFAULTS;

const decodeCenterTheme = (bytes, failed = false) => {
  const builtIn = (notes = [], extra = {}) => ({
    source: "default",
    values: { ...CENTER_THEME_DEFAULTS },
    notes,
    canApply: extra.canApply ?? true,
    status: extra.status ?? "absent",
    originalBytes: extra.originalBytes ?? null,
  });
  if (failed) {
    return builtIn(["theme.json could not be read, so these are the built-in colors."], {
      canApply: false,
      status: "unreadable",
    });
  }
  if (!bytes) return builtIn();
  const decoded = decodeTheme(bytes);
  const resolved = resolveTheme(decoded);
  if (decoded.status === "absent") return builtIn();
  if (decoded.status === "empty") {
    return builtIn([], { canApply: false, status: "empty", originalBytes: decoded.bytes });
  }
  if (decoded.status === "malformed" || decoded.status === "invalid" || decoded.status === "unreadable") {
    return builtIn(resolved.issues, {
      canApply: false,
      status: decoded.status,
      originalBytes: decoded.bytes,
    });
  }
  return {
    source: "theme.json",
    values: resolved.raw,
    notes: resolved.issues,
    canApply: resolved.canApply,
    status: resolved.status,
    originalBytes: decoded.bytes,
    effective: resolved.effective,
  };
};

export const decodeCenterThemeBytes = (bytes) => decodeCenterTheme(bytes);

export const readCenterTheme = async (filesystem) => {
  if (!filesystem?.readFile) return decodeCenterTheme(null);
  let bytes;
  try {
    bytes = await filesystem.readFile(THEME_PATH);
  } catch {
    return decodeCenterTheme(null, true);
  }
  return decodeCenterTheme(bytes);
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

export const compileCenterTheme = ({ background, text, link, font, layout, logo, showName, darkLogo, icon, version, imageHashes } = {}) => (
  encodeTheme({ background, text, link, font, layout, logo, showName, darkLogo, icon, version, imageHashes })
);

export const centerThemeWritable = (filesystem) => (
  Boolean(filesystem)
  && filesystem.kind !== "picked-files"
  && typeof filesystem.writeFile === "function"
);

// Browser folders are shared by every tab, so a theme write needs a lock that spans tabs.
export const centerThemeCoordinated = (filesystem) => (
  filesystem?.kind !== "file-system-access" || typeof filesystem.withWriteLock === "function"
);

export const THEME_COORDINATION_ERROR = "This browser cannot coordinate theme writes across tabs. Save a private draft or download theme.json instead.";

const themeBytesState = async (filesystem) => {
  if (!filesystem?.readFile) return { state: "absent", bytes: null, error: null };
  try {
    const bytes = await filesystem.readFile(THEME_PATH);
    if (bytes == null) return { state: "absent", bytes: null, error: null };
    const view = asBytes(bytes);
    return { state: view.byteLength ? "present" : "empty", bytes: view, error: null };
  } catch (error) {
    return { state: "unreadable", bytes: null, error };
  }
};

const sameThemeBytes = (left, right) => {
  if (left == null || right == null) return left == null && right == null;
  const a = asBytes(left);
  const b = asBytes(right);
  if (a.byteLength !== b.byteLength) return false;
  for (let index = 0; index < a.byteLength; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
};

const THEME_WRITE_LIMIT = 64 * 1024;
const THEME_COLOR = /^#[0-9A-Fa-f]{6}$/u;
const THEME_LAYOUTS = new Set(["stack", "sidebar", "preview"]);
const THEME_FIELDS = ["background", "text", "link", "font", "layout", "logo", "showName", "darkLogo", "icon", "version"];

const themeBaseline = async (current) => ({
  state: current.state,
  bytes: current.bytes ? new Uint8Array(current.bytes) : null,
  digest: current.bytes ? await sha256(current.bytes) : null,
  status: current.state,
});

// One read supplies both the decoded design and the exact bytes a later write is checked against.
export const readCenterThemeSnapshot = async (filesystem) => {
  const current = await themeBytesState(filesystem);
  const theme = decodeCenterTheme(current.bytes, current.state === "unreadable");
  const baseline = await themeBaseline(current);
  baseline.status = theme.status;
  if (current.bytes && current.bytes.byteLength > THEME_WRITE_LIMIT) {
    theme.canApply = false;
    theme.notes = [...theme.notes, "theme.json is larger than 64 KiB."];
  }
  const losses = current.bytes && theme.canApply ? themeRepairLosses(decodeTheme(current.bytes)) : [];
  return { theme, baseline, losses };
};

const baselineMatches = (expected, current) => {
  if (!expected || expected.state === "unreadable") return false;
  if (expected.state === "absent") return current.state === "absent";
  if (current.state === "absent" || current.state === "unreadable") return false;
  return sameThemeBytes(expected.bytes, current.bytes);
};

const requestedDesignError = (input, imageHashes) => {
  for (const [label, value] of [["Background", input.background], ["Text", input.text], ["Link", input.link]]) {
    if (!THEME_COLOR.test(String(value ?? "").trim())) {
      return `${label} must be a six-digit hex color. The center was left unchanged.`;
    }
  }
  if (input.font !== "sans" && input.font !== "serif") {
    return "Font must be serif or sans. The center was left unchanged.";
  }
  if (!THEME_LAYOUTS.has(input.layout)) {
    return "Layout must be stack, sidebar, or preview. The center was left unchanged.";
  }
  const checkHash = (value, missing, invalid) => {
    const hash = String(value ?? "").trim().toLowerCase();
    if (!hash) return "";
    if (!THEME_IMAGE_HASH.test(hash)) return invalid;
    if (!imageHashes.includes(hash)) return missing;
    return "";
  };
  return checkHash(input.logo, "The selected logo is missing from this center.", "The logo is not an image hash already in this center.")
    || checkHash(input.darkLogo, "The selected dark logo is missing from this center.", "The dark logo is not an image hash already in this center.")
    || checkHash(input.icon, "The selected icon is missing from this center.", "The icon is not an image hash already in this center.");
};

const classifyThemeBytes = (current, original, proposed) => {
  if (current.state === "unreadable") return "unreadable";
  if (current.state === "absent") return "absent";
  if (current.state === "empty") return "empty";
  if (original?.bytes && sameThemeBytes(current.bytes, original.bytes)) return "verified-original";
  if (proposed && sameThemeBytes(current.bytes, proposed)) return "verified-proposed";
  return "different";
};

const uncertainThemeMessage = (kind) => {
  if (kind === "verified-proposed") {
    return "The new theme.json is on disk and its bytes match, but the browser reported an error while closing the file. Check the folder before you publish.";
  }
  if (kind === "verified-original") {
    return "theme.json is unchanged. The write did not happen.";
  }
  if (kind === "absent") {
    return "theme.json is missing after the write. Inspect the folder and export the backup before changing it.";
  }
  if (kind === "empty") {
    return "theme.json is empty after the write. Inspect the folder and export the backup before changing it.";
  }
  if (kind === "unreadable") {
    return "theme.json could not be read after the write, so its contents are unknown. Inspect the folder and export the backup.";
  }
  return "theme.json now holds different bytes from both the previous and the proposed design. The current file was left as found. Export the backup and inspect the folder.";
};

const decodeBackupBytes = (value) => {
  if (value == null) return null;
  if (value instanceof Uint8Array) return value;
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (typeof value !== "string" || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/u.test(value)) return null;
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
};

const storageProblem = (error, fallback) => {
  const name = error?.name || "";
  if (name === "QuotaExceededError" || error?.code === "ENOSPC") return "There is not enough storage space for the logo.";
  if (name === "NotAllowedError" || name === "SecurityError" || error?.code === "EACCES" || error?.code === "EPERM") {
    return "Folio does not have permission to save the logo in this folder.";
  }
  return fallback;
};

const pendingBrandAsset = async (asset, expected, label, { icon = false } = {}) => {
  if (!asset) return { asset: null };
  const hash = String(asset.hash || "");
  const bytes = asset.bytes == null ? new Uint8Array() : asBytes(asset.bytes);
  if (!THEME_IMAGE_HASH.test(hash) || String(expected ?? "").trim().toLowerCase() !== hash) {
    return { error: `The chosen ${label} does not match the reviewed design. Review it again before applying.` };
  }
  const info = icon ? inspectIconImage(bytes, { strict: true }) : inspectLogoImage(bytes, { strict: true });
  if (!info.ok || !isCleanPng(bytes)) return { error: info.reason || `The chosen ${label} is not a cleaned PNG image.` };
  const pixels = await checkLogoPixels(bytes, info);
  if (!pixels.ok) return { error: pixels.reason };
  if (await sha256(bytes) !== hash) return { error: `The chosen ${label} does not match its image bytes.` };
  return { asset: { hash, bytes, label } };
};

// Images chosen from the device, already normalized, that are not yet part of the center.
const pendingLogoAsset = async (input) => {
  const pending = [];
  for (const [asset, expected, label, icon] of [
    [input.logoAsset, input.logo, "logo", false],
    [input.darkLogoAsset, input.darkLogo, "dark logo", false],
    [input.iconAsset, input.icon, "icon", true],
  ]) {
    const checked = await pendingBrandAsset(asset, expected, label, { icon });
    if (checked.error) return checked;
    if (checked.asset) pending.push(checked.asset);
  }
  const unique = [];
  for (const asset of pending) {
    const known = unique.find((item) => item.hash === asset.hash);
    if (known) {
      if (!sameThemeBytes(known.bytes, asset.bytes)) {
        return { error: "The chosen images do not match their image bytes." };
      }
      continue;
    }
    unique.push(asset);
  }
  return { assets: unique, asset: unique[0] || null };
};

const logoTarget = async (filesystem, asset) => {
  let existing;
  try {
    existing = await filesystem.readFile(imagePath(asset.hash));
  } catch (error) {
    return { error: storageProblem(error, "The logo's place in the center folder could not be read. The center was left unchanged.") };
  }
  if (existing == null) return { present: false };
  const view = asBytes(existing);
  if (!view.byteLength || !sameThemeBytes(view, asset.bytes)) {
    return { error: `images/${asset.hash} already holds different or empty bytes. Folio left that file and theme.json unchanged.` };
  }
  return { present: true };
};

const verifyLogoBytes = async (filesystem, logo, { keep = false, icon = false, label = "logo" } = {}) => {
  const hash = String(logo || "").trim().toLowerCase();
  if (!hash) return { ok: true };
  if (!THEME_IMAGE_HASH.test(hash)) return { ok: false, error: `The ${label} is not an image hash already in this center.` };
  let bytes = null;
  try {
    bytes = await filesystem.readFile(imagePath(hash));
  } catch {
    bytes = null;
  }
  if (!bytes || !asBytes(bytes).byteLength) {
    return { ok: false, error: `The selected ${label} is missing from this center.` };
  }
  if (await sha256(asBytes(bytes)) !== hash) {
    return { ok: false, error: `The selected ${label} does not match its image bytes.` };
  }
  const inspect = icon || label === "dark logo"
    ? (icon ? inspectIconImage(asBytes(bytes), { strict: true }) : inspectLogoImage(asBytes(bytes), { strict: true }))
    : inspectLogoImage(asBytes(bytes), { strict: !keep });
  const info = await checkLogoPixels(asBytes(bytes), inspect);
  if (!info.ok) return { ok: false, error: `This image cannot be used as a ${label}. ${info.reason}` };
  return { ok: true };
};

const assignedRoleChecks = (theme = {}) => [
  [theme.logo, false, "logo"],
  [theme.darkLogo, false, "dark logo"],
  [theme.icon, true, "icon"],
];

const verifyAssignedFiles = async (filesystem, theme, { kept } = {}) => {
  for (const [hash, icon, label] of assignedRoleChecks(theme)) {
    const key = String(hash || "").trim().toLowerCase();
    if (!key) continue;
    const keep = label === "logo" && Boolean(kept?.logo) && kept.logo === key;
    const check = await verifyLogoBytes(filesystem, key, { keep, icon, label });
    if (!check.ok) return check.error;
  }
  return "";
};

const refuseThemeWrite = (compiled, error, extra = {}) => ({
  ok: false,
  wrote: false,
  ...compiled,
  ...extra,
  error,
});

const themeWriteGuard = async (input) => {
  const { filesystem } = input;
  if (!centerThemeWritable(filesystem)) return "This center folder is read-only. The center was left unchanged.";
  if (typeof filesystem.canWrite === "function") {
    let allowed = false;
    try {
      allowed = await filesystem.canWrite();
    } catch {
      allowed = false;
    }
    if (!allowed) return "Folio no longer has permission to write to this folder. The center was left unchanged.";
  }
  if (typeof input.guard === "function") {
    try {
      return (await input.guard()) || "";
    } catch {
      return "This design session could not be verified. The center was left unchanged.";
    }
  }
  return "";
};

const storedBytesMatch = (stored, expected) => {
  if (expected == null) return stored == null;
  const bytes = decodeBackupBytes(stored);
  return Boolean(bytes) && sameThemeBytes(bytes, expected);
};

const writeLogoAsset = async (filesystem, asset) => {
  const path = imagePath(asset.hash);
  let written = false;
  let problem = "";
  try {
    const created = typeof filesystem.createFile === "function"
      ? await filesystem.createFile(path, asset.bytes)
      : (await filesystem.writeFile(path, asset.bytes), true);
    if (created === false) problem = `${path} appeared while the logo was being saved. Folio left that file unchanged.`;
    else written = true;
  } catch (error) {
    problem = storageProblem(error, "The logo could not be saved in the center folder.");
    written = (await filesystem.readFile(path).catch(() => null)) != null;
  }
  if (!problem) {
    const stored = await filesystem.readFile(path).catch(() => null);
    if (stored == null || !sameThemeBytes(stored, asset.bytes)) problem = "The saved logo file does not match the reviewed image.";
  }
  return { written, problem };
};

const leftoverNote = (written) => (
  written.length ? ` The image ${written.map((hash) => `images/${hash}`).join(", ")} stays in the folder for inspection or a later Apply.` : ""
);

const writeMissingAssets = async (filesystem, assets) => {
  const written = [];
  for (const asset of assets) {
    const target = await logoTarget(filesystem, asset);
    if (target.error) return { written, problem: target.error };
    if (target.present) continue;
    const result = await writeLogoAsset(filesystem, asset);
    if (result.written) written.push(asset.hash);
    if (result.problem) return { written, problem: result.problem };
  }
  return { written, problem: "" };
};

// Adds only missing image files that the unchanged theme.json already names. The caller holds the center write lock.
const repairLogoUnderLock = async ({ input, compiled, current, assets, recheck, staleError }) => {
  const { filesystem } = input;
  let again = "";
  try {
    again = await recheck();
  } catch {
    again = "The design could not be checked before writing. The center was left unchanged.";
  }
  if (again) return refuseThemeWrite(compiled, again);
  const guardError = await themeWriteGuard(input);
  if (guardError) return refuseThemeWrite(compiled, guardError);
  for (const asset of assets) {
    const target = await logoTarget(filesystem, asset);
    if (target.error) return refuseThemeWrite(compiled, target.error);
  }
  const digest = await sha256(current.bytes);
  const live = await themeBytesState(filesystem);
  if (!baselineMatches({ state: current.state, bytes: current.bytes }, live)) {
    return refuseThemeWrite(compiled, staleError, { stale: true, currentBytes: live.bytes });
  }
  const missing = [];
  for (const asset of assets) {
    const target = await logoTarget(filesystem, asset);
    if (target.error) return refuseThemeWrite(compiled, target.error);
    if (!target.present) missing.push(asset);
  }
  if (!missing.length) return { ok: true, wrote: false, unchanged: true, ...compiled, digest };
  let sessionError = "";
  try {
    sessionError = typeof input.beginCommit === "function" ? input.beginCommit() || "" : "";
  } catch {
    sessionError = "This design session could not be verified. The center was left unchanged.";
  }
  if (sessionError) return refuseThemeWrite(compiled, sessionError);
  const written = [];
  for (const asset of missing) {
    const target = await logoTarget(filesystem, asset);
    if (target.error) return refuseThemeWrite(compiled, target.error, written.length ? { assetWritten: written[0], assetsWritten: written, wrote: true } : {});
    if (target.present) continue;
    const result = await writeLogoAsset(filesystem, asset);
    if (result.written) written.push(asset.hash);
    const left = written.length ? { assetWritten: written[0], assetsWritten: written, wrote: true } : {};
    const note = leftoverNote(written);
    if (result.problem) return refuseThemeWrite(compiled, `${result.problem} theme.json was not changed.${note}`, left);
    const during = await themeBytesState(filesystem);
    if (!baselineMatches({ state: current.state, bytes: current.bytes }, during)) {
      return refuseThemeWrite(compiled, `theme.json changed while an image file was being added. Folio did not change theme.json.${note}`, {
        stale: true, currentBytes: during.bytes, ...left,
      });
    }
  }
  const left = written.length ? { assetWritten: written[0], assetsWritten: written, wrote: true } : {};
  const note = leftoverNote(written);
  const fileError = await verifyAssignedFiles(filesystem, compiled.theme, { kept: resolveTheme(decodeTheme(current.bytes)).effective });
  if (fileError) return refuseThemeWrite(compiled, `${fileError} theme.json was not changed.${note}`, left);
  const after = await themeBytesState(filesystem);
  if (!baselineMatches({ state: current.state, bytes: current.bytes }, after)) {
    return refuseThemeWrite(compiled, `theme.json changed while an image file was being added. Folio did not change theme.json.${note}`, {
      stale: true, currentBytes: after.bytes, ...left,
    });
  }
  return { ok: true, wrote: true, repaired: true, ...compiled, digest, assetWritten: written[0], assetsWritten: written };
};

// The one replacement path for Apply and recovery. The caller holds the center write lock.
const replaceThemeUnderLock = async ({ input, compiled, current, proposed, kind, sourceOperationId, recheck, backupError, staleError, assets = [] }) => {
  const { filesystem } = input;
  const operation = {
    operationId: crypto.randomUUID(),
    kind,
    centerId: input.centerId || null,
    sourceOperationId: sourceOperationId || null,
    state: current.state,
    bytes: current.bytes,
    digest: current.bytes ? await sha256(current.bytes) : null,
    proposedBytes: proposed,
    proposedDigest: await sha256(proposed),
  };
  try {
    const saved = await input.saveBackup(operation);
    if (!saved || saved.state !== operation.state || saved.digest !== operation.digest
      || !storedBytesMatch(saved.bytes, operation.bytes)
      || (saved.proposedBytes != null && !storedBytesMatch(saved.proposedBytes, proposed))
      || (input.requireProposal && (saved.operationId !== operation.operationId || saved.proposedBytes == null))) {
      return refuseThemeWrite(compiled, backupError);
    }
  } catch {
    return refuseThemeWrite(compiled, backupError);
  }
  const abandon = async () => {
    try {
      await input.abortBackup?.(operation);
    } catch {
      // An unmarked attempt whose bytes never reached disk is ignored when the next recovery point is chosen.
    }
  };
  // Costly checks run first. Only the live-file comparison and a synchronous session check remain before the writer opens.
  let again = "";
  try {
    again = recheck ? await recheck() : "";
  } catch {
    again = "The design could not be checked before writing. The center was left unchanged.";
  }
  if (again) {
    await abandon();
    return refuseThemeWrite(compiled, again);
  }
  const guardError = await themeWriteGuard(input);
  if (guardError) {
    await abandon();
    return refuseThemeWrite(compiled, guardError);
  }
  const writtenAssets = [];
  const beginCommit = () => {
    if (typeof input.beginCommit !== "function") return "";
    try {
      return input.beginCommit() || "";
    } catch {
      return "This design session could not be verified. The center was left unchanged.";
    }
  };
  const leftAsset = () => (writtenAssets.length ? { assetWritten: writtenAssets[0], assetsWritten: writtenAssets, wrote: true } : {});
  const assetNote = () => leftoverNote(writtenAssets);
  if (assets.length) {
    for (const asset of assets) {
      const target = await logoTarget(filesystem, asset);
      if (target.error) {
        await abandon();
        return refuseThemeWrite(compiled, target.error);
      }
    }
    const missing = [];
    for (const asset of assets) {
      const target = await logoTarget(filesystem, asset);
      if (target.error) {
        await abandon();
        return refuseThemeWrite(compiled, target.error);
      }
      if (!target.present) missing.push(asset);
    }
    if (missing.length) {
      const live = await themeBytesState(filesystem);
      if (!baselineMatches({ state: current.state, bytes: current.bytes }, live)) {
        await abandon();
        return refuseThemeWrite(compiled, staleError, { stale: true, currentBytes: live.bytes });
      }
      const sessionError = beginCommit();
      if (sessionError) {
        await abandon();
        return refuseThemeWrite(compiled, sessionError);
      }
      for (const asset of missing) {
        const again = await logoTarget(filesystem, asset);
        if (again.error) {
          await abandon();
          return refuseThemeWrite(compiled, `${again.error}${assetNote()}`, leftAsset());
        }
        if (again.present) continue;
        const result = await writeLogoAsset(filesystem, asset);
        if (result.written) writtenAssets.push(asset.hash);
        if (result.problem) {
          await abandon();
          return refuseThemeWrite(compiled, `${result.problem} theme.json was not changed.${assetNote()}`, leftAsset());
        }
        const afterImage = await themeBytesState(filesystem);
        if (!baselineMatches({ state: current.state, bytes: current.bytes }, afterImage)) {
          await abandon();
          return refuseThemeWrite(compiled, `${staleError}${assetNote()}`, {
            stale: true, currentBytes: afterImage.bytes, ...leftAsset(),
          });
        }
      }
    }
  }
  if (kind !== "recover") {
    const assigned = compiled.theme || resolveTheme(decodeTheme(proposed)).effective;
    const fileError = await verifyAssignedFiles(filesystem, assigned, { kept: current.bytes ? resolveTheme(decodeTheme(current.bytes)).effective : null });
    if (fileError) {
      await abandon();
      return refuseThemeWrite(compiled, `${fileError} theme.json was not changed.${assetNote()}`, leftAsset());
    }
  }
  const liveTheme = await themeBytesState(filesystem);
  if (!baselineMatches({ state: current.state, bytes: current.bytes }, liveTheme)) {
    await abandon();
    return refuseThemeWrite(compiled, `${staleError}${assetNote()}`, { stale: true, currentBytes: liveTheme.bytes, ...leftAsset() });
  }
  const lastGuard = await themeWriteGuard(input);
  if (lastGuard) {
    await abandon();
    return refuseThemeWrite(compiled, `${lastGuard}${assetNote()}`, leftAsset());
  }
  let failed = false;
  let refused = null;
  if (typeof filesystem.replaceFileIf === "function") {
    try {
      refused = await filesystem.replaceFileIf(THEME_PATH, proposed, {
        expected: current.state === "absent" ? null : current.bytes,
        beginCommit,
      });
    } catch {
      failed = true;
    }
  } else {
    const beforeWrite = await themeBytesState(filesystem);
    if (!baselineMatches({ state: current.state, bytes: current.bytes }, beforeWrite)) {
      refused = { stale: true, currentBytes: beforeWrite.bytes };
    } else {
      const sessionError = beginCommit();
      if (sessionError) refused = { error: sessionError };
      else {
        try {
          await replaceCenterFile(filesystem, THEME_PATH, THEME_TEMP_PATH, proposed);
        } catch {
          failed = true;
        }
      }
    }
  }
  if (refused) {
    await abandon();
    return refused.stale
      ? refuseThemeWrite(compiled, `${staleError}${assetNote()}`, { stale: true, currentBytes: refused.currentBytes, ...leftAsset() })
      : refuseThemeWrite(compiled, `${refused.error}${assetNote()}`, leftAsset());
  }
  const readback = await themeBytesState(filesystem);
  const outcome = readback.bytes && sameThemeBytes(readback.bytes, proposed)
    ? "verified-proposed"
    : classifyThemeBytes(readback, current, proposed);
  const backup = { ...operation, appliedDigest: operation.proposedDigest, appliedBytes: proposed };
  const finish = async (label) => {
    if (typeof input.finishBackup !== "function") return true;
    try {
      await input.finishBackup(operation, { appliedDigest: operation.proposedDigest, appliedBytes: proposed, outcome: label });
      return true;
    } catch {
      return false;
    }
  };
  if (!failed && outcome === "verified-proposed") {
    const receipt = await finish("verified");
    return { ok: true, wrote: true, ...compiled, digest: operation.proposedDigest, backup, receipt, operationId: operation.operationId, ...leftAsset() };
  }
  if (outcome === "verified-proposed") {
    const receipt = await finish("closed-with-error");
    return refuseThemeWrite(compiled, uncertainThemeMessage(outcome), {
      uncertain: true, outcome, currentBytes: readback.bytes, backup, receipt, wrote: true,
      digest: operation.proposedDigest, operationId: operation.operationId, ...leftAsset(),
    });
  }
  const untouched = outcome === "verified-original" || (current.state === "absent" && outcome === "absent");
  if (untouched) {
    await abandon();
    return refuseThemeWrite(compiled, `${uncertainThemeMessage("verified-original")}${assetNote()}`, {
      uncertain: false, outcome: "verified-original", currentBytes: readback.bytes, ...leftAsset(),
    });
  }
  return refuseThemeWrite(compiled, `${uncertainThemeMessage(outcome)}${assetNote()}`, {
    uncertain: true, outcome, currentBytes: readback.bytes, backup: operation, operationId: operation.operationId, wrote: true, ...leftAsset(),
  });
};

const sameThemeFields = (left, right) => ["background", "text", "link", "font", "layout", "logo", "darkLogo", "icon"].every((name) => String(left?.[name] ?? "") === String(right?.[name] ?? ""))
  && (left?.showName !== false) === (right?.showName !== false)
  && (left?.version === 2 ? 2 : 1) === (right?.version === 2 ? 2 : 1);

export const applyCenterDesign = async (input = {}) => {
  const filesystem = input.filesystem;
  const pending = await pendingLogoAsset(input);
  const assets = pending.assets || [];
  const asset = assets[0] || null;
  const withAsset = (hashes) => {
    const next = [...hashes];
    for (const item of assets) if (!next.includes(item.hash)) next.push(item.hash);
    return next;
  };
  const imageHashes = withAsset(await listCenterImageHashes(filesystem));
  const liveDesign = async () => {
    const state = await themeBytesState(filesystem);
    const kept = (resolved) => ({
      version: 2,
      showName: input.showName === false || input.showName === true ? input.showName : resolved?.effective?.showName !== false,
      darkLogo: input.darkLogo !== undefined ? input.darkLogo : (resolved?.effective?.darkLogo || ""),
      icon: input.icon !== undefined ? input.icon : (resolved?.effective?.icon || ""),
    });
    if (!state.bytes) {
      if (input.upgradeAccepted === true && input.version === 2) return kept(null);
      return { version: 1, showName: true, darkLogo: "", icon: "" };
    }
    const decoded = decodeTheme(state.bytes);
    if (decoded.status !== "v2") {
      if (input.upgradeAccepted === true && input.version === 2) return kept(null);
      return { version: 1, showName: true, darkLogo: "", icon: "" };
    }
    return kept(resolveTheme(decoded));
  };
  const live = await liveDesign();
  const compiled = compileCenterTheme({ ...input, version: live.version, showName: live.showName, darkLogo: live.darkLogo, icon: live.icon, imageHashes });
  if (!centerThemeWritable(filesystem)) {
    return refuseThemeWrite(compiled, "This center folder is read-only. Download theme.json and place it beside catalog.json.");
  }
  if (input.destinationVerified !== true) {
    return refuseThemeWrite(compiled, "This folder is not a verified writable center. Download the design instead of applying it.");
  }
  if (!centerThemeCoordinated(filesystem)) return refuseThemeWrite(compiled, THEME_COORDINATION_ERROR);
  if (!input.expected) {
    return refuseThemeWrite(compiled, "Review the design before applying it. The center was left unchanged.");
  }
  if (input.requireProposal && (!input.reviewedBytes || !input.reviewedDigest || !input.centerId || typeof input.guard !== "function")) {
    return refuseThemeWrite(compiled, "This review is incomplete. Review the design again. The center was left unchanged.");
  }
  if (pending.error) return refuseThemeWrite(compiled, pending.error);
  const approved = new Set([input.logoApproved, input.darkLogoApproved, input.iconApproved, ...(input.approvedAssets || [])].filter(Boolean));
  if (assets.some((item) => !approved.has(item.hash))) {
    const onlyLogo = assets.length === 1 && assets[0].hash === String(input.logo || "").trim().toLowerCase();
    return refuseThemeWrite(compiled, onlyLogo
      ? "Review the new logo file before applying it. The center was left unchanged."
      : "Review the new image files before applying them. The center was left unchanged.");
  }
  const requestedError = requestedDesignError({ ...input, darkLogo: live.darkLogo, icon: live.icon }, imageHashes);
  if (requestedError) return refuseThemeWrite(compiled, requestedError);
  if (input.requireBackup !== true || typeof input.saveBackup !== "function") {
    return refuseThemeWrite(compiled, "The previous theme could not be backed up, so the center was left unchanged.");
  }
  const expected = { state: input.expected.state, bytes: input.expected.bytes == null ? null : asBytes(input.expected.bytes) };
  const reviewedBytes = input.reviewedBytes ? asBytes(input.reviewedBytes) : null;
  return withCenterWriteLock(filesystem, async () => {
    const guardError = await themeWriteGuard(input);
    if (guardError) return refuseThemeWrite(compiled, guardError);
    const current = await themeBytesState(filesystem);
    if (current.state === "unreadable") {
      return refuseThemeWrite(compiled, "theme.json could not be read, so the original file was left unchanged.");
    }
    const staleError = "theme.json changed after this design was reviewed. The current file was left unchanged.";
    if (!baselineMatches(expected, current)) {
      return refuseThemeWrite(compiled, staleError, { stale: true, currentBytes: current.bytes });
    }
    if (current.bytes && current.bytes.byteLength > THEME_WRITE_LIMIT) {
      return refuseThemeWrite(compiled, "theme.json is larger than 64 KiB. Download the original file, repair it, then save again.", {
        originalBytes: current.bytes,
      });
    }
    const decoded = current.bytes ? decodeTheme(current.bytes) : null;
    if (decoded && themeWriteBlocked(decoded)) {
      return refuseThemeWrite(compiled, "theme.json could not be replaced. Download the original file, repair it, then save again.", {
        originalBytes: decoded.bytes,
      });
    }
    const kept = decoded ? resolveTheme(decoded).effective : CENTER_THEME_DEFAULTS;
    const pendingHashes = new Set(assets.map((item) => item.hash));
    const checkProposal = async () => {
      const hashes = withAsset(await listCenterImageHashes(filesystem));
      const error = requestedDesignError({ ...input, darkLogo: live.darkLogo, icon: live.icon }, hashes);
      if (error) return error;
      for (const item of assets) {
        const target = await logoTarget(filesystem, item);
        if (target.error) return target.error;
      }
      if (!pendingHashes.has(String(input.logo || "").trim().toLowerCase())) {
        const logoCheck = await verifyLogoBytes(filesystem, input.logo, { keep: Boolean(kept.logo) && kept.logo === compiled.theme.logo });
        if (!logoCheck.ok) return logoCheck.error;
      }
      if (!pendingHashes.has(String(live.darkLogo || "").trim().toLowerCase())) {
        const darkCheck = await verifyLogoBytes(filesystem, live.darkLogo, { keep: Boolean(kept.darkLogo) && kept.darkLogo === compiled.theme.darkLogo, label: "dark logo" });
        if (!darkCheck.ok) return darkCheck.error;
      }
      if (!pendingHashes.has(String(live.icon || "").trim().toLowerCase())) {
        const iconCheck = await verifyLogoBytes(filesystem, live.icon, { keep: Boolean(kept.icon) && kept.icon === compiled.theme.icon, icon: true, label: "icon" });
        if (!iconCheck.ok) return iconCheck.error;
      }
      const freshLive = await liveDesign();
      const fresh = compileCenterTheme({ ...input, version: freshLive.version, showName: freshLive.showName, darkLogo: freshLive.darkLogo, icon: freshLive.icon, imageHashes: hashes });
      if (!sameThemeBytes(fresh.bytes, compiled.bytes)) return "The design changed after review. Review it again before applying.";
      if (reviewedBytes && !sameThemeBytes(reviewedBytes, compiled.bytes)) return "The design changed after review. Review it again before applying.";
      if (input.reviewedDigest && await sha256(compiled.bytes) !== input.reviewedDigest) return "The design changed after review. Review it again before applying.";
      return "";
    };
    const proposalError = await checkProposal();
    if (proposalError) return refuseThemeWrite(compiled, proposalError);
    const original = decoded ? resolveTheme(decoded).effective : CENTER_THEME_DEFAULTS;
    const losses = decoded ? themeRepairLosses(decoded) : [];
    if ((current.bytes && sameThemeBytes(current.bytes, compiled.bytes))
      || (sameThemeFields(original, compiled.theme) && input.repairAccepted !== true)) {
      if (assets.length && current.bytes) {
        let missing = false;
        for (const item of assets) {
          const target = await logoTarget(filesystem, item);
          if (target.error) return refuseThemeWrite(compiled, target.error);
          if (!target.present) missing = true;
        }
        if (missing) return repairLogoUnderLock({ input, compiled, current, assets, recheck: checkProposal, staleError });
      }
      return { ok: true, wrote: false, unchanged: true, ...compiled, digest: current.bytes ? await sha256(current.bytes) : null };
    }
    if (losses.length && input.repairAccepted !== true) {
      return refuseThemeWrite(compiled, "This save would leave out or replace settings in theme.json. Review those losses first.", {
        repairRequired: true, losses,
      });
    }
    return replaceThemeUnderLock({
      input, compiled, current, proposed: compiled.bytes, kind: "apply", recheck: checkProposal, assets,
      backupError: "The previous theme could not be backed up, so the center was left unchanged.",
      staleError,
    });
  });
};

export const recoverCenterDesign = async (input = {}) => {
  const filesystem = input.filesystem;
  const compiled = { theme: null, notes: [], bytes: null };
  if (!centerThemeWritable(filesystem)) {
    return refuseThemeWrite(compiled, "This center folder is read-only. Download the backup instead.");
  }
  if (input.destinationVerified !== true) {
    return refuseThemeWrite(compiled, "This folder is not a verified writable center. Download the backup instead.");
  }
  if (!centerThemeCoordinated(filesystem)) return refuseThemeWrite(compiled, THEME_COORDINATION_ERROR);
  if (input.requireBackup !== true || typeof input.saveBackup !== "function") {
    return refuseThemeWrite(compiled, "The current theme could not be backed up, so recovery stopped.");
  }
  if (input.requireProposal && (!input.operationId || typeof input.readOperation !== "function" || typeof input.guard !== "function")) {
    return refuseThemeWrite(compiled, "No recovery point was chosen. The current file was left unchanged.");
  }
  return withCenterWriteLock(filesystem, async () => {
    const guardError = await themeWriteGuard(input);
    if (guardError) return refuseThemeWrite(compiled, guardError);
    const backup = input.readOperation ? await input.readOperation(input.operationId) : input.backup;
    if (!backup || backup.version !== 1 || !input.centerId || backup.centerId !== input.centerId) {
      return refuseThemeWrite(compiled, "The stored backup does not belong to this center. The current file was left unchanged.");
    }
    if (input.validateOperation) {
      const checked = await input.validateOperation(backup);
      if (!checked?.ok) return refuseThemeWrite(compiled, `${checked?.error || "The stored backup could not be read."} The current file was left unchanged.`);
    }
    if (input.operationId && backup.operationId !== input.operationId) {
      return refuseThemeWrite(compiled, "The stored backup is a different operation. The current file was left unchanged.");
    }
    if (backup.aborted) {
      return refuseThemeWrite(compiled, "That design change never reached the folder. The current file was left unchanged.");
    }
    if (backup.state === "absent") {
      return refuseThemeWrite(compiled, "The previous design was absent. Restore it by removing theme.json in a copy after pausing writers.");
    }
    const bytes = decodeBackupBytes(backup.bytes);
    if (!bytes || !bytes.byteLength) {
      return refuseThemeWrite(compiled, "The previous theme backup could not be read. The current file was left unchanged.");
    }
    const digest = await sha256(bytes);
    if (!backup.digest || digest !== backup.digest) {
      return refuseThemeWrite(compiled, "The previous theme backup does not match its digest. The current file was left unchanged.");
    }
    const decoded = decodeTheme(bytes);
    if (themeWriteBlocked(decoded) || bytes.byteLength > THEME_WRITE_LIMIT) {
      return refuseThemeWrite(compiled, "The previous theme backup is not a supported v1 design. The current file was left unchanged.");
    }
    const appliedDigest = backup.proposedDigest || backup.appliedDigest;
    const appliedBytes = decodeBackupBytes(backup.proposedBytes ?? backup.appliedBytes);
    if (!appliedDigest || !appliedBytes || await sha256(appliedBytes) !== appliedDigest) {
      return refuseThemeWrite(compiled, "The last applied design could not be verified. The current file was left unchanged.");
    }
    if (backup.receipt && backup.receipt.appliedDigest !== appliedDigest) {
      return refuseThemeWrite(compiled, "The last applied design could not be verified. The current file was left unchanged.");
    }
    const current = await themeBytesState(filesystem);
    const staleError = "theme.json changed after the last verified Apply. The current file was left unchanged.";
    if (current.state !== "present" || !sameThemeBytes(current.bytes, appliedBytes)) {
      return refuseThemeWrite(compiled, staleError, { stale: true, currentBytes: current.bytes });
    }
    const stillCurrent = async () => {
      if (input.readOperation) {
        const latestRecord = await input.readOperation(input.operationId);
        if (!latestRecord || latestRecord.aborted || latestRecord.digest !== backup.digest || latestRecord.centerId !== backup.centerId
          || !storedBytesMatch(latestRecord.bytes, bytes) || !storedBytesMatch(latestRecord.proposedBytes ?? latestRecord.appliedBytes, appliedBytes)) {
          return "The stored backup changed before recovery. The current file was left unchanged.";
        }
      }
      if (!input.currentOperation) return "";
      const latest = await input.currentOperation(await themeBaseline(current));
      return latest?.operationId === backup.operationId
        ? ""
        : "Another design change was saved after this recovery point. The current file was left unchanged.";
    };
    const newer = await stillCurrent();
    if (newer) return refuseThemeWrite(compiled, newer, { stale: true, currentBytes: current.bytes });
    const result = await replaceThemeUnderLock({
      input, compiled: { ...compiled, bytes }, current, proposed: bytes, kind: "recover",
      sourceOperationId: backup.operationId || null, recheck: stillCurrent,
      backupError: "The current theme could not be backed up, so recovery stopped.",
      staleError,
    });
    return result.ok ? { ...result, digest, bytes } : result;
  });
};

export const saveCenterTheme = async (input = {}) => applyCenterDesign(input);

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

// Reads one logo file from the folder now and checks its bytes against its name.
export const readCenterLogo = async (filesystem, hash) => {
  if (!THEME_IMAGE_HASH.test(hash || "")) return { state: "missing" };
  let bytes;
  try {
    bytes = await filesystem.readFile(imagePath(hash));
  } catch {
    return { state: "unreadable" };
  }
  if (bytes == null) return { state: "missing" };
  const view = asBytes(bytes);
  if (!view.byteLength || await sha256(view) !== hash) return { state: "mismatch" };
  const pixels = await checkLogoPixels(view);
  return { state: "present", image: { hash, bytes: view, contentType: sniffContentType(view), problem: pixels.ok ? "" : pixels.reason } };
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
    await commit(handle, bytes);
  };
  const commit = async (handle, bytes) => {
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
  // Compares the live bytes on the same handle it writes, then opens the writer with no other await between.
  const replaceFileIf = async (path, bytes, { expected, beginCommit }) => {
    const parts = relativePath(path).split("/").filter(Boolean);
    const name = parts.pop();
    const directory = await directoryHandle(rootHandle, parts, { create: false });
    let handle = null;
    let live = null;
    try {
      handle = await directory.getFileHandle(name);
      live = new Uint8Array(await (await handle.getFile()).arrayBuffer());
    } catch (error) {
      if (!missingFile(error)) return { stale: true, currentBytes: null };
      handle = null;
      live = null;
    }
    if (!sameThemeBytes(expected ?? null, live)) return { stale: true, currentBytes: live };
    if (!handle) {
      const sessionError = beginCommit();
      if (sessionError) return { error: sessionError };
      handle = await directory.getFileHandle(name, { create: true });
      await commit(handle, bytes);
      return null;
    }
    const sessionError = beginCommit();
    if (sessionError) return { error: sessionError };
    await commit(handle, bytes);
    return null;
  };
  // Writes a new file and refuses to replace one that is already there.
  const createFile = async (path, bytes) => {
    const parts = relativePath(path).split("/").filter(Boolean);
    const name = parts.pop();
    const directory = await directoryHandle(rootHandle, parts, { create: true });
    try {
      await directory.getFileHandle(name);
      return false;
    } catch (error) {
      if (!missingFile(error)) throw error;
    }
    const handle = await directory.getFileHandle(name, { create: true });
    if ((await handle.getFile()).size > 0) return false;
    await commit(handle, bytes);
    return true;
  };
  return {
    kind: "file-system-access",
    replaceFileIf,
    createFile,
    async canWrite() {
      if (typeof rootHandle.queryPermission !== "function") return true;
      return await rootHandle.queryPermission({ mode: "readwrite" }) === "granted";
    },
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
