// A screenshot slot is stable: the article and the step or screenshot field stay put.
// A later capture replaces the image bytes. The slot does not. This file does not capture.

export const SCREENSHOT_SLOTS_PATH = "images/slots.json";
export const SCREENSHOT_SLOT_VERSION = 1;
export const PREVIEW_FIGURE_ALT = "Screenshot";

const ARTICLE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SLOT_TOKEN = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/u;
const IMAGE_HASH = /^[a-f0-9]{64}$/u;
const ALT_LIMIT = 300;

const CHECKED_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;

// The date a capture last looked at the slot's page, as YYYY-MM-DD. Anything else is dropped.
export const checkedDate = (value) => {
  const match = CHECKED_DATE.exec(String(value ?? "").trim());
  if (!match) return "";
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return match[0];
};

// The local calendar date, so a capture late in the evening is not dated tomorrow.
export const localDate = (now = new Date()) => [
  String(now.getFullYear()).padStart(4, "0"),
  String(now.getMonth() + 1).padStart(2, "0"),
  String(now.getDate()).padStart(2, "0"),
].join("-");

// Whole days between two YYYY-MM-DD dates, read as UTC midnight so daylight saving cannot shift them.
export const daysBetween = (from, to) => {
  const start = checkedDate(from);
  const end = checkedDate(to);
  if (!start || !end) return null;
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);
};

const cleanAlt = (value) => String(value ?? "").replace(/\s+/gu, " ").trim().slice(0, ALT_LIMIT);

const slotToken = (value) => {
  if (value == null || value === "") return "";
  return String(value).trim();
};

export const compileScreenshotSlot = ({ article, step, field, alt, hash, checked } = {}) => {
  const articleId = String(article ?? "").trim();
  if (!ARTICLE_ID.test(articleId)) {
    return { ok: false, error: "Name the center article for this screenshot slot." };
  }
  const stepToken = slotToken(step);
  const fieldToken = slotToken(field);
  if (Boolean(stepToken) === Boolean(fieldToken)) {
    return { ok: false, error: "Name either a step or a screenshot field." };
  }
  const token = stepToken || fieldToken;
  if (!SLOT_TOKEN.test(token) || token.length > 80) {
    return {
      ok: false,
      error: stepToken
        ? "Use a step name of letters, numbers, dots, and hyphens."
        : "Use a screenshot field name of letters, numbers, dots, and hyphens.",
    };
  }
  const imageHash = String(hash ?? "").trim().toLowerCase();
  if (imageHash && !IMAGE_HASH.test(imageHash)) {
    return { ok: false, error: "The image hash must be a sha256 hex digest." };
  }
  const slot = { alt: cleanAlt(alt), article: articleId, hash: imageHash };
  if (stepToken) slot.step = stepToken;
  else slot.field = fieldToken;
  const date = checkedDate(checked);
  if (date) slot.checked = date;
  return { ok: true, slot };
};

export const slotIdentity = (slot) => (
  `${slot.article}\0${slot.step ? `step:${slot.step}` : `field:${slot.field}`}`
);

export const sortScreenshotSlots = (slots) => [...(slots || [])].sort((left, right) => {
  if (left.article !== right.article) return left.article < right.article ? -1 : 1;
  const leftKey = left.step ? `step:${left.step}` : `field:${left.field}`;
  const rightKey = right.step ? `step:${right.step}` : `field:${right.field}`;
  if (leftKey === rightKey) return 0;
  return leftKey < rightKey ? -1 : 1;
});

export const parseScreenshotSlots = (text) => {
  let raw;
  try {
    raw = JSON.parse(String(text ?? ""));
  } catch {
    return { slots: [] };
  }
  const list = Array.isArray(raw?.slots) ? raw.slots : [];
  const slots = [];
  const seen = new Set();
  for (const item of list) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const compiled = compileScreenshotSlot(item);
    if (!compiled.ok) continue;
    const key = slotIdentity(compiled.slot);
    if (seen.has(key)) continue;
    seen.add(key);
    slots.push(compiled.slot);
  }
  return { slots: sortScreenshotSlots(slots) };
};

const slotRecord = (slot) => {
  const record = { alt: slot.alt, article: slot.article, hash: slot.hash };
  if (slot.step) record.step = slot.step;
  else record.field = slot.field;
  const date = checkedDate(slot.checked);
  if (date) record.checked = date;
  return record;
};

export const serializeScreenshotSlots = (slots) => `${JSON.stringify({
  version: SCREENSHOT_SLOT_VERSION,
  slots: sortScreenshotSlots(slots).map(slotRecord),
}, null, 2)}\n`;

export const upsertScreenshotSlot = (slots, slot) => {
  const key = slotIdentity(slot);
  return sortScreenshotSlots([...(slots || []).filter((item) => slotIdentity(item) !== key), slot]);
};

export const slotsForArticle = (slots, articleId) => sortScreenshotSlots(slots)
  .filter((slot) => slot.article === articleId);

// The preview figure points at the screenshot field when that slot is recorded.
// Otherwise it points at the article's only slot. Several steps and no screenshot field leave it empty.
export const previewFigureSlot = (slots, articleId) => {
  const mine = slotsForArticle(slots, articleId);
  const screenshot = mine.find((slot) => slot.field === "screenshot");
  if (screenshot) return screenshot;
  return mine.length === 1 ? mine[0] : null;
};

// The checked date stays out of this record, so a recapture that only dates the slot keeps approval current.
export const revisionScreenshots = (slots, articleId) => slotsForArticle(slots, articleId)
  .filter((slot) => IMAGE_HASH.test(slot.hash))
  .map((slot) => {
    const record = { alt: slot.alt, hash: slot.hash };
    if (slot.step) record.step = slot.step;
    else record.field = slot.field;
    return record;
  });

// A missing image keeps the empty Screenshot figure. Bytes are not a revision approval.
export const previewFigureContent = ({ slot, src } = {}) => {
  if (!slot || !src) return { empty: true, alt: PREVIEW_FIGURE_ALT, src: "" };
  return { empty: false, alt: slot.alt || PREVIEW_FIGURE_ALT, src };
};
