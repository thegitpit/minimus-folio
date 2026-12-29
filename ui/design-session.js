const DRAFT_PREFIX = "folio.design.draft.v1.";
const DRAFTS_PREFIX = "folio.design.drafts.v1.";
const BACKUP_PREFIX = "folio.design.backup.v1.";
const CENTER_PREFIX = "folio.design.center.v1.";

const encoder = new TextEncoder();

export const bytesDigest = async (bytes) => {
  if (bytes == null) return null;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const hash = await crypto.subtle.digest("SHA-256", view);
  return [...new Uint8Array(hash)].map((value) => value.toString(16).padStart(2, "0")).join("");
};

export const bytesEqual = (left, right) => {
  if (left == null || right == null) return left == null && right == null;
  const a = left instanceof Uint8Array ? left : new Uint8Array(left);
  const b = right instanceof Uint8Array ? right : new Uint8Array(right);
  if (a.byteLength !== b.byteLength) return false;
  for (let index = 0; index < a.byteLength; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
};

export const baselineFromRead = async ({ bytes, error, status } = {}) => {
  if (error) {
    return { state: "unreadable", digest: null, bytes: null, status: status || "unreadable" };
  }
  if (bytes == null) return { state: "absent", digest: null, bytes: null, status: "absent" };
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return {
    state: view.byteLength ? "present" : "empty",
    digest: await bytesDigest(view),
    bytes: view,
    status: status || (view.byteLength ? "present" : "empty"),
  };
};

export const baselinesMatch = (expected, actual) => {
  if (!expected || !actual) return false;
  if (expected.state !== actual.state) return false;
  if (expected.state === "absent") return true;
  return expected.digest === actual.digest && bytesEqual(expected.bytes, actual.bytes);
};

export const designFields = (theme = {}) => ({
  background: String(theme.background || "").trim(),
  text: String(theme.text || "").trim(),
  link: String(theme.link || "").trim(),
  font: theme.font === "sans" ? "sans" : "serif",
  layout: ["stack", "sidebar", "preview"].includes(theme.layout) ? theme.layout : "stack",
  logo: String(theme.logo || "").trim().toLowerCase(),
});

export const designChanges = (before = {}, after = {}) => {
  const previous = designFields(before);
  const next = designFields(after);
  return ["background", "text", "link", "font", "layout", "logo"]
    .filter((name) => previous[name] !== next[name])
    .map((name) => ({ field: name, from: previous[name] || "(default)", to: next[name] || "(default)" }));
};

const readStore = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeStore = (key, value) => {
  localStorage.setItem(key, JSON.stringify(value));
  const again = localStorage.getItem(key);
  if (again !== JSON.stringify(value)) throw new Error("The private design store did not keep the saved copy.");
};

export const createDesignStore = () => ({
  readDrafts(centerId) {
    if (!centerId) return [];
    const rows = readStore(DRAFTS_PREFIX + centerId);
    return Array.isArray(rows) ? rows : [];
  },
  readDraft(centerId) {
    const rows = this.readDrafts(centerId).filter((row) => row && row.retired !== true);
    if (rows.length) return rows[rows.length - 1];
    return centerId ? readStore(DRAFT_PREFIX + centerId) : null;
  },
  writeDraft(centerId, record) {
    if (!centerId) throw new Error("A verified center identity is required before saving a design draft.");
    const revision = record.revision || crypto.randomUUID();
    const next = { ...record, revision, retired: false };
    const rows = this.readDrafts(centerId).filter((row) => row?.revision !== revision);
    rows.push(next);
    writeStore(DRAFTS_PREFIX + centerId, rows);
    writeStore(DRAFT_PREFIX + centerId, next);
    const saved = this.readDraft(centerId);
    if (!saved || saved.revision !== revision) throw new Error("The private design store did not keep the saved copy.");
    return saved;
  },
  retireDraft(centerId, revision) {
    if (!centerId || !revision) return;
    const rows = this.readDrafts(centerId).map((row) => (
      row?.revision === revision ? { ...row, retired: true } : row
    ));
    writeStore(DRAFTS_PREFIX + centerId, rows);
    const current = readStore(DRAFT_PREFIX + centerId);
    if (current?.revision === revision) localStorage.removeItem(DRAFT_PREFIX + centerId);
  },
  readBackup(centerId) {
    return centerId ? readStore(BACKUP_PREFIX + centerId) : null;
  },
  async writeBackup(centerId, record) {
    if (!centerId) throw new Error("A verified center identity is required before saving a design backup.");
    const checked = await validateBackupRecord(record, centerId, { requireApplied: false });
    if (!checked.ok) throw new Error(checked.error);
    writeStore(BACKUP_PREFIX + centerId, record);
    const saved = this.readBackup(centerId);
    const again = await validateBackupRecord(saved, centerId, { requireApplied: false });
    if (!again.ok) throw new Error("The design backup could not be verified.");
    return saved;
  },
  readCenter(centerId) {
    return centerId ? readStore(CENTER_PREFIX + centerId) : null;
  },
  writeCenter(centerId, record) {
    writeStore(CENTER_PREFIX + centerId, record);
    return this.readCenter(centerId);
  },
  listCenters() {
    const rows = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(CENTER_PREFIX)) continue;
      const record = readStore(key);
      if (record?.centerId) rows.push(record);
    }
    return rows;
  },
});

