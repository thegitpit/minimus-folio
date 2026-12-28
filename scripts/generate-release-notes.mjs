import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { articlePlainText, safeLinkDestination } from "../article-package.js";
import { profileFields, supportDocument } from "../article-profile.js";
import { compileCenterReview } from "../center-folder.js";
import { compileArticleMarkdown, IMPORTED_DRAFT_MAX_BYTES } from "../draft-portability.js";
import { notesWithStartedBy, startedByNote } from "../review-bundle.js";
import { earlierSentences, mayContainSentence, readReplaces, recordSentences, replaceSentence, statesSentence } from "./article-facts.mjs";
import { replaceCenterInput } from "./publish-center.mjs";
import { receiptEntries, receiptEntry, releaseChangeDismissed } from "./publication-revision.js";

const VERSION = /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/u;
const RECEIPT = /^<!-- minimus-folio-release-notes\.v1 version=([0-9A-Za-z.+-]+) sha256=([a-f0-9]{64})( facts-only)? -->\n/u;

const releaseReceipt = (text) => {
  const match = RECEIPT.exec(String(text ?? ""));
  if (!match) return null;
  return { version: match[1], factsOnly: Boolean(match[3]) };
};

export const releaseNoteVersion = (text) => releaseReceipt(text)?.version || "";
export const releaseNoteSkipsIntake = (text) => releaseReceipt(text)?.factsOnly === true;
const digest = (text) => createHash("sha256").update(text).digest("hex");

const plainText = (value, field) => {
  const text = typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "";
  if (!text || /[\u0000-\u001f\u007f]/u.test(text)) throw new Error(`Supply plain text for ${field}.`);
  return text;
};

const readSource = async (path) => {
  const info = await stat(path);
  if (!info.isFile() || info.size > IMPORTED_DRAFT_MAX_BYTES) {
    throw new Error("Use a release notes JSON file smaller than 2 MB.");
  }
  const raw = await readFile(path, "utf8");
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error("The release notes source is not valid JSON.", { cause: error });
  }
};

