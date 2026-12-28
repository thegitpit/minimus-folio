import { articlePackageFilename, safeLinkDestination } from "./article-package.js";
import { persistableWriterDocumentJSON } from "./local-image-drop.js";
import { normalizeReviewNotes, reviewPublishable } from "./review-bundle.js";
import { compileArticleMarkdown } from "./scripts/article-markdown.js";
import { isStoryblokImportPayload, parseStoryblokImport } from "./storyblok-plugin.js";

export { compileArticleMarkdown };

export const IMPORTED_DRAFT_MAX_BYTES = 2 * 1024 * 1024;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_NODE_DEPTH = 64;
const MAX_NODE_COUNT = 20_000;

const textString = (value) => String(value ?? "");
const singleLine = (value) => textString(value).replace(/\s+/gu, " ").trim();

export const articleMarkdownFilename = (title, fallbackId = "untitled-article") => articlePackageFilename({
  article: { title, local_document_id: fallbackId },
}).replace(/-v1\.json$/u, ".md");

const sanitizePlainObject = (value, depth = 0) => {
  if (depth > MAX_NODE_DEPTH) throw new Error("Document nesting is too deep.");
  if (Array.isArray(value)) return value.map((item) => sanitizePlainObject(item, depth + 1));
  if (!value || typeof value !== "object") return value;
  const clean = {};
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    clean[key] = sanitizePlainObject(entry, depth + 1);
  }
  return clean;
};

const validateDocumentTree = (doc) => {
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || doc.type !== "doc") {
    return "Expected a Tiptap document with type \"doc\".";
  }
  if (!Array.isArray(doc.content)) {
    return "The document must include a content array.";
  }
  let count = 0;
  const walk = (node, depth) => {
    if (depth > MAX_NODE_DEPTH) return "Document nesting exceeds the supported limit.";
    count += 1;
    if (count > MAX_NODE_COUNT) return "Document exceeds the maximum supported node count.";
    if (!node || typeof node !== "object" || Array.isArray(node) || typeof node.type !== "string" || !node.type.trim()) {
      return "Every document node must be an object with a string type.";
    }
    if (node.marks !== undefined) {
      if (!Array.isArray(node.marks)) return "Node marks must be an array.";
      for (const mark of node.marks) {
        if (!mark || typeof mark !== "object" || typeof mark.type !== "string" || !mark.type.trim()) {
          return "Every mark must be an object with a string type.";
        }
      }
    }
    if (node.content !== undefined) {
      if (!Array.isArray(node.content)) return "Node content must be an array.";
      for (const child of node.content) {
        const error = walk(child, depth + 1);
        if (error) return error;
      }
    }
    return null;
  };
  for (const child of doc.content) {
    const error = walk(child, 1);
    if (error) return error;
  }
  return null;
};

export const parseImportedDraftJSON = (rawText, { maxBytes = IMPORTED_DRAFT_MAX_BYTES, storyblokMapping } = {}) => {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return { ok: false, error: "The selected file is empty." };
  }
  const byteLength = new TextEncoder().encode(rawText).length;
  if (byteLength > maxBytes) {
    return { ok: false, error: "This JSON file is larger than 2 MB and cannot be imported." };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Expected a JSON object exported from Minimus Folio, Tiptap, or Storyblok." };
  }

  let documentValue = null;
  let title = "";
  let documentId = null;
  let sourceFormat = "tiptap-json";
  let reviewNotes = null;
  let reviewFile = false;

  if (parsed.document?.format === "tiptap-json" && parsed.document?.value) {
    documentValue = parsed.document.value;
    title = typeof parsed.article?.title === "string" ? parsed.article.title.trim().slice(0, 240) : "";
    const rawId = typeof parsed.article?.local_document_id === "string" ? parsed.article.local_document_id.trim() : "";
    documentId = /^[a-z0-9-]+$/u.test(rawId) ? rawId : null;
    sourceFormat = typeof parsed.schema_version === "string" ? parsed.schema_version : "minimus-folio-json";
    reviewFile = true;
    const notes = parsed.notes;
    if (notes && typeof notes === "object" && !Array.isArray(notes)) reviewNotes = normalizeReviewNotes(notes);
  } else if (isStoryblokImportPayload(parsed)) {
    const sbImported = parseStoryblokImport(parsed, storyblokMapping ? { mapping: storyblokMapping } : {});
    if (!sbImported.ok) return sbImported;
    documentValue = sbImported.document;
    title = sbImported.title;
    documentId = sbImported.documentId;
    sourceFormat = sbImported.sourceFormat;
  } else if (parsed.type === "doc" && Array.isArray(parsed.content)) {
    documentValue = parsed;
    sourceFormat = "tiptap-doc";
  } else {
    return {
      ok: false,
      error: "This JSON file does not contain a Minimus Folio review export, Tiptap document, or Storyblok JSON.",
    };
  }

  let sanitized;
  try {
    sanitized = sanitizePlainObject(documentValue);
  } catch (error) {
    return { ok: false, error: error.message || "The document structure could not be read." };
  }

  const validationError = validateDocumentTree(sanitized);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const normalizedDoc = persistableWriterDocumentJSON(
    sanitized.content.length ? sanitized : { type: "doc", content: [{ type: "paragraph" }] },
  );

  return {
    ok: true,
    sourceFormat,
    title,
    documentId,
    document: normalizedDoc,
    reviewNotes,
    ...(reviewFile ? { publishable: reviewPublishable(parsed) } : {}),
  };
};

