import { lstat, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IMPORTED_DRAFT_MAX_BYTES } from "../draft-portability.js";
import { articleResult, DRAFTABLE, factResult, workflowEntries } from "./documentation-health.js";
import { generateReleaseNotes } from "./generate-release-notes.mjs";

const readWorkflow = async (path) => {
  const info = await stat(path);
  if (!info.isFile() || info.size > IMPORTED_DRAFT_MAX_BYTES) {
    throw new Error("Use an app workflow JSON file smaller than 2 MB.");
  }
  let source;
  try {
    source = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error("The app workflow file is not valid JSON.", { cause: error });
  }
  return workflowEntries(source);
};

const readJson = async (path) => {
  let text;
  try {
    if (!(await lstat(path)).isFile()) return { missing: true };
    text = await readFile(path, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return { missing: true };
    throw error;
  }
  try {
    return { value: JSON.parse(text) };
  } catch {
    throw new Error(`The center file is not valid JSON: ${path}`);
  }
};

// Each article the facts name, with its review file or the reason it cannot be read.
const readNamedArticles = async (center, entries) => {
  const catalog = await readJson(join(center, "catalog.json"));
  if (catalog.missing || !Array.isArray(catalog.value?.articles)) {
    throw new Error("The center must contain a catalog.json with an articles array.");
  }
  const named = new Map();
  for (const id of new Set(entries.flatMap((entry) => entry.articles))) {
    const matches = catalog.value.articles.filter((row) => row?.id === id);
    if (matches.length !== 1) {
      named.set(id, { reason: matches.length ? "No single center article matches this id." : "No center article has this id." });
      continue;
    }
    const article = await readJson(join(center, "articles", `${id}.json`));
    named.set(id, article.missing ? { reason: `The center article ${id} has no review file.` } : { review: article.value });
  }
  return named;
};

const checkArticles = (entry, checkArticle) => ({
  id: entry.id,
  kind: entry.kind,
  statement: entry.statement,
  ...(entry.replaces.length ? { replaces: entry.replaces } : {}),
  articles: entry.articles.map(checkArticle),
});

export const checkAppWorkflow = async ({ center, source }) => {
  const entries = await readWorkflow(source);
  const named = await readNamedArticles(center, entries);
  const checked = entries.map((entry) => checkArticles(entry, (id) => {
    const { review, reason } = named.get(id);
    return reason ? articleResult(id, "stale", reason) : factResult(id, review, entry, entries);
  }));
  const stale = checked.flatMap((entry) => entry.articles.filter((article) => article.status === "stale").map((article) => ({
    id: entry.id,
    kind: entry.kind,
    articleId: article.id,
    reason: article.reason,
    ...(article.earlier ? { earlier: article.earlier } : {}),
    ...(article.similar ? { similar: article.similar } : {}),
  })));
  return {
    format: "minimus-folio-app-workflow.v1",
    status: stale.length ? "stale" : "complete",
    entries: checked,
    stale,
  };
};

// Furthest from the public site first.
const WAITING = ["outdated", "needs-approval", "needs-publish"];
const furthestBehind = (items) => WAITING.find((status) => items.some((item) => item.status === status)) || "current";

// The public page in the shape of a review, with the sentences Folio recorded when it drafted this article.
const pageReview = ({ title, passages }, review) => ({
  article: { title },
  document: { type: "doc", content: passages.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) },
  release_notice: review?.release_notice,
});

// The public pages decide whether a fact is current. The saved article and its approval only say what is left to do.
export const appWorkflowStatus = async ({ center, source, pages, needsApproval, plan }) => {
  const entries = await readWorkflow(source);
  const named = await readNamedArticles(center, entries);
  const waiting = new Set([...plan.changes.articles.added, ...plan.changes.articles.updated].map(({ id }) => id));
  const checked = entries.map((entry) => checkArticles(entry, (id) => {
    const { review, reason } = named.get(id);
    if (reason) return articleResult(id, "outdated", reason);
    const page = pages.get(id);
    const published = page ? factResult(id, pageReview(page, review), entry, entries) : {};
    if (published.status === "current") return articleResult(id, "current");
    const { earlier, similar } = published;
    const behind = (status, why) => articleResult(id, status, why, { ...(earlier ? { earlier } : {}), ...(similar ? { similar } : {}) });
    const saved = factResult(id, review, entry, entries);
    if (saved.status !== "current") return behind("outdated", saved.reason);
    if (needsApproval.has(id)) return behind("needs-approval", "The saved article is waiting for approval.");
    if (waiting.has(id)) return behind("needs-publish", "The saved article is not on the public site yet.");
    const skipped = [...plan.held, ...plan.skipped].find((row) => row.id === id);
    return behind("outdated", skipped ? `The article cannot be published: ${skipped.reason}.` : "The public page leaves this sentence out.");
  })).map(({ id, ...entry }) => ({ id, status: furthestBehind(entry.articles), ...entry }));
  return { format: "minimus-folio-publish-status.v1", status: furthestBehind(checked), entries: checked };
};

export const draftAppWorkflow = async ({ center, inbox, pathPrefix, category, source, version }) => {
  const before = await checkAppWorkflow({ center, source });
  const blocked = before.stale.filter((item) => !DRAFTABLE.has(item.reason));
  if (blocked.length) {
    throw new Error(`The workflow draft stopped. ${blocked.map((item) => `${item.articleId} (${item.reason})`).join("; ")}`);
  }
  const unnamed = before.stale.filter((item) => item.similar);
  if (unnamed.length) {
    throw new Error([
      "The workflow draft stopped. Folio does not replace a sentence it was not told about.",
      ...unnamed.map((item) => `${item.articleId} says "${item.similar}" Is that the earlier version of ${item.id}?`),
      "If it is, add the sentence to replaces on that entry. If both are true, list the other sentence as its own entry.",
    ].join("\n"));
  }
  if (!before.stale.length) {
    return { format: "minimus-folio-workflow-draft.v1", status: "complete", drafted: [], updates: [] };
  }
  const staleIds = new Set(before.stale.map((item) => item.id));
  const entries = before.entries.filter((entry) => staleIds.has(entry.id));
  const facts = [];
  const updates = [];
  for (const entry of entries) {
    const { replaces } = entry;
    const articleIds = entry.articles.map((article) => article.id);
    if (articleIds.length >= 2) facts.push({ id: entry.id, change: entry.statement, articles: articleIds, replaces });
    else updates.push({ id: articleIds[0], change: entry.statement, fact: entry.id, replaces });
  }
  const release = {
    version,
    summary: "The app workflow changed.",
    changes: entries.map((entry) => entry.statement),
    ...(facts.length ? { facts } : {}),
    ...(updates.length ? { updates } : {}),
  };
  const dir = await mkdtemp(join(tmpdir(), "folio-workflow-draft-"));
  try {
    const releasePath = join(dir, "workflow-release.json");
    await writeFile(releasePath, JSON.stringify(release));
    const generated = await generateReleaseNotes({
      inbox,
      center,
      pathPrefix,
      category,
      source: releasePath,
    });
    const after = await checkAppWorkflow({ center, source });
    return {
      format: "minimus-folio-workflow-draft.v1",
      status: after.status,
      version: generated.version,
      file: generated.file,
      drafted: entries.map((entry) => entry.id),
      updates: generated.updates,
      stale: after.stale,
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};