const readExisting = async (path) => {
  try {
    if (!(await lstat(path)).isFile()) throw new Error(`Expected a regular Markdown file at ${path}.`);
    return await readFile(path, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return null;
  }
};

const paragraph = (text, marks) => ({
  type: "paragraph",
  content: [{ type: "text", text, ...(marks ? { marks } : {}) }],
});
const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const list = (paragraphs) => ({
  type: "bulletList",
  content: paragraphs.map((item) => ({ type: "listItem", content: [item] })),
});

const releaseMarkdown = (source) => {
  const inputVersion = plainText(source?.version, "version");
  const match = VERSION.exec(inputVersion);
  if (!match || inputVersion.length > 200 || match[2]?.split(".").some((part) => /^0\d+$/u.test(part))) {
    throw new Error("Use a semantic version such as 1.2.3 or 1.2.3-rc.1.");
  }
  const version = inputVersion.replace(/^v/u, "");
  const summary = plainText(source.summary, "summary");
  if (!Array.isArray(source.changes) || !source.changes.length) {
    throw new Error("Supply at least one change in the changes array.");
  }
  const changes = source.changes.map((change, index) => paragraph(plainText(change, `changes[${index}]`)));
  const guides = source.relatedLinks ?? [];
  if (!Array.isArray(guides)) throw new Error("Supply relatedLinks as an array of title and href pairs.");
  const links = guides.map((guide, index) => {
    const title = plainText(guide?.title, `relatedLinks[${index}].title`);
    const href = typeof guide?.href === "string" ? guide.href.trim() : "";
    if (!safeLinkDestination(href) || /[<>"\\]/u.test(href)) {
      throw new Error(`Use a valid link for relatedLinks[${index}].href.`);
    }
    return paragraph(title, [{ type: "link", attrs: { href } }]);
  });
  const content = [paragraph(summary), heading("What changed"), list(changes)];
  if (links.length) content.push(heading("Related guides"), list(links));
  const title = `Release notes for ${version}`;
  const body = compileArticleMarkdown({ title, document: { type: "doc", content } });
  const filenameVersion = match[2] || match[3] ? `${match[1]}-${digest(version).slice(0, 16)}` : match[1];
  return {
    version,
    file: `release-notes-${filenameVersion}.md`,
    formerFile: `folio-release-${filenameVersion}.md`,
    body,
  };
};

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "");
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const headingNode = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const paragraphNode = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
const changeHeading = (version) => `What changed in ${version}`;

const sectionRange = (content, version) => {
  const title = changeHeading(version);
  const start = content.findIndex((node) => node.type === "heading" && articlePlainText(node) === title);
  if (start < 0) return null;
  let end = start + 1;
  while (end < content.length && content[end].type !== "heading") end += 1;
  return { start, end };
};

// The blocks under a release heading, one for each change, or null when the article has no such heading.
const sectionChanges = (content, version) => {
  const range = sectionRange(content, version);
  return range && content.slice(range.start + 1, range.end)
    .filter((node) => node.type !== "paragraph" || articlePlainText(node));
};

const withSection = (content, version, changes) => {
  const { start, end } = sectionRange(content, version) || { start: content.length, end: content.length };
  const section = changes.length ? [headingNode(changeHeading(version)), ...changes] : [];
  return [...content.slice(0, start), ...section, ...content.slice(end)];
};

const nodeDigest = (node) => digest(articlePlainText(node));
const listsDigest = (entries, value) => entries.some((entry) => entry.digest === value);
// A section is Folio's to change only while every block in it is a change Folio wrote.
const wroteSection = (changes, entries) => (
  changes.length > 0 && changes.every((node) => listsDigest(entries, nodeDigest(node)))
);

// An earlier sentence leaves a release section Folio wrote. Anywhere else, it is replaced in place.
const withoutEarlier = (review, earlier, change) => {
  let content = review.document.value.content || [];
  for (const [version, receipt] of Object.entries(review.release_notice?.updates || {})) {
    const changes = sectionChanges(content, version);
    if (!changes || !wroteSection(changes, receiptEntries(receipt))) continue;
    const kept = changes.filter((node) => !earlier.includes(articlePlainText(node)));
    if (kept.length < changes.length) content = withSection(content, version, kept);
  }
  let document = { ...review.document.value, content };
  for (const sentence of earlier) document = replaceSentence(document, sentence, change);
  return document;
};

const articleShape = (value, field) => {
  const text = value === undefined || value === "" ? "product" : plainText(value, field).toLowerCase();
  if (text === "how-to") return { profile: "product", shape: "how-to" };
  if (text === "product" || text === "reference" || text === "support") return { profile: text, shape: text };
  throw new Error(`Use product, how-to, reference, or support for ${field}.`);
};

const draftDocument = (shape, summary) => {
  if (shape === "support") return supportDocument({ issue: summary });
  if (shape === "reference") return { type: "doc", content: [headingNode("The details"), paragraphNode(summary)] };
  if (shape === "how-to") return { type: "doc", content: [headingNode("Steps"), paragraphNode(summary)] };
  return { type: "doc", content: [paragraphNode(summary)] };
};

const readCenterJson = async (path) => {
  const text = await readExisting(path);
  if (text === null) return { text: null, value: null };
  try {
    return { text, value: JSON.parse(text) };
  } catch {
    throw new Error(`The center file is not valid JSON: ${path}`);
  }
};

const namedArticle = (item, field) => {
  if (typeof item === "string") {
    const id = item.trim();
    if (!id) throw new Error(`Name ${field} by id or by path.`);
    return { id, path: "" };
  }
  const id = typeof item?.id === "string" ? item.id.trim() : "";
  const path = typeof item?.path === "string" ? item.path.trim() : "";
  if (!id === !path) throw new Error(`Name ${field} by id or by path.`);
  return { id, path };
};

const factIdFor = (value, field) => {
  const text = plainText(value, field).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(text) || text.length > 80) {
    throw new Error(`Use a short id such as revenue-rule for ${field}.`);
  }
  return text;
};

