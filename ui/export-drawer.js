import { compileFolioImageHandoff } from "../image-handoff.js";
import { FOLIO_PROTOTYPE_VERSION } from "../version.js";
import {
  compileLocalReviewData,
  localReviewChecks,
  localReviewDataFilename,
  serializeLocalReviewJSON,
  compileReviewBundle,
  renderReviewBundle,
  reviewBundleFilename,
  reviewBundleImageEntries,
  sectionKindsFromContent,
  projectReviewTruth,
  reviewFindingsLabel,
  reviewHandoffStatus,
} from "../review-bundle.js";
import { getWriterLocalImageBytes } from "../local-image-drop.js";
import {
  articleMarkdownFilename,
  compileArticleMarkdown,
} from "../draft-portability.js";

export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

const exportSummaryCard = (value, label) => {
  const card = document.createElement("div");
  const strong = document.createElement("strong");
  strong.textContent = String(value);
  const span = document.createElement("span");
  span.textContent = label;
  card.append(strong, span);
  return card;
};

const zipEncoder = new TextEncoder();
const zipCrcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  }
  return value >>> 0;
});

const zipBytes = (value) => {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  return zipEncoder.encode(String(value));
};

const zipCrc32 = (bytes) => {
  let value = 0xffffffff;
  for (const byte of bytes) value = zipCrcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
};

const joinBytes = (parts) => {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
};

const storeOnlyZip = (entries) => {
  const localParts = [];
  const centralParts = [];
  const names = new Set();
  let localOffset = 0;
  for (const entry of entries) {
    const name = String(entry.name || "");
    if (!name || name.startsWith("/") || name.includes("../") || names.has(name)) {
      throw new Error("Image handoff archive contains an invalid or duplicate entry.");
    }
    names.add(name);
    const nameBytes = zipEncoder.encode(name);
    const payload = zipBytes(entry.bytes);
    const crc = zipCrc32(payload);
    const localHeader = new Uint8Array(30 + nameBytes.byteLength);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 33, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, payload.byteLength, true);
    localView.setUint32(22, payload.byteLength, true);
    localView.setUint16(26, nameBytes.byteLength, true);
    localView.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);
    localParts.push(localHeader, payload);

    const centralHeader = new Uint8Array(46 + nameBytes.byteLength);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 33, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, payload.byteLength, true);
    centralView.setUint32(24, payload.byteLength, true);
    centralView.setUint16(28, nameBytes.byteLength, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, localOffset, true);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);
    localOffset += localHeader.byteLength + payload.byteLength;
  }
  const centralDirectory = joinBytes(centralParts);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralDirectory.byteLength, true);
  endView.setUint32(16, localOffset, true);
  endView.setUint16(20, 0, true);
  return joinBytes([...localParts, centralDirectory, end]);
};

