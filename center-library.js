import { guides } from "./guides.js";
import { TEMPLATE_DOCUMENT_IDS } from "./draft-summary.js";
import { parseImportedDraftFile } from "./draft-portability.js";
import {
  createCustomDraftEntry,
  isCustomDraftId,
  readDraftLibrary,
  upsertCustomDraftEntry,
} from "./draft-library.js";

export const CENTER_LIBRARY_KEY = "folio.demo.guides.center-library.v1";
export const CENTER_LIBRARY_VERSION = 1;

const SAMPLE_GUIDE_IDS = new Set(guides.map((guide) => guide.id));
const TEMPLATE_IDS = new Set(TEMPLATE_DOCUMENT_IDS);
// The blank writing slot is a document id in the editor, not a catalog id.
const BLANK_DOCUMENT_ID = "scratch";
const RESERVED_DOCUMENT_IDS = new Set([...SAMPLE_GUIDE_IDS, ...TEMPLATE_IDS, BLANK_DOCUMENT_ID]);
// These query tokens already open the blank slot and the how-to template.
const LAUNCH_ALIAS_IDS = new Set(["blank", "template"]);

const cleanTitle = (value) => String(value || "").replace(/\s+/gu, " ").trim().slice(0, 240);

const validIso = (value, fallback) => {
  const str = String(value || "");
  return Number.isFinite(Date.parse(str)) ? new Date(str).toISOString() : fallback;
};

const sortNewestFirst = (articles) => [...articles].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

export const isCenterArticleId = (value) => {
  const id = String(value || "");
  if (!/^[a-z0-9-]+$/u.test(id)) return false;
  if (id.startsWith("draft-")) return false;
  if (RESERVED_DOCUMENT_IDS.has(id) || LAUNCH_ALIAS_IDS.has(id)) return false;
  return true;
};

const isStarterDocumentId = (value) => RESERVED_DOCUMENT_IDS.has(String(value || ""));

const normalizeEntry = (entry, fallbackNow) => {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  if (!isCenterArticleId(entry.id)) return null;
  const createdAt = validIso(entry.createdAt, fallbackNow);
  const updatedAt = validIso(entry.updatedAt, createdAt);
  return {
    id: entry.id,
    title: cleanTitle(entry.title),
    createdAt,
    updatedAt,
  };
};

