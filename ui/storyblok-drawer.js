import {
  DEFAULT_STORYBLOK_BLOK_MAPPING,
  STORYBLOK_MAPPING_PRESETS,
  STORYBLOK_MAPPING_STORAGE_KEY,
  compileStoryblokBloks,
  compileStoryblokRichtext,
  isStoryblokImportPayload,
  parseStoryblokImport,
  storyblokExportFilename,
  validateStoryblokMapping,
} from "../storyblok-plugin.js";

const readStoryblokMappingRaw = () => {
  try {
    return localStorage.getItem(STORYBLOK_MAPPING_STORAGE_KEY) || "";
  } catch {
    return "";
  }
};

export const readStoryblokMapping = () => {
  const raw = readStoryblokMappingRaw();
  if (!raw) return DEFAULT_STORYBLOK_BLOK_MAPPING;
  const validated = validateStoryblokMapping(raw);
  return validated.ok ? validated.mapping : DEFAULT_STORYBLOK_BLOK_MAPPING;
};

const MAPPING_FIELD_ROWS = [
  { path: "pageComponent", label: "Page component" },
  { path: "titleField", label: "Title field" },
  { path: "bodyField", label: "Body array field" },
  { path: "body.component", label: "Prose blok" },
  { path: "body.field", label: "Prose Richtext field" },
  { path: "heading.component", label: "Heading blok" },
  { path: "heading.textField", label: "Heading text field" },
  { path: "image.component", label: "Image blok" },
  { path: "image.srcField", label: "Image src field" },
  { path: "warning.component", label: "Warning blok" },
  { path: "warning.bodyField", label: "Warning body field" },
];

const getPath = (obj, path) => path.split(".").reduce((acc, part) => (acc && typeof acc === "object" ? acc[part] : ""), obj);

const setPathClone = (mapping, path, value) => {
  const parts = path.split(".");
  const next = JSON.parse(JSON.stringify(mapping));
  if (parts.length === 1) {
    next[parts[0]] = value;
  } else {
    if (!next[parts[0]] || typeof next[parts[0]] !== "object") next[parts[0]] = {};
    next[parts[0]][parts[1]] = value;
  }
  return next;
};

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