// Restores review notes and drops the browser ready flag. publishable stays on the import.
export const browserWorkflowFromReviewImport = (imported, workflow = null) => {
  const notesSource = imported?.reviewNotes && typeof imported.reviewNotes === "object" && !Array.isArray(imported.reviewNotes)
    ? imported.reviewNotes
    : workflow;
  const notes = normalizeReviewNotes(notesSource);
  const suggestionStatus = ["open", "accepted", "dismissed"].includes(workflow?.suggestion?.status)
    ? workflow.suggestion.status
    : "open";
  return {
    comments: notes.comments,
    activity: notes.activity,
    suggestion: { status: suggestionStatus },
    reviewStatus: "draft",
    readyMarkedAt: null,
  };
};

// ── Markdown (.md) → Tiptap document importer ────────────────────────────────

const unescapeMarkdown = (value) => String(value || "").replace(/\\([\\`*_{}[\]()#+\-!|>~.])/gu, "$1");

const pushInlineText = (target, text, marks) => {
  if (!text) return;
  const markList = marks.length ? marks.map((m) => (m.attrs ? { type: m.type, attrs: { ...m.attrs } } : { type: m.type })) : undefined;
  const prev = target.at(-1);
  if (prev?.type === "text" && JSON.stringify(prev.marks || []) === JSON.stringify(markList || [])) {
    prev.text += text;
    return;
  }
  target.push(markList ? { type: "text", text, marks: markList } : { type: "text", text });
};

const addUniqueMark = (marks, nextMark) => (
  marks.some((m) => m.type === nextMark.type) ? marks : [...marks, nextMark]
);

const parseMarkdownInline = (raw, marks = [], depth = 0) => {
  const input = String(raw || "");
  if (!input) return [];
  if (depth > 12) return [{ type: "text", text: unescapeMarkdown(input), ...(marks.length ? { marks } : {}) }];

  const out = [];
  let i = 0;

  while (i < input.length) {
    // Backslash escape
    if (input[i] === "\\" && i + 1 < input.length && /[\\`*_{}[\]()#+\-!|>~.]/u.test(input[i + 1])) {
      pushInlineText(out, input[i + 1], marks);
      i += 2;
      continue;
    }

    // Inline code span (`...`) — Writer disables `code` mark, so preserve literal text safely.
    if (input[i] === "`") {
      let tickEnd = i;
      while (tickEnd < input.length && input[tickEnd] === "`") tickEnd += 1;
      const fence = input.slice(i, tickEnd);
      const closeIndex = input.indexOf(fence, tickEnd);
      if (closeIndex !== -1) {
        let inner = input.slice(tickEnd, closeIndex);
        if (inner.length >= 2 && inner.startsWith(" ") && inner.endsWith(" ") && inner.trim()) {
          inner = inner.slice(1, -1);
        }
        pushInlineText(out, inner, marks);
        i = closeIndex + fence.length;
        continue;
      }
    }

    // Markdown link [label](href) or [label](<href>)
    if (input[i] === "[") {
      const rest = input.slice(i);
      const linkMatch = /^\[((?:\\.|[^\]\\])+)\]\((?:<([^>]+)>|([^\s)]+))\)/u.exec(rest);
      if (linkMatch) {
        const label = linkMatch[1];
        const href = (linkMatch[2] || linkMatch[3] || "").trim();
        const nextMarks = safeLinkDestination(href)
          ? addUniqueMark(marks, { type: "link", attrs: { href } })
          : marks;
        out.push(...parseMarkdownInline(label, nextMarks, depth + 1));
        i += linkMatch[0].length;
        continue;
      }
    }

    // Underline <u>...</u>
    if (input.slice(i, i + 3).toLowerCase() === "<u>") {
      const closeIndex = input.toLowerCase().indexOf("</u>", i + 3);
      if (closeIndex !== -1) {
        const inner = input.slice(i + 3, closeIndex);
        out.push(...parseMarkdownInline(inner, addUniqueMark(marks, { type: "underline" }), depth + 1));
        i = closeIndex + 4;
        continue;
      }
    }

    // Bold **...** or __...__
    if (input.startsWith("**", i) || input.startsWith("__", i)) {
      const delim = input.slice(i, i + 2);
      const closeIndex = input.indexOf(delim, i + 2);
      if (closeIndex > i + 2) {
        const inner = input.slice(i + 2, closeIndex);
        out.push(...parseMarkdownInline(inner, addUniqueMark(marks, { type: "bold" }), depth + 1));
        i = closeIndex + 2;
        continue;
      }
    }

    // Strikethrough ~~...~~ (preserve text safely since Writer disables strike mark)
    if (input.startsWith("~~", i)) {
      const closeIndex = input.indexOf("~~", i + 2);
      if (closeIndex > i + 2) {
        const inner = input.slice(i + 2, closeIndex);
        out.push(...parseMarkdownInline(inner, marks, depth + 1));
        i = closeIndex + 2;
        continue;
      }
    }

    // Italic *...* or _..._
    if ((input[i] === "*" || input[i] === "_") && input[i + 1] !== input[i]) {
      const delim = input[i];
      const prevChar = i > 0 ? input[i - 1] : " ";
      const canOpen = delim === "*" || !/[a-z0-9]/iu.test(prevChar);
      if (canOpen) {
        let closeIndex = i + 1;
        while (closeIndex < input.length) {
          if (input[closeIndex] === "\\") {
            closeIndex += 2;
            continue;
          }
          if (input[closeIndex] === delim && input[closeIndex - 1] !== " ") {
            const nextChar = input[closeIndex + 1] || " ";
            if (delim === "*" || !/[a-z0-9]/iu.test(nextChar)) break;
          }
          closeIndex += 1;
        }
        if (closeIndex < input.length && closeIndex > i + 1) {
          const inner = input.slice(i + 1, closeIndex);
          out.push(...parseMarkdownInline(inner, addUniqueMark(marks, { type: "italic" }), depth + 1));
          i = closeIndex + 1;
          continue;
        }
      }
    }

    pushInlineText(out, input[i], marks);
    i += 1;
  }

  return out;
};

