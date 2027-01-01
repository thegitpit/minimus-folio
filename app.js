import { mountSampleWorkspace } from "./ui/sample-workspace.js";
import { createSiteDesign } from "./ui/site-design.js";
import {
  PICKED_DRAFTS,
  backupRecord,
  centerIdentityHolds,
  createDesignStore,
  draftRecord,
  recoveryPointFor,
  resolveCenterIdentity,
  validateBackupRecord,
} from "./ui/design-session.js";
import { loadLogoAsset, saveLogoAsset, verifyLogoDecodes } from "./ui/design-logo.js";
import { guides, PRACTICE_MISTAKE, guideHTML, earlierRevision, related, catalog, SAMPLE_COMPARISON_ORIGIN } from "./guides.js";
import { createDraftSummary, writeDraftSummary, removeDraftSummary, readDraftSummary, TEMPLATE_DOCUMENT_IDS } from "./draft-summary.js";
import { compileArticleHealth, linkAuthorityForDocument } from "./article-health.js";
import { profileAllowsPublish, profileLabel, REFERENCE_PROFILE, supportDocument, SUPPORT_CONFIDENCE, SUPPORT_PROFILE } from "./article-profile.js";
import { createAssetUI } from "./ui/asset-ui.js";
import { createReviewDrawers } from "./ui/review-drawers.js";
import { ARTICLE_HEALTH_LINK_AUTHORITY } from "./article-health-link-authority.js";
import {
  backfillWriterDefinitionReceipts,
  createWriterEditor,
  insertWriterAsset,
  reviewCanvasToWriterHTML,
  selectWriterNode,
  selectedWriterNode,
  updateSelectedWriterNode,
  patternAttributeValueEqual,
  writerDocumentStats,
  writerDocumentToReviewFragment,
} from "./writer-engine.js";
import {
  compileArticlePackage,
  contentFingerprint,
} from "./article-package.js";
import { FOLIO_PROTOTYPE_VERSION } from "./version.js";
import {
  hasStartedByNote,
  normalizeReviewNotes,
  projectReviewTruth,
  reviewAttentionLabel,
  reviewFindingsLabel,
  STARTED_BY_TITLE,
} from "./review-bundle.js";
import {
  FOLIO_REVISION_COMPARE_VERSION,
  compileRevisionComparison,
  revisionHealthSignals,
  screenshotChangeNote,
} from "./revision-compare.js";
import { relatedLinkBridgeForDocument } from "./related-link-finder.js";
import { createRelatedLinksDrawer } from "./ui/related-links-drawer.js";
import { createCollaborationDrawers } from "./ui/collaboration-drawers.js";
import {
  WRITER_SECTION_GALLERY_DEFINITIONS,
  canonicalPatternType,
  isMacroLibraryPattern,
  patternStructureFingerprint,
  WRITER_PATTERN_INSERTION_ORIGINS,
} from "./section-editor/pattern-definitions.js";
import {
  createPatternEditors,
  faqEntryRow,
  readPatternData,
} from "./ui/pattern-editors.js";
import {
  getWriterLocalImageBytes,
  inspectWriterLocalImageFile,
  persistableWriterDocumentJSON,
  putWriterLocalImageBytes,
  writerLocalAssetDragActive,
  writerLocalAssetDragId,
  writerLocalImageAssetFromStage,
  writerLocalImageContentHash,
  writerLocalImageDragHasFiles,
} from "./local-image-drop.js";
import { closeHistory, undoDepth } from "@tiptap/pm/history";
import {
  browserWorkflowFromReviewImport,
  IMPORTED_DRAFT_MAX_BYTES,
  parseImportedDraftFile,
  relatedArticleNames,
} from "./draft-portability.js";
import {
  isCenterArticleId,
  placeImportedDraft,
  readCenterLibrary,
  upsertCenterArticle,
} from "./center-library.js";
import {
  centerDocumentImageHashes,
  centerThemeWritable,
  centerThemeCoordinated,
  THEME_COORDINATION_ERROR,
  compileCenterTheme,
  createFileSystemAccessPort,
  addScratchDraftToCenter,
  listCenterImageHashes,
  loadCenterScreenshotFigures,
  openCenterFolder,
  saveCenterGalleryImage,
  prepareCenterFolderDownload,
  applyCenterDesign,
  recoverCenterDesign,
  readCenterThemeSnapshot,
  readCenterLogo,
  decodeCenterThemeBytes,
  readCenterArticle,
  reviewFingerprint,
  resolveCenterOpen,
  saveCenterArticle,
  saveCenterDismissal,
} from "./center-folder.js";
import { previewFigureContent, previewFigureSlot } from "./scripts/screenshot-slot.js";
import { articleForReviewQueue, centerReviewQueue, withDismissal } from "./scripts/publication-revision.js";
import {
  createCustomDraftEntry,
  deleteCustomDraftEntry,
  isCustomDraftId,
  readDraftLibrary,
  draftLimitNotice,
  upsertCustomDraftEntry,
} from "./draft-library.js";
import { renderCustomDraftsSection } from "./ui/drafts-library.js";
import {
  createStoryblokDrawer,
  readStoryblokMapping,
} from "./ui/storyblok-drawer.js";
import {
  createExportController,
  downloadBlob,
} from "./ui/export-drawer.js";
import {
  createDemoStorage,
  demoStorageKey,
  DEMO_STORAGE_KINDS,
  WRITER_DEMO_STORAGE_PREFIX,
} from "./runtime-boundary.js";

