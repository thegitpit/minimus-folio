import { compileAssetHealth, ASSET_HEALTH_SEVERITIES } from "../asset-health.js";
import { WRITER_LOCAL_ASSET_DRAG_TYPE } from "../local-image-drop.js";
import { selectWriterNode, updateSelectedWriterNode } from "../writer-engine.js";

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

export const humanizeAssetName = (asset) => {
  const source = asset.title || asset.filename || "Untitled image";
  return source
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
};

const formatBytes = (value) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "Size unavailable";
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
};

const formatAssetDimensions = (asset) => Number.isFinite(asset?.width) && Number.isFinite(asset?.height)
  ? `${asset.width} × ${asset.height}`
  : "Dimensions unavailable";

const assetFormatLabel = (contentType) => ({
  "image/gif": "GIF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
})[contentType] || "Image";

const formatAssetCaptureDate = (value) => {
  if (!Number.isFinite(Date.parse(value))) return "date unavailable";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
};

const setAssetImageSource = (image, asset) => {
  image.src = asset.src;
  if (asset.fallbackSrc && asset.fallbackSrc !== asset.src) {
    image.addEventListener("error", () => {
      if (image.src.endsWith(asset.fallbackSrc)) return;
      image.src = asset.fallbackSrc;
      image.dataset.assetImageFallback = "true";
    }, { once: true });
  }
};

const humanizeAssetTag = (tag) => String(tag || "")
  .replace(/[_-]+/g, " ")
  .replace(/\b\w/g, (character) => character.toUpperCase());