const paragraphFromLines = (lines) => {
  const content = [];
  lines.forEach((rawLine, index) => {
    const hardBreak = / {2,}$/u.test(rawLine);
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    if (content.length && !hardBreak && index > 0 && content.at(-1)?.type !== "hardBreak") {
      pushInlineText(content, " ", []);
    }
    content.push(...parseMarkdownInline(trimmed));
    if (hardBreak && index < lines.length - 1) content.push({ type: "hardBreak" });
  });
  return content.length ? { type: "paragraph", content } : null;
};

const LIST_ITEM_RE = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/u;
const IMAGE_LINE_RE = /^!\[((?:\\.|[^\]\\])*)\]\((?:<([^>]+)>|([^\s)]+))(?:\s+"([^"]*)")?\)\s*$/u;

const parseMarkdownList = (lines, startIndex, baseIndent) => {
  const firstMatch = LIST_ITEM_RE.exec(lines[startIndex]);
  if (!firstMatch) return { node: null, nextIndex: startIndex };
  const ordered = Boolean(firstMatch[3]);
  const startNumber = ordered ? Math.max(1, Number(firstMatch[3]) || 1) : 1;
  const items = [];
  let i = startIndex;

  while (i < lines.length) {
    const match = LIST_ITEM_RE.exec(lines[i]);
    if (!match) break;
    const indent = match[1].replace(/\t/gu, "  ").length;
    const itemOrdered = Boolean(match[3]);
    if (indent < baseIndent) break;
    if (indent === baseIndent && itemOrdered !== ordered) break;
    if (indent > baseIndent) {
      // Nested list attached to previous item
      if (items.length) {
        const nested = parseMarkdownList(lines, i, indent);
        if (nested.node) items.at(-1).content.push(nested.node);
        i = nested.nextIndex;
        continue;
      }
      break;
    }

    const itemLines = [match[4]];
    i += 1;
    const itemContent = [];
    // Collect indented continuation lines (or nested lists)
    while (i < lines.length) {
      const nextLine = lines[i];
      if (!nextLine.trim()) {
        // Peek past blank line to see if list continues
        if (i + 1 < lines.length && LIST_ITEM_RE.test(lines[i + 1])) {
          const nextMatch = LIST_ITEM_RE.exec(lines[i + 1]);
          const nextIndent = nextMatch[1].replace(/\t/gu, "  ").length;
          if (nextIndent >= baseIndent) {
            i += 1;
            break;
          }
        }
        break;
      }
      const subMatch = LIST_ITEM_RE.exec(nextLine);
      if (subMatch) {
        const subIndent = subMatch[1].replace(/\t/gu, "  ").length;
        if (subIndent <= baseIndent) break;
        const para = paragraphFromLines(itemLines);
        if (para) itemContent.push(para);
        itemLines.length = 0;
        const nested = parseMarkdownList(lines, i, subIndent);
        if (nested.node) itemContent.push(nested.node);
        i = nested.nextIndex;
        continue;
      }
      const lineIndent = nextLine.match(/^\s*/u)[0].replace(/\t/gu, "  ").length;
      if (lineIndent > baseIndent) {
        itemLines.push(nextLine.trim());
        i += 1;
        continue;
      }
      break;
    }

    if (itemLines.length) {
      const para = paragraphFromLines(itemLines);
      if (para) itemContent.push(para);
    }
    items.push({
      type: "listItem",
      content: itemContent.length ? itemContent : [{ type: "paragraph" }],
    });
  }

  if (!items.length) return { node: null, nextIndex: startIndex + 1 };
  const node = ordered
    ? { type: "orderedList", ...(startNumber > 1 ? { attrs: { start: startNumber } } : {}), content: items }
    : { type: "bulletList", content: items };
  return { node, nextIndex: i };
};