(() => {
  "use strict";

  const launchQuery = new URLSearchParams(window.location.search);
  if (__SAMPLE_WORKSPACE__ && launchQuery.get("workspace") === "sample") {
    mountSampleWorkspace();
    return;
  }
  const appBasePath = (() => {
    const scriptSrc = document.querySelector('script[src$="app.js"]')?.src;
    return new URL("./", scriptSrc || document.baseURI).pathname.replace(/\/+$/u, "");
  })();
  const appRoute = (path) => `${appBasePath}${path.startsWith("/") ? path : `/${path}`}`;
  const stripAppBase = (pathname) => {
    const normalized = String(pathname || "/").replace(/\.html$/u, "").replace(/\/+$/u, "") || "/";
    if (appBasePath && normalized === appBasePath) return "/";
    if (appBasePath && normalized.startsWith(`${appBasePath}/`)) {
      return normalized.slice(appBasePath.length) || "/";
    }
    return normalized;
  };
  let demoStorage = null;
  let draftSummaryStorage = null;
  try {
    demoStorage = createDemoStorage(window.localStorage);
    draftSummaryStorage = window.localStorage;
  } catch {
    demoStorage = null;
  }
  const DEMO_PATH_KEY = "folio.demo.guides.demo-path.v1";
  const storageKey = (documentId) => demoStorageKey(documentId, "html");
  const workflowStorageKey = (documentId) => demoStorageKey(documentId, "workflow");
  const profileStorageKey = (documentId) => demoStorageKey(documentId, "profile");
  const readArticleProfile = (id) => {
    try {
      const raw = demoStorage?.getItem(profileStorageKey(id));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.profile === SUPPORT_PROFILE) {
        return { profile: SUPPORT_PROFILE, confidence: parsed.confidence || "work-in-progress" };
      }
      if (parsed?.profile === REFERENCE_PROFILE) return { profile: REFERENCE_PROFILE };
      return null;
    } catch {
      return null;
    }
  };
  const storeArticleProfile = (id, record) => {
    if (!demoStorage || !id) return;
    if (record?.profile === SUPPORT_PROFILE) {
      demoStorage.setItem(profileStorageKey(id), JSON.stringify({
        profile: SUPPORT_PROFILE,
        confidence: record.confidence || "work-in-progress",
      }));
      return;
    }
    if (record?.profile === REFERENCE_PROFILE) {
      demoStorage.setItem(profileStorageKey(id), JSON.stringify({ profile: REFERENCE_PROFILE }));
      return;
    }
    demoStorage.removeItem(profileStorageKey(id));
  };
  const writerStorageKey = (documentId) => demoStorageKey(documentId, "tiptap-v1");
  const titleStorageKey = (documentId) => demoStorageKey(documentId, "title");
  const revisionBaselineStorageKey = (documentId) => demoStorageKey(documentId, "revision-baseline");
  const revisionCheckpointStorageKey = (documentId) => demoStorageKey(documentId, "revision-checkpoint");
  // What this tab last read from or wrote to browser storage for each draft. A
  // different stored copy means another tab saved the draft since then.
  const seenCopies = new Map();
  const otherTabValues = new Map();
  const readStoredCopy = (documentId) => ({
    writer: demoStorage?.getItem(writerStorageKey(documentId)) ?? null,
    html: demoStorage?.getItem(storageKey(documentId)) ?? null,
    title: demoStorage?.getItem(titleStorageKey(documentId)) ?? null,
    workflow: demoStorage?.getItem(workflowStorageKey(documentId)) ?? null,
  });
  const rememberStoredCopy = (documentId) => {
    try {
      seenCopies.set(documentId, readStoredCopy(documentId));
      for (const key of [writerStorageKey, titleStorageKey, workflowStorageKey]) otherTabValues.delete(key(documentId));
    } catch {
      // Saving reports unavailable storage.
    }
  };
  const copyIsEmpty = (copy) => Object.values(copy).every((value) => value === null);
  const changedInAnotherTab = (documentId, stored = readStoredCopy(documentId)) => {
    const seen = seenCopies.get(documentId);
    return Boolean(seen) && Object.keys(stored).some((kind) => stored[kind] !== seen[kind]);
  };
  // Edits that did not fit in browser storage. Session storage has its own room and
  // survives a reload, so they are kept there until a save works.
  const failedSaves = new Set();
  const unsavedCopyKey = (documentId) => `${WRITER_DEMO_STORAGE_PREFIX}${documentId}.unsaved`;
  const readUnsavedCopy = (documentId) => {
    try {
      const copy = JSON.parse(window.sessionStorage.getItem(unsavedCopyKey(documentId)));
      return typeof copy?.writer === "string" && typeof copy.title === "string" && typeof copy.workflow === "string" ? copy : null;
    } catch {
      return null;
    }
  };
  const forgetUnsavedCopy = (documentId) => {
    failedSaves.delete(documentId);
    try {
      window.sessionStorage.removeItem(unsavedCopyKey(documentId));
    } catch {
      // There is nothing to remove when session storage is unavailable.
    }
  };
  const keepUnsavedCopy = (documentId, { writer, title, workflow: notes }) => {
    failedSaves.add(documentId);
    try {
      window.sessionStorage.setItem(unsavedCopyKey(documentId), JSON.stringify({
        writer, title, workflow: notes, base: contentFingerprint(seenCopies.get(documentId) || null),
      }));
    } catch {
      // An older copy would bring back the wrong text.
      try {
        window.sessionStorage.removeItem(unsavedCopyKey(documentId));
      } catch {
        // Leaving the page still asks first.
      }
    }
  };
  const readStoredWriterDocument = (documentId, serialized) => {
    const normalized = backfillWriterDefinitionReceipts(JSON.parse(serialized));
    const persisted = JSON.stringify(persistableWriterDocumentJSON(normalized));
    if (persisted !== serialized) {
      try {
        const known = seenCopies.has(documentId) && !changedInAnotherTab(documentId);
        demoStorage?.setItem(writerStorageKey(documentId), persisted);
        if (known) rememberStoredCopy(documentId);
      } catch {
        // Keep the successfully read draft even when the best-effort migration rewrite fails.
      }
    }
    return normalized;
  };
  const canvas = document.querySelector("[data-article-canvas]");
  const newArticleTemplate = document.querySelector('[data-article-template="new"]');
  const scratchArticleTemplate = document.querySelector('[data-article-template="scratch"]');
  const pageFrame = document.querySelector("[data-page-frame]");
  const previewEmpty = document.querySelector("[data-preview-empty]");
  const previewStaleMark = document.querySelector("[data-preview-stale-mark]");
  const writerSurface = document.querySelector("[data-writer-surface]");
  const writerMount = document.querySelector("[data-writer-editor]");
  const writerToolbar = document.querySelector("[data-writer-toolbar]");
  const writerStyle = document.querySelector("[data-writer-style]");
  const writerStats = document.querySelector("[data-writer-stats]");
  const writerOutlineLinks = document.querySelector("[data-writer-outline-links]");
  const mappingReceipt = document.querySelector("[data-mapping-receipt]");
  const mappingIcon = document.querySelector("[data-mapping-icon]");
  const mappingTitle = document.querySelector("[data-mapping-title]");
  const mappingSummary = document.querySelector("[data-mapping-summary]");
  const previewSupportLegend = document.querySelector("[data-preview-support-legend]");
  const previewSupportSummary = document.querySelector("[data-preview-support-summary]");
  const previewSupportCounts = document.querySelector("[data-preview-support-counts]");
  const previewSupportItems = document.querySelector("[data-preview-support-items]");
  const linkEditor = document.querySelector("[data-link-editor]");
  const linkEditorTitle = document.querySelector("[data-link-editor-title]");
  const linkSelection = document.querySelector("[data-link-selection]");
  const linkDestination = document.querySelector("[data-link-destination]");
  const linkError = document.querySelector("[data-link-error]");
  const linkOpen = document.querySelector("[data-link-open]");
  const linkRemove = document.querySelector('[data-link-action="remove"]');
  const imageToolbar = document.querySelector("[data-image-toolbar]");
  const saveState = document.querySelector("[data-save-state]");
  const reviewButton = document.querySelector('[data-surface="review"]');
  const changelogButton = document.querySelector('[data-action="toggle-changelog"]');
  const changelogPopover = document.querySelector("[data-changelog-popover]");
  const changelogList = document.querySelector("[data-changelog-list]");
  const changelogBuildIdentity = document.querySelector("[data-changelog-build-identity]");
  const changelogReleaseEyebrow = document.querySelector("[data-changelog-release-eyebrow]");
  const changelogReleaseState = document.querySelector("[data-changelog-release-state]");
  const changelogReleaseSummary = document.querySelector("[data-changelog-release-summary]");
  const mobileHeaderDisclosure = document.querySelector("[data-mobile-header-disclosure]");
  const mobileHeaderPanel = document.querySelector("[data-mobile-header-panel]");
  const mobileHeaderTrigger = document.querySelector('[data-action="toggle-mobile-header"]');
  const mobileHeaderMedia = window.matchMedia("(max-width: 820px)");
  const jumpLinks = document.querySelector("[data-jump-links]");
  const drawer = document.querySelector("[data-drawer]");
  const drawerEyebrow = document.querySelector("[data-drawer-eyebrow]");
  const drawerTitle = document.querySelector("[data-drawer-title]");
  const drawerBody = document.querySelector("[data-drawer-body]");
  const managedDialog = document.querySelector("[data-managed-dialog]");
  const managedNote = document.querySelector("[data-managed-note]");
  const articlesDialog = document.querySelector("[data-articles-dialog]");
  const siteDesignRoot = document.querySelector("[data-site-design]");
  const articlesResetConfirmation = document.querySelector("[data-reset-confirmation]");
  const articlesResetSaveState = document.querySelector("[data-reset-save-state]");
  const articlesImportInput = document.querySelector("[data-import-draft-input]");
  const articlesImportFeedback = document.querySelector("[data-import-feedback]");
  const customDraftsContainer = document.querySelector("[data-custom-drafts]");
  const reviewDialog = document.querySelector("[data-review-dialog]");
  const assetInspector = document.querySelector("[data-asset-inspector]");
  const assetInspectorImage = document.querySelector("[data-asset-inspector-image]");
  const assetInspectorTitle = document.querySelector("[data-asset-inspector-title]");
  const assetInspectorMeta = document.querySelector("[data-asset-inspector-meta]");
  const assetInspectorAlt = document.querySelector("[data-asset-inspector-alt]");
  const assetInspectorSourceAlt = document.querySelector("[data-asset-inspector-source-alt]");
  const assetInspectorTags = document.querySelector("[data-asset-inspector-tags]");
  const assetInspectorBoundary = document.querySelector("[data-asset-inspector-boundary]");
  const assetInspectorOriginal = document.querySelector("[data-asset-inspector-original]");
  const assetInspectorUse = document.querySelector("[data-asset-inspector-use]");
  const assetAltProposal = document.querySelector("[data-asset-alt-proposal]");
  const toast = document.querySelector("[data-toast]");
  const articleBreadcrumb = document.querySelector("[data-article-breadcrumb]");
  const articleKicker = document.querySelector("[data-article-kicker]");
  const articleTitle = document.querySelector("[data-article-title]");
  const articleMeta = document.querySelector("[data-article-meta]");
  const writerBreadcrumb = document.querySelector("[data-writer-breadcrumb]");
  const writerKicker = document.querySelector("[data-writer-kicker]");
  const writerTitle = document.querySelector("[data-writer-title]");
  const renameTitleButton = document.querySelector('[data-action="rename-title"]');
  const writerMeta = document.querySelector("[data-writer-meta]");
  const articleSettings = document.querySelector("[data-article-settings]");
  const articleSettingsButton = document.querySelector('[data-action="derived-details"]');
  const changelogUpdates = [{
    version: FOLIO_PROTOTYPE_VERSION, title: "Keep edits when storage is full",
    summary: "Edits that did not fit in this browser's storage come back after a reload and are saved once there is room. Importing an HTML review report is refused instead of making a draft full of code.",
    label: "Release",
  }, {
    version: "1.3.0", title: "Move articles without breaking links",
    summary: "The old address of a moved article leads to the new one, and a wrong address shows a page with search. Choosing a help center article again shows its current text, and Folio asks before it replaces your edits. Each run checks published pages against your list of facts. A merged pull request can count as the approval.",
    label: "Release",
  }, {
    version: "1.2.1", title: "Keep files outside Folio private",
    summary: "The local demo server and the screenshot command no longer read files outside their own folders.",
    label: "Release",
  }, {
    version: "1.2.0", title: "Publish from GitHub, and keep every version",
    summary: "Publish a help center from a GitHub repository and approve changes there. An article that needs a person holds back only its own page. When two tabs edit the same draft, both versions are kept.",
    label: "Release",
  }, {
    version: "1.1.0", title: "Review and publish help center updates",
    summary: "Review the proposed changes, approve a specific revision, and verify the staged site before publishing. Roll back to the previous build when needed. Try the bundled Folio Help Center and search its guides by keyword or question.",
    label: "Release",
  }];

  if (!canvas || !pageFrame || !writerSurface || !writerMount) return;
  writerSurface.dataset.writerRuntimeMode = "demo";
  writerSurface.dataset.writerLocalImageDrop = "true";

  const defaultWorkflow = (documentId = "existing") => ({
    comments: [],
    activity: [],
    suggestion: { status: documentId === "existing" ? "open" : "dismissed" },
    reviewStatus: "draft",
    readyMarkedAt: null,
  });
  const normalizeWorkflow = (value) => {
    const input = value && typeof value === "object" ? value : {};
    const suggestionStatus = ["open", "accepted", "dismissed"].includes(input.suggestion?.status)
      ? input.suggestion.status
      : "open";
    const notes = normalizeReviewNotes(input);
    return {
      comments: notes.comments,
      activity: notes.activity,
      suggestion: { status: suggestionStatus },
      reviewStatus: input.reviewStatus === "ready" ? "ready" : "draft",
      readyMarkedAt: input.reviewStatus === "ready" && Number.isFinite(Date.parse(input.readyMarkedAt))
        ? input.readyMarkedAt
        : null,
    };
  };

  const articleConfigs = {
    new: {
      articleId: "",
      canonicalPath: "",
      category: "",
      breadcrumb: "Minimus Folio › Draft article",
      kicker: "How-to article template",
      title: "Untitled how-to article",
      titlePlaceholder: "Untitled article",
      meta: "Draft",
      source: {
        kind: "prototype-template-draft",
      },
      baseHTML: newArticleTemplate?.innerHTML.trim() || "",
    },
    scratch: {
      articleId: "",
      canonicalPath: "",
      category: "",
      breadcrumb: "Minimus Folio › Draft article",
      kicker: "Draft article",
      title: "",
      titlePlaceholder: "Untitled article",
      meta: "Draft",
      source: {
        kind: "prototype-scratch-draft",
      },
      baseHTML: scratchArticleTemplate?.innerHTML.trim() || "<p></p>",
    },
  };
  for (const [id, title, kicker, sectionCount] of [
    ["fix-a-problem", "Fix a problem", "Problem and fix", 4],
    ["explain-an-idea", "Explain an idea", "Idea explainer", 4],
    ["lay-out-the-details", "Lay out the details", "Reference details", 3],
    ["get-someone-started", "Get someone started", "First session", 4],
    ["announce-a-change", "Announce a change", "Change notice", 4],
  ]) {
    const template = document.querySelector(`[data-article-template="${id}"]`);
    articleConfigs[id] = {
      articleId: "",
      canonicalPath: "",
      category: "",
      breadcrumb: "Minimus Folio › Draft article",
      kicker,
      title,
      titlePlaceholder: "Untitled article",
      meta: "Draft",
      sectionCount,
      source: {
        kind: "prototype-template-draft",
      },
      baseHTML: template?.innerHTML.trim() || "",
    };
  }
  for (const guide of guides) {
    articleConfigs[guide.id] = {
      articleId: guide.id, canonicalPath: guide.path, category: "guides",
      breadcrumb: "Minimus Folio › Help Center", kicker: "Minimus Folio Help Center",
      title: guide.title, titlePlaceholder: "Untitled article", meta: "Local guide",
      source: {kind: "local-guide"},
      baseHTML: guideHTML(guide),
    };
    if (guide.id === "existing") continue;
    const card = document.createElement("article");
    card.className = "entry-card";
    const eyebrow = document.createElement("span");
    eyebrow.className = "entry-card__eyebrow";
    eyebrow.textContent = "Guide";
    const heading = document.createElement("h3");
    heading.textContent = guide.title;
    const meta = document.createElement("div");
    meta.className = "entry-card__meta";
    const status = document.createElement("span");
    status.dataset.draftState = guide.id;
    status.hidden = true;
    const kind = document.createElement("span");
    kind.textContent = "Local guide";
    meta.append(status, kind);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "primary-soft";
    button.textContent = "Open guide";
    button.onclick = () => switchDocument(guide.id, { hydrateWriter: true });
    card.append(eyebrow, heading, meta, button);
    document.querySelector("[data-guide-choices]").append(card);
  }
  const registerCustomDraftConfig = (entry) => {
    if (!entry || !isCustomDraftId(entry.id)) return null;
    articleConfigs[entry.id] = {
      articleId: "",
      canonicalPath: "",
      category: "",
      breadcrumb: "Minimus Folio › My drafts",
      kicker: "Saved draft",
      title: entry.title || "",
      titlePlaceholder: "Untitled article",
      meta: "Draft",
      customDraft: true,
      source: { kind: "local-custom-draft" },
      baseHTML: scratchArticleTemplate?.innerHTML.trim() || "<p></p>",
    };
    return articleConfigs[entry.id];
  };
  const registerCenterArticleConfig = (entry) => {
    if (!entry || !isCenterArticleId(entry.id)) return null;
    articleConfigs[entry.id] = {
      articleId: "",
      canonicalPath: "",
      category: "",
      breadcrumb: "Minimus Folio › Help Center",
      kicker: "Help Center",
      title: entry.title || "",
      titlePlaceholder: "Untitled article",
      meta: "Draft",
      centerArticle: true,
      source: { kind: "center-article" },
      baseHTML: scratchArticleTemplate?.innerHTML.trim() || "<p></p>",
    };
    return articleConfigs[entry.id];
  };
  readDraftLibrary(draftSummaryStorage).forEach(registerCustomDraftConfig);
  readCenterLibrary(draftSummaryStorage).forEach(registerCenterArticleConfig);
  const isBlankLikeDocument = (documentId) => documentId === "scratch" || isCustomDraftId(documentId) || isCenterArticleId(documentId);
  canvas.innerHTML = articleConfigs.existing.baseHTML;
  const documentStates = new Map();
  const centerFolderSessions = new Map();
  const centerPublishableMarks = new Map();
  let centerFolderContext = null;
  let syncSharedSectionFromSelection = () => {};
  let currentDocumentId = "existing";
  let currentTitle = articleConfigs.existing.title;
  let initialTitle = currentTitle;
  let savedTitle = currentTitle;
  let hasSavedTitle = false;
  let initialHTML = canvas.innerHTML;
  let savedHTML = initialHTML;
  let workflow = defaultWorkflow(currentDocumentId);
  let savedWorkflowJSON = JSON.stringify(workflow);
  let initialWorkflowJSON = savedWorkflowJSON;
  let hasSavedDraft = false;
  let autoSaveTimer = 0;
  const savedTimes = new Map();
  let toastTimer = 0;
  let headingCounter = 1;
  let listGroupCounter = 1;
  let selectedImage = null;
  let lastManagedElement = null;
  let drawerMode = null;
  let replacingImage = null;
  let patternAssetTarget = null;
  let handleLocalImageDrop = async () => {};
  let localImageDropBusy = false;
  let inspectedAssetId = null;
  let commentCounter = 1;
  let activityCounter = 1;
  let resizeSession = null;
  let currentSurface = "write";
  let writerEditor = null;
  let writerInitialContent = "";
  let writerInitialJSON = "";
  let writerSavedJSON = "";
  let writerHasSavedDraft = false;
  let writerUpdateSuppressed = false;
  let lastMappedReviewHTML = "";
  let lastPreviewFingerprint = "";
  let lastPreviewStats = "";
  let lastPreviewTitle = "";
  let contentGeneration = 0;
  let savedContentGeneration = 0;
  let initialContentGeneration = 0;
  let previewContentGeneration = 0;
  let previewBuilt = false;
  let workflowGeneration = 0;
  let savedWorkflowGeneration = 0;
  let initialWorkflowGeneration = 0;
  let selectedImageSurface = "write";
  let titleRenameActive = false;
  let titleRenameStart = "";
  let activeLinkContext = null;
  let drawerReturnFocus = null;
  let drawerWriterContext = null;
  let drawerReviewAction = null;
  const drawerReviewBack = drawer.querySelector('[data-action="back-to-review"]');
  let revisionBaselineSelection = "baseline";
  const revisionStorageUnavailable = new Set();

  const escapeHTML = (value) =>
    String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");

  const relatedArticlesBridge = related;
  const assetCatalog = catalog, fallbackAssetSnapshot = catalog;

  const assets = [...assetCatalog.assets];
  const localImageObjectUrls = new Map();

  const assetById = (id) => assets.find((asset) => asset.id === id);

  const objectUrlForLocalImageBytes = (contentHash, bytes, contentType) => {
    const cached = localImageObjectUrls.get(contentHash);
    if (cached) return cached;
    const blob = new Blob([bytes], { type: contentType || "application/octet-stream" });
    const objectUrl = URL.createObjectURL(blob);
    localImageObjectUrls.set(contentHash, objectUrl);
    return objectUrl;
  };

  const rememberLocalAsset = (asset) => {
    const index = assets.findIndex((candidate) => candidate.id === asset.id);
    if (index >= 0) assets[index] = { ...assets[index], ...asset };
    else assets.push(asset);
  };

  const hydrateLocalWriterDocument = async (documentJSON) => {
    if (!documentJSON) return documentJSON;
    const visit = async (node) => {
      if (node?.type === "assetBlock" && node.attrs?.localStaged && node.attrs?.contentHash) {
        if (node.attrs.src?.startsWith("blob:")) {
          rememberLocalAsset({
            id: node.attrs.assetId,
            filename: node.attrs.title || "image",
            title: node.attrs.title || "image",
            alt: node.attrs.alt || "",
            src: node.attrs.src,
            localStaged: true,
            contentHash: node.attrs.contentHash,
          });
        } else {
          try {
            const record = await getWriterLocalImageBytes(node.attrs.contentHash);
            if (record?.bytes) {
              const objectUrl = objectUrlForLocalImageBytes(
                node.attrs.contentHash,
                record.bytes,
                record.contentType || "image/png",
              );
              node.attrs.src = objectUrl;
              rememberLocalAsset(writerLocalImageAssetFromStage({
                contentHash: node.attrs.contentHash,
                filename: record.filename || node.attrs.title || "image",
                contentType: record.contentType || "image/png",
                byteLength: record.byteLength || 0,
                mediaKind: record.contentType === "image/gif" ? "gif" : "image",
                objectUrl,
              }));
            }
          } catch {
            showToast("A locally staged image could not be restored from this browser.");
          }
        }
      }
      for (const child of node?.content || []) await visit(child);
    };
    await visit(documentJSON);
    return documentJSON;
  };

  const showToast = (message, action = null) => {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    if (action) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "quiet-button";
      button.textContent = action.label;
      button.addEventListener("click", action.run, { once: true });
      toast.append(" ", button);
    }
    toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, action ? 12000 : 3600);
  };

  const renderChangelog = () => {
    if (changelogBuildIdentity) changelogBuildIdentity.textContent = `v${changelogUpdates[0].version}`;
    if (changelogReleaseEyebrow) changelogReleaseEyebrow.textContent = "Minimus Folio";
    if (changelogReleaseState) changelogReleaseState.textContent = "Local demo";
    if (changelogReleaseSummary) changelogReleaseSummary.textContent = "Browser-local edition";
    if (!changelogList) return;
    changelogList.setAttribute("aria-label", `Updates included in v${changelogUpdates[0].version}`);
    const items = changelogUpdates.map((update, index) => {
      const item = document.createElement("li");
      item.className = "changelog-update";
      item.dataset.updateVersion = update.version;
      if (index === 0) item.setAttribute("aria-current", "true");

      const version = document.createElement("span");
      version.className = "changelog-update__version";
      version.textContent = `v${update.version}`;

      const content = document.createElement("div");
      content.className = "changelog-update__content";
      const meta = document.createElement("div");
      meta.className = "changelog-update__meta";
      const title = document.createElement("strong");
      title.textContent = update.title;
      const label = document.createElement("span");
      label.textContent = update.label;
      meta.append(title, label);
      const summary = document.createElement("p");
      summary.textContent = update.summary;
      content.append(meta, summary);
      item.append(version, content);
      return item;
    });
    const earlierItems = items.slice(3);
    changelogList.replaceChildren(...items.slice(0, 3));
    document.querySelector("[data-changelog-earlier-list]")?.replaceChildren(...earlierItems);
    const earlierSection = document.querySelector("[data-changelog-earlier]");
    if (earlierSection) earlierSection.hidden = earlierItems.length === 0;
    const earlierLabel = document.querySelector("[data-changelog-earlier-label]");
    if (earlierLabel) earlierLabel.textContent = `Earlier updates (${earlierItems.length})`;
  };

  const closeChangelog = ({ restoreFocus = false } = {}) => {
    if (!changelogPopover || changelogPopover.hidden) return;
    changelogPopover.hidden = true;
    changelogButton?.setAttribute("aria-expanded", "false");
    if (restoreFocus) changelogButton?.focus();
  };

  const toggleChangelog = () => {
    if (!changelogPopover) return;
    if (!changelogPopover.hidden) {
      closeChangelog({ restoreFocus: true });
      return;
    }
    if (mobileHeaderMedia.matches && mobileHeaderPanel?.hidden) setMobileHeaderDisclosure(true);
    renderChangelog();
    changelogPopover.hidden = false;
    changelogButton?.setAttribute("aria-expanded", "true");
    closeLinkEditor({ restore: false });
    hideImageToolbar();
    window.setTimeout(() => changelogPopover.querySelector("button")?.focus(), 0);
  };

  const normalizeArticleTitle = (value) => String(value || "").replace(/\s+/gu, " ").trim();

  const noteContentEdit = () => {
    contentGeneration += 1;
  };

  const noteWorkflowEdit = () => {
    workflowGeneration += 1;
  };

  const adoptDraftGenerations = ({ contentSaved = false, workflowSaved = false } = {}) => {
    contentGeneration += 1;
    initialContentGeneration = contentGeneration;
    savedContentGeneration = contentSaved ? contentGeneration : 0;
    workflowGeneration += 1;
    initialWorkflowGeneration = workflowGeneration;
    savedWorkflowGeneration = workflowSaved ? workflowGeneration : 0;
  };

  const applyDocumentGenerations = (state) => {
    if (Number.isInteger(state?.contentGeneration)) {
      contentGeneration = state.contentGeneration;
      savedContentGeneration = state.savedContentGeneration ?? 0;
      initialContentGeneration = state.initialContentGeneration ?? contentGeneration;
      previewContentGeneration = state.previewContentGeneration ?? 0;
      previewBuilt = Boolean(state.previewBuilt);
      workflowGeneration = state.workflowGeneration ?? 0;
      savedWorkflowGeneration = state.savedWorkflowGeneration ?? 0;
      initialWorkflowGeneration = state.initialWorkflowGeneration ?? workflowGeneration;
      return;
    }
    const savedDraftExists = Boolean(writerHasSavedDraft || hasSavedDraft || hasSavedTitle);
    adoptDraftGenerations({ contentSaved: savedDraftExists, workflowSaved: savedDraftExists });
    previewBuilt = Boolean(lastPreviewFingerprint);
    previewContentGeneration = previewBuilt ? contentGeneration : 0;
  };

  const recordActivity = ({ kind = "decision", title, body = "" }) => {
    noteWorkflowEdit();
    workflow.activity.push({
      id: `activity-${activityCounter++}`,
      kind,
      title: String(title || "Decision note").slice(0, 160),
      body: String(body || "").slice(0, 1200),
      createdAt: new Date().toISOString(),
    });
    if (workflow.activity.length > 50) workflow.activity = workflow.activity.slice(-50);
  };

  const configureTitleEditing = () => {
    const protectedTitle = currentDocumentId === "existing";
    const editable = !protectedTitle || titleRenameActive;
    writerTitle.contentEditable = String(editable);
    writerTitle.dataset.titleMode = protectedTitle ? "protected" : "editable";
    if (!renameTitleButton) return;
    renameTitleButton.hidden = !protectedTitle;
    renameTitleButton.textContent = titleRenameActive ? "Done" : "Rename";
    renameTitleButton.setAttribute("aria-pressed", String(titleRenameActive));
    renameTitleButton.setAttribute("aria-label", titleRenameActive ? "Finish renaming article" : "Rename article title");
  };

  const finishTitleRename = ({ moveToBody = false } = {}) => {
    if (currentDocumentId !== "existing" || !titleRenameActive) return;
    const previousTitle = normalizeArticleTitle(titleRenameStart);
    const nextTitle = normalizeArticleTitle(writerTitle.textContent.replaceAll("\u00a0", " "));
    if (!nextTitle) {
      currentTitle = previousTitle;
      showToast("The existing article title cannot be blank.");
    } else {
      currentTitle = nextTitle;
      if (nextTitle !== previousTitle) {
        noteContentEdit();
        recordActivity({
          kind: "change",
          title: "Renamed article",
          body: `“${previousTitle}” → “${nextTitle}”`,
        });
        markDraft();
        showToast("Article title renamed");
      }
    }
    titleRenameActive = false;
    titleRenameStart = "";
    syncTitleChrome({ includeWriter: true });
    configureTitleEditing();
    updateIssues();
    scheduleAutoSave();
    updatePreviewStaleness();
    captureDocumentState();
    if (drawerMode === "activity") renderActivityDrawer();
    if (moveToBody) writerEditor?.commands.focus("start");
  };

  const toggleTitleRename = () => {
    if (currentDocumentId !== "existing") return;
    if (titleRenameActive) {
      finishTitleRename();
      return;
    }
    titleRenameStart = currentTitle;
    titleRenameActive = true;
    configureTitleEditing();
    writerTitle.focus();
    const range = document.createRange();
    range.selectNodeContents(writerTitle);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const cancelTitleRename = () => {
    if (currentDocumentId !== "existing" || !titleRenameActive) return;
    currentTitle = titleRenameStart;
    titleRenameActive = false;
    titleRenameStart = "";
    syncTitleChrome({ includeWriter: true });
    configureTitleEditing();
    writerTitle.blur();
    showToast("Rename canceled");
  };

  const syncTitleChrome = ({ includeWriter = false, includePreview = false } = {}) => {
    const config = articleConfigs[currentDocumentId];
    const displayTitle = normalizeArticleTitle(currentTitle) || config.titlePlaceholder;
    if (includeWriter) writerTitle.textContent = currentTitle;
    writerTitle.dataset.placeholder = config.titlePlaceholder;
    if (includePreview) {
      articleTitle.textContent = displayTitle;
    } else if (lastPreviewTitle) {
      articleTitle.textContent = lastPreviewTitle;
    }
    const managedArticle = managedDialog.querySelector("dl dd");
    if (managedArticle) managedArticle.textContent = displayTitle;
  };

  const writerDocumentJSON = () => {
    if (!writerEditor) return null;
    const documentJSON = JSON.parse(JSON.stringify(writerEditor.getJSON()));
    const drafts = new Map(
      [...writerMount.querySelectorAll("[data-folio-pattern][data-instance-id]")]
        .filter((block) => block.querySelector("[data-pattern-inline-field]"))
        .map((block) => [block.dataset.instanceId, {
          patternType: block.dataset.patternType || block.dataset.pattern || "warning",
          ...readInlinePatternDraft(block),
        }]),
    );
    const overlay = (node) => {
      if (node?.type === "patternBlock" && drafts.has(node.attrs?.instanceId)) {
        const draft = drafts.get(node.attrs.instanceId);
        node.attrs = {
          ...node.attrs,
          patternType: draft.patternType,
          message: draft.message || "",
          patternData: draft.data || {},
        };
      }
      node?.content?.forEach(overlay);
    };
    overlay(documentJSON);
    return documentJSON;
  };

  const writerJSON = (documentJSON = writerDocumentJSON()) => JSON.stringify(persistableWriterDocumentJSON(documentJSON));
  const writerSnapshot = () => {
    if (!writerEditor) return { documentJSON: null, serialized: null, fingerprint: "" };
    const documentJSON = writerDocumentJSON();
    const serialized = writerJSON(documentJSON);
    return { documentJSON, serialized, fingerprint: `${serialized}\n${currentTitle}` };
  };

  const templateDocument = (documentId) => TEMPLATE_DOCUMENT_IDS.includes(documentId);
  // My drafts start here, so they have no original to compare with. Health still blocks
  // a draft that carries protected content without one.
  const revisionEntryMode = (documentId) => templateDocument(documentId) ? "template"
    : isCustomDraftId(documentId) ? "scratch" : documentId;
  const revisionSourceKind = (documentId) => templateDocument(documentId)
    ? "template_initial"
    : "imported_source";
  const revisionReferenceLabel = (selection = revisionBaselineSelection) => {
    if (selection === "baseline") {
      const approved = readRevisionSnapshot(currentDocumentId, "baseline");
      if (approved.record?.source_kind === "approved") return "Since the last approved revision";
    }
    return selection === "checkpoint" || isBlankLikeDocument(currentDocumentId)
      ? "Since your checkpoint"
      : templateDocument(currentDocumentId) ? "Since the initial template" : "Since the starting guide";
  };
  const revisionSourceLabel = (documentId) => templateDocument(documentId)
    ? "Initial template"
    : "Starting guide";
  const normalizedRevisionDocument = (documentValue) =>
    persistableWriterDocumentJSON(documentValue);

  // Imported JSON omits attributes that TipTap supplies on mount. Compare both
  // projections through the active schema without rewriting immutable snapshots
  // or their raw protected source. The stored fingerprint still checks integrity.
  const revisionProjectionFingerprint = (documentValue) => {
    const projected = writerEditor.schema.nodeFromJSON(documentValue);
    projected.check();
    return contentFingerprint(normalizedRevisionDocument(projected.toJSON()));
  };

  const revisionFixtureDocument = (documentId) => {
    if (documentId === "existing" && writerInitialJSON) {
      return normalizedRevisionDocument(JSON.parse(writerInitialJSON));
    }
    const state = documentStates.get(documentId);
    const candidate = state?.writerInitialContent
      || (documentId === currentDocumentId ? writerInitialContent : null);
    if (!candidate) return null;
    try {
      return normalizedRevisionDocument(
        typeof candidate === "string" ? JSON.parse(candidate) : candidate,
      );
    } catch {
      return null;
    }
  };

  const revisionSnapshotRecord = ({ documentId, documentValue, title, checkpoint = false }) => {
    const document = normalizedRevisionDocument(documentValue);
    return {
      schema_version: FOLIO_REVISION_COMPARE_VERSION,
      source_kind: checkpoint ? "checkpoint" : revisionSourceKind(documentId),
      captured_at: new Date().toISOString(),
      prototype_version: FOLIO_PROTOTYPE_VERSION,
      fixture_fingerprint: checkpoint ? null : contentFingerprint(document),
      title,
      document,
    };
  };

  const revisionBaselineCache = new Map();
  const invalidateRevisionBaselineCache = (documentId) => {
    if (documentId) revisionBaselineCache.delete(documentId);
    else revisionBaselineCache.clear();
  };
  // The stored baseline is immutable. Identity avoids serializing that document on every health pass.
  const revisionSnapshotIdentity = (read) => {
    const record = read?.record;
    if (!record) return `unavailable:${read?.reason || "unknown"}:${read?.recordedVersion || ""}`;
    return [
      record.source_id || "",
      record.captured_at || "",
      record.source_kind || "",
      record.immutable === true,
      record.source_drift === true,
      record.fixture_fingerprint || "",
      record.title || "",
      record.label || "",
    ].join("\0");
  };
  const revisionBaselinePackageKey = (documentId, read) => {
    const cached = revisionBaselineCache.get(documentId);
    if (cached?.result === read) return cached.packageKey;
    if (!read?.record) return `unavailable:${read?.reason || "unknown"}:${read?.recordedVersion || ""}`;
    return contentFingerprint({
      immutable: read.record.immutable,
      document: read.record.document,
    });
  };

  const seedApprovedRevisionBaseline = (documentId) => {
    if (documentId === "existing" || !isCenterArticleId(documentId)) return false;
    const snapshot = centerFolderContext?.approvedSnapshots?.[documentId];
    const documentValue = snapshot?.document;
    if (!documentValue || documentValue.type !== "doc" || !Array.isArray(documentValue.content)) return false;
    try {
      if (!demoStorage) return false;
      const key = revisionBaselineStorageKey(documentId);
      if (demoStorage.getItem(key) !== null) return false;
      const document = normalizedRevisionDocument(documentValue);
      demoStorage.setItem(key, JSON.stringify({
        schema_version: FOLIO_REVISION_COMPARE_VERSION,
        source_kind: "approved",
        captured_at: new Date().toISOString(),
        prototype_version: FOLIO_PROTOTYPE_VERSION,
        fixture_fingerprint: contentFingerprint(document),
        title: snapshot.title || articleConfigs[documentId]?.title || "",
        label: "Last approved revision",
        document,
      }));
      invalidateRevisionBaselineCache(documentId);
      revisionStorageUnavailable.delete(documentId);
      return true;
    } catch {
      return false;
    }
  };

  const ensureRevisionBaseline = (documentId, documentValue, title) => {
    if (isBlankLikeDocument(documentId) || !documentValue) {
      return false;
    }
    try {
      if (!demoStorage) throw new Error("Demo storage is unavailable.");
      const key = revisionBaselineStorageKey(documentId);
      if (demoStorage.getItem(key) !== null) return true;
      demoStorage.setItem(key, JSON.stringify(revisionSnapshotRecord({
        documentId,
        documentValue,
        title,
      })));
      invalidateRevisionBaselineCache(documentId);
      revisionStorageUnavailable.delete(documentId);
      return true;
    } catch {
      revisionStorageUnavailable.add(documentId);
      return false;
    }
  };

  const readRevisionSnapshot = (documentId, selection) => {
    if (!writerEditor) return { record: null, reason: "editor_unavailable" };
    const checkpoint = selection === "checkpoint";
    if (!checkpoint) {
      const cached = revisionBaselineCache.get(documentId);
      if (cached) return cached.result;
    }
    const key = checkpoint
      ? revisionCheckpointStorageKey(documentId)
      : revisionBaselineStorageKey(documentId);
    let serialized = null;
    try {
      if (!demoStorage) throw new Error("Demo storage is unavailable.");
      serialized = demoStorage.getItem(key);
    } catch {
      revisionStorageUnavailable.add(documentId);
      return { record: null, reason: "storage_unavailable" };
    }
    if (!serialized) {
      return {
        record: null,
        reason: revisionStorageUnavailable.has(documentId)
          ? "storage_unavailable"
          : "no_checkpoint",
      };
    }
    let stored = null;
    try {
      stored = JSON.parse(serialized);
    } catch {
      return { record: null, reason: "corrupt_snapshot" };
    }
    if (stored?.schema_version !== FOLIO_REVISION_COMPARE_VERSION) {
      return {
        record: null,
        reason: "unsupported_snapshot_version",
        recordedVersion: stored?.schema_version || "unversioned",
      };
    }
    if (stored.document?.type !== "doc" || !Array.isArray(stored.document.content)) {
      return { record: null, reason: "corrupt_snapshot" };
    }
    if (!checkpoint && documentId === "existing") {
      const fixture = revisionFixtureDocument(documentId);
      if (fixture) {
        let synthetic = null;
        try {
          synthetic = normalizedRevisionDocument(earlierRevision(structuredClone(fixture)));
        } catch {
          synthetic = null;
        }
        if (synthetic && contentFingerprint(stored.document) === contentFingerprint(synthetic)) {
          stored = {
            ...stored,
            document: fixture,
            captured_at: SAMPLE_COMPARISON_ORIGIN,
            fixture_fingerprint: contentFingerprint(fixture),
          };
        }
      }
    }
    if (!checkpoint && stored.fixture_fingerprint !== contentFingerprint(stored.document)) {
      return { record: null, reason: "corrupt_snapshot" };
    }
    const fixtureDocument = checkpoint ? null : revisionFixtureDocument(documentId);
    let fixtureFingerprint = null;
    let baselineProjectionFingerprint = null;
    try {
      if (fixtureDocument) {
        fixtureFingerprint = revisionProjectionFingerprint(fixtureDocument);
        baselineProjectionFingerprint = revisionProjectionFingerprint(stored.document);
      }
    } catch {
      return { record: null, reason: "corrupt_snapshot" };
    }
    const result = {
      record: {
        ...stored,
        source_id: key,
        label: checkpoint
          ? "Checkpoint"
          : stored.source_kind === "approved"
            ? "Last approved revision"
            : revisionSourceLabel(documentId),
        immutable: !checkpoint,
        source_drift: Boolean(
          !checkpoint
            && stored.source_kind !== "approved"
            && fixtureFingerprint
            && baselineProjectionFingerprint !== fixtureFingerprint
        ),
      },
      reason: null,
    };
    if (!checkpoint) {
      revisionBaselineCache.set(documentId, {
        result,
        packageKey: contentFingerprint({
          immutable: result.record.immutable,
          document: result.record.document,
        }),
      });
    }
    return result;
  };

  const revisionComparison = (selection = revisionBaselineSelection, context = {}) => {
    const baselineRead = context.baselineRead
      ?? (selection === "baseline" ? context.immutableBaseline : null)
      ?? readRevisionSnapshot(currentDocumentId, selection);
    const protectedSourceBaseline = selection === "baseline"
      ? baselineRead
      : (context.immutableBaseline ?? readRevisionSnapshot(currentDocumentId, "baseline"));
    const currentDocument = Object.hasOwn(context, "documentJSON")
      ? context.documentJSON
      : writerDocumentJSON();
    const config = articleConfigs[currentDocumentId];
    const result = compileRevisionComparison({
      baseline: baselineRead.record,
      protectedSourceBaseline: protectedSourceBaseline.record,
      current: currentDocument ? {
        source_kind: "current_draft",
        title: currentTitle,
        document: normalizedRevisionDocument(currentDocument),
      } : null,
      generatedFrom: {
        local_document_id: currentDocumentId,
        entry_mode: revisionEntryMode(currentDocumentId),
        prototype_version: FOLIO_PROTOTYPE_VERSION,
      },
      baselineMetadata: config,
      currentMetadata: config,
      unavailableReason: baselineRead.reason,
    });
    return { result, baselineRead };
  };

  const saveRevisionCheckpoint = () => {
    if (!writerEditor) return false;
    const key = revisionCheckpointStorageKey(currentDocumentId);
    let existing = null;
    try {
      if (!demoStorage) throw new Error("Demo storage is unavailable.");
      existing = demoStorage.getItem(key);
      if (existing && !window.confirm("Replace your current revision checkpoint?")) return false;
      demoStorage.setItem(key, JSON.stringify(revisionSnapshotRecord({
        documentId: currentDocumentId,
        documentValue: writerDocumentJSON(),
        title: currentTitle,
        checkpoint: true,
      })));
      invalidateRevisionBaselineCache(currentDocumentId);
      revisionStorageUnavailable.delete(currentDocumentId);
      revisionBaselineSelection = "checkpoint";
      showToast(existing ? "Checkpoint replaced" : "Checkpoint saved");
      return true;
    } catch {
      revisionStorageUnavailable.add(currentDocumentId);
      showToast("Browser-local storage is unavailable in this context.");
      return false;
    }
  };

  const lockPreviewSubtree = (root) => {
    if (!root) return;
    root.querySelectorAll("[contenteditable]").forEach((element) => {
      element.removeAttribute("contenteditable");
    });
    root.querySelectorAll(".drag-handle, .section-move-buttons, .section-drop-zone, [data-edit-pattern], [data-resize-handle], .image-resize-handle").forEach((element) => {
      element.remove();
    });
    root.querySelectorAll("[draggable]").forEach((element) => {
      element.removeAttribute("draggable");
    });
    if (root === canvas || canvas.contains(root)) {
      canvas.setAttribute("aria-label", "Article preview");
    }
  };

  const previewBuildState = (fingerprint = undefined) => {
    if (fingerprint !== undefined) {
      if (!lastPreviewFingerprint) return "never_built";
      return lastPreviewFingerprint === fingerprint ? "current" : "stale";
    }
    if (!previewBuilt) return "never_built";
    return previewContentGeneration === contentGeneration ? "current" : "stale";
  };

  const previewSupportNames = {
    "quick-answer": "Quick answer",
    "faq-group": "FAQ group",
    "navigation-procedure": "Navigation procedure",
    "expandable-answer": "Expandable answer",
    warning: "Warning",
    note: "Note",
  };

  const previewSupportIdentity = (node) => {
    if (node.matches("[data-image-block]")) {
      const title = node.querySelector("[data-preview-caption='asset']")?.textContent?.split("·")[0]?.trim();
      return title ? `Wrapped image: ${title}` : "Wrapped image";
    }
    if (node.dataset.patternType) {
      return previewSupportNames[node.dataset.patternType]
        || node.dataset.patternType.replaceAll("-", " ");
    }
    if (node.dataset.previewLimitation === "table") return "Pasted table";
    if (node.dataset.previewLimitation) return `${node.dataset.previewLimitation} content`;
    return "Preview limitation";
  };

  const updatePreviewSupportLegend = () => {
    if (!previewSupportLegend || !canvas) return;
    const counts = { supported: 0, "browser-local": 0, limitation: 0 };
    const unshown = [];
    canvas.querySelectorAll("[data-preview-support]").forEach((node) => {
      const support = node.dataset.previewSupport;
      if (!(support in counts)) return;
      counts[support] += 1;
      if (support !== "supported") unshown.push({ support, label: previewSupportIdentity(node) });
    });
    const seen = new Map();
    unshown.forEach((item) => {
      const next = (seen.get(item.label) || 0) + 1;
      seen.set(item.label, next);
      item.label = next === 1 ? item.label : `${item.label} ${next}`;
    });
    const hidden = previewBuildState() === "never_built" || unshown.length === 0;
    previewSupportLegend.hidden = hidden;
    if (hidden) return;
    if (previewSupportSummary) {
      const noun = unshown.length === 1 ? "thing" : "things";
      previewSupportSummary.textContent = `${unshown.length} ${noun} this preview cannot show`;
    }
    if (previewSupportCounts) {
      const explanations = {
        supported: "shown with an approved Help Center form",
        "browser-local": "rendered from Minimus Folio's own proposed composition, not an approved Help Center form",
        limitation: "kept in the draft, but Preview cannot show an approved Help Center form",
      };
      previewSupportCounts.replaceChildren(...Object.entries(counts).map(([support, count]) => {
        const item = document.createElement("li");
        item.dataset.previewSupportCount = support;
        item.dataset.count = String(count);
        item.textContent = `${support} · ${count} · ${explanations[support]}`;
        return item;
      }));
    }
    if (previewSupportItems) {
      previewSupportItems.replaceChildren(...unshown.map((entry) => {
        const item = document.createElement("li");
        item.dataset.previewSupportItem = entry.support;
        item.textContent = `${entry.label} · ${entry.support}`;
        return item;
      }));
    }
  };

  const updatePreviewStaleness = () => {
    const state = previewBuildState();
    const previewButton = document.querySelector('[data-surface="preview"]');
    if (previewButton) {
      previewButton.dataset.previewState = state;
      previewButton.setAttribute("aria-label", state === "stale" ? "Preview (stale)" : "Preview");
    }
    if (pageFrame) pageFrame.dataset.previewState = state;
    if (previewStaleMark) previewStaleMark.hidden = state !== "stale";
    if (previewEmpty) previewEmpty.hidden = currentSurface !== "preview" || state !== "never_built";
    if (mappingIcon) {
      const attention = state === "stale";
      mappingIcon.textContent = attention ? "!" : "✓";
      mappingIcon.dataset.mark = attention ? "attention" : "success";
    }
    if (mappingReceipt && currentSurface === "preview") {
      if (state === "never_built") {
        mappingReceipt.hidden = true;
      } else if (state === "stale") {
        mappingReceipt.hidden = false;
        mappingReceipt.dataset.previewState = "stale";
        if (mappingTitle) mappingTitle.textContent = "Preview is stale";
        if (mappingSummary) mappingSummary.textContent = "Refresh preview to update this rendering.";
      } else {
        // The guided path already says what Preview shows, and this covers its button on a phone.
        mappingReceipt.hidden = Boolean(demoPath && !demoPath.hidden);
        mappingReceipt.dataset.previewState = "current";
        if (mappingTitle) mappingTitle.textContent = "Preview updated";
        if (mappingSummary) mappingSummary.textContent = lastPreviewStats || "Article preview is current.";
      }
    } else if (mappingReceipt && currentSurface !== "preview") {
      mappingReceipt.hidden = true;
    }
    updatePreviewSupportLegend();
  };

  const writerCommentContext = () => {
    if (!writerEditor || currentSurface !== "write") return null;
    const { from, to, empty } = writerEditor.state.selection;
    if (empty || from === to) return null;
    const quote = writerEditor.state.doc.textBetween(from, to, " ").replace(/\s+/gu, " ").trim();
    if (!quote) return null;
    let location = "Opening answer";
    writerEditor.state.doc.nodesBetween(0, from, (node) => {
      if (node.type.name !== "heading") return;
      const text = node.textContent.trim();
      if (text) location = text.slice(0, 160);
    });
    return { quote: quote.slice(0, 240), location };
  };

  const updateWriterToolbar = () => {
    if (!writerEditor || !writerToolbar) return;
    const style = writerEditor.isActive("heading", { level: 2 })
      ? "heading-2"
      : writerEditor.isActive("heading", { level: 3 })
        ? "heading-3"
        : "paragraph";
    if (writerStyle) writerStyle.value = style;
    const activeCommands = {
      bold: writerEditor.isActive("bold"),
      italic: writerEditor.isActive("italic"),
      underline: writerEditor.isActive("underline"),
      link: writerEditor.isActive("link"),
      "bullet-list": writerEditor.isActive("bulletList"),
      "ordered-list": writerEditor.isActive("orderedList"),
    };
    writerToolbar.querySelectorAll("[data-writer-command]").forEach((button) => {
      const command = button.dataset.writerCommand;
      if (!(command in activeCommands)) return;
      const active = Boolean(activeCommands[command]);
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const commentButton = writerToolbar.querySelector('[data-writer-command="comment"]');
    if (commentButton) {
      const available = Boolean(writerCommentContext());
      commentButton.disabled = !available;
      commentButton.title = available
        ? "Comment on the selected words"
        : "Select words in the article before adding a comment.";
    }
  };

  const currentWriterHeadingIndex = () => {
    const selectionFrom = writerEditor.state.selection.from;
    let headingIndex = 0;
    let currentIndex = -1;
    writerEditor.state.doc.descendants((node, pos) => {
      if (node.type.name !== "heading" || (node.attrs.level !== 2 && node.attrs.level !== 3)) return;
      if (pos <= selectionFrom) currentIndex = headingIndex;
      headingIndex += 1;
    });
    return currentIndex;
  };

  const markWriterOutlineSelection = () => {
    if (!writerOutlineLinks || !writerEditor) return;
    const buttons = writerOutlineLinks.querySelectorAll("[data-writer-heading-index]");
    if (!buttons.length) return;
    const currentIndex = currentWriterHeadingIndex();
    buttons.forEach((button, index) => {
      const current = index === currentIndex;
      button.dataset.state = current ? "current" : "idle";
      if (current) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
  };

  const updateWriterStats = () => {
    if (!writerStats || !writerEditor) return;
    const stats = writerDocumentStats(writerEditor);
    const insertables = stats.assets + stats.patterns + stats.managed;
    writerStats.textContent = `${stats.words.toLocaleString()} words · ${stats.headings} headings · ${insertables} typed insertables`;
    const emptyPrompt = document.querySelector("[data-writer-empty-prompt]");
    if (emptyPrompt) {
      const bodyEmpty = stats.words === 0 && stats.headings === 0 && stats.assets === 0
        && stats.patterns === 0 && stats.managed === 0 && stats.tables === 0;
      emptyPrompt.hidden = !bodyEmpty;
      emptyPrompt.dataset.state = bodyEmpty ? "empty" : "filled";
    }
    if (!writerOutlineLinks) return;
    writerOutlineLinks.replaceChildren();
    const headings = [...writerMount.querySelectorAll(".ProseMirror h2, .ProseMirror h3")];
    if (!headings.length) {
      const empty = document.createElement("p");
      empty.className = "writer-outline__empty";
      empty.dataset.state = "empty";
      empty.textContent = "No sections yet.";
      writerOutlineLinks.append(empty);
      return;
    }
    const currentIndex = currentWriterHeadingIndex();
    headings.forEach((heading, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.writerHeadingIndex = String(index);
      button.dataset.level = heading.tagName === "H3" ? "3" : "2";
      button.dataset.state = index === currentIndex ? "current" : "idle";
      if (index === currentIndex) button.setAttribute("aria-current", "true");
      button.textContent = heading.textContent.trim() || "Untitled section";
      writerOutlineLinks.append(button);
    });
  };

  const mountWriter = (content) => {
    cancelHealthCheck();
    const normalizedContent = typeof content === "object" && content !== null
      ? backfillWriterDefinitionReceipts(content)
      : content;
    if (writerEditor && typeof normalizedContent === "object" && normalizedContent !== null) {
      writerEditor.schema.nodeFromJSON(normalizedContent).check();
    }
    writerEditor?.destroy();
    writerMount.replaceChildren();
    writerUpdateSuppressed = true;
    try {
      writerEditor = createWriterEditor({
        element: writerMount,
        content: normalizedContent || "<p></p>",
        assetById,
        onUpdate: () => {
          if (writerUpdateSuppressed) return;
          noteContentEdit();
          markDraft();
          updateWriterToolbar();
          updateWriterStats();
          updateIssues();
          scheduleAutoSave();
          updateHistoryButtons();
          updatePreviewStaleness();
        },
        onSelectionUpdate: () => {
          updateWriterToolbar();
          markWriterOutlineSelection();
          updateHistoryButtons();
          syncSharedSectionFromSelection();
        },
        onProtectedAttempt: () => showToast("This managed element is protected. Keep writing around it or copy a note about the change."),
        onPatternStructureAttempt: () => showToast("This section pattern is editor-owned. You can edit its text and images."),
        onNormalizedPaste: () => showToast("Formatting removed on paste"),
        onLocalImageDrop: (event, editor) => handleLocalImageDrop(event, editor),
        allowPatternStructureEditing: false,
      });
    } finally {
      writerUpdateSuppressed = false;
    }
    writerMount.minimusFolioWriter = {
      json: () => writerDocumentJSON(),
      undoDepth: () => undoDepth(writerEditor.state),
      insertContent: (value) => writerEditor.chain().focus().insertContent(value).run(),
    };
    updateWriterToolbar();
    updateWriterStats();
    return writerEditor;
  };

  const currentHTML = () => canvas.innerHTML;
  const workflowJSON = () => JSON.stringify(workflow);

  const markDraft = () => {
    if (workflow.reviewStatus !== "ready" && !workflow.readyMarkedAt) return;
    workflow.reviewStatus = "draft";
    workflow.readyMarkedAt = null;
    noteWorkflowEdit();
    updateReviewUI();
  };

  const updateSaveClock = () => {
    const savedDraftExists = writerHasSavedDraft || hasSavedDraft || hasSavedTitle;
    const summary = readDraftSummary(draftSummaryStorage);
    const summaryDocumentId = summary?.document_id || { existing: "existing", template: "new", blank: "scratch" }[summary?.start_kind];
    const savedAt = savedDraftExists ? savedTimes.get(currentDocumentId) || (summaryDocumentId === currentDocumentId ? summary?.saved_at : null) : null;
    const known = savedAt && Number.isFinite(Date.parse(savedAt));
    const shortTime = known ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(savedAt)) : null;
    const fullTime = known ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(new Date(savedAt)) : null;
    document.querySelectorAll("[data-last-saved]").forEach((node) => {
      if (!known) {
        node.hidden = true;
        node.textContent = "";
        node.removeAttribute("title");
        node.removeAttribute("datetime");
        return;
      }
      const value = node.closest("[data-review-dialog]") ? fullTime : shortTime;
      node.hidden = false;
      node.textContent = `Last saved: ${value}`;
      node.title = `Last saved in this browser: ${fullTime} (${savedAt})`;
      node.dateTime = savedAt;
    });
  };

  const updateSaveState = () => {
    updateSaveClock();
    const isWriter = Boolean(writerEditor);
    const workflowMatches = isWriter
      ? workflowGeneration === savedWorkflowGeneration
      : workflowJSON() === savedWorkflowJSON;
    const currentMatchesSaved = isWriter
      ? contentGeneration === savedContentGeneration
      : currentHTML() === savedHTML && currentTitle === savedTitle;
    const currentMatchesInitial = isWriter
      ? contentGeneration === initialContentGeneration
      : currentHTML() === initialHTML && currentTitle === initialTitle;
    const workflowMatchesInitial = isWriter
      ? workflowGeneration === initialWorkflowGeneration
      : workflowJSON() === initialWorkflowJSON;
    const savedDraftExists = (isWriter ? writerHasSavedDraft : hasSavedDraft) || hasSavedTitle;
    if (savedDraftExists && currentMatchesSaved && workflowMatches) {
      saveState.textContent = "Saved in this browser";
      saveState.dataset.mobileLabel = "Saved";
      saveState.dataset.state = "saved";
    } else if (!savedDraftExists && currentMatchesInitial && workflowMatchesInitial) {
      saveState.textContent = "Not saved";
      saveState.dataset.mobileLabel = "Not saved";
      saveState.dataset.state = "clean";
    } else {
      saveState.textContent = "Unsaved changes";
      saveState.dataset.mobileLabel = "Unsaved";
      saveState.dataset.state = "dirty";
    }
    syncDraftCardStatus(currentDocumentId, saveState.textContent);
    // Wait for the save, so the step does not change in the middle of a correction.
    if (saveState.dataset.state !== "dirty") updateDemoPath();
  };

  // The guided path covers the starter guide only. This browser remembers how far it got.
  const demoPath = document.querySelector("[data-demo-path]");
  const demoPathSeen = { compared: false, previewed: false, published: false };
  let demoPathDismissed = false;
  try {
    const stored = JSON.parse(draftSummaryStorage?.getItem(DEMO_PATH_KEY) || "{}");
    for (const milestone of Object.keys(demoPathSeen)) demoPathSeen[milestone] = stored?.[milestone] === true;
    demoPathDismissed = stored?.dismissed === true;
  } catch {
    // The steps start over when their progress cannot be read.
  }
  const saveDemoPath = () => {
    try {
      draftSummaryStorage?.setItem(DEMO_PATH_KEY, JSON.stringify({ ...demoPathSeen, dismissed: demoPathDismissed }));
    } catch {
      // The steps still work for this visit.
    }
  };
  const demoPathSteps = {
    fix: ["Step 1 of 4 · Fix the mistake.", "The first sentence says drafts save when you close the page. They save as you type. Correct it.", "Show me the mistake"],
    compare: ["Step 2 of 4 · See what changed.", "Your edit is saved. Compare it with the article you started from.", "See what changed"],
    preview: ["Step 3 of 4 · Read it as a customer.", "Preview shows the article the way a reader sees it.", "Preview the article"],
    publish: ["Step 4 of 4 · See a finished help center.", "Folio publishes articles like this one as a searchable site. Your own edit stays in this browser.", ""],
    done: ["That’s Folio.", "You fixed an article, checked the change, and saw where it goes.", "Write my own article"],
  };
  const demoPathStep = () => {
    if (!writerEditor || writerEditor.state.doc.textContent.includes(PRACTICE_MISTAKE)) return "fix";
    if (!demoPathSeen.compared) return "compare";
    if (!demoPathSeen.previewed) return "preview";
    return demoPathSeen.published ? "done" : "publish";
  };
  const updateDemoPath = () => {
    if (!demoPath) return;
    demoPath.hidden = demoPathDismissed || currentDocumentId !== "existing";
    const step = demoPathStep();
    if (demoPath.dataset.step === step) return;
    const focused = demoPath.contains(document.activeElement) ? document.activeElement : null;
    demoPath.dataset.step = step;
    const [title, text, label] = demoPathSteps[step];
    demoPath.querySelector("[data-demo-path-title]").textContent = title;
    demoPath.querySelector("[data-demo-path-text]").textContent = text;
    const next = demoPath.querySelector("[data-demo-path-next]");
    next.textContent = label;
    next.hidden = !label;
    const link = demoPath.querySelector("[data-demo-path-link]");
    link.href = appRoute("/help/save-a-draft/");
    link.hidden = step !== "publish";
    demoPath.querySelector("[data-demo-path-home]").hidden = step !== "done";
    demoPath.querySelector("[data-demo-path-reset]").hidden = step !== "done";
    // The pressed control may have just been hidden. Keep the keyboard on the next one.
    if (focused?.hidden) (next.hidden ? link : next).focus({ preventScroll: true });
  };
  const markDemoPath = (milestone) => {
    if (currentDocumentId !== "existing" || demoPathStep() === "fix") return;
    demoPathSeen[milestone] = true;
    saveDemoPath();
    updateDemoPath();
  };
  const selectPracticeMistake = () => {
    if (currentSurface !== "write") showSurface("write");
    let from = null;
    writerEditor.state.doc.descendants((node, position) => {
      const index = node.isText && from === null ? node.text.indexOf(PRACTICE_MISTAKE) : -1;
      if (index >= 0) from = position + index;
    });
    if (from === null) return;
    writerEditor.chain().focus().setTextSelection({ from, to: from + PRACTICE_MISTAKE.length }).scrollIntoView().run();
  };
  const runDemoPathStep = () => {
    const step = demoPathStep();
    if (step === "fix") selectPracticeMistake();
    if (step === "compare") openReviewDestination("revision-compare", () => showRevisionCompare());
    if (step === "compare") markDemoPath("compared");
    if (step === "preview") setSurface("preview");
    if (step === "done") void createNewCustomDraft();
  };
  demoPath?.querySelector("[data-demo-path-link]").addEventListener("click", () => markDemoPath("published"));

  const setSavingState = () => {
    saveState.textContent = "Unsaved · saving…";
    saveState.dataset.mobileLabel = "Unsaved";
    saveState.dataset.state = "saving";
    syncDraftCardStatus(currentDocumentId, saveState.textContent);
  };

  const scheduleAutoSave = () => {
    window.clearTimeout(autoSaveTimer);
    setSavingState();
    autoSaveTimer = window.setTimeout(() => saveLocal({ announce: false }), 520);
  };

  const flushAutoSave = () => {
    if (!autoSaveTimer) return;
    window.clearTimeout(autoSaveTimer);
    autoSaveTimer = 0;
    saveLocal({ announce: false });
  };

  const pushHistory = ({ preserveReview = false } = {}) => {
    if (!preserveReview) markDraft();
    updateSaveState();
    scheduleAutoSave();
    updateHistoryButtons();
  };

  const updateHistoryButtons = () => {
    const undo = document.querySelector('[data-action="undo"]');
    const redo = document.querySelector('[data-action="redo"]');
    const canEdit = currentSurface === "write" && Boolean(writerEditor);
    if (undo) undo.disabled = !canEdit || !writerEditor.can().undo();
    if (redo) redo.disabled = !canEdit || !writerEditor.can().redo();
  };

  const clearListAttributes = (element) => {
    element.removeAttribute("data-list-kind");
    element.removeAttribute("data-list-group");
    element.removeAttribute("data-list-level");
    element.removeAttribute("data-list-label");
  };

  const nextListGroup = () => {
    let candidate = "";
    do {
      candidate = `writer-list-${listGroupCounter++}`;
    } while (canvas.querySelector(`[data-list-group="${CSS.escape(candidate)}"]`));
    return candidate;
  };

  const normalizeListItems = () => {
    canvas.querySelectorAll("[data-list-kind]").forEach((element) => {
      if (!element.matches("p") || !["ordered", "unordered"].includes(element.dataset.listKind)) {
        clearListAttributes(element);
      }
    });

    const groupStates = new Map();
    canvas.querySelectorAll("p[data-list-kind]").forEach((item) => {
      if (!item.dataset.listGroup) item.dataset.listGroup = nextListGroup();
      const kind = item.dataset.listKind;
      const groupKey = `${kind}:${item.dataset.listGroup}`;
      const state = groupStates.get(groupKey) || { counters: [0, 0, 0], previousLevel: 0 };
      let level = Math.max(1, Math.min(3, Number.parseInt(item.dataset.listLevel || "1", 10) || 1));
      level = state.previousLevel ? Math.min(level, state.previousLevel + 1) : 1;
      item.dataset.listLevel = String(level);

      state.counters[level - 1] += 1;
      for (let index = level; index < state.counters.length; index += 1) state.counters[index] = 0;
      item.dataset.listLabel = kind === "ordered"
        ? `${state.counters.slice(0, level).join(".")}.`
        : ["•", "◦", "▪"][level - 1];
      state.previousLevel = level;
      groupStates.set(groupKey, state);
    });
  };

  const restoreState = (state) => {
    selectedImage = null;
    hideImageToolbar();
    canvas.innerHTML = state.html;
    workflow = normalizeWorkflow(state.workflow);
    if (typeof state.title === "string") {
      currentTitle = state.title;
      syncTitleChrome({ includeWriter: true });
    }
    normalizeListItems();
    hydrateAssets();
    assignStableAnchors();
    lockPreviewSubtree(canvas);
    updateJumpLinks();
    updateIssues();
    updateReviewUI();
    if (drawerMode === "comments") renderCommentsDrawer();
    if (drawerMode === "activity") renderActivityDrawer();
    updateSaveState();
  };

  const undo = () => {
    if (currentSurface !== "write" || !writerEditor) return;
    if (writerEditor.commands.undo()) showToast("Undid the last writing change.");
    updateHistoryButtons();
    updatePreviewStaleness();
  };

  const redo = () => {
    if (currentSurface !== "write" || !writerEditor) return;
    if (writerEditor.commands.redo()) showToast("Redid the last writing change.");
    updateHistoryButtons();
    updatePreviewStaleness();
  };

  // Another tab saved this draft first. Leave its copy alone, and carry on in this
  // tab as a separate draft. The editor stays mounted, so typing is not interrupted.
  const continueAsSeparateDraft = () => {
    const suffix = " (edited in another tab)";
    const originalId = currentDocumentId;
    const base = normalizeArticleTitle(currentTitle) || "Untitled article";
    const title = base.endsWith(suffix) ? base : `${base.slice(0, 240 - suffix.length)}${suffix}`;
    const created = createCustomDraftEntry(readDraftLibrary(draftSummaryStorage), { title });
    // Two tabs can do this in the same millisecond.
    const entry = { ...created, id: `${created.id}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}` };
    registerCustomDraftConfig(entry);
    try {
      storeArticleProfile(entry.id, readArticleProfile(originalId));
    } catch {
      // The text matters more than the article profile.
    }
    documentStates.delete(originalId);
    savedTimes.delete(originalId);
    forgetUnsavedCopy(originalId);
    currentDocumentId = entry.id;
    titleRenameActive = false;
    titleRenameStart = "";
    revisionBaselineSelection = "checkpoint";
    invalidateRevisionBaselineCache();
    window.history.replaceState(null, "", appRoute(`/?draft=${entry.id}`));
    const selection = window.getSelection();
    const caret = document.activeElement === writerTitle && writerTitle.contains(selection.anchorNode)
      ? selection.anchorOffset : null;
    noteContentEdit();
    updateArticleChrome(entry.id, title);
    if (caret !== null && writerTitle.firstChild) {
      selection.collapse(writerTitle.firstChild, Math.min(caret, base.length));
    }
    updatePreviewStaleness();
    updateReviewUI();
    offerStartedBy();
    return title;
  };

  const saveLocal = ({ announce = false, separate = false } = {}) => {
    window.clearTimeout(autoSaveTimer);
    autoSaveTimer = 0;
    let snapshot = writerEditor ? writerSnapshot() : null;
    const workflowSerialized = workflowJSON();
    let separateTitle = "";
    try {
      const stored = readStoredCopy(currentDocumentId);
      if (snapshot && (separate || changedInAnotherTab(currentDocumentId, stored))) {
        const editedHere = snapshot.serialized !== writerSavedJSON
          || currentTitle !== savedTitle || workflowSerialized !== savedWorkflowJSON;
        if (!separate && !editedHere) {
          savedContentGeneration = contentGeneration;
          savedWorkflowGeneration = workflowGeneration;
          updateSaveState();
          scheduleOtherTabCheck();
          return;
        }
        const sameCopy = stored.writer === snapshot.serialized
          && stored.title === currentTitle && stored.workflow === workflowSerialized;
        if (!copyIsEmpty(stored) && !sameCopy) {
          separateTitle = continueAsSeparateDraft();
          snapshot = writerSnapshot();
        }
      }
    } catch {
      // The save below reports unavailable storage.
    }
    const contentGenerationAtSave = contentGeneration;
    const workflowGenerationAtSave = workflowGeneration;
    let writing = false;
    try {
      if (!demoStorage) throw new Error("Demo storage is unavailable.");
      writing = true;
      if (snapshot) {
        demoStorage.setItem(writerStorageKey(currentDocumentId), snapshot.serialized);
        writerSavedJSON = snapshot.serialized;
        writerHasSavedDraft = true;
      } else {
        const html = currentHTML();
        demoStorage.setItem(storageKey(currentDocumentId), html);
        savedHTML = html;
        hasSavedDraft = true;
      }
      demoStorage.setItem(titleStorageKey(currentDocumentId), currentTitle);
      savedTitle = currentTitle;
      hasSavedTitle = true;
      demoStorage.setItem(workflowStorageKey(currentDocumentId), workflowSerialized);
      savedWorkflowJSON = workflowSerialized;
      rememberStoredCopy(currentDocumentId);
      // Record what this tab wrote, in case another tab has already replaced it.
      if (snapshot) Object.assign(seenCopies.get(currentDocumentId), {
        writer: snapshot.serialized, title: currentTitle, workflow: workflowSerialized,
      });
      forgetUnsavedCopy(currentDocumentId);
      const savedAt = new Date().toISOString();
      savedTimes.set(currentDocumentId, savedAt);
      let droppedOnSave = [];
      if (isCustomDraftId(currentDocumentId)) {
        droppedOnSave = storeCustomDraft({
          id: currentDocumentId,
          title: currentTitle,
          updatedAt: savedAt,
        });
        if (articleConfigs[currentDocumentId]) articleConfigs[currentDocumentId].title = currentTitle;
      } else if (isCenterArticleId(currentDocumentId)) {
        upsertCenterArticle(draftSummaryStorage, {
          id: currentDocumentId,
          title: currentTitle,
          updatedAt: savedAt,
        });
        if (articleConfigs[currentDocumentId]) articleConfigs[currentDocumentId].title = currentTitle;
      }
      if (contentGeneration === contentGenerationAtSave) savedContentGeneration = contentGenerationAtSave;
      if (workflowGeneration === workflowGenerationAtSave) savedWorkflowGeneration = workflowGenerationAtSave;
      updateSaveState();
      captureDocumentState();
      try {
        // Reuse only a completed check for this document; never flush pending health work.
        const health = !healthReportDirty && snapshot && healthPackageMemo?.key?.startsWith(`${currentDocumentId}\n${snapshot.fingerprint}\n`)
          ? articleHealthReport(snapshot) : null;
        const config = articleConfigs[currentDocumentId];
        writeDraftSummary(draftSummaryStorage, createDraftSummary({
          savedAt, title: currentTitle,
          startKind: templateDocument(currentDocumentId) ? "template" : isBlankLikeDocument(currentDocumentId) ? "blank" : "existing",
          ...(isCenterArticleId(currentDocumentId) ? {} : { documentId: currentDocumentId }),
          sourceArticleId: config.articleId, sourceArticlePath: config.canonicalPath,
          health, previewState: previewBuildState(snapshot?.fingerprint), reviewState: workflow.reviewStatus,
          document: snapshot ? snapshot.documentJSON : writerDocumentJSON(),
          patternReceipts: !health || health.status === "unavailable" ? [] : healthPackageMemo?.value?.local_change_receipt?.pattern_instances || [],
        }));
      } catch { removeDraftSummary(draftSummaryStorage); }
      if (separateTitle) {
        if (articlesDialog.open) refreshCustomDraftsUI();
        showToast(`Another tab changed this draft. Your version is now "${separateTitle}" in My drafts.${draftLimitNotice(droppedOnSave)}`);
      } else if (announce) showToast(`Saved in this browser${draftLimitNotice(droppedOnSave)}`);
    } catch (error) {
      // A save that stopped partway is this tab's own change.
      if (writing) rememberStoredCopy(currentDocumentId);
      if (snapshot) {
        keepUnsavedCopy(currentDocumentId, {
          writer: snapshot.serialized, title: currentTitle, workflow: workflowSerialized,
        });
      }
      saveState.textContent = "Unsaved · save unavailable";
      saveState.dataset.mobileLabel = "Save error";
      saveState.dataset.state = "error";
      syncDraftCardStatus(currentDocumentId, saveState.textContent);
      showToast(["QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED"].includes(error?.name)
        ? "This browser's storage is full, so your latest edits are not saved. Download a copy from Review before you close this tab."
        : "Browser-local save is unavailable in this context.");
    }
    updateIssues();
  };

  let otherTabTimer = 0;
  let otherTabMissedSave = false;
  const scheduleOtherTabCheck = () => {
    window.clearTimeout(otherTabTimer);
    // One save writes several keys. Wait for all of them.
    otherTabTimer = window.setTimeout(() => { void showOtherTabCopy(); }, 60);
  };
  // Show what another tab saved, unless this tab has edits. Saving handles those.
  const showOtherTabCopy = async () => {
    window.clearTimeout(otherTabTimer);
    const documentId = currentDocumentId;
    let stored;
    try {
      stored = readStoredCopy(documentId);
    } catch {
      return;
    }
    const missedSave = otherTabMissedSave;
    otherTabMissedSave = false;
    if (!writerEditor || !changedInAnotherTab(documentId, stored)) return;
    if (missedSave && !copyIsEmpty(stored)) {
      saveLocal({ separate: true });
      return;
    }
    if (autoSaveTimer || !["saved", "clean"].includes(saveState.dataset.state)) return;
    if (copyIsEmpty(stored)) {
      rememberStoredCopy(documentId);
      savedTimes.delete(documentId);
      hasSavedDraft = false;
      writerHasSavedDraft = false;
      hasSavedTitle = false;
      updateSaveState();
      captureDocumentState();
      showToast("Another tab deleted or reset this draft. The text here is not saved until you edit it.");
      return;
    }
    // Reloading the editor would drop a half-written comment or section field.
    if (!drawer.hidden || !linkEditor.hidden || titleRenameActive || modalOpen()) return;
    const seen = seenCopies.get(documentId);
    const generation = contentGeneration;
    const changes = workflowGeneration;
    const surface = currentSurface;
    const scroll = window.scrollY;
    savedTimes.delete(documentId);
    let editedMeanwhile = false;
    await switchDocument(documentId, {
      hydrateWriter: true,
      forceFreshState: true,
      closeArticles: false,
      cancelled: () => {
        editedMeanwhile = currentDocumentId !== documentId
          || contentGeneration !== generation || workflowGeneration !== changes;
        if (editedMeanwhile) {
          seenCopies.set(documentId, seen);
          documentStates.delete(documentId);
        }
        return editedMeanwhile;
      },
    });
    if (editedMeanwhile) return;
    if (surface === "preview") {
      refreshPreview();
      showSurface("preview");
    }
    window.scrollTo(0, scroll);
    showToast("Another tab saved this draft. Showing the latest copy.");
  };
  // A draft kept in memory can be older than the copy another tab saved.
  const dropOutdatedState = (documentId) => {
    const state = documentStates.get(documentId);
    if (!state || documentId === currentDocumentId) return;
    const unedited = [state.savedContentGeneration, state.initialContentGeneration].includes(state.contentGeneration)
      && [state.savedWorkflowGeneration, state.initialWorkflowGeneration].includes(state.workflowGeneration);
    try {
      const stored = readStoredCopy(documentId);
      if (unedited && !copyIsEmpty(stored) && changedInAnotherTab(documentId, stored)) {
        documentStates.delete(documentId);
        savedTimes.delete(documentId);
      }
    } catch {
      // Keep the copy in memory when storage cannot be read.
    }
  };
  window.addEventListener("storage", (event) => {
    try {
      const kind = Object.entries({
        writer: writerStorageKey(currentDocumentId),
        title: titleStorageKey(currentDocumentId),
        workflow: workflowStorageKey(currentDocumentId),
      }).find(([, key]) => key === event.key)?.[0];
      const seen = seenCopies.get(currentDocumentId);
      if (kind && seen && readStoredCopy(currentDocumentId)[kind] !== seen[kind]) {
        // Two tabs can save at the same moment. The other tab then replaced a copy it never saw.
        const expected = otherTabValues.has(event.key) ? otherTabValues.get(event.key) : seen[kind];
        if (event.newValue !== null && event.oldValue !== expected) otherTabMissedSave = true;
        otherTabValues.set(event.key, event.newValue);
      }
    } catch {
      return;
    }
    scheduleOtherTabCheck();
  });
  window.addEventListener("focus", scheduleOtherTabCheck);
  window.addEventListener("pageshow", scheduleOtherTabCheck);

  const resetLocal = () => {
    if (!window.confirm("Discard edits and the checkpoint for this draft?")) return;
    forgetUnsavedCopy(currentDocumentId);
    const resetFromArticlesDialog = articlesDialog.open;
    try {
      const stored = readStoredCopy(currentDocumentId);
      if (!copyIsEmpty(stored) && changedInAnotherTab(currentDocumentId, stored)) {
        showToast("Another tab saved this draft, so it was not reset. Check the latest copy first.");
        scheduleOtherTabCheck();
        return;
      }
    } catch {
      // The reset still restores the in-memory fixture.
    }
    removeDraftSummary(draftSummaryStorage);
    savedTimes.delete(currentDocumentId);
    window.clearTimeout(autoSaveTimer);
    autoSaveTimer = 0;
    try {
      demoStorage?.removeItem(storageKey(currentDocumentId));
      demoStorage?.removeItem(workflowStorageKey(currentDocumentId));
      demoStorage?.removeItem(writerStorageKey(currentDocumentId));
      demoStorage?.removeItem(titleStorageKey(currentDocumentId));
      demoStorage?.removeItem(revisionCheckpointStorageKey(currentDocumentId));
      rememberStoredCopy(currentDocumentId);
    } catch {
      // The reset still restores the in-memory fixture.
    }
    revisionBaselineSelection = isBlankLikeDocument(currentDocumentId) ? "checkpoint" : "baseline";
    invalidateRevisionBaselineCache(currentDocumentId);
    hasSavedDraft = false;
    writerHasSavedDraft = false;
    hasSavedTitle = false;
    currentTitle = initialTitle;
    savedTitle = initialTitle;
    savedHTML = initialHTML;
    writerSavedJSON = writerInitialJSON;
    workflow = defaultWorkflow(currentDocumentId);
    savedWorkflowJSON = initialWorkflowJSON;
    restoreState({ html: initialHTML, workflow, title: initialTitle });
    if (writerInitialJSON) mountWriter(JSON.parse(writerInitialJSON));

    lastMappedReviewHTML = "";
    lastPreviewFingerprint = "";
    lastPreviewStats = "";
    lastPreviewTitle = "";
    previewBuilt = false;
    previewContentGeneration = 0;
    adoptDraftGenerations({ contentSaved: false, workflowSaved: false });
    updateWriterStats();
    updateIssues();
    updateSaveState();
    updatePreviewStaleness();
    updateHistoryButtons();
    if (resetFromArticlesDialog) refreshCustomDraftsUI();
    if (resetFromArticlesDialog && articlesResetConfirmation) {
      if (articlesResetSaveState) articlesResetSaveState.textContent = `Current save state: ${saveState.textContent}.`;
      articlesResetConfirmation.hidden = false;
    }
    if (currentDocumentId === "existing") {
      Object.keys(demoPathSeen).forEach((milestone) => { demoPathSeen[milestone] = false; });
      demoPathDismissed = false;
      saveDemoPath();
      updateDemoPath();
    }
    showToast("Draft reset");
  };

  const hydrateAssets = () => {
    canvas.querySelectorAll("[data-image-block]").forEach((figure) => {
      const asset = assetById(figure.dataset.assetId);
      const image = figure.querySelector("[data-asset-image]");
      const caption = figure.querySelector("figcaption");
      if (!asset || !image || !caption) return;
      image.src = asset.src;
      if (!figure.hasAttribute("data-local-staged-image")) image.alt = asset.alt;
      const assetCaption = image.alt
        ? `${asset.title} · asset-owned alt text`
        : `${asset.title} · missing asset alt text`;
      const appendCaption = (kind, text) => {
        const line = document.createElement("span");
        line.dataset.previewCaption = kind;
        line.textContent = text;
        caption.append(line);
      };
      caption.replaceChildren();
      appendCaption("asset", assetCaption);
      figure.dataset.missingAlt = image.alt ? "false" : "true";
      if (!figure.dataset.imageWidth) figure.dataset.imageWidth = "50";
      if (!figure.dataset.crop) figure.dataset.crop = "original";
      if (!figure.dataset.focal) figure.dataset.focal = "center";
      const hasUnrenderedLayout = figure.classList.contains("is-wrap-left")
        || figure.classList.contains("is-wrap-right");
      figure.dataset.previewSupport = hasUnrenderedLayout ? "limitation" : "supported";
      if (hasUnrenderedLayout) {
        figure.dataset.previewLayoutNote = "";
        appendCaption(
          "approximation",
          "Preview approximation · At publication, nearby text will wrap beside this image. Preview keeps the image placement but cannot show the final text flow.",
        );
      } else {
        delete figure.dataset.previewLayoutNote;
      }
      if (!figure.querySelector("[data-resize-handle]")) {
        const handle = document.createElement("button");
        handle.type = "button";
        handle.className = "image-resize-handle";
        handle.dataset.resizeHandle = "";
        handle.setAttribute("aria-label", "Resize image. Use left and right arrow keys or drag.");
        handle.title = "Drag to resize · arrow keys snap between sizes";
        figure.append(handle);
      }
    });
  };

  const slug = (value) =>
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `section-${headingCounter++}`;

  const assignStableAnchors = () => {
    canvas.querySelectorAll("h2, h3").forEach((heading) => {
      if (!heading.dataset.stableAnchor) {
        const candidate = slug(heading.textContent || "section");
        let anchor = candidate;
        while (canvas.querySelector(`[data-stable-anchor="${CSS.escape(anchor)}"]`)) {
          anchor = `${candidate}-${headingCounter++}`;
        }
        heading.dataset.stableAnchor = anchor;
      }
      heading.id = heading.dataset.stableAnchor;
      if (!heading.dataset.jumpInclude) heading.dataset.jumpInclude = "true";
    });
  };

  const headings = () => [...canvas.querySelectorAll("h2[data-stable-anchor], h3[data-stable-anchor]")];

  const updateJumpLinks = () => {
    assignStableAnchors();
    jumpLinks.replaceChildren();
    headings().forEach((heading) => {
      if (heading.dataset.jumpInclude === "false") return;
      const link = document.createElement("a");
      link.href = `#${heading.dataset.stableAnchor}`;
      link.dataset.level = heading.tagName === "H3" ? "3" : "2";
      link.textContent = heading.dataset.jumpLabel?.trim() || heading.textContent.trim() || "Untitled section";
      jumpLinks.append(link);
    });
  };

  let healthPackageMemo = null;
  let healthReportMemo = null;
  let healthCheckTimer = 0;
  let healthReportDirty = true;
  let healthCompileKey = null;
  let healthCompileCount = 0;
  let healthMemoHits = 0;
  drawer.dataset.healthCompiles = "0";
  drawer.dataset.healthMemoHits = "0";
  const resetHealthCompileCount = (key) => {
    if (healthCompileKey === key) return;
    healthCompileKey = key;
    healthCompileCount = 0;
    drawer.dataset.healthCompiles = "0";
  };
  const revisionSignalsFrom = (healthSignals, articlePackage) => ({
    baseline_available: healthSignals.baseline_available === true,
    unavailable_reason: healthSignals.unavailable_reason,
    protected_source_drift: healthSignals.protected_source_drift === true,
    protected_source_present: Boolean(articlePackage?.local_change_receipt?.source_blocks_preserved?.length),
  });
  const articleHealthReport = (prepared = null) => {
    if (!writerEditor) return compileArticleHealth({ unavailableReason: "editor_unavailable" });
    try {
      const { documentJSON, fingerprint } = prepared?.documentJSON ? prepared : writerSnapshot();
      const immutableBaseline = readRevisionSnapshot(currentDocumentId, "baseline");
      const immutableBaselineKey = revisionBaselinePackageKey(currentDocumentId, immutableBaseline);
      const healthCountKey = `${currentDocumentId}\n${fingerprint}`;
      const packageKey = `${healthCountKey}\n${immutableBaselineKey}`;
      resetHealthCompileCount(healthCountKey);
      if (healthPackageMemo?.key !== packageKey) {
        healthCompileCount++;
        healthPackageMemo = {
          key: packageKey,
          value: compileCurrentArticlePackage(documentJSON, immutableBaseline),
          revision: null,
          baselineKey: null,
        };
      } else healthMemoHits++;
      const baseline = revisionBaselineSelection === "baseline"
        ? immutableBaseline
        : readRevisionSnapshot(currentDocumentId, revisionBaselineSelection);
      const baselineKey = revisionBaselineSelection === "baseline"
        ? revisionSnapshotIdentity(baseline)
        : JSON.stringify(baseline);
      if (healthPackageMemo.baselineKey !== baselineKey || !healthPackageMemo.revision) {
        const currentDocument = normalizedRevisionDocument(documentJSON);
        healthPackageMemo.baselineKey = baselineKey;
        healthPackageMemo.revision = revisionHealthSignals({
          baseline: baseline.record,
          protectedSourceBaseline: immutableBaseline.record,
          current: currentDocument ? {
            title: currentTitle,
            document: currentDocument,
          } : null,
          generatedFrom: {
            local_document_id: currentDocumentId,
            entry_mode: revisionEntryMode(currentDocumentId),
            prototype_version: FOLIO_PROTOTYPE_VERSION,
          },
          unavailableReason: baseline.reason,
        });
      }
      const revision = healthPackageMemo.revision;
      const signals = {
        previewState: { state: previewBuildState(fingerprint), built_fingerprint: lastPreviewFingerprint, current_fingerprint: fingerprint },
        draftState: { save_state: saveState.dataset.state, has_unsaved_changes: ["dirty", "saving", "error"].includes(saveState.dataset.state), storage_available: Boolean(demoStorage) && saveState.dataset.state !== "error", review_status: workflow.reviewStatus, prototype_version: FOLIO_PROTOTYPE_VERSION },
        revisionSignals: revisionSignalsFrom(revision, healthPackageMemo.value),
      };
      const linkAuthority = linkAuthorityForDocument({
        centerArticle: isCenterArticleId(currentDocumentId),
        catalog: centerFolderContext?.catalog,
        sampleAuthority: ARTICLE_HEALTH_LINK_AUTHORITY,
      });
      const authorityKey = `${linkAuthority.kind}\n${(linkAuthority.navigable_routes || []).join("\n")}\n${(linkAuthority.routes || []).join("\n")}`;
      const articleProfile = readArticleProfile(currentDocumentId);
      const key = `${packageKey}\n${JSON.stringify(signals)}\n${authorityKey}\n${articleProfile?.profile || ""}\n${articleProfile?.confidence || ""}`;
      if (healthReportMemo?.key !== key) healthReportMemo = { key, value: compileArticleHealth({
        articlePackage: healthPackageMemo.value, ...signals, linkAuthority,
        assetIndex: Object.fromEntries(assets.map((asset) => [asset.id, asset])),
        profile: articleProfile?.profile || null,
      }) };
      drawer.dataset.healthCompiles = String(healthCompileCount);
      drawer.dataset.healthMemoHits = String(healthMemoHits);
      return healthReportMemo.value;
    } catch (error) {
      console.warn("Article Health:", error instanceof TypeError ? "TypeError" : "Error");
      const unavailable = compileArticleHealth({ unavailableReason: "compile_failed" });
      healthReportMemo = { key: null, value: unavailable };
      return unavailable;
    }
  };

  const issueDetails = () => articleHealthReport().findings
    .filter((finding) => finding.severity === "blocker")
    .map(({ title, detail }) => ({ title, detail }));

  const cancelHealthCheck = () => {
    window.clearTimeout(healthCheckTimer);
    healthCheckTimer = 0;
  };

  const flushIssues = () => {
    cancelHealthCheck();
    if (!healthReportDirty && healthReportMemo?.value) return articleHealthReport();
    const report = articleHealthReport();
    healthReportDirty = false;
    updateReviewUI(report);
    if (drawerMode === "issues") renderArticleHealth(report);
    return report;
  };

  const updateIssues = () => {
    healthReportDirty = true;
    cancelHealthCheck();
    healthCheckTimer = window.setTimeout(flushIssues, 300);
  };

  const placeFloatingToolbar = (toolbar, rect) => {
    toolbar.hidden = false;
    const width = toolbar.offsetWidth;
    const height = toolbar.offsetHeight;
    const left = Math.min(window.innerWidth - width - 10, Math.max(10, rect.left + rect.width / 2 - width / 2));
    const top = rect.top - height - 10 > 8 ? rect.top - height - 10 : rect.bottom + 10;
    toolbar.style.left = `${left}px`;
    toolbar.style.top = `${Math.max(8, top)}px`;
  };

  const normalizeLinkDestination = (rawValue) => {
    let href = String(rawValue || "").trim();
    if (!href) return { error: "Add a destination or choose Remove." };
    if (/\s/u.test(href)) return { error: "Link destinations cannot contain spaces." };
    if (href.startsWith("//")) return { error: "Use a complete https:// destination." };
    if (href.startsWith("#")) return href.length > 1 ? { href } : { error: "Add the section name after #." };
    if (href.startsWith("/")) return { href };
    if (/^(?:mailto|tel):/iu.test(href)) {
      return href.split(":", 2)[1] ? { href } : { error: "Complete the email address or phone number." };
    }
    if (/^https?:\/\//iu.test(href)) {
      try {
        const parsed = new URL(href);
        return parsed.hostname ? { href: parsed.href } : { error: "Enter a complete web address." };
      } catch {
        return { error: "Enter a complete web address." };
      }
    }
    if (/^[a-z][a-z0-9+.-]*:/iu.test(href)) return { error: "Use https, an internal path, email, or phone destination." };
    if (/^[^/]+\.[^/]+(?:\/.*)?$/u.test(href)) {
      try {
        const parsed = new URL(`https://${href}`);
        return { href: parsed.href };
      } catch {
        return { error: "Enter a complete web address." };
      }
    }
    href = `/${href.replace(/^\.\//u, "")}`;
    return { href };
  };

  const placeLinkEditor = (rect) => {
    if (!linkEditor || !rect) return;
    const width = linkEditor.offsetWidth;
    const height = linkEditor.offsetHeight;
    const left = Math.min(window.innerWidth - width - 10, Math.max(10, rect.left + rect.width / 2 - width / 2));
    const below = rect.bottom + 9;
    const top = below + height <= window.innerHeight - 10
      ? below
      : Math.max(10, rect.top - height - 9);
    linkEditor.style.left = `${left}px`;
    linkEditor.style.top = `${top}px`;
  };

  const restoreLinkContext = (context) => {
    if (!context) return;
    if (context.surface === "write" && writerEditor) {
      writerEditor.chain().focus().setTextSelection({ from: context.from, to: context.to }).run();
    }
  };

  const closeLinkEditor = ({ restore = true } = {}) => {
    if (!linkEditor) return;
    const context = activeLinkContext;
    linkEditor.hidden = true;
    linkEditor.removeAttribute("data-mode");
    linkError.hidden = true;
    linkError.textContent = "";
    linkDestination.removeAttribute("aria-invalid");
    activeLinkContext = null;
    if (restore) restoreLinkContext(context);
  };

  const showLinkError = (message) => {
    linkError.textContent = message;
    linkError.hidden = false;
    linkDestination.setAttribute("aria-invalid", "true");
    linkDestination.focus();
  };

  const showLinkEditor = (context, rect) => {
    if (!linkEditor || !context) return;
    activeLinkContext = context;
    const label = context.selectedText.replace(/\s+/gu, " ").trim();
    linkEditorTitle.textContent = context.existing ? "Edit link" : "Add link";
    linkSelection.textContent = label ? `“${label.slice(0, 90)}${label.length > 90 ? "…" : ""}”` : "Current link";
    linkDestination.value = context.href || "";
    linkError.hidden = true;
    linkError.textContent = "";
    linkDestination.removeAttribute("aria-invalid");
    linkRemove.hidden = !context.existing;
    const normalized = normalizeLinkDestination(context.href || "");
    linkOpen.hidden = !context.existing || !normalized.href;
    if (normalized.href) linkOpen.href = normalized.href;
    else linkOpen.removeAttribute("href");
    linkEditor.dataset.mode = context.existing ? "edit" : "add";
    linkEditor.hidden = false;
    hideImageToolbar();
    window.requestAnimationFrame(() => {
      placeLinkEditor(rect);
      linkDestination.focus();
      linkDestination.select();
    });
  };

  const openWriterLinkEditor = () => {
    if (!writerEditor) return;
    const existing = writerEditor.isActive("link");
    if (existing) writerEditor.chain().focus().extendMarkRange("link").run();
    const { from, to, empty } = writerEditor.state.selection;
    if (empty && !existing) {
      showToast("Select text to add a link.");
      return;
    }
    const href = existing ? String(writerEditor.getAttributes("link").href || "") : "";
    const selectedText = writerEditor.state.doc.textBetween(from, to, " ");
    const start = writerEditor.view.coordsAtPos(from);
    const end = writerEditor.view.coordsAtPos(to);
    const rect = {
      left: Math.min(start.left, end.left),
      right: Math.max(start.right, end.right),
      top: Math.min(start.top, end.top),
      bottom: Math.max(start.bottom, end.bottom),
      width: Math.max(1, Math.max(start.right, end.right) - Math.min(start.left, end.left)),
      height: Math.max(start.bottom, end.bottom) - Math.min(start.top, end.top),
    };
    showLinkEditor({ surface: "write", from, to, href, existing, selectedText }, rect);
  };

  const applyLinkChange = ({ remove = false } = {}) => {
    const context = activeLinkContext;
    if (!context) return;
    const normalized = remove ? { href: "" } : normalizeLinkDestination(linkDestination.value);
    if (!remove && !normalized.href) {
      showLinkError(normalized.error || "Enter a valid destination.");
      return;
    }
    if (context.surface === "write" && writerEditor) {
      const chain = writerEditor.chain().focus().setTextSelection({ from: context.from, to: context.to });
      if (remove) chain.unsetLink().run();
      else chain.setLink({ href: normalized.href }).run();
      closeLinkEditor({ restore: false });
      updateWriterToolbar();
      showToast(remove ? "Link removed" : context.existing ? "Link updated" : "Link added");
    }
  };

  const hideImageToolbar = () => {
    imageToolbar.hidden = true;
    canvas.querySelectorAll("[data-image-block].is-selected").forEach((figure) => figure.classList.remove("is-selected"));
    writerMount.querySelectorAll("[data-image-block].is-selected").forEach((figure) => figure.classList.remove("is-selected"));
    selectedImage = null;
  };

  const selectImage = (figure) => {
    closeLinkEditor({ restore: false });
    canvas.querySelectorAll("[data-image-block].is-selected").forEach((item) => item.classList.remove("is-selected"));
    writerMount.querySelectorAll("[data-image-block].is-selected").forEach((item) => item.classList.remove("is-selected"));
    selectedImageSurface = writerMount.contains(figure) ? "write" : "preview";
    if (selectedImageSurface !== "write") return;
    if (!selectWriterNode(writerEditor, figure, "assetBlock")) return;
    selectedImage = figure;
    figure.classList.add("is-selected");
    imageToolbar.querySelector('[data-image-action="alt"]').hidden = selectedWriterNode(writerEditor)?.attrs?.localStaged !== true;
    const rect = figure.getBoundingClientRect();
    placeFloatingToolbar(imageToolbar, rect);
    imageToolbar.querySelectorAll("button").forEach((button) => button.classList.remove("is-active"));
    const width = figure.dataset.imageWidth || "50";
    const wrap = figure.classList.contains("is-wrap-left") || figure.dataset.wrap === "left"
      ? "left"
      : figure.classList.contains("is-wrap-right") || figure.dataset.wrap === "right"
        ? "right"
        : "none";
    const placement = wrap === "left" ? "wrap-left" : wrap === "right" ? "wrap-right" : width === "100" ? "wide" : "standard";
    const layoutButton = imageToolbar.querySelector('[data-image-action="layout"]');
    const placementLabels = {
      standard: "Inline",
      wide: "Full width",
      "wrap-left": "Image left",
      "wrap-right": "Image right",
    };
    if (layoutButton) {
      layoutButton.textContent = placement === "standard" ? "Layout" : `Layout · ${placementLabels[placement]}`;
      layoutButton.setAttribute("aria-label", `Image layout. Current placement: ${placementLabels[placement]}.`);
      layoutButton.classList.toggle("is-active", placement !== "standard" || width !== "50");
    }
  };

  const imageWidths = [25, 50, 75, 100];
  const nearestImageWidth = (value) => imageWidths.reduce((nearest, candidate) =>
    Math.abs(candidate - value) < Math.abs(nearest - value) ? candidate : nearest, imageWidths[0]);

  const setImageWidth = (figure, requestedWidth) => {
    if (!figure || !writerMount.contains(figure)) return;
    const width = nearestImageWidth(Number(requestedWidth));
    const instanceId = figure.dataset.instanceId;
    if (!selectWriterNode(writerEditor, figure, "assetBlock")) return;
    const selected = selectedWriterNode(writerEditor);
    const wrap = width === 100 ? "none" : selected?.attrs.wrap || "none";
    updateSelectedWriterNode(writerEditor, "assetBlock", { width: String(width), wrap });
    window.requestAnimationFrame(() => {
      const updated = writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`);
      if (updated) selectImage(updated);
    });
  };

  const currentImagePlacement = (figure) => {
    const width = String(figure?.dataset.imageWidth || "50");
    if (figure?.classList.contains("is-wrap-left") || figure?.dataset.wrap === "left") return "wrap-left";
    if (figure?.classList.contains("is-wrap-right") || figure?.dataset.wrap === "right") return "wrap-right";
    return width === "100" ? "wide" : "standard";
  };

  const applyImageLayout = (figure, placement, requestedWidth) => {
    if (!figure || !writerMount.contains(figure)) return;
    const wrap = placement === "wrap-left" ? "left" : placement === "wrap-right" ? "right" : "none";
    const width = placement === "wide"
      ? "100"
      : String((wrap !== "none" && Number(requestedWidth) > 50) ? 50 : nearestImageWidth(Number(requestedWidth)));
    const instanceId = figure.dataset.instanceId;
    selectWriterNode(writerEditor, figure, "assetBlock");
    updateSelectedWriterNode(writerEditor, "assetBlock", { width, wrap });
    closeDrawer();
    window.requestAnimationFrame(() => {
      const updated = writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`);
      if (updated) selectImage(updated);
    });
    showToast("Image layout updated");
  };

  const updateDrawerTriggerState = () => {
    const imageOpen = drawerMode === "assets";
    const patternOpen = ["patterns", "macro-pattern-editor"].includes(drawerMode);
    const relatedLinksOpen = drawerMode === "related-link-finder";
    const imageButton = writerToolbar?.querySelector('[data-action="insert-image"]');
    const patternButton = writerToolbar?.querySelector('[data-action="insert-pattern"]');
    const relatedLinksButton = writerToolbar?.querySelector('[data-action="find-related-links"]');
    imageButton?.setAttribute("aria-expanded", String(imageOpen));
    patternButton?.setAttribute("aria-expanded", String(patternOpen));
    relatedLinksButton?.setAttribute("aria-expanded", String(relatedLinksOpen));
    imageButton?.classList.toggle("is-open", imageOpen);
    patternButton?.classList.toggle("is-open", patternOpen);
    relatedLinksButton?.classList.toggle("is-open", relatedLinksOpen);
  };

  const openDrawer = (eyebrow, title, mode, { initialFocus = null } = {}) => {
    if (mode !== drawerMode) {
      drawerReviewAction = null;
      drawerReviewBack.hidden = true;
    }
    drawerReturnFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    drawerWriterContext = currentSurface === "write" && writerEditor
      ? { document: writerEditor.state.doc, selection: writerEditor.state.selection }
      : null;
    drawerEyebrow.textContent = eyebrow;
    drawerTitle.textContent = title;
    drawerMode = mode;
    drawer.hidden = false;
    updateDrawerTriggerState();
    closeLinkEditor({ restore: false });
    hideImageToolbar();
    window.setTimeout(() => {
      if (!drawer.hidden && drawerMode === mode) {
        if (!initialFocus && drawerBody.contains(document.activeElement)) return;
        if (initialFocus) drawer.scrollTop = 0;
        drawer.querySelector(initialFocus || "button:not([hidden]), input, textarea")?.focus({ preventScroll: Boolean(initialFocus) });
      }
    }, 0);
  };

  const closeDrawer = () => {
    const wasOpen = !drawer.hidden;
    const returnFocus = drawerReturnFocus;
    const writerContext = drawerWriterContext;
    drawer.hidden = true;
    drawerBody.replaceChildren();
    drawerMode = null;
    updateDrawerTriggerState();
    replacingImage = null;
    patternAssetTarget = null;
    resetPatternEditorState?.();
    clearEditorialStandardTargets?.();
    clearInspectedPackage?.();
    drawerReturnFocus = null;
    drawerWriterContext = null;
    drawerReviewAction = null;
    drawerReviewBack.hidden = true;
    updateHistoryButtons();
    if (wasOpen) returnFocus?.focus?.();
    if (wasOpen && writerContext && writerEditor?.state.doc === writerContext.document) {
      writerEditor.view.dispatch(writerEditor.state.tr.setSelection(writerContext.selection));
      if (writerMount.contains(returnFocus)) writerEditor.view.focus();
    }
  };

  const centerCatalogForRelatedLinks = () => {
    const rows = Array.isArray(centerFolderContext?.catalog?.articles)
      ? centerFolderContext.catalog.articles
      : [];
    return {
      articles: rows.map((row) => {
        if (!row || typeof row !== "object") return row;
        const id = typeof row.id === "string" ? row.id : "";
        const title = String(
          row.title
          || (id && pendingCenterArticles.get(id)?.title)
          || (id && articleConfigs[id]?.title)
          || "",
        ).trim();
        return title && title !== row.title ? { ...row, title } : row;
      }),
    };
  };

  const compileCurrentArticlePackage = (documentJSON = undefined, immutableBaseline = undefined) => {
    const config = articleConfigs[currentDocumentId];
    const baseline = immutableBaseline ?? readRevisionSnapshot(currentDocumentId, "baseline");
    return compileArticlePackage({
      documentId: currentDocumentId,
      entryMode: templateDocument(currentDocumentId) ? "template" : currentDocumentId,
      title: currentTitle,
      breadcrumb: config.breadcrumb,
      kicker: config.kicker,
      meta: config.meta,
      editorJSON: documentJSON === undefined ? writerDocumentJSON() : documentJSON,
      source: config.source,
      protectedSourceBaseline: baseline.record,
    });
  };


  const {
    showRelatedLinkFinder,
    insertRelatedLink,
  } = createRelatedLinksDrawer({
    drawerBody,
    openDrawer,
    getDrawerMode: () => drawerMode,
    getWriterEditor: () => writerEditor,
    getDocument: () => writerDocumentJSON(),
    getCurrentArticle: () => {
      const config = articleConfigs[currentDocumentId];
      return {
        id: config.articleId || currentDocumentId,
        path: config.canonicalPath,
        title: currentTitle,
        category: config.category,
      };
    },
    getCurrentDocumentId: () => currentDocumentId,
    getGuides: () => (isCenterArticleId(currentDocumentId) ? [] : guides),
    getBridge: () => relatedLinkBridgeForDocument({
      centerArticle: isCenterArticleId(currentDocumentId),
      catalog: centerCatalogForRelatedLinks(),
      sampleBridge: relatedArticlesBridge,
    }),
    appRoute,
    showToast,
  });

  const {
    clearInspectedPackage,
    showExportPackage,
    downloadArticlePackage,
    prepareImageHandoff,
    downloadLocalReceipt,
    prepareReviewFileControl,
  } = createExportController({
    drawerBody,
    reviewDialog,
    openDrawer,
    showIssuesDrawer: () => showIssuesDrawer(),
    flushIssues: () => flushIssues(),
    articleHealthReport: () => articleHealthReport(),
    assetHealthReport: () => assetHealthReport(),
    revisionComparison: () => revisionComparison(),
    compileCurrentArticlePackage: () => compileCurrentArticlePackage(),
    getDocument: () => writerDocumentJSON(),
    getTitle: () => currentTitle,
    getDocumentId: () => currentDocumentId,
    getArticleConfig: () => articleConfigs[currentDocumentId],
    getAssets: () => assets,
    getAssetCatalog: () => assetCatalog,
    getOpenCommentCount: () => openCommentCount(),
    getWorkflow: () => workflow,
    getArticleProfile: () => {
      const record = readArticleProfile(currentDocumentId);
      return record ? { label: profileLabel(record) } : null;
    },
    getPreviewBuildState: () => previewBuildState(),
    isHealthReportDirty: () => healthReportDirty,
    clipboardWrite: (text) => clipboardWrite(text),
    showToast,
    sourceRevision: __SOURCE_REVISION__,
    catalogDigest: __CATALOG_DIGEST__,
    toolbarPngBase64: __TOOLBAR_PNG__,
  });

  const { showStoryblokExport } = createStoryblokDrawer({
    drawerBody,
    openDrawer,
    getDocument: () => writerDocumentJSON(),
    getTitle: () => currentTitle,
    getDocumentId: () => currentDocumentId,
    getAssets: () => assets,
    downloadBlob,
    importStoryblokJSON: (rawText) => importDraftFromText(rawText, "pasted-storyblok.json"),
    triggerFileImport: () => articlesImportInput?.click(),
    showToast,
  });

  const openCommentCount = () => workflow.comments.filter((comment) => comment.status === "open").length;

  if (reviewDialog?.querySelector("[data-review-ready-note]")) {
    const publishableRow = document.createElement("p");
    publishableRow.className = "review-dialog__ready-note";
    publishableRow.dataset.reviewPublishable = "";
    publishableRow.hidden = true;
    const publishableLabel = document.createElement("label");
    const publishableInput = document.createElement("input");
    publishableInput.type = "checkbox";
    publishableInput.dataset.reviewPublishableInput = "";
    publishableLabel.append(publishableInput, document.createTextNode(" Publishable for the public site"));
    publishableRow.append(
      publishableLabel,
      document.createTextNode(" Saves with the center article and does not mark this draft ready for review."),
    );
    const markCenterPublishable = (checked) => {
      if (!isCenterArticleId(currentDocumentId)) return;
      const record = readArticleProfile(currentDocumentId);
      const allowed = !record || profileAllowsPublish(record.profile, record.confidence);
      notePublishable(currentDocumentId, checked === true && allowed);
      updateReviewUI();
    };
    publishableInput.addEventListener("change", () => {
      markCenterPublishable(publishableInput.checked);
    });
    reviewDialog.querySelector("[data-review-ready-note]").before(publishableRow);
    const profileRow = document.createElement("p");
    profileRow.className = "review-dialog__ready-note";
    profileRow.dataset.articleProfile = "";
    profileRow.hidden = true;
    const profileLabel = document.createElement("span");
    profileLabel.dataset.articleProfileLabel = "";
    const confidence = document.createElement("select");
    confidence.dataset.articleProfileConfidence = "";
    for (const [id, label] of SUPPORT_CONFIDENCE) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = label;
      confidence.append(option);
    }
    confidence.addEventListener("change", () => {
      const current = readArticleProfile(currentDocumentId);
      if (!current) return;
      storeArticleProfile(currentDocumentId, { profile: SUPPORT_PROFILE, confidence: confidence.value });
      if (!profileAllowsPublish(SUPPORT_PROFILE, confidence.value)) notePublishable(currentDocumentId, false);
      updateReviewUI();
    });
    profileRow.append(profileLabel, document.createTextNode(" "), confidence);
    publishableRow.before(profileRow);
    const folderSteps = document.createElement("section");
    folderSteps.className = "review-dialog__group";
    folderSteps.dataset.reviewFolderSteps = "";
    folderSteps.hidden = true;
    const folderTitle = document.createElement("h3");
    folderTitle.textContent = "Share the draft";
    const folderNote = document.createElement("p");
    folderNote.className = "review-dialog__group-note";
    folderNote.textContent = "When Article Health is clear, open the center folder, mark the article publishable, and save it. Another person opens that same folder.";
    const steps = document.createElement("ol");
    steps.className = "review-folder-steps";
    const openItem = document.createElement("li");
    const openCenter = document.createElement("button");
    openCenter.type = "button";
    openCenter.className = "quiet-button";
    openCenter.dataset.reviewOpenCenter = "";
    openCenter.textContent = "Open center folder";
    openCenter.addEventListener("click", () => { void openCenterFolderFromEditor(); });
    openItem.append(openCenter);
    const publishItem = document.createElement("li");
    const publishHint = document.createElement("span");
    publishHint.dataset.reviewPublishHint = "";
    publishHint.textContent = "Publishable for the public site, after this article is open from the center folder.";
    publishItem.append(publishHint, publishableRow);
    const saveItem = document.createElement("li");
    const saveCenter = document.createElement("button");
    saveCenter.type = "button";
    saveCenter.className = "quiet-button";
    saveCenter.dataset.reviewSaveCenter = "";
    saveCenter.textContent = "Save center article";
    saveCenter.addEventListener("click", async () => {
      saveCenter.disabled = true;
      try {
        await saveCenterArticleFromEditor();
      } finally {
        saveCenter.disabled = !isCenterArticleId(currentDocumentId);
      }
    });
    saveItem.append(saveCenter);
    steps.append(openItem, publishItem, saveItem);
    folderSteps.append(folderTitle, folderNote, steps);
    reviewDialog.querySelector("[data-review-ready-note]").before(folderSteps);
  }

  // WebKit drops a click when the pressed text node is replaced before the release, and the health
  // check can run between the two. Change the text inside the node instead.
  const setButtonText = (element, text) => {
    if (element.childNodes.length === 1 && element.firstChild.nodeType === Node.TEXT_NODE) element.firstChild.data = text;
    else element.textContent = text;
  };

  const updateReviewUI = (health = healthReportMemo?.value) => {
    const counted = (count, noun, plural = `${noun}s`) => `${count} ${count === 1 ? noun : plural}`;
    const comments = openCommentCount();
    const truth = projectReviewTruth({ articleHealth: health, openComments: comments });
    const decisions = workflow.activity.filter((entry) => entry.kind === "decision").length;
    reviewButton.dataset.status = workflow.reviewStatus;
    reviewButton.dataset.attention = String(truth.attention_count);
    const reviewName = health ? reviewAttentionLabel(truth) : "Review article · checks pending";
    reviewButton.title = reviewName;
    reviewButton.setAttribute("aria-label", reviewName);
    if (reviewDialog) {
      setButtonText(reviewDialog.querySelector("[data-review-issues]"), !health ? "Checking" : reviewFindingsLabel(truth));
      const secondary = reviewDialog.querySelector("[data-review-health-secondary]");
      setButtonText(secondary, !health ? "Article health is checking this draft." : !truth.health_available ? "Article health unavailable; handoff blocked." : "Blockers, warnings, and suggestions");
      setButtonText(reviewDialog.querySelector("[data-review-comments]"), workflow.suggestion.status === "open"
        ? `${counted(comments, "open comment")} · Example suggestion`
        : counted(comments, "open comment"));
      setButtonText(reviewDialog.querySelector("[data-review-activity]"), counted(workflow.activity.length, "activity entry", "activity entries"));
      const readyTime = workflow.reviewStatus === "ready" && workflow.readyMarkedAt
        ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(workflow.readyMarkedAt))
        : null;
      const readyLine = workflow.reviewStatus === "ready"
        ? `Marked ready at ${readyTime || "time unavailable"} — this clears when you edit again`
        : `Records in this browser that you think the draft is ready for review, with ${counted(comments, "open comment")} and ${counted(decisions, "decision note")}. It sends, assigns and publishes nothing, and clears on the next edit.`;
      reviewDialog.querySelector("[data-review-ready-note]").textContent = readyLine;
      const readyMark = document.querySelector("[data-review-ready-mark]");
      if (readyMark) {
        readyMark.hidden = workflow.reviewStatus !== "ready";
        readyMark.dataset.state = workflow.reviewStatus === "ready" ? "ready" : "draft";
        readyMark.textContent = workflow.reviewStatus === "ready" ? readyLine : "";
      }
      reviewDialog.querySelector("[data-review-save-state]").textContent = saveState.textContent;
      updateSaveClock();
      setButtonText(reviewDialog.querySelector("[data-review-revision-reference]"), revisionReferenceLabel());
      const markReady = reviewDialog.querySelector('[data-action="mark-ready"]');
      const alreadyReady = workflow.reviewStatus === "ready";
      setButtonText(markReady, alreadyReady ? "Marked ready" : "Ready for review");
      markReady.disabled = alreadyReady;
      markReady.dataset.status = alreadyReady ? "ready" : "draft";
      const publishableRow = reviewDialog.querySelector("[data-review-publishable]");
      const profileRecord = readArticleProfile(currentDocumentId);
      const profileRow = reviewDialog.querySelector("[data-article-profile]");
      if (profileRow) {
        profileRow.hidden = !profileRecord;
        const label = profileRow.querySelector("[data-article-profile-label]");
        const confidenceSelect = profileRow.querySelector("[data-article-profile-confidence]");
        const supportProfile = profileRecord?.profile === SUPPORT_PROFILE;
        if (label) label.textContent = profileRecord ? profileLabel(profileRecord) : "";
        if (confidenceSelect) {
          confidenceSelect.hidden = !supportProfile;
          if (supportProfile) confidenceSelect.value = profileRecord.confidence;
        }
      }
      const folderSteps = reviewDialog.querySelector("[data-review-folder-steps]");
      const healthClear = health?.summary?.review_readiness?.gate === "clear";
      if (folderSteps) folderSteps.hidden = !healthClear;
      const saveCenter = reviewDialog.querySelector("[data-review-save-center]");
      if (saveCenter) saveCenter.disabled = !isCenterArticleId(currentDocumentId);
      if (publishableRow) {
        const centerArticle = isCenterArticleId(currentDocumentId);
        const allowed = !profileRecord || profileAllowsPublish(profileRecord.profile, profileRecord.confidence);
        publishableRow.hidden = !centerArticle;
        const publishHint = reviewDialog.querySelector("[data-review-publish-hint]");
        if (publishHint) publishHint.hidden = centerArticle;
        const input = publishableRow.querySelector("[data-review-publishable-input]");
        if (input) {
          input.checked = centerArticle && allowed && notedPublishable(currentDocumentId) === true;
          input.disabled = !allowed;
        }
      }
    }
  };

  const {
    cancelCommentComposer,
    renderCommentsDrawer,
    openCommentsDrawer,
    addComment,
    setCommentStatus,
    applySuggestion,
    renderActivityDrawer,
    openActivityDrawer,
    addActivityDecision,
    copyActivityContext,
  } = createCollaborationDrawers({
    drawerBody,
    openDrawer,
    getDrawerMode: () => drawerMode,
    getWorkflow: () => workflow,
    getOpenCommentCount: () => openCommentCount(),
    getWriterEditor: () => writerEditor,
    getWriterCommentContext: () => writerCommentContext(),
    nextCommentId: () => `comment-${commentCounter++}`,
    noteWorkflowEdit: () => noteWorkflowEdit(),
    recordActivity: (entry) => recordActivity(entry),
    pushHistory: (opts) => pushHistory(opts),
    updateReviewUI: () => updateReviewUI(),
    flushIssues: () => flushIssues(),
    getArticleDisplayTitle: () => normalizeArticleTitle(currentTitle) || articleConfigs[currentDocumentId].titlePlaceholder,
    clipboardWrite: (text) => clipboardWrite(text),
    showToast,
  });

  const restoreReviewReturn = (action) => {
    if (!action) return;
    drawerReviewAction = action;
    drawerReviewBack.hidden = false;
    drawerReturnFocus = reviewButton;
  };

  const {
    clearEditorialStandardTargets,
    getKeyTakeawaysTarget,
    clearKeyTakeawaysTarget,
    writerContentInsertPosition,
    renderArticleHealth,
    showIssuesDrawer,
    returnToWritingStandards,
    applyQuestionHeading,
    offerQuestionHeading,
    offerKeyTakeaways,
    renderRevisionCompare,
    showRevisionCompare,
  } = createReviewDrawers({
    drawerBody,
    reviewDialog,
    reviewButton,
    writerTitle,
    openDrawer,
    closeDrawer,
    getWriterEditor: () => writerEditor,
    getCurrentSurface: () => currentSurface,
    setSurface: (surface, opts) => setSurface(surface, opts),
    getCurrentDocumentId: () => currentDocumentId,
    isTitleRenameActive: () => titleRenameActive,
    toggleTitleRename: () => toggleTitleRename(),
    getDrawerReviewAction: () => drawerReviewAction,
    restoreReviewReturn,
    getDrawerReturnFocus: () => drawerReturnFocus,
    setDrawerReturnFocus: (node) => { drawerReturnFocus = node; },
    articleHealthReport: () => articleHealthReport(),
    invalidateHealthReport: () => {
      healthPackageMemo = null;
      healthReportDirty = true;
    },
    flushIssues: () => flushIssues(),
    updateIssues: () => updateIssues(),
    showPatternEditor: (...args) => showPatternEditor(...args),
    readRevisionSnapshot: (docId, selection) => readRevisionSnapshot(docId, selection),
    revisionComparison: (selection) => revisionComparison(selection),
    revisionReferenceLabel: (selection) => revisionReferenceLabel(selection),
    getRevisionBaselineSelection: () => revisionBaselineSelection,
    setRevisionBaselineSelection: (value) => { revisionBaselineSelection = value; },
    showToast,
  });

  const openReviewDialog = () => {
    flushAutoSave();
    updateIssues();
    updateReviewUI();
    reviewDialog.showModal();
    void prepareReviewFileControl();
    reviewButton.setAttribute("aria-expanded", "true");
  };

  const openReviewDestination = (action, open) => {
    const fromReview = reviewDialog.open;
    if (fromReview) {
      reviewDialog.close();
      reviewButton.setAttribute("aria-expanded", "false");
    }
    open();
    if (fromReview) {
      drawerReviewAction = action;
      drawerReviewBack.hidden = false;
      drawerReturnFocus = reviewButton;
    }
  };

  const markReadyLocally = () => {
    const health = flushIssues();
    if (health.status === "unavailable" || health.summary.review_readiness.gate !== "clear") {
      openReviewDestination("mark-ready", showIssuesDrawer);
      showToast(health.status === "unavailable" ? "Draft not marked ready: Article health could not run." : `Draft not marked ready: ${health.summary.blocker} blocker${health.summary.blocker === 1 ? "" : "s"} must be fixed.`);
      return;
    }
    if (workflow.reviewStatus === "ready") {
      reviewDialog.close();
      showToast("This draft is already ready for review");
      return;
    }
    noteWorkflowEdit();
    workflow.reviewStatus = "ready";
    workflow.readyMarkedAt = new Date().toISOString();
    recordActivity({
      kind: "status",
      title: "Marked ready for review",
      body: `${openCommentCount()} open comments · ${workflow.activity.filter((entry) => entry.kind === "decision").length} decision notes`,
    });
    pushHistory({ preserveReview: true });
    reviewDialog.close();
    updateReviewUI();
    showToast("Ready for review");
  };

  const readDraftDocumentForDuplicate = (sourceId) => {
    if (sourceId === currentDocumentId) {
      return {
        title: currentTitle,
        document: persistableWriterDocumentJSON(writerDocumentJSON()),
      };
    }
    dropOutdatedState(sourceId);
    const cached = documentStates.get(sourceId);
    if (cached?.writerContent) {
      return {
        title: cached.title || articleConfigs[sourceId]?.title || "",
        document: persistableWriterDocumentJSON(cached.writerContent),
      };
    }
    const unsaved = readUnsavedCopy(sourceId);
    if (unsaved) {
      try {
        return { title: unsaved.title, document: persistableWriterDocumentJSON(JSON.parse(unsaved.writer)) };
      } catch {
        // Use the stored copy.
      }
    }
    let storedDoc = null;
    let storedTitle = articleConfigs[sourceId]?.title || "";
    try {
      const rawDoc = demoStorage?.getItem(writerStorageKey(sourceId));
      if (rawDoc) storedDoc = readStoredWriterDocument(sourceId, rawDoc);
      const rawTitle = demoStorage?.getItem(titleStorageKey(sourceId));
      if (rawTitle !== null && rawTitle !== undefined) storedTitle = rawTitle;
    } catch {
      storedDoc = null;
    }
    return {
      title: storedTitle,
      document: storedDoc ? persistableWriterDocumentJSON(storedDoc) : null,
    };
  };

  const storeCustomDraft = (entry) => {
    const { dropped = [] } = upsertCustomDraftEntry(draftSummaryStorage, entry, demoStorage, {
      keepIds: [currentDocumentId],
    });
    for (const item of dropped) {
      delete articleConfigs[item.id];
      documentStates.delete(item.id);
      savedTimes.delete(item.id);
    }
    if (dropped.length) refreshCustomDraftsUI();
    return dropped;
  };

  const createNewCustomDraft = async ({ title = "", documentJSON = null, announce = true, profile = null } = {}) => {
    const entry = createCustomDraftEntry(readDraftLibrary(draftSummaryStorage), { title });
    registerCustomDraftConfig(entry);
    const dropped = storeCustomDraft(entry);
    await switchDocument(entry.id, { hydrateWriter: true, forceFreshState: true });
    if (profile?.profile === SUPPORT_PROFILE || profile?.profile === REFERENCE_PROFILE) storeArticleProfile(entry.id, profile);
    if (title) {
      currentTitle = entry.title;
      writerTitle.textContent = currentTitle;
      articleTitle.textContent = currentTitle;
      updateArticleChrome(entry.id, currentTitle);
    }
    if (documentJSON) {
      const hydrated = await hydrateLocalWriterDocument(documentJSON);
      mountWriter(hydrated);
      noteContentEdit();
    }
    invalidateRevisionBaselineCache(entry.id);
    markDraft();
    updateWriterToolbar();
    updateWriterStats();
    updatePreviewStaleness();
    updateIssues();
    saveLocal({ announce: false });
    captureDocumentState();
    if (articlesDialog?.open) articlesDialog.close();
    if (announce) {
      const created = entry.title ? `Created draft "${entry.title}".` : "Created a new blank draft.";
      showToast(`${created}${draftLimitNotice(dropped)}`);
    }
    return { id: entry.id, dropped };
  };

  const duplicateDraft = async (sourceId = currentDocumentId) => {
    const source = readDraftDocumentForDuplicate(sourceId);
    const baseTitle = String(source.title || "").trim() || "Untitled article";
    const copyTitle = `${baseTitle} (copy)`.slice(0, 240);
    const { dropped } = await createNewCustomDraft({
      title: copyTitle,
      documentJSON: source.document,
      announce: false,
      profile: readArticleProfile(sourceId),
    });
    showToast(`Duplicated "${baseTitle}" into a new draft.${draftLimitNotice(dropped)}`);
  };

  const hasWrittenContent = (node) => Boolean(node?.text?.trim())
    || Boolean(node?.type && !["doc", "paragraph", "text", "hardBreak"].includes(node.type))
    || (node?.content || []).some(hasWrittenContent);
  // Blank article and each template keep one draft of their own, outside the stored list.
  const STARTER_DRAFT_IDS = ["scratch", ...TEMPLATE_DOCUMENT_IDS];
  const differsFromTemplate = (id, title, content) => {
    if (title !== articleConfigs[id].title) return true;
    const original = readRevisionSnapshot(id, "baseline").record?.document;
    // Without the original there is nothing to compare with, so show the draft.
    return !original || contentFingerprint(normalizedRevisionDocument(content)) !== contentFingerprint(original);
  };
  const starterDraftEntry = (id) => {
    if (!hasStoredDraftFor(id) && !failedSaves.has(id)) return null;
    const { title, document: content } = readDraftDocumentForDuplicate(id);
    if (!content) return null;
    const written = templateDocument(id) ? differsFromTemplate(id, title, content) : title.trim() || hasWrittenContent(content);
    if (!written) return null;
    const summary = readDraftSummary(draftSummaryStorage);
    const updatedAt = savedTimes.get(id) || (summary?.document_id === id ? summary.saved_at : "");
    return { id, title, updatedAt, canAddToCenter: false };
  };
  const deleteStarterDraft = async (id) => {
    const label = starterDraftEntry(id)?.title.trim() || "Untitled article";
    if (!window.confirm(`Delete saved draft "${label}" from this browser?`)) return;
    for (const kind of DEMO_STORAGE_KINDS) demoStorage?.removeItem(demoStorageKey(id, kind));
    forgetUnsavedCopy(id);
    if (currentDocumentId === id) {
      await switchDocument("existing", { hydrateWriter: true, closeArticles: false });
    }
    // Leaving the draft keeps a copy in memory, so forget it afterwards.
    documentStates.delete(id);
    savedTimes.delete(id);
    invalidateRevisionBaselineCache(id);
    refreshCustomDraftsUI();
    showToast(`Deleted "${label}".`);
  };
  const labelStarterCard = (id, entry) => {
    const button = document.querySelector(id === "scratch"
      ? '[data-action="create-from-scratch"]'
      : `[data-action="create-from-template"][data-document-id="${id}"]`);
    const note = button?.closest("article")?.querySelector(".entry-card__meta span:last-child");
    if (!note) return;
    button.dataset.startLabel ??= button.textContent;
    note.dataset.startLabel ??= note.textContent;
    button.textContent = entry ? "Continue writing" : button.dataset.startLabel;
    note.textContent = entry ? entry.title.trim() || "Untitled article" : note.dataset.startLabel;
  };

  const deleteCustomDraft = async (id) => {
    if (STARTER_DRAFT_IDS.includes(id)) {
      await deleteStarterDraft(id);
      return;
    }
    if (!isCustomDraftId(id)) return;
    const label = articleConfigs[id]?.title || "Untitled article";
    if (!window.confirm(`Delete saved draft "${label}" from this browser?`)) return;
    deleteCustomDraftEntry(draftSummaryStorage, demoStorage, id);
    forgetUnsavedCopy(id);
    demoStorage?.removeItem(profileStorageKey(id));
    delete articleConfigs[id];
    documentStates.delete(id);
    savedTimes.delete(id);
    if (currentDocumentId === id) {
      await switchDocument("existing", { hydrateWriter: true, closeArticles: false });
    }
    refreshCustomDraftsUI();
    showToast(`Deleted "${label}".`);
  };

  const refreshCustomDraftsUI = () => {
    const drafts = readDraftLibrary(draftSummaryStorage);
    drafts.forEach((entry) => {
      if (!articleConfigs[entry.id]) registerCustomDraftConfig(entry);
    });
    // A new draft that did not fit is not in the stored list. Show it, so it can be opened again.
    const listed = new Set(drafts.map((entry) => entry.id));
    const now = new Date().toISOString();
    for (const id of failedSaves) {
      if (!isCustomDraftId(id) || listed.has(id) || !articleConfigs[id]) continue;
      const title = id === currentDocumentId ? currentTitle
        : readUnsavedCopy(id)?.title ?? documentStates.get(id)?.title ?? articleConfigs[id].title;
      drafts.unshift({ id, title, createdAt: now, updatedAt: now });
    }
    for (const id of STARTER_DRAFT_IDS) {
      const entry = starterDraftEntry(id);
      labelStarterCard(id, entry);
      if (!entry) continue;
      const time = Date.parse(entry.updatedAt) || 0;
      const later = drafts.findIndex((draft) => (Date.parse(draft.updatedAt) || 0) <= time);
      drafts.splice(later < 0 ? drafts.length : later, 0, entry);
    }
    renderCustomDraftsSection({
      container: customDraftsContainer,
      drafts: drafts.map((entry) => (failedSaves.has(entry.id) ? { ...entry, unsaved: true } : entry)),
      currentDocumentId,
      onOpen: (id) => switchDocument(id, { hydrateWriter: true }),
      onDuplicate: (id) => { void duplicateDraft(id); },
      onDelete: (id) => { void deleteCustomDraft(id); },
      onAddToCenter: (id) => { void addScratchDraftToCenterFromLibrary(id); },
    });
  };

  const openArticlesDialog = () => {
    flushAutoSave();
    updateSaveState();
    captureDocumentState();
    refreshCustomDraftsUI();
    if (articlesResetConfirmation) articlesResetConfirmation.hidden = true;
    if (articlesImportFeedback) {
      articlesImportFeedback.hidden = true;
      articlesImportFeedback.textContent = "";
    }
    articlesDialog.showModal();
  };

  const hasStoredDraftFor = (documentId) => {
    if (documentId === currentDocumentId && (hasSavedDraft || writerHasSavedDraft || hasSavedTitle)) return true;
    const cached = documentStates.get(documentId);
    if (cached && (cached.hasSavedDraft || cached.writerHasSavedDraft || cached.hasSavedTitle)) return true;
    if (!demoStorage) return false;
    try {
      return Boolean(
        demoStorage.getItem(writerStorageKey(documentId))
        || demoStorage.getItem(storageKey(documentId))
        || demoStorage.getItem(titleStorageKey(documentId)) !== null,
      );
    } catch {
      return false;
    }
  };

  const showImportError = (message) => {
    if (articlesImportFeedback) {
      articlesImportFeedback.textContent = message;
      articlesImportFeedback.hidden = false;
    }
    showToast(message);
  };

  const importDraftFromText = async (rawText, filename = "draft.json") => {
    const parsed = parseImportedDraftFile(rawText, {
      filename,
      storyblokMapping: readStoryblokMapping(),
    });
    if (!parsed.ok) {
      showImportError(parsed.error);
      return { ok: false, error: parsed.error };
    }
    if (writerEditor) {
      try {
        writerEditor.schema.nodeFromJSON(backfillWriterDefinitionReceipts(parsed.document)).check();
      } catch (error) {
        const message = `This draft uses content not supported by Writer (${error?.message || "invalid document schema"}).`;
        showImportError(message);
        return { ok: false, error: message };
      }
    }
    const placementInput = {
      parsed,
      filename,
      storage: draftSummaryStorage,
      demoStorage,
      hasStoredDraft: (id) => hasStoredDraftFor(id),
      labelFor: (id) => articleConfigs[id]?.title || "Blank article",
      keepIds: [currentDocumentId],
    };
    let placed = placeImportedDraft({ ...placementInput, confirmed: false });
    if (!placed.ok) {
      showImportError(placed.error);
      return { ok: false, error: placed.error };
    }
    if (placed.needsConfirm && !window.confirm(placed.confirmMessage)) {
      return { ok: false, cancelled: true };
    }
    if (!placed.committed) {
      placed = placeImportedDraft({ ...placementInput, confirmed: true });
      if (!placed.ok) {
        showImportError(placed.error);
        return { ok: false, error: placed.error };
      }
    }
    if (placed.placement === "center") registerCenterArticleConfig(placed.entry);
    if (placed.placement === "scratch" && placed.entry) {
      registerCustomDraftConfig(placed.entry);
      for (const item of placed.dropped || []) {
        delete articleConfigs[item.id];
        documentStates.delete(item.id);
        savedTimes.delete(item.id);
      }
      if (placed.dropped?.length) refreshCustomDraftsUI();
    }
    const targetDocumentId = placed.documentId;
    parsed.droppedDraftNotice = draftLimitNotice(placed.dropped || []);
    await switchDocument(targetDocumentId, {
      hydrateWriter: true,
      forceFreshState: placed.placement !== "starter",
    });
    if (parsed.title) {
      currentTitle = parsed.title;
      writerTitle.textContent = currentTitle;
      articleTitle.textContent = currentTitle;
      updateArticleChrome(targetDocumentId, currentTitle);
    }
    const hydratedImportedDoc = await hydrateLocalWriterDocument(parsed.document);
    mountWriter(hydratedImportedDoc);
    if (parsed.reviewNotes) {
      workflow = normalizeWorkflow(browserWorkflowFromReviewImport(parsed, workflow));
      commentCounter = workflow.comments.reduce((highest, comment) => {
        const match = String(comment.id || "").match(/^comment-(\d+)$/u);
        return match ? Math.max(highest, Number(match[1]) + 1) : highest;
      }, 1);
      activityCounter = workflow.activity.reduce((highest, entry) => {
        const match = String(entry.id || "").match(/^activity-(\d+)$/u);
        return match ? Math.max(highest, Number(match[1]) + 1) : highest;
      }, 1);
      noteWorkflowEdit();
    }
    noteContentEdit();
    invalidateRevisionBaselineCache(targetDocumentId);
    markDraft();
    if (isCenterArticleId(targetDocumentId) && Object.hasOwn(parsed, "publishable")) {
      notePublishable(targetDocumentId, parsed.publishable);
    }
    updateReviewUI();
    updateWriterToolbar();
    updateWriterStats();
    updatePreviewStaleness();
    updateIssues();
    pushHistory();
    saveLocal({ announce: false });
    captureDocumentState();
    closeDrawer();
    if (articlesDialog?.open) articlesDialog.close();
    const importedNotice = parsed.sourceFormat === "storyblok-story"
      ? `Imported Storyblok story "${parsed.title || filename}" into My drafts.`
      : parsed.sourceFormat === "storyblok-richtext"
        ? `Imported Storyblok Richtext "${filename}" into My drafts.`
        : parsed.sourceFormat === "markdown"
          ? `Imported Markdown "${parsed.title || filename}" into My drafts.`
          : `Imported "${parsed.title || filename}" into this browser.`;
    showToast(`${importedNotice}${parsed.droppedDraftNotice || ""}`);
    offerStartedBy();
    return { ok: true, documentId: targetDocumentId };
  };

  const importDraftFromFile = async (file) => {
    if (!file) return;
    if (file.size > IMPORTED_DRAFT_MAX_BYTES) {
      showImportError("This file is larger than 2 MB and cannot be imported.");
      return;
    }
    let rawText = "";
    try {
      rawText = await file.text();
    } catch {
      showImportError("Could not read that file in this browser.");
      return;
    }
    await importDraftFromText(rawText, file.name);
  };

  articlesImportInput?.addEventListener("change", () => {
    const file = articlesImportInput.files?.[0];
    articlesImportInput.value = "";
    if (file) void importDraftFromFile(file);
  });

  const centerArticlesSection = document.createElement("section");
  centerArticlesSection.className = "my-drafts";
  centerArticlesSection.dataset.centerArticlesSection = "";
  centerArticlesSection.hidden = true;
  const centerArticlesHeading = document.createElement("h3");
  centerArticlesHeading.textContent = "Help center";
  const centerArticlesList = document.createElement("div");
  centerArticlesList.dataset.centerArticles = "";
  centerArticlesSection.append(centerArticlesHeading, centerArticlesList);
  document.querySelector("[data-custom-drafts-section]")?.after(centerArticlesSection);
  const pendingCenterArticles = new Map();
  // The browser copy of each article when it last matched the folder. Writer fills in default
  // attributes, so comparing the two files directly would report edits nobody made.
  const matchedCenterCopies = new Map();
  const centerImageStore = { get: (hash) => getWriterLocalImageBytes(hash) };
  const centerFolderInput = document.createElement("input");
  centerFolderInput.type = "file";
  centerFolderInput.hidden = true;
  centerFolderInput.multiple = true;
  centerFolderInput.webkitdirectory = true;
  const centerReviewCheckInput = document.createElement("input");
  centerReviewCheckInput.type = "file";
  centerReviewCheckInput.hidden = true;
  centerReviewCheckInput.accept = ".json,application/json";
  const centerCatalogCheckInput = document.createElement("input");
  centerCatalogCheckInput.type = "file";
  centerCatalogCheckInput.hidden = true;
  centerCatalogCheckInput.accept = ".json,application/json";

  const centerSkipText = (item) => {
    const reason = {
      "id-mismatch": "id does not match its review file",
      "missing-review-file": "no review file",
      "duplicate-path": "same path as another row",
      "review-not-in-catalog": "review file is not in the catalog",
      "unreadable-review": "review file could not be read",
    }[item.reason] || item.reason;
    return `${item.id} (${reason})`;
  };

  const browserCenterCopy = (id) => {
    if (!isCenterArticleId(id)) return null;
    if (id === currentDocumentId && writerEditor) {
      const document = writerDocumentJSON();
      if (!document) return null;
      return {
        id,
        title: currentTitle,
        document: persistableWriterDocumentJSON(document),
        notes: { comments: workflow.comments, activity: workflow.activity },
        publishable: notedPublishable(id),
      };
    }
    try {
      const serialized = demoStorage?.getItem(writerStorageKey(id));
      if (!serialized) return null;
      const workflowText = demoStorage?.getItem(workflowStorageKey(id));
      return {
        id,
        title: demoStorage?.getItem(titleStorageKey(id)) || "",
        document: JSON.parse(serialized),
        notes: workflowText ? JSON.parse(workflowText) : null,
        publishable: notedPublishable(id),
      };
    } catch {
      return null;
    }
  };

  const notePublishable = (id, publishable) => {
    if (publishable === true || publishable === false) centerPublishableMarks.set(id, publishable);
    else centerPublishableMarks.delete(id);
    const previous = centerFolderSessions.get(id);
    if (!previous) return;
    centerFolderSessions.set(id, { ...previous, publishable });
  };
  const notedPublishable = (id, session = centerFolderSessions.get(id)) => (
    centerPublishableMarks.has(id) ? centerPublishableMarks.get(id) : session?.publishable
  );

  const rememberCenterSession = (article) => {
    const previous = centerFolderSessions.get(article.id) || {};
    const publishable = Object.hasOwn(article, "publishable") ? article.publishable : previous.publishable;
    notePublishable(article.id, publishable);
    centerFolderSessions.set(article.id, {
      reviewHash: article.reviewHash || previous.reviewHash,
      catalogRowHash: article.catalogRowHash || previous.catalogRowHash,
      catalogRow: article.catalogRow || previous.catalogRow,
      metadata: article.metadata || previous.metadata,
      publishable,
    });
    if (!centerFolderContext?.articles || !article.id) return;
    const records = centerFolderContext.articles;
    const index = records.findIndex((row) => row.id === article.id);
    const stored = index === -1 ? null : records[index];
    const next = {
      id: article.id,
      title: article.title || stored?.title || article.id,
      path: article.catalogRow?.path || stored?.path || "",
      category: article.catalogRow?.category || stored?.category || "",
      publishable: article.publishable === true || article.publishable === false
        ? article.publishable === true
        : stored?.publishable === true,
    };
    if (index === -1) records.push(next);
    else records[index] = next;
  };

  const applyCenterArticle = async (article) => {
    if (!article?.id || !isCenterArticleId(article.id)) {
      showToast("That center article was not loaded.");
      return false;
    }
    const folder = centerFolderContext;
    if (article.document && writerEditor) {
      try {
        writerEditor.schema.nodeFromJSON(backfillWriterDefinitionReceipts(article.document)).check();
      } catch (error) {
        showImportError(`This center article uses content not supported by Writer (${error?.message || "invalid document"}).`);
        return false;
      }
    }
    upsertCenterArticle(draftSummaryStorage, {
      id: article.id,
      title: article.title || "",
      updatedAt: article.catalogRow?.updated || new Date().toISOString(),
    });
    registerCenterArticleConfig({ id: article.id, title: article.title || "" });
    const config = articleConfigs[article.id];
    if (config && article.catalogRow) {
      config.canonicalPath = article.catalogRow.path || "";
      config.category = article.catalogRow.category || "";
    }
    for (const image of article.images || []) {
      if (!image?.bytes) continue;
      try {
        const existing = await getWriterLocalImageBytes(image.contentHash);
        if (!existing?.bytes) {
          await putWriterLocalImageBytes({
            contentHash: image.contentHash,
            filename: image.filename || "image",
            contentType: image.contentType || "application/octet-stream",
            byteLength: image.bytes.byteLength || image.bytes.length || 0,
            bytes: image.bytes,
          });
        }
      } catch {
        showToast("A center image could not be stored in this browser.");
      }
    }
    await switchDocument(article.id, { hydrateWriter: true, forceFreshState: true });
    if (article.title) {
      currentTitle = article.title;
      writerTitle.textContent = currentTitle;
      articleTitle.textContent = currentTitle;
      updateArticleChrome(article.id, currentTitle);
    }
    if (article.document) mountWriter(await hydrateLocalWriterDocument(article.document));
    storeArticleProfile(article.id, article.metadata?.profile === SUPPORT_PROFILE ? {
      profile: SUPPORT_PROFILE,
      confidence: article.metadata.confidence,
    } : article.metadata?.profile === REFERENCE_PROFILE ? { profile: REFERENCE_PROFILE } : null);
    if (article.notes) {
      workflow = normalizeWorkflow(browserWorkflowFromReviewImport({ reviewNotes: article.notes }, workflow));
      commentCounter = workflow.comments.reduce((highest, comment) => {
        const match = String(comment.id || "").match(/^comment-(\d+)$/u);
        return match ? Math.max(highest, Number(match[1]) + 1) : highest;
      }, 1);
      activityCounter = workflow.activity.reduce((highest, entry) => {
        const match = String(entry.id || "").match(/^activity-(\d+)$/u);
        return match ? Math.max(highest, Number(match[1]) + 1) : highest;
      }, 1);
      noteWorkflowEdit();
      updateReviewUI();
    }
    noteContentEdit();
    invalidateRevisionBaselineCache(article.id);
    markDraft();
    updateWriterToolbar();
    updateWriterStats();
    updatePreviewStaleness();
    updateIssues();
    pushHistory();
    saveLocal({ announce: false });
    captureDocumentState();
    closeDrawer();
    if (folder === centerFolderContext) rememberCenterSession(article);
    updateReviewUI();
    if (articlesDialog?.open) articlesDialog.close();
    return true;
  };

  const labelCenterChoice = (button, article) => {
    const label = article.title || article.id;
    const fromInbox = article.metadata?.inbox_source?.file;
    button.textContent = article.needsConfirm
      ? `${label} (folder differs)`
      : (fromInbox ? `${label} · Inbox` : label);
  };
  const updateCenterChoice = (article) => {
    if (!pendingCenterArticles.has(article.id)) return;
    pendingCenterArticles.set(article.id, article);
    const button = centerArticlesList.querySelector(`[data-center-choice="${CSS.escape(article.id)}"]`);
    if (button) labelCenterChoice(button, article);
  };

  const renderCenterChoices = (articles) => {
    centerArticlesList.replaceChildren();
    pendingCenterArticles.clear();
    centerArticlesSection.hidden = articles.length === 0;
    for (const article of articles) {
      pendingCenterArticles.set(article.id, article);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "quiet-button";
      button.dataset.centerChoice = article.id;
      labelCenterChoice(button, article);
      const fromInbox = article.metadata?.inbox_source?.file;
      if (fromInbox) button.dataset.inboxArticle = article.id;
      button.addEventListener("click", () => { void acceptPendingCenterArticle(article.id); });
      centerArticlesList.append(button);
    }
  };

  const acceptPendingCenterArticle = async (id) => {
    const folder = centerFolderContext;
    if (!folder || !pendingCenterArticles.has(id)) return;
    flushAutoSave();
    const browserCopy = browserCenterCopy(id);
    const read = await readCenterArticle({
      filesystem: folder.themeFilesystem,
      id,
      browserCopy,
      imageStore: centerImageStore,
    });
    if (folder !== centerFolderContext) return;
    if (!read.ok) {
      showImportError(read.error);
      return;
    }
    const { article } = read;
    if (browserCopy && matchedCenterCopies.get(id) === reviewFingerprint(browserCopy)) article.needsConfirm = false;
    updateCenterChoice(article);
    const choice = article.needsConfirm
      ? (window.confirm(article.confirmMessage) ? "load-folder" : "keep-browser")
      : undefined;
    if (choice === "keep-browser") {
      const resolved = resolveCenterOpen({ article, browserCopy, choice });
      const applied = await applyCenterArticle({
        ...resolved,
        reviewHash: article.reviewHash,
        catalogRowHash: article.catalogRowHash,
        catalogRow: article.catalogRow,
        images: article.images,
        metadata: article.metadata,
        publishable: notedPublishable(id),
      });
      if (!applied) return;
      showToast("Kept the browser copy.");
      return;
    }
    if (article.document && writerEditor) {
      try {
        writerEditor.schema.nodeFromJSON(backfillWriterDefinitionReceipts(article.document)).check();
      } catch (error) {
        showImportError(`This center article uses content not supported by Writer (${error?.message || "invalid document"}).`);
        return;
      }
    }
    const resolved = resolveCenterOpen({
      article,
      browserCopy,
      choice,
      storage: draftSummaryStorage,
    });
    if (resolved.applied !== "folder") {
      showToast("Kept the browser copy.");
      return;
    }
    const applied = await applyCenterArticle({ ...article, ...resolved });
    if (!applied) return;
    matchedCenterCopies.set(id, reviewFingerprint(browserCenterCopy(id)));
    updateCenterChoice({ ...article, needsConfirm: false });
    const skipped = articlesImportFeedback && !articlesImportFeedback.hidden ? ` ${articlesImportFeedback.textContent}` : "";
    showToast(`Opened ${resolved.title || id} from the ${centerFolderContext?.folderName || "center"} folder.${skipped}`);
  };

  const browserCopiesForCenter = () => {
    const copies = {};
    const ids = new Set(readCenterLibrary(draftSummaryStorage).map((entry) => entry.id));
    if (isCenterArticleId(currentDocumentId)) ids.add(currentDocumentId);
    for (const id of ids) {
      const copy = browserCenterCopy(id);
      if (copy) copies[id] = copy;
    }
    return copies;
  };

  let centerThemeEpoch = 0;
  const centerThemeSection = articlesDialog?.querySelector("[data-center-theme]");
  const centerThemeField = (name) => centerThemeSection?.querySelector(`[data-center-theme-${name}]`);
  const paintCenterThemeSwatches = () => {
    for (const name of ["background", "text", "link"]) {
      const input = centerThemeField(name);
      const swatch = centerThemeSection?.querySelector(`[data-center-theme-swatch="${name}"]`);
      if (!input || !swatch) continue;
      const value = input.value.trim();
      swatch.style.background = /^#[0-9A-Fa-f]{6}$/u.test(value) ? value : "transparent";
    }
  };
  const showCenterTheme = (values, notes, writable, canApply = true) => {
    if (!centerThemeSection) return;
    centerThemeSection.hidden = false;
    for (const name of ["background", "text", "link", "font", "layout", "logo"]) {
      const field = centerThemeField(name);
      if (field) field.value = values[name] ?? "";
    }
    paintCenterThemeSwatches();
    const logoState = centerThemeSection.querySelector("[data-center-theme-logo-state]");
    if (logoState) logoState.textContent = values.logo ? "Logo set" : "No logo";
    const save = centerThemeSection.querySelector("[data-action='save-center-theme']");
    if (save) save.textContent = writable && canApply ? "Save theme" : "Download theme.json";
    const note = centerThemeSection.querySelector("[data-center-theme-note]");
    if (note) {
      note.textContent = !canApply
        ? "This theme.json cannot be replaced. Download the original file, repair it, then save again."
        : writable
          ? "Saved as theme.json beside the catalog. Republish to update the public page."
          : "This folder is read-only. Download theme.json and place it beside catalog.json. Republish to update the public page.";
    }
    const status = centerThemeSection.querySelector("[data-center-theme-status]");
    if (status) {
      status.hidden = !notes?.length;
      status.textContent = (notes || []).join(" ");
    }
  };
  const refreshCenterThemeForm = async (filesystem) => {
    if (!centerThemeSection) return;
    if (!filesystem) {
      centerThemeSection.hidden = true;
      return;
    }
    const folder = centerFolderContext;
    const { theme, baseline } = await readCenterThemeSnapshot(filesystem);
    if (folder !== centerFolderContext) return;
    showCenterTheme(theme.values, theme.notes, centerThemeWritable(filesystem), theme.canApply !== false);
    if (folder) {
      folder.layout = theme.values.layout;
      folder.themeCanApply = theme.canApply !== false;
      folder.themeOriginalBytes = theme.originalBytes || null;
      folder.themeLogo = theme.values.logo || "";
      folder.themeVersion = theme.values.version === 2 ? 2 : 1;
      folder.themeShowName = theme.values.showName !== false;
      folder.themeDarkLogo = theme.values.darkLogo || "";
      folder.themeIcon = theme.values.icon || "";
      folder.formBaseline = baseline;
    }
    applyWriterPreviewLayout();
  };
  const centerThemeFields = () => ({
    background: centerThemeField("background")?.value,
    text: centerThemeField("text")?.value,
    link: centerThemeField("link")?.value,
    font: centerThemeField("font")?.value,
    layout: centerThemeField("layout")?.value,
    logo: centerThemeField("logo")?.value,
    showName: centerFolderContext?.themeShowName !== false,
    darkLogo: centerFolderContext?.themeDarkLogo || "",
    icon: centerFolderContext?.themeIcon || "",
    version: centerFolderContext?.themeVersion === 2 ? 2 : 1,
  });
  const sameCenterThemeFields = (left, right) => ["background", "text", "link", "font", "layout", "logo", "darkLogo", "icon"].every((name) => String(left?.[name] ?? "") === String(right?.[name] ?? ""))
    && (left?.showName !== false) === (right?.showName !== false);
  const setCenterThemeStatus = (message) => {
    const status = centerThemeSection?.querySelector("[data-center-theme-status]");
    if (!status) return;
    status.hidden = !message;
    status.textContent = message || "";
  };
  articlesDialog?.addEventListener("close", () => { centerThemeEpoch += 1; });
  if (centerThemeSection) {
    centerThemeSection.addEventListener("input", paintCenterThemeSwatches);
    centerThemeSection.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
    });
    centerThemeSection.querySelector("[data-action='choose-center-theme-logo']")?.addEventListener("click", async () => {
      const folder = centerFolderContext;
      if (!folder?.themeFilesystem) return;
      const fields = centerThemeFields();
      await openSiteDesign({ pending: { fields, baseline: folder.formBaseline || { state: "unreadable", bytes: null, digest: null }, focusLogo: true } });
    });
    const saveTheme = centerThemeSection.querySelector("[data-action='save-center-theme']");
    saveTheme?.addEventListener("click", async () => {
      const folder = centerFolderContext;
      const themeFilesystem = folder?.themeFilesystem;
      if (!themeFilesystem || !saveTheme) return;
      const fields = centerThemeFields();
      const epoch = centerThemeEpoch;
      const sessionOpen = () => epoch === centerThemeEpoch && folder === centerFolderContext && articlesDialog?.open && !centerThemeSection.hidden;
      saveTheme.disabled = true;
      try {
        if (folder.themeCanApply === false) {
          const original = folder.themeOriginalBytes;
          if (original) downloadBlob(new Blob([original], { type: "application/json" }), "theme.json");
          setCenterThemeStatus("Downloaded the original theme.json. Repair it, then save again. This copy is not ready to install.");
          return;
        }
        if (!centerThemeWritable(themeFilesystem)) {
          const imageHashes = await listCenterImageHashes(themeFilesystem);
          if (!sessionOpen()) return;
          const logo = String(fields.logo || "").trim().toLowerCase();
          const checkRole = async (hash, kept, label, icon = false) => {
            if (!hash) return true;
            const found = await readCenterLogo(themeFilesystem, hash);
            if (!sessionOpen()) return false;
            if (!found.image || found.image.problem) {
              setCenterThemeStatus(`This image cannot be used as a ${label}. ${found.image?.problem || `The ${label} file in the center folder could not be checked.`} ${label === "logo" ? "Choose another logo or remove it." : "Choose another image or remove it."} Nothing was downloaded.`);
              return false;
            }
            const keep = label === "logo" && hash === String(kept || "").trim().toLowerCase();
            const decoded = await verifyLogoDecodes(found.image.bytes, { strict: label === "logo" ? !keep : true });
            if (!sessionOpen()) return false;
            if (!decoded.ok) {
              setCenterThemeStatus(`This image cannot be used as a ${label}. ${decoded.reason} ${label === "logo" ? "Choose another logo or remove it." : "Choose another image or remove it."} Nothing was downloaded.`);
              return false;
            }
            if (icon && (decoded.format !== "png" || decoded.width !== decoded.height)) {
              setCenterThemeStatus("The favicon must be a square PNG image. Choose another image or remove it. Nothing was downloaded.");
              return false;
            }
            return true;
          };
          if (!await checkRole(logo, folder.themeLogo, "logo")) return;
          if (!await checkRole(String(fields.darkLogo || "").trim().toLowerCase(), folder.themeDarkLogo, "dark logo")) return;
          if (!await checkRole(String(fields.icon || "").trim().toLowerCase(), folder.themeIcon, "icon", true)) return;
          if (!sameCenterThemeFields(fields, centerThemeFields())) {
            setCenterThemeStatus("The Published page settings changed while the logo was checked. Download again to use the current settings. Nothing was downloaded.");
            return;
          }
          const compiled = compileCenterTheme({
            ...fields,
            version: folder.themeVersion === 2 ? 2 : 1,
            showName: folder.themeShowName !== false,
            darkLogo: folder.themeDarkLogo || "",
            icon: folder.themeIcon || "",
            imageHashes,
          });
          if (!sessionOpen() || !sameCenterThemeFields(fields, centerThemeFields())) {
            if (sessionOpen()) setCenterThemeStatus("The Published page settings changed while the logo was checked. Download again to use the current settings. Nothing was downloaded.");
            return;
          }
          downloadBlob(new Blob([compiled.bytes], { type: "application/json" }), "theme.json");
          showCenterTheme(compiled.theme, compiled.notes, false);
          setCenterThemeStatus("Downloaded theme.json. The center folder is unchanged. Place the file beside catalog.json, then publish to update the public site.");
          return;
        }
        await openSiteDesign({ pending: { fields, baseline: folder.formBaseline || { state: "unreadable", bytes: null, digest: null } } });
        showToast("Review the design before applying it to this center.");
      } catch {
        if (sessionOpen()) setCenterThemeStatus("theme.json could not be saved. Nothing was downloaded.");
      } finally {
        saveTheme.disabled = false;
      }
    });
  }

  let siteDesignReturn = null;
  let activeDesign = null;
  const designStore = createDesignStore();
  const designThemeAt = (baseline) => {
    if (!baseline || baseline.state === "unreadable") return null;
    const theme = decodeCenterThemeBytes(baseline.bytes);
    return theme.canApply === false ? null : (theme.effective || theme.values);
  };
  const readDesignSession = async (folder, identity, pending = null, activate = true, watch = []) => {
    const { theme, baseline, losses } = await readCenterThemeSnapshot(folder.themeFilesystem);
    const verified = identity.verified === true;
    const draftHome = verified ? identity.centerId : PICKED_DRAFTS;
    const operations = verified ? designStore.listOperations(identity.centerId) : [];
    const recovery = verified ? recoveryPointFor(operations, baseline) : null;
    const images = (folder.galleryImages || []).map((image) => ({
      hash: image.hash,
      alt: image.alt || "",
      bytes: image.bytes,
      contentType: image.contentType || "image/png",
    }));
    const current = (folder.previewArticles || []).find((article) => article.id === currentDocumentId && article.publishable);
    const drafts = designStore.listDrafts(draftHome);
    const live = new Set(await listCenterImageHashes(folder.themeFilesystem));
    const gallery = images.filter((image) => live.has(image.hash));
    const relevant = [...new Set([
      (theme.effective || theme.values).logo, pending?.fields?.logo,
      (theme.effective || theme.values).darkLogo, pending?.fields?.darkLogo,
      (theme.effective || theme.values).icon, pending?.fields?.icon,
      ...drafts.flatMap((row) => [row.design?.logo, row.design?.darkLogo, row.design?.icon]), ...watch,
    ].map((hash) => String(hash || "").trim().toLowerCase()).filter((hash) => /^[a-f0-9]{64}$/u.test(hash)))];
    const logoStates = {};
    for (const hash of relevant) {
      const found = await readCenterLogo(folder.themeFilesystem, hash);
      logoStates[hash] = found.state;
      const index = gallery.findIndex((image) => image.hash === hash);
      const alt = index >= 0 ? gallery[index].alt : "";
      if (index >= 0) gallery.splice(index, 1);
      if (found.image) gallery.splice(index >= 0 ? index : gallery.length, 0, { ...found.image, alt });
    }
    const wanted = [...new Set(drafts.flatMap((row) => [row.logoAsset, row.darkLogoAsset, row.iconAsset]).filter((hash) => hash && logoStates[hash] !== "present"))];
    const logoAssets = (await Promise.all(wanted.map((hash) => loadLogoAsset(draftHome, hash)))).filter(Boolean);
    const sessionId = crypto.randomUUID();
    if (activate) activeDesign = { sessionId, folder, identity };
    return {
      ready: true,
      sessionId,
      siteTitle: folder.catalog?.title || folder.folderName || "Help Center",
      theme: theme.effective || theme.values,
      themeCanApply: theme.canApply !== false,
      themeOriginalBytes: theme.originalBytes || null,
      themeNotes: theme.notes || [],
      themeAt: designThemeAt,
      baseline,
      losses,
      articles: folder.previewArticles || [],
      categoryDescriptions: folder.catalog?.categoryDescriptions || {},
      images: gallery,
      logoStates,
      screenshotSlots: folder.screenshotSlots || [],
      articleId: current?.id || "",
      categoryName: current?.category || "",
      helpUrl: folder.catalog?.helpUrl || "",
      siteLinks: folder.catalog?.siteLinks || [],
      locale: folder.catalog?.locale || "",
      description: folder.catalog?.description || "",
      folderName: folder.folderName || "center",
      writable: centerThemeWritable(folder.themeFilesystem),
      writeBlocked: centerThemeCoordinated(folder.themeFilesystem) ? "" : THEME_COORDINATION_ERROR,
      verified,
      centerId: verified ? identity.centerId : null,
      draftHome,
      drafts,
      logoAssets,
      recovery,
      backupExport: recovery || operations.find((row) => !row.aborted) || null,
      operationFor: (operationId) => (verified ? designStore.readOperation(identity.centerId, operationId) : null),
      pending,
    };
  };
  const liveDesign = (session) => (
    session && activeDesign?.sessionId === session.sessionId && activeDesign.folder === centerFolderContext ? activeDesign : null
  );
  const designWriter = (session, beginCommit) => {
    const live = liveDesign(session);
    const centerId = live.identity.centerId;
    const { folder } = live;
    return {
      filesystem: folder.themeFilesystem,
      centerId,
      destinationVerified: live.identity.verified === true,
      requireBackup: true,
      requireProposal: true,
      beginCommit: () => {
        if (liveDesign(session) !== live) return "This design session is no longer active. The center was left unchanged.";
        return beginCommit?.() || "";
      },
      guard: async () => {
        if (liveDesign(session) !== live) return "This design session is no longer active. The center was left unchanged.";
        if (!await centerIdentityHolds({ handle: folder.directoryHandle, centerId })) {
          return "This folder no longer matches the verified center. The center was left unchanged.";
        }
        return liveDesign(session) === live ? "" : "This design session is no longer active. The center was left unchanged.";
      },
      saveBackup: async (operation) => {
        const latest = designStore.listOperations(centerId)[0];
        const record = await backupRecord({
          centerId,
          operationId: operation.operationId,
          kind: operation.kind,
          baseline: operation,
          proposedBytes: operation.proposedBytes,
          proposedDigest: operation.proposedDigest,
          sourceOperationId: operation.sourceOperationId,
          order: Math.max(Date.now(), (latest?.order || 0) + 1),
        });
        return designStore.writeBackup(centerId, record);
      },
      finishBackup: (operation, receipt) => designStore.finishBackup(centerId, operation.operationId, receipt),
      abortBackup: (operation) => designStore.abortBackup(centerId, operation.operationId),
    };
  };
  let detachedDesignOutcome = "";
  const reportDetachedDesign = (session, result, done) => {
    if (liveDesign(session) || !(result?.wrote || result?.uncertain)) return;
    detachedDesignOutcome = result.ok ? done : `The previous center: ${result.error}`;
    showToast(detachedDesignOutcome);
  };
  const siteDesign = createSiteDesign({
    root: siteDesignRoot,
    getSession: async ({ pending } = {}) => {
      const folder = centerFolderContext;
      if (!folder?.themeFilesystem) return { ready: false };
      const identity = await resolveCenterIdentity({
        handle: folder.directoryHandle,
        kind: folder.themeFilesystem.kind,
        folderName: folder.folderName,
      });
      if (folder !== centerFolderContext) return { ready: false };
      const session = await readDesignSession(folder, identity, pending || null);
      if (folder !== centerFolderContext) return { ready: false };
      session.notice = detachedDesignOutcome;
      detachedDesignOutcome = "";
      return session;
    },
    checkLogo: async (session, hash) => {
      const live = liveDesign(session);
      if (!live) return null;
      const found = await readCenterLogo(live.folder.themeFilesystem, hash);
      return liveDesign(session) === live ? found : null;
    },
    refreshSession: async (session, { peek = false, watch = [] } = {}) => {
      const live = liveDesign(session);
      if (!live) return { ready: false };
      const next = await readDesignSession(live.folder, live.identity, null, !peek, watch);
      return live.folder === centerFolderContext ? next : { ready: false };
    },
    readAppliedTheme: async (session) => {
      const live = liveDesign(session);
      if (!live) return { ready: false };
      const folder = live.folder;
      const { theme, baseline } = await readCenterThemeSnapshot(folder.themeFilesystem);
      if (liveDesign(session) !== live || folder !== centerFolderContext) return { ready: false };
      return {
        ready: true,
        baseline,
        theme: theme.effective || theme.values,
        themeCanApply: theme.canApply !== false,
        themeStatus: theme.status,
      };
    },
    onSaveDraft: async ({ session, fields, draftId, parent, baseline, logoAsset, darkLogoAsset, iconAsset }) => {
      const live = liveDesign(session);
      if (!live) return { ok: false, error: "This design session is no longer active. Export the draft to keep a copy." };
      for (const asset of [logoAsset, darkLogoAsset, iconAsset].filter(Boolean)) {
        try {
          await saveLogoAsset(session.draftHome, asset);
        } catch (error) {
          const reason = error?.name === "QuotaExceededError" ? "This browser is out of storage for the logo." : "The logo could not be saved in this browser.";
          return { ok: false, error: `${reason} The earlier draft is unchanged. Export this design to keep a copy.` };
        }
      }
      try {
        const record = designStore.writeDraft(session.draftHome, await draftRecord({
          centerId: session.draftHome,
          draftId,
          parent,
          folderName: live.folder.folderName,
          baseline,
          design: fields,
          logoAsset: logoAsset?.hash,
          darkLogoAsset: darkLogoAsset?.hash,
          iconAsset: iconAsset?.hash,
        }));
        return { ok: true, record, drafts: designStore.listDrafts(session.draftHome) };
      } catch {
        return { ok: false, error: "The private draft could not be saved. The design is still open in this window. Export it to keep a copy." };
      }
    },
    onApply: async ({ session, proposal, beginCommit }) => {
      const live = liveDesign(session);
      if (!live) return { ok: false, error: "This design session is no longer active. The center was left unchanged." };
      if (!proposal || proposal.sessionId !== session.sessionId || proposal.centerId !== session.centerId
        || proposal.expected !== session.baseline || !proposal.fields) {
        return { ok: false, error: "This review is incomplete. Review the design again. The center was left unchanged." };
      }
      const result = await applyCenterDesign({
        ...proposal.fields,
        ...designWriter(session, beginCommit),
        expected: proposal.expected,
        reviewedBytes: proposal.reviewedBytes,
        reviewedDigest: proposal.reviewedDigest,
        repairAccepted: proposal.repairAccepted === true,
        upgradeAccepted: proposal.upgradeAccepted === true,
        logoAsset: proposal.logoAsset || null,
        logoApproved: proposal.logoAsset?.hash || "",
        darkLogoAsset: proposal.darkLogoAsset || null,
        darkLogoApproved: proposal.darkLogoAsset?.hash || "",
        iconAsset: proposal.iconAsset || null,
        iconApproved: proposal.iconAsset?.hash || "",
        approvedAssets: [proposal.logoAsset?.hash, proposal.darkLogoAsset?.hash, proposal.iconAsset?.hash].filter(Boolean),
      });
      if (result.ok || result.outcome === "verified-proposed") {
        if (proposal.revision) {
          try {
            designStore.retireDraft(session.draftHome, proposal.draftId, proposal.revision);
          } catch {
            result.retireFailed = true;
          }
        }
        if (live.folder === centerFolderContext) await refreshCenterThemeForm(live.folder.themeFilesystem);
      }
      reportDetachedDesign(session, result, "Applied theme.json to the previous center.");
      return result;
    },
    onRecover: async ({ session, operationId, beginCommit }) => {
      const live = liveDesign(session);
      if (!live) return { ok: false, error: "This design session is no longer active. The current file was left unchanged." };
      const centerId = live.identity.centerId;
      const result = await recoverCenterDesign({
        ...designWriter(session, beginCommit),
        operationId,
        readOperation: (id) => designStore.readOperation(centerId, id),
        validateOperation: (record) => validateBackupRecord(record, centerId),
        currentOperation: (current) => recoveryPointFor(designStore.listOperations(centerId), current),
      });
      if ((result.ok || result.outcome === "verified-proposed") && live.folder === centerFolderContext) {
        await refreshCenterThemeForm(live.folder.themeFilesystem);
      }
      reportDetachedDesign(session, result, "Restored the previous theme.json in the previous center.");
      return result;
    },
    onClose: () => {
      activeDesign = null;
      const back = siteDesignReturn;
      siteDesignReturn = null;
      if (!back) return;
      if (back.surface) showSurface(back.surface, { preserveDrawer: true });
      window.scrollTo(0, back.scroll || 0);
      const editor = writerMount?.querySelector("[contenteditable='true']") || writerTitle;
      editor?.focus();
    },
  });
  const openSiteDesign = async ({ pending } = {}) => {
    siteDesignReturn = {
      documentId: currentDocumentId,
      surface: currentSurface,
      scroll: window.scrollY,
    };
    if (articlesDialog?.open) articlesDialog.close();
    if (toast) toast.hidden = true;
    await siteDesign.open({ pending });
  };

  const revokeScreenshotUrls = (folder) => {
    const urls = folder?.screenshotUrls;
    if (!urls) return;
    for (const url of urls.values()) URL.revokeObjectURL(url);
  };

  const screenshotFiguresForFolder = async (port) => {
    const figures = await loadCenterScreenshotFigures(port).catch(() => []);
    const screenshotUrls = new Map();
    for (const figure of figures) {
      const length = figure.bytes?.byteLength || figure.bytes?.length || 0;
      if (!length) continue;
      const blob = new Blob([figure.bytes], { type: figure.contentType || "application/octet-stream" });
      screenshotUrls.set(figure.hash, URL.createObjectURL(blob));
    }
    return {
      screenshotSlots: figures.map(({ article, step, field, alt, hash, checked }) => ({
        alt,
        article,
        hash,
        ...(step ? { step } : { field }),
        ...(checked ? { checked } : {}),
      })),
      screenshotUrls,
      verifiedScreenshotHashes: figures.filter((figure) => figure.bytes).map((figure) => figure.hash),
    };
  };

  let reviewQueueToken = 0;

  const renderCenterReviewQueue = (rows) => {
    const section = reviewDialog?.querySelector("[data-review-queue]");
    if (!section) return;
    const folder = centerFolderContext;
    section.hidden = !folder;
    const list = section.querySelector("[data-review-queue-list]");
    const note = section.querySelector("[data-review-queue-note]");
    if (!list) return;
    list.replaceChildren();
    if (!folder) return;
    const waiting = rows.filter((row) => !row.dismissed);
    const dismissed = rows.filter((row) => row.dismissed);
    if (!waiting.length && !dismissed.length) {
      if (note) note.textContent = "Every publishable article in this folder is approved.";
      return;
    }
    if (note) {
      note.textContent = waiting.length
        ? "Publishable articles whose approval is missing or stale, or whose picture has not been checked in a year. Not relevant hides a row until the source changes. Publish keeps the previous page."
        : "The waiting rows were marked not relevant. Publish keeps the previous page.";
    }
    const addRow = (row, restore) => {
      const wrap = document.createElement("div");
      wrap.className = "review-queue-row";
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.reviewQueueArticle = row.id;
      const status = row.status === "draft" ? "Unpublished"
        : row.status === "aged" ? "Picture is old"
          : row.status === "missing" ? "Not approved" : "Approval is stale";
      const copy = document.createElement("span");
      const title = document.createElement("strong");
      title.textContent = row.title || row.id;
      const detail = document.createElement("small");
      detail.textContent = row.reason ? `${status} · ${row.reason}` : status;
      copy.append(title, detail);
      const pictureNote = screenshotChangeNote(row.picture || {});
      if (pictureNote) {
        const picture = document.createElement("small");
        picture.dataset.reviewQueuePicture = row.id;
        picture.textContent = pictureNote;
        copy.append(picture);
      }
      button.append(copy);
      if (row.picture?.hash && !row.picture.missing) {
        const src = folder.screenshotUrls?.get(row.picture.hash) || "";
        if (src) {
          const image = document.createElement("img");
          image.dataset.reviewQueueFigure = row.id;
          image.src = src;
          image.alt = row.picture.afterAlt || "Screenshot";
          button.append(image);
        }
      }
      button.addEventListener("click", () => {
        if (reviewDialog.open) reviewDialog.close();
        void acceptPendingCenterArticle(row.id);
      });
      const mark = document.createElement("button");
      mark.type = "button";
      mark.className = "quiet-button";
      mark.dataset.reviewQueueDismiss = row.id;
      mark.textContent = restore ? "Restore" : "Not relevant";
      mark.addEventListener("click", () => { void markReviewQueueRow(row, restore); });
      wrap.append(button);
      if (row.proposal) wrap.append(mark);
      return wrap;
    };
    for (const row of waiting) list.append(addRow(row, false));
    if (dismissed.length) {
      const kept = document.createElement("details");
      kept.className = "review-dialog__technical";
      const summary = document.createElement("summary");
      summary.textContent = `Not relevant (${dismissed.length})`;
      const restored = document.createElement("div");
      restored.className = "review-dialog__paths";
      for (const row of dismissed) restored.append(addRow(row, true));
      kept.append(summary, restored);
      list.append(kept);
    }
  };

  const markReviewQueueRow = async (row, restore) => {
    const folder = centerFolderContext;
    const stored = folder?.queueArticles?.find((article) => article.id === row.id);
    if (!folder?.filesystem || !stored || !row.proposal) return;
    const dismissed = withDismissal(stored.dismissed, row.proposal, restore);
    const saved = await saveCenterDismissal({ filesystem: folder.filesystem, id: row.id, dismissed });
    if (!saved?.ok) {
      showToast(saved?.error || "The row could not be updated.");
      return;
    }
    if (folder !== centerFolderContext) return;
    stored.dismissed = saved.metadata?.dismissed || null;
    rememberCenterSession({
      id: row.id,
      reviewHash: saved.reviewHash,
      metadata: saved.metadata,
    });
    await refreshCenterReviewQueue();
    showToast(restore ? `Restored ${row.title || row.id}.` : `Marked ${row.title || row.id} not relevant.`);
  };

  const refreshCenterReviewQueue = async () => {
    const token = ++reviewQueueToken;
    const folder = centerFolderContext;
    if (!folder?.queueArticles) {
      renderCenterReviewQueue([]);
      return;
    }
    const snapshots = {};
    if (folder.filesystem?.readFile) {
      for (const article of folder.queueArticles) {
        const revision = String(article.approvedRevision || "").trim().toLowerCase();
        if (!/^[a-f0-9]{64}$/u.test(revision)) continue;
        let bytes = null;
        try {
          bytes = await folder.filesystem.readFile(`.folio-approved/${revision}.json`);
        } catch {
          bytes = null;
        }
        if (!bytes) continue;
        try {
          const text = typeof bytes === "string" ? bytes : new TextDecoder().decode(bytes);
          const parsed = JSON.parse(text);
          if (parsed?.id) snapshots[parsed.id] = parsed;
        } catch {
          /* A bad snapshot leaves the row on the hashes the article already has. */
        }
      }
    }
    const rows = await centerReviewQueue({
      articles: folder.queueArticles,
      slots: folder.queueSlots,
      verifiedHashes: folder.queueVerified,
      snapshots,
    });
    if (token !== reviewQueueToken || folder !== centerFolderContext) return;
    folder.approvedSnapshots = snapshots;
    folder.reviewQueue = rows;
    renderCenterReviewQueue(rows);
  };

  const presentCenterFolder = async ({ filesystem, files, folderName, handle }) => {
    centerThemeEpoch += 1;
    if (siteDesign.isOpen()) siteDesign.close();
    const opened = await openCenterFolder({
      filesystem,
      files,
      browserCopies: browserCopiesForCenter(),
      imageStore: centerImageStore,
    });
    if (!opened.ok) {
      showImportError(opened.error || "The center folder could not be opened.");
      return;
    }
    centerFolderSessions.clear();
    matchedCenterCopies.clear();
    revokeScreenshotUrls(centerFolderContext);
    const figures = await screenshotFiguresForFolder(opened.filesystem || filesystem);
    centerFolderContext = {
      filesystem,
      directoryHandle: handle || null,
      themeFilesystem: opened.filesystem || filesystem,
      folderName: folderName || "center",
      catalog: opened.catalog,
      articles: opened.articles.map((article) => ({
        id: article.id,
        title: article.title || article.id,
        path: article.catalogRow?.path || "",
        category: article.catalogRow?.category || "",
        publishable: article.publishable === true,
      })),
      previewArticles: opened.articles.map((article) => ({
        id: article.id,
        title: article.title || article.id,
        path: article.catalogRow?.path || "",
        category: article.catalogRow?.category || "",
        updated: article.catalogRow?.updated || "",
        publishable: article.publishable === true,
        document: article.document,
        related: article.metadata?.related || [],
        metadata: article.metadata,
        profile: article.metadata?.profile,
        confidence: article.metadata?.confidence,
        movedFrom: article.catalogRow?.movedFrom || [],
      })),
      galleryImages: opened.galleryImages || [],
      layout: "stack",
      ...figures,
      queueArticles: opened.articles.map(articleForReviewQueue),
      queueSlots: figures.screenshotSlots,
      queueVerified: figures.verifiedScreenshotHashes,
    };
    for (let index = assets.length - 1; index >= 0; index -= 1) {
      if (assets[index].centerImage) assets.splice(index, 1);
    }
    for (const image of opened.galleryImages || []) {
      const objectUrl = objectUrlForLocalImageBytes(image.hash, image.bytes, image.contentType);
      const extension = image.contentType === "image/jpeg" ? "jpg"
        : image.contentType === "image/gif" ? "gif"
          : image.contentType === "image/webp" ? "webp"
            : "png";
      rememberLocalAsset({
        ...writerLocalImageAssetFromStage({
          contentHash: image.hash,
          filename: `center.${extension}`,
          contentType: image.contentType,
          byteLength: image.bytes.byteLength,
          mediaKind: image.contentType === "image/gif" ? "gif" : "image",
          objectUrl,
        }),
        alt: image.alt,
        title: image.alt || "Center image",
        centerImage: true,
        tags: ["center-folder"],
      });
    }
    await refreshCenterThemeForm(centerFolderContext.themeFilesystem);
    for (const button of articlesDialog.querySelectorAll("[data-center-download-check]")) {
      button.hidden = Boolean(filesystem);
    }
    renderCenterChoices(opened.articles);
    const skipMessage = opened.skipped.length
      ? `Skipped ${opened.skipped.map(centerSkipText).join("; ")}.`
      : "";
    if (skipMessage && articlesImportFeedback) {
      articlesImportFeedback.hidden = false;
      articlesImportFeedback.textContent = skipMessage;
    }
    if (opened.articles.length === 1) await acceptPendingCenterArticle(opened.articles[0].id);
    else if (opened.articles.length > 1) showToast("Choose a center article.");
    else showToast(skipMessage || "The center folder has no article to open.");
    await refreshCenterReviewQueue();
  };

  const openCenterFolderFromEditor = async () => {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const handle = await window.showDirectoryPicker({ mode: "readwrite", id: "minimus-folio-center" });
        await presentCenterFolder({
          filesystem: createFileSystemAccessPort(handle),
          handle,
          folderName: handle.name || "center",
        });
      } catch (error) {
        if (error?.name === "AbortError") return;
        showToast("The center folder could not be opened for writing. Try Open center folder read-only.");
      }
      return;
    }
    centerFolderInput.click();
  };

  centerFolderInput.addEventListener("change", async () => {
    const picked = [...(centerFolderInput.files || [])];
    centerFolderInput.value = "";
    if (!picked.length) return;
    centerThemeEpoch += 1;
    try {
      const files = [];
      for (const file of picked) {
        const parts = String(file.webkitRelativePath || file.name).split("/").filter(Boolean);
        const path = file.webkitRelativePath && parts.length > 1 ? parts.slice(1).join("/") : parts.join("/");
        if (!path) continue;
        files.push({ path, bytes: new Uint8Array(await file.arrayBuffer()) });
      }
      await presentCenterFolder({
        files,
        folderName: picked[0]?.webkitRelativePath?.split("/")[0] || "center",
      });
    } catch {
      showToast("The center folder could not be opened read-only.");
    }
  });

  const currentCenterSaveInput = async () => {
    const id = currentDocumentId;
    const session = centerFolderSessions.get(id);
    if (!session || !isCenterArticleId(id) || !writerEditor) return null;
    const document = persistableWriterDocumentJSON(writerDocumentJSON());
    const title = currentTitle;
    const notes = { comments: workflow.comments, activity: workflow.activity };
    const publishable = notedPublishable(id, session);
    const images = [];
    for (const hash of centerDocumentImageHashes(document)) {
      let record = null;
      try {
        record = await getWriterLocalImageBytes(hash);
      } catch {
        record = null;
      }
      if (!record?.bytes) return { missingImage: true };
      images.push({
        contentHash: hash,
        bytes: record.bytes,
        contentType: record.contentType,
        filename: record.filename,
      });
    }
    return {
      session,
      input: {
        id,
        title,
        document,
        notes,
        images,
        publishable,
        now: new Date().toISOString(),
        profile: readArticleProfile(id)?.profile,
        confidence: readArticleProfile(id)?.confidence,
      },
    };
  };

  const reviewNotesForDraft = (id) => {
    const pick = (value) => ({
      comments: Array.isArray(value?.comments) ? value.comments : [],
      activity: Array.isArray(value?.activity) ? value.activity : [],
    });
    if (id === currentDocumentId) return pick(workflow);
    const cached = documentStates.get(id)?.workflow;
    if (cached) return pick(cached);
    try {
      const raw = demoStorage?.getItem(workflowStorageKey(id));
      if (!raw) return pick(null);
      return pick(normalizeWorkflow(JSON.parse(raw)));
    } catch {
      return pick(null);
    }
  };

  const addScratchDraftToCenterFromLibrary = async (scratchId) => {
    if (!isCustomDraftId(scratchId)) return;
    const folder = centerFolderContext;
    if (!folder?.filesystem) {
      showImportError("Open the center folder before adding a draft to it.");
      return;
    }
    flushAutoSave();
    captureDocumentState();
    const source = readDraftDocumentForDuplicate(scratchId);
    if (!source.document) {
      showImportError("This draft has no article to add.");
      return;
    }
    const images = [];
    for (const hash of centerDocumentImageHashes(source.document)) {
      let record = null;
      try {
        record = await getWriterLocalImageBytes(hash);
      } catch {
        record = null;
      }
      if (!record?.bytes) {
        showImportError("An image in this draft is missing from this browser, so the folder was not changed.");
        return;
      }
      images.push({
        contentHash: hash,
        bytes: record.bytes,
        contentType: record.contentType,
        filename: record.filename,
      });
    }
    if (centerFolderContext !== folder) return;
    const id = window.prompt("Center id. Use lowercase letters, numbers, and hyphens.");
    if (id === null) return;
    const path = window.prompt("Path for this article. Start with / and keep it unique in the center.");
    if (path === null) return;
    const category = window.prompt("Category for this article.");
    if (category === null) return;
    const notes = reviewNotesForDraft(scratchId);
    const hasNotes = notes.comments.length > 0 || notes.activity.length > 0;
    let result;
    try {
      result = await addScratchDraftToCenter({
        filesystem: folder.filesystem,
        imageStore: centerImageStore,
        scratchId,
        id,
        path,
        category,
        title: source.title,
        document: source.document,
        notes: hasNotes ? notes : undefined,
        images,
        now: new Date().toISOString(),
        profile: readArticleProfile(scratchId)?.profile,
        confidence: readArticleProfile(scratchId)?.confidence,
      });
    } catch {
      showImportError("This draft was not added to the center.");
      return;
    }
    if (!result?.ok || !result.wrote || !result.openId) {
      showImportError(result?.error || "This draft was not added to the center.");
      return;
    }
    if (centerFolderContext !== folder) {
      showToast(`Added "${source.title || result.openId}" to the ${folder.folderName} folder.`);
      return;
    }
    if (result.catalogRow) {
      const articles = Array.isArray(folder.catalog?.articles)
        ? folder.catalog.articles.filter((row) => row && row.id !== result.catalogRow.id)
        : [];
      articles.push(result.catalogRow);
      folder.catalog = {
        ...(folder.catalog || { version: 1 }),
        articles,
      };
    }
    const applied = await applyCenterArticle({
      id: result.openId,
      title: source.title,
      document: source.document,
      notes: hasNotes ? notes : undefined,
      images,
      catalogRow: result.catalogRow,
      reviewHash: result.reviewHash,
      catalogRowHash: result.catalogRowHash,
    });
    refreshCustomDraftsUI();
    if (!applied) return;
    showToast(`Added "${source.title || result.openId}" to the center. The earlier draft is still in My drafts.`);
  };

  const saveCenterArticleFromEditor = async () => {
    try {
      const folder = centerFolderContext;
      const prepared = await currentCenterSaveInput();
      if (!folder || !prepared || folder !== centerFolderContext) {
        showToast("Open this article from the center folder before saving it.");
        return;
      }
      if (prepared.missingImage) {
        showToast("A center image is missing from this browser, so the folder was not changed.");
        return;
      }
      const { session, input } = prepared;
      const stillOpen = () => folder === centerFolderContext && input.id === currentDocumentId;
      if (folder.filesystem) {
        const saveInput = {
          ...input,
          filesystem: folder.filesystem,
          imageStore: centerImageStore,
          expectedReviewHash: session.reviewHash,
          expectedCatalogRowHash: session.catalogRowHash,
          catalogRow: session.catalogRow,
        };
        let result = await saveCenterArticle(saveInput);
        if (result.choices) {
          if (!stillOpen()) return;
          const keep = window.confirm("The center folder changed after it was opened. OK keeps this browser copy and writes it over the folder. Cancel loads the folder copy and drops unsaved edits.");
          result = await saveCenterArticle({ ...saveInput, choice: keep ? "keep-browser" : "load-folder" });
        }
        if (result.applied === "folder" && !result.wrote) {
          if (!stillOpen()) return;
          if (await applyCenterArticle(result)) {
            matchedCenterCopies.set(input.id, reviewFingerprint(browserCenterCopy(input.id)));
          }
          showToast("Loaded the folder copy. Unsaved browser edits were dropped.");
          return;
        }
        if (!result.ok || !result.wrote) {
          showToast(result.error || "The center article was not saved.");
          return;
        }
        if (folder === centerFolderContext) {
          rememberCenterSession({
            id: input.id,
            reviewHash: result.reviewHash,
            catalogRowHash: result.catalogRowHash,
            catalogRow: result.catalogRow,
            metadata: result.metadata,
          });
          matchedCenterCopies.set(input.id, reviewFingerprint(input));
          const choice = pendingCenterArticles.get(input.id);
          if (choice) updateCenterChoice({ ...choice, title: input.title, needsConfirm: false });
          const preview = folder.previewArticles?.find((article) => article.id === input.id);
          if (preview) {
            preview.document = input.document;
            preview.title = input.title || preview.title;
            preview.publishable = input.publishable === true;
            preview.related = result.metadata?.related ?? preview.related;
            preview.metadata = result.metadata ?? preview.metadata;
            preview.profile = result.metadata?.profile ?? preview.profile;
            preview.confidence = result.metadata?.confidence ?? preview.confidence;
          }
          const stored = folder.queueArticles?.find((article) => article.id === input.id);
          if (stored) {
            stored.document = input.document;
            stored.title = input.title || stored.title;
            stored.publishable = input.publishable === true;
            stored.related = result.metadata?.related ?? stored.related;
            stored.approvedRevision = result.metadata?.approved_revision ?? stored.approvedRevision;
            stored.inboxFile = result.metadata?.inbox_source?.file || stored.inboxFile;
            stored.releaseNotice = result.metadata?.release_notice ?? stored.releaseNotice;
            stored.dismissed = result.metadata?.dismissed ?? stored.dismissed;
            stored.inboxInput = result.metadata?.inbox_source?.input || stored.inboxInput;
            stored.profile = result.metadata?.profile ?? stored.profile;
            stored.confidence = result.metadata?.confidence ?? stored.confidence;
          }
          await refreshCenterReviewQueue();
        }
        showToast(`Saved ${input.title || input.id} to the ${folder.folderName} folder.`);
        return;
      }

      const picked = centerReviewCheckInput.files?.[0];
      const pickedReviewBytes = picked ? new Uint8Array(await picked.arrayBuffer()) : null;
      if (picked) centerReviewCheckInput.value = "";
      const pickedCatalog = centerCatalogCheckInput.files?.[0];
      const pickedCatalogBytes = pickedCatalog ? new Uint8Array(await pickedCatalog.arrayBuffer()) : null;
      if (pickedCatalog) centerCatalogCheckInput.value = "";
      const downloadInput = {
        ...input,
        folderName: folder.folderName,
        expectedReviewHash: session.reviewHash,
        metadata: session.metadata,
        pickedReviewBytes,
        pickedCatalogBytes,
      };
      let download = await prepareCenterFolderDownload(downloadInput);
      if (!stillOpen()) return;
      if (download.conflict) {
        const keep = window.confirm("The picked review file differs from the copy last read. OK keeps this browser copy and downloads it. Cancel loads the picked file and drops unsaved edits.");
        if (!keep) {
          download = await prepareCenterFolderDownload({ ...downloadInput, choice: "load-folder" });
          if (!stillOpen()) return;
          if (!download.ok || (download.id && download.id !== input.id)) {
            showToast(download.error || "The picked review file was left unloaded.");
            return;
          }
          await applyCenterArticle({ ...download, id: input.id });
          showToast("Loaded the picked review file. Unsaved browser edits were dropped.");
          return;
        }
        download = await prepareCenterFolderDownload({ ...downloadInput, choice: "keep-browser" });
      }
      if (!stillOpen()) return;
      if (!download.ok || !download.files) {
        showToast(download.error || "The center article could not be prepared.");
        return;
      }
      if (!window.confirm(download.prompt)) return;
      for (const file of download.files) {
        const type = file.path.endsWith(".json") ? "application/json" : "application/octet-stream";
        downloadBlob(new Blob([file.bytes], { type }), file.path.split("/").pop());
      }
      showToast(download.prompt);
    } catch {
      showToast("The center article could not be saved.");
    }
  };

  const articlesFooter = articlesDialog?.querySelector(".entry-dialog__footer");
  if (articlesFooter) {
    const openCenterButton = document.createElement("button");
    openCenterButton.type = "button";
    openCenterButton.className = "quiet-button";
    openCenterButton.dataset.action = "open-center-folder";
    openCenterButton.textContent = "Open center folder";
    openCenterButton.addEventListener("click", () => { void openCenterFolderFromEditor(); });
    const openReadOnlyButton = document.createElement("button");
    openReadOnlyButton.type = "button";
    openReadOnlyButton.className = "quiet-button";
    openReadOnlyButton.textContent = "Open center folder read-only";
    openReadOnlyButton.hidden = typeof window.showDirectoryPicker !== "function";
    openReadOnlyButton.addEventListener("click", () => centerFolderInput.click());
    const saveCenterButton = document.createElement("button");
    saveCenterButton.type = "button";
    saveCenterButton.className = "quiet-button";
    saveCenterButton.dataset.action = "save-center-article";
    saveCenterButton.textContent = "Save center article";
    saveCenterButton.addEventListener("click", async () => {
      saveCenterButton.disabled = true;
      try {
        await saveCenterArticleFromEditor();
      } finally {
        saveCenterButton.disabled = false;
      }
    });
    const checkReviewButton = document.createElement("button");
    checkReviewButton.type = "button";
    checkReviewButton.className = "quiet-button";
    checkReviewButton.textContent = "Check review file";
    checkReviewButton.dataset.centerDownloadCheck = "";
    checkReviewButton.hidden = typeof window.showDirectoryPicker === "function";
    checkReviewButton.addEventListener("click", () => centerReviewCheckInput.click());
    const checkCatalogButton = document.createElement("button");
    checkCatalogButton.type = "button";
    checkCatalogButton.className = "quiet-button";
    checkCatalogButton.textContent = "Check catalog file";
    checkCatalogButton.dataset.centerDownloadCheck = "";
    checkCatalogButton.hidden = typeof window.showDirectoryPicker === "function";
    checkCatalogButton.addEventListener("click", () => centerCatalogCheckInput.click());
    articlesFooter.append(centerFolderInput, centerReviewCheckInput, centerCatalogCheckInput, openCenterButton, openReadOnlyButton, saveCenterButton, checkReviewButton, checkCatalogButton);
  }

  let openPatternEditor = () => {};

  const stageWriterLocalImage = async (file) => {
    const inspection = inspectWriterLocalImageFile(file);
    if (!inspection.ok) {
      showToast(inspection.reason);
      return null;
    }
    try {
      const bytes = await file.arrayBuffer();
      const contentHash = await writerLocalImageContentHash(bytes);
      await putWriterLocalImageBytes({
        contentHash,
        filename: inspection.filename,
        contentType: inspection.contentType,
        byteLength: inspection.byteLength,
        bytes,
      });
      const folder = centerFolderContext;
      const saved = folder?.filesystem
        ? await saveCenterGalleryImage({ filesystem: folder.filesystem, bytes })
        : null;
      if (saved && !saved.ok) showToast(saved.error);
      const objectUrl = objectUrlForLocalImageBytes(contentHash, bytes, inspection.contentType);
      const asset = writerLocalImageAssetFromStage({
        contentHash,
        filename: inspection.filename,
        contentType: inspection.contentType,
        byteLength: inspection.byteLength,
        mediaKind: inspection.mediaKind,
        objectUrl,
      });
      if (saved?.ok) asset.centerImage = true;
      rememberLocalAsset(asset);
      return { asset, gifOverThreshold: inspection.gifOverThreshold };
    } catch {
      showToast("The image could not be kept in this browser, so it was not placed.");
      return null;
    }
  };

  const askForNewFigureAlt = (asset, place) => {
    openDrawer("Image", "Alt text", "image-alt", { initialFocus: "[data-new-figure-alt]" });
    const note = document.createElement("p");
    note.className = "drawer-note";
    note.textContent = asset.centerImage
      ? "Describe what this image communicates. The file is stored in the center folder by its hash. This alt text stays on the article."
      : "Describe what this image communicates. This alt text belongs to the new figure and stays in this browser.";
    const form = document.createElement("div");
    form.className = "focused-form";
    const label = document.createElement("label");
    label.textContent = "Alt text";
    const input = document.createElement("textarea");
    input.dataset.newFigureAlt = "";
    input.value = asset.alt || "";
    label.append(input);
    form.append(label);
    const actions = document.createElement("div");
    actions.className = "drawer-actions";
    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "quiet-button";
    skip.textContent = "Skip for now";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "review-button";
    save.textContent = "Save alt text";
    const finish = (alt) => {
      const nextAlt = String(alt || "").replace(/\s+/g, " ").trim();
      rememberLocalAsset({ ...assetById(asset.id), ...asset, alt: nextAlt });
      place();
      if (!nextAlt) showToast("Alt text is missing, so review remains blocked.");
    };
    skip.addEventListener("click", () => finish(""));
    save.addEventListener("click", () => finish(input.value));
    actions.append(skip, save);
    drawerBody.replaceChildren(note, form, actions);
    input.focus();
  };

  const {
    showAssetInspector,
    assetHealthReport,
    showAssetPicker,
    showLocalImageAltEditor,
    showImageLayoutEditor,
    showImageAdjuster,
  } = createAssetUI({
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
    getWriterEditor: () => writerEditor,
    getDocument: () => writerDocumentJSON(),
    getAssets: () => assets,
    assetById,
    getAssetCatalog: () => assetCatalog,
    getFallbackAssetSnapshot: () => fallbackAssetSnapshot,
    getReplacingImage: () => replacingImage,
    setReplacingImage: (value) => { replacingImage = value; },
    setPatternAssetTarget: (value) => { patternAssetTarget = value; },
    setInspectedAssetId: (value) => { inspectedAssetId = value; },
    currentImagePlacement: (figure) => currentImagePlacement(figure),
    applyImageLayout: (figure, placement, width) => applyImageLayout(figure, placement, width),
    selectImage: (figure) => selectImage(figure),
    updateIssues: () => updateIssues(),
    showToast,
    onChooseLocalFile: async (file) => {
      const staged = await stageWriterLocalImage(file);
      if (!staged) return;
      const place = () => chooseAsset(staged.asset.id);
      if (!String(staged.asset.alt || "").trim()) askForNewFigureAlt(staged.asset, place);
      else place();
    },
  });

  const inlinePatternText = (element) => element?.textContent?.replace(/\s+/g, " ").trim() || "";

  const readInlinePatternDraft = (block) => {
    const stored = readPatternData(block);
    const type = block?.dataset.patternType || block?.dataset.pattern || "warning";
    if (canonicalPatternType(type) === "warning") {
      return {
        message: inlinePatternText(block.querySelector('[data-pattern-inline-field="message"]')),
        data: stored,
      };
    }
    const steps = [...block.querySelectorAll("[data-pattern-step]")].map((step) => ({
      instruction: inlinePatternText(step.querySelector('[data-pattern-inline-field="step-instruction"]')),
      assetId: step.dataset.assetId || "",
    }));
    const summaryCards = [...block.querySelectorAll("[data-pattern-summary-card]")].map((card) => ({
      heading: inlinePatternText(card.querySelector('[data-pattern-inline-field="summary-heading"]')),
      body: inlinePatternText(card.querySelector('[data-pattern-inline-field="summary-body"]')),
      assetId: card.dataset.assetId || "",
    }));
    return {
      message: "",
      data: {
        ...stored,
        summaryCards: summaryCards.length ? summaryCards : stored.summaryCards || [],
        summary: Number(block.dataset.patternDefinitionVersion) === 6
          ? "Show detailed steps"
          : inlinePatternText(block.querySelector('[data-pattern-inline-field="expand-label"]')),
        steps: steps.length ? steps : stored.steps || [],
      },
    };
  };

  const updateInlinePattern = (block, transform = (draft) => draft, focusSelector = null) => {
    if (!block || !writerEditor || !writerMount.contains(block)) return false;
    const instanceId = block.dataset.instanceId;
    const patternType = block.dataset.patternType || block.dataset.pattern || "warning";
    const currentDraft = readInlinePatternDraft(block);
    const nextDraft = transform(currentDraft);
    const governedHowToStructure = patternType === "summary-with-steps"
      && Number(block.dataset.patternDefinitionVersion) === 6
      && Array.isArray(nextDraft.data?.summaryCards)
      && nextDraft.data.summaryCards.length === 1
      && Array.isArray(nextDraft.data?.steps)
      && nextDraft.data.steps.length >= 2
      && nextDraft.data.steps.length <= 10;
    if (!governedHowToStructure &&
      patternStructureFingerprint(patternType, nextDraft.data || {}) !==
        patternStructureFingerprint(patternType, currentDraft.data || {})) {
      showToast("This section pattern is editor-owned. You can edit its text and images.");
      return false;
    }
    // An inline commit must not queue editor.focus(): the user may already be
    // typing in the next field when that deferred focus runs.
    let match = null;
    writerEditor.state.doc.descendants((node, position) => {
      if (!match && node.type.name === "patternBlock" && node.attrs.instanceId === instanceId) {
        match = { node, position };
        return false;
      }
    });
    if (!match) return false;
    const nextAttributes = {
      ...match.node.attrs,
      patternType,
      message: nextDraft.message || "",
      patternData: nextDraft.data || {},
    };
    const changed = Object.keys(nextAttributes).some((key) => !patternAttributeValueEqual(nextAttributes[key], match.node.attrs[key]));
    if (changed) {
      writerEditor.view.dispatch(writerEditor.state.tr.setNodeMarkup(match.position, undefined, nextAttributes));
    }
    window.requestAnimationFrame(() => {
      const updated = writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`);
      if (!updated) return;
      const focusTarget = focusSelector ? updated.querySelector(focusSelector) : null;
      focusTarget?.focus?.();
      updated.scrollIntoView?.({ block: "nearest" });
    });
    return changed;
  };

  const updateInlinePatternData = (block, transform = (data) => data, focusSelector = null) =>
    updateInlinePattern(block, (draft) => ({ ...draft, data: transform(draft.data || {}) }), focusSelector);

  const chooseAsset = (assetId) => {
    const asset = assetById(assetId);
    if (!asset) return;
    if (patternAssetTarget?.kind === "screenshot" && currentSurface === "write" && writerEditor) {
      const target = patternAssetTarget;
      const block = target.instanceId
        ? writerMount.querySelector(`[data-instance-id="${CSS.escape(target.instanceId)}"]`)
        : null;
      const values = { ...(target.values || {}), [target.field || "screenshot"]: asset.id };
      patternAssetTarget = null;
      openPatternEditor(
        block && writerMount.contains(block) ? block : null,
        target.type || "navigation-procedure",
        values,
        target.insertionOrigin || null,
      );
      showToast(asset.alt ? "Screenshot chosen" : "This image has no alt text yet, so review stays blocked until you add it.");
      return;
    }
    if (patternAssetTarget && currentSurface === "write" && writerEditor) {
      const target = patternAssetTarget;
      const targetBlock = writerMount.querySelector(`[data-instance-id="${CSS.escape(target.instanceId)}"]`);
      const focusSelector = `[data-pattern-inline-media="${target.kind}"][data-pattern-index="${target.index}"]`;
      updateInlinePatternData(targetBlock, (data) => {
        if (target.kind === "summary-card") return { ...data, assetId: asset.id };
        const key = target.kind === "step" ? "steps" : "summaryCards";
        const entries = [...(data[key] || [])];
        if (!entries[target.index]) return data;
        entries[target.index] = { ...entries[target.index], assetId: asset.id };
        return { ...data, [key]: entries };
      }, focusSelector);
      closeDrawer();
      updateIssues();
      showToast(asset.alt ? "Image added" : "This asset is missing canonical alt text, so review is blocked.");
      return;
    }
    if (currentSurface === "write" && writerEditor) {
      let instanceId = replacingImage?.dataset.instanceId || null;
      if (replacingImage && writerMount.contains(replacingImage)) {
        selectWriterNode(writerEditor, replacingImage, "assetBlock");
        const previous = selectedWriterNode(writerEditor)?.attrs || {};
        updateSelectedWriterNode(writerEditor, "assetBlock", {
          assetId: asset.id,
          src: asset.src,
          alt: asset.alt,
          title: asset.title,
          width: previous.width || "50",
          crop: previous.crop || "original",
          focal: previous.focal || "center",
          wrap: previous.wrap || "none",
          localStaged: Boolean(asset.localStaged),
          contentHash: asset.contentHash || null,
        });
      } else {
        instanceId = insertWriterAsset(writerEditor, asset);
      }
      closeDrawer();
      updateIssues();
      window.requestAnimationFrame(() => {
        const figure = instanceId
          ? writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`)
          : null;
        if (figure) selectImage(figure);
      });
      if (!asset.alt) showToast("This asset is missing canonical alt text, so review is blocked.");
      else showToast("Image inserted");
      return;
    }
  };

  const clearWriterFileDropTargets = () => {
    writerMount?.querySelectorAll(".is-file-drop-target").forEach((element) => {
      element.classList.remove("is-file-drop-target");
    });
  };

  const resolveWriterImageDropTarget = (event) => {
    const eventTarget = event.target;
    if (!(eventTarget instanceof Element)) return { mode: "insert" };
    const patternMedia = eventTarget.closest("[data-pattern-inline-media]");
    if (patternMedia) {
      const block = patternMedia.closest("[data-folio-pattern]");
      if (block?.dataset.instanceId) {
        return {
          mode: "pattern",
          instanceId: block.dataset.instanceId,
          kind: patternMedia.dataset.patternInlineMedia,
          index: Number(patternMedia.dataset.patternIndex),
        };
      }
    }
    const figure = eventTarget.closest("[data-folio-asset], [data-image-block]");
    if (figure && writerMount.contains(figure)) return { mode: "replace", figure };
    return { mode: "insert" };
  };

  const applyWriterAssetPlacement = (asset, target, extraNote = "") => {
    if (!writerEditor) return;
    if (target.mode === "pattern") {
      patternAssetTarget = {
        instanceId: target.instanceId,
        kind: target.kind,
        index: target.index,
      };
      replacingImage = null;
      chooseAsset(asset.id);
      return;
    }
    if (target.mode === "replace" && target.figure) {
      selectWriterNode(writerEditor, target.figure, "assetBlock");
      const previous = selectedWriterNode(writerEditor)?.attrs || {};
      updateSelectedWriterNode(writerEditor, "assetBlock", {
        assetId: asset.id,
        src: asset.src,
        alt: asset.alt,
        title: asset.title,
        width: previous.width || "50",
        crop: previous.crop || "original",
        focal: previous.focal || "center",
        wrap: previous.wrap || "none",
        localStaged: Boolean(asset.localStaged),
        contentHash: asset.contentHash || null,
      });
      showToast(`Replaced image with ${asset.filename || asset.title}.${extraNote}`);
      return previous.instanceId;
    }
    const instanceId = insertWriterAsset(writerEditor, asset);
    showToast(`Added ${asset.filename || asset.title}.${extraNote}`);
    return instanceId;
  };

  handleLocalImageDrop = async (event, editor) => {
    if (!editor || currentSurface !== "write" || localImageDropBusy) return;
    const dataTransfer = event.dataTransfer;
    const file = dataTransfer?.files?.[0];
    const snapshotAssetId = writerLocalAssetDragId(dataTransfer);
    if (!file && !snapshotAssetId) return;
    localImageDropBusy = true;
    try {
      const target = resolveWriterImageDropTarget(event);
      clearWriterFileDropTargets();

      if (snapshotAssetId && !file) {
        const asset = assetById(snapshotAssetId);
        if (!asset) {
          showToast("That snapshot asset is not available for local placement.");
          return;
        }
        const pos = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (target.mode === "insert" && pos) editor.chain().focus().setTextSelection(pos.pos).run();
        applyWriterAssetPlacement(asset, target);
        return;
      }

      const staged = await stageWriterLocalImage(file);
      if (!staged) return;
      const extraNote = " It stays in this browser."
        + (staged.gifOverThreshold ? " Large GIFs are not uploaded." : "");
      const pos = editor.view.posAtCoords({ left: event.clientX, top: event.clientY });
      const place = () => {
        const current = assetById(staged.asset.id) || staged.asset;
        if (target.mode === "insert" && pos) editor.chain().focus().setTextSelection(pos.pos).run();
        applyWriterAssetPlacement(current, target, extraNote);
      };
      if (!String(staged.asset.alt || "").trim()) askForNewFigureAlt(staged.asset, place);
      else place();
    } catch {
      showToast("The image could not be kept in this browser, so it was not placed.");
    } finally {
      localImageDropBusy = false;
    }
  };

  const applyPatternInstance = (instanceId, attrs) => {
    if (!writerEditor || !instanceId || !attrs) return false;
    let position = null;
    writerEditor.state.doc.descendants((node, pos) => {
      if (position !== null) return false;
      if (node.type.name === "patternBlock" && node.attrs.instanceId === instanceId) {
        position = pos;
        return false;
      }
    });
    if (position === null) return false;
    try {
      writerEditor.view.dispatch(writerEditor.state.tr.setNodeMarkup(position, undefined, attrs));
      return true;
    } catch {
      return false;
    }
  };

  const {
    resetPatternEditorState,
    renumberFaqEntries,
    showPatternGallery,
    showPatternEditor,
    insertPatternSection,
    explicitlyUpdatePattern,
    applyPattern,
    syncSharedSectionFromSelection: syncSharedSectionInDrawer,
  } = createPatternEditors({
    drawerBody,
    writerMount,
    openDrawer,
    closeDrawer,
    getDrawerMode: () => drawerMode,
    getCurrentSurface: () => currentSurface,
    getWriterEditor: () => writerEditor,
    clearEditorialStandardTargets: () => clearEditorialStandardTargets(),
    getKeyTakeawaysTarget: () => getKeyTakeawaysTarget(),
    clearKeyTakeawaysTarget: () => clearKeyTakeawaysTarget(),
    writerContentInsertPosition: (index) => writerContentInsertPosition(index),
    updateIssues: () => updateIssues(),
    flushIssues: () => flushIssues(),
    renderArticleHealth: (report) => renderArticleHealth(report),
    scheduleAutoSave: () => scheduleAutoSave(),
    showToast,
    getCenterFilesystem: () => centerFolderContext?.filesystem || null,
    getArticleDocument: () => writerDocumentJSON(),
    applyPatternInstance,
    assetById,
    openAssetPicker: (target) => showAssetPicker({ patternTarget: target }),
  });
  openPatternEditor = showPatternEditor;
  syncSharedSectionFromSelection = syncSharedSectionInDrawer;

  const openManagedDialog = (managedElement) => {
    lastManagedElement = managedElement;
    managedNote.value = "";
    const details = managedDialog.querySelectorAll("dd");
    const sectionTitle = managedElement?.closest(".article-section")?.querySelector("h2")?.textContent?.trim() || "Article opening";
    if (details[0]) details[0].textContent = articleTitle.textContent;
    if (details[1]) details[1].textContent = sectionTitle;
    managedDialog.showModal();
    managedNote.focus();
  };

  const clipboardWrite = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.append(helper);
      helper.select();
      const result = document.execCommand("copy");
      helper.remove();
      return result;
    }
  };

  const copyContext = async () => {
    const note = managedNote.value.trim() || "Describe the requested managed-content change.";
    const sectionTitle = lastManagedElement?.closest(".article-section")?.querySelector("h2")?.textContent?.trim() || "Article opening";
    const context = [
      "Minimus Folio managed-content request",
      `Article: ${articleTitle.textContent}`,
      `Section: ${sectionTitle}`,
      "Element: Managed block (protected)",
      `Request: ${note}`,
    ].join("\n");
    const copied = await clipboardWrite(context);
    if (copied) {
      recordActivity({
        kind: "decision",
        title: "Prepared managed-content request",
        body: `${sectionTitle}: ${note}`,
      });
      pushHistory({ preserveReview: true });
    }
    managedDialog.close();
    if (copied) flushAutoSave();
    showToast(
      copied
        ? "Context copied. Nothing was sent."
        : "Could not copy in this browser. Nothing was sent.",
    );
  };

  const loadSavedDraft = (documentId = currentDocumentId) => {
    if (!demoStorage) return;
    try {
      const stored = demoStorage.getItem(storageKey(documentId));
      const storedWorkflow = demoStorage.getItem(workflowStorageKey(documentId));
      const storedTitle = demoStorage.getItem(titleStorageKey(documentId));
      if (stored) {
        canvas.innerHTML = stored;
        hasSavedDraft = true;
      }
      if (storedWorkflow) {
        workflow = normalizeWorkflow(JSON.parse(storedWorkflow));
        hasSavedDraft = true;
      }
      if (storedTitle !== null) {
        currentTitle = storedTitle;
        savedTitle = storedTitle;
        hasSavedTitle = true;
      }
      commentCounter = workflow.comments.reduce((highest, comment) => {
        const match = comment.id.match(/^comment-(\d+)$/);
        return match ? Math.max(highest, Number(match[1]) + 1) : highest;
      }, 1);
      activityCounter = workflow.activity.reduce((highest, entry) => {
        const match = entry.id.match(/^activity-(\d+)$/);
        return match ? Math.max(highest, Number(match[1]) + 1) : highest;
      }, 1);
    } catch {
      showToast("Browser-local storage is unavailable; the built-in sample is still usable.");
    }
  };

  const syncDraftCardStatus = (documentId, label) => {
    const text = label || "";
    const show = text !== "" && text !== "Not saved";
    document.querySelectorAll(`[data-draft-state="${documentId}"]`).forEach((element) => {
      element.hidden = !show;
      element.textContent = show ? text : "";
    });
  };

  const captureDocumentState = () => {
    const state = {
      html: currentHTML(),
      initialHTML,
      savedHTML,
      workflow: normalizeWorkflow(workflow),
      savedWorkflowJSON,
      initialWorkflowJSON,
      hasSavedDraft,
      commentCounter,
      activityCounter,
      saveLabel: saveState.textContent,
      title: currentTitle,
      initialTitle,
      savedTitle,
      hasSavedTitle,
      writerContent: writerEditor?.getJSON() || null,
      writerInitialContent,
      writerInitialJSON,
      writerSavedJSON,
      writerHasSavedDraft,
      lastMappedReviewHTML,
      lastPreviewFingerprint,
      lastPreviewStats,
      lastPreviewTitle,
      contentGeneration,
      savedContentGeneration,
      initialContentGeneration,
      previewContentGeneration,
      previewBuilt,
      workflowGeneration,
      savedWorkflowGeneration,
      initialWorkflowGeneration,
    };
    documentStates.set(currentDocumentId, state);
    syncDraftCardStatus(currentDocumentId, state.saveLabel);
    return state;
  };

  const createDocumentState = (documentId, unsaved = null) => {
    const config = articleConfigs[documentId];
    const baseWorkflow = defaultWorkflow(documentId);
    // The canvas and workflow are borrowed below. The open draft can still be edited
    // and saved while the next one loads its images, so both are put back.
    const liveWorkflow = workflow;
    const liveCanvas = [...canvas.childNodes];
    canvas.innerHTML = config.baseHTML;
    workflow = baseWorkflow;
    normalizeListItems();
    hydrateAssets();
    assignStableAnchors();
    const normalizedInitialHTML = currentHTML();
    const normalizedInitialWriterContent = config.initialWriterContent || reviewCanvasToWriterHTML(canvas, assetById);
    let activeHTML = normalizedInitialHTML;
    let activeWorkflow = baseWorkflow;
    let stored = null;
    let storedWorkflow = null;
    let storedWriter = null;
    let storedTitle = null;
    try {
      rememberStoredCopy(documentId);
      stored = demoStorage?.getItem(storageKey(documentId)) || null;
      storedWorkflow = demoStorage?.getItem(workflowStorageKey(documentId)) || null;
      const writerValue = demoStorage?.getItem(writerStorageKey(documentId));
      if (writerValue) storedWriter = readStoredWriterDocument(documentId, writerValue);
      storedTitle = demoStorage?.getItem(titleStorageKey(documentId)) ?? null;
    } catch {
      // The browser-local fixture remains available when storage is unavailable.
    }
    if (unsaved) {
      try {
        storedWriter = backfillWriterDefinitionReceipts(JSON.parse(unsaved.writer));
        storedTitle = unsaved.title;
        storedWorkflow = unsaved.workflow;
      } catch {
        unsaved = null;
      }
    }
    if (stored) activeHTML = stored;
    if (storedWorkflow) {
      try {
        activeWorkflow = normalizeWorkflow(JSON.parse(storedWorkflow));
      } catch {
        activeWorkflow = baseWorkflow;
      }
    }
    canvas.innerHTML = activeHTML;
    normalizeListItems();
    hydrateAssets();
    assignStableAnchors();
    const activeWriterContent = storedWriter
      || (stored ? reviewCanvasToWriterHTML(canvas, assetById) : normalizedInitialWriterContent);
    const activeTitle = storedTitle !== null ? storedTitle : config.title;
    const hasAnySavedDraft = Boolean(stored || storedWorkflow || storedWriter || storedTitle !== null);
    const nextCommentCounter = activeWorkflow.comments.reduce((highest, comment) => {
      const match = comment.id.match(/^comment-(\d+)$/);
      return match ? Math.max(highest, Number(match[1]) + 1) : highest;
    }, 1);
    const nextActivityCounter = activeWorkflow.activity.reduce((highest, entry) => {
      const match = entry.id.match(/^activity-(\d+)$/);
      return match ? Math.max(highest, Number(match[1]) + 1) : highest;
    }, 1);
    const state = {
      html: activeHTML,
      initialHTML: normalizedInitialHTML,
      savedHTML: stored ? activeHTML : normalizedInitialHTML,
      workflow: activeWorkflow,
      savedWorkflowJSON: JSON.stringify(stored || storedWorkflow ? activeWorkflow : baseWorkflow),
      initialWorkflowJSON: JSON.stringify(baseWorkflow),
      hasSavedDraft: Boolean(stored || storedWorkflow),
      commentCounter: nextCommentCounter,
      activityCounter: nextActivityCounter,
      saveLabel: hasAnySavedDraft ? "Saved in this browser" : "Not saved",
      title: activeTitle,
      initialTitle: config.title,
      savedTitle: storedTitle !== null ? storedTitle : config.title,
      hasSavedTitle: storedTitle !== null,
      writerContent: activeWriterContent,
      writerInitialContent: normalizedInitialWriterContent,
      writerInitialJSON: "",
      writerSavedJSON: "",
      writerHasSavedDraft: Boolean(storedWriter || stored),
      lastMappedReviewHTML: "",
      lastPreviewFingerprint: "",
      lastPreviewStats: "",
      lastPreviewTitle: "",
      // Never equal to a draft, so the restored edits count as edits.
      ...(unsaved ? {
        writerSavedJSON: "unsaved",
        unsaved: { changedElsewhere: unsaved.base !== contentFingerprint(seenCopies.get(documentId) || null) },
      } : {}),
    };
    workflow = liveWorkflow;
    canvas.replaceChildren(...liveCanvas);
    documentStates.set(documentId, state);
    syncDraftCardStatus(documentId, state.saveLabel);
    return state;
  };

  const renderArticleMeta = (element, value) => {
    if (!element) return;
    const [readingTime, updated] = String(value).split(/\s+·\s+/, 2);
    if (!updated) {
      element.textContent = value;
      return;
    }
    const reading = document.createElement("span");
    reading.className = "reading-time";
    const clock = document.createElement("span");
    clock.className = "reading-time__clock";
    clock.setAttribute("aria-hidden", "true");
    reading.append(clock, readingTime);
    const update = document.createElement("span");
    update.textContent = updated;
    element.replaceChildren(reading, update);
  };


  const updateArticleChrome = (documentId, title = currentTitle) => {
    const config = articleConfigs[documentId];
    articleBreadcrumb.textContent = config.breadcrumb;
    articleKicker.textContent = config.kicker;
    renderArticleMeta(articleMeta, config.meta);
    writerBreadcrumb.textContent = config.breadcrumb;
    writerKicker.textContent = config.kicker;
    renderArticleMeta(writerMeta, config.meta);
    currentTitle = typeof title === "string" ? title : config.title;
    syncTitleChrome({ includeWriter: true });
    configureTitleEditing();
  };

  const restoreWriterState = (state) => {
    writerInitialContent = state.writerInitialContent || reviewCanvasToWriterHTML(canvas, assetById);
    mountWriter(state.writerInitialJSON ? JSON.parse(state.writerInitialJSON) : writerInitialContent);
    writerInitialJSON = state.writerInitialJSON || writerJSON();
    const activeContent = state.writerContent || writerInitialContent;
    const activeKey = typeof activeContent === "string" ? activeContent : JSON.stringify(activeContent);
    if (activeKey !== writerInitialJSON) mountWriter(activeContent);
    writerHasSavedDraft = Boolean(state.writerHasSavedDraft);
    writerSavedJSON = state.writerSavedJSON
      || (writerHasSavedDraft ? writerJSON() : writerInitialJSON);
    lastMappedReviewHTML = state.lastMappedReviewHTML || "";
    lastPreviewFingerprint = state.lastPreviewFingerprint || "";
    lastPreviewStats = state.lastPreviewStats || "";
    lastPreviewTitle = state.lastPreviewTitle || "";
    if (lastMappedReviewHTML) {
      canvas.innerHTML = lastMappedReviewHTML;
      lockPreviewSubtree(canvas);
    }
    updateWriterStats();
    updatePreviewStaleness();
  };

  const syncSurfaceControl = () => {
    document.querySelectorAll('.surface-switch [data-surface]').forEach((button) => {
      const active = button.dataset.surface === currentSurface;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };

  const relatedArticlesForPreview = () => {
    const names = relatedArticleNames(centerFolderSessions.get(currentDocumentId)?.metadata?.related);
    const records = centerFolderContext?.articles || [];
    const items = [];
    const seen = new Set();
    for (const name of names) {
      const match = records.find((row) => row.id !== currentDocumentId && (row.id === name || row.path === name));
      const href = match?.path || "";
      const title = match?.title || "";
      if (!href || !title || seen.has(href)) continue;
      seen.add(href);
      items.push({ title, href });
    }
    return items;
  };

  const applyWriterPreviewLayout = () => {
    if (!pageFrame) return;
    const preview = centerFolderContext?.layout === "preview";
    if (preview) pageFrame.dataset.layout = "preview";
    else delete pageFrame.dataset.layout;
    const related = pageFrame.querySelector("[data-related-articles]");
    const figure = pageFrame.querySelector("[data-preview-figure]");
    if (related) {
      related.hidden = !preview;
      const list = related.querySelector("[data-related-articles-list]");
      if (list) {
        list.replaceChildren(...relatedArticlesForPreview().map((item) => {
          const row = document.createElement("li");
          const link = document.createElement("a");
          link.href = item.href;
          link.textContent = item.title;
          row.append(link);
          return row;
        }));
      }
    }
    if (figure) {
      figure.hidden = !preview;
      const slot = preview ? previewFigureSlot(centerFolderContext?.screenshotSlots || [], currentDocumentId) : null;
      const src = slot?.hash ? centerFolderContext?.screenshotUrls?.get(slot.hash) || "" : "";
      const model = previewFigureContent({ slot, src });
      const image = figure.querySelector("img");
      const caption = figure.querySelector("figcaption");
      if (model.empty) image?.remove();
      else {
        const shown = image || document.createElement("img");
        shown.src = model.src;
        shown.alt = model.alt;
        if (!image) figure.prepend(shown);
      }
      figure.dataset.alt = model.alt;
      if (caption) caption.textContent = model.alt;
    }
  };

  const showSurface = (surface, { preserveDrawer = false } = {}) => {
    currentSurface = surface === "preview" ? "preview" : "write";
    writerSurface.hidden = currentSurface !== "write";
    pageFrame.hidden = currentSurface !== "preview";
    syncSurfaceControl();
    document.querySelectorAll("[data-preview-only]").forEach((element) => {
      element.hidden = currentSurface !== "preview";
    });
    hideImageToolbar();
    closeLinkEditor({ restore: false });
    if (!preserveDrawer) { closeDrawer(); updateIssues(); }
    updateSaveState();
    updateReviewUI();
    updateWriterToolbar();
    updateHistoryButtons();
    updatePreviewStaleness();
    applyWriterPreviewLayout();
  };

  const refreshPreview = () => {
    if (!writerEditor) return false;
    const builtGeneration = contentGeneration;
    const documentJSON = writerDocumentJSON();
    const { fragment, stats } = writerDocumentToReviewFragment(documentJSON, writerEditor.schema, assetById);
    canvas.replaceChildren(fragment);
    normalizeListItems();
    hydrateAssets();
    assignStableAnchors();
    lockPreviewSubtree(canvas);
    updateJumpLinks();
    lastMappedReviewHTML = currentHTML();
    lastPreviewFingerprint = `${writerJSON(documentJSON)}\n${currentTitle}`;
    previewContentGeneration = builtGeneration;
    previewBuilt = true;
    lastPreviewStats = `${stats.headings} headings · ${stats.assets} images · ${stats.patterns} section patterns · ${stats.managed} managed · ${stats.tables} tables${stats.fallbacks ? ` · ${stats.fallbacks} needs attention` : ""}`;
    syncTitleChrome({ includePreview: true });
    lastPreviewTitle = articleTitle.textContent || currentTitle;
    showSurface("preview");
    captureDocumentState();
    updateIssues();
    return true;
  };

  const setSurface = (surface, options = {}) => {
    if (surface === "review") {
      openReviewDialog();
      return true;
    }
    if (surface === "preview") {
      const guided = currentDocumentId === "existing" && !demoPathDismissed && demoPathStep() === "preview";
      const built = previewBuildState() !== "never_built" || refreshPreview();
      showSurface("preview");
      // On the guided path, start at the top so the corrected sentence is in view.
      if (guided) window.scrollTo(0, 0);
      markDemoPath("previewed");
      return built;
    }
    showSurface("write", options);
    return true;
  };

  const editPreviewSection = (anchor) => {
    if (!anchor) return false;
    showSurface("write");
    const heading = writerMount.querySelector(`h2[data-stable-anchor="${CSS.escape(anchor)}"], h3[data-stable-anchor="${CSS.escape(anchor)}"]`);
    if (!heading) {
      showToast("That stale Preview section no longer exists in Write.");
      return true;
    }
    let headingPosition = null;
    writerEditor.state.doc.descendants((node, position) => {
      if (headingPosition !== null || node.type.name !== "heading" || node.attrs?.stableAnchor !== anchor) return;
      headingPosition = position + 1;
    });
    window.requestAnimationFrame(() => {
      heading.scrollIntoView({ block: "center", behavior: "smooth" });
      if (headingPosition !== null) writerEditor.chain().focus().setTextSelection(headingPosition).run();
    });
    return true;
  };

  const startedByForm = document.querySelector("[data-started-by]");
  const startedByName = startedByForm?.querySelector("[data-started-by-name]");
  const draftAsksWhoStarted = (documentId) => isCustomDraftId(documentId)
    || documentId === "scratch"
    || templateDocument(documentId);
  // The name helps people who share a center. The hosted demo has one visitor, so it does not ask.
  const localCopy = ["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname);
  const offerStartedBy = () => {
    if (!startedByForm) return;
    const show = (localCopy || Boolean(centerFolderContext))
      && draftAsksWhoStarted(currentDocumentId) && !hasStartedByNote(workflow);
    startedByForm.hidden = !show;
  };
  const writeStartedBy = (name) => {
    if (!draftAsksWhoStarted(currentDocumentId) || hasStartedByNote(workflow)) {
      if (startedByForm) startedByForm.hidden = true;
      return;
    }
    const clean = String(name || "").replace(/\s+/g, " ").trim().slice(0, 80);
    recordActivity({
      kind: "decision",
      title: STARTED_BY_TITLE,
      body: clean ? `${clean} · Writer` : "Writer",
    });
    if (startedByForm) startedByForm.hidden = true;
    updateReviewUI();
    saveLocal({ announce: false });
    captureDocumentState();
    showToast(clean ? `Started by ${clean}.` : "Saved this draft as started in Writer.");
  };
  startedByForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    writeStartedBy(startedByName?.value || "");
  });
  startedByForm?.querySelector("[data-started-by-skip]")?.addEventListener("click", () => writeStartedBy(""));

  const switchDocument = (documentId, { hydrateWriter = true, forceFreshState = false, closeArticles = true, cancelled = null, restoreUnsaved = !forceFreshState } = {}) => {
    if (!articleConfigs[documentId]) return;
    if (documentId === "lay-out-the-details") storeArticleProfile(documentId, { profile: REFERENCE_PROFILE });
    flushAutoSave();
    cancelHealthCheck();
    captureDocumentState();
    if (forceFreshState) {
      documentStates.delete(documentId);
    }
    dropOutdatedState(documentId);
    titleRenameActive = false;
    titleRenameStart = "";
    const state = documentStates.get(documentId)
      || createDocumentState(documentId, restoreUnsaved ? readUnsavedCopy(documentId) : null);
    const restoreDocument = () => {
      invalidateRevisionBaselineCache(documentId);
      const seededApproved = seedApprovedRevisionBaseline(documentId);
      if (seededApproved) revisionBaselineSelection = "baseline";
      else if (currentDocumentId !== documentId) revisionBaselineSelection = isBlankLikeDocument(documentId) ? "checkpoint" : "baseline";
      currentDocumentId = documentId;
      const draftQuery = documentId === "new" ? "template"
        : documentId === "scratch" ? "blank"
          : isCustomDraftId(documentId) || isCenterArticleId(documentId) ? documentId
            : templateDocument(documentId) ? documentId
              : "blank";
      const route = guides.find(g => g.id === documentId)?.path || `/?draft=${draftQuery}`;
      window.history.replaceState(null, "", appRoute(route));
      initialHTML = state.initialHTML;
      savedHTML = state.savedHTML;
      workflow = normalizeWorkflow(state.workflow);
      savedWorkflowJSON = state.savedWorkflowJSON;
      initialWorkflowJSON = state.initialWorkflowJSON;
      hasSavedDraft = state.hasSavedDraft;
      commentCounter = state.commentCounter;
      activityCounter = state.activityCounter || 1;
      currentTitle = state.title;
      initialTitle = state.initialTitle;
      savedTitle = state.savedTitle;
      hasSavedTitle = state.hasSavedTitle;
      restoreState({ html: state.html, workflow, title: state.title });
      restoreWriterState(state);
      if (writerInitialJSON) {
        ensureRevisionBaseline(documentId, JSON.parse(writerInitialJSON), articleConfigs[documentId].title);
      }
      updateArticleChrome(documentId, state.title);
      applyDocumentGenerations(state);
      const { unsaved } = state;
      delete state.unsaved;
      if (unsaved) {
        noteContentEdit();
        noteWorkflowEdit();
      }
      updateHistoryButtons();
      updateSaveState();
      updateReviewUI();
      setSurface("write");
      if (closeArticles && articlesDialog.open) articlesDialog.close();
      captureDocumentState();
      if (unsaved) {
        showToast("Brought back edits that were not saved before the page reloaded.");
        saveLocal({ separate: unsaved.changedElsewhere });
      } else if (restoreUnsaved && failedSaves.has(documentId)) {
        // There may be room for it now.
        saveLocal({ announce: false });
      }
      if (isBlankLikeDocument(documentId) && !state.title) writerTitle.focus();
      offerStartedBy();
    };
    if (hydrateWriter && state.writerHasSavedDraft && state.writerContent) {
      return hydrateLocalWriterDocument(state.writerContent).then((hydrated) => {
        if (cancelled?.()) return;
        state.writerContent = hydrated;
        restoreDocument();
      });
    }
    restoreDocument();
  };

  writerTitle.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (currentDocumentId === "existing" && titleRenameActive) {
        finishTitleRename({ moveToBody: true });
        return;
      }
      writerEditor?.commands.focus("start");
    }
    if (event.key === "Escape" && titleRenameActive) {
      event.preventDefault();
      cancelTitleRename();
      return;
    }
    if (event.key === "Escape") writerTitle.blur();
  });

  renameTitleButton?.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });

  writerTitle.addEventListener("input", () => {
    noteContentEdit();
    currentTitle = writerTitle.textContent.replaceAll("\u00a0", " ");
    syncTitleChrome();
    markDraft();
    updateIssues();
    scheduleAutoSave();
    updatePreviewStaleness();
  });

  writerTitle.addEventListener("blur", () => {
    if (currentDocumentId === "existing" && titleRenameActive) {
      finishTitleRename();
      return;
    }
    const normalizedTitle = normalizeArticleTitle(currentTitle);
    if (normalizedTitle !== currentTitle) noteContentEdit();
    currentTitle = normalizedTitle;
    syncTitleChrome({ includeWriter: true });
    updatePreviewStaleness();
    updateIssues();
    scheduleAutoSave();
    captureDocumentState();
  });

  const modalDialogs = [managedDialog, articlesDialog, reviewDialog, assetInspector].filter(Boolean);
  const modalOpen = () => modalDialogs.some((dialog) => dialog.open);
  const setMobileHeaderDisclosure = (open, { restoreFocus = false } = {}) => {
    if (!mobileHeaderPanel || !mobileHeaderTrigger) return;
    mobileHeaderPanel.hidden = !open;
    mobileHeaderTrigger.setAttribute("aria-expanded", String(open));
    if (!open) closeChangelog();
    if (restoreFocus) mobileHeaderTrigger.focus();
  };
  const syncMobileHeaderDisclosure = () => {
    const preserveFocusedControl = Boolean(mobileHeaderDisclosure?.contains(document.activeElement));
    setMobileHeaderDisclosure(!mobileHeaderMedia.matches || preserveFocusedControl);
  };
  syncMobileHeaderDisclosure();
  mobileHeaderMedia.addEventListener("change", syncMobileHeaderDisclosure);
  for (const dialog of modalDialogs) {
    const outside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom);
    };
    let backdropPointer = false;
    dialog.addEventListener("pointerdown", (event) => { backdropPointer = outside(event); });
    dialog.addEventListener("pointercancel", () => { backdropPointer = false; });
    dialog.addEventListener("click", (event) => {
      const dismiss = backdropPointer && outside(event);
      backdropPointer = false;
      if (!dismiss) return;
      // Keep a backdrop click from also dismissing the drawer behind a modal.
      event.stopPropagation();
      dialog.close();
    });
  }
  // Capture before a trigger can open the drawer, and ignore drags begun inside it.
  let outsideDrawerPointer = false;
  document.addEventListener("pointerdown", (event) => {
    outsideDrawerPointer = !drawer.hidden && !drawer.contains(event.target)
      && !modalOpen() && linkEditor.hidden
      && !event.target.closest("[data-changelog-shell]");
  }, true);
  document.addEventListener("pointercancel", () => { outsideDrawerPointer = false; });
  document.addEventListener("click", (event) => {
    const dismiss = outsideDrawerPointer;
    outsideDrawerPointer = false;
    if (dismiss && !drawer.hidden && !drawer.contains(event.target) && !modalOpen()
      && linkEditor.hidden && !event.target.closest("[data-changelog-shell]")) closeDrawer();
  }, true);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && changelogPopover && !changelogPopover.hidden) {
      event.preventDefault();
      closeChangelog({ restoreFocus: true });
      return;
    }
    if (event.key === "Escape" && mobileHeaderMedia.matches && mobileHeaderPanel && !mobileHeaderPanel.hidden) {
      event.preventDefault();
      setMobileHeaderDisclosure(false, { restoreFocus: true });
      return;
    }
    if (
      event.key === "Escape"
      && !drawer.hidden
      && linkEditor.hidden
      && !managedDialog.open
      && !articlesDialog.open
      && !reviewDialog.open
      && !assetInspector?.open
    ) {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
    if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  });

  document.addEventListener("click", (event) => {
    if (mobileHeaderMedia.matches && mobileHeaderPanel && !mobileHeaderPanel.hidden && !mobileHeaderDisclosure.contains(event.target)) {
      setMobileHeaderDisclosure(false);
    }
    if (!event.target.closest("[data-changelog-shell]") && changelogPopover && !changelogPopover.hidden) {
      closeChangelog();
    }
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) {
      if (!event.target.closest("[data-image-block], [data-image-toolbar]")) hideImageToolbar();
      return;
    }

    if (action === "articles") {
      if (mobileHeaderMedia.matches) setMobileHeaderDisclosure(false);
      openArticlesDialog();
    }
    if (action === "open-site-design") {
      void openSiteDesign();
    }
    if (action === "toggle-mobile-header") setMobileHeaderDisclosure(mobileHeaderPanel.hidden);
    if (action === "toggle-changelog") toggleChangelog();
    if (action === "close-changelog") closeChangelog({ restoreFocus: true });
    if (action === "edit-existing-article") switchDocument("existing");
    if (action === "create-from-template") {
      const documentId = event.target.closest("[data-action]")?.dataset.documentId;
      switchDocument(templateDocument(documentId) ? documentId : "new");
    }
    if (action === "create-from-scratch") switchDocument("scratch");
    if (action === "new-custom-draft") void createNewCustomDraft();
    if (action === "new-support-draft") {
      void createNewCustomDraft({
        title: "Support article",
        documentJSON: supportDocument(),
        profile: { profile: SUPPORT_PROFILE, confidence: "work-in-progress" },
      });
    }
    if (action === "duplicate-current-draft") void duplicateDraft(currentDocumentId);
    if (action === "undo") undo();
    if (action === "redo") redo();
    if (action === "reset") resetLocal();
    if (action === "import-draft") articlesImportInput?.click();
    if (action === "rename-title") toggleTitleRename();
    if (action === "insert-image") showAssetPicker();
    if (action === "insert-pattern") showPatternGallery();
    if (action === "find-related-links") showRelatedLinkFinder();
    if (action === "close-drawer") closeDrawer();
    const reviewDestinations = {
      issues: showIssuesDrawer,
      comments: openCommentsDrawer,
      activity: openActivityDrawer,
      "revision-compare": () => showRevisionCompare(event.target.closest("button")),
      "export-package": showExportPackage,
      "storyblok-export": showStoryblokExport,
    };
    if (Object.hasOwn(reviewDestinations, action)) openReviewDestination(action, reviewDestinations[action]);
    if (action === "revision-compare") markDemoPath("compared");
    if (action === "demo-path-next") runDemoPathStep();
    if (action === "back-to-review") {
      const originAction = drawerReviewAction;
      closeDrawer();
      openReviewDialog();
      reviewDialog.querySelector(`[data-action="${originAction}"]`)?.focus();
    }
    if (action === "refresh-preview") refreshPreview();
    if (action === "edit-section") editPreviewSection(event.target.closest("[data-edit-section]")?.dataset.editSection);
    if (action === "review") {
      openReviewDialog();
    }
    if (action === "dismiss-mapping") mappingReceipt.hidden = true;
    if (action === "mark-ready") markReadyLocally();
    if (action === "derived-details") {
      articleSettings.hidden = !articleSettings.hidden;
      articleSettingsButton.setAttribute("aria-expanded", String(!articleSettings.hidden));
    }
    if (action === "managed-help") openManagedDialog(event.target.closest("[data-managed-content]"));
    if (action === "copy-context") copyContext();
  });

  document.querySelectorAll("[data-preview]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-preview]").forEach((item) => item.classList.remove("is-active"));
      button.classList.add("is-active");
      pageFrame.classList.toggle("is-narrow", button.dataset.preview === "narrow");
      hideImageToolbar();
    });
  });

  document.querySelectorAll("[data-surface]").forEach((button) => {
    button.addEventListener("click", () => setSurface(button.dataset.surface));
  });

  reviewDialog.addEventListener("close", () => {
    reviewButton.setAttribute("aria-expanded", String(reviewDialog.open));
    updateHistoryButtons();
    // Native dialog focus restoration can run after openDrawer's timer. Transfer
    // focus at the close lifecycle boundary as well, without changing the draft.
    if (!reviewDialog.open && !drawer.hidden) drawer.querySelector("button:not([hidden]), input, textarea")?.focus();
  });

  articleSettings.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    articleSettings.hidden = true;
    articleSettingsButton.setAttribute("aria-expanded", "false");
    articleSettingsButton.focus();
  });

  linkEditor.addEventListener("click", (event) => {
    const action = event.target.closest("[data-link-action]")?.dataset.linkAction;
    if (action === "cancel") closeLinkEditor();
    if (action === "apply") applyLinkChange();
    if (action === "remove") applyLinkChange({ remove: true });
  });

  linkDestination.addEventListener("input", () => {
    linkError.hidden = true;
    linkError.textContent = "";
    linkDestination.removeAttribute("aria-invalid");
  });

  linkEditor.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeLinkEditor();
    }
    if (event.key === "Enter" && event.target === linkDestination) {
      event.preventDefault();
      applyLinkChange();
    }
  });

  const toolbarScrollButtons = [...document.querySelectorAll("[data-toolbar-scroll]")];
  const writerToolsRail = writerToolbar.closest(".writer-rail--tools");
  let phoneToolbarPositioned = false;
  const syncToolbarScroll = () => {
    const visible = writerToolbar.clientWidth > 0;
    const overflow = mobileHeaderMedia.matches && visible
      && writerToolbar.scrollWidth > writerToolbar.clientWidth + 1;
    toolbarScrollButtons.forEach((button) => {
      button.hidden = !overflow;
      button.disabled = button.dataset.toolbarScroll === "back"
        ? writerToolbar.scrollLeft <= 1
        : writerToolbar.scrollLeft + writerToolbar.clientWidth >= writerToolbar.scrollWidth - 1;
    });
    if (mobileHeaderMedia.matches && visible && !phoneToolbarPositioned) {
      phoneToolbarPositioned = true;
      // Keep the existing DOM/keyboard order; start the phone strip at formatting.
      const styleGroup = writerStyle.closest("[data-toolbar-group]");
      writerToolbar.scrollLeft += styleGroup.getBoundingClientRect().left
        - writerToolbar.getBoundingClientRect().left - 8;
    }
    markClippedToolbarControls();
    document.documentElement.style.setProperty("--writer-tools-h", `${writerToolsRail.offsetHeight}px`);
  };
  const markClippedToolbarControls = () => {
    const view = writerToolbar.getBoundingClientRect();
    const clipping = mobileHeaderMedia.matches && view.width > 40
      && writerToolbar.scrollWidth > writerToolbar.clientWidth + 1;
    for (const control of writerToolbar.querySelectorAll("button, select")) {
      const rect = control.getBoundingClientRect();
      const visibleWidth = Math.min(rect.right, view.right) - Math.max(rect.left, view.left);
      const sliver = rect.width > 0 && visibleWidth > 0 && visibleWidth <= rect.width - visibleWidth;
      const clipped = clipping && control !== document.activeElement && sliver;
      control.classList.toggle("is-toolbar-clipped", clipped);
      if (clipped) control.tabIndex = -1;
      else if (control.tabIndex === -1) control.removeAttribute("tabindex");
    }
  };
  toolbarScrollButtons.forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      const direction = button.dataset.toolbarScroll === "back" ? -1 : 1;
      writerToolbar.scrollBy({ left: direction * writerToolbar.clientWidth * 0.75, behavior: "instant" });
    });
  });
  writerToolbar.addEventListener("scroll", syncToolbarScroll, { passive: true });
  new ResizeObserver(syncToolbarScroll).observe(writerToolsRail);
  mobileHeaderMedia.addEventListener("change", () => {
    phoneToolbarPositioned = false;
    if (!mobileHeaderMedia.matches) writerToolbar.scrollLeft = 0;
    syncToolbarScroll();
  });
  syncToolbarScroll();

  writerToolbar.addEventListener("mousedown", (event) => {
    if (event.target.closest("button")) event.preventDefault();
  });

  writerToolbar.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const currentControl = event.target.closest("button, select");
    if (!currentControl || !writerToolbar.contains(currentControl)) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const controls = [...writerToolbar.querySelectorAll("button:not(:disabled), select:not(:disabled)")]
      .filter((control) => control === currentControl || !control.classList.contains("is-toolbar-clipped"));
    const currentIndex = controls.indexOf(currentControl);
    if (currentIndex < 0 || controls.length === 0) return;
    event.preventDefault();
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? controls.length - 1
        : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + controls.length) % controls.length;
    controls[nextIndex].focus({ preventScroll: true });
    controls[nextIndex].scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
  });

  writerToolbar.addEventListener("click", (event) => {
    const command = event.target.closest("[data-writer-command]")?.dataset.writerCommand;
    if (!command || !writerEditor) return;
    if (command === "bold") writerEditor.chain().focus().toggleBold().run();
    if (command === "italic") writerEditor.chain().focus().toggleItalic().run();
    if (command === "underline") writerEditor.chain().focus().toggleUnderline().run();
    if (command === "bullet-list") writerEditor.chain().focus().toggleBulletList().run();
    if (command === "ordered-list") writerEditor.chain().focus().toggleOrderedList().run();
    if (command === "link") openWriterLinkEditor();
    if (command === "clear-formatting") {
      writerEditor.chain().focus().command(({ tr }) => {
        closeHistory(tr);
        return true;
      }).unsetAllMarks().setParagraph().run();
    }
    if (command === "comment") openCommentsDrawer({ compose: true });
    updateWriterToolbar();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "k" || (!event.metaKey && !event.ctrlKey)) return;
    if (linkEditor.contains(event.target)) return;
    event.preventDefault();
    if (currentSurface === "write") openWriterLinkEditor();
  });

  writerStyle.addEventListener("change", (event) => {
    if (!writerEditor) return;
    const style = event.target.value;
    if (style === "heading-2") writerEditor.chain().focus().setHeading({ level: 2 }).run();
    else if (style === "heading-3") writerEditor.chain().focus().setHeading({ level: 3 }).run();
    else writerEditor.chain().focus().setParagraph().run();
    updateWriterToolbar();
  });


  imageToolbar.addEventListener("click", (event) => {
    const action = event.target.closest("[data-image-action]")?.dataset.imageAction;
    if (!action || !selectedImage) return;
    const figure = selectedImage;
    if (action === "replace") {
      showAssetPicker({ replace: figure });
      return;
    }
    if (action === "alt") {
      showLocalImageAltEditor(figure);
      return;
    }
    if (action === "layout") {
      showImageLayoutEditor(figure);
      return;
    }
    if (action === "adjust") {
      showImageAdjuster(figure);
      return;
    }
    if (action === "remove") {
      if (selectedImageSurface === "write") {
        selectWriterNode(writerEditor, figure, "assetBlock");
        writerEditor.chain().focus().deleteSelection().run();
        hideImageToolbar();
        updateIssues();
        showToast("Image removed");
      }
      return;
    }
  });

  drawerBody.addEventListener("click", (event) => {
    if (event.target.closest("[data-health-standard-action='key-takeaways']")) {
      offerKeyTakeaways();
      return;
    }
    if (event.target.closest("[data-health-standard-action='question-headings']")) {
      offerQuestionHeading();
      return;
    }
    if (event.target.closest("[data-health-standard-cancel='key-takeaways'], [data-health-standard-cancel='question-headings']")) {
      returnToWritingStandards();
      return;
    }
    if (event.target.closest("[data-add-faq-entry]")) {
      const list = drawerBody.querySelector("[data-faq-entry-list]");
      const row = faqEntryRow({}, list?.children.length || 0);
      list?.append(row);
      renumberFaqEntries();
      row.querySelector("[data-macro-field]")?.focus();
      return;
    }
    const removeFaq = event.target.closest("[data-remove-faq-entry]");
    if (removeFaq) {
      const rows = [...drawerBody.querySelectorAll("[data-faq-entry]")];
      const removedRow = removeFaq.closest("[data-faq-entry]");
      const removedIndex = rows.indexOf(removedRow);
      if (rows.length > 1) removedRow?.remove();
      renumberFaqEntries();
      const remainingRows = [...drawerBody.querySelectorAll("[data-faq-entry]")];
      const focusRow = remainingRows[Math.min(Math.max(removedIndex, 0), remainingRows.length - 1)];
      const nextRemove = focusRow?.querySelector("[data-remove-faq-entry]");
      (nextRemove?.disabled ? focusRow?.querySelector("[data-macro-field]") : nextRemove)?.focus();
      return;
    }
    const updatePatternInstance = event.target.closest("[data-explicit-update-pattern]")?.dataset.explicitUpdatePattern;
    if (updatePatternInstance) {
      explicitlyUpdatePattern(updatePatternInstance);
      return;
    }
    if (event.target.closest("[data-local-receipt-download]")) {
      downloadLocalReceipt();
      return;
    }
    const relatedLinkId = event.target.closest("[data-related-link-insert]")?.dataset.relatedLinkInsert;
    if (relatedLinkId) {
      insertRelatedLink(relatedLinkId);
      return;
    }
    const revisionBaseline = event.target.closest("[data-revision-baseline]")?.dataset.revisionBaseline;
    if (revisionBaseline) {
      revisionBaselineSelection = revisionBaseline;
      renderRevisionCompare();
      drawerBody.querySelector(`[data-revision-baseline="${revisionBaselineSelection}"]`)?.focus();
      return;
    }
    if (event.target.closest("[data-revision-checkpoint]")) {
      if (saveRevisionCheckpoint()) renderRevisionCompare();
      return;
    }
    const assetInspect = event.target.closest("[data-asset-inspect]")?.dataset.assetInspect;
    if (assetInspect) {
      showAssetInspector(assetInspect);
      return;
    }
    if (event.target.closest("[data-screenshot-picker-back]")) {
      const target = patternAssetTarget;
      if (target?.kind === "screenshot") {
        const block = target.instanceId
          ? writerMount.querySelector(`[data-instance-id="${CSS.escape(target.instanceId)}"]`)
          : null;
        patternAssetTarget = null;
        openPatternEditor(
          block && writerMount.contains(block) ? block : null,
          target.type || "navigation-procedure",
          target.values || {},
          target.insertionOrigin || null,
        );
      }
      return;
    }
    const assetChoice = event.target.closest("[data-asset-choice]")?.dataset.assetChoice;
    if (assetChoice) chooseAsset(assetChoice);
    const patternChoice = event.target.closest("[data-pattern-choice]")?.dataset.patternChoice;
    if (patternChoice) {
      if (isMacroLibraryPattern(patternChoice)) {
        showPatternEditor(
          null,
          patternChoice,
          null,
          WRITER_PATTERN_INSERTION_ORIGINS.writerSectionGallery,
        );
      } else {
        insertPatternSection(patternChoice);
      }
    }
    if (event.target.closest("[data-pattern-back]")) showPatternGallery();
    if (event.target.closest("[data-comment-add]")) addComment();
    if (event.target.closest("[data-activity-add]")) addActivityDecision();
    const activityCopy = event.target.closest("[data-activity-copy]")?.dataset.activityCopy;
    if (activityCopy) copyActivityContext(activityCopy);
    if (event.target.closest("[data-comment-cancel]")) {
      cancelCommentComposer();
      renderCommentsDrawer();
    }
    const commentResolve = event.target.closest("[data-comment-resolve]")?.dataset.commentResolve;
    if (commentResolve) setCommentStatus(commentResolve, "resolved");
    const commentReopen = event.target.closest("[data-comment-reopen]")?.dataset.commentReopen;
    if (commentReopen) setCommentStatus(commentReopen, "open");
    const suggestionAction = event.target.closest("[data-suggestion-action]")?.dataset.suggestionAction;
    if (suggestionAction) applySuggestion(suggestionAction);
    if (event.target.closest("[data-drawer-cancel]")) closeDrawer();
    if (event.target.closest("[data-apply-pattern]")) applyPattern();
    if (event.target.closest("[data-apply-question-heading]")) applyQuestionHeading();
    if (event.target.closest("[data-package-download]")) downloadArticlePackage();
    const imageHandoffDownload = event.target.closest("[data-image-handoff-download]");
    if (imageHandoffDownload) void prepareImageHandoff(imageHandoffDownload);
  });

  assetInspectorUse?.addEventListener("click", () => {
    const assetId = inspectedAssetId;
    assetInspector?.close();
    if (assetId) chooseAsset(assetId);
  });

  assetAltProposal?.addEventListener("click", async () => {
    const asset = assetById(inspectedAssetId);
    if (!asset || asset.localStaged) return;
    const proposal = [
      "Image alt proposal for human review",
      `Asset ID: ${asset.id}`,
      `Filename: ${asset.filename || "unavailable"}`,
      `Source alt: ${asset.alt || "missing"}`,
      "Proposed alt: [describe this image in its article context]",
    ].join("\n");
    showToast(await clipboardWrite(proposal) ? "Alt proposal copied for human review." : "Could not copy the alt proposal.");
  });

  assetInspector?.addEventListener("close", () => {
    inspectedAssetId = null;
  });

  writerOutlineLinks?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-writer-heading-index]");
    if (!button || !writerEditor) return;
    const heading = writerMount.querySelectorAll(".ProseMirror h2, .ProseMirror h3")[Number(button.dataset.writerHeadingIndex)];
    if (!heading) return;
    const position = writerEditor.view.posAtDOM(heading, 0) + 1;
    heading.scrollIntoView({ block: "center", behavior: "smooth" });
    writerEditor.chain().focus().setTextSelection(position).run();
  });

  const beginImageResize = (event) => {
    const handle = event.target.closest("[data-resize-handle]");
    if (!handle) return;
    event.preventDefault();
    const figure = handle.closest("[data-image-block]");
    const container = figure?.closest(".writer-document__body");
    if (!figure || !container) return;
    selectImage(figure);
    resizeSession = {
      figure,
      containerRect: container.getBoundingClientRect(),
      instanceId: figure.dataset.instanceId || null,
    };
    handle.setPointerCapture?.(event.pointerId);
    figure.classList.add("is-resizing");
  };

  writerMount.addEventListener("pointerdown", beginImageResize);

  window.addEventListener("pointermove", (event) => {
    if (!resizeSession) return;
    const rawPercent = ((event.clientX - resizeSession.containerRect.left) / resizeSession.containerRect.width) * 100;
    setImageWidth(resizeSession.figure, rawPercent);
    repositionSelectedImageToolbar();
  });

  window.addEventListener("pointerup", () => {
    if (!resizeSession) return;
    const { figure, instanceId } = resizeSession;
    figure.classList.remove("is-resizing");
    resizeSession = null;
    const updated = instanceId
      ? writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`)
      : null;
    if (updated) selectImage(updated);
  });

  writerMount.addEventListener("keydown", (event) => {
    const resizeHandle = event.target.closest("[data-resize-handle]");
    const selectedAsset = selectedWriterNode(writerEditor);
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    if (!resizeHandle && selectedAsset?.type.name !== "assetBlock") return;
    event.preventDefault();
    const figure = resizeHandle?.closest("[data-image-block]")
      || writerMount.querySelector(`[data-instance-id="${CSS.escape(selectedAsset.attrs.instanceId)}"]`);
    if (!figure) return;
    const currentIndex = imageWidths.indexOf(Number(figure.dataset.imageWidth || 50));
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = Math.min(imageWidths.length - 1, Math.max(0, currentIndex + direction));
    setImageWidth(figure, imageWidths[nextIndex]);
    showToast(`Image width set to ${imageWidths[nextIndex]}%.`);
  }, true);

  canvas.addEventListener("click", (event) => {
    if (currentSurface !== "preview") return;
    const link = event.target.closest("a");
    if (link) {
      const rawHref = link.getAttribute("href") || "";
      const targetGuide = guides.find((g) => link.href === location.origin + appRoute(g.path) || rawHref === g.path);
      if (!targetGuide) {
        event.preventDefault();
      } else if (appBasePath && rawHref === targetGuide.path) {
        event.preventDefault();
        window.open(appRoute(targetGuide.path), "_blank", "noopener,noreferrer");
      }
    }
    const managedHelp = event.target.closest('[data-action="managed-help"]');
    if (managedHelp) openManagedDialog(managedHelp.closest("[data-managed-content]"));
  });

  const markInlinePatternDirty = () => {
    noteContentEdit();
    markDraft();
    scheduleAutoSave();
    updatePreviewStaleness();
  };

  writerMount.addEventListener("mousedown", (event) => {
    const field = event.target.closest("[data-pattern-inline-field]");
    if (!field) return;
    event.stopPropagation();
    field.focus({ preventScroll: true });
  }, true);

  writerMount.addEventListener("input", (event) => {
    if (!event.target.closest("[data-pattern-inline-field]")) return;
    markInlinePatternDirty();
  }, true);

  writerMount.addEventListener("focusout", (event) => {
    const field = event.target.closest("[data-pattern-inline-field]");
    if (!field) return;
    const block = field.closest("[data-folio-pattern]");
    if (!block || (event.relatedTarget && block.contains(event.relatedTarget))) return;
    updateInlinePattern(block);
  }, true);

  writerMount.addEventListener("keydown", (event) => {
    const field = event.target.closest("[data-pattern-inline-field]");
    if (!field) return;
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      field.blur();
    }
  }, true);

  writerMount.addEventListener("paste", (event) => {
    if (!event.target.closest("[data-pattern-inline-field]")) return;
    event.preventDefault();
    const text = (event.clipboardData?.getData("text/plain") || "").replace(/\s+/g, " ");
    document.execCommand("insertText", false, text);
  }, true);

  writerMount.addEventListener("click", (event) => {
    const writerLink = event.target.closest("a");
    if (writerLink) {
      event.preventDefault();
      try {
        const from = writerEditor.view.posAtDOM(writerLink, 0);
        const to = writerEditor.view.posAtDOM(writerLink, writerLink.childNodes.length);
        writerEditor.commands.setTextSelection({ from, to });
      } catch {
        // The current editor selection remains the fallback context.
      }
      openWriterLinkEditor();
      return;
    }
    const figure = event.target.closest("[data-image-block]");
    if (figure) {
      selectImage(figure);
      return;
    }
    const directBlock = event.target.closest("[data-folio-pattern]");
    if (directBlock) {
      const type = directBlock.dataset.patternType || directBlock.dataset.pattern;
      if (event.target.closest("[data-pattern-add-step]")) {
        event.preventDefault();
        const stepCount = directBlock.querySelectorAll("[data-pattern-step]").length;
        if (type === "summary-with-steps" && stepCount >= 10) return;
        if (updateInlinePatternData(directBlock, (data) => ({
          ...data,
          steps: [...(data.steps || []), { instruction: "", assetId: "" }],
        }), `[data-pattern-step]:nth-child(${stepCount + 1}) [data-pattern-inline-field="step-instruction"]`)) showToast("Step added");
        return;
      }
      const removeStep = event.target.closest("[data-pattern-remove-step]");
      if (removeStep) {
        event.preventDefault();
        if (type === "summary-with-steps" && directBlock.querySelectorAll("[data-pattern-step]").length <= 2) return;
        const index = Number(removeStep.dataset.patternRemoveStep);
        if (updateInlinePatternData(directBlock, (data) => ({
          ...data,
          steps: (data.steps || []).filter((_, itemIndex) => itemIndex !== index),
        }), '[data-pattern-step] [data-pattern-inline-field="step-instruction"]')) showToast("Step removed");
        return;
      }
      const media = event.target.closest("[data-pattern-inline-media]");
      if (media) {
        event.preventDefault();
        const instanceId = directBlock.dataset.instanceId;
        const kind = media.dataset.patternInlineMedia;
        const index = Number(media.dataset.patternIndex);
        updateInlinePattern(directBlock);
        showAssetPicker({ patternTarget: { instanceId, kind, index } });
        return;
      }
    }
    const editPattern = event.target.closest("[data-edit-pattern]");
    if (editPattern) {
      const block = editPattern.closest("[data-folio-pattern]");
      selectWriterNode(writerEditor, block, "patternBlock");
      showPatternEditor(block);
    }
  });

  writerSurface?.addEventListener("dragover", (event) => {
    if (!writerLocalImageDragHasFiles(event.dataTransfer) && !writerLocalAssetDragActive(event.dataTransfer)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    clearWriterFileDropTargets();
    const target = resolveWriterImageDropTarget(event);
    if (target.figure) target.figure.classList.add("is-file-drop-target");
  }, true);
  writerSurface?.addEventListener("dragleave", (event) => {
    if (!(event.relatedTarget instanceof Node) || !writerSurface.contains(event.relatedTarget)) {
      clearWriterFileDropTargets();
    }
  });
  writerSurface?.addEventListener("drop", (event) => {
    if (!writerLocalImageDragHasFiles(event.dataTransfer) && !writerLocalAssetDragActive(event.dataTransfer) && !event.dataTransfer?.files?.length) {
      return;
    }
    event.preventDefault();
    void handleLocalImageDrop(event, writerEditor);
  }, true);

  managedDialog.addEventListener("close", () => {
    lastManagedElement?.focus?.();
  });

  const repositionSelectedImageToolbar = () => {
    if (!selectedImage || imageToolbar.hidden || !document.body.contains(selectedImage)) return;
    const rect = selectedImage.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
      hideImageToolbar();
      return;
    }
    placeFloatingToolbar(imageToolbar, rect);
  };

  window.addEventListener("scroll", () => {
    repositionSelectedImageToolbar();
  }, { passive: true });

  window.addEventListener("pagehide", flushAutoSave);
  window.addEventListener("beforeunload", (event) => {
    if (failedSaves.size) event.preventDefault();
  });

  window.addEventListener("resize", () => {
    repositionSelectedImageToolbar();
  });

  renderChangelog();
  hydrateAssets();
  normalizeListItems();
  assignStableAnchors();
  initialHTML = currentHTML();
  savedHTML = initialHTML;
  writerInitialContent = reviewCanvasToWriterHTML(canvas, assetById);
  mountWriter(writerInitialContent);
  writerInitialJSON = writerJSON();
  ensureRevisionBaseline(
    currentDocumentId,
    JSON.parse(writerInitialJSON),
    articleConfigs[currentDocumentId].title,
  );
  rememberStoredCopy(currentDocumentId);
  loadSavedDraft();
  normalizeListItems();
  hydrateAssets();
  assignStableAnchors();
  if (hasSavedDraft) {
    savedHTML = currentHTML();
    savedWorkflowJSON = workflowJSON();
  }
  let storedWriterContent = null;
  try {
    const storedWriter = demoStorage?.getItem(writerStorageKey(currentDocumentId));
    if (storedWriter) storedWriterContent = readStoredWriterDocument(currentDocumentId, storedWriter);
  } catch {
    // The normalized review fixture remains available.
  }
  mountWriter(storedWriterContent || (hasSavedDraft ? reviewCanvasToWriterHTML(canvas, assetById) : writerInitialContent));
  writerHasSavedDraft = Boolean(storedWriterContent || hasSavedDraft);
  writerSavedJSON = writerHasSavedDraft ? writerJSON() : writerInitialJSON;
  let writerHydration = Promise.resolve();
  if (storedWriterContent) {
    writerHydration = hydrateLocalWriterDocument(storedWriterContent).then((hydrated) => {
      mountWriter(hydrated);
      writerSavedJSON = writerJSON();
      updateWriterStats();
      updateIssues();
      updateSaveState();
    });
  }
  lastMappedReviewHTML = "";
  lastPreviewFingerprint = "";
  lastPreviewStats = "";
  lastPreviewTitle = "";
  previewBuilt = false;
  previewContentGeneration = 0;
  adoptDraftGenerations({
    contentSaved: Boolean(writerHasSavedDraft || hasSavedDraft || hasSavedTitle),
    workflowSaved: Boolean(writerHasSavedDraft || hasSavedDraft || hasSavedTitle),
  });
  lockPreviewSubtree(canvas);
  updateJumpLinks();
  updateIssues();
  updateHistoryButtons();
  updateSaveState();
  const writerTopbar = document.querySelector("[data-writer-topbar]");
  const syncTopbarVisibleHeight = () => {
    if (!writerTopbar) return;
    const bottom = Math.max(0, Math.round(writerTopbar.getBoundingClientRect().bottom));
    document.documentElement.style.setProperty("--topbar-visible-h", `${bottom}px`);
  };
  syncTopbarVisibleHeight();
  window.addEventListener("scroll", syncTopbarVisibleHeight, { passive: true });
  window.addEventListener("resize", syncTopbarVisibleHeight, { passive: true });
  document.querySelector('[data-action="dismiss-banner"]')?.addEventListener("click", (event) => {
    demoPathDismissed = true;
    saveDemoPath();
    event.currentTarget.closest("[data-preservation-banner]")?.setAttribute("hidden", "");
    syncTopbarVisibleHeight();
  });
  updateReviewUI();
  updateArticleChrome(currentDocumentId);
  showSurface("write");
  captureDocumentState();
  // A plain visit continues the visitor's own draft if that was the last thing saved.
  const lastOwnDraftId = () => {
    if (location.search || stripAppBase(location.pathname) !== "/" || readUnsavedCopy("existing")) return null;
    const id = readDraftSummary(draftSummaryStorage)?.document_id;
    if (!articleConfigs[id] || !(isCustomDraftId(id) || id === "scratch" || templateDocument(id))) return null;
    const { title, document: content } = readDraftDocumentForDuplicate(id);
    return content && (title.trim() || hasWrittenContent(content)) ? id : null;
  };
  // Restore the requested document before a launch action reads or changes it.
  // Initial local-image hydration must finish before switching document slots.
  void writerHydration.then(async () => {
    // A new draft may not be in the list yet when its first save did not fit.
    try {
      for (const key of Object.keys(window.sessionStorage)) {
        const id = key.startsWith(WRITER_DEMO_STORAGE_PREFIX) && key.endsWith(".unsaved")
          ? key.slice(WRITER_DEMO_STORAGE_PREFIX.length, -".unsaved".length) : "";
        const copy = id ? readUnsavedCopy(id) : null;
        if (!copy) continue;
        if (isCustomDraftId(id) && !articleConfigs[id]) registerCustomDraftConfig({ id, title: copy.title });
        if (articleConfigs[id]) failedSaves.add(id);
      }
    } catch {
      // Without session storage there is nothing to bring back.
    }
    const openAtLaunch = (id) => switchDocument(id, {
      hydrateWriter: true, forceFreshState: Boolean(readUnsavedCopy(id)), restoreUnsaved: true,
    });
    const routeGuide = guides.find(g => g.path === stripAppBase(location.pathname));
    if (routeGuide) launchQuery.set("draft", routeGuide.id);
    const hasDraftTarget = launchQuery.has("draft");
    const lastDraftId = lastOwnDraftId();
    if (lastDraftId) {
      await openAtLaunch(lastDraftId);
      showToast(`Reopened ${currentTitle.trim() ? `"${currentTitle.trim()}"` : "your last draft"}. The guide is under Choose an article.`);
    }
    if (hasDraftTarget) {
      const requestedDraft = launchQuery.get("draft");
      const documentId = ({
        existing: "existing",
        template: "new",
        blank: "scratch",
      })[requestedDraft]
        || (templateDocument(requestedDraft) ? requestedDraft
          : isCustomDraftId(requestedDraft) && articleConfigs[requestedDraft] ? requestedDraft
            : isCenterArticleId(requestedDraft) && articleConfigs[requestedDraft] ? requestedDraft
              : routeGuide?.id);
      if (!documentId) {
        openArticlesDialog();
        return;
      }
      await openAtLaunch(documentId);
    } else if (!lastDraftId && readUnsavedCopy("existing")) {
      await openAtLaunch("existing");
    }
    if (launchQuery.get("surface") === "preview") refreshPreview();
    if (!hasDraftTarget) {
      if (launchQuery.get("entry") === "articles") openArticlesDialog();
      if (launchQuery.get("tool") === "starters") openArticlesDialog();
    }
    if (launchQuery.get("tool") === "section-editor") {
      const section = WRITER_SECTION_GALLERY_DEFINITIONS.find(
        (definition) => definition.type === launchQuery.get("section"),
      );
      if (section) {
        showPatternEditor(null, section.type, null, WRITER_PATTERN_INSERTION_ORIGINS.writerSectionGallery);
      } else {
        showPatternGallery();
      }
    }
    if (launchQuery.get("tool") === "review") openReviewDialog();
    if (launchQuery.get("tool") === "assets") showAssetPicker();
    if (launchQuery.get("tool") === "issues") showIssuesDrawer();
    if (launchQuery.get("tool") === "package") showExportPackage();
    if (launchQuery.get("tool") === "activity") openActivityDrawer();
    if (launchQuery.get("tool") === "revision-compare") showRevisionCompare();
    if (launchQuery.get("tool") === "related-links") showRelatedLinkFinder();
  });
})();
