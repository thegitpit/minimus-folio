import { lstat, mkdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { articlePlainText } from "../article-package.js";
import { compileCenterReview } from "../center-folder.js";
import { IMPORTED_DRAFT_MAX_BYTES } from "../draft-portability.js";
import { notesWithStartedBy, startedByNote } from "../review-bundle.js";
import { replaceCenterInput } from "./publish-center.mjs";
import { SEARCH_DRAFT_STUB } from "./publication-revision.js";

const FILE_KEYS = new Set(["version", "queries"]);
const QUERY_LIMIT = 80;

const normalize = (text) => text.replace(/\s+/gu, " ").trim();

const onlyTheseKeys = (value, allowed, message) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(message);
  if (Object.keys(value).some((key) => !allowed.has(key))) throw new Error(message);
};

const readSearches = async (path) => {
  const info = await stat(path);
  if (!info.isFile() || info.size > IMPORTED_DRAFT_MAX_BYTES) {
    throw new Error("Use a search list smaller than 2 MB.");
  }
  let source;
  try {
    source = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error("The search list is not valid JSON.", { cause: error });
  }
  onlyTheseKeys(source, FILE_KEYS, "This file only lists searches. Analytics and host setup stay out.");
  if (source.version !== 1) throw new Error("Use version 1 for the search list.");
  if (!Array.isArray(source.queries) || !source.queries.length || source.queries.length > QUERY_LIMIT) {
    throw new Error("Name at least one search, and no more than 80.");
  }
  const seen = new Set();
  return source.queries.map((item, index) => {
    const field = `queries[${index}]`;
    const query = typeof item === "string" ? normalize(item) : "";
    if (!query || /[\u0000-\u001f\u007f]/u.test(query) || query.length < 2 || query.length > 120) {
      throw new Error(`Use a short search phrase for ${field}.`);
    }
    const key = query.toLowerCase();
    if (seen.has(key)) throw new Error(`Name ${query} once in this file.`);
    seen.add(key);
    return query;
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

const headings = (node, found = []) => {
  if (!node || typeof node !== "object") return found;
  if (node.type === "heading") {
    const text = normalize(articlePlainText(node));
    if (text) found.push(text);
  }
  for (const child of node.content || []) headings(child, found);
  return found;
};

const articlePhrases = (value) => {
  const document = value?.document?.value?.type === "doc"
    ? value.document.value
    : value?.document?.type === "doc"
      ? value.document
      : null;
  const title = normalize(value?.article?.title || "");
  return [title, ...headings(document)].filter(Boolean);
};

const answers = (phrases, query) => phrases.some((phrase) => phrase.toLowerCase().includes(query.toLowerCase()));

export const checkSearchGaps = async ({ center, source }) => {
  const queries = await readSearches(source);
  const catalogPath = join(center, "catalog.json");
  const catalog = await readJson(catalogPath);
  if (catalog.missing || !Array.isArray(catalog.value?.articles)) {
    throw new Error("The center must contain a catalog.json with an articles array.");
  }
  const phrases = new Map();
  for (const row of catalog.value.articles) {
    const id = typeof row?.id === "string" ? row.id : "";
    if (!id || phrases.has(id)) continue;
    const article = await readJson(join(center, "articles", `${id}.json`));
    if (article.missing) {
      phrases.set(id, []);
      continue;
    }
    const document = article.value?.document?.value?.type === "doc"
      ? article.value.document.value
      : article.value?.document?.type === "doc"
        ? article.value.document
        : null;
    const body = normalize(articlePlainText(document));
    phrases.set(id, body === STUB ? [] : articlePhrases(article.value));
  }
  const checked = queries.map((query) => {
    for (const [id, lines] of phrases) {
      if (answers(lines, query)) return { query, status: "answered", articleId: id };
    }
    return { query, status: "missing" };
  });
  const missing = checked.filter((item) => item.status === "missing").map((item) => item.query);
  return {
    format: "minimus-folio-search-gaps.v1",
    status: missing.length ? "gaps" : "complete",
    queries: checked,
    missing,
  };
};

const STUB = SEARCH_DRAFT_STUB;
const ARTICLE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "");

const stubDocument = () => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: STUB }] }],
});

const jsonText = (value) => `${JSON.stringify(value, null, 2)}\n`;

export const draftSearchGaps = async ({ center, source, pathPrefix = "/guides", category = "Guides" }) => {
  const report = await checkSearchGaps({ center, source });
  if (!report.missing.length) {
    return { format: "minimus-folio-search-draft.v1", status: "complete", drafted: [] };
  }
  const catalogPath = join(center, "catalog.json");
  const catalogFile = await readJson(catalogPath);
  const catalog = catalogFile.value;
  const rows = catalog.articles.map((row) => ({ ...row }));
  const paths = new Map(rows.filter((row) => row?.id && row?.path).map((row) => [row.path, row.id]));
  const drafted = [];
  await mkdir(join(center, "articles"), { recursive: true });
  for (const query of report.missing) {
    const stem = slug(query);
    const id = `search-${stem}`.slice(0, 80).replace(/-$/u, "");
    if (!stem || !ARTICLE_ID.test(id)) throw new Error(`Use a search phrase Folio can turn into an id for ${query}.`);
    const path = `${pathPrefix}/${stem}`.slice(0, 240);
    const owner = paths.get(path);
    if (owner && owner !== id) throw new Error(`The catalog already uses ${path}.`);
    const articlePath = join(center, "articles", `${id}.json`);
    const existing = await readJson(articlePath);
    if (!existing.missing) {
      const text = articlePlainText(existing.value?.document?.value || existing.value?.document);
      drafted.push({ id, path, query, action: text === STUB ? "unchanged" : "kept" });
      continue;
    }
    if (rows.some((row) => row?.id === id)) throw new Error(`The catalog already uses ${id}.`);
    const review = compileCenterReview({
      id,
      title: query,
      document: stubDocument(),
      notes: notesWithStartedBy(undefined, startedByNote({ source: "Release", filename: "searches.json" })),
      publishable: false,
      metadata: { search_gap: { query } },
    });
    await replaceCenterInput(articlePath, jsonText(review), null);
    rows.push({ id, path, category, updated: new Date().toISOString() });
    paths.set(path, id);
    drafted.push({ id, path, query, action: "created" });
  }
  const nextCatalog = jsonText({ ...catalog, articles: rows });
  const previous = await readFile(catalogPath, "utf8");
  if (nextCatalog !== previous) await replaceCenterInput(catalogPath, nextCatalog, previous);
  return { format: "minimus-folio-search-draft.v1", status: "complete", drafted };
};
