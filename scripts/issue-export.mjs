import { lstat, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IMPORTED_DRAFT_MAX_BYTES } from "../draft-portability.js";
import { generateReleaseNotes } from "./generate-release-notes.mjs";

const ARTICLE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const ISSUE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SHIPPED = new Set(["closed", "completed", "done", "shipped"]);
const UNSHIPPED = new Set(["open", "started", "unstarted", "backlog", "triage", "canceled", "cancelled", "duplicate"]);

const normalize = (text) => text.replace(/\s+/gu, " ").trim();

const secretKey = (key) => ["token", "password", "authorization", "cookie", "secret", "apikey", "accesstoken"].includes(
  String(key || "").toLowerCase().replace(/[^a-z]/gu, ""),
);

const assertNoSecret = (value, label) => {
  if (!value || typeof value !== "object") return;
  for (const key of Object.keys(value)) {
    if (secretKey(key)) throw new Error(`The issue export cannot carry a token or a password${label ? ` (${label})` : ""}.`);
  }
};

const readExport = async (path) => {
  const info = await stat(path);
  if (!info.isFile() || info.size > IMPORTED_DRAFT_MAX_BYTES) {
    throw new Error("Use an issue export smaller than 2 MB.");
  }
  let source;
  try {
    source = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error("The issue export is not valid JSON.", { cause: error });
  }
  assertNoSecret(source);
  if (Array.isArray(source)) return source;
  if (!source || typeof source !== "object" || !Array.isArray(source.issues)) {
    throw new Error("This file is not a saved GitHub or Linear issue export.");
  }
  if (Object.hasOwn(source, "version") && source.version !== 1) {
    throw new Error("Use version 1 for the issue export.");
  }
  return source.issues;
};

const issueLabel = (item, index) => {
  if (Number.isInteger(item?.number) && item.number > 0) return { id: `issue-${item.number}`, name: `issue ${item.number}` };
  const identifier = typeof item?.identifier === "string" ? item.identifier.trim().toLowerCase() : "";
  if (identifier && ISSUE_ID.test(identifier) && identifier.length <= 80) return { id: identifier, name: item.identifier.trim() };
  throw new Error(`Use an issue number or a Linear id such as ENG-12 for issues[${index}].`);
};

const shipment = (item) => {
  if (item?.pull_request && typeof item.pull_request === "object") return { shipped: false, reason: "A pull request is not an issue." };
  const state = item?.state;
  const word = normalize(typeof state === "object" ? (state?.type || state?.name || "") : state).toLowerCase();
  if (UNSHIPPED.has(word)) return { shipped: false, reason: "This issue is not shipped." };
  if (SHIPPED.has(word)) return { shipped: true };
  if (item?.completedAt || item?.closedAt || item?.closed_at) return { shipped: true };
  return { shipped: false, reason: "This issue is not shipped." };
};

const articleIds = (item, name) => {
  if (!Array.isArray(item?.articles) || !item.articles.length) {
    throw new Error(`Name the articles for ${name}.`);
  }
  const ids = [];
  const seen = new Set();
  for (const [index, value] of item.articles.entries()) {
    const id = typeof value === "string" ? value.trim().toLowerCase() : "";
    if (!ARTICLE_ID.test(id) || id.length > 80) throw new Error(`Use a center article id for ${name}, articles[${index}].`);
    if (seen.has(id)) throw new Error(`Name ${id} once for ${name}.`);
    seen.add(id);
    ids.push(id);
  }
  return ids;
};

const readCatalogIds = async (center) => {
  let text;
  try {
    text = await readFile(join(center, "catalog.json"), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error("The center must contain a catalog.json with an articles array.");
    throw error;
  }
  let catalog;
  try {
    catalog = JSON.parse(text);
  } catch (error) {
    throw new Error("The center catalog is not valid JSON.", { cause: error });
  }
  if (!Array.isArray(catalog?.articles)) throw new Error("The center must contain a catalog.json with an articles array.");
  const counts = new Map();
  for (const row of catalog.articles) {
    const id = typeof row?.id === "string" ? row.id : "";
    if (!id) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  return counts;
};

export const draftIssueExport = async ({ center, inbox, pathPrefix, category, source, version }) => {
  const items = await readExport(source);
  const shipped = [];
  const skipped = [];
  items.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Use an issue object for issues[${index}].`);
    }
    assertNoSecret(item, `issues[${index}]`);
    const label = issueLabel(item, index);
    const status = shipment(item);
    if (!status.shipped) {
      skipped.push({ id: label.id, reason: status.reason });
      return;
    }
    const title = normalize(typeof item.title === "string" ? item.title : "");
    if (!title || /[\u0000-\u001f\u007f]/u.test(title) || title.length > 400) {
      throw new Error(`Use a title for ${label.name}.`);
    }
    shipped.push({ id: label.id, name: label.name, title, articles: articleIds(item, label.name) });
  });
  const seenIssues = new Set();
  const seenArticles = new Map();
  for (const item of shipped) {
    if (seenIssues.has(item.id)) throw new Error(`Name ${item.name} once in this file.`);
    seenIssues.add(item.id);
    for (const id of item.articles) {
      const previous = seenArticles.get(id);
      if (previous) throw new Error(`${item.name} and ${previous} both name ${id}. A release can update that article once.`);
      seenArticles.set(id, item.name);
    }
  }
  if (!shipped.length) {
    return { format: "minimus-folio-issue-draft.v1", status: "complete", drafted: [], skipped, updates: [] };
  }
  const catalog = await readCatalogIds(center);
  for (const item of shipped) {
    for (const id of item.articles) {
      if (catalog.get(id) !== 1) throw new Error(`No single center article matches ${id}.`);
    }
  }
  const facts = [];
  const updates = [];
  for (const item of shipped) {
    if (item.articles.length >= 2) facts.push({ id: item.id, change: item.title, articles: item.articles });
    else updates.push({ id: item.articles[0], change: item.title, fact: item.id });
  }
  const release = {
    version,
    summary: "Shipped issues.",
    changes: shipped.map((item) => item.title),
    ...(facts.length ? { facts } : {}),
    ...(updates.length ? { updates: updates.map(({ id, change }) => ({ id, change })) } : {}),
  };
  const dir = await mkdtemp(join(tmpdir(), "folio-issue-draft-"));
  try {
    const releasePath = join(dir, "issue-release.json");
    await writeFile(releasePath, JSON.stringify(release));
    let generated;
    try {
      if (!(await lstat(center)).isDirectory()) throw new Error("Use a center folder.");
    } catch (error) {
      if (error?.code === "ENOENT") throw new Error("The center folder was not found.");
      throw error;
    }
    generated = await generateReleaseNotes({
      inbox,
      center,
      pathPrefix,
      category,
      source: releasePath,
    });
    return {
      format: "minimus-folio-issue-draft.v1",
      status: "complete",
      version: generated.version,
      file: generated.file,
      drafted: shipped.map((item) => ({ id: item.id, articles: item.articles })),
      skipped,
      updates: generated.updates,
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