// An article can take several changes in one release when each has its own fact id.
// The id tells Folio which sentence a later change replaces.
const articleClaims = () => {
  const claims = new Map();
  return (key, factId = "") => {
    const facts = claims.get(key) || new Set();
    if (facts.size && (!factId || facts.has("") || facts.has(factId))) {
      throw new Error(`Name ${key} once in this release, or give each change its own fact id.`);
    }
    claims.set(key, facts.add(factId));
  };
};

const noticePlan = (source, version) => {
  const updates = source.updates ?? [];
  const articles = source.articles ?? [];
  const facts = source.facts ?? [];
  if (!Array.isArray(updates)) throw new Error("Supply updates as an array of article ids and changes.");
  if (!Array.isArray(articles)) throw new Error("Supply articles as an array of new drafts.");
  if (!Array.isArray(facts)) throw new Error("Supply facts as an array of shared changes.");
  const seen = new Set();
  const claimArticle = articleClaims();
  const claim = (key, factId) => {
    claimArticle(key, factId);
    seen.add(key);
  };
  return {
    facts: facts.map((fact, index) => {
      const id = factIdFor(fact?.id, `facts[${index}].id`);
      if (seen.has(`fact:${id}`)) throw new Error(`Name fact:${id} once in this release.`);
      seen.add(`fact:${id}`);
      const change = plainText(fact?.change, `facts[${index}].change`);
      if (!Array.isArray(fact?.articles) || fact.articles.length < 2) {
        throw new Error(`Name at least two articles for facts[${index}].`);
      }
      const targets = fact.articles.map((item, articleIndex) => {
        const named = namedArticle(item, `facts[${index}].articles[${articleIndex}]`);
        claim(named.id || named.path, id);
        return named;
      });
      const replaces = readReplaces(fact.replaces, change, `facts[${index}]`);
      return { id, change, targets, replaces };
    }),
    updates: updates.map((item, index) => {
      const id = typeof item?.id === "string" ? item.id.trim() : "";
      const path = typeof item?.path === "string" ? item.path.trim() : "";
      if (!id === !path) throw new Error(`Name updates[${index}] by id or by path.`);
      const change = plainText(item?.change, `updates[${index}].change`);
      const factId = item.fact === undefined ? "" : factIdFor(item.fact, `updates[${index}].fact`);
      claim(id || path, factId);
      return { id, path, change, factId, replaces: readReplaces(item.replaces, change, `updates[${index}]`) };
    }),
    articles: articles.map((item, index) => {
      const title = plainText(item?.title, `articles[${index}].title`);
      const summary = plainText(item?.summary, `articles[${index}].summary`);
      const profile = articleShape(item?.profile, `articles[${index}].profile`);
      const stem = slug(title);
      if (!stem) throw new Error(`Use a title Folio can turn into a path for articles[${index}].title.`);
      const path = item?.path === undefined ? "" : plainText(item.path, `articles[${index}].path`);
      if (path && !/^\/[A-Za-z0-9]+(?:[/-][A-Za-z0-9]+)*$/u.test(path)) {
        throw new Error(`Use a root-relative path for articles[${index}].path.`);
      }
      const id = `release-${slug(version)}-${stem}`;
      if (seen.has(id) || (path && seen.has(path))) throw new Error(`Name ${title} once in this release.`);
      seen.add(id);
      if (path) seen.add(path);
      return { id, title, summary, path, ...profile };
    }),
  };
};

