/**
 * Generic Storyblok export/import plugin for Minimus Folio.
 *
 * Offline-first, zero network calls, zero single-space hardcoded schemas.
 * Supports:
 *   1. Storyblok Richtext v2 JSON export & import (works in any Storyblok space).
 *   2. Configurable flat Storyblok Blok mapping export & Storyblok Story JSON import
 *      (preserving unknown custom bloks verbatim as managedBlock nodes).
 */
import { canonicalPatternType } from "./section-editor/pattern-definitions.js";
import { safeLinkDestination } from "./article-package.js";

export const STORYBLOK_RICHTEXT_FORMAT = "storyblok-richtext.v2";
export const STORYBLOK_BLOKS_FORMAT = "storyblok-story-bloks.v1";
export const STORYBLOK_MAPPING_STORAGE_KEY = "folio.demo.guides.storyblok-mapping.v1";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const DEFAULT_STORYBLOK_BLOK_MAPPING = Object.freeze({
  pageComponent: "article",
  titleField: "title",
  bodyField: "body",
  body: Object.freeze({ component: "richtext_block", field: "content" }),
  heading: Object.freeze({ component: "heading_block", textField: "text", levelField: "level" }),
  image: Object.freeze({ component: "image_block", srcField: "filename", altField: "alt", titleField: "title" }),
  warning: Object.freeze({ component: "callout_block", bodyField: "body", kindField: "kind" }),
  summaryWithSteps: Object.freeze({
    component: "how_to_section",
    headingField: "heading",
    bodyField: "body",
    stepsField: "steps",
    stepComponent: "how_to_step",
    stepInstructionField: "instruction",
    stepImageField: "image",
  }),
  quickAnswer: Object.freeze({
    component: "quick_answer",
    featureField: "feature_name",
    outcomeField: "reader_outcome",
    limitField: "important_limit",
  }),
  faqGroup: Object.freeze({
    component: "faq_group",
    itemsField: "items",
    itemComponent: "faq_item",
    questionField: "question",
    answerField: "answer",
  }),
  navigationProcedure: Object.freeze({
    component: "navigation_steps",
    startField: "starting_area",
    destinationField: "destination",
    actionField: "action",
    relatedField: "related_article",
  }),
});

export const STORYBLOK_MAPPING_PRESETS = Object.freeze([
  Object.freeze({
    id: "default",
    label: "Default Bloks",
    description: "Standard snake_case Storyblok bloks (article, richtext_block, heading_block).",
    mapping: DEFAULT_STORYBLOK_BLOK_MAPPING,
  }),
  Object.freeze({
    id: "help-center",
    label: "Help Center Bloks",
    description: "Knowledge-base naming (help_article, body_text, section_heading, screenshot).",
    mapping: Object.freeze({
      ...DEFAULT_STORYBLOK_BLOK_MAPPING,
      pageComponent: "help_article",
      body: Object.freeze({ component: "body_text", field: "article_text" }),
      heading: Object.freeze({ component: "section_heading", textField: "title", levelField: "level" }),
      image: Object.freeze({ component: "screenshot", srcField: "asset", altField: "alt", titleField: "caption" }),
      warning: Object.freeze({ component: "warning_callout", bodyField: "message", kindField: "tone" }),
    }),
  }),
  Object.freeze({
    id: "minimal-page",
    label: "Minimal Page Bloks",
    description: "Short generic blok names (page, rich_text, heading, image, notice).",
    mapping: Object.freeze({
      ...DEFAULT_STORYBLOK_BLOK_MAPPING,
      pageComponent: "page",
      body: Object.freeze({ component: "rich_text", field: "text" }),
      heading: Object.freeze({ component: "heading", textField: "text", levelField: "level" }),
      image: Object.freeze({ component: "image", srcField: "filename", altField: "alt", titleField: "title" }),
      warning: Object.freeze({ component: "notice", bodyField: "body", kindField: "type" }),
    }),
  }),
]);

const textString = (value) => String(value ?? "");
const singleLine = (value) => textString(value).replace(/\s+/gu, " ").trim();

