import {
  articlePlainText,
  canonicalJSONString,
  contentFingerprint,
  safeLinkDestination,
} from "./article-package.js";

export const FOLIO_REVISION_COMPARE_VERSION = "minimus-folio-revision-compare.v1";

// A screenshot change is its own sentence. The hash stays out of the prose diff.
export const screenshotChangeNote = ({ beforeAlt = "", afterAlt = "", missing = false } = {}) => {
  const before = String(beforeAlt || "").replace(/\s+/gu, " ").trim();
  const after = String(afterAlt || "").replace(/\s+/gu, " ").trim();
  if (missing) return before ? `The screenshot “${before}” is missing.` : "The screenshot file is missing.";
  if (before && after && before !== after) return `The screenshot alt text changed from “${before}” to “${after}”.`;
  if (!before && after) return `The screenshot is “${after}”.`;
  if (before && !after) return `The screenshot “${before}” was removed.`;
  return "";
};

const CATEGORY_DEFINITIONS = Object.freeze([
  Object.freeze({ id: "title_metadata", label: "Title and metadata" }),
  Object.freeze({ id: "sections", label: "Sections and headings" }),
  Object.freeze({ id: "prose", label: "Prose and lists" }),
  Object.freeze({ id: "links", label: "Links" }),
  Object.freeze({ id: "images_layout", label: "Images and layouts" }),
  Object.freeze({ id: "section_patterns", label: "Section patterns" }),
  Object.freeze({ id: "protected", label: "Protected content" }),
]);

export const REVISION_COMPARE_CATEGORY_IDS = Object.freeze(
  CATEGORY_DEFINITIONS.map(({ id }) => id),
);

export const REVISION_COMPARE_WRITE_ELIGIBILITY = Object.freeze({
  article: "not_eligible",
  cms: "not_eligible",
  external: "not_eligible",
});

const FINGERPRINT_ALGORITHM = "fnv1a32-non-security";
const PROSE_TYPES = new Set(["paragraph", "bulletList", "orderedList"]);
const ASSET_FIELDS = ["assetId", "alt", "title", "localStaged", "contentHash"];
const LAYOUT_FIELDS = ["width", "wrap", "crop", "focal"];
const PATTERN_EDITOR_FIELDS = [
  ["pattern_type", "patternType"],
  ["definition_id", "definitionId"],
  ["definition_version", "definitionVersion"],
  ["pattern_structure", "patternStructure"],
];

const fingerprintRecord = (value) => Object.freeze({
  algorithm: FINGERPRINT_ALGORITHM,
  value: contentFingerprint(value),
});

const normalizedText = (value) => String(value || "").replace(/\s+/gu, " ").trim();
const EXCERPT_LIMIT = 120;
// Keep a word whole when the cut allows it, and always mark a shortened excerpt.
const markedExcerpt = (value) => {
  const text = normalizedText(value);
  if (!text) return null;
  if (text.length <= EXCERPT_LIMIT) return text;
  const window = text.slice(0, EXCERPT_LIMIT);
  const lastSpace = window.lastIndexOf(" ");
  const cut = lastSpace >= 40 ? lastSpace : EXCERPT_LIMIT;
  return `${text.slice(0, cut).trimEnd()}…`;
};
const excerpt = (node) => markedExcerpt(articlePlainText(node));
const displayValue = (value) => value === null || value === undefined ? null : String(value);
const pathFor = (index, suffix = "") => `doc.content[${index}]${suffix}`;