const SECTION_OPEN_RE = /^<!--\s*minimus-folio-section:([a-z0-9-]+)\s+(\{.*\})\s*-->$/u;
const SECTION_CLOSE_RE = /^<!--\s*\/minimus-folio-section\s*-->$/u;
const clipText = (value, max = 2000) => textString(value).replace(/\s+/gu, " ").trim().slice(0, max);
const clipSteps = (value) => (Array.isArray(value) ? value : []).slice(0, 20).map((step) => ({
  instruction: clipText(step?.instruction, 4000),
  assetId: clipText(step?.assetId, 200),
})).filter((step) => step.instruction || step.assetId);
const clipCards = (value) => (Array.isArray(value) ? value : []).slice(0, 8).map((card) => ({
  heading: clipText(card?.heading),
  body: clipText(card?.body, 4000),
  assetId: clipText(card?.assetId, 200),
})).filter((card) => card.heading || card.body || card.assetId);

const restorePatternSection = (type, rawJson) => {
  let parsed;
  try {
    parsed = JSON.parse(String(rawJson).replaceAll("--\\u003e", "-->"));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  parsed = sanitizePlainObject(parsed);
  if (type === "warning" || type === "note") {
    return {
      patternType: "warning",
      message: clipText(parsed.message, 4000),
      patternData: {},
    };
  }
  if (type === "quick-answer") {
    return {
      patternType: type,
      message: "",
      patternData: {
        featureName: clipText(parsed.featureName),
        readerOutcome: clipText(parsed.readerOutcome, 4000),
        importantLimit: clipText(parsed.importantLimit, 4000),
      },
    };
  }
  if (type === "faq-group") {
    const entries = (Array.isArray(parsed.entries) ? parsed.entries : []).slice(0, 30).map((entry) => ({
      question: clipText(entry?.question),
      answer: clipText(entry?.answer, 4000),
    })).filter((entry) => entry.question || entry.answer);
    return { patternType: type, message: "", patternData: { entries } };
  }
  if (type === "navigation-procedure") {
    return {
      patternType: type,
      message: "",
      patternData: {
        startingArea: clipText(parsed.startingArea),
        destination: clipText(parsed.destination),
        action: clipText(parsed.action, 4000),
        screenshot: clipText(parsed.screenshot, 200),
        relatedArticle: clipText(parsed.relatedArticle),
      },
    };
  }
  if (type === "summary-card") {
    return {
      patternType: type,
      message: "",
      patternData: {
        heading: clipText(parsed.heading),
        body: clipText(parsed.body, 4000),
        assetId: clipText(parsed.assetId, 200),
      },
    };
  }
  if (type === "summary-with-steps") {
    return {
      patternType: type,
      message: "",
      patternData: {
        summary: clipText(parsed.summary),
        summaryCards: clipCards(parsed.summaryCards),
        steps: clipSteps(parsed.steps),
      },
    };
  }
  if (type === "expandable-detail") {
    return {
      patternType: type,
      message: "",
      patternData: {
        variant: parsed.variant === "how-why" ? "how-why" : "basic",
        title: clipText(parsed.title),
        summary: clipText(parsed.summary),
        body: clipText(parsed.body, 4000),
        purpose: clipText(parsed.purpose, 4000),
        whatToAdd: clipText(parsed.whatToAdd, 4000),
      },
    };
  }
  if (type === "step-by-step") {
    return {
      patternType: type,
      message: "",
      patternData: {
        summary: clipText(parsed.summary),
        steps: clipSteps(parsed.steps),
      },
    };
  }
  return null;
};

const patternBlockFromSection = (restored) => ({
  type: "patternBlock",
  attrs: {
    patternType: restored.patternType,
    message: restored.message,
    patternData: restored.patternData,
  },
});

export const parseImportedMarkdown = (rawText, { filename = "", maxBytes = IMPORTED_DRAFT_MAX_BYTES } = {}) => {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return { ok: false, error: "The selected Markdown file is empty." };
  }
  const byteLength = new TextEncoder().encode(rawText).length;
  if (byteLength > maxBytes) {
    return { ok: false, error: "This Markdown file is larger than 2 MB and cannot be imported." };
  }

  let normalized = rawText.replace(/\r\n?/gu, "\n");
  let title = "";
  let frontmatterTitle = "";
  let frontmatterProfile = "";
  let frontmatterCategory = "";
  let frontmatterJob = "";
  let frontmatterRelated = [];

  // Optional YAML frontmatter extraction (common in docs repos / Obsidian / Hugo)
  const frontmatterMatch = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(normalized);
  if (frontmatterMatch) {
    const block = frontmatterMatch[1];
    const titleMatch = /^title:\s*(?:"([^"]+)"|'([^']+)'|(.+))$/mu.exec(block);
    if (titleMatch) frontmatterTitle = singleLine(titleMatch[1] || titleMatch[2] || titleMatch[3]).slice(0, 240);
    const field = (key) => {
      const match = new RegExp(`^${key}:\\s*(?:"([^"]*)"|'([^']*)'|(.*))$`, "mu").exec(block);
      if (!match) return "";
      return singleLine(match[1] ?? match[2] ?? match[3] ?? "");
    };
    frontmatterProfile = field("profile");
    frontmatterCategory = field("category");
    frontmatterJob = field("job");
    frontmatterRelated = relatedFromFrontMatter(block);
    normalized = normalized.slice(frontmatterMatch[0].length);
  }

  const lines = normalized.split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const sectionMatch = SECTION_OPEN_RE.exec(trimmed);
    if (sectionMatch) {
      const restored = restorePatternSection(sectionMatch[1], sectionMatch[2]);
      let closeAt = -1;
      for (let cursor = i + 1; cursor < lines.length; cursor += 1) {
        const candidate = lines[cursor].trim();
        if (SECTION_OPEN_RE.test(candidate)) break;
        if (SECTION_CLOSE_RE.test(candidate)) {
          closeAt = cursor;
          break;
        }
      }
      if (restored && closeAt >= 0) {
        blocks.push(patternBlockFromSection(restored));
        i = closeAt + 1;
        continue;
      }
    }

    // HTML comments (e.g. exported protected-block comments)
    if (trimmed.startsWith("<!--")) {
      while (i < lines.length && !lines[i].includes("-->")) i += 1;
      i += 1;
      continue;
    }

    // Horizontal rules (Writer disables horizontalRule, so skip safely)
    if (/^(?:---+|\*\*\*+|___+)$/u.test(trimmed)) {
      i += 1;
      continue;
    }

    // Fenced code blocks (``` or ~~~) → preserve text safely as a paragraph with hard breaks
    const fenceMatch = /^(`{3,}|~{3,})/u.exec(trimmed);
    if (fenceMatch) {
      const fence = fenceMatch[1][0].repeat(fenceMatch[1].length);
      i += 1;
      const codeLines = [];
      while (i < lines.length && !lines[i].trim().startsWith(fence)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const content = [];
      codeLines.forEach((codeLine, idx) => {
        if (codeLine) content.push({ type: "text", text: codeLine });
        if (idx < codeLines.length - 1) content.push({ type: "hardBreak" });
      });
      if (content.length) blocks.push({ type: "paragraph", content });
      continue;
    }

    // Headings (# .. ######)
    const headingMatch = /^(#{1,6})\s+(.*?)\s*#*$/u.exec(trimmed);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      if (rawLevel === 1 && !title && blocks.length === 0) {
        title = unescapeMarkdown(headingText).replace(/\s+/gu, " ").trim().slice(0, 240);
      } else if (headingText) {
        const level = rawLevel <= 2 ? 2 : 3;
        const inline = parseMarkdownInline(headingText);
        if (inline.length) blocks.push({ type: "heading", attrs: { level }, content: inline });
      }
      i += 1;
      continue;
    }

    // Standalone image line ![alt](src)
    const imageMatch = IMAGE_LINE_RE.exec(trimmed);
    if (imageMatch) {
      const alt = unescapeMarkdown(imageMatch[1]).trim();
      const rawSrc = (imageMatch[2] || imageMatch[3] || "").trim();
      const src = safeLinkDestination(rawSrc) ? rawSrc : "";
      const imgTitle = unescapeMarkdown(imageMatch[4] || alt || "Image").trim();
      blocks.push({
        type: "assetBlock",
        attrs: {
          assetId: "",
          title: imgTitle,
          alt,
          src,
          width: "50",
          wrap: "none",
          crop: "original",
          focal: "center",
        },
      });
      i += 1;
      continue;
    }

    // Blockquotes (including Minimus Folio exported `> **Warning:** ...` callouts)
    if (trimmed.startsWith(">")) {
      const quoteTextLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteTextLines.push(lines[i].trim().replace(/^>\s?/u, ""));
        i += 1;
      }
      const joined = quoteTextLines.join("\n").trim();
      const warningMatch = /^\*\*Warning:\*\*\s*([\s\S]+)$/u.exec(joined);
      if (warningMatch) {
        blocks.push({
          type: "patternBlock",
          attrs: {
            patternType: "warning",
            message: unescapeMarkdown(warningMatch[1]).replace(/\s+/gu, " ").trim(),
            patternData: {},
          },
        });
      } else {
        const innerParas = [];
        let buf = [];
        const flushBuf = () => {
          if (!buf.length) return;
          const p = paragraphFromLines(buf);
          if (p) innerParas.push(p);
          buf = [];
        };
        for (const ql of quoteTextLines) {
          if (!ql.trim()) flushBuf();
          else buf.push(ql);
        }
        flushBuf();
        if (innerParas.length) blocks.push({ type: "blockquote", content: innerParas });
      }
      continue;
    }

    // Lists (bullet or ordered)
    if (LIST_ITEM_RE.test(line)) {
      const indent = line.match(/^\s*/u)[0].replace(/\t/gu, "  ").length;
      const parsedList = parseMarkdownList(lines, i, indent);
      if (parsedList.node) blocks.push(parsedList.node);
      i = Math.max(i + 1, parsedList.nextIndex);
      continue;
    }

    // Paragraph (consume consecutive prose lines)
    const paraLines = [];
    while (i < lines.length) {
      const next = lines[i];
      const nextTrimmed = next.trim();
      if (
        !nextTrimmed
        || nextTrimmed.startsWith("<!--")
        || /^(?:---+|\*\*\*+|___+)$/u.test(nextTrimmed)
        || /^(`{3,}|~{3,})/u.test(nextTrimmed)
        || /^#{1,6}\s+/u.test(nextTrimmed)
        || IMAGE_LINE_RE.test(nextTrimmed)
        || nextTrimmed.startsWith(">")
        || LIST_ITEM_RE.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    const para = paragraphFromLines(paraLines);
    if (para) blocks.push(para);
  }

  if (!title && frontmatterTitle) {
    title = frontmatterTitle;
  }
  if (!title && filename) {
    title = filename
      .replace(/\.(?:md|markdown|txt)$/iu, "")
      .replace(/[-_]+/gu, " ")
      .replace(/\s+/gu, " ")
      .trim()
      .slice(0, 240);
  }

  const doc = {
    type: "doc",
    content: blocks.length ? blocks : [{ type: "paragraph" }],
  };
  const validationError = validateDocumentTree(doc);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  return {
    ok: true,
    sourceFormat: "markdown",
    title,
    documentId: null,
    document: persistableWriterDocumentJSON(doc),
    profile: frontmatterProfile,
    category: frontmatterCategory,
    job: frontmatterJob,
    related: frontmatterRelated,
  };
};

