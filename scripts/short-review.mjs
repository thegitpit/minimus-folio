// A review a person can read in one screen. It is built from the same content the revision ID covers, so any
// change that needs a new approval shows up here, including tables, code, links, pictures, and block settings.

import { canonicalJSONString } from "./canonical-json.js";
import { publicationContent } from "./publication-revision.js";

// Enough of the ID to name one revision of one article.
export const SHORT_REVISION_LENGTH = 12;

const HASH = /^[a-f0-9]{64}$/u;
// Characters that move the cursor or reorder text could make a change look like something else in a terminal.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu;
export const visible = (text) => String(text).replace(HIDDEN, (character) => `\\u{${character.codePointAt(0).toString(16)}}`);

const parsed = (value) => {
  if (typeof value !== "string" || !/^\s*[[{]/u.test(value)) return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const SETTINGS = { stableAnchor: "anchor", contentHash: "file", hash: "file" };

// Every value inside an object, one "name: value" for each. Empty values are left out.
const settings = (raw, path = "") => {
  const value = parsed(raw);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => settings(item, path ? `${path}.${key}` : key));
  }
  if (value === null || value === undefined || value === "" || value === false) return [];
  return [`${SETTINGS[path] || path}: ${HASH.test(value) ? value.slice(0, SHORT_REVISION_LENGTH) : value}`];
};
const withSettings = (text, values) => (values.length ? `${text} [${values.join(", ")}]` : text);

const MARKS = { bold: "**", strong: "**", italic: "*", em: "*", underline: "__", code: "`" };
const inlineText = (nodes) => (nodes || []).map((node) => {
  if (node?.type === "hardBreak") return "\n";
  return (node?.marks || []).reduce((text, mark) => {
    if (mark?.type === "link") return `[${text}](${mark.attrs?.href ?? ""})`;
    const sign = MARKS[mark?.type];
    return sign ? `${sign}${text}${sign}` : withSettings(text, [`${mark?.type}`, ...settings(mark?.attrs)]);
  }, String(node?.text ?? ""));
}).join("");

const isInline = (node) => node?.type === "text" || node?.type === "hardBreak";
const isTextBlock = (node) => ["paragraph", "heading", "codeBlock"].includes(node?.type)
  && (node.content || []).every(isInline);
const isPlainRow = (node) => node?.type === "tableRow" && node.content?.length > 0
  && node.content.every((cell) => cell?.content?.length === 1 && cell.content[0].type === "paragraph"
    && isTextBlock(cell.content[0]) && !settings(cell.content[0].attrs).length);

const PREFIX = { listItem: "- ", blockquote: "> " };
const NAMES = { patternBlock: "Section pattern", managedBlock: "Protected block", horizontalRule: "Divider" };

// What one block says, as the lines a person reads.
const blockText = (node, parents) => {
  const attrs = { ...node.attrs };
  const prefix = parents.map(({ type }) => PREFIX[type] || "").join("");
  if (isPlainRow(node)) {
    const cells = node.content.map((cell) => withSettings(
      inlineText(cell.content[0].content).replaceAll("\n", " / "),
      settings(cell.attrs).filter((value) => !["colspan: 1", "rowspan: 1"].includes(value)),
    ));
    return [withSettings(`| ${cells.join(" | ")} |`, settings(attrs))];
  }
  if (node.type === "codeBlock") {
    const lines = (node.content || []).map((child) => child.text ?? "\n").join("").split("\n");
    return lines.map((line, index) => withSettings(`${prefix}    ${line}`, index ? [] : settings(attrs)));
  }
  if (isTextBlock(node)) {
    const { level, templateGuidance, ...rest } = attrs;
    const mark = node.type === "heading" ? `${"#".repeat(Number(level) || 1)} ` : "";
    const guidance = templateGuidance === true ? "(guidance, not published) " : "";
    const [first, ...lines] = inlineText(node.content).split("\n");
    return [withSettings(`${prefix}${mark}${guidance}${first}`, settings(rest)), ...lines.map((line) => `${prefix}${line}`)];
  }
  if (node.type === "assetBlock") {
    const { alt, ...rest } = attrs;
    return [withSettings(`${prefix}Image: ${alt || "no alt text"}`, settings(rest))];
  }
  const name = `${prefix}${NAMES[node.type] || node.type}`;
  const values = settings(attrs);
  return values.length ? values.map((value) => `${name} ${value}`) : [name];
};

// The smallest parts of a document in reading order. A part's key holds the block itself and the blocks that open with
// it, so two documents have the same keys only when they are the same document.
const documentParts = (document) => {
  const parts = [];
  const walk = (node, parents, opened) => {
    const children = node?.content || [];
    if (isInline(node) || isTextBlock(node) || isPlainRow(node) || !children.length) {
      const around = parents.map((parent, index) => [parent.type, index >= parents.length - opened.length]);
      const text = isInline(node) ? [inlineText([node])] : blockText(node || {}, parents);
      parts.push({
        key: canonicalJSONString([around, opened, node ?? null]),
        lines: text.map((line, index) => (index ? line : withSettings(line, opened.flatMap(({ type, attrs }) => (
          settings(attrs).map((value) => `${type} ${value}`)
        ))))),
      });
      return;
    }
    const { content: _, ...own } = node;
    children.forEach((child, index) => walk(child, [...parents, node], index ? [] : [...opened, own]));
  };
  const { content = [], ...root } = document || {};
  for (const node of content) walk(node, [], []);
  parts.push({ key: canonicalJSONString(["document", root]), lines: [withSettings("Document", settings(root))] });
  return parts;
};

const FIELDS = { title: "Title", path: "Address", category: "Category", related: "Related articles", id: "Article ID" };

const contentParts = (article) => {
  const { document, screenshots = [], ...fields } = publicationContent(article);
  return [
    ...Object.entries(fields).map(([field, value]) => ({
      field,
      key: canonicalJSONString([field, value]),
      lines: [`${FIELDS[field] || field}: ${[value].flat().join(", ")}`],
    })),
    ...screenshots.map((shot) => ({
      key: canonicalJSONString(["screenshot", shot]),
      lines: [withSettings(`Picture: ${shot.alt || "no alt text"}`, settings({ ...shot, alt: "", hash: shot.hash || "missing" }))],
    })),
    ...documentParts(document),
  ];
};

// Runs that differ between two lists, by the longest common subsequence. Each run is [fromA, toA, fromB, toB].
const changedRuns = (a, b) => {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA -= 1; endB -= 1; }
  const rows = endA - start;
  const columns = endB - start;
  if (!rows && !columns) return [];
  // Two very different long articles are shown as one replaced run, which keeps memory small and still shows it all.
  if (rows * columns > 4_000_000) return [[start, endA, start, endB]];
  const width = columns + 1;
  const common = new Uint32Array((rows + 1) * width);
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = columns - 1; j >= 0; j -= 1) {
      common[i * width + j] = a[start + i] === b[start + j]
        ? common[(i + 1) * width + j + 1] + 1
        : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
    }
  }
  const runs = [];
  let i = 0;
  let j = 0;
  while (i < rows || j < columns) {
    const from = [i, j];
    while ((i < rows || j < columns) && !(i < rows && j < columns && a[start + i] === b[start + j])) {
      if (j >= columns || (i < rows && common[(i + 1) * width + j] >= common[i * width + j + 1])) i += 1;
      else j += 1;
    }
    if (i > from[0] || j > from[1]) runs.push([start + from[0], start + i, start + from[1], start + j]);
    while (i < rows && j < columns && a[start + i] === b[start + j]) { i += 1; j += 1; }
  }
  return runs;
};