const prepareReleaseNotice = async ({ center, pathPrefix, category, sourcePath, version, plan }) => {
  if (!plan.updates.length && !plan.articles.length && !plan.facts.length) return { updates: [], articles: [], writes: [] };
  if (!center) throw new Error("Set a center folder before a release notice names articles.");
  const catalogPath = join(center, "catalog.json");
  const catalogFile = await readCenterJson(catalogPath);
  const catalog = catalogFile.value;
  if (!catalog || !Array.isArray(catalog.articles)) throw new Error("The center must contain a catalog.json with an articles array.");
  const rows = catalog.articles.map((row) => ({ ...row }));
  const findRow = (id, path) => rows.filter((row) => (id && row?.id === id) || (path && String(row?.path || "").replace(/\/+$/u, "") === path.replace(/\/+$/u, "")));
  const articleCache = new Map();
  const readArticle = async (row) => {
    if (articleCache.has(row.id)) return articleCache.get(row.id);
    const current = await readCenterJson(join(center, "articles", `${row.id}.json`));
    articleCache.set(row.id, current);
    return current;
  };
  const sharedUpdates = [];
  for (const fact of plan.facts) {
    const matched = fact.targets.map((target) => {
      const found = findRow(target.id, target.path);
      if (found.length !== 1) throw new Error(`No single center article matches ${target.id || target.path}.`);
      return found[0];
    });
    const ids = matched.map((row) => row.id);
    if (new Set(ids).size !== ids.length) throw new Error(`Name each article once for ${fact.id}.`);
    const named = new Set(ids);
    const missing = [];
    for (const row of rows) {
      if (!row?.id || named.has(row.id)) continue;
      const current = await readArticle(row);
      const recorded = current.value?.release_notice?.facts?.[fact.id]?.articles;
      if (Array.isArray(recorded) && recorded.includes(row.id)) missing.push(row.id);
    }
    if (missing.length) {
      throw new Error(`The fact ${fact.id} is also on ${missing.sort().join(", ")}. Include each article in this release.`);
    }
    const articlesForFact = [...ids].sort();
    for (const row of matched) {
      sharedUpdates.push({
        id: row.id,
        path: "",
        change: fact.change,
        factId: fact.id,
        replaces: fact.replaces,
        fact: { id: fact.id, articles: articlesForFact },
      });
    }
  }
  const articles = [];
  const writes = [];
  const claimArticle = articleClaims();
  const items = [...sharedUpdates, ...plan.updates].map((item) => {
    const matches = findRow(item.id, item.path);
    if (matches.length !== 1) throw new Error(`No single center article matches ${item.id || item.path}.`);
    claimArticle(matches[0].id, item.factId);
    return { ...item, row: matches[0] };
  });
  const earlierFor = (review, item) => earlierSentences(review, {
    factId: item.factId,
    statement: item.change,
    replaces: item.replaces,
    others: items.filter((other) => other !== item && other.row === item.row).map((other) => other.change),
  });
  // Each change to an article builds on the one before it, and the article is written once.
  const drafts = new Map();
  const longest = new Map();
  for (const item of items) {
    const { value } = await readArticle(item.row);
    if (!value?.document?.value) throw new Error(`The center article ${item.row.id} has no document.`);
    longest.set(item, Math.max(0, ...earlierFor(value, item).map((sentence) => sentence.length)));
  }
  const results = new Map();
  // One fact's earlier sentence can be part of another's, so the longest is replaced first.
  for (const item of [...items].sort((one, other) => longest.get(other) - longest.get(one))) {
    const { row } = item;
    const review = drafts.get(row.id) || (await readArticle(row)).value;
    const notice = review.release_notice || {};
    const section = sectionChanges(review.document.value.content || [], version);
    const written = receiptEntries(notice.updates?.[version]);
    const change = digest(item.change);
    const recordedFact = item.fact ? notice.facts?.[item.fact.id] : null;
    const factMatches = !item.fact
      || (recordedFact?.version === version && JSON.stringify(recordedFact.articles) === JSON.stringify(item.fact.articles));
    const noted = item.factId ? { fact: item.factId } : {};
    // A dismissal from another release holds until the fact changes, even if the sentence later changes back.
    const drafted = notice.statements?.[item.factId]?.at(-1) ?? item.change;
    const factId = drafted === item.change ? item.factId : "";
    if (releaseChangeDismissed(review.dismissed, { version, factId, changeDigest: change })) {
      results.set(item, { id: row.id, action: "dismissed", ...noted });
      continue;
    }
    const earlier = earlierFor(review, item);
    const present = item.factId && statesSentence(review, item.change);
    if (item.factId && !present && mayContainSentence(review, item.change)) {
      throw new Error(`The fact "${item.change}" appears across separate passages in ${row.id}. Edit that sentence in Writer first.`);
    }
    // An article that already states the fact keeps its text. Only the record of the fact changes.
    const stated = present && !earlier.length && (!section || wroteSection(section, written));
    const alone = section?.length === 1 && nodeDigest(section[0]) === change;
    if (!earlier.length && factMatches && (alone || (stated && listsDigest(written, change)))) {
      results.set(item, { id: row.id, action: "unchanged", ...noted });
      continue;
    }
    let document = earlier.length ? withoutEarlier(review, earlier, item.change) : review.document.value;
    const replaced = { ...review, document: { ...review.document, value: document } };
    const kept = earlier.find((sentence) => mayContainSentence(replaced, sentence));
    if (kept) throw new Error(`Folio cannot replace "${kept}" in ${row.id}. Edit that sentence in Writer first.`);
    // A change takes the place of its own earlier version. What the release said about anything else stays.
    const otherChanges = written.filter((entry) => entry.factId !== item.factId);
    if (!stated && (!earlier.length || !statesSentence(replaced, item.change))) {
      const changes = sectionChanges(document.content || [], version);
      if (changes && !wroteSection(changes, written)) {
        throw new Error(`The center article ${row.id} was edited after the ${version} release notice. Reconcile it before regenerating.`);
      }
      const removed = written.some((entry) => !otherChanges.includes(entry) && !changes?.some((node) => nodeDigest(node) === entry.digest));
      if (removed && !earlier.length) {
        throw new Error(`The center article ${row.id} no longer has the ${version} change. Reconcile it before regenerating.`);
      }
      const keptChanges = (changes || []).filter((node) => listsDigest(otherChanges, nodeDigest(node)));
      document = { ...document, content: withSection(document.content || [], version, [...keptChanges, paragraphNode(item.change)]) };
    }
    const receipt = [...otherChanges.map((entry) => receiptEntry(entry.factId, entry.digest)), receiptEntry(item.factId, change)].sort().join(" ");
    const releaseNotice = { ...notice, updates: { ...(notice.updates || {}), [version]: receipt } };
    if (item.factId) {
      releaseNotice.statements = {
        ...(notice.statements || {}),
        [item.factId]: recordSentences(review, item.factId, [...earlier, item.change]),
      };
    }
    if (item.fact) {
      releaseNotice.facts = {
        ...(notice.facts || {}),
        [item.fact.id]: { version, articles: item.fact.articles },
      };
    }
    drafts.set(row.id, { ...review, document: { ...review.document, value: document }, release_notice: releaseNotice });
    if (stated) {
      results.set(item, { id: row.id, action: "unchanged", ...noted });
      continue;
    }
    row.updated = new Date().toISOString();
    results.set(item, earlier.length
      ? { id: row.id, action: "replaced", ...noted, replaced: earlier }
      : { id: row.id, action: "updated", ...noted });
  }
  const updates = items.map((item) => results.get(item));
  for (const [id, draft] of drafts) {
    const review = compileCenterReview({
      id,
      title: draft.article?.title || id,
      document: draft.document.value,
      notes: draft.notes,
      publishable: draft.publishable,
      metadata: draft,
    });
    writes.push({ path: join(center, "articles", `${id}.json`), previous: articleCache.get(id).text, next: json(review) });
  }
  const filename = basename(sourcePath);
  for (const item of plan.articles) {
    const path = item.path || `${pathPrefix}/${slug(item.title)}`;
    const taken = findRow(item.id, path);
    const articlePath = join(center, "articles", `${item.id}.json`);
    const current = await readCenterJson(articlePath);
    const document = draftDocument(item.shape, item.summary);
    const desired = articlePlainText(document);
    const notice = digest(JSON.stringify([item.title, item.profile, item.shape, item.summary, path]));
    const bodyHash = digest(desired);
    if (current.value) {
      const saved = articlePlainText(current.value.document?.value);
      const owned = current.value.release_notice?.articles?.[item.id];
      if (owned?.input === notice && owned.body === digest(saved)) {
        articles.push({ id: item.id, path, profile: item.profile, action: "unchanged" });
        continue;
      }
      if (!owned || owned.body !== digest(saved)) {
        throw new Error(`The center article ${item.id} was edited after the release notice. Reconcile it before regenerating.`);
      }
    } else if (taken.length) {
      throw new Error(`The catalog already uses ${item.id} or ${path}.`);
    }
    const confidence = item.profile === "support" ? "work-in-progress" : undefined;
    const review = compileCenterReview({
      id: item.id,
      title: item.title,
      document,
      notes: notesWithStartedBy(current.value?.notes, startedByNote({ source: "Release", filename })),
      publishable: false,
      metadata: {
        ...(current.value || {}),
        ...profileFields(item.profile, confidence),
        release_notice: { articles: { [item.id]: { input: notice, body: bodyHash } } },
      },
    });
    writes.push({ path: articlePath, previous: current.text, next: json(review) });
    const existing = rows.find((row) => row?.id === item.id);
    const nextRow = { ...(existing || {}), id: item.id, path, category, updated: new Date().toISOString() };
    if (existing) Object.assign(existing, nextRow);
    else rows.push(nextRow);
    articles.push({ id: item.id, path, profile: item.profile, action: current.value ? "updated" : "created" });
  }
  const nextCatalog = json({ ...catalog, articles: rows });
  if (writes.length && nextCatalog !== catalogFile.text) {
    writes.push({ path: catalogPath, next: nextCatalog, previous: catalogFile.text });
  }
  return { updates, articles, writes };
};

