import { DEMO_STORAGE_KINDS, demoStorageKey } from "./runtime-boundary.js";

export const DRAFT_LIBRARY_KEY = "folio.demo.guides.draft-library.v1";
export const DRAFT_LIBRARY_VERSION = 1;
export const MAX_CUSTOM_DRAFTS = 50;

export const isCustomDraftId = (value) => /^draft-[a-z0-9-]+$/u.test(String(value || ""));

const cleanTitle = (value) => String(value || "").replace(/\s+/gu, " ").trim().slice(0, 240);

const validIso = (value, fallback) => {
  const str = String(value || "");
  return Number.isFinite(Date.parse(str)) ? new Date(str).toISOString() : fallback;
};

const normalizeEntry = (entry, fallbackNow) => {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  if (!isCustomDraftId(entry.id)) return null;
  const createdAt = validIso(entry.createdAt, fallbackNow);
  const updatedAt = validIso(entry.updatedAt, createdAt);
  return {
    id: entry.id,
    title: cleanTitle(entry.title),
    createdAt,
    updatedAt,
  };
};

const sortNewestFirst = (drafts) => [...drafts].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

export const readDraftLibrary = (storage) => {
  if (!storage) return [];
  let serialized;
  try {
    serialized = storage.getItem(DRAFT_LIBRARY_KEY);
  } catch {
    return [];
  }
  if (!serialized) return [];
  try {
    const parsed = JSON.parse(serialized);
    const list = Array.isArray(parsed?.drafts) ? parsed.drafts : [];
    const fallbackNow = new Date().toISOString();
    const seen = new Set();
    const drafts = [];
    for (const item of list) {
      const normalized = normalizeEntry(item, fallbackNow);
      if (!normalized || seen.has(normalized.id)) continue;
      seen.add(normalized.id);
      drafts.push(normalized);
      if (drafts.length >= MAX_CUSTOM_DRAFTS) break;
    }
    return sortNewestFirst(drafts);
  } catch {
    return [];
  }
};

export const writeDraftLibrary = (storage, drafts) => {
  if (!storage) return false;
  const fallbackNow = new Date().toISOString();
  const seen = new Set();
  const cleaned = [];
  for (const item of Array.isArray(drafts) ? drafts : []) {
    const normalized = normalizeEntry(item, fallbackNow);
    if (!normalized || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    cleaned.push(normalized);
    if (cleaned.length >= MAX_CUSTOM_DRAFTS) break;
  }
  try {
    storage.setItem(DRAFT_LIBRARY_KEY, JSON.stringify({
      version: DRAFT_LIBRARY_VERSION,
      drafts: sortNewestFirst(cleaned),
    }));
    return true;
  } catch {
    return false;
  }
};

export const createCustomDraftEntry = (existingDrafts = [], { title = "", now = new Date().toISOString() } = {}) => {
  const existingIds = new Set((Array.isArray(existingDrafts) ? existingDrafts : []).map((item) => item?.id));
  const clean = cleanTitle(title);
  const slug = clean
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "")
    .slice(0, 32) || "untitled";
  const baseStamp = Date.parse(now);
  const suffixBase = Number.isFinite(baseStamp) ? baseStamp.toString(36) : Date.now().toString(36);
  let id = `draft-${slug}-${suffixBase}`;
  let counter = 2;
  while (existingIds.has(id)) {
    id = `draft-${slug}-${suffixBase}-${counter}`;
    counter += 1;
  }
  const iso = validIso(now, new Date().toISOString());
  return {
    id,
    title: clean,
    createdAt: iso,
    updatedAt: iso,
  };
};

export const draftLimitNotice = (dropped = []) => {
  if (!Array.isArray(dropped) || !dropped.length) return "";
  const names = dropped.map((item) => {
    const title = cleanTitle(item?.title);
    return title ? `"${title}"` : "an untitled draft";
  });
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return ` Removed ${list} to keep the ${MAX_CUSTOM_DRAFTS} newest drafts.`;
};

const removeDraftStorage = (demoStorage, id) => {
  if (!demoStorage || !isCustomDraftId(id)) return;
  for (const kind of DEMO_STORAGE_KINDS) {
    try {
      demoStorage.removeItem(demoStorageKey(id, kind));
    } catch {
      // Ignore unavailable storage during cleanup.
    }
  }
};

export const upsertCustomDraftEntry = (
  storage,
  { id, title = "", updatedAt = new Date().toISOString() },
  demoStorage = null,
  { keepIds = [] } = {},
) => {
  if (!isCustomDraftId(id)) return { drafts: readDraftLibrary(storage), dropped: [] };
  const drafts = readDraftLibrary(storage);
  const iso = validIso(updatedAt, new Date().toISOString());
  const clean = cleanTitle(title);
  const index = drafts.findIndex((entry) => entry.id === id);
  if (index >= 0) {
    drafts[index] = { ...drafts[index], title: clean, updatedAt: iso };
  } else {
    drafts.unshift({ id, title: clean, createdAt: iso, updatedAt: iso });
  }
  const mustKeep = new Set([id, ...keepIds].filter((item) => isCustomDraftId(item)));
  const sorted = sortNewestFirst(drafts);
  const kept = [];
  const dropped = [];
  for (const item of sorted) {
    if (mustKeep.has(item.id) || kept.length < MAX_CUSTOM_DRAFTS) kept.push(item);
    else dropped.push(item);
  }
  while (kept.length > MAX_CUSTOM_DRAFTS) {
    const removable = kept.findLastIndex((item) => !mustKeep.has(item.id));
    if (removable < 0) break;
    dropped.push(kept.splice(removable, 1)[0]);
  }
  writeDraftLibrary(storage, kept);
  dropped.forEach((item) => removeDraftStorage(demoStorage, item.id));
  return { drafts: kept, dropped };
};

export const deleteCustomDraftEntry = (storage, demoStorage, id) => {
  if (!isCustomDraftId(id)) return readDraftLibrary(storage);
  const remaining = readDraftLibrary(storage).filter((entry) => entry.id !== id);
  writeDraftLibrary(storage, remaining);
  if (demoStorage) {
    for (const kind of DEMO_STORAGE_KINDS) {
      try {
        demoStorage.removeItem(demoStorageKey(id, kind));
      } catch {
        // Ignore unavailable storage during cleanup.
      }
    }
  }
  return remaining;
};