const stagedRecordDimensions = async (record) => {
  const width = Number(record?.width);
  const height = Number(record?.height);
  if (Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0) {
    return { width, height };
  }
  const blob = new Blob([record.bytes], { type: record.contentType || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Unable to read staged image dimensions."));
      image.src = url;
    });
    return { width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
};

const handoffContentHashes = (manifest) => [...new Set([
  ...(manifest.items || []),
  ...(manifest.unresolved || []),
].map((entry) => entry?.image?.content_hash).filter(Boolean))];

const imageHandoffComparison = (comparison, candidateManifest) => {
  const paths = new Set((candidateManifest.unresolved || [])
    .map((entry) => entry?.placement?.path).filter(Boolean));
  const instances = new Set((candidateManifest.unresolved || [])
    .map((entry) => entry?.placement?.instance_id).filter(Boolean));
  return {
    ...comparison,
    changes: (comparison.changes || []).filter((change) =>
      change?.category !== "images_layout"
      || paths.has(change.current_path)
      || instances.has(change.identity?.value)).map((change) =>
      change?.category === "images_layout" && change.kind === "added"
        ? { ...change, unit: "image" }
        : change),
  };
};

const noStagedImagesNote = () => ({
  intent: "unknown",
  reason: "no_staged_images",
  note: "No staged images are present in this draft.",
  placement: {
    path: "doc",
    instance_id: "not_applicable",
    layout_mode: "none",
    width_percent: 100,
    crop: "original",
    focal: "center",
  },
  evidence: { comparison_change_id: null, asset_health_finding_codes: [] },
});

const summaryEl = (text) => {
  const el = document.createElement("summary");
  el.textContent = text;
  return el;
};

const articleHealthDownloadReason = (health) => {
  if (health && health.status !== "unavailable" && health.summary?.review_readiness?.gate === "clear") return "";
  if (health?.status === "unavailable") return "Article Health could not run, so this download stays off.";
  const count = health?.summary?.blocker;
  if (Number.isInteger(count) && count > 0) {
    return `${count} blocker${count === 1 ? "" : "s"} must be fixed before this download.`;
  }
  return "Article Health must be clear before this download.";
};

export const createExportController = ({
  drawerBody,
  reviewDialog,
  openDrawer,
  showIssuesDrawer,
  flushIssues,
  articleHealthReport,
  assetHealthReport,
  revisionComparison,
  compileCurrentArticlePackage,
  getDocument,
  getTitle,
  getDocumentId,
  getArticleConfig,
  getAssets,
  getAssetCatalog,
  getOpenCommentCount,
  getWorkflow,
  getArticleProfile = () => null,
  getPreviewBuildState,
  isHealthReportDirty,
  clipboardWrite,
  showToast,
  onReviewFileDownloaded = () => {},
  sourceRevision,
  catalogDigest,
  toolbarPngBase64,
}) => {
  let inspectedArticlePackage = null;
  let reviewFilePreparation = 0;

  const clearInspectedPackage = () => {
    inspectedArticlePackage = null;
  };

  const imageHandoffPackage = (articlePackage) => ({
    ...articlePackage,
    article: {
      ...articlePackage.article,
      id: getArticleConfig()?.articleId || articlePackage.article.local_document_id,
    },
    image_handoff_source: {
      folio_commit_sha: sourceRevision,
      catalog_mode: getAssetCatalog().mode,
      bridge_revision: FOLIO_PROTOTYPE_VERSION,
      bridge_sha256: catalogDigest,
      bridge_captured_at: getAssetCatalog().capturedAt,
    },
  });

  const showExportPackage = () => {
    const health = flushIssues();
    const reviewTruth = projectReviewTruth({ articleHealth: health, openComments: getOpenCommentCount() });
    inspectedArticlePackage = compileCurrentArticlePackage();
    const articlePackage = inspectedArticlePackage;
    const reviewData = compileLocalReviewData(articlePackage, getWorkflow?.());
    const receipt = articlePackage.mapping_receipt.summary;
    const blockers = articlePackage.review.blockers;
    const downloadBlocked = health.summary.review_readiness.gate !== "clear";
    const handoffVerdict = reviewHandoffStatus(reviewTruth, { downloadBlocked });
    const needsAttention = handoffVerdict.needs_attention;
    openDrawer("Review", "Export review files", "export-package");

    const status = document.createElement("section");
    status.className = `package-status ${needsAttention ? "package-status--attention" : "package-status--ready"}`;
    status.dataset.packageStatus = articlePackage.review.status;
    const statusCopy = document.createElement("div");
    const statusLabel = document.createElement("strong");
    statusLabel.textContent = handoffVerdict.label;
    const statusDetail = document.createElement("p");
    statusDetail.dataset.packageAttention = String(reviewTruth.attention_count);
    statusDetail.textContent = reviewTruth.attention_count
      ? `${reviewTruth.attention_count} item${reviewTruth.attention_count === 1 ? "" : "s"} need${reviewTruth.attention_count === 1 ? "s" : ""} attention · ${reviewTruth.blocking_issues} blocking issues · ${reviewTruth.open_comments} open comments. ${reviewFindingsLabel(reviewTruth)}.${blockers.length ? ` Package checks: ${blockers.length} issue${blockers.length === 1 ? "" : "s"} must be resolved before download.` : downloadBlocked ? " Article Health blocks download until its checks are clear." : ""}`
      : downloadBlocked
        ? health.status === "unavailable"
          ? "Article Health could not run. Open Article Health to check again before downloading."
          : "Article Health has blocking findings. Open Article Health for details before downloading."
        : `All article content can be included in the review file. ${reviewFindingsLabel(reviewTruth)}.`;
    statusCopy.append(statusLabel, statusDetail);
    const statusMark = document.createElement("span");
    statusMark.setAttribute("aria-hidden", "true");
    statusMark.textContent = needsAttention ? "!" : "✓";
    status.append(statusMark, statusCopy);

    const boundary = document.createElement("p");
    boundary.className = "drawer-note package-boundary";
    boundary.textContent = "Download draft data as JSON, or get a ZIP with the JSON, an HTML review report, and available images. Comments and decision notes are included in the JSON and the HTML report.";

    const summary = document.createElement("div");
    summary.className = "package-summary";
    summary.append(
      exportSummaryCard(receipt.mapped_units, "ready"),
      exportSummaryCard(receipt.preserved_units, "protected"),
      exportSummaryCard(receipt.needs_attention_units, "need attention"),
    );

    const mapping = document.createElement("section");
    mapping.className = "package-section";
    const mappingTitle = document.createElement("h3");
    mappingTitle.textContent = "Article contents";
    const componentList = document.createElement("dl");
    componentList.className = "package-component-list";
    const componentLabels = {
      BodyText: "Body text",
      SectionTitle: "Section headings",
      H3SubSectionTitle: "Subheadings",
      StepByStepGrid: "Numbered procedures",
      ImageField: "Images",
      BlockQuote: "Callouts",
    };
    Object.entries(receipt.target_components).forEach(([component, count]) => {
      const row = document.createElement("div");
      row.dataset.packageComponent = component;
      const term = document.createElement("dt");
      term.textContent = componentLabels[component] || component.replace(/([a-z])([A-Z])/gu, "$1 $2");
      const description = document.createElement("dd");
      description.textContent = String(count);
      row.append(term, description);
      componentList.append(row);
    });
    if (receipt.preserved_units) {
      const row = document.createElement("div");
      row.dataset.packageComponent = "Managed content";
      const term = document.createElement("dt");
      term.textContent = "Protected content";
      const description = document.createElement("dd");
      description.textContent = String(receipt.preserved_units);
      row.append(term, description);
      componentList.append(row);
    }
    mapping.append(mappingTitle, componentList);

    const issueSection = document.createElement("section");
    issueSection.className = "package-section";
    issueSection.dataset.packageBlockerCount = String(blockers.length);
    const issueTitle = document.createElement("h3");
    issueTitle.textContent = blockers.length ? "Needs attention" : "Checks";
    const issueList = document.createElement("div");
    issueList.className = "package-issue-list";
    if (blockers.length) {
      blockers.forEach((issue) => {
        const item = document.createElement("article");
        const title = document.createElement("strong");
        title.textContent = issue.message;
        const path = document.createElement("code");
        path.textContent = issue.path;
        item.append(title, path);
        issueList.append(item);
      });
    } else {
      const item = document.createElement("article");
      const title = document.createElement("strong");
      title.textContent = "Article content is accounted for, and protected-source integrity checks are clear.";
      item.append(title);
      issueList.append(item);
    }
    issueSection.append(issueTitle, issueList);

    const localReceipt = reviewData.checks;
    const localReceiptSection = document.createElement("section");
    localReceiptSection.className = "package-section local-change-receipt";
    localReceiptSection.dataset.localChangeReceipt = "";
    const localReceiptTitle = document.createElement("h3");
    localReceiptTitle.textContent = "Section and content checks";
    const instanceList = document.createElement("ul");
    instanceList.className = "local-change-receipt__instances";
    localReceipt.pattern_instances.forEach((instance) => {
      const item = document.createElement("li");
      item.dataset.receiptPatternInstance = instance.instance_id || "missing";
      item.textContent = `${instance.definition_id} · v${instance.definition_version} · ${instance.instance_id || "missing instance ID"} · validation ${instance.validation.valid ? "valid" : "needs attention"}`;
      instanceList.append(item);
    });
    const preservationList = document.createElement("ul");
    preservationList.className = "local-change-receipt__preservation";
    localReceipt.source_blocks_preserved.forEach((sourceBlock) => {
      const item = document.createElement("li");
      item.dataset.preservedSourceBlock = sourceBlock.managed_id || "missing";
      const integrity = sourceBlock.byte_identical === true ? "Matches saved source"
        : sourceBlock.byte_identical === false ? "Changed" : "Could not verify";
      item.textContent = `${sourceBlock.managed_id || "Protected content"} · ${integrity}`;
      preservationList.append(item);
    });
    const staleSummary = document.createElement("p");
    staleSummary.textContent = `${localReceipt.stale_pattern_warnings.length} outdated section pattern warning${localReceipt.stale_pattern_warnings.length === 1 ? "" : "s"}; ${localReceipt.blocks_added.length} browser-local block${localReceipt.blocks_added.length === 1 ? "" : "s"} added.`;
    const receiptInspector = document.createElement("details");
    receiptInspector.className = "package-inspector local-change-receipt__json";
    receiptInspector.append(summaryEl("Inspect checks JSON"));
    const receiptJSON = document.createElement("pre");
    receiptJSON.dataset.receiptJson = "";
    receiptJSON.textContent = serializeLocalReviewJSON(localReceipt);
    receiptInspector.append(receiptJSON);
    const receiptDownload = document.createElement("button");
    receiptDownload.type = "button";
    receiptDownload.className = "quiet-button";
    receiptDownload.dataset.localReceiptDownload = "";
    receiptDownload.textContent = "Download checks (JSON)";
    localReceiptSection.append(
      localReceiptTitle,
      staleSummary,
      instanceList,
      preservationList,
      receiptInspector,
      receiptDownload,
    );

    const technical = document.createElement("details");
    technical.className = "package-inspector";
    const technicalSummary = summaryEl("Inspect review JSON");
    const metadata = document.createElement("dl");
    metadata.className = "package-metadata";
    [
      ["File", localReviewDataFilename(articlePackage)],
      ["Schema", reviewData.schema_version],
      ["Fingerprint", reviewData.content_fingerprint.value],
    ].forEach(([termText, descriptionText]) => {
      const row = document.createElement("div");
      const term = document.createElement("dt");
      term.textContent = termText;
      const description = document.createElement("dd");
      description.textContent = descriptionText;
      if (termText === "Fingerprint") description.dataset.packageFingerprint = "";
      row.append(term, description);
      metadata.append(row);
    });
    const json = document.createElement("pre");
    json.dataset.packageJson = "";
    json.textContent = serializeLocalReviewJSON(reviewData);
    technical.append(technicalSummary, metadata, json);

    const actions = document.createElement("div");
    actions.className = "drawer-actions package-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "quiet-button";
    cancel.dataset.drawerCancel = "";
    cancel.textContent = "Close";
    const downloadReason = articleHealthDownloadReason(health);
    const download = document.createElement("button");
    download.type = "button";
    download.className = "quiet-button";
    download.dataset.packageDownload = "";
    download.disabled = downloadBlocked;
    download.textContent = downloadBlocked
      ? `Download review data (JSON) — ${downloadReason}`
      : "Download review data (JSON)";
    const handoff = document.createElement("button");
    handoff.type = "button";
    handoff.className = "review-button";
    handoff.dataset.imageHandoffDownload = "";
    handoff.disabled = downloadBlocked;
    handoff.textContent = downloadBlocked
      ? `Download review file with images (.zip) — ${downloadReason}`
      : "Download review file with images (.zip)";
    actions.append(handoff, cancel);
    if (downloadBlocked && !blockers.length) {
      const explainHealth = document.createElement("button");
      explainHealth.type = "button";
      explainHealth.className = "quiet-button";
      explainHealth.dataset.action = "issues";
      explainHealth.textContent = "Open Article Health";
      actions.append(explainHealth);
    }
    actions.append(download);

    const handoffStatus = document.createElement("p");
    handoffStatus.className = "drawer-note image-handoff-status";
    handoffStatus.dataset.imageHandoffStatus = "";
    handoffStatus.setAttribute("role", "status");
    handoffStatus.setAttribute("aria-live", "polite");
    handoffStatus.hidden = true;

    const downloadSection = document.createElement("section");
    downloadSection.className = "package-section";
    const downloadTitle = document.createElement("h3");
    downloadTitle.textContent = "Review file";
    downloadSection.append(downloadTitle, actions, handoffStatus);
    const evidence = document.createElement("details");
    evidence.className = "package-inspector";
    evidence.dataset.packageEvidence = "";
    evidence.append(summaryEl("Evidence"), summary, mapping, issueSection, localReceiptSection, technical);
    drawerBody.replaceChildren(status, downloadSection, boundary, evidence);
  };

  const downloadArticlePackage = () => {
    const health = flushIssues();
    if (!inspectedArticlePackage) return;
    if (health.summary.review_readiness.gate !== "clear") { showIssuesDrawer(); return; }
    inspectedArticlePackage = compileCurrentArticlePackage();
    const filename = localReviewDataFilename(inspectedArticlePackage);
    const data = compileLocalReviewData(inspectedArticlePackage, getWorkflow?.());
    downloadBlob(new Blob([serializeLocalReviewJSON(data)], { type: "application/json" }), filename);
    showToast(`Downloaded ${filename}`);
  };

  const readableReviewFile = async (articlePackage = null, stagedRecords = null, refreshHealth = true) => {
    if (refreshHealth) flushIssues();
    const readReport = (compile) => {
      try { return compile(); } catch { return null; }
    };
    const assets = getAssets();
    const catalog = getAssetCatalog();
    const bundle = compileReviewBundle({
      title: getTitle(),
      articlePackage: articlePackage || readReport(compileCurrentArticlePackage),
      imageAssets: assets,
      articleHealth: readReport(articleHealthReport),
      openComments: getOpenCommentCount(),
      reviewNotes: getWorkflow?.() ?? null,
      profile: getArticleProfile?.() ?? null,
      assetHealth: readReport(assetHealthReport),
      comparison: readReport(() => revisionComparison().result),
      sectionKinds: sectionKindsFromContent(getDocument()?.content),
      previewState: readReport(() => ({ state: getPreviewBuildState() })),
      catalog: {
        capturedAt: catalog.capturedAt,
        sourceLabel: catalog.sourceLabel,
      },
      generatedAt: Date.now(),
    });
    const stagedImages = new Map(stagedRecords || []);
    for (const image of bundle.images) {
      if (!image.content_hash || stagedImages.has(image.content_hash)) continue;
      try {
        const record = await getWriterLocalImageBytes(image.content_hash);
        if (record) stagedImages.set(image.content_hash, record);
      } catch { /* Keep missing bytes explicit in the readable file. */ }
    }
    if (bundle.images.some((image) => image.asset_id === "toolbar")) {
      stagedImages.set("guide:toolbar", {
        contentType: "image/png",
        filename: "toolbar.png",
        bytes: Uint8Array.from(atob(toolbarPngBase64), (c) => c.charCodeAt(0)),
      });
    }
    const html = renderReviewBundle(bundle, { mode: "demo", stagedImages });
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    return {
      html,
      blob,
      filename: reviewBundleFilename(bundle),
      imageCount: bundle.images.length,
      imageFiles: reviewBundleImageEntries(bundle, { mode: "demo", stagedImages }),
    };
  };

  const prepareImageHandoff = async (button) => {
    const downloadReason = articleHealthDownloadReason(flushIssues());
    if (downloadReason) {
      if (button) {
        button.disabled = true;
        button.textContent = `Download review file with images (.zip) — ${downloadReason}`;
      }
      showToast(downloadReason);
      return;
    }
    if (button?.disabled) return;
    const status = drawerBody.querySelector("[data-image-handoff-status]");
    const originalLabel = button?.textContent || "Download review file with images (.zip)";
    if (button) {
      button.disabled = true;
      button.textContent = "Preparing…";
    }
    try {
      const articlePackage = compileCurrentArticlePackage();
      inspectedArticlePackage = articlePackage;
      const comparison = revisionComparison().result;
      const assetHealth = assetHealthReport();
      const compilerPackage = imageHandoffPackage(articlePackage);
      const candidateManifest = await compileFolioImageHandoff(
        compilerPackage,
        comparison,
        assetHealth,
        [],
      );
      const compilerComparison = imageHandoffComparison(comparison, candidateManifest);
      const stagedRecords = new Map();
      const unavailableHashes = new Set();
      const candidateHashes = [...new Set([
        ...handoffContentHashes(candidateManifest),
        ...compileReviewBundle({ articlePackage, imageAssets: getAssets() }).images.map((image) => image.content_hash).filter(Boolean),
      ])];
      for (const contentHash of candidateHashes) {
        try {
          const record = await getWriterLocalImageBytes(contentHash);
          if (!record?.bytes) {
            unavailableHashes.add(contentHash);
            continue;
          }
          const dimensions = await stagedRecordDimensions(record);
          stagedRecords.set(contentHash, { ...record, ...dimensions, contentHash });
        } catch {
          unavailableHashes.add(contentHash);
        }
      }
      const manifest = await compileFolioImageHandoff(
        compilerPackage,
        compilerComparison,
        assetHealth,
        stagedRecords,
      );
      manifest.unresolved = manifest.unresolved.map((entry) => {
        if (!unavailableHashes.has(entry?.image?.content_hash)) return entry;
        const { missing_fields: _missingFields, ...rest } = entry;
        return { ...rest, reason: "bytes_unavailable" };
      });
      if (candidateHashes.length === 0) manifest.unresolved.push(noStagedImagesNote());

      const readable = await readableReviewFile(articlePackage, stagedRecords);
      const reviewFilename = localReviewDataFilename(articlePackage);
      const reviewJSON = serializeLocalReviewJSON(compileLocalReviewData(articlePackage, getWorkflow?.()));
      const entries = [
        { name: "manifest.json", bytes: `${JSON.stringify(manifest, null, 2)}\n` },
        { name: reviewFilename, bytes: reviewJSON },
        { name: readable.filename, bytes: readable.html },
      ];
      for (const item of [...manifest.items, ...manifest.unresolved]) {
        const record = stagedRecords.get(item.image?.content_hash);
        if (!record?.bytes || !item.image?.file || entries.some((entry) => entry.name === item.image.file)) continue;
        entries.push({ name: item.image.file, bytes: record.bytes });
      }
      for (const entry of readable.imageFiles) {
        if (!entries.some((existing) => existing.name === entry.name)) entries.push(entry);
      }
      const filename = `minimus-folio-${articlePackage.article.local_document_id}-review-bundle-${manifest.submission_id}.zip`;
      downloadBlob(new Blob([storeOnlyZip(entries)], { type: "application/zip" }), filename);

      const missingCount = unavailableHashes.size;
      const message = candidateHashes.length === 0
        ? `Downloaded ${filename}. No staged images were present, so manifest.json records an empty items list.`
        : missingCount
          ? `Downloaded ${filename}. ${missingCount} staged image${missingCount === 1 ? "" : "s"} could not be read (bytes_unavailable); see the review file and manifest.json.`
          : `Downloaded ${filename} with ${readable.imageFiles.length} image${readable.imageFiles.length === 1 ? "" : "s"}, the readable HTML file, manifest.json, and ${reviewFilename}.`;
      if (status) {
        status.hidden = false;
        status.textContent = message;
      }
      showToast(`Downloaded ${filename}`);
    } catch {
      const message = "The image handoff could not be prepared. Your draft and staged images are unchanged.";
      if (status) {
        status.hidden = false;
        status.textContent = message;
      }
      showToast(message);
    } finally {
      if (button?.isConnected) {
        button.disabled = false;
        button.textContent = originalLabel;
      }
    }
  };

  const downloadLocalReceipt = () => {
    const articlePackage = compileCurrentArticlePackage();
    const checks = localReviewChecks(articlePackage);
    const filename = `minimus-folio-${articlePackage.article.local_document_id}-review-checks-v1.json`;
    downloadBlob(new Blob([serializeLocalReviewJSON(checks)], { type: "application/json" }), filename);
    showToast(`Downloaded ${filename}`);
  };

  const downloadReadableReviewBundle = async () => {
    const downloadReason = articleHealthDownloadReason(flushIssues());
    if (downloadReason) {
      reviewBundleControl.disabled = true;
      reviewBundleHint.textContent = downloadReason;
      showToast(downloadReason);
      return false;
    }
    const { filename, blob } = await readableReviewFile();
    downloadBlob(blob, filename);
    showToast(`Downloaded ${filename}. Local review evidence only.`);
    onReviewFileDownloaded();
    return true;
  };

  const currentArticleMarkdown = () => compileArticleMarkdown({
    title: getTitle(),
    document: getDocument(),
    assets: getAssets(),
  });

  const copyMarkdownDraft = async () => {
    const markdown = currentArticleMarkdown();
    if (!markdown.trim()) {
      showToast("Add content before copying Markdown.");
      return;
    }
    const copied = await clipboardWrite(markdown);
    showToast(
      copied
        ? "Copied Markdown to clipboard."
        : "Could not copy Markdown in this browser.",
    );
  };

  const downloadMarkdownDraft = () => {
    const markdown = currentArticleMarkdown();
    const filename = articleMarkdownFilename(getTitle(), getDocumentId());
    downloadBlob(new Blob([markdown], { type: "text/markdown;charset=utf-8" }), filename);
    showToast(`Downloaded ${filename}`);
  };

  // Mount the Review dialog download controls once.
  const reviewBundleControl = document.createElement("button");
  reviewBundleControl.type = "button";
  reviewBundleControl.className = "quiet-button review-dialog__download";
  reviewBundleControl.dataset.reviewBundleDownload = "";
  const reviewBundleLabel = document.createElement("strong");
  reviewBundleLabel.textContent = "Download review file";
  const reviewBundleHint = document.createElement("small");
  reviewBundleHint.textContent = "Preparing review file…";
  const reviewBundleCopy = document.createElement("span");
  reviewBundleCopy.append(reviewBundleLabel, reviewBundleHint);
  reviewBundleControl.append(reviewBundleCopy);
  reviewBundleControl.addEventListener("click", downloadReadableReviewBundle);

  const markdownActions = document.createElement("div");
  markdownActions.className = "review-dialog__markdown-actions";
  const copyMarkdownControl = document.createElement("button");
  copyMarkdownControl.type = "button";
  copyMarkdownControl.className = "quiet-button";
  copyMarkdownControl.dataset.markdownCopy = "";
  copyMarkdownControl.textContent = "Copy Markdown";
  copyMarkdownControl.addEventListener("click", copyMarkdownDraft);
  const downloadMarkdownControl = document.createElement("button");
  downloadMarkdownControl.type = "button";
  downloadMarkdownControl.className = "quiet-button";
  downloadMarkdownControl.dataset.markdownDownload = "";
  downloadMarkdownControl.textContent = "Download Markdown (.md)";
  downloadMarkdownControl.addEventListener("click", downloadMarkdownDraft);
  markdownActions.append(copyMarkdownControl, downloadMarkdownControl);
  reviewDialog.querySelector("[data-review-downloads]").append(reviewBundleControl, markdownActions);

  const prepareReviewFileControl = async () => {
    const request = ++reviewFilePreparation;
    reviewBundleControl.disabled = true;
    reviewBundleHint.textContent = "Preparing review file…";
    try {
      if (isHealthReportDirty()) await new Promise((resolve) => window.setTimeout(resolve, 300));
      if (request !== reviewFilePreparation || !reviewDialog.open) return;
      const downloadReason = articleHealthDownloadReason(flushIssues());
      if (request !== reviewFilePreparation || !reviewDialog.open) return;
      if (downloadReason) {
        reviewBundleHint.textContent = downloadReason;
        return;
      }
      const { blob, imageCount } = await readableReviewFile(null, null, false);
      if (request !== reviewFilePreparation) return;
      reviewBundleHint.textContent = `For the reviewer: what changed, ${imageCount} ${imageCount === 1 ? "image" : "images"}, blockers and unknowns · ${(blob.size / 1024).toFixed(1)} KB (${blob.size.toLocaleString()} bytes)`;
    } catch {
      if (request !== reviewFilePreparation) return;
      reviewBundleHint.textContent = "The review file could not be prepared. Reopen Review to try again.";
      return;
    }
    reviewBundleControl.disabled = false;
  };

  return {
    clearInspectedPackage,
    showExportPackage,
    downloadArticlePackage,
    prepareImageHandoff,
    downloadLocalReceipt,
    readableReviewFile,
    downloadReadableReviewBundle,
    copyMarkdownDraft,
    downloadMarkdownDraft,
    prepareReviewFileControl,
  };
};