export const createStoryblokDrawer = ({
  drawerBody,
  openDrawer,
  getDocument,
  getTitle,
  getDocumentId,
  getAssets,
  downloadBlob,
  importStoryblokJSON,
  triggerFileImport,
  showToast,
}) => {
  const showStoryblokExport = () => {
    openDrawer("Review", "Storyblok export", "storyblok-export");
    let activeTab = "export";
    let mode = "richtext";
    let customMappingText = readStoryblokMappingRaw() || JSON.stringify(DEFAULT_STORYBLOK_BLOK_MAPPING, null, 2);

    const intro = el(
      "p",
      "Export this draft as Storyblok Richtext v2 (any space) or custom flat Bloks, or paste Storyblok JSON directly into My drafts. Everything stays in this browser; nothing is uploaded.",
      "drawer-note",
    );

    // Top-level Export / Paste Import switcher
    const tabs = el("div", undefined, "storyblok-export__tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Storyblok plugin mode");
    const exportTabBtn = el("button", "Export JSON", "quiet-button");
    exportTabBtn.type = "button";
    exportTabBtn.dataset.storyblokTab = "export";
    exportTabBtn.setAttribute("role", "tab");
    const importTabBtn = el("button", "Paste import", "quiet-button");
    importTabBtn.type = "button";
    importTabBtn.dataset.storyblokTab = "import";
    importTabBtn.setAttribute("role", "tab");
    tabs.append(exportTabBtn, importTabBtn);

    // ── Export pane ──────────────────────────────────────────────────────────
    const exportPane = el("div", undefined, "storyblok-export__pane");

    const modes = el("div", undefined, "storyblok-export__modes");
    const rtButton = el("button", "Richtext v2 (any space)", "quiet-button");
    rtButton.type = "button";
    rtButton.dataset.storyblokMode = "richtext";
    const bloksButton = el("button", "Custom Blok mapping", "quiet-button");
    bloksButton.type = "button";
    bloksButton.dataset.storyblokMode = "bloks";
    modes.append(rtButton, bloksButton);

    const mappingWrap = el("section", undefined, "package-section storyblok-export__mapping");
    mappingWrap.hidden = true;

    const mappingHeader = el("div", undefined, "drawer-actions");
    const mappingTitle = el("h3", "Space component mapping");
    const resetMappingButton = el("button", "Reset defaults", "quiet-button");
    resetMappingButton.type = "button";
    resetMappingButton.dataset.storyblokResetMapping = "";
    mappingHeader.append(mappingTitle, resetMappingButton);

    // Presets
    const presetBar = el("div", undefined, "storyblok-export__presets");
    presetBar.setAttribute("role", "group");
    presetBar.setAttribute("aria-label", "Mapping presets");
    const presetButtons = STORYBLOK_MAPPING_PRESETS.map((preset) => {
      const btn = el("button", preset.label, "quiet-button");
      btn.type = "button";
      btn.dataset.storyblokPreset = preset.id;
      btn.title = preset.description;
      presetBar.append(btn);
      return { preset, btn };
    });

    // Visual labeled inputs for common Storyblok component/field names
    const fieldsGrid = el("div", undefined, "storyblok-export__fields");
    const fieldInputs = new Map();
    for (const row of MAPPING_FIELD_ROWS) {
      const label = el("label", undefined, "storyblok-export__field");
      label.append(el("span", row.label));
      const input = document.createElement("input");
      input.type = "text";
      input.dataset.storyblokFieldInput = row.path;
      input.setAttribute("aria-label", row.label);
      label.append(input);
      fieldsGrid.append(label);
      fieldInputs.set(row.path, input);
    }

    // Advanced raw JSON editor (stays open for keyboard accessibility & power users)
    const advancedDetails = el("details", undefined, "storyblok-export__advanced");
    advancedDetails.open = true;
    advancedDetails.append(el("summary", "Advanced JSON mapping"));
    const mappingInput = document.createElement("textarea");
    mappingInput.setAttribute("aria-label", "Storyblok custom Blok mapping JSON");
    mappingInput.dataset.storyblokMappingInput = "";
    mappingInput.value = customMappingText;
    const mappingError = el("p", "", "storyblok-export__error");
    mappingError.setAttribute("role", "alert");
    mappingError.hidden = true;
    advancedDetails.append(mappingInput, mappingError);

    mappingWrap.append(mappingHeader, presetBar, fieldsGrid, advancedDetails);

    const previewSection = el("section", undefined, "package-section");
    const previewTitle = el("h3", "Generated Storyblok JSON");
    const previewPre = el("pre", "", "storyblok-export__preview");
    previewPre.dataset.storyblokJson = "";
    previewSection.append(previewTitle, previewPre);

    const actions = el("div", undefined, "drawer-actions package-actions");
    const copyButton = el("button", "Copy JSON", "quiet-button");
    copyButton.type = "button";
    copyButton.dataset.storyblokCopy = "";
    const downloadButton = el("button", "Download JSON", "review-button");
    downloadButton.type = "button";
    downloadButton.dataset.storyblokDownload = "";
    actions.append(copyButton, downloadButton);

    const statusLine = el("p", "", "drawer-note");
    statusLine.setAttribute("role", "status");
    statusLine.setAttribute("aria-live", "polite");
    statusLine.hidden = true;

    exportPane.append(modes, mappingWrap, actions, statusLine, previewSection);

    // ── Paste Import pane ────────────────────────────────────────────────────
    const importPane = el("div", undefined, "storyblok-export__pane storyblok-import");
    importPane.hidden = true;

    const importNote = el(
      "p",
      "Paste Storyblok Richtext v2 JSON or a Storyblok Story JSON payload below. Recognized content imports into a new draft in My drafts, and custom Storyblok bloks are preserved verbatim as protected blocks.",
      "drawer-note",
    );
    const importLabel = el("label", undefined, "storyblok-import__label");
    importLabel.append(el("span", "Storyblok JSON"));
    const importInput = document.createElement("textarea");
    importInput.dataset.storyblokImportInput = "";
    importInput.setAttribute("aria-label", "Paste Storyblok JSON to import");
    importInput.placeholder = '{"story": {"name": "My article", "content": {"component": "article", "body": [...]}}}';
    importLabel.append(importInput);

    const importPreview = el("p", "", "storyblok-import__preview");
    importPreview.dataset.storyblokImportPreview = "";
    importPreview.setAttribute("role", "status");
    importPreview.setAttribute("aria-live", "polite");
    importPreview.hidden = true;

    const importError = el("p", "", "storyblok-export__error");
    importError.dataset.storyblokImportError = "";
    importError.setAttribute("role", "alert");
    importError.hidden = true;

    const importActions = el("div", undefined, "drawer-actions package-actions");
    const importSubmitBtn = el("button", "Import into My drafts", "review-button");
    importSubmitBtn.type = "button";
    importSubmitBtn.dataset.storyblokImportSubmit = "";
    importSubmitBtn.disabled = true;
    const importFileBtn = el("button", "Choose .json file instead", "quiet-button");
    importFileBtn.type = "button";
    importFileBtn.dataset.storyblokImportFile = "";
    importActions.append(importSubmitBtn, importFileBtn);

    importPane.append(importNote, importLabel, importPreview, importError, importActions);

    let currentJSON = "";

    const syncVisualFields = (mapping) => {
      for (const [path, input] of fieldInputs.entries()) {
        const val = String(getPath(mapping, path) ?? "");
        if (input.value !== val) input.value = val;
      }
      const serializedCurrent = JSON.stringify(mapping);
      for (const { preset, btn } of presetButtons) {
        const matches = serializedCurrent === JSON.stringify(validateStoryblokMapping(preset.mapping).mapping);
        btn.setAttribute("aria-pressed", String(matches));
      }
    };

    const persistMappingText = (text) => {
      try {
        localStorage.setItem(STORYBLOK_MAPPING_STORAGE_KEY, text);
      } catch {
        // Ignore storage quota errors in private browsing.
      }
    };

    const renderExport = () => {
      rtButton.setAttribute("aria-pressed", String(mode === "richtext"));
      bloksButton.setAttribute("aria-pressed", String(mode === "bloks"));
      mappingWrap.hidden = mode !== "bloks";
      const doc = getDocument();
      const title = getTitle();
      const assets = getAssets();
      let payload;
      if (mode === "richtext") {
        mappingError.hidden = true;
        payload = compileStoryblokRichtext({ title, document: doc, assets });
      } else {
        const validated = validateStoryblokMapping(customMappingText);
        if (!validated.ok) {
          mappingError.textContent = validated.error;
          mappingError.hidden = false;
          copyButton.disabled = true;
          downloadButton.disabled = true;
          return;
        }
        mappingError.hidden = true;
        syncVisualFields(validated.mapping);
        persistMappingText(customMappingText);
        payload = compileStoryblokBloks({
          documentId: getDocumentId(),
          title,
          document: doc,
          assets,
          mapping: validated.mapping,
        });
      }
      copyButton.disabled = false;
      downloadButton.disabled = false;
      currentJSON = `${JSON.stringify(payload, null, 2)}\n`;
      previewPre.textContent = currentJSON;
    };

    const inspectImportInput = () => {
      const raw = importInput.value.trim();
      importError.hidden = true;
      importPreview.hidden = true;
      if (!raw) {
        importSubmitBtn.disabled = true;
        return null;
      }
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        importError.textContent = "Pasted text is not valid JSON yet.";
        importError.hidden = false;
        importSubmitBtn.disabled = true;
        return null;
      }
      const mapping = readStoryblokMapping();
      if (!isStoryblokImportPayload(parsed) && !(parsed?.type === "doc" && Array.isArray(parsed.content))) {
        importError.textContent = "Expected Storyblok Richtext v2 JSON ({ type: \"doc\", content: [...] }) or Storyblok Story JSON ({ story: { content: ... } }).";
        importError.hidden = false;
        importSubmitBtn.disabled = true;
        return null;
      }
      const converted = parseStoryblokImport(parsed, { mapping });
      if (!converted.ok) {
        importError.textContent = converted.error;
        importError.hidden = false;
        importSubmitBtn.disabled = true;
        return null;
      }
      const nodes = converted.document.content || [];
      const preservedCount = nodes.filter((n) => n.type === "managedBlock").length;
      const formatLabel = converted.sourceFormat === "storyblok-story" ? "Storyblok Story JSON" : "Storyblok Richtext v2 JSON";
      const titlePart = converted.title ? ` · "${converted.title}"` : "";
      const preservedPart = preservedCount
        ? ` · ${preservedCount} custom blok${preservedCount === 1 ? "" : "s"} preserved verbatim`
        : "";
      importPreview.textContent = `Ready: ${formatLabel}${titlePart} · ${nodes.length} block${nodes.length === 1 ? "" : "s"}${preservedPart}.`;
      importPreview.hidden = false;
      importSubmitBtn.disabled = false;
      return converted;
    };

    const renderTabs = () => {
      exportTabBtn.setAttribute("aria-selected", String(activeTab === "export"));
      importTabBtn.setAttribute("aria-selected", String(activeTab === "import"));
      exportPane.hidden = activeTab !== "export";
      importPane.hidden = activeTab !== "import";
      if (activeTab === "export") renderExport();
      else inspectImportInput();
    };

    exportTabBtn.addEventListener("click", () => {
      activeTab = "export";
      renderTabs();
    });
    importTabBtn.addEventListener("click", () => {
      activeTab = "import";
      renderTabs();
      importInput.focus();
    });

    rtButton.addEventListener("click", () => {
      mode = "richtext";
      statusLine.hidden = true;
      renderExport();
    });
    bloksButton.addEventListener("click", () => {
      mode = "bloks";
      statusLine.hidden = true;
      renderExport();
    });

    for (const { preset, btn } of presetButtons) {
      btn.addEventListener("click", () => {
        customMappingText = JSON.stringify(preset.mapping, null, 2);
        mappingInput.value = customMappingText;
        statusLine.hidden = true;
        renderExport();
      });
    }

    for (const [path, input] of fieldInputs.entries()) {
      input.addEventListener("input", () => {
        const value = input.value.trim();
        if (!value) return;
        const validated = validateStoryblokMapping(customMappingText);
        const base = validated.ok ? validated.mapping : DEFAULT_STORYBLOK_BLOK_MAPPING;
        const updated = setPathClone(base, path, value);
        customMappingText = JSON.stringify(updated, null, 2);
        mappingInput.value = customMappingText;
        renderExport();
      });
    }

    mappingInput.addEventListener("input", () => {
      customMappingText = mappingInput.value;
      renderExport();
    });
    resetMappingButton.addEventListener("click", () => {
      customMappingText = JSON.stringify(DEFAULT_STORYBLOK_BLOK_MAPPING, null, 2);
      mappingInput.value = customMappingText;
      try {
        localStorage.removeItem(STORYBLOK_MAPPING_STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
      renderExport();
    });
    copyButton.addEventListener("click", async () => {
      if (!currentJSON) return;
      try {
        await navigator.clipboard.writeText(currentJSON);
        statusLine.textContent = "Copied Storyblok JSON to clipboard.";
        statusLine.hidden = false;
        showToast("Copied Storyblok JSON.");
      } catch {
        statusLine.textContent = "Clipboard copy is unavailable here; use Download JSON instead.";
        statusLine.hidden = false;
      }
    });
    downloadButton.addEventListener("click", () => {
      if (!currentJSON) return;
      const filename = storyblokExportFilename(getTitle(), mode, getDocumentId());
      downloadBlob(new Blob([currentJSON], { type: "application/json;charset=utf-8" }), filename);
      statusLine.textContent = `Downloaded ${filename}.`;
      statusLine.hidden = false;
      showToast(`Downloaded ${filename}.`);
    });

    importInput.addEventListener("input", inspectImportInput);
    importSubmitBtn.addEventListener("click", async () => {
      const raw = importInput.value.trim();
      if (!raw || !importStoryblokJSON) return;
      const result = await importStoryblokJSON(raw);
      if (result && !result.ok) {
        importError.textContent = result.error || "Could not import Storyblok JSON.";
        importError.hidden = false;
      }
    });
    importFileBtn.addEventListener("click", () => {
      triggerFileImport?.();
    });

    drawerBody.replaceChildren(intro, tabs, exportPane, importPane);
    renderTabs();
  };

  return { showStoryblokExport, readStoryblokMapping };
};
