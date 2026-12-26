// Recognizes a renamed inbox file by its words, so the article keeps its ID, its approval history, and its old address.

import { basename } from "node:path";
import { articlePlainText } from "../article-package.js";

// Less than this in common is a new article. It is then up to a person to retire the old one.
const SAME_ARTICLE = 0.7;

// The words of an article, one entry for each block, so moving a paragraph does not count as a change.
const blocks = ({ title, document }) => {
  const found = [String(title || "").trim()];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (["paragraph", "heading", "codeBlock"].includes(node.type)) found.push(articlePlainText(node).replace(/\s+/gu, " ").trim());
    else if (Array.isArray(node.content)) node.content.forEach(walk);
    else if (node.attrs) found.push(JSON.stringify([node.type, node.attrs.alt, node.attrs.message, node.attrs.patternData]));
  };
  walk(document);
  return found.filter(Boolean);
};

const inCommon = (left, right) => {
  const count = new Map();
  for (const text of left) count.set(text, (count.get(text) || 0) + 1);
  let shared = 0;
  for (const text of right) {
    if (!count.get(text)) continue;
    count.set(text, count.get(text) - 1);
    shared += text.length;
  }
  const size = (list) => list.reduce((sum, text) => sum + text.length, 0);
  return (2 * shared) / (size(left) + size(right) || 1);
};

// `missing` are articles whose file is gone. `added` are files without an article. Both are { file, title, document }.
// Returns a map from the new file to the old one. A file that fits two articles equally well stays a new article.
export const matchMovedFiles = (missing, added) => {
  const words = new Map([...missing, ...added].map((item) => [item, blocks(item)]));
  const pairs = missing.flatMap((from) => added.map((to) => ({
    from, to, score: inCommon(words.get(from), words.get(to)), sameName: basename(from.file) === basename(to.file),
  }))).filter(({ score }) => score >= SAME_ARTICLE)
    .toSorted((left, right) => right.score - left.score || Number(right.sameName) - Number(left.sameName));
  const matched = new Map();
  const used = new Set();
  for (const pair of pairs) {
    if (matched.has(pair.to.file) || used.has(pair.from.file)) continue;
    const rival = pairs.some((other) => other !== pair && other.score === pair.score && other.sameName === pair.sameName
      && (other.to === pair.to ? !used.has(other.from.file) : other.from === pair.from && !matched.has(other.to.file)));
    if (rival) continue;
    matched.set(pair.to.file, pair.from.file);
    used.add(pair.from.file);
  }
  return matched;
};
