// Private design drafts and recovery operations. Every record has its own key and is written once,
// so two tabs cannot replace each other's work through a shared read-modify-write.

const DRAFT_PREFIX = "folio.design.draft.v1.";
const RETIRED_PREFIX = "folio.design.retired.v1.";
const BACKUP_PREFIX = "folio.design.backup.v1.";
export const PICKED_DRAFTS = "picked";
export const DESIGN_FIELDS = Object.freeze(["background", "text", "link", "font", "layout", "logo", "showName", "darkLogo", "icon", "version"]);

const asView = (bytes) => (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
const newId = () => crypto.randomUUID();

export const bytesDigest = async (bytes) => {
  if (bytes == null) return null;
  const hash = await crypto.subtle.digest("SHA-256", asView(bytes));
  return [...new Uint8Array(hash)].map((value) => value.toString(16).padStart(2, "0")).join("");
};

export const bytesEqual = (left, right) => {
  if (left == null || right == null) return left == null && right == null;
  const a = asView(left);
  const b = asView(right);
  if (a.byteLength !== b.byteLength) return false;
  for (let index = 0; index < a.byteLength; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
};

export const encodeBytes = (bytes) => {
  if (bytes == null) return null;
  const view = asView(bytes);
  let binary = "";
  for (let index = 0; index < view.length; index += 0x8000) {
    binary += String.fromCharCode(...view.subarray(index, index + 0x8000));
  }
  return btoa(binary);
};

export const decodeBytes = (value) => {
  if (value == null) return null;
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/u.test(value) || value.length % 4 !== 0) {
    throw new Error("The stored bytes are not valid base64.");
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
};

export const baselineFromRead = async ({ bytes, error, status } = {}) => {
  if (error) return { state: "unreadable", digest: null, bytes: null, status: status || "unreadable" };
  if (bytes == null) return { state: "absent", digest: null, bytes: null, status: "absent" };
  const view = new Uint8Array(asView(bytes));
  return {
    state: view.byteLength ? "present" : "empty",
    digest: await bytesDigest(view),
    bytes: view,
    status: status || (view.byteLength ? "present" : "empty"),
  };
};

export const baselinesMatch = (expected, actual) => {
  if (!expected || !actual || expected.state === "unreadable") return false;
  if (expected.state !== actual.state) return false;
  if (expected.state === "absent") return true;
  return expected.digest === actual.digest && bytesEqual(expected.bytes, actual.bytes);
};

const storeBaseline = (baseline) => ({
  state: baseline?.state || "unreadable",
  digest: baseline?.digest || null,
  status: baseline?.status || baseline?.state || "unreadable",
  bytes: encodeBytes(baseline?.bytes ?? null),
});

export const loadBaseline = (stored) => {
  try {
    if (!stored || !["absent", "present", "empty", "unreadable"].includes(stored.state)) return null;
    return { state: stored.state, digest: stored.digest || null, status: stored.status || stored.state, bytes: decodeBytes(stored.bytes ?? null) };
  } catch {
    return null;
  }
};

export const designFields = (theme = {}) => ({
  background: String(theme.background || "").trim(),
  text: String(theme.text || "").trim(),
  link: String(theme.link || "").trim(),
  font: theme.font === "sans" ? "sans" : "serif",
  layout: ["stack", "sidebar", "preview"].includes(theme.layout) ? theme.layout : "stack",
  logo: String(theme.logo || "").trim().toLowerCase(),
  showName: theme.showName !== false,
  darkLogo: String(theme.darkLogo || "").trim().toLowerCase(),
  icon: String(theme.icon || "").trim().toLowerCase(),
  version: theme.version === 2 ? 2 : 1,
});

export const sameDesign = (left, right) => {
  const a = designFields(left || {});
  const b = designFields(right || {});
  return DESIGN_FIELDS.every((name) => a[name] === b[name]);
};

export const sameVisibleDesign = (left, right) => {
  const a = designFields(left || {});
  const b = designFields(right || {});
  return ["background", "text", "link", "font", "layout", "logo", "showName", "darkLogo", "icon"].every((name) => a[name] === b[name]);
};

export const designChanges = (before = {}, after = {}) => {
  const previous = designFields(before);
  const next = designFields(after);
  return DESIGN_FIELDS
    .filter((name) => previous[name] !== next[name])
    .map((name) => ({
      field: name,
      from: previous[name] === "" || previous[name] == null ? "(default)" : previous[name],
      to: next[name] === "" || next[name] == null ? "(default)" : next[name],
    }));
};

export const draftRecord = async ({ centerId, draftId, parent, folderName, baseline, design, savedAt, revision, logoAsset, darkLogoAsset, iconAsset } = {}) => {
  const fields = designFields(design);
  return {
    version: 1,
    centerId,
    draftId: draftId || newId(),
    revision: revision || newId(),
    parent: parent || null,
    folderName: folderName || "",
    baseline: storeBaseline(baseline),
    design: fields,
    ...(logoAsset && logoAsset === fields.logo ? { logoAsset } : {}),
    ...(darkLogoAsset && darkLogoAsset === fields.darkLogo ? { darkLogoAsset } : {}),
    ...(iconAsset && iconAsset === fields.icon ? { iconAsset } : {}),
    savedAt: savedAt || new Date().toISOString(),
  };
};

export const backupRecord = async ({ centerId, baseline, operationId, kind, proposedBytes, proposedDigest, sourceOperationId, order } = {}) => ({
  version: 1,
  centerId,
  operationId: operationId || newId(),
  kind: kind || "apply",
  order: order || Date.now(),
  state: baseline?.state || "absent",
  digest: baseline?.digest || null,
  status: baseline?.status || baseline?.state || "absent",
  bytes: encodeBytes(baseline?.bytes ?? null),
  proposedDigest: proposedDigest || null,
  proposedBytes: encodeBytes(proposedBytes ?? null),
  sourceOperationId: sourceOperationId || null,
  savedAt: new Date().toISOString(),
});

export const validateBackupRecord = async (record, centerId, { requireApplied = true } = {}) => {
  if (!record || record.version !== 1) return { ok: false, error: "The stored backup is not a usable design backup." };
  if (!centerId || record.centerId !== centerId) return { ok: false, error: "The stored backup does not belong to this center." };
  if (!record.operationId) return { ok: false, error: "The stored backup is incomplete." };
  if (!["absent", "present", "empty"].includes(record.state)) return { ok: false, error: "The stored backup is incomplete." };
  if (record.state !== "absent") {
    let bytes;
    try {
      bytes = decodeBytes(record.bytes);
    } catch {
      return { ok: false, error: "The stored backup could not be decoded." };
    }
    if (!bytes) return { ok: false, error: "The stored backup could not be decoded." };
    if (!record.digest || await bytesDigest(bytes) !== record.digest) {
      return { ok: false, error: "The stored backup does not match its digest." };
    }
  }
  if (requireApplied) {
    let proposed;
    try {
      proposed = decodeBytes(record.proposedBytes ?? record.appliedBytes ?? null);
    } catch {
      return { ok: false, error: "The last applied design could not be decoded." };
    }
    const digest = record.proposedDigest || record.appliedDigest;
    if (!proposed || !digest || await bytesDigest(proposed) !== digest) {
      return { ok: false, error: "The last applied design could not be verified." };
    }
  }
  return { ok: true };
};

const newestFirst = (a, b) => String(b.savedAt).localeCompare(String(a.savedAt)) || String(b.revision).localeCompare(String(a.revision));

export const createDesignStore = (storage) => {
  const backing = () => storage || globalThis.localStorage;
  const read = (key) => {
    try {
      const raw = backing().getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const writeOnce = (key, value) => {
    const text = JSON.stringify(value);
    backing().setItem(key, text);
    if (backing().getItem(key) !== text) throw new Error("The private design store did not keep the saved copy.");
    return JSON.parse(text);
  };
  const keys = (prefix) => {
    const found = [];
    try {
      const store = backing();
      for (let index = 0; index < store.length; index += 1) {
        const key = store.key(index);
        if (key?.startsWith(prefix)) found.push(key);
      }
    } catch {
      return [];
    }
    return found;
  };
  const draftKey = (centerId, draftId, revision) => `${DRAFT_PREFIX}${centerId}/${draftId}/${revision}`;
  const retiredKey = (centerId, draftId, revision) => `${RETIRED_PREFIX}${centerId}/${draftId}/${revision}`;
  const operationKey = (centerId, operationId) => `${BACKUP_PREFIX}${centerId}/${operationId}`;

  const revisions = (centerId) => keys(`${DRAFT_PREFIX}${centerId}/`).map((key) => {
    const row = read(key);
    if (!row || row.version !== 1 || row.centerId !== centerId || !row.draftId || !row.revision || !row.design) return null;
    return key === draftKey(centerId, row.draftId, row.revision) ? row : null;
  }).filter(Boolean);

  const readOperation = (centerId, operationId) => {
    if (!centerId || !operationId) return null;
    const key = operationKey(centerId, operationId);
    const row = read(key);
    if (!row || row.operationId !== operationId) return null;
    const receipt = read(`${key}/receipt`);
    const aborted = read(`${key}/aborted`);
    const settled = receipt?.operationId === operationId && receipt.centerId === centerId ? receipt : null;
    return {
      ...row,
      receipt: settled,
      aborted: aborted?.operationId === operationId,
    };
  };

  return {
    writeDraft(centerId, record) {
      if (!centerId) throw new Error("A center identity is required before saving a design draft.");
      const next = { ...record, centerId, draftId: record.draftId || newId(), revision: record.revision || newId() };
      return writeOnce(draftKey(centerId, next.draftId, next.revision), next);
    },
    listDrafts(centerId) {
      if (!centerId) return [];
      const rows = revisions(centerId);
      const superseded = new Set(rows.filter((row) => row.parent).map((row) => `${row.draftId}/${row.parent}`));
      const retired = new Set(keys(`${RETIRED_PREFIX}${centerId}/`).map((key) => key.slice(`${RETIRED_PREFIX}${centerId}/`.length)));
      return rows
        .filter((row) => !superseded.has(`${row.draftId}/${row.revision}`) && !retired.has(`${row.draftId}/${row.revision}`))
        .sort(newestFirst);
    },
    retireDraft(centerId, draftId, revision) {
      if (!centerId || !draftId || !revision) return;
      writeOnce(retiredKey(centerId, draftId, revision), { version: 1, centerId, draftId, revision });
    },
    async writeBackup(centerId, record) {
      if (!centerId) throw new Error("A verified center identity is required before saving a design backup.");
      const checked = await validateBackupRecord(record, centerId, { requireApplied: false });
      if (!checked.ok) throw new Error(checked.error);
      const key = operationKey(centerId, record.operationId);
      if (read(key)) throw new Error("This design operation is already stored.");
      writeOnce(key, record);
      const saved = read(key);
      const again = await validateBackupRecord(saved, centerId, { requireApplied: false });
      if (!again.ok) throw new Error("The design backup could not be verified.");
      return saved;
    },
    finishBackup(centerId, operationId, { appliedDigest, appliedBytes, outcome }) {
      return writeOnce(`${operationKey(centerId, operationId)}/receipt`, {
        version: 1, centerId, operationId, appliedDigest, appliedBytes: encodeBytes(appliedBytes), outcome: outcome || "verified",
      });
    },
    abortBackup(centerId, operationId) {
      return writeOnce(`${operationKey(centerId, operationId)}/aborted`, { version: 1, centerId, operationId });
    },
    readOperation,
    listOperations(centerId) {
      if (!centerId) return [];
      const prefix = `${BACKUP_PREFIX}${centerId}/`;
      return keys(prefix)
        .map((key) => key.slice(prefix.length))
        .filter((id) => id && !id.includes("/"))
        .map((id) => readOperation(centerId, id))
        .filter(Boolean)
        .sort((a, b) => (b.order || 0) - (a.order || 0) || String(b.operationId).localeCompare(String(a.operationId)));
    },
  };
};

// The recovery point for the file on disk: the newest operation whose proposed bytes are that file.
export const recoveryPointFor = (operations, live) => {
  for (const operation of operations || []) {
    if (operation.aborted) continue;
    if (operation.receipt) {
      return live?.state === "present" && operation.receipt.appliedDigest === live.digest ? operation : null;
    }
    if (live?.state === "present" && operation.proposedDigest && operation.proposedDigest === live.digest) return operation;
  }
  return null;
};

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

const listCenterRows = (db) => idbRequest(db.transaction("centers").objectStore("centers").getAll());

// Inserts only when no other tab added a center since the rows were read.
const claimCenter = (db, seen, row) => new Promise((resolve, reject) => {
  const transaction = db.transaction("centers", "readwrite");
  const store = transaction.objectStore("centers");
  let claimed = false;
  const count = store.count();
  count.onsuccess = () => {
    if (count.result !== seen) return;
    store.add(row);
    claimed = true;
  };
  transaction.oncomplete = () => resolve(claimed);
  transaction.onerror = () => reject(transaction.error);
  transaction.onabort = () => reject(transaction.error || new Error("The private design store stopped."));
});

const matchCenters = async (handle, rows) => {
  const matches = [];
  for (const row of rows || []) {
    if (row?.handle && await handle.isSameEntry(row.handle).catch(() => false)) matches.push(row);
  }
  return matches.sort((a, b) => String(a.centerId).localeCompare(String(b.centerId)));
};

export const resolveCenterIdentity = async ({ handle, kind, folderName } = {}) => {
  const none = { centerId: null, verified: false, folderName: folderName || "" };
  if (!handle || kind !== "file-system-access" || typeof handle.isSameEntry !== "function") return none;
  const resolve = async () => {
    const db = await openDesignDb();
    try {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const rows = await listCenterRows(db);
        const [match] = await matchCenters(handle, rows);
        if (match) return { centerId: match.centerId, verified: true, folderName: folderName || match.folderName || "" };
        const centerId = newId();
        if (await claimCenter(db, rows.length, { centerId, handle, folderName: folderName || "" })) {
          return { centerId, verified: true, folderName: folderName || "" };
        }
      }
      return none;
    } finally {
      db.close();
    }
  };
  try {
    const locks = globalThis.navigator?.locks;
    return await (locks ? locks.request("folio-design-identity", resolve) : resolve());
  } catch {
    return none;
  }
};

export const centerIdentityHolds = async ({ handle, centerId }) => {
  if (!handle || !centerId) return false;
  try {
    const db = await openDesignDb();
    try {
      const row = await idbRequest(db.transaction("centers").objectStore("centers").get(centerId));
      return Boolean(row?.handle) && await handle.isSameEntry(row.handle);
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
};