const parsePatternData = (value) => {
  if (value && typeof value === "object") return value;
  try {
    const parsed = JSON.parse(String(value || "{}"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const patternCounts = (value) => Object.fromEntries(
  Object.entries(parsePatternData(value))
    .filter(([, item]) => Array.isArray(item))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => [key, item.length]),
);

const prosePlainText = (node) => {
  if (!node || typeof node !== "object") return "";
  if (node.type === "text") return String(node.text || "");
  return normalizedText((node.content || []).map(prosePlainText).join(" "));
};

const listItemCount = (node) => {
  if (!node || typeof node !== "object") return 0;
  return (node.type === "listItem" ? 1 : 0)
    + (node.content || []).reduce((sum, child) => sum + listItemCount(child), 0);
};

const listNestingDepth = (node, depth = 0) => {
  if (!node || typeof node !== "object") return depth;
  const nextDepth = ["bulletList", "orderedList"].includes(node.type) ? depth + 1 : depth;
  return Math.max(
    nextDepth,
    ...(node.content || []).map((child) => listNestingDepth(child, nextDepth)),
  );
};

const sectionBodyCounts = (content) => {
  const counts = new Map();
  for (let index = 0; index < content.length; index += 1) {
    const node = content[index];
    if (node?.type !== "heading" || ![2, 3].includes(Number(node.attrs?.level))) continue;
    let count = 0;
    for (let next = index + 1; next < content.length; next += 1) {
      const candidate = content[next];
      if (candidate?.type === "heading" && [2, 3].includes(Number(candidate.attrs?.level))) break;
      count += 1;
    }
    counts.set(index, count);
  }
  return counts;
};

const collectLinks = (node, topLevelPosition, topLevelPath, sectionAnchor) => {
  const links = [];
  const visit = (candidate, suffix = "") => {
    if (!candidate || typeof candidate !== "object") return;
    if (candidate.type === "text") {
      const anchor = normalizedText(candidate.text);
      for (const mark of candidate.marks || []) {
        if (mark?.type !== "link") continue;
        const href = String(mark.attrs?.href || "").trim();
        links.push({
          category: "links",
          unit: "link",
          label: anchor || href || "Link",
          path: `${topLevelPath}${suffix}`,
          position: topLevelPosition,
          sectionAnchor,
          identity: {
            strategy: "content_hash",
            value: contentFingerprint({ href, anchor }),
          },
          fallbackKey: `${topLevelPosition}:${anchor}`,
          values: {
            href,
            text: anchor,
            safety: safeLinkDestination(href) ? "safe" : "unsafe",
          },
          node: candidate,
        });
      }
      return;
    }
    (candidate.content || []).forEach((child, index) => visit(child, `${suffix}.content[${index}]`));
  };
  visit(node);
  return links;
};

const unitForNode = (node, index, sectionAnchor, sectionBlockCount) => {
  const attrs = node?.attrs || {};
  const nodePath = pathFor(index);
  if (node?.type === "managedBlock") {
    const hasRawSource = attrs.rawSource !== undefined && attrs.rawSource !== null;
    return {
      category: "protected",
      unit: "managed",
      label: String(attrs.title || attrs.managedId || "Managed content"),
      path: nodePath,
      position: index,
      sectionAnchor,
      identity: {
        strategy: attrs.managedId ? "managed_id" : "position",
        value: String(attrs.managedId || index),
      },
      values: {
        raw_source_available: hasRawSource,
        raw_source_fingerprint: hasRawSource ? contentFingerprint(String(attrs.rawSource)) : null,
      },
      node,
    };
  }
  if (node?.type === "patternBlock" || (
    ["orderedList", "bulletList"].includes(node?.type) && attrs.sourceGroup
  )) {
    const patternData = parsePatternData(attrs.patternData);
    return {
      category: "section_patterns",
      unit: "section_pattern",
      label: String(attrs.patternType || attrs.sourceGroup || "Section pattern")
        .replaceAll("-", " "),
      path: nodePath,
      position: index,
      sectionAnchor,
      identity: {
        strategy: attrs.instanceId ? "instance_id" : attrs.sourceGroup ? "stable_anchor" : "position",
        value: String(attrs.instanceId || attrs.sourceGroup || index),
      },
      values: {
        patternType: attrs.patternType || (attrs.sourceGroup ? "ordered_steps" : ""),
        definitionId: attrs.definitionId || null,
        definitionVersion: attrs.definitionVersion || null,
        patternStructure: attrs.patternStructure || null,
        message: attrs.message || "",
        patternData,
        patternCounts: patternCounts(patternData),
      },
      node,
    };
  }
  if (node?.type === "assetBlock") {
    return {
      category: "images_layout",
      unit: "image",
      label: String(attrs.title || attrs.alt || attrs.assetId || "Image"),
      path: nodePath,
      position: index,
      sectionAnchor,
      identity: {
        strategy: attrs.instanceId ? "instance_id" : "content_hash",
        value: String(attrs.instanceId || attrs.assetId || contentFingerprint(attrs)),
      },
      values: Object.fromEntries([...ASSET_FIELDS, ...LAYOUT_FIELDS].map((field) => [
        field,
        attrs[field] ?? null,
      ])),
      node,
    };
  }
  if (node?.type === "heading" && [2, 3].includes(Number(attrs.level))) {
    return {
      category: "sections",
      unit: "heading",
      label: articlePlainText(node) || "Untitled heading",
      path: nodePath,
      position: index,
      sectionAnchor: String(attrs.stableAnchor || index),
      identity: {
        strategy: attrs.stableAnchor ? "stable_anchor" : "position",
        value: String(attrs.stableAnchor || index),
      },
      values: {
        level: Number(attrs.level),
        text: articlePlainText(node),
        jumpInclude: attrs.jumpInclude ?? "true",
        jumpLabel: attrs.jumpLabel || "",
        sectionBlockCount,
      },
      node,
    };
  }
  if (PROSE_TYPES.has(node?.type)) {
    const text = prosePlainText(node);
    const isList = ["bulletList", "orderedList"].includes(node.type);
    return {
      category: "prose",
      unit: isList ? "list" : "paragraph",
      label: excerpt(node) || (isList ? "List" : "Paragraph"),
      path: nodePath,
      position: index,
      sectionAnchor,
      identity: {
        strategy: text ? "content_hash" : "position",
        value: text ? contentFingerprint(text) : String(index),
      },
      fallbackKey: `${node.type}:${index}`,
      values: {
        text,
        list_kind: isList ? node.type : null,
        item_count: isList ? listItemCount(node) : null,
        nesting_depth: isList ? listNestingDepth(node) : null,
      },
      node,
    };
  }
  return null;
};

const collectUnits = (documentValue) => {
  const content = Array.isArray(documentValue?.content) ? documentValue.content : [];
  const bodyCounts = sectionBodyCounts(content);
  const units = [];
  const links = [];
  let sectionAnchor = null;
  content.forEach((node, index) => {
    if (node?.type === "heading" && [2, 3].includes(Number(node.attrs?.level))) {
      sectionAnchor = String(node.attrs?.stableAnchor || index);
    }
    const unit = unitForNode(node, index, sectionAnchor, bodyCounts.get(index) || 0);
    if (unit) units.push(unit);
    if (PROSE_TYPES.has(node?.type)) {
      links.push(...collectLinks(node, index, pathFor(index), sectionAnchor));
    }
  });
  return [...units, ...links];
};

const detail = (field, from, to, extra = {}) => ({
  field,
  from: displayValue(from),
  to: displayValue(to),
  ...extra,
});

const patternValueDetails = (from, to, path = "pattern_data") => {
  if (canonicalJSONString(from) === canonicalJSONString(to)) return [];
  if (Array.isArray(from) && Array.isArray(to)) {
    return Array.from({ length: Math.max(from.length, to.length) }, (_, index) =>
      patternValueDetails(from[index], to[index], `${path}[${index}]`)).flat();
  }
  if (from && to && typeof from === "object" && typeof to === "object"
    && !Array.isArray(from) && !Array.isArray(to)) {
    return [...new Set([...Object.keys(from), ...Object.keys(to)])].sort()
      .flatMap((key) => patternValueDetails(from[key], to[key], `${path}.${key}`));
  }
  const value = (item) => item && typeof item === "object" ? canonicalJSONString(item) : item;
  return [detail(path, value(from), value(to))];
};

const changedDetails = (baseline, current) => {
  if (baseline.category === "protected") {
    if (canonicalJSONString(baseline.values) === canonicalJSONString(current.values)) return [];
    return [detail(
      "raw_source_integrity",
      baseline.values.raw_source_available ? "immutable baseline available" : "immutable baseline unavailable",
      current.values.raw_source_available
        ? baseline.values.raw_source_fingerprint === current.values.raw_source_fingerprint
          ? "matches immutable baseline"
          : "differs from immutable baseline"
        : "current raw source unavailable",
    )];
  }
  if (baseline.category === "sections") {
    return [
      ["level", "level"],
      ["text", "text"],
      ["jumpInclude", "jump_include"],
      ["jumpLabel", "jump_label"],
    ].filter(([key]) => baseline.values[key] !== current.values[key])
      .map(([key, field]) => detail(field, baseline.values[key], current.values[key]));
  }
  if (baseline.category === "prose") {
    return ["text", "list_kind", "item_count", "nesting_depth"]
      .filter((field) => baseline.values[field] !== current.values[field])
      .map((field) => detail(field, baseline.values[field], current.values[field]));
  }
  if (baseline.category === "links") {
    return ["href", "text", "safety"]
      .filter((field) => baseline.values[field] !== current.values[field])
      .map((field) => detail(field, baseline.values[field], current.values[field]));
  }
  if (baseline.category === "images_layout") {
    return [...ASSET_FIELDS, ...LAYOUT_FIELDS]
      .filter((field) => baseline.values[field] !== current.values[field])
      .map((field) => detail(field, baseline.values[field], current.values[field]));
  }
  if (baseline.category === "section_patterns") {
    const fields = PATTERN_EDITOR_FIELDS
      .filter(([, key]) => baseline.values[key] !== current.values[key])
      .map(([field, key]) => detail(field, baseline.values[key], current.values[key]));
    if (baseline.values.message !== current.values.message) {
      fields.push(detail("message", baseline.values.message, current.values.message));
    }
    const countKeys = [...new Set([
      ...Object.keys(baseline.values.patternCounts),
      ...Object.keys(current.values.patternCounts),
    ])].sort();
    for (const key of countKeys) {
      if (baseline.values.patternCounts[key] === current.values.patternCounts[key]) continue;
      fields.push(detail(
        `pattern_data.${key}_count`,
        baseline.values.patternCounts[key] || 0,
        current.values.patternCounts[key] || 0,
      ));
    }
    fields.push(...patternValueDetails(baseline.values.patternData, current.values.patternData));
    return fields;
  }
  return [];
};

const unitForChange = (baseline, current, details) => {
  if (current.category !== "images_layout") return current.unit;
  return details.some(({ field }) => ASSET_FIELDS.includes(field)) ? "image" : "layout";
};

const changeRecord = ({ baseline = null, current = null, kind, details = [] }) => {
  const source = current || baseline;
  return {
    id: "",
    category: source.category,
    kind,
    unit: unitForChange(baseline || source, current || source, details),
    label: source.label,
    baseline_path: baseline?.path ?? null,
    current_path: current?.path ?? null,
    baseline_position: baseline?.position ?? null,
    current_position: current?.position ?? null,
    identity: source.identity,
    detail: details,
    excerpt: {
      baseline: baseline ? excerpt(baseline.node) : null,
      current: current ? excerpt(current.node) : null,
    },
    protected: source.category === "protected",
  };
};

const findMatchIndex = (baseline, currentUnits, used) => {
  const exact = currentUnits.findIndex((candidate, index) =>
    !used.has(index)
      && candidate.category === baseline.category
      && candidate.unit === baseline.unit
      && candidate.identity.strategy === baseline.identity.strategy
      && candidate.identity.value === baseline.identity.value);
  if (exact >= 0) return exact;
  if (!baseline.fallbackKey) return -1;
  return currentUnits.findIndex((candidate, index) =>
    !used.has(index)
      && candidate.category === baseline.category
      && candidate.unit === baseline.unit
      && candidate.fallbackKey === baseline.fallbackKey);
};

const collectProtectedUnits = (documentValue) => {
  const content = Array.isArray(documentValue?.content) ? documentValue.content : [];
  const units = [];
  content.forEach((node, index) => {
    if (node?.type !== "managedBlock") return;
    const unit = unitForNode(node, index, null, 0);
    if (unit) units.push(unit);
  });
  return units;
};

const protectedIdentity = (unit) => `${unit.identity.strategy}:${unit.identity.value}`;

// Health only needs this boolean. It follows the same protected matching as the
// full comparison, including the immutable baseline's authoritative values.
const protectedRevisionDrift = (baselineDocument, currentDocument, protectedBaselineDocument = baselineDocument) => {
  const currentUnits = collectProtectedUnits(currentDocument);
  const currentProtectedIdentities = new Set(currentUnits.map(protectedIdentity));
  const authoritativeProtectedUnits = collectProtectedUnits(protectedBaselineDocument);
  const authoritativeProtectedByIdentity = new Map(authoritativeProtectedUnits.map((unit) => [
    protectedIdentity(unit),
    unit,
  ]));
  const selectedProtectedIdentities = new Set();
  const baselineUnits = [];
  for (const unit of collectProtectedUnits(baselineDocument)) {
    const identity = protectedIdentity(unit);
    const authoritative = authoritativeProtectedByIdentity.get(identity);
    if (!authoritative) {
      if (!currentProtectedIdentities.has(identity)) baselineUnits.push(unit);
      continue;
    }
    selectedProtectedIdentities.add(identity);
    baselineUnits.push({ ...unit, values: authoritative.values });
  }
  for (const unit of authoritativeProtectedUnits) {
    const identity = protectedIdentity(unit);
    if (!selectedProtectedIdentities.has(identity)) baselineUnits.push(unit);
  }
  const usedCurrent = new Set();
  for (const baseline of baselineUnits) {
    const currentIndex = findMatchIndex(baseline, currentUnits, usedCurrent);
    if (currentIndex < 0) return true;
    usedCurrent.add(currentIndex);
    if (canonicalJSONString(baseline.values) !== canonicalJSONString(currentUnits[currentIndex].values)) {
      return true;
    }
  }
  return currentUnits.some((_, index) => !usedCurrent.has(index));
};

const compareUnits = (baselineDocument, currentDocument, protectedBaselineDocument = baselineDocument) => {
  const selectedBaselineUnits = collectUnits(baselineDocument);
  const currentUnits = collectUnits(currentDocument);
  const currentProtectedIdentities = new Set(currentUnits
    .filter((unit) => unit.category === "protected")
    .map((unit) => `${unit.identity.strategy}:${unit.identity.value}`));
  const authoritativeProtectedUnits = collectUnits(protectedBaselineDocument)
    .filter((unit) => unit.category === "protected");
  const authoritativeProtectedByIdentity = new Map(authoritativeProtectedUnits.map((unit) => [
    `${unit.identity.strategy}:${unit.identity.value}`,
    unit,
  ]));
  const selectedProtectedIdentities = new Set();
  const baselineUnits = selectedBaselineUnits.flatMap((unit) => {
    if (unit.category !== "protected") return [unit];
    const identity = `${unit.identity.strategy}:${unit.identity.value}`;
    const authoritative = authoritativeProtectedByIdentity.get(identity);
    if (!authoritative) return currentProtectedIdentities.has(identity) ? [] : [unit];
    selectedProtectedIdentities.add(identity);
    return [{ ...unit, values: authoritative.values }];
  });
  for (const unit of authoritativeProtectedUnits) {
    const identity = `${unit.identity.strategy}:${unit.identity.value}`;
    if (!selectedProtectedIdentities.has(identity)) baselineUnits.push(unit);
  }
  const usedCurrent = new Set();
  const changes = [];
  const matchedPositions = [];
  const positionOnlyCandidates = new Set();
  const sourceDrift = protectedRevisionDrift(
    baselineDocument,
    currentDocument,
    protectedBaselineDocument,
  );

  for (const baseline of baselineUnits) {
    const currentIndex = findMatchIndex(baseline, currentUnits, usedCurrent);
    if (currentIndex < 0) {
      changes.push(changeRecord({ baseline, kind: "removed" }));
      continue;
    }
    usedCurrent.add(currentIndex);
    const current = currentUnits[currentIndex];
    if (baseline.category !== "links") {
      matchedPositions.push({
        baseline_position: baseline.position,
        current_position: current.position,
      });
    }
    const details = changedDetails(baseline, current);
    const moved = baseline.position !== current.position
      && baseline.category !== "links";
    if (moved) {
      if (current.category === "sections") {
        details.push(detail(
          "section_block_count",
          baseline.values.sectionBlockCount,
          current.values.sectionBlockCount,
        ));
      }
      const change = changeRecord({ baseline, current, kind: "moved", details });
      changes.push(change);
      if (canonicalJSONString(baseline.values) === canonicalJSONString(current.values)) {
        positionOnlyCandidates.add(change);
      }
    } else if (details.length) {
      changes.push(changeRecord({ baseline, current, kind: "changed", details }));
    }
  }

  currentUnits.forEach((current, index) => {
    if (!usedCurrent.has(index)) {
      changes.push(changeRecord({ current, kind: "added" }));
    }
  });
  const orderedMatches = [...matchedPositions].sort((left, right) =>
    left.current_position - right.current_position);
  // A uniform offset is presentational only when the matched units retain their
  // complete relative order. Any crossing keeps every move visible as a reorder.
  const relativeOrderPreserved = orderedMatches.every((match, index) =>
    index === 0 || match.baseline_position > orderedMatches[index - 1].baseline_position);
  return {
    changes: changes.map((change) => ({
      ...change,
      position_only: relativeOrderPreserved && positionOnlyCandidates.has(change),
    })),
    sourceDrift,
  };
};

const titleMetadataChange = (baseline, current, baselineMetadata, currentMetadata) => {
  const fields = [];
  if (baseline.title !== current.title) fields.push(detail("title", baseline.title, current.title));
  for (const field of ["breadcrumb", "kicker", "meta"]) {
    if (baselineMetadata[field] === currentMetadata[field]) continue;
    fields.push(detail(field, baselineMetadata[field], currentMetadata[field], { authored: false }));
  }
  if (!fields.length) return null;
  return {
    id: "",
    category: "title_metadata",
    kind: "changed",
    unit: fields.some(({ field }) => field === "title") ? "title" : "metadata",
    label: fields.length === 1 && fields[0].field === "title" ? "Article title" : "Article title and metadata",
    baseline_path: "title",
    current_path: "title",
    baseline_position: -1,
    current_position: -1,
    identity: { strategy: "position", value: "title_metadata" },
    detail: fields,
    excerpt: {
      baseline: markedExcerpt(baseline.title),
      current: markedExcerpt(current.title),
    },
    protected: false,
  };
};

const sortedChanges = (changes) => changes.sort((left, right) => {
  const leftPosition = left.current_position ?? left.baseline_position ?? Number.MAX_SAFE_INTEGER;
  const rightPosition = right.current_position ?? right.baseline_position ?? Number.MAX_SAFE_INTEGER;
  return leftPosition - rightPosition
    || REVISION_COMPARE_CATEGORY_IDS.indexOf(left.category)
      - REVISION_COMPARE_CATEGORY_IDS.indexOf(right.category)
    || left.identity.value.localeCompare(right.identity.value);
}).map((change, index) => ({
  ...change,
  position_only: change.position_only === true,
  id: `chg-${String(index + 1).padStart(4, "0")}`,
}));

const summaryFor = (changes) => {
  const summary = {
    added: 0,
    changed: 0,
    moved: 0,
    removed: 0,
    total: changes.length,
    protected_touched: changes.some(({ protected: protectedValue }) => protectedValue),
    by_category: {},
  };
  for (const change of changes) {
    summary[change.kind] += 1;
    summary.by_category[change.category] ||= { added: 0, changed: 0, moved: 0, removed: 0 };
    summary.by_category[change.category][change.kind] += 1;
  }
  return summary;
};

const positionShiftsFor = (changes) => {
  const shifts = changes.filter(({ position_only: positionOnly }) => positionOnly);
  const grouped = new Map();
  for (const change of shifts) {
    const offset = change.current_position - change.baseline_position;
    grouped.set(offset, [...(grouped.get(offset) || []), change]);
  }
  const groups = [...grouped.entries()].sort(([left], [right]) => left - right)
    .map(([offset, group]) => {
      const direction = offset > 0 ? "down" : "up";
      const distance = Math.abs(offset);
      const positions = distance === 1 ? "one" : `${distance} positions`;
      const causeKind = offset > 0 ? "added" : "removed";
      const causePositionField = offset > 0 ? "current_position" : "baseline_position";
      const firstShiftPosition = Math.min(...group.map((change) => change[causePositionField]));
      const cause = changes.find((change) => !change.position_only
        && change.kind === causeKind
        && Number(change[causePositionField]) < firstShiftPosition);
      const causeSubject = ["sections", "section_patterns"].includes(cause?.category)
        ? "a section" : "content";
      const causeAction = offset > 0 ? "was inserted" : "was removed";
      const subject = `${group.length} ${group.length === 1 ? "block" : "blocks"}`;
      const pronoun = group.length === 1 ? "it" : "them";
      return {
        offset,
        count: group.length,
        statement: `${subject} shifted ${direction} by ${positions} because ${causeSubject} ${causeAction} above ${pronoun}.`,
      };
    });
  return {
    count: shifts.length,
    groups,
  };
};

const resultWithFingerprint = (body) => ({
  ...body,
  content_fingerprint: fingerprintRecord(body),
});

const revisionComparisonContext = ({
  baseline = null,
  current = null,
  protectedSourceBaseline = null,
  generatedFrom = {},
  unavailableReason = null,
} = {}) => {
  const baselineContent = baseline?.document && {
    title: baseline.title || "",
    document: baseline.document,
  };
  const currentContent = current?.document && {
    title: current.title || "",
    document: current.document,
  };
  const authoritativeProtectedBaseline = protectedSourceBaseline
    || (baseline?.immutable === true ? baseline : null);
  const requiresProtectedSourceBaseline = (generatedFrom.entry_mode || "existing") !== "scratch";
  const protectedBaselineDocument = authoritativeProtectedBaseline?.document;
  const protectedBaselineDocumentValid = protectedBaselineDocument?.type === "doc"
    && Array.isArray(protectedBaselineDocument.content);
  const protectedBaselineUnavailable = requiresProtectedSourceBaseline
    && (authoritativeProtectedBaseline?.immutable !== true
      || !protectedBaselineDocumentValid
      || collectProtectedUnits(protectedBaselineDocument).some((unit) => unit.values.raw_source_available !== true));
  const protectedSnapshotUnavailableReason = protectedBaselineUnavailable
    && (!unavailableReason || ["no_checkpoint", "storage_unavailable", "corrupt_snapshot", "unsupported_snapshot_version"].includes(unavailableReason))
    ? "protected_source_baseline_unavailable"
    : null;
  const reason = protectedSnapshotUnavailableReason
    || unavailableReason
    || (!baselineContent ? "no_checkpoint" : null)
    || (protectedBaselineUnavailable ? "protected_source_baseline_unavailable" : null);
  return {
    baselineContent,
    currentContent,
    authoritativeProtectedBaseline,
    reason,
  };
};

export const revisionHealthSignals = ({
  baseline = null,
  current = null,
  protectedSourceBaseline = null,
  generatedFrom = {},
  unavailableReason = null,
} = {}) => {
  const context = revisionComparisonContext({
    baseline,
    current,
    protectedSourceBaseline,
    generatedFrom,
    unavailableReason,
  });
  const recordDrift = baseline?.source_drift === true;
  if (context.reason || !context.currentContent) {
    return {
      baseline_available: false,
      unavailable_reason: context.reason || "editor_unavailable",
      protected_source_drift: recordDrift,
    };
  }
  return {
    baseline_available: true,
    unavailable_reason: null,
    protected_source_drift: recordDrift || protectedRevisionDrift(
      baseline.document,
      current.document,
      context.authoritativeProtectedBaseline?.document || baseline.document,
    ),
  };
};

export const compileRevisionComparison = ({
  baseline = null,
  current = null,
  protectedSourceBaseline = null,
  generatedFrom = {},
  baselineMetadata = {},
  currentMetadata = {},
  unavailableReason = null,
} = {}) => {
  const {
    baselineContent,
    currentContent,
    authoritativeProtectedBaseline,
    reason,
  } = revisionComparisonContext({
    baseline,
    current,
    protectedSourceBaseline,
    generatedFrom,
    unavailableReason,
  });
  const baselineEnvelope = {
    source_kind: baseline?.source_kind || "checkpoint",
    source_id: baseline?.source_id || null,
    label: baseline?.label || "Checkpoint",
    captured_at: baseline?.captured_at || null,
    immutable: baseline?.immutable !== false,
    content_fingerprint: baselineContent ? fingerprintRecord(baselineContent) : null,
    fixture_fingerprint: baseline?.fixture_fingerprint || null,
    source_drift: Boolean(baseline?.source_drift),
    availability: reason ? "unavailable" : "available",
  };
  const base = {
    schema_version: FOLIO_REVISION_COMPARE_VERSION,
    effect: "read-only-browser-local",
    generated_from: {
      local_document_id: generatedFrom.local_document_id || "existing",
      entry_mode: generatedFrom.entry_mode || "existing",
      prototype_version: generatedFrom.prototype_version || "unknown",
    },
    baseline: baselineEnvelope,
    current: {
      source_kind: "current_draft",
      content_fingerprint: currentContent ? fingerprintRecord(currentContent) : null,
    },
    status: reason ? "unavailable" : "identical",
    unavailable_reason: reason,
    summary: summaryFor([]),
    position_shifts: positionShiftsFor([]),
    categories: [],
    changes: [],
    write_eligibility: REVISION_COMPARE_WRITE_ELIGIBILITY,
  };
  if (reason || !currentContent) {
    return resultWithFingerprint({
      ...base,
      unavailable_reason: reason || "editor_unavailable",
    });
  }
  const comparison = compareUnits(
    baseline.document,
    current.document,
    authoritativeProtectedBaseline?.document || baseline.document,
  );
  const metadata = titleMetadataChange(baseline, current, baselineMetadata, currentMetadata);
  const changes = sortedChanges(metadata ? [metadata, ...comparison.changes] : comparison.changes);
  const summary = summaryFor(changes);
  const positionShifts = positionShiftsFor(changes);
  const presentedChanges = changes.filter(({ position_only: positionOnly }) => !positionOnly);
  const categories = CATEGORY_DEFINITIONS
    .map((category) => ({
      ...category,
      count: presentedChanges.filter(({ category: id }) => id === category.id).length,
    }))
    .filter(({ count }) => count > 0);
  return resultWithFingerprint({
    ...base,
    baseline: {
      ...baselineEnvelope,
      source_drift: baselineEnvelope.source_drift || comparison.sourceDrift,
    },
    status: changes.length ? "changed" : "identical",
    unavailable_reason: null,
    summary,
    position_shifts: positionShifts,
    categories,
    changes,
  });
};

export const serializeRevisionComparison = (result) => `${canonicalJSONString(result)}\n`;