export const encodeBytes = (bytes) => {
  if (bytes == null) return null;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const value of view) binary += String.fromCharCode(value);
  return btoa(binary);
};

export const decodeBytes = (value) => {
  if (value == null) return null;
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
};

export const draftRecord = async ({ centerId, folderName, baseline, design, savedAt, revision } = {}) => ({
  version: 1,
  centerId,
  revision: revision || crypto.randomUUID(),
  folderName: folderName || "",
  baseline: {
    state: baseline?.state || "absent",
    digest: baseline?.digest || null,
    status: baseline?.status || baseline?.state || "absent",
    bytes: encodeBytes(baseline?.bytes),
  },
  design: designFields(design),
  savedAt: savedAt || new Date().toISOString(),
});

export const backupRecord = async ({ centerId, baseline, proposedDigest, appliedDigest, appliedBytes } = {}) => ({
  version: 1,
  centerId,
  operationId: crypto.randomUUID(),
  state: baseline?.state || "absent",
  digest: baseline?.digest || null,
  status: baseline?.status || baseline?.state || "absent",
  bytes: encodeBytes(baseline?.bytes),
  proposedDigest: proposedDigest || null,
  appliedDigest: appliedDigest || null,
  appliedBytes: encodeBytes(appliedBytes),
  savedAt: new Date().toISOString(),
});

export const validateBackupRecord = async (record, centerId, { requireApplied = true } = {}) => {
  if (!record || record.version !== 1) return { ok: false, error: "The stored backup is not a usable design backup." };
  if (!centerId || record.centerId !== centerId) {
    return { ok: false, error: "The stored backup does not belong to this center." };
  }
  if (!["absent", "present", "empty"].includes(record.state)) {
    return { ok: false, error: "The stored backup is incomplete." };
  }
  if (record.state !== "absent") {
    let bytes;
    try {
      bytes = decodeBytes(record.bytes);
    } catch {
      return { ok: false, error: "The stored backup could not be decoded." };
    }
    if (!bytes) return { ok: false, error: "The stored backup could not be decoded." };
    const digest = await bytesDigest(bytes);
    if (!record.digest || digest !== record.digest) {
      return { ok: false, error: "The stored backup does not match its digest." };
    }
  }
  if (requireApplied) {
    let applied;
    try {
      applied = decodeBytes(record.appliedBytes);
    } catch {
      return { ok: false, error: "The last applied design could not be decoded." };
    }
    if (!applied || !record.appliedDigest || await bytesDigest(applied) !== record.appliedDigest) {
      return { ok: false, error: "The last applied design could not be verified." };
    }
  }
  return { ok: true };
};

export const draftBaselineMatches = async (draft, live) => {
  if (!draft?.baseline || !live) return false;
  if (draft.baseline.state !== live.state) return false;
  if (live.state === "absent") return true;
  const saved = decodeBytes(draft.baseline.bytes);
  return Boolean(saved && live.bytes && bytesEqual(saved, live.bytes) && draft.baseline.digest === live.digest);
};

export const textBytes = (text) => encoder.encode(String(text ?? ""));

const openDesignDb = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("folio-design", 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains("centers")) db.createObjectStore("centers", { keyPath: "centerId" });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("The private design store could not be opened."));
});

const idbRequest = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export const resolveCenterIdentity = async ({ handle, kind, folderName } = {}) => {
  if (!handle || kind === "picked-files" || typeof handle.isSameEntry !== "function") {
    return { centerId: null, verified: false, folderName: folderName || "" };
  }
  try {
    const db = await openDesignDb();
    const rows = await idbRequest(db.transaction("centers").objectStore("centers").getAll());
    for (const row of rows || []) {
      if (row?.handle && await handle.isSameEntry(row.handle)) {
        return { centerId: row.centerId, verified: true, folderName: folderName || row.folderName || "" };
      }
    }
    const centerId = crypto.randomUUID();
    await idbRequest(db.transaction("centers", "readwrite").objectStore("centers").put({
      centerId,
      handle,
      folderName: folderName || "",
    }));
    return { centerId, verified: true, folderName: folderName || "" };
  } catch {
    return { centerId: null, verified: false, folderName: folderName || "" };
  }
};
