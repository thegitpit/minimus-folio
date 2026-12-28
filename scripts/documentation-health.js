import { earlierSentences, isFullSentence, mayContainSentence, readReplaces, similarSentence, statesSentence } from "./article-facts.mjs";

const KINDS = new Set(["step", "default", "limit"]);
const FILE_KEYS = new Set(["version", "entries"]);
const ENTRY_KEYS = new Set(["id", "kind", "statement", "articles", "replaces"]);
const FACT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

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

export const workflowEntries = (source) => {
  onlyTheseKeys(source, FILE_KEYS, "This file only lists steps, defaults, and limits.");
  if (source.version !== 1) throw new Error("Use version 1 for the app workflow file.");
  if (!Array.isArray(source.entries)) throw new Error("Supply entries as an array of steps, defaults, and limits.");
  const seenIds = new Set();
  const seenStatements = new Map();
  const entries = source.entries.map((entry, index) => {
    const field = `entries[${index}]`;
    onlyTheseKeys(entry, ENTRY_KEYS, "This file only lists steps, defaults, and limits.");
    const id = factId(entry.id, `${field}.id`);
    if (seenIds.has(id)) throw new Error(`Name ${id} once in this file.`);
    seenIds.add(id);
    const kind = plain(entry.kind, `${field}.kind`).toLowerCase();
    if (!KINDS.has(kind)) throw new Error(`Use a step, a default, or a limit for ${field}.kind.`);
    const statement = plain(entry.statement, `${field}.statement`);
    if (!isFullSentence(statement)) {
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
    return { id, kind, statement, articles, replaces: readReplaces(entry.replaces, statement, field) };
  });
  for (const entry of entries) {
    const current = entries.find((other) => other !== entry && entry.replaces.some((sentence) => other.statement.includes(sentence)));
    if (current) throw new Error(`${entry.id} replaces a sentence that ${current.id} still states.`);
  }
  return entries;
};

const MISSING = "The article does not state this fact.";
const EARLIER = "The article still states the earlier version of this fact.";
const SIMILAR = "A similar sentence in the article may be out of date.";
export const DRAFTABLE = new Set([MISSING, EARLIER, SIMILAR]);

export const articleResult = (id, status, reason, sentence = {}) => (reason ? { id, status, reason, ...sentence } : { id, status });

const earlierFor = (review, entry, entries) => earlierSentences(review, {
  factId: entry.id,
  statement: entry.statement,
  replaces: entry.replaces,
  others: entries.filter((other) => other !== entry).map((other) => other.statement),
});

export const factResult = (id, review, entry, entries) => {
  const stated = statesSentence(review, entry.statement);
  const [earlier] = earlierFor(review, entry, entries);
  // Leave this reason outside DRAFTABLE so the whole workflow stops before
  // release generation creates an inbox note or changes another article.
  if (!stated && mayContainSentence(review, entry.statement)) {
    return articleResult(id, "stale", "The fact appears across separate passages. Edit that sentence in Writer first.",
      earlier ? { earlier } : {});
  }
  if (earlier) return articleResult(id, "stale", stated ? EARLIER : MISSING, { earlier });
  // Another fact on this article already accounts for its own sentences, old and new.
  const others = entries.filter((other) => other !== entry).flatMap((other) => [
    other.statement,
    ...(other.articles.includes(id) ? earlierFor(review, other, entries) : []),
  ]);
  const similar = similarSentence(review, { statement: entry.statement, others });
  if (similar) return articleResult(id, "stale", stated ? SIMILAR : MISSING, { similar });
  return stated ? articleResult(id, "current") : articleResult(id, "stale", MISSING);
};

// An absent reader snapshot is unknown, even when a saved draft passes every check.
const checkCopy = (id, review, entries) => {
  if (!review) return { accuracy: "unknown", findings: [] };
  const findings = entries.filter((entry) => entry.articles.includes(id)).map((entry) => ({
    factId: entry.id,
    ...factResult(id, review, entry, entries),
  }));
  const accuracy = !findings.length ? "untracked"
    : findings.some((item) => item.earlier) ? "outdated"
      : findings.some((item) => item.status !== "current") ? "needs-checking" : "current";
  return { accuracy, findings };
};

// Revision identities come from the caller. Matching a fact never grants approval.
export const documentationHealth = ({
  id, entries, draft, published, draftRevision, approvedRevision, publishedRevision,
}) => {
  const publication = !draft || !draftRevision ? "unknown"
    : published && draftRevision === publishedRevision ? "published"
      : draftRevision === approvedRevision ? "ready-to-publish" : "needs-approval";
  return {
    id, publication,
    draft: checkCopy(id, draft, entries),
    readers: checkCopy(id, published, entries),
  };
};