const rows = (parts) => parts.flatMap((part) => part.lines.map((line) => ({ line, part })));

// "-" is approved text that goes away, "+" is new text, and "~" reads the same but still needs a new approval.
export const reviewChanges = (before, after) => {
  const [old, next] = [contentParts(before), contentParts(after)];
  return changedRuns(old.map(({ key }) => key), next.map(({ key }) => key)).map(([fromA, toA, fromB, toB]) => {
    const [removed, added] = [rows(old.slice(fromA, toA)), rows(next.slice(fromB, toB))];
    const end = [removed.length, removed.length, added.length, added.length];
    const shown = new Set();
    const output = [];
    let [i, j] = [0, 0];
    for (const [a1, a2, b1, b2] of [...changedRuns(removed.map(({ line }) => line), added.map(({ line }) => line)), end]) {
      for (; j < b1; i += 1, j += 1) output.push({ line: added[j].line, same: [removed[i].part, added[j].part] });
      for (const [sign, changed] of [["-", removed.slice(a1, a2)], ["+", added.slice(b1, b2)]]) {
        for (const { line, part } of changed) {
          shown.add(part);
          output.push({ line: `${sign} ${line}` });
        }
      }
      [i, j] = [a2, b2];
    }
    // A matching line is listed once for its block, and only when no other line shows that the block changed.
    return output.flatMap(({ line, same }) => {
      if (!same) return [line];
      if (same.some((part) => shown.has(part))) return [];
      same.forEach((part) => shown.add(part));
      return [`~ ${line} (same text, different layout or settings)`];
    });
  });
};

// The whole article, for one that has no approved content to compare. Its title and ID are printed above it.
export const reviewText = (article) => contentParts(article).slice(0, -1)
  .flatMap(({ field, lines }) => (["id", "title"].includes(field) ? [] : lines));
