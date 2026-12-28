// Finds and replaces the sentence an article uses to state a fact.
import { articlePlainText } from "../article-package.js";
import { searchContent } from "./search-content.js";

const SIMILAR = 0.8;

const normalize = (text) => String(text ?? "").replace(/\s+/gu, " ").trim();
const reviewDocument = (review) => [review?.document?.value, review?.document].find((value) => value?.type === "doc") || null;

export const isFullSentence = (text) => (
  typeof text === "string" && text.length >= 20 && text.length <= 400 && /[.!?]$/u.test(text)
);

const overlaps = (one, other) => one.includes(other) || other.includes(one);

export const readReplaces = (value, statement, field) => {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`Supply replaces as an array of earlier sentences for ${field}.`);
  return [...new Set(value.map((item) => {
    const sentence = typeof item === "string" ? normalize(item) : "";
    if (!isFullSentence(sentence)) throw new Error(`Use one full sentence for each item in ${field}.replaces.`);
    if (overlaps(sentence, statement)) throw new Error(`A sentence in ${field}.replaces overlaps the current sentence.`);
    return sentence;
  }))];
};

// Saved articles can contain guidance that public search and reader copies omit.
const passagesOf = (review, options) => [
  normalize(review?.article?.title),
  ...searchContent(reviewDocument(review), options).passages,
];

// Inline marks can split a sentence, but separate blocks cannot complete one another.
export const statesSentence = (review, sentence) =>
  passagesOf(review, { includeGuidance: true }).some((passage) => passage.includes(sentence));

// Preserve the old conservative check for leftover wording. Split text can
// block an automatic replacement, but cannot establish a positive match.
export const mayContainEarlier = (review, sentence) =>
  statesSentence(review, sentence)
  || normalize(`${review?.article?.title || ""} ${articlePlainText(reviewDocument(review))}`).includes(sentence);

// Folio records each sentence it drafts for a fact, so a later change knows what to replace.
const recordedSentences = (review, factId) => {
  const recorded = review?.release_notice?.statements?.[factId];
  return Array.isArray(recorded) ? recorded.filter(isFullSentence) : [];
};

export const recordSentences = (review, factId, sentences) => {
  const added = sentences.filter(isFullSentence);
  return [...recordedSentences(review, factId).filter((sentence) => !added.includes(sentence)), ...new Set(added)];
};

// A sentence that another fact now states is not an earlier version of this one.
export const earlierSentences = (review, { factId, statement, replaces = [], others = [] }) => (
  [...new Set([...replaces, ...recordedSentences(review, factId)])]
    .filter((sentence) => !overlaps(sentence, statement) && mayContainEarlier(review, sentence))
    .filter((sentence) => !others.some((other) => other.includes(sentence)))
);

const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

// The share of the statement's words that the sentence repeats in the same order.
const overlap = (statement, sentence) => {
  let row = new Array(sentence.length + 1).fill(0);
  for (const word of statement) {
    const next = [0];
    for (let index = 0; index < sentence.length; index += 1) {
      next.push(word === sentence[index] ? row[index] + 1 : Math.max(row[index + 1], next[index]));
    }
    row = next;
  }
  return row.at(-1) / statement.length;
};

// A near copy of the statement is probably an outdated version of it. This is a question for a person, not an answer.
export const similarSentence = (review, { statement, others = [] }) => {
  const stated = statesSentence(review, statement);
  const target = words(statement);
  let best = null;
  for (const sentence of passagesOf(review).flatMap((passage) => passage.split(/(?<=[.!?])\s+/u))) {
    if (sentence.includes(statement) || others.some((other) => sentence.includes(other))) continue;
    const score = overlap(target, words(sentence));
    if (score < SIMILAR || (stated && score === 1) || (best && best.score >= score)) continue;
    best = { sentence, score };
  }
  return best?.sentence || "";
};

const inlineLength = (node) => (node.type === "text" ? node.text.length : node.type === "hardBreak" ? 1 : 0);

const spliceInline = (nodes, start, end, text) => {
  const parts = [];
  let at = 0;
  let placed = false;
  for (const node of nodes) {
    const from = at;
    at += inlineLength(node);
    if (at <= start || from >= end) {
      parts.push(node);
      continue;
    }
    if (node.type !== "text") continue;
    parts.push({ ...node, text: node.text.slice(0, Math.max(0, start - from)) });
    if (!placed) parts.push({ ...node, text });
    placed = true;
    parts.push({ ...node, text: node.text.slice(end - from) });
  }
  const merged = [];
  for (const part of parts) {
    if (part.type === "text" && !part.text) continue;
    const last = merged.at(-1);
    if (part.type === "text" && last?.type === "text" && JSON.stringify(last.marks || []) === JSON.stringify(part.marks || [])) {
      merged[merged.length - 1] = { ...last, text: last.text + part.text };
    } else merged.push(part);
  }
  return merged;
};

// Only the words that differ change, so bold text and links around them stay.
const changedWords = (before, after) => {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head += 1;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before.at(-1 - tail) === after.at(-1 - tail)) tail += 1;
  if (before.length === head + tail || after.length === head + tail) {
    if (head) head -= 1;
    else tail -= 1;
  }
  return { head, last: before.length - tail - 1, text: after.slice(head, after.length - tail).join(" ") };
};

const replaceInline = (nodes, sentence, statement) => {
  const before = sentence.split(" ");
  const change = changedWords(before, statement.split(" "));
  const pattern = new RegExp(before.map((word) => word.replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&")).join("\\s+"), "gu");
  const flat = nodes.map((node) => (node.type === "text" ? node.text : node.type === "hardBreak" ? "\n" : "")).join("");
  // Work from the end so an earlier match keeps its position.
  return [...flat.matchAll(pattern)].reverse().reduce((content, match) => {
    const found = [...match[0].matchAll(/\S+/gu)];
    const start = match.index + found[change.head].index;
    const end = match.index + found[change.last].index + found[change.last][0].length;
    return spliceInline(content, start, end, change.text);
  }, nodes);
};

export const replaceSentence = (node, sentence, statement) => {
  if (!Array.isArray(node?.content)) return node;
  const inline = node.content.some((child) => child?.type === "text");
  return {
    ...node,
    content: inline
      ? replaceInline(node.content, sentence, statement)
      : node.content.map((child) => replaceSentence(child, sentence, statement)),
  };
};