export const generateReleaseNotes = async ({ inbox, center, pathPrefix = "/guides", category = "Guides", source }) => {
  const parsed = await readSource(source);
  const notes = releaseMarkdown(parsed);
  const { version, body } = notes;
  const plan = noticePlan(parsed, version);
  // The inbox file name sets the public address, so a file with the former name keeps it.
  const file = await readExisting(join(inbox, notes.formerFile)) === null ? notes.file : notes.formerFile;
  const path = join(inbox, file);
  const factsOnly = plan.facts.length > 0 && plan.articles.length === 0;
  const contents = `<!-- minimus-folio-release-notes.v1 version=${version} sha256=${digest(body)}${factsOnly ? " facts-only" : ""} -->\n${body}`;
  if (Buffer.byteLength(contents) > IMPORTED_DRAFT_MAX_BYTES) {
    throw new Error("The generated Markdown exceeds Folio's 2 MB import limit.");
  }
  const previous = await readExisting(path);
  let action = "unchanged";
  if (previous !== contents) {
    if (previous !== null) {
      const receipt = RECEIPT.exec(previous);
      if (!receipt || receipt[1] !== version || receipt[2] !== digest(previous.slice(receipt[0].length))) {
        throw new Error(`The inbox file ${file} contains authored edits or has a different owner. Keep a copy and reconcile it before regenerating.`);
      }
    }
    action = previous === null ? "created" : "updated";
  }
  // Validate the entire batch before touching the inbox or any center file.
  const { writes, ...notice } = await prepareReleaseNotice({ center, pathPrefix, category, sourcePath: source, version, plan });
  if (previous !== contents) await replaceCenterInput(path, contents, previous);
  if (writes.length) await mkdir(join(center, "articles"), { recursive: true });
  for (const write of writes) await replaceCenterInput(write.path, write.next, write.previous);
  return { version, file, path, action, ...notice };
};