const parsePatternData = (value) => {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const safeParseJSON = (value) => {
  if (!value || typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const sanitizeObject = (value, depth = 0) => {
  if (depth > 32) return null;
  if (Array.isArray(value)) return value.map((item) => sanitizeObject(item, depth + 1));
  if (!value || typeof value !== "object") return value;
  const clean = {};
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    clean[key] = sanitizeObject(entry, depth + 1);
  }
  return clean;
};

// Deterministic UUID-shaped _uid for reproducible, Storyblok-compatible blok IDs.
const deterministicUid = (seed) => {
  const input = String(seed || "storyblok");
  const hash32 = (salt) => {
    let h = 0x811c9dc5 ^ salt;
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  };
  const a = hash32(0x13579bdf);
  const b = hash32(0x2468ace0);
  const c = hash32(0x9e3779b9);
  const d = hash32(0x7f4a7c15);
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-8${c.slice(1, 4)}-${c.slice(4, 8)}${d}`;
};

const templateGuidanceParagraph = (node) => node?.type === "paragraph" && node.attrs?.templateGuidance === true;

const omitTemplateGuidance = (node) => {
  if (templateGuidanceParagraph(node)) return null;
  if (!Array.isArray(node?.content)) return node;
  let changed = false;
  const content = [];
  for (const child of node.content) {
    const next = omitTemplateGuidance(child);
    if (next !== child) changed = true;
    if (next) content.push(next);
  }
  if (!changed) return node;
  if (node.type === "listItem" && !content.length) return null;
  if ((node.type === "bulletList" || node.type === "orderedList") && !content.length) return null;
  return { ...node, content };
};

const buildAssetMap = (assets = []) => new Map(
  (Array.isArray(assets) ? assets : [])
    .filter((asset) => asset && asset.id !== undefined)
    .map((asset) => [String(asset.id), asset]),
);

const resolveImageInfo = (attrs = {}, assetById = new Map()) => {
  const asset = assetById.get(String(attrs.assetId || ""));
  const src = singleLine(asset?.originalUrl || asset?.src || attrs.src || asset?.filename || attrs.filename || "");
  const alt = singleLine(attrs.alt || asset?.alt || attrs.title || asset?.title || "");
  const title = singleLine(attrs.title || asset?.title || "");
  return { src, alt, title, assetId: singleLine(attrs.assetId || "") };
};

const parseRawStoryblokBlok = (rawSource) => {
  const parsed = safeParseJSON(rawSource);
  if (!parsed || Array.isArray(parsed) || typeof parsed.component !== "string" || !parsed.component.trim()) {
    return null;
  }
  return sanitizeObject(parsed);
};

// ── Tiptap → Storyblok Richtext v2 conversion ────────────────────────────────

const tiptapMarkToStoryblok = (mark) => {
  if (!mark || typeof mark !== "object") return null;
  if (["bold", "italic", "underline", "strike", "code"].includes(mark.type)) {
    return { type: mark.type };
  }
  if (mark.type === "strong") return { type: "bold" };
  if (mark.type === "em") return { type: "italic" };
  if (mark.type === "link") {
    const rawHref = singleLine(mark.attrs?.href);
    if (!rawHref || !safeLinkDestination(rawHref)) return null;
    const isEmail = /^mailto:/iu.test(rawHref);
    return {
      type: "link",
      attrs: {
        href: isEmail ? rawHref.replace(/^mailto:/iu, "") : rawHref,
        linktype: isEmail ? "email" : "url",
        uuid: null,
        anchor: null,
        target: mark.attrs?.target === "_blank" ? "_blank" : "_self",
      },
    };
  }
  return null;
};

const textNode = (text, marks = []) => {
  const value = textString(text);
  if (!value) return null;
  const node = { type: "text", text: value };
  if (marks.length) node.marks = marks;
  return node;
};

const paragraphOf = (nodes) => {
  const content = (Array.isArray(nodes) ? nodes : [nodes]).filter(Boolean);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
};

const headingOf = (level, text) => {
  const clean = singleLine(text);
  if (!clean) return null;
  return {
    type: "heading",
    attrs: { level: Math.min(6, Math.max(1, Number(level) || 2)) },
    content: [{ type: "text", text: clean }],
  };
};

const imageRichtextNode = (info) => {
  if (!info.src && !info.alt) return null;
  return {
    type: "image",
    attrs: {
      src: info.src,
      alt: info.alt,
      title: info.title,
    },
  };
};

const patternToStoryblokRichtextNodes = (attrs = {}, assetById = new Map()) => {
  const type = canonicalPatternType(singleLine(attrs.patternType || "warning"));
  const message = textString(attrs.message).trim();
  const data = parsePatternData(attrs.patternData);

  if (type === "warning") {
    const body = message || textString(data.body || data.message).trim();
    if (!body) return [];
    return [{
      type: "blockquote",
      content: [paragraphOf([
        textNode("Warning: ", [{ type: "bold" }]),
        textNode(body),
      ])],
    }];
  }

  if (type === "quick-answer") {
    const nodes = [headingOf(3, "Quick answer")];
    const feature = singleLine(data.featureName);
    const outcome = textString(data.readerOutcome).trim();
    const limit = textString(data.importantLimit).trim();
    if (feature && outcome) {
      nodes.push(paragraphOf([textNode(`${feature}: `, [{ type: "bold" }]), textNode(outcome)]));
    } else if (outcome) {
      nodes.push(paragraphOf([textNode(outcome)]));
    }
    if (limit) {
      nodes.push({
        type: "bullet_list",
        content: [{
          type: "list_item",
          content: [paragraphOf([textNode("Important limit: ", [{ type: "bold" }]), textNode(limit)])],
        }],
      });
    }
    return nodes.filter(Boolean);
  }

  if (type === "summary-with-steps") {
    const nodes = [];
    const cards = Array.isArray(data.summaryCards) ? data.summaryCards : [];
    for (const card of cards) {
      if (singleLine(card?.heading)) nodes.push(headingOf(3, card.heading));
      if (textString(card?.body).trim()) nodes.push(paragraphOf([textNode(textString(card.body).trim())]));
      if (card?.assetId) {
        const img = imageRichtextNode(resolveImageInfo({ assetId: card.assetId }, assetById));
        if (img) nodes.push(img);
      }
    }
    const steps = Array.isArray(data.steps) ? data.steps : [];
    const items = steps
      .map((step) => {
        const content = [];
        const instruction = textString(step?.instruction).trim();
        if (instruction) content.push(paragraphOf([textNode(instruction)]));
        if (step?.assetId) {
          const img = imageRichtextNode(resolveImageInfo({ assetId: step.assetId }, assetById));
          if (img) content.push(img);
        }
        return content.length ? { type: "list_item", content } : null;
      })
      .filter(Boolean);
    if (items.length) nodes.push({ type: "ordered_list", content: items });
    return nodes.filter(Boolean);
  }

  if (type === "faq-group") {
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const nodes = [];
    for (const entry of entries) {
      const q = singleLine(entry?.question);
      const a = textString(entry?.answer).trim();
      if (q) nodes.push(paragraphOf([textNode(q, [{ type: "bold" }])]));
      if (a) nodes.push(paragraphOf([textNode(a)]));
    }
    return nodes.length ? [headingOf(3, "Frequently asked questions"), ...nodes].filter(Boolean) : [];
  }

  if (type === "navigation-procedure") {
    const steps = [
      singleLine(data.startingArea) ? `Open ${singleLine(data.startingArea)}` : "",
      singleLine(data.destination) ? `Choose ${singleLine(data.destination)}` : "",
      textString(data.action).trim(),
    ].filter(Boolean);
    const nodes = [headingOf(3, "Navigate there")];
    if (steps.length) {
      nodes.push({
        type: "ordered_list",
        content: steps.map((step) => ({ type: "list_item", content: [paragraphOf([textNode(step)])] })),
      });
    }
    if (singleLine(data.screenshot)) {
      const img = imageRichtextNode(resolveImageInfo({ assetId: data.screenshot }, assetById));
      if (img) nodes.push(img);
    }
    if (singleLine(data.relatedArticle)) {
      nodes.push(paragraphOf([textNode("Related: ", [{ type: "bold" }]), textNode(singleLine(data.relatedArticle))]));
    }
    return nodes.filter(Boolean);
  }

  if (type === "summary-card") {
    const nodes = [];
    if (singleLine(data.heading)) nodes.push(headingOf(3, data.heading));
    if (textString(data.body).trim()) nodes.push(paragraphOf([textNode(textString(data.body).trim())]));
    if (data.assetId) {
      const img = imageRichtextNode(resolveImageInfo({ assetId: data.assetId }, assetById));
      if (img) nodes.push(img);
    }
    return nodes.filter(Boolean);
  }

  if (type === "expandable-detail") {
    const nodes = [];
    if (singleLine(data.title || data.summary)) nodes.push(headingOf(3, data.title || data.summary));
    for (const field of [data.body, data.purpose, data.whatToAdd]) {
      if (textString(field).trim()) nodes.push(paragraphOf([textNode(textString(field).trim())]));
    }
    return nodes.filter(Boolean);
  }

  if (type === "step-by-step") {
    const steps = Array.isArray(data.steps) ? data.steps : [];
    const items = steps
      .map((step) => textString(step?.instruction).trim())
      .filter(Boolean)
      .map((instruction) => ({ type: "list_item", content: [paragraphOf([textNode(instruction)])] }));
    return items.length ? [{ type: "ordered_list", content: items }] : [];
  }

  return message ? [paragraphOf([textNode(message)])] : [];
};

const tiptapNodeToStoryblokRichtext = (node, assetById, seedPrefix) => {
  if (!node || typeof node !== "object") return [];
  const cleaned = node.type === "paragraph" || node.type === "bulletList" || node.type === "orderedList"
    ? omitTemplateGuidance(node)
    : node;
  if (!cleaned) return [];

  switch (cleaned.type) {
    case "text": {
      const text = textString(cleaned.text);
      if (!text) return [];
      const out = { type: "text", text };
      const marks = (Array.isArray(cleaned.marks) ? cleaned.marks : [])
        .map(tiptapMarkToStoryblok)
        .filter(Boolean);
      if (marks.length) out.marks = marks;
      return [out];
    }
    case "hardBreak":
      return [{ type: "hard_break" }];
    case "horizontalRule":
      return [{ type: "horizontal_rule" }];
    case "paragraph": {
      const content = (cleaned.content || []).flatMap((child, idx) =>
        tiptapNodeToStoryblokRichtext(child, assetById, `${seedPrefix}.p${idx}`));
      return [content.length ? { type: "paragraph", content } : { type: "paragraph" }];
    }
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(cleaned.attrs?.level) || 2));
      const content = (cleaned.content || []).flatMap((child, idx) =>
        tiptapNodeToStoryblokRichtext(child, assetById, `${seedPrefix}.h${idx}`));
      if (!content.length) return [];
      return [{ type: "heading", attrs: { level }, content }];
    }
    case "bulletList": {
      const content = (cleaned.content || []).flatMap((child, idx) =>
        tiptapNodeToStoryblokRichtext(child, assetById, `${seedPrefix}.ul${idx}`));
      return content.length ? [{ type: "bullet_list", content }] : [];
    }
    case "orderedList": {
      const content = (cleaned.content || []).flatMap((child, idx) =>
        tiptapNodeToStoryblokRichtext(child, assetById, `${seedPrefix}.ol${idx}`));
      if (!content.length) return [];
      const start = Number(cleaned.attrs?.start || 1);
      const out = { type: "ordered_list", content };
      if (Number.isInteger(start) && start > 1) out.attrs = { order: start };
      return [out];
    }
    case "listItem": {
      const content = (cleaned.content || []).flatMap((child, idx) =>
        tiptapNodeToStoryblokRichtext(child, assetById, `${seedPrefix}.li${idx}`));
      return content.length ? [{ type: "list_item", content }] : [];
    }
    case "blockquote": {
      const content = (cleaned.content || []).flatMap((child, idx) =>
        tiptapNodeToStoryblokRichtext(child, assetById, `${seedPrefix}.bq${idx}`));
      return content.length ? [{ type: "blockquote", content }] : [];
    }
    case "codeBlock": {
      const code = (cleaned.content || []).map((child) => textString(child?.text)).join("");
      const language = singleLine(cleaned.attrs?.language);
      return [{
        type: "code_block",
        ...(language ? { attrs: { class: `language-${language}` } } : {}),
        content: code ? [{ type: "text", text: code }] : [],
      }];
    }
    case "assetBlock": {
      const img = imageRichtextNode(resolveImageInfo(cleaned.attrs, assetById));
      return img ? [img] : [];
    }
    case "patternBlock":
      return patternToStoryblokRichtextNodes(cleaned.attrs, assetById);
    case "managedBlock": {
      const blok = parseRawStoryblokBlok(cleaned.attrs?.rawSource);
      if (!blok) return [];
      const uid = singleLine(blok._uid || cleaned.attrs?.managedId) || deterministicUid(`${seedPrefix}:blok`);
      return [{
        type: "blok",
        attrs: {
          id: uid,
          body: [{ ...blok, _uid: blok._uid || uid }],
        },
      }];
    }
    default:
      return (cleaned.content || []).flatMap((child, idx) =>
        tiptapNodeToStoryblokRichtext(child, assetById, `${seedPrefix}.x${idx}`));
  }
};

export const compileStoryblokRichtext = ({ title = "", document = null, assets = [], includeTitleHeading = false } = {}) => {
  const assetById = buildAssetMap(assets);
  const content = [];
  const cleanTitle = singleLine(title);
  if (includeTitleHeading && cleanTitle) {
    content.push(headingOf(1, cleanTitle));
  }
  const sourceNodes = Array.isArray(document?.content) ? document.content : [];
  sourceNodes.forEach((node, index) => {
    content.push(...tiptapNodeToStoryblokRichtext(node, assetById, `rt.${index}`));
  });
  return {
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
  };
};

// ── Custom Blok mapping validation & export ──────────────────────────────────

export const validateStoryblokMapping = (input) => {
  let raw = input;
  if (typeof input === "string") {
    if (!input.trim()) return { ok: true, mapping: DEFAULT_STORYBLOK_BLOK_MAPPING };
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, error: "Custom Blok mapping is not valid JSON." };
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Custom Blok mapping must be a JSON object." };
  }
  const clean = sanitizeObject(raw);
  const mergeSection = (base, override) => {
    if (!override || typeof override !== "object" || Array.isArray(override)) return { ...base };
    const merged = { ...base };
    for (const [key, fallback] of Object.entries(base)) {
      if (typeof override[key] === "string" && override[key].trim()) {
        merged[key] = override[key].trim();
      } else {
        merged[key] = fallback;
      }
    }
    return merged;
  };
  const mapping = {
    pageComponent: singleLine(clean.pageComponent) || DEFAULT_STORYBLOK_BLOK_MAPPING.pageComponent,
    titleField: singleLine(clean.titleField) || DEFAULT_STORYBLOK_BLOK_MAPPING.titleField,
    bodyField: singleLine(clean.bodyField) || DEFAULT_STORYBLOK_BLOK_MAPPING.bodyField,
    body: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.body, clean.body),
    heading: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.heading, clean.heading),
    image: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.image, clean.image),
    warning: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.warning, clean.warning),
    summaryWithSteps: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.summaryWithSteps, clean.summaryWithSteps),
    quickAnswer: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.quickAnswer, clean.quickAnswer),
    faqGroup: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.faqGroup, clean.faqGroup),
    navigationProcedure: mergeSection(DEFAULT_STORYBLOK_BLOK_MAPPING.navigationProcedure, clean.navigationProcedure),
  };
  return { ok: true, mapping };
};

const patternToStoryblokBlok = (node, assetById, mapping, seed) => {
  const attrs = node.attrs || {};
  const type = canonicalPatternType(singleLine(attrs.patternType || "warning"));
  const data = parsePatternData(attrs.patternData);
  const uid = deterministicUid(`${seed}:${type}`);

  if (type === "warning") {
    const bodyText = textString(attrs.message || data.body || data.message).trim();
    if (!bodyText) return null;
    return {
      _uid: uid,
      component: mapping.warning.component,
      [mapping.warning.kindField]: "warning",
      [mapping.warning.bodyField]: {
        type: "doc",
        content: [paragraphOf([textNode(bodyText)])],
      },
    };
  }

  if (type === "quick-answer") {
    return {
      _uid: uid,
      component: mapping.quickAnswer.component,
      [mapping.quickAnswer.featureField]: singleLine(data.featureName),
      [mapping.quickAnswer.outcomeField]: textString(data.readerOutcome).trim(),
      [mapping.quickAnswer.limitField]: textString(data.importantLimit).trim(),
    };
  }

  if (type === "faq-group") {
    const entries = (Array.isArray(data.entries) ? data.entries : [])
      .filter((entry) => singleLine(entry?.question) || textString(entry?.answer).trim())
      .map((entry, idx) => ({
        _uid: deterministicUid(`${seed}:faq:${idx}`),
        component: mapping.faqGroup.itemComponent,
        [mapping.faqGroup.questionField]: singleLine(entry.question),
        [mapping.faqGroup.answerField]: textString(entry.answer).trim(),
      }));
    return {
      _uid: uid,
      component: mapping.faqGroup.component,
      [mapping.faqGroup.itemsField]: entries,
    };
  }

  if (type === "summary-with-steps") {
    const card = (Array.isArray(data.summaryCards) ? data.summaryCards : [])[0] || {};
    const steps = (Array.isArray(data.steps) ? data.steps : []).map((step, idx) => {
      const stepBlok = {
        _uid: deterministicUid(`${seed}:step:${idx}`),
        component: mapping.summaryWithSteps.stepComponent,
        [mapping.summaryWithSteps.stepInstructionField]: textString(step?.instruction).trim(),
      };
      if (step?.assetId) {
        const info = resolveImageInfo({ assetId: step.assetId }, assetById);
        stepBlok[mapping.summaryWithSteps.stepImageField] = {
          filename: info.src,
          alt: info.alt,
          title: info.title,
        };
      }
      return stepBlok;
    });
    return {
      _uid: uid,
      component: mapping.summaryWithSteps.component,
      [mapping.summaryWithSteps.headingField]: singleLine(card.heading),
      [mapping.summaryWithSteps.bodyField]: textString(card.body).trim(),
      [mapping.summaryWithSteps.stepsField]: steps,
    };
  }

  if (type === "navigation-procedure") {
    return {
      _uid: uid,
      component: mapping.navigationProcedure.component,
      [mapping.navigationProcedure.startField]: singleLine(data.startingArea),
      [mapping.navigationProcedure.destinationField]: singleLine(data.destination),
      [mapping.navigationProcedure.actionField]: textString(data.action).trim(),
      [mapping.navigationProcedure.relatedField]: singleLine(data.relatedArticle),
    };
  }

  // Any other pattern gracefully falls back to a standard Richtext blok.
  const rtNodes = patternToStoryblokRichtextNodes(attrs, assetById);
  if (!rtNodes.length) return null;
  return {
    _uid: uid,
    component: mapping.body.component,
    [mapping.body.field]: { type: "doc", content: rtNodes },
  };
};

export const compileStoryblokBloks = ({
  documentId = "draft",
  title = "",
  document = null,
  assets = [],
  mapping: rawMapping = DEFAULT_STORYBLOK_BLOK_MAPPING,
} = {}) => {
  const validated = validateStoryblokMapping(rawMapping);
  const mapping = validated.ok ? validated.mapping : DEFAULT_STORYBLOK_BLOK_MAPPING;
  const assetById = buildAssetMap(assets);
  const cleanTitle = singleLine(title) || "Untitled article";
  const sourceNodes = Array.isArray(document?.content) ? document.content : [];

  const bloks = [];
  let proseBuffer = [];
  let proseStartIndex = 0;

  const flushProse = () => {
    if (!proseBuffer.length) return;
    bloks.push({
      _uid: deterministicUid(`${documentId}:prose:${proseStartIndex}:${mapping.body.component}`),
      component: mapping.body.component,
      [mapping.body.field]: {
        type: "doc",
        content: proseBuffer,
      },
    });
    proseBuffer = [];
  };

  sourceNodes.forEach((node, index) => {
    const seed = `${documentId}:n${index}`;
    const cleaned = node?.type === "paragraph" || node?.type === "bulletList" || node?.type === "orderedList"
      ? omitTemplateGuidance(node)
      : node;
    if (!cleaned) return;

    if (cleaned.type === "heading") {
      flushProse();
      const text = (cleaned.content || []).map((child) => textString(child?.text)).join("").replace(/\s+/gu, " ").trim();
      if (!text) return;
      bloks.push({
        _uid: deterministicUid(`${seed}:heading`),
        component: mapping.heading.component,
        [mapping.heading.textField]: text,
        [mapping.heading.levelField]: Math.min(6, Math.max(1, Number(cleaned.attrs?.level) || 2)),
      });
      return;
    }

    if (cleaned.type === "assetBlock") {
      flushProse();
      const info = resolveImageInfo(cleaned.attrs, assetById);
      bloks.push({
        _uid: deterministicUid(`${seed}:image`),
        component: mapping.image.component,
        [mapping.image.srcField]: info.src,
        [mapping.image.altField]: info.alt,
        [mapping.image.titleField]: info.title,
      });
      return;
    }

    if (cleaned.type === "patternBlock") {
      flushProse();
      const blok = patternToStoryblokBlok(cleaned, assetById, mapping, seed);
      if (blok) bloks.push(blok);
      return;
    }

    if (cleaned.type === "managedBlock") {
      flushProse();
      const preserved = parseRawStoryblokBlok(cleaned.attrs?.rawSource);
      if (preserved) {
        bloks.push({
          ...preserved,
          _uid: preserved._uid || singleLine(cleaned.attrs?.managedId) || deterministicUid(`${seed}:managed`),
        });
      }
      return;
    }

    if (!proseBuffer.length) proseStartIndex = index;
    proseBuffer.push(...tiptapNodeToStoryblokRichtext(cleaned, assetById, seed));
  });
  flushProse();

  const slug = cleanTitle
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "")
    .slice(0, 72) || "untitled-article";

  return {
    story: {
      name: cleanTitle,
      slug,
      content: {
        _uid: deterministicUid(`${documentId}:page:${mapping.pageComponent}`),
        component: mapping.pageComponent,
        [mapping.titleField]: cleanTitle,
        [mapping.bodyField]: bloks,
      },
    },
  };
};

// ── Storyblok Richtext v2 & Story JSON → Tiptap import ───────────────────────

const STORYBLOK_SNAKE_NODES = new Set([
  "bullet_list",
  "ordered_list",
  "list_item",
  "hard_break",
  "code_block",
  "horizontal_rule",
  "image",
  "blok",
]);

const hasStoryblokRichtextSignals = (node, depth = 0) => {
  if (!node || typeof node !== "object" || depth > 32) return false;
  if (STORYBLOK_SNAKE_NODES.has(node.type)) return true;
  if (Array.isArray(node.marks) && node.marks.some((mark) =>
    mark?.type === "link" && (mark.attrs?.linktype !== undefined || mark.attrs?.uuid !== undefined),
  )) {
    return true;
  }
  if (Array.isArray(node.content)) {
    return node.content.some((child) => hasStoryblokRichtextSignals(child, depth + 1));
  }
  return false;
};

export const isStoryblokImportPayload = (parsed) => {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
  if (parsed.story && typeof parsed.story === "object" && parsed.story.content && typeof parsed.story.content === "object") {
    return true;
  }
  if (parsed.content && typeof parsed.content === "object" && !Array.isArray(parsed.content) && typeof parsed.content.component === "string") {
    return true;
  }
  if (typeof parsed.component === "string" && Array.isArray(parsed.body)) {
    return true;
  }
  if (parsed.type === "doc" && Array.isArray(parsed.content) && hasStoryblokRichtextSignals(parsed)) {
    return true;
  }
  return false;
};

const storyblokMarkToTiptap = (mark) => {
  if (!mark || typeof mark !== "object") return null;
  if (["bold", "italic", "underline"].includes(mark.type)) {
    return { type: mark.type };
  }
  if (mark.type === "link") {
    const rawHref = singleLine(mark.attrs?.href);
    const linktype = singleLine(mark.attrs?.linktype);
    const href = linktype === "email" && rawHref && !/^mailto:/iu.test(rawHref)
      ? `mailto:${rawHref}`
      : rawHref;
    if (!href || !safeLinkDestination(href)) return null;
    return { type: "link", attrs: { href } };
  }
  return null;
};

const storyblokBlokToManagedNode = (blok, index = 0) => {
  const clean = sanitizeObject(blok);
  const component = singleLine(clean?.component) || "storyblok_blok";
  const uid = singleLine(clean?._uid) || deterministicUid(`import:blok:${component}:${index}`);
  return {
    type: "managedBlock",
    attrs: {
      managedId: uid,
      sourceComponent: component,
      title: component,
      summary: `Preserved Storyblok "${component}" blok.`,
      rawSource: JSON.stringify(clean),
    },
  };
};

const storyblokRichtextNodeToTiptap = (node, depth = 0) => {
  if (!node || typeof node !== "object" || depth > 48) return [];
  switch (node.type) {
    case "text": {
      const text = textString(node.text);
      if (!text) return [];
      const out = { type: "text", text };
      const marks = (Array.isArray(node.marks) ? node.marks : [])
        .map(storyblokMarkToTiptap)
        .filter(Boolean);
      if (marks.length) out.marks = marks;
      return [out];
    }
    case "hard_break":
    case "hardBreak":
      return [{ type: "hardBreak" }];
    case "horizontal_rule":
    case "horizontalRule":
      return [];
    case "paragraph": {
      const blocks = [];
      let inlineBuffer = [];
      const flushInline = () => {
        if (!inlineBuffer.length) return;
        blocks.push({ type: "paragraph", content: inlineBuffer });
        inlineBuffer = [];
      };
      for (const child of node.content || []) {
        const converted = storyblokRichtextNodeToTiptap(child, depth + 1);
        for (const item of converted) {
          if (item.type === "text" || item.type === "hardBreak") {
            inlineBuffer.push(item);
          } else {
            flushInline();
            blocks.push(item);
          }
        }
      }
      flushInline();
      return blocks.length ? blocks : [{ type: "paragraph" }];
    }
    case "heading": {
      const level = Math.min(3, Math.max(2, Number(node.attrs?.level) || 2));
      const content = (node.content || [])
        .flatMap((child) => storyblokRichtextNodeToTiptap(child, depth + 1))
        .filter((item) => item.type === "text" || item.type === "hardBreak");
      return content.length ? [{ type: "heading", attrs: { level }, content }] : [];
    }
    case "bullet_list":
    case "bulletList": {
      const content = (node.content || []).flatMap((child) => storyblokRichtextNodeToTiptap(child, depth + 1));
      return content.length ? [{ type: "bulletList", content }] : [];
    }
    case "ordered_list":
    case "orderedList": {
      const content = (node.content || []).flatMap((child) => storyblokRichtextNodeToTiptap(child, depth + 1));
      if (!content.length) return [];
      const start = Number(node.attrs?.order ?? node.attrs?.start ?? 1);
      return [{
        type: "orderedList",
        ...(Number.isInteger(start) && start > 1 ? { attrs: { start } } : {}),
        content,
      }];
    }
    case "list_item":
    case "listItem": {
      const content = (node.content || []).flatMap((child) => storyblokRichtextNodeToTiptap(child, depth + 1));
      return content.length ? [{ type: "listItem", content }] : [];
    }
    case "blockquote": {
      const content = (node.content || []).flatMap((child) => storyblokRichtextNodeToTiptap(child, depth + 1));
      return content.length ? [{ type: "blockquote", content }] : [];
    }
    case "code_block":
    case "codeBlock": {
      const code = (node.content || []).map((child) => textString(child?.text)).join("");
      return code ? [{ type: "paragraph", content: [{ type: "text", text: code }] }] : [];
    }
    case "image": {
      const src = singleLine(node.attrs?.src);
      const alt = singleLine(node.attrs?.alt);
      const title = singleLine(node.attrs?.title || alt || "Image");
      return [{
        type: "assetBlock",
        attrs: {
          assetId: singleLine(node.attrs?.id) || "",
          title,
          alt,
          src,
          width: "50",
          wrap: "none",
          crop: "original",
          focal: "center",
        },
      }];
    }
    case "blok": {
      const body = Array.isArray(node.attrs?.body) ? node.attrs.body : [];
      return body
        .filter((item) => item && typeof item === "object")
        .map((item, idx) => storyblokBlokToManagedNode(item, idx));
    }
    default:
      return (node.content || []).flatMap((child) => storyblokRichtextNodeToTiptap(child, depth + 1));
  }
};

const storyblokRichtextDocToTiptapNodes = (rtDoc) => {
  if (!rtDoc || rtDoc.type !== "doc" || !Array.isArray(rtDoc.content)) return [];
  return rtDoc.content.flatMap((child) => storyblokRichtextNodeToTiptap(child, 1));
};

const plainTextFromRichtext = (node) => {
  if (!node || typeof node !== "object") return "";
  if (node.type === "text") return textString(node.text);
  return (node.content || []).map(plainTextFromRichtext).join(node.type === "paragraph" ? "" : " ").replace(/\s+/gu, " ").trim();
};

const storyblokBlokToTiptapNodes = (blok, mapping, index) => {
  if (!blok || typeof blok !== "object" || Array.isArray(blok)) return [];
  const component = singleLine(blok.component);
  if (!component) return [];

  // 1. Mapped Richtext body block
  if (component === mapping.body.component && blok[mapping.body.field]?.type === "doc") {
    return storyblokRichtextDocToTiptapNodes(blok[mapping.body.field]);
  }

  // 2. Mapped Heading block
  if (component === mapping.heading.component && typeof blok[mapping.heading.textField] === "string") {
    const text = singleLine(blok[mapping.heading.textField]);
    const level = Math.min(3, Math.max(2, Number(blok[mapping.heading.levelField]) || 2));
    return text ? [{ type: "heading", attrs: { level }, content: [{ type: "text", text }] }] : [];
  }

  // 3. Mapped Image block
  if (component === mapping.image.component) {
    const rawImage = blok[mapping.image.srcField];
    const src = typeof rawImage === "string" ? singleLine(rawImage) : singleLine(rawImage?.filename);
    const alt = singleLine(blok[mapping.image.altField] || rawImage?.alt);
    const title = singleLine(blok[mapping.image.titleField] || rawImage?.title || alt || "Image");
    return [{
      type: "assetBlock",
      attrs: { assetId: "", title, alt, src, width: "50", wrap: "none", crop: "original", focal: "center" },
    }];
  }

  // 4. Mapped Warning / Callout block
  if (component === mapping.warning.component) {
    const rawBody = blok[mapping.warning.bodyField];
    const message = typeof rawBody === "string"
      ? rawBody.trim()
      : rawBody?.type === "doc"
        ? plainTextFromRichtext(rawBody)
        : "";
    return [{
      type: "patternBlock",
      attrs: { patternType: "warning", message, patternData: {} },
    }];
  }

  // 5. Mapped Quick answer block
  if (component === mapping.quickAnswer.component) {
    return [{
      type: "patternBlock",
      attrs: {
        patternType: "quick-answer",
        message: "",
        patternData: {
          featureName: singleLine(blok[mapping.quickAnswer.featureField]),
          readerOutcome: textString(blok[mapping.quickAnswer.outcomeField]).trim(),
          importantLimit: textString(blok[mapping.quickAnswer.limitField]).trim(),
        },
      },
    }];
  }

  // 6. Mapped FAQ group block
  if (component === mapping.faqGroup.component && Array.isArray(blok[mapping.faqGroup.itemsField])) {
    const entries = blok[mapping.faqGroup.itemsField].map((item) => ({
      question: singleLine(item?.[mapping.faqGroup.questionField]),
      answer: textString(item?.[mapping.faqGroup.answerField]).trim(),
    }));
    return [{
      type: "patternBlock",
      attrs: {
        patternType: "faq-group",
        message: "",
        patternData: { entries: entries.length ? entries : [{ question: "", answer: "" }] },
      },
    }];
  }

  // 7. Mapped How-to section block
  if (component === mapping.summaryWithSteps.component && Array.isArray(blok[mapping.summaryWithSteps.stepsField])) {
    const steps = blok[mapping.summaryWithSteps.stepsField].map((step) => ({
      instruction: textString(step?.[mapping.summaryWithSteps.stepInstructionField]).trim(),
      assetId: "",
    }));
    return [{
      type: "patternBlock",
      attrs: {
        patternType: "summary-with-steps",
        message: "",
        patternData: {
          summaryCards: [{
            heading: singleLine(blok[mapping.summaryWithSteps.headingField]),
            body: textString(blok[mapping.summaryWithSteps.bodyField]).trim(),
            assetId: "",
          }],
          summary: "Show detailed steps",
          steps: steps.length ? steps : [{ instruction: "", assetId: "" }, { instruction: "", assetId: "" }],
        },
      },
    }];
  }

  // 8. Mapped Navigation steps block
  if (component === mapping.navigationProcedure.component) {
    return [{
      type: "patternBlock",
      attrs: {
        patternType: "navigation-procedure",
        message: "",
        patternData: {
          startingArea: singleLine(blok[mapping.navigationProcedure.startField]),
          destination: singleLine(blok[mapping.navigationProcedure.destinationField]),
          action: textString(blok[mapping.navigationProcedure.actionField]).trim(),
          screenshot: "",
          relatedArticle: singleLine(blok[mapping.navigationProcedure.relatedField]),
        },
      },
    }];
  }

  // 9. Unknown custom Storyblok blok → preserve verbatim as managedBlock!
  return [storyblokBlokToManagedNode(blok, index)];
};

export const parseStoryblokImport = (parsed, { mapping: rawMapping = DEFAULT_STORYBLOK_BLOK_MAPPING } = {}) => {
  const validated = validateStoryblokMapping(rawMapping);
  const mapping = validated.ok ? validated.mapping : DEFAULT_STORYBLOK_BLOK_MAPPING;
  const clean = sanitizeObject(parsed);
  if (!clean || typeof clean !== "object") {
    return { ok: false, error: "Could not read the Storyblok JSON payload." };
  }

  // Case A: Standalone Storyblok Richtext v2 document
  if (clean.type === "doc" && Array.isArray(clean.content)) {
    const nodes = storyblokRichtextDocToTiptapNodes(clean);
    return {
      ok: true,
      sourceFormat: "storyblok-richtext",
      title: "",
      documentId: null,
      document: {
        type: "doc",
        content: nodes.length ? nodes : [{ type: "paragraph" }],
      },
    };
  }

  // Case B: Storyblok Story wrapper or Story content object
  const story = clean.story && typeof clean.story === "object" ? clean.story : null;
  const contentObj = story?.content && typeof story.content === "object"
    ? story.content
    : clean.content && typeof clean.content === "object"
      ? clean.content
      : clean;

  const title = singleLine(
    story?.name
    || contentObj?.[mapping.titleField]
    || contentObj?.title
    || contentObj?.name
    || "",
  ).slice(0, 240);

  // Locate the main body: configured bodyField, or `body`, or first Richtext `doc` field.
  const bodyValue = contentObj?.[mapping.bodyField] ?? contentObj?.body;
  const tiptapNodes = [];

  if (Array.isArray(bodyValue)) {
    bodyValue.forEach((blok, index) => {
      tiptapNodes.push(...storyblokBlokToTiptapNodes(blok, mapping, index));
    });
  } else if (bodyValue && typeof bodyValue === "object" && bodyValue.type === "doc") {
    tiptapNodes.push(...storyblokRichtextDocToTiptapNodes(bodyValue));
  } else {
    // Scan top-level content fields for any Richtext doc or blok array.
    for (const [key, value] of Object.entries(contentObj || {})) {
      if (key === "_uid" || key === "component") continue;
      if (value && typeof value === "object" && value.type === "doc" && Array.isArray(value.content)) {
        tiptapNodes.push(...storyblokRichtextDocToTiptapNodes(value));
      } else if (Array.isArray(value) && value.some((item) => item && typeof item.component === "string")) {
        value.forEach((blok, index) => {
          tiptapNodes.push(...storyblokBlokToTiptapNodes(blok, mapping, index));
        });
      }
    }
  }

  if (!tiptapNodes.length) {
    return {
      ok: false,
      error: "This Storyblok JSON file does not contain any Richtext or body bloks to import.",
    };
  }

  return {
    ok: true,
    sourceFormat: "storyblok-story",
    title,
    documentId: null,
    document: {
      type: "doc",
      content: tiptapNodes,
    },
  };
};

export const storyblokExportFilename = (title = "", mode = "richtext", fallbackId = "untitled-article") => {
  const slug = String(title || fallbackId || "untitled-article")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "")
    .slice(0, 72) || "untitled-article";
  const suffix = mode === "bloks" ? "storyblok-bloks" : "storyblok-richtext";
  return `minimus-folio-${slug}-${suffix}.json`;
};