const unquoteFrontMatter = (value) => {
  const text = String(value ?? "").trim();
  if (text.length >= 2 && ((text.startsWith("\"") && text.endsWith("\"")) || (text.startsWith("'") && text.endsWith("'")))) {
    return text.slice(1, -1).trim();
  }
  return text;
};

const storedRelatedName = (value) => {
  const text = unquoteFrontMatter(value).replace(/[?#].*$/u, "").replace(/\/+$/u, "").trim();
  if (!text || text.length > 240 || /[\u0000-\u001f\u007f]/u.test(text)) return "";
  return text;
};

// A related article is a catalog path or a center id. Other tokens are kept so
// publish can warn that the target is missing, instead of dropping the name.
export const relatedArticleNames = (values) => {
  const list = Array.isArray(values) ? values : typeof values === "string" ? [values] : [];
  const seen = new Set();
  const names = [];
  for (const value of list) {
    const name = storedRelatedName(value);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
};

const relatedFromFrontMatter = (block) => {
  const lines = String(block || "").split("\n");
  const raw = [];
  let listing = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!listing) {
      const match = /^related:\s*(.*)$/u.exec(line);
      if (!match) continue;
      const rest = match[1].trim();
      if (!rest) {
        listing = true;
        continue;
      }
      raw.push(rest);
      continue;
    }
    const item = /^\s*-\s+(\S.*)$/u.exec(line);
    if (item) {
      raw.push(item[1]);
      continue;
    }
    if (/^\s*$/u.test(line)) continue;
    listing = false;
    index -= 1;
  }
  return relatedArticleNames(raw);
};

export const parseImportedDraftFile = (rawText, { filename = "", maxBytes = IMPORTED_DRAFT_MAX_BYTES, storyblokMapping } = {}) => {
  const lower = String(filename || "").toLowerCase();
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return parseImportedMarkdown(rawText, { filename, maxBytes });
  }
  if (lower.endsWith(".json")) {
    return parseImportedDraftJSON(rawText, { maxBytes, storyblokMapping });
  }
  const trimmed = String(rawText || "").trim();
  if (/\.html?$/u.test(lower) || /^<(?:!doctype\s+html|html)\b/iu.test(trimmed)) {
    return { ok: false, error: "An HTML review report cannot restore a draft. Import the review JSON or Markdown file instead." };
  }
  if (trimmed.includes("\0")) {
    return { ok: false, error: "This is not a text file. Import a JSON or Markdown file." };
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return parseImportedDraftJSON(rawText, { maxBytes, storyblokMapping });
  }
  return parseImportedMarkdown(rawText, { filename, maxBytes });
};
