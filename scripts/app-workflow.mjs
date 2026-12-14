import { lstat, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { articlePlainText } from "../article-package.js";
import { IMPORTED_DRAFT_MAX_BYTES } from "../draft-portability.js";
import { generateReleaseNotes } from "./generate-release-notes.mjs";

const KINDS = new Set(["step", "default", "limit"]);
const FILE_KEYS = new Set(["version", "entries"]);
const ENTRY_KEYS = new Set(["id", "kind", "statement", "articles"]);
const FACT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SENTENCE = /[.!?]$/u;

const normalize = (text) => text.replace(/\s+/gu, " ").trim();

const plain = (value, field) => {
  const text = typeof value === "string" ? normalize(value) : "";
  if (!text || /[\u0000-\u001f\u007f]/u.test(text)) throw new Error(`Supply plain text for ${field}.`);
  return text;
};

const factId = (value, field) => {
  const text = plain(value, field).toLowerCase();
  if (!FACT_ID.test(text) || text.length > 80) throw new Error(`Use a short id such as horizon for ${field}.`);
  return text;
};

const onlyTheseKeys = (value, allowed, message) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
  if (Object.keys(value).some((key) => !allowed.has(key))) throw new Error(message);
};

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
  onlyTheseKeys(source, FILE_KEYS, "This file only lists steps, defaults, and limits.");
  if (source.version !== 1) throw new Error("Use version 1 for the app workflow file.");
  if (!Array.isArray(source.entries)) throw new Error("Supply entries as an array of steps, defaults, and limits.");
  const seenIds = new Set();
  const seenStatements = new Map();
  return source.entries.map((entry, index) => {
    const field = `entries[${index}]`;
    onlyTheseKeys(entry, ENTRY_KEYS, "This file only lists steps, defaults, and limits.");
    const id = factId(entry.id, `${field}.id`);
    if (seenIds.has(id)) throw new Error(`Name ${id} once in this file.`);
    seenIds.add(id);
    const kind = plain(entry.kind, `${field}.kind`).toLowerCase();
    if (!KINDS.has(kind)) throw new Error(`Use a step, a default, or a limit for ${field}.kind.`);
    const statement = plain(entry.statement, `${field}.statement`);
    if (statement.length < 20 || statement.length > 400 || !SENTENCE.test(statement)) {
      throw new Error(`Use one full sentence for ${field}.statement.`);
    }
    const previous = seenStatements.get(statement);
    if (previous) throw new Error(`The statement for ${id} repeats the statement for ${previous}.`);
    seenStatements.set(statement, id);
    if (!Array.isArray(entry.articles) || !entry.articles.length) {
      throw new Error(`Name at least one article for ${field}.`);
    }
    const articles = [];
    const seenArticles = new Set();
    entry.articles.forEach((item, articleIndex) => {
      const articleId = factId(item, `${field}.articles[${articleIndex}]`);
      if (seenArticles.has(articleId)) throw new Error(`Name ${articleId} once for ${id}.`);
      seenArticles.add(articleId);
      articles.push(articleId);
    });
    return { id, kind, statement, articles };
  });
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

const articleText = (value) => {
  const document = value?.document?.value?.type === "doc"
    ? value.document.value
    : value?.document?.type === "doc"
      ? value.document
      : null;
  return normalize(`${value?.article?.title || ""} ${articlePlainText(document)}`);
};

const articleResult = (id, status, reason) => (reason ? { id, status, reason } : { id, status });

export const checkAppWorkflow = async ({ center, source }) => {
  const entries = await readWorkflow(source);
  const catalogPath = join(center, "catalog.json");
  const catalog = await readJson(catalogPath);
  if (catalog.missing || !Array.isArray(catalog.value?.articles)) {
    throw new Error("The center must contain a catalog.json with an articles array.");
  }
  const rows = catalog.value.articles;
  const checked = [];
  for (const entry of entries) {
    const articles = [];
    for (const id of entry.articles) {
      const matches = rows.filter((row) => row?.id === id);
      if (matches.length !== 1) {
        articles.push(articleResult(
          id,
          "stale",
          matches.length ? "No single center article matches this id." : "No center article has this id.",
        ));
        continue;
      }
      const articlePath = join(center, "articles", `${id}.json`);
      const article = await readJson(articlePath);
      if (article.missing) {
        articles.push(articleResult(id, "stale", `The center article ${id} has no review file.`));
        continue;
      }
      const statesIt = articleText(article.value).includes(entry.statement);
      articles.push(statesIt
        ? articleResult(id, "current")
        : articleResult(id, "stale", "The article does not state this fact."));
    }
    checked.push({ id: entry.id, kind: entry.kind, statement: entry.statement, articles });
  }
  const stale = checked.flatMap((entry) => entry.articles.filter((article) => article.status === "stale").map((article) => ({
    id: entry.id,
    kind: entry.kind,
    articleId: article.id,
    reason: article.reason,
  })));
  return {
    format: "minimus-folio-app-workflow.v1",
    status: stale.length ? "stale" : "complete",
    entries: checked,
    stale,
  };
};

const STALE_SENTENCE = "The article does not state this fact.";

export const draftAppWorkflow = async ({ center, inbox, pathPrefix, category, source, version }) => {
  const before = await checkAppWorkflow({ center, source });
  const blocked = before.stale.filter((item) => item.reason !== STALE_SENTENCE);
  if (blocked.length) {
    throw new Error(`The workflow draft stopped. ${blocked.map((item) => `${item.articleId} (${item.reason})`).join("; ")}`);
  }
  if (!before.stale.length) {
    return { format: "minimus-folio-workflow-draft.v1", status: "complete", drafted: [], updates: [] };
  }
  const staleIds = new Set(before.stale.map((item) => item.id));
  const entries = before.entries.filter((entry) => staleIds.has(entry.id));
  const facts = [];
  const updates = [];
  for (const entry of entries) {
    const articleIds = entry.articles.map((article) => article.id);
    if (articleIds.length >= 2) facts.push({ id: entry.id, change: entry.statement, articles: articleIds });
    else updates.push({ id: articleIds[0], change: entry.statement });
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
