// Shared section records as plain JSON. This file does not import the editor, so the workflow commands can use it
// without installing any packages.

import { sharedSectionPolicyAllowed, sharedSectionUpdatePolicy } from "./section-editor/pattern-definitions.js";

export const parsePatternData = (value) => {
  const copy = (parsed) => {
    try { return JSON.parse(JSON.stringify(parsed)); } catch { return {}; }
  };
  if (!value) return {};
  if (typeof value === "object") return copy(value);
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? copy(parsed) : {};
  } catch {
    return {};
  }
};

export const SHARED_SECTION_REPLACEMENT_MESSAGE = "Replace this section with the shared record. Local edits to that instance will be replaced.";

const clonePatternJson = (value) => {
  try { return JSON.parse(JSON.stringify(value)); } catch { return {}; }
};

const provenanceRecord = (attrs) => parsePatternData(attrs?.provenance);

export const sharedSectionRecordFromInstance = (attrs, id) => ({
  id: String(id || ""),
  patternType: String(attrs?.patternType || ""),
  message: String(attrs?.message ?? ""),
  patternData: clonePatternJson(parsePatternData(attrs?.patternData)),
  updatePolicy: {
    mode: sharedSectionUpdatePolicy.mode,
    propagation: sharedSectionUpdatePolicy.propagation,
  },
});

export const withSharedSectionSource = (attrs, { id, sourceHash } = {}) => {
  const provenance = provenanceRecord(attrs);
  return {
    ...attrs,
    provenance: {
      ...provenance,
      mode: provenance.mode || "copy-on-insert",
      sharedSectionId: String(id || ""),
      sharedSourceHash: String(sourceHash || ""),
    },
  };
};

export const sharedSectionSource = (attrs) => {
  const provenance = provenanceRecord(attrs);
  return {
    sharedSectionId: String(provenance.sharedSectionId || ""),
    sharedSourceHash: String(provenance.sharedSourceHash || ""),
  };
};

const visitDocumentNodes = (node, visit) => {
  if (!node || typeof node !== "object") return;
  visit(node);
  for (const child of node.content || []) visitDocumentNodes(child, visit);
};

export const findPatternInstance = (articleDocument, instanceId) => {
  let match = null;
  visitDocumentNodes(articleDocument, (node) => {
    if (!match && node.type === "patternBlock" && node.attrs?.instanceId === instanceId) match = node;
  });
  return match;
};

// Plans an explicit replacement. It does not change the instance.
// planPatternDefinitionUpdate likewise refuses to reinterpret an instance on its own.
export const planSharedSectionReplacement = ({ attrs, record, sourceHash } = {}) => {
  const provenance = provenanceRecord(attrs);
  const sharedSectionId = String(provenance.sharedSectionId || "");
  const storedHash = String(provenance.sharedSourceHash || "");
  const currentHash = String(sourceHash || "");
  if (!sharedSectionId) return { offer: false, reason: "not-shared" };
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { offer: false, reason: "missing-record" };
  }
  if (!sharedSectionPolicyAllowed(record.updatePolicy)) {
    return {
      offer: false,
      reason: "update-policy",
      conflicts: [{
        path: "updatePolicy",
        message: "Macro updates must be copy-on-insert and never automatic.",
      }],
    };
  }
  if (record.patternType && attrs?.patternType && String(record.patternType) !== String(attrs.patternType)) {
    return {
      offer: false,
      reason: "identity",
      conflicts: [{
        path: "definition.id",
        message: "Section pattern identity cannot change during an instance update.",
      }],
    };
  }
  if (storedHash === currentHash) return { offer: false, reason: "current" };
  return {
    offer: true,
    message: SHARED_SECTION_REPLACEMENT_MESSAGE,
    sharedSectionId,
    storedHash,
    sourceHash: currentHash,
  };
};

export const applySharedSectionReplacement = (attrs, { record, sourceHash } = {}) => {
  const plan = planSharedSectionReplacement({ attrs, record, sourceHash });
  if (!plan.offer) return { ok: false, attrs, plan };
  const provenance = provenanceRecord(attrs);
  return {
    ok: true,
    plan,
    attrs: {
      ...attrs,
      message: typeof record.message === "string" ? record.message : String(attrs?.message ?? ""),
      patternData: clonePatternJson(parsePatternData(record.patternData)),
      patternType: attrs?.patternType,
      provenance: {
        ...provenance,
        mode: provenance.mode || "copy-on-insert",
        sharedSectionId: provenance.sharedSectionId,
        sharedSourceHash: String(sourceHash || ""),
      },
    },
  };
};

export const mapPatternInstance = (articleDocument, instanceId, updateAttrs) => {
  let found = false;
  const visit = (node) => {
    if (!node || typeof node !== "object") return node;
    if (node.type === "patternBlock" && node.attrs?.instanceId === instanceId) {
      found = true;
      return { ...node, attrs: updateAttrs(node.attrs) };
    }
    if (!Array.isArray(node.content)) return { ...node };
    return { ...node, content: node.content.map(visit) };
  };
  const next = visit(articleDocument);
  return { found, document: next };
};