export const createAssetUI = ({
  drawerBody,
  canvas,
  writerMount,
  assetInspector,
  assetInspectorImage,
  assetInspectorTitle,
  assetInspectorUse,
  assetInspectorMeta,
  assetInspectorAlt,
  assetInspectorSourceAlt,
  assetAltProposal,
  assetInspectorTags,
  assetInspectorBoundary,
  assetInspectorOriginal,
  openDrawer,
  closeDrawer,
  getWriterEditor,
  getDocument,
  getAssets,
  assetById,
  getAssetCatalog,
  getFallbackAssetSnapshot,
  getReplacingImage,
  setReplacingImage,
  setPatternAssetTarget,
  setInspectedAssetId,
  currentImagePlacement,
  applyImageLayout,
  selectImage,
  updateIssues,
  showToast,
  onChooseLocalFile = async () => {},
}) => {
  const showAssetInspector = (assetId) => {
    const asset = assetById(assetId);
    if (!asset || !assetInspector || !assetInspectorImage || !assetInspectorTitle) return;
    setInspectedAssetId(asset.id);
    const name = humanizeAssetName(asset);
    setAssetImageSource(assetInspectorImage, asset);
    assetInspectorImage.alt = asset.alt || `${name} preview`;
    assetInspectorTitle.textContent = name;
    if (assetInspectorUse) assetInspectorUse.textContent = getReplacingImage() ? "Replace image" : "Use image";
    if (assetInspectorMeta) {
      assetInspectorMeta.textContent = `${formatAssetDimensions(asset)} · ${formatBytes(asset.bytes)} · ${assetFormatLabel(asset.contentType)}`;
    }
    if (assetInspectorAlt) {
      assetInspectorAlt.textContent = asset.alt
        ? `Alt text: ${asset.alt}`
        : "Alt text is missing. Add a description before sharing this image for review.";
      assetInspectorAlt.dataset.missing = asset.alt ? "false" : "true";
    }
    if (assetInspectorSourceAlt) {
      assetInspectorSourceAlt.textContent = asset.localStaged
        ? "This browser-local image has draft alt text. Review it before downloading."
        : asset.alt
          ? "Check whether the description fits this placement."
          : "Copy an alt-text proposal to draft a description.";
    }
    if (assetAltProposal) assetAltProposal.hidden = Boolean(asset.localStaged);
    if (assetInspectorTags) {
      const tags = (asset.tags || []).map((tag) => el("span", humanizeAssetTag(tag)));
      assetInspectorTags.replaceChildren(...tags);
    }
    if (assetInspectorBoundary) {
      assetInspectorBoundary.textContent = asset.localStaged
        ? "Stored in this browser."
        : "Bundled with the Minimus Folio Help Center.";
    }
    if (assetInspectorOriginal) {
      const originalHref = asset.originalUrl || asset.src || "";
      assetInspectorOriginal.hidden = !originalHref;
      if (originalHref) assetInspectorOriginal.href = originalHref;
      else assetInspectorOriginal.removeAttribute("href");
    }
    assetInspector.showModal();
  };

  const assetHealthReport = () => {
    const column = document.querySelector(".article-layout");
    const width = column ? Number.parseFloat(window.getComputedStyle(column).maxWidth) : NaN;
    const placements = [];
    const visit = (node) => {
      if (node?.type === "assetBlock") {
        placements.push({
          asset_id: node.attrs?.assetId,
          width_percent: node.attrs?.width ?? 100,
          crop: node.attrs?.crop,
        });
      }
      (node?.content || []).forEach(visit);
    };
    visit(getDocument());
    return compileAssetHealth({
      catalog: getAssetCatalog(),
      receipt: null,
      fallbackSnapshot: getFallbackAssetSnapshot(),
      placements,
      now: Date.now(),
      referenceColumn: Number.isFinite(width) && width > 0
        ? { width, source: "styles.css .article-layout max-width (computed CSS)" }
        : null,
    });
  };

  const renderAssetHealth = () => {
    const report = assetHealthReport();
    const panel = el("details", undefined, "asset-health");
    panel.dataset.assetHealth = report.mode;
    panel.dataset.assetHealthFingerprint = report.content_fingerprint.value;
    panel.append(el("summary", `Asset Health · ${report.summary.asset_count} assets · ${report.summary.by_severity.review} review findings`));
    const summary = el("p", `${report.summary.bundled_bytes_count} with built-in bytes · ${report.summary.remote_only_count} remote-only · ${report.summary.unknown_dimensions_count} unknown dimensions · ${report.summary.orphaned_bundled_count} built-in assets outside this catalog.`);
    summary.dataset.assetHealthSummary = "";
    panel.append(summary, el("p", "Read only. Findings never alter the draft or its readiness gate."));
    panel.append(el("p", `${report.summary.receipt_current_count} in the receipt's article set and ${report.summary.receipt_related_count} related assets. The report includes all catalog rows, even those not placed in the draft.`));
    for (const [label, capture] of Object.entries(report.captures)) {
      panel.append(el("p", `${label === "receipt" ? "Receipt" : "Fallback"} capture: ${capture.captured_at || "unknown"} · age ${capture.age_days === null ? "unknown" : `${capture.age_days.toFixed(1)} days`}.`));
    }
    panel.append(el("p", report.coverage.upstream_limit));
    panel.append(el("p", report.layout_compatibility.reference_column
      ? `Layout reference: ${report.layout_compatibility.reference_column.width}px from ${report.layout_compatibility.reference_column.source}. ${report.layout_compatibility.basis}`
      : "Layout compatibility unknown: no reference column could be established."));
    for (const severity of ASSET_HEALTH_SEVERITIES) {
      const group = el("details");
      group.dataset.assetHealthSeverity = severity;
      group.append(el("summary", `${severity} · ${report.summary.by_severity[severity]}`));
      const list = el("ul");
      for (const finding of report.findings.filter((item) => item.severity === severity)) {
        const measured = finding.evidence.coverage_loss !== undefined
          ? ` Hidden source area: ${(finding.evidence.coverage_loss * 100).toFixed(1)}%.`
          : finding.evidence.scale !== undefined ? ` Scale: ${finding.evidence.scale.toFixed(2)}×.` : "";
        const item = el("li", `${finding.code}: ${finding.message}${measured} ${finding.asset_ids.length ? `Asset IDs: ${finding.asset_ids.join(", ")}.` : ""}`);
        item.dataset.assetHealthFinding = finding.code;
        list.append(item);
      }
      group.append(list);
      panel.append(group);
    }
    const rows = el("details");
    rows.append(el("summary", `Per-asset provenance and dimensions (${report.rows.length})`));
    const rowList = el("ul");
    for (const row of report.rows) {
      const item = el("li", `${row.filename} (${row.asset_id}): ${row.provenance}; ${row.width === null ? "dimensions unknown" : `${row.width} × ${row.height}px`}; ${row.bytes === null ? "byte size unknown" : `${row.bytes} bytes`}; ${row.backfilled_fields.length ? `fallback supplied ${row.backfilled_fields.join(" and ")}` : "no dimension backfill"}.`);
      item.dataset.assetHealthRow = row.asset_id;
      rowList.append(item);
    }
    rows.append(rowList);
    panel.append(rows, el("p", `Article Health owns document-level media checks: ${report.coverage.article_health_check_refs.join(", ")}. Asset Health does not recheck alt text.`));
    panel.append(el("p", `Package v1 ImageAsset carries ${report.package_v1.image_asset_fields.join(", ")}. It omits ${report.package_v1.omitted_asset_fields.join(", ")}. ${report.package_v1.note}`));
    return panel;
  };

  const showAssetPicker = ({ replace = null, patternTarget = null } = {}) => {
    setReplacingImage(replace);
    setPatternAssetTarget(patternTarget);
    const assetCatalog = getAssetCatalog();
    const assets = getAssets();
    const patternTitle = patternTarget?.kind === "step"
      ? `Choose image for step ${patternTarget.index + 1}`
      : patternTarget?.kind === "summary-card"
        ? "Choose image for summary card"
        : patternTarget?.kind === "screenshot"
          ? "Choose screenshot"
          : patternTarget
            ? `Choose image for summary ${patternTarget.index + 1}`
            : null;
    openDrawer("Image", patternTitle || (replace ? "Replace image" : "Choose image"), "assets", { initialFocus: "[data-asset-search]" });
    const sourceStatus = document.createElement("section");
    sourceStatus.className = "asset-source-status";
    sourceStatus.dataset.assetSourceStatus = "";
    sourceStatus.dataset.sourceMode = assetCatalog.mode;
    sourceStatus.setAttribute("aria-label", "Asset source status");
    const sourceTopline = document.createElement("div");
    sourceTopline.className = "asset-source-status__topline";
    const sourceTitle = el("strong", "Minimus Folio Help Center");
    const sourceMode = el("span", "Local", "asset-source-status__mode");
    const centerImages = assets.filter((asset) => asset.centerImage);
    const sourceDetail = el("p", centerImages.length
      ? "The center folder’s images are listed here, with the alt text stored on an article."
      : "These images ship with the guides.");
    const sourceFallback = el("small", centerImages.length
      ? "A file you choose is written into the folder by its hash. Alt text stays on the article."
      : "You can also drop an image into your draft. It stays in this browser.");
    sourceTopline.append(sourceTitle, sourceMode);
    sourceStatus.append(sourceTopline, sourceDetail, sourceFallback);
    const sourceLine = el("p", `${assetCatalog.mode === "read-receipt" ? "Source catalog" : "Guide images"} · ${formatAssetCaptureDate(assetCatalog.capturedAt)}`, "asset-source-line");
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif";
    fileInput.hidden = true;
    fileInput.dataset.assetFileInput = "";
    const chooseFile = el("button", "Choose file", "review-button");
    chooseFile.type = "button";
    chooseFile.dataset.assetChooseFile = "";
    chooseFile.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (file) void onChooseLocalFile(file);
    });
    const dropNote = document.createElement("div");
    dropNote.className = assetCatalog.mode === "read-receipt" ? "asset-drop-note" : "asset-source-warning asset-drop-note";
    dropNote.dataset.assetDropNote = "";
    dropNote.append(
      el("p", assetCatalog.mode === "read-receipt"
        ? "You can also drop an image into your draft. It stays in this browser."
        : `${sourceDetail.textContent} You can also drop an image into your draft. It stays in this browser.`),
      chooseFile,
      fileInput,
    );
    const searchLabel = document.createElement("label");
    searchLabel.className = "asset-search";
    const searchText = el("span", assetCatalog.mode === "read-receipt" ? "Search current and related assets" : "Search guide images");
    const search = document.createElement("input");
    search.type = "search";
    search.dataset.assetSearch = "";
    search.placeholder = "Writer, toolbar…";
    searchLabel.append(searchText, search);
    const provenance = document.createElement("details");
    provenance.className = "asset-provenance";
    provenance.append(el("summary", "Where these images come from"), sourceStatus);
    const scopeFilter = document.createElement("div");
    scopeFilter.className = "asset-scope-filter";
    scopeFilter.dataset.assetScopeFilter = "";
    scopeFilter.setAttribute("role", "group");
    scopeFilter.setAttribute("aria-label", "Filter images by article relationship");
    const tagFilter = document.createElement("div");
    tagFilter.className = "asset-tag-filter";
    tagFilter.dataset.assetTagFilter = "";
    tagFilter.setAttribute("role", "group");
    tagFilter.setAttribute("aria-label", "Filter images by tag");
    const resultSummary = el("p", undefined, "asset-result-summary");
    resultSummary.dataset.assetResultSummary = "";
    const list = el("div", undefined, "asset-list");
    const orderedAssets = [...assets].sort((left, right) => {
      if (Boolean(left.articleUse) !== Boolean(right.articleUse)) return left.articleUse ? -1 : 1;
      return humanizeAssetName(left).localeCompare(humanizeAssetName(right));
    });
    const assetNameCounts = new Map();
    for (const asset of orderedAssets) {
      const name = humanizeAssetName(asset).trim().toLocaleLowerCase();
      assetNameCounts.set(name, (assetNameCounts.get(name) || 0) + 1);
    }
    const tagCounts = new Map();
    orderedAssets.forEach((asset) => (asset.tags || []).forEach((tag) => {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }));
    const orderedTags = [...tagCounts].sort((left, right) =>
      right[1] - left[1] || humanizeAssetTag(left[0]).localeCompare(humanizeAssetTag(right[0])));
    let selectedScope = "";
    let selectedTag = "";
    const renderAssets = (query = "") => {
      const queryTokens = query.trim().toLowerCase().split(/\s+/u).filter(Boolean);
      const matches = orderedAssets.filter((asset) => {
        const searchableText = [asset.title, asset.filename, asset.alt, ...(asset.tags || [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        const matchesQuery = queryTokens.every((token) =>
          searchableText.includes(token)
          || (token.length > 3 && token.endsWith("s") && searchableText.includes(token.slice(0, -1))));
        return (!selectedScope || asset.bridgeRole === selectedScope)
          && (!selectedTag || (asset.tags || []).includes(selectedTag))
          && matchesQuery;
      });
      const scopeSuffix = selectedScope === "current"
        ? " used in this article"
        : selectedScope === "related"
          ? " from the related set"
          : "";
      const tagSuffix = selectedTag ? ` tagged ${humanizeAssetTag(selectedTag)}` : "";
      const stagedCount = matches.filter((asset) => asset.localStaged && !asset.centerImage).length;
      const centerCount = matches.filter((asset) => asset.centerImage).length;
      const catalogLabel = assetCatalog.mode === "read-receipt" ? "from the source catalog" : "guide images";
      const centerSuffix = centerCount ? ` · ${centerCount} from the center folder` : "";
      resultSummary.textContent = `${matches.length} of ${assets.length} images · ${matches.length - stagedCount - centerCount} ${catalogLabel}${centerSuffix} · ${stagedCount} only in this browser${scopeSuffix}${tagSuffix}`;
      const cards = matches.map((asset) => {
        const card = document.createElement("article");
        card.className = "asset-card";
        card.dataset.missingAlt = asset.alt ? "false" : "true";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "asset-card__choice";
        button.dataset.assetChoice = asset.id;
        button.dataset.missingAlt = asset.alt ? "false" : "true";
        button.setAttribute("aria-label", `${humanizeAssetName(asset)}: ${getReplacingImage() ? "Replace image" : "Use image"}`);
        button.draggable = true;
        button.addEventListener("dragstart", (event) => {
          event.dataTransfer?.setData("text/plain", "");
          event.dataTransfer?.setData(WRITER_LOCAL_ASSET_DRAG_TYPE, asset.id);
          if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
        });
        const image = document.createElement("img");
        setAssetImageSource(image, asset);
        image.alt = "";
        const copy = el("span", undefined, "asset-card__copy");
        const topLine = el("span", undefined, "asset-card__topline");
        topLine.append(el("strong", humanizeAssetName(asset)), el("span", assetFormatLabel(asset.contentType), "asset-format"));
        const dimensions = el("span", `${formatAssetDimensions(asset)} · ${formatBytes(asset.bytes)}`, "asset-card__meta");
        const detail = el("span", asset.alt ? `Alt: ${asset.alt}` : "Alt text missing · review will be blocked", asset.alt ? "asset-alt" : "asset-alt asset-alt--missing");
        if (asset.centerImage) detail.dataset.centerImage = asset.contentHash || asset.id;
        copy.append(topLine, dimensions, detail);
        if (assetNameCounts.get(humanizeAssetName(asset).trim().toLocaleLowerCase()) > 1) {
          const identity = el("span", `Asset ID: ${asset.id} · Last updated: ${Number.isFinite(Date.parse(asset.updatedAt)) ? formatAssetCaptureDate(asset.updatedAt) : "unavailable"}`, "asset-card__meta");
          identity.dataset.assetDuplicateIdentity = asset.id;
          copy.append(identity);
        }
        if (asset.articleUse) {
          copy.append(el("span", asset.articleUse, "asset-use"));
        } else if (asset.bridgeRole === "related") {
          const relatedBy = (asset.relatedBy || []).slice(0, 2).map(humanizeAssetTag).join(" + ");
          copy.append(el("span", relatedBy ? `Related · ${relatedBy}` : "Related", "asset-use asset-use--related"));
        }
        button.append(image, copy);
        const inspect = document.createElement("button");
        inspect.type = "button";
        inspect.className = "asset-card__inspect";
        inspect.dataset.assetInspect = asset.id;
        inspect.setAttribute("aria-label", `Inspect full size: ${humanizeAssetName(asset)}`);
        inspect.textContent = "Inspect full size";
        card.append(button, inspect);
        return card;
      });
      if (!cards.length) {
        const empty = el("p", queryTokens.length
          ? "No images match those words and filters. Try fewer words or check the spelling."
          : "No images match those filters.", "asset-empty");
        list.replaceChildren(empty);
      } else {
        list.replaceChildren(...cards);
      }
    };
    const createTagButton = (tag, count) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "asset-tag";
      button.dataset.assetTag = tag;
      button.setAttribute("aria-pressed", tag === selectedTag ? "true" : "false");
      button.textContent = tag ? `${humanizeAssetTag(tag)} · ${count}` : `All · ${assets.length}`;
      button.addEventListener("click", () => {
        selectedTag = tag;
        tagFilter.querySelectorAll("[data-asset-tag]").forEach((candidate) => {
          candidate.setAttribute("aria-pressed", candidate.dataset.assetTag === selectedTag ? "true" : "false");
        });
        renderAssets(search.value);
      });
      return button;
    };
    const createScopeButton = (scope, label, count) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "asset-scope";
      button.dataset.assetScope = scope;
      button.setAttribute("aria-pressed", scope === selectedScope ? "true" : "false");
      button.textContent = `${label} · ${count}`;
      button.addEventListener("click", () => {
        selectedScope = scope;
        scopeFilter.querySelectorAll("[data-asset-scope]").forEach((candidate) => {
          candidate.setAttribute("aria-pressed", candidate.dataset.assetScope === selectedScope ? "true" : "false");
        });
        renderAssets(search.value);
      });
      return button;
    };
    if (assetCatalog.mode === "read-receipt") {
      scopeFilter.append(
        createScopeButton("", "All", assets.length),
        createScopeButton("current", "In this article", assetCatalog.currentAssetCount),
        createScopeButton("related", "Related", assetCatalog.relatedAssetCount),
      );
    }
    tagFilter.append(createTagButton("", assets.length), ...orderedTags.map(([tag, count]) => createTagButton(tag, count)));
    search.addEventListener("input", () => renderAssets(search.value));
    const screenshotBack = patternTarget?.kind === "screenshot"
      ? el("button", "Back to navigation procedure", "quiet-button")
      : null;
    if (screenshotBack) {
      screenshotBack.type = "button";
      screenshotBack.dataset.screenshotPickerBack = "";
    }
    drawerBody.replaceChildren(
      ...(screenshotBack ? [screenshotBack] : []),
      sourceLine,
      dropNote,
      searchLabel,
      ...(assetCatalog.mode === "read-receipt" ? [scopeFilter] : []),
      tagFilter,
      resultSummary,
      list,
      provenance,
      renderAssetHealth(),
    );
    renderAssets();
  };

  const showLocalImageAltEditor = (figure) => {
    const writerEditor = getWriterEditor();
    if (!writerMount.contains(figure) || !writerEditor) return;
    const instanceId = figure.dataset.instanceId;
    if (!instanceId) return;
    const placement = () => {
      let match = null;
      writerEditor.state.doc.descendants((node, position) => {
        if (node.type.name === "assetBlock" && node.attrs.instanceId === instanceId
          && node.attrs.localStaged === true) match = { node, position };
      });
      return match;
    };
    const selected = placement()?.node;
    if (!selected) return;
    openDrawer("Image", "Alt text", "image-alt", { initialFocus: "[data-local-image-alt]" });
    const note = el("p", "Describe what this image communicates. This alt text belongs to this browser-local placement.", "drawer-note");
    const form = el("div", undefined, "focused-form");
    const label = el("label", "Alt text");
    const input = document.createElement("textarea");
    input.dataset.localImageAlt = "";
    input.value = selected.attrs.alt || "";
    label.append(input);
    form.append(label);
    const actions = el("div", undefined, "drawer-actions");
    const cancel = el("button", "Cancel", "quiet-button");
    cancel.type = "button";
    cancel.dataset.drawerCancel = "";
    const save = el("button", "Save alt text", "review-button");
    save.type = "button";
    save.addEventListener("click", () => {
      const current = placement();
      if (!current) return;
      writerEditor.view.dispatch(writerEditor.state.tr.setNodeMarkup(
        current.position, undefined, { ...current.node.attrs, alt: input.value },
      ));
      closeDrawer();
      writerEditor.view.focus();
      updateIssues();
      showToast(input.value.trim() ? "Alt text saved in this browser" : "Alt text is missing, so review remains blocked.");
    });
    actions.append(cancel, save);
    drawerBody.replaceChildren(note, form, actions);
    input.focus();
  };

  const showImageLayoutEditor = (figure) => {
    if (!figure || (!canvas.contains(figure) && !writerMount.contains(figure))) return;
    openDrawer("Image", "Image layout", "image-layout");
    let placement = currentImagePlacement(figure);
    let width = Number(figure.dataset.imageWidth || 50);

    const note = el("p", "Choose where the image sits. Left and right placements wrap nearby text and stack automatically on narrow screens.", "drawer-note");

    const placementGroup = el("section", undefined, "image-layout-section");
    const placementOptions = el("div", undefined, "image-layout-options");
    placementOptions.setAttribute("role", "group");
    placementOptions.setAttribute("aria-label", "Image placement");

    [
      ["standard", "Inline", "Keeps the image in the article flow"],
      ["wide", "Full width", "Uses the full article column"],
      ["wrap-left", "Image left", "Text wraps on the right"],
      ["wrap-right", "Image right", "Text wraps on the left"],
    ].forEach(([value, label, description]) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "image-layout-option";
      option.dataset.imagePlacementChoice = value;
      const diagram = el("span", undefined, `image-layout-option__diagram image-layout-option__diagram--${value}`);
      diagram.setAttribute("aria-hidden", "true");
      const media = el("span", undefined, "image-layout-option__media");
      const copy = el("span", undefined, "image-layout-option__copy");
      copy.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
      diagram.append(media, copy);
      const text = el("span", undefined, "image-layout-option__text");
      text.append(el("strong", label), el("small", description));
      option.append(diagram, text);
      placementOptions.append(option);
    });
    placementGroup.append(el("h3", "Placement"), placementOptions);

    const sizeGroup = el("section", undefined, "image-layout-section");
    const sizeOptions = el("div", undefined, "image-size-options");
    sizeOptions.setAttribute("role", "group");
    sizeOptions.setAttribute("aria-label", "Image width");
    [[25, "Small"], [50, "Medium"], [75, "Large"], [100, "Full"]].forEach(([value, label]) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "image-size-option";
      option.dataset.imageSizeChoice = String(value);
      option.textContent = label;
      option.title = `${value}% of the article width`;
      sizeOptions.append(option);
    });
    sizeGroup.append(
      el("h3", "Width"),
      sizeOptions,
      el("p", "Wrapped images use Small or Medium so nearby text remains readable.", "field-help"),
    );

    const actions = el("div", undefined, "drawer-actions");
    const cancel = el("button", "Cancel", "quiet-button");
    cancel.type = "button";
    cancel.dataset.drawerCancel = "";
    const apply = el("button", "Apply layout", "review-button");
    apply.type = "button";
    actions.append(cancel, apply);
    drawerBody.replaceChildren(note, placementGroup, sizeGroup, actions);

    const refresh = () => {
      placementOptions.querySelectorAll("[data-image-placement-choice]").forEach((option) => {
        const active = option.dataset.imagePlacementChoice === placement;
        option.classList.toggle("is-selected", active);
        option.setAttribute("aria-pressed", String(active));
      });
      sizeOptions.querySelectorAll("[data-image-size-choice]").forEach((option) => {
        const value = Number(option.dataset.imageSizeChoice);
        const unavailable = (placement === "wide" && value !== 100)
          || ((placement === "wrap-left" || placement === "wrap-right") && value > 50);
        option.disabled = unavailable;
        option.classList.toggle("is-selected", value === width);
        option.setAttribute("aria-pressed", String(value === width));
      });
    };

    placementOptions.addEventListener("click", (event) => {
      const requested = event.target.closest("[data-image-placement-choice]")?.dataset.imagePlacementChoice;
      if (!requested) return;
      placement = requested;
      if (placement === "wide") width = 100;
      else if (placement === "wrap-left" || placement === "wrap-right") width = Math.min(width, 50);
      else if (width === 100) width = 75;
      refresh();
    });

    sizeOptions.addEventListener("click", (event) => {
      const requested = Number(event.target.closest("[data-image-size-choice]")?.dataset.imageSizeChoice);
      if (!requested) return;
      width = requested;
      if (width === 100) placement = "wide";
      else if (placement === "wide") placement = "standard";
      refresh();
    });

    apply.addEventListener("click", () => applyImageLayout(figure, placement, width));
    refresh();
  };

  const showImageAdjuster = (figure) => {
    const writerEditor = getWriterEditor();
    if (!figure || (!canvas.contains(figure) && !writerMount.contains(figure))) return;
    openDrawer("Image presentation", "Crop and focus", "image-adjuster");
    const note = el("p", "These choices affect presentation only. The original built-in asset and its canonical alt text stay unchanged.", "drawer-note");
    const preview = document.createElement("figure");
    preview.className = "image-adjust-preview";
    preview.dataset.crop = figure.dataset.crop || "original";
    preview.dataset.focal = figure.dataset.focal || "center";
    const previewImage = figure.querySelector("img")?.cloneNode(true);
    if (previewImage) preview.append(previewImage);
    const form = el("div", undefined, "focused-form image-adjust-form");
    const cropLabel = el("label", "Crop");
    const crop = document.createElement("select");
    crop.dataset.imageCrop = "";
    [
      ["original", "Original ratio"],
      ["wide", "16:9"],
      ["landscape", "4:3"],
      ["square", "Square"],
    ].forEach(([value, label]) => crop.add(new Option(label, value)));
    crop.value = figure.dataset.crop || "original";
    cropLabel.append(crop);
    const focalLabel = el("label", "Focal point");
    const focal = document.createElement("select");
    focal.dataset.imageFocal = "";
    ["center", "top", "bottom", "left", "right"].forEach((value) => focal.add(new Option(value[0].toUpperCase() + value.slice(1), value)));
    focal.value = figure.dataset.focal || "center";
    focalLabel.append(focal);
    const guidance = el("p", "Use the focal point to keep the important UI visible when a crop is applied.", "field-help");
    const actions = el("div", undefined, "drawer-actions");
    const cancel = el("button", "Cancel", "quiet-button");
    cancel.type = "button";
    cancel.dataset.drawerCancel = "";
    const apply = el("button", "Apply presentation", "review-button");
    apply.type = "button";
    actions.append(cancel, apply);
    form.append(cropLabel, focalLabel, guidance, actions);
    drawerBody.replaceChildren(note, preview, form);
    const updatePreview = () => {
      preview.dataset.crop = crop.value;
      preview.dataset.focal = focal.value;
    };
    crop.addEventListener("change", updatePreview);
    focal.addEventListener("change", updatePreview);
    apply.addEventListener("click", () => {
      if (!writerMount.contains(figure) || !writerEditor) return;
      const instanceId = figure.dataset.instanceId;
      selectWriterNode(writerEditor, figure, "assetBlock");
      updateSelectedWriterNode(writerEditor, "assetBlock", { crop: crop.value, focal: focal.value });
      closeDrawer();
      window.requestAnimationFrame(() => {
        const updated = writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`);
        if (updated) selectImage(updated);
      });
      showToast("Applied the crop and focal point to the typed asset.");
    });
  };

  return {
    showAssetInspector,
    assetHealthReport,
    renderAssetHealth,
    showAssetPicker,
    showLocalImageAltEditor,
    showImageLayoutEditor,
    showImageAdjuster,
  };
};
