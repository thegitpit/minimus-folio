// The publication revision is the hash publish already checks. The page and
// the publisher must build the same JSON. Each side supplies the hash.

import { canonicalJSONString } from "./canonical-json.js";
import { revisionScreenshots } from "./screenshot-slot.js";

const APPROVED = /^[a-f0-9]{64}$/u;

export const relatedNames = (value) => {
  const list = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const seen = new Set();
  const names = [];
  for (const entry of list) {
    let text = String(entry ?? "").trim();
    if (text.length >= 2 && ((text.startsWith("\"") && text.endsWith("\"")) || (text.startsWith("'") && text.endsWith("'")))) {
      text = text.slice(1, -1).trim();
    }
    text = text.replace(/[?#].*$/u, "").replace(/\/+$/u, "").trim();
    if (!text || text.length > 240 || /[\u0000-\u001f\u007f]/u.test(text) || seen.has(text)) continue;
    seen.add(text);
    names.push(text);
  }
  return names;
};

export const publicationContent = ({ id, path, title, category, document, related, screenshots }) => {
  const content = { id, path, title, category, document };
  const names = relatedNames(related);
  if (names.length) content.related = names;
  if (Array.isArray(screenshots) && screenshots.length) content.screenshots = screenshots;
  return content;
};

export const publicationCanonicalJSON = (article) => canonicalJSONString(publicationContent(article));

export const sha256Hex = async (text) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const verifiedSet = (verifiedHashes) => (
  verifiedHashes instanceof Set ? verifiedHashes : new Set(verifiedHashes || [])
);

export const verifiedScreenshotRecords = (slots, articleId, verifiedHashes) => {
  const verified = verifiedSet(verifiedHashes);
  return revisionScreenshots(slots, articleId).map((record) => (
    verified.has(record.hash) ? record : { ...record, hash: "" }
  ));
};

export const reviewQueueReason = ({ inboxFile, releaseNotice, pictureOnly }) => {
  if (pictureOnly) return "Screenshot";
  const file = String(inboxFile || "").trim();
  if (file) return file;
  const updates = releaseNotice?.updates;
  if (updates && typeof updates === "object" && !Array.isArray(updates)) {
    const version = Object.keys(updates)[0];
    if (version) return `Release ${version}`;
  }
  const facts = releaseNotice?.facts;
  if (facts && typeof facts === "object" && !Array.isArray(facts) && Object.keys(facts).length) return "Release fact";
  const articles = releaseNotice?.articles;
  if (articles && typeof articles === "object" && !Array.isArray(articles) && Object.keys(articles).length) return "Release note";
  return "";
};

const blocksPublish = (article) => article?.profile === "support" && article?.confidence !== "validated";

export const articleForReviewQueue = (article) => ({
  id: article.id,
  path: article.catalogRow?.path || article.path || "",
  title: article.title || article.id,
  category: String(article.catalogRow?.category || article.category || "").replace(/\s+/gu, " ").trim(),
  document: article.document && typeof article.document === "object"
    ? article.document
    : { type: "doc", content: [] },
  related: article.metadata?.related ?? article.related,
  publishable: article.publishable === true,
  approvedRevision: article.metadata?.approved_revision ?? article.approvedRevision ?? "",
  inboxFile: article.metadata?.inbox_source?.file || article.inboxFile || "",
  releaseNotice: article.metadata?.release_notice ?? article.releaseNotice,
  profile: article.metadata?.profile ?? article.profile,
  confidence: article.metadata?.confidence ?? article.confidence,
});

export const centerReviewQueue = async ({ articles, slots, verifiedHashes, hashHex = sha256Hex } = {}) => {
  const rows = [];
  for (const source of articles || []) {
    const article = articleForReviewQueue(source);
    if (!article.publishable || blocksPublish(article)) continue;
    const screenshots = verifiedScreenshotRecords(slots, article.id, verifiedHashes);
    const currentJSON = publicationCanonicalJSON({ ...article, screenshots });
    const wordsJSON = publicationCanonicalJSON({ ...article, screenshots: [] });
    const current = await hashHex(currentJSON);
    const wordsOnly = await hashHex(wordsJSON);
    const approved = String(article.approvedRevision || "").trim().toLowerCase();
    if (approved === current) continue;
    const pictureOnly = APPROVED.test(approved) && approved === wordsOnly && wordsOnly !== current;
    rows.push({
      id: article.id,
      title: article.title,
      status: APPROVED.test(approved) ? "stale" : "missing",
      reason: reviewQueueReason({
        inboxFile: article.inboxFile,
        releaseNotice: article.releaseNotice,
        pictureOnly,
      }),
    });
  }
  return rows;
};