export const readCenterLibrary = (storage) => {
  if (!storage) return [];
  let serialized;
  try {
    serialized = storage.getItem(CENTER_LIBRARY_KEY);
  } catch {
    return [];
  }
  if (!serialized) return [];
  try {
    const parsed = JSON.parse(serialized);
    const list = Array.isArray(parsed?.articles) ? parsed.articles : [];
    const fallbackNow = new Date().toISOString();
    const seen = new Set();
    const articles = [];
    for (const item of list) {
      const normalized = normalizeEntry(item, fallbackNow);
      if (!normalized || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      articles.push(normalized);
    }
    return sortNewestFirst(articles);
  } catch {
    return [];
  }
};

export const writeCenterLibrary = (storage, articles) => {
  if (!storage) return false;
  const fallbackNow = new Date().toISOString();
  const seen = new Set();
  const cleaned = [];
  for (const item of Array.isArray(articles) ? articles : []) {
    const normalized = normalizeEntry(item, fallbackNow);
    if (!normalized || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    cleaned.push(normalized);
  }
  try {
    storage.setItem(CENTER_LIBRARY_KEY, JSON.stringify({
      version: CENTER_LIBRARY_VERSION,
      articles: sortNewestFirst(cleaned),
    }));
    return true;
  } catch {
    return false;
  }
};

export const upsertCenterArticle = (storage, { id, title = "", updatedAt = new Date().toISOString(), createdAt } = {}) => {
  if (!isCenterArticleId(id)) return { articles: readCenterLibrary(storage), entry: null };
  const articles = readCenterLibrary(storage);
  const iso = validIso(updatedAt, new Date().toISOString());
  const clean = cleanTitle(title);
  const index = articles.findIndex((entry) => entry.id === id);
  let entry;
  if (index >= 0) {
    entry = { ...articles[index], title: clean, updatedAt: iso };
    articles[index] = entry;
  } else {
    entry = { id, title: clean, createdAt: validIso(createdAt, iso), updatedAt: iso };
    articles.unshift(entry);
  }
  writeCenterLibrary(storage, articles);
  return { articles: readCenterLibrary(storage), entry };
};

const targetLabelFor = (id, labelFor) => {
  if (typeof labelFor === "function") return labelFor(id) || "Blank article";
  return guides.find((guide) => guide.id === id)?.title || "Blank article";
};

const storedTitleFor = (parsed, filename) => parsed.title || String(filename || "draft.json").replace(/\.(?:json|md|markdown)$/iu, "");

const uncommittedPlacement = (placement, documentId, confirmMessage) => ({
  ok: true,
  placement,
  documentId,
  needsConfirm: true,
  confirmMessage,
  committed: false,
  entry: null,
  dropped: [],
});

const committedPlacement = ({ placement, documentId, needsConfirm = false, confirmMessage = "", entry = null, dropped = [] }) => ({
  ok: true,
  placement,
  documentId,
  needsConfirm,
  confirmMessage,
  committed: true,
  entry,
  dropped,
});

const mintScratchDraft = ({ storage, demoStorage, title, now, keepIds }) => {
  const entry = createCustomDraftEntry(readDraftLibrary(storage), { title, now });
  const saved = upsertCustomDraftEntry(storage, entry, demoStorage, { keepIds });
  const stored = saved.drafts.find((item) => item.id === entry.id) || entry;
  return committedPlacement({
    placement: "scratch",
    documentId: stored.id,
    entry: stored,
    dropped: saved.dropped || [],
  });
};

export const placeImportedDraft = ({
  rawText,
  filename = "draft.json",
  parsed = null,
  storage,
  demoStorage = null,
  hasStoredDraft = () => false,
  labelFor,
  confirmed = false,
  keepIds = [],
  now,
  storyblokMapping,
} = {}) => {
  const imported = parsed || parseImportedDraftFile(rawText, { filename, storyblokMapping });
  if (!imported?.ok) return imported;
  const id = typeof imported.documentId === "string" ? imported.documentId : "";
  const incomingLabel = imported.title || filename;
  const title = storedTitleFor(imported, filename);
  const stamp = validIso(now, new Date().toISOString());
  const confirmFor = (targetId) => `Replace the saved draft in "${targetLabelFor(targetId, labelFor)}" with "${incomingLabel}"?`;

  if (id && isStarterDocumentId(id)) {
    const needsConfirm = Boolean(hasStoredDraft(id));
    const confirmMessage = needsConfirm ? confirmFor(id) : "";
    if (needsConfirm && !confirmed) return uncommittedPlacement("starter", id, confirmMessage);
    return committedPlacement({ placement: "starter", documentId: id, needsConfirm, confirmMessage });
  }

  if (id && (isCustomDraftId(id) || id.startsWith("draft-"))) {
    const known = isCustomDraftId(id) ? readDraftLibrary(storage).find((entry) => entry.id === id) : null;
    if (known) {
      const needsConfirm = Boolean(hasStoredDraft(id));
      const confirmMessage = needsConfirm ? confirmFor(id) : "";
      if (needsConfirm && !confirmed) return uncommittedPlacement("scratch", id, confirmMessage);
      const saved = upsertCustomDraftEntry(storage, { id, title, updatedAt: stamp }, demoStorage, { keepIds });
      const entry = saved.drafts.find((item) => item.id === id) || { ...known, title: cleanTitle(title), updatedAt: stamp };
      return committedPlacement({
        placement: "scratch",
        documentId: id,
        needsConfirm,
        confirmMessage,
        entry,
        dropped: saved.dropped || [],
      });
    }
    return mintScratchDraft({ storage, demoStorage, title, now: stamp, keepIds });
  }

  if (id && isCenterArticleId(id)) {
    const needsConfirm = Boolean(hasStoredDraft(id));
    const confirmMessage = needsConfirm ? confirmFor(id) : "";
    if (needsConfirm && !confirmed) return uncommittedPlacement("center", id, confirmMessage);
    const saved = upsertCenterArticle(storage, { id, title, updatedAt: stamp, createdAt: stamp });
    return committedPlacement({
      placement: "center",
      documentId: id,
      needsConfirm,
      confirmMessage,
      entry: saved.entry,
    });
  }

  return mintScratchDraft({ storage, demoStorage, title, now: stamp, keepIds });
};
