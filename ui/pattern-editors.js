import { sectionExamples } from "../guides.js";
import { insertWriterPattern, selectWriterNode, updateSelectedWriterNode } from "../writer-engine.js";
import { findPatternInstance, SHARED_SECTION_REPLACEMENT_MESSAGE, sharedSectionSource } from "../shared-sections.js";
import {
  acceptSharedSectionReplacement,
  inspectSharedSection,
  saveSharedSection,
} from "../center-folder.js";
import {
  WRITER_SECTION_GALLERY_DEFINITIONS,
  canonicalPatternType,
  isMacroLibraryPattern,
  macroDefinitionAtVersion,
  macroStructureFingerprint,
  planExplicitPatternUpdate,
  patternInsertDefinition,
  patternDefinition,
  patternTypeLabel as patternLabel,
  validatePatternValues,
  WRITER_PATTERN_INSERTION_ORIGINS,
} from "../section-editor/pattern-definitions.js";

export const readPatternData = (block) => {
  try {
    return JSON.parse(block?.dataset.patternData || "{}");
  } catch {
    return {};
  }
};

const el = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};

const macroAssetField = ({ key, label, value = "", path = key, asset = null, onChoose }) => {
  const wrapper = el("div", undefined, "macro-field macro-field--asset");
  const id = `macro-field-${path.replace(/[^a-z0-9]+/giu, "-")}`;
  const labelElement = el("label", label);
  labelElement.id = `${id}-label`;
  const hidden = document.createElement("input");
  hidden.type = "hidden";
  hidden.id = id;
  hidden.value = value || "";
  hidden.dataset.macroField = key;
  hidden.dataset.macroFieldPath = path;
  const preview = el("div", undefined, "macro-asset");
  preview.dataset.macroAsset = key;
  if (asset?.src) {
    const image = document.createElement("img");
    image.src = asset.src;
    image.alt = "";
    preview.append(image, el("span", asset.alt ? `${asset.title || asset.filename || "Image"} · ${asset.alt}` : `${asset.title || asset.filename || "Image"} · alt text missing`));
  } else {
    preview.append(el("span", "No screenshot chosen. Pick one from the image gallery."));
  }
  const choose = el("button", asset?.src ? "Change image" : "Choose image", "review-button");
  choose.type = "button";
  choose.dataset.macroChooseAsset = key;
  choose.setAttribute("aria-labelledby", `${id}-label`);
  choose.addEventListener("click", () => onChoose?.());
  wrapper.append(labelElement, preview, hidden, choose);
  const error = el("p", "", "field-error");
  error.id = `${id}-error`;
  error.dataset.macroErrorFor = path;
  error.dataset.fieldError = "";
  error.hidden = true;
  wrapper.append(error);
  return wrapper;
};

const macroInput = ({ key, label, type, value = "", path = key }) => {
  const wrapper = el("div", undefined, "macro-field");
  const id = `macro-field-${path.replace(/[^a-z0-9]+/giu, "-")}`;
  const errorId = `${id}-error`;
  const labelElement = el("label", label);
  labelElement.htmlFor = id;
  const input = type === "textarea" ? document.createElement("textarea") : document.createElement("input");
  if (type === "textarea") input.rows = 3;
  input.id = id;
  input.value = value;
  input.dataset.macroField = key;
  input.dataset.macroFieldPath = path;
  input.setAttribute("aria-describedby", errorId);
  const error = el("p", "", "field-error");
  error.id = errorId;
  error.dataset.macroErrorFor = path;
  error.dataset.fieldError = "";
  error.hidden = true;
  wrapper.append(labelElement, input, error);
  return wrapper;
};

export const faqEntryRow = (entry = {}, index = 0) => {
  const row = el("fieldset", undefined, "faq-entry");
  row.dataset.faqEntry = "";
  const legend = el("legend", `Question and answer ${index + 1}`);
  legend.dataset.faqLegend = "";
  const question = macroInput({
    key: "question",
    label: `Question ${index + 1} · required`,
    type: "text",
    value: entry.question || "",
    path: `entries.${index}.question`,
  });
  const answer = macroInput({
    key: "answer",
    label: `Answer ${index + 1} · required`,
    type: "textarea",
    value: entry.answer || "",
    path: `entries.${index}.answer`,
  });
  const remove = el("button", "Remove entry", "quiet-button faq-entry__remove");
  remove.type = "button";
  remove.dataset.removeFaqEntry = "";
  remove.setAttribute("aria-label", `Remove question and answer ${index + 1}`);
  row.append(legend, question, answer, remove);
  return row;
};

const clearMacroFormErrors = (form) => {
  form.querySelectorAll("[data-field-error]").forEach((error) => {
    error.hidden = true;
    error.textContent = "";
  });
  form.querySelectorAll("[data-macro-field]").forEach((input) => input.removeAttribute("aria-invalid"));
  const status = form.querySelector("[data-macro-form-status]");
  status.textContent = "";
};

const createWriterSectionExample = (definition, { idPrefix }) => {
  const preview = document.createElement("div");
  preview.id = `${idPrefix}-${definition.type}`;
  preview.textContent = sectionExamples[definition.type] || definition.description || definition.label;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", preview.id);
  toggle.setAttribute("aria-expanded", "false");
  toggle.onclick = () => toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
  const host = document.createElement("div");
  host.className = "writer-section-example__host";
  host.dataset.writerSectionExample = definition.type;
  host.hidden = true;
  preview.classList.add("macro-library-card__preview", "writer-section-example__preview");
  toggle.classList.add("quiet-button", "writer-section-example__toggle");
  toggle.dataset.writerSectionExampleToggle = definition.type;
  toggle.textContent = "See an example";
  toggle.setAttribute("aria-label", `See an example: ${definition.label}`);
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    toggle.textContent = expanded ? "Hide example" : "See an example";
    toggle.setAttribute("aria-label", `${toggle.textContent}: ${definition.label}`);
    host.hidden = !expanded;
    if (expanded) host.replaceChildren(preview);
    else preview.remove();
  });
  return { host, toggle };
};

export const createPatternEditors = ({
  drawerBody,
  writerMount,
  openDrawer,
  closeDrawer,
  getDrawerMode,
  getCurrentSurface,
  getWriterEditor,
  clearEditorialStandardTargets,
  getKeyTakeawaysTarget,
  clearKeyTakeawaysTarget,
  writerContentInsertPosition,
  updateIssues,
  flushIssues,
  renderArticleHealth,
  scheduleAutoSave,
  showToast,
  getCenterFilesystem = () => null,
  getArticleDocument = () => null,
  applyPatternInstance = () => false,
  assetById = () => null,
  openAssetPicker = () => {},
}) => {
  let editingPattern = null;
  let activePatternType = null;
  let sharedSectionInstanceId = null;
  let patternFocusCurrent = false;
  let declinedReplacementKey = "";
  let sharedSectionRender = 0;

  writerMount.addEventListener("focusin", (event) => {
    const block = event.target?.closest?.("[data-folio-pattern]");
    if (block?.dataset.instanceId && writerMount.contains(block)) {
      sharedSectionInstanceId = block.dataset.instanceId;
      patternFocusCurrent = true;
      return;
    }
    patternFocusCurrent = false;
  });

  const resetPatternEditorState = () => {
    editingPattern = null;
    activePatternType = null;
  };

  const patternBlockById = (instanceId) => (
    instanceId
      ? writerMount.querySelector(`[data-folio-pattern][data-instance-id="${CSS.escape(instanceId)}"]`)
      : null
  );

  const currentPatternInstanceId = () => {
    if (editingPattern?.dataset.instanceId && writerMount.contains(editingPattern)) {
      return editingPattern.dataset.instanceId;
    }
    const selected = getWriterEditor()?.state.selection?.node;
    if (selected?.type?.name === "patternBlock" && selected.attrs?.instanceId) {
      return selected.attrs.instanceId;
    }
    const anchorNode = document.activeElement?.closest?.("[data-folio-pattern]")
      || document.getSelection()?.anchorNode?.parentElement?.closest?.("[data-folio-pattern]");
    if (anchorNode && writerMount.contains(anchorNode) && anchorNode.dataset.instanceId) {
      return anchorNode.dataset.instanceId;
    }
    if (patternFocusCurrent && sharedSectionInstanceId && patternBlockById(sharedSectionInstanceId)) {
      return sharedSectionInstanceId;
    }
    return null;
  };

  const patternAttrsFromDocument = (articleDocument, instanceId) => (
    findPatternInstance(articleDocument, instanceId)?.attrs || null
  );

  const sharedProvenanceId = (instanceId) => sharedSectionSource({
    provenance: patternBlockById(instanceId)?.dataset.patternProvenance || "",
  }).sharedSectionId;

  const sharedSectionSavedNote = (sharedId) => `Shared as ${sharedId}. Saving again writes this copy to the center folder.`;

  const refreshSharedSectionOffer = async (instanceId) => {
    const render = ++sharedSectionRender;
    const panel = drawerBody.querySelector("[data-shared-section]");
    const offer = panel?.querySelector("[data-shared-section-offer]");
    const filesystem = getCenterFilesystem() || null;
    if (!panel || panel.dataset.sharedSectionInstance !== instanceId || !offer || !filesystem) return;
    let inspected = null;
    try {
      inspected = await inspectSharedSection({
        filesystem,
        document: getArticleDocument(),
        instanceId,
      });
    } catch {
      inspected = null;
    }
    if (render !== sharedSectionRender) return;
    const liveOffer = drawerBody.querySelector(`[data-shared-section][data-shared-section-instance="${CSS.escape(instanceId)}"] [data-shared-section-offer]`);
    if (!liveOffer) return;
    const replacementKey = inspected?.offer
      ? `${instanceId}:${inspected.storedHash}:${inspected.sourceHash}`
      : "";
    if (!inspected?.offer || replacementKey === declinedReplacementKey) {
      liveOffer.hidden = true;
      liveOffer.replaceChildren();
      return;
    }
    const message = el("p", SHARED_SECTION_REPLACEMENT_MESSAGE, "drawer-note");
    message.dataset.sharedSectionMessage = "";
    const actions = el("div", undefined, "drawer-actions");
    const accept = el("button", "Replace this instance", "review-button");
    accept.type = "button";
    accept.dataset.acceptSharedSection = "";
    const decline = el("button", "Keep this copy", "quiet-button");
    decline.type = "button";
    decline.dataset.declineSharedSection = "";
    accept.addEventListener("click", () => { void acceptSharedReplacement(instanceId); });
    decline.addEventListener("click", () => {
      declinedReplacementKey = replacementKey;
      liveOffer.hidden = true;
      liveOffer.replaceChildren();
    });
    actions.append(decline, accept);
    liveOffer.hidden = false;
    liveOffer.replaceChildren(message, actions);
  };

  const presentSharedSection = (instanceId) => {
    const filesystem = getCenterFilesystem() || null;
    const current = drawerBody.querySelector("[data-shared-section]");
    if (!filesystem || !instanceId) {
      current?.remove();
      if (!instanceId) sharedSectionInstanceId = null;
      return;
    }
    sharedSectionInstanceId = instanceId;
    if (current?.dataset.sharedSectionInstance === instanceId) {
      void refreshSharedSectionOffer(instanceId);
      return;
    }
    current?.remove();
    const panel = el("section", undefined, "shared-section");
    panel.dataset.sharedSection = "";
    panel.dataset.sharedSectionInstance = instanceId;
    const sharedId = sharedProvenanceId(instanceId);
    const note = el(
      "p",
      sharedId
        ? sharedSectionSavedNote(sharedId)
        : "Save this copy to the center folder. This article stays in place.",
      "drawer-note",
    );
    note.dataset.sharedSectionNote = "";
    const save = el("button", "Save as shared section", "quiet-button");
    save.type = "button";
    save.dataset.saveSharedSection = "";
    const offer = el("div");
    offer.dataset.sharedSectionOffer = "";
    offer.hidden = true;
    panel.append(note, save, offer);
    save.addEventListener("click", () => { void saveCurrentAsSharedSection(instanceId); });
    drawerBody.prepend(panel);
    void refreshSharedSectionOffer(instanceId);
  };

  const saveCurrentAsSharedSection = async (instanceId) => {
    const filesystem = getCenterFilesystem() || null;
    if (!filesystem || !instanceId) return;
    const sharedId = window.prompt(
      "Shared section id. Use lowercase letters, numbers, and hyphens.",
      sharedProvenanceId(instanceId),
    );
    if (sharedId === null) return;
    let saved;
    try {
      saved = await saveSharedSection({
        filesystem,
        document: getArticleDocument(),
        instanceId,
        sharedId: sharedId.trim(),
      });
    } catch {
      showToast("The shared section was not saved.");
      return;
    }
    if (!saved?.ok) {
      showToast(saved?.error || "The shared section was not saved.");
      return;
    }
    const attrs = patternAttrsFromDocument(saved.document, instanceId);
    if (!attrs || !applyPatternInstance(instanceId, attrs)) {
      showToast("The shared section was saved, but this article copy was not updated.");
      return;
    }
    declinedReplacementKey = "";
    const note = drawerBody.querySelector("[data-shared-section-note]");
    if (note) note.textContent = sharedSectionSavedNote(sharedId.trim());
    showToast("Saved as a shared section.");
    await refreshSharedSectionOffer(instanceId);
  };

  const acceptSharedReplacement = async (instanceId) => {
    const filesystem = getCenterFilesystem() || null;
    if (!filesystem || !instanceId) return;
    let accepted;
    try {
      accepted = await acceptSharedSectionReplacement({
        filesystem,
        document: getArticleDocument(),
        instanceId,
      });
    } catch {
      showToast("The shared section was not replaced.");
      return;
    }
    if (!accepted?.ok) {
      showToast(accepted?.error || "The shared section was not replaced.");
      return;
    }
    const attrs = patternAttrsFromDocument(accepted.document, instanceId);
    if (!attrs || !applyPatternInstance(instanceId, attrs)) {
      showToast("The shared section was not replaced.");
      return;
    }
    declinedReplacementKey = "";
    const block = patternBlockById(instanceId);
    if (getDrawerMode() === "macro-pattern-editor" && block) {
      editingPattern = block;
      showMacroPatternEditor(block, block.dataset.patternType || block.dataset.pattern || activePatternType);
    } else {
      const note = drawerBody.querySelector("[data-shared-section-note]");
      const sharedId = attrs.provenance?.sharedSectionId || "";
      if (note && sharedId) note.textContent = sharedSectionSavedNote(sharedId);
      await refreshSharedSectionOffer(instanceId);
    }
    showToast("Replaced this section with the shared record.");
  };

  const syncSharedSectionFromSelection = () => {
    const mode = getDrawerMode();
    if (mode !== "patterns" && mode !== "macro-pattern-editor") return;
    const instanceId = mode === "macro-pattern-editor"
      ? editingPattern?.dataset.instanceId || null
      : currentPatternInstanceId();
    if (!instanceId) {
      drawerBody.querySelector("[data-shared-section]")?.remove();
      return;
    }
    if (drawerBody.querySelector("[data-shared-section]")?.dataset.sharedSectionInstance === instanceId) return;
    presentSharedSection(instanceId);
  };

  const renumberFaqEntries = () => {
    const rows = [...drawerBody.querySelectorAll("[data-faq-entry]")];
    rows.forEach((row, index) => {
      row.querySelector("[data-faq-legend]").textContent = `Question and answer ${index + 1}`;
      row.querySelectorAll("[data-macro-field]").forEach((input) => {
        const item = input.dataset.macroField;
        const path = `entries.${index}.${item}`;
        const id = `macro-field-${path.replace(/[^a-z0-9]+/giu, "-")}`;
        const error = row.querySelector(`[data-macro-error-for$=".${item}"]`);
        input.dataset.macroFieldPath = path;
        input.id = id;
        input.setAttribute("aria-describedby", `${id}-error`);
        input.previousElementSibling.textContent = `${item === "question" ? "Question" : "Answer"} ${index + 1} · required`;
        input.previousElementSibling.htmlFor = id;
        error.dataset.macroErrorFor = path;
        error.id = `${id}-error`;
      });
      const remove = row.querySelector("[data-remove-faq-entry]");
      remove.disabled = rows.length === 1;
      remove.setAttribute("aria-label", `Remove question and answer ${index + 1}`);
    });
  };

  const patternActions = (block, { insertionOrigin = null } = {}) => {
    const actions = document.createElement("div");
    actions.className = "drawer-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "quiet-button";
    const fromKeyTakeaways = !block && insertionOrigin === WRITER_PATTERN_INSERTION_ORIGINS.editorialStandard;
    if (fromKeyTakeaways) {
      cancel.dataset.healthStandardCancel = "key-takeaways";
      cancel.textContent = "Cancel";
    } else if (block) {
      cancel.dataset.drawerCancel = "";
      cancel.textContent = "Cancel";
    } else {
      cancel.dataset.patternBack = "";
      cancel.textContent = "Back";
    }
    const apply = document.createElement("button");
    apply.type = "button";
    apply.className = "review-button";
    apply.dataset.applyPattern = "";
    apply.textContent = fromKeyTakeaways
      ? "Add key takeaways"
      : block ? "Update section pattern" : `Insert ${patternLabel(activePatternType)}`;
    actions.append(cancel, apply);
    return actions;
  };

  const showPatternGallery = () => {
    const selectedId = currentPatternInstanceId();
    resetPatternEditorState();
    clearEditorialStandardTargets();
    openDrawer("Section", "Section pattern", "patterns");
    const guidance = el("p", "Choose a purpose-named structure. Each insert becomes one local copy; existing copies never update automatically.", "drawer-note");
    guidance.dataset.structureEntryPointGuidance = "";
    const list = el("div", undefined, "pattern-list");
    WRITER_SECTION_GALLERY_DEFINITIONS.forEach((definition) => {
      const galleryLabel = definition.galleryLabel || definition.label;
      const card = document.createElement("article");
      card.className = "pattern-card";
      card.dataset.patternExampleCard = definition.type;
      const choice = document.createElement("button");
      choice.type = "button";
      choice.className = "pattern-card__choice";
      choice.dataset.patternChoice = definition.type;
      choice.disabled = Boolean(definition.disabled);
      choice.append(el("span", galleryLabel, "sr-only"));
      const media = el("span", undefined, "pattern-card__media");
      const preview = el("span", definition.preview, `pattern-card__preview pattern-card__preview--${definition.type}`);
      preview.setAttribute("aria-hidden", "true");
      const copy = el("span", undefined, "pattern-card__copy");
      const title = el("strong", galleryLabel);
      if (definition.status) title.append(el("small", definition.status));
      copy.append(title, el("span", definition.description));
      const example = createWriterSectionExample(definition, { idPrefix: "writer-gallery-example" });
      media.append(preview, example.toggle);
      card.append(choice, media, copy, example.host);
      list.append(card);
    });
    drawerBody.replaceChildren(guidance, list);
    presentSharedSection(selectedId);
  };

  const macroDraft = () => {
    const form = drawerBody.querySelector("[data-macro-pattern-form]");
    if (!form) return { error: "The reusable-pattern form is unavailable.", focus: null };
    clearMacroFormErrors(form);
    let values;
    if (activePatternType === "faq-group") {
      values = {
        entries: [...form.querySelectorAll("[data-faq-entry]")].map((row) => ({
          question: row.querySelector('[data-macro-field="question"]')?.value || "",
          answer: row.querySelector('[data-macro-field="answer"]')?.value || "",
        })),
      };
    } else {
      values = Object.fromEntries(
        [...form.querySelectorAll("[data-macro-field]")].map((input) => [input.dataset.macroField, input.value]),
      );
    }
    const version = editingPattern?.dataset.patternDefinitionVersion || null;
    const validation = validatePatternValues(activePatternType, values, version);
    if (!validation.valid) {
      validation.errors.forEach((error) => {
        const errorElement = [...form.querySelectorAll("[data-macro-error-for]")]
          .find((candidate) => candidate.dataset.macroErrorFor === error.path);
        const input = [...form.querySelectorAll("[data-macro-field-path]")]
          .find((candidate) => candidate.dataset.macroFieldPath === error.path);
        if (errorElement) {
          errorElement.hidden = false;
          errorElement.textContent = error.message;
        }
        input?.setAttribute("aria-invalid", "true");
      });
      const status = form.querySelector("[data-macro-form-status]");
      status.textContent = `${validation.errors.length} required field${validation.errors.length === 1 ? " is" : "s are"} missing.`;
      return {
        error: status.textContent,
        focus: [...form.querySelectorAll("[data-macro-field-path]")]
          .find((input) => input.getAttribute("aria-invalid") === "true"),
        validation,
      };
    }
    return { message: "", data: validation.values, validation };
  };

  const applyPattern = () => {
    const writerEditor = getWriterEditor();
    if (!writerEditor) return;
    const draft = macroDraft();
    if (draft.error) {
      showToast(draft.error);
      draft.focus?.focus();
      return;
    }
    const type = activePatternType || "warning";
    const keyTakeawaysTarget = getKeyTakeawaysTarget();
    const addingKeyTakeaways = Number.isInteger(keyTakeawaysTarget.index);
    let instanceId = editingPattern?.dataset.instanceId || null;
    if (editingPattern && writerMount.contains(editingPattern)) {
      selectWriterNode(writerEditor, editingPattern, "patternBlock");
      updateSelectedWriterNode(writerEditor, "patternBlock", {
        message: draft.message,
        patternType: type,
        patternData: draft.data || {},
      });
    } else {
      instanceId = insertWriterPattern(
        writerEditor,
        draft.message,
        type,
        draft.data,
        patternDefinition(type)?.definition,
        {
          insertionOrigin: drawerBody.querySelector("[data-pattern-insertion-origin]")?.dataset.patternInsertionOrigin,
          ...(addingKeyTakeaways ? { insertAt: writerContentInsertPosition(keyTakeawaysTarget.index) } : {}),
        },
      );
      clearKeyTakeawaysTarget();
    }
    closeDrawer();
    window.requestAnimationFrame(() => {
      const block = instanceId
        ? writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`)
        : null;
      block?.scrollIntoView?.({ block: "nearest" });
    });
    showToast(addingKeyTakeaways ? "Key takeaways added" : `${patternLabel(type)} updated`);
  };

  const showMacroPatternEditor = (block, type, stagedValues = null, insertionOrigin = null) => {
    const insertedVersion = Number(block?.dataset.patternDefinitionVersion);
    const definition = (insertedVersion && macroDefinitionAtVersion(type, insertedVersion)) || patternDefinition(type);
    const data = stagedValues || readPatternData(block);
    openDrawer("Section pattern", block ? `Edit ${definition.label}` : `Insert ${definition.label}`, "macro-pattern-editor");
    const form = el("form", undefined, "focused-form macro-pattern-form");
    form.dataset.macroPatternForm = type;
    if (insertionOrigin) form.dataset.patternInsertionOrigin = insertionOrigin;
    form.noValidate = true;
    const provenance = el(
      "p",
      `${definition.definition.id} · v${definition.definition.version} · copy-on-insert · ${definition.status}. Structure and styling stay locked.`,
      "drawer-note",
    );
    const status = el("p", "", "macro-pattern-form__status");
    status.dataset.macroFormStatus = "";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const example = createWriterSectionExample(definition, { idPrefix: "writer-macro-example" });
    const exampleDisclosure = el("section", undefined, "writer-section-example-disclosure");
    exampleDisclosure.dataset.writerMacroExample = type;
    exampleDisclosure.append(example.toggle, example.host);
    form.append(provenance);
    if (insertionOrigin === WRITER_PATTERN_INSERTION_ORIGINS.editorialStandard) {
      const { anchorLabel } = getKeyTakeawaysTarget();
      const place = el(
        "p",
        anchorLabel
          ? `This section is added before "${anchorLabel}".`
          : "This section is added at the top of the draft.",
        "drawer-note",
      );
      place.dataset.keyTakeawaysPlacement = "";
      form.append(place);
    }
    form.append(status, exampleDisclosure);
    if (type === "faq-group") {
      const list = el("div", undefined, "faq-entry-list");
      list.dataset.faqEntryList = "";
      const entries = Array.isArray(data.entries) && data.entries.length
        ? data.entries
        : [{ question: "", answer: "" }];
      entries.forEach((entry, index) => list.append(faqEntryRow(entry, index)));
      const add = el("button", "+ Add question and answer", "quiet-button");
      add.type = "button";
      add.dataset.addFaqEntry = "";
      form.append(list, add);
    } else {
      const openFieldGallery = (fieldKey) => {
        const values = Object.fromEntries(
          [...form.querySelectorAll("[data-macro-field]")].map((input) => [input.dataset.macroField, input.value]),
        );
        openAssetPicker({
          kind: "screenshot",
          field: fieldKey,
          values,
          type,
          instanceId: block?.dataset.instanceId || null,
          insertionOrigin: insertionOrigin || form.dataset.patternInsertionOrigin || null,
        });
      };
      definition.fields.forEach((field) => {
        const label = `${field.label}${field.required ? " · required" : " · optional"}`;
        if (field.type === "asset") {
          form.append(macroAssetField({
            key: field.key,
            label,
            value: data[field.key] || "",
            asset: assetById(data[field.key]),
            onChoose: () => openFieldGallery(field.key),
          }));
          return;
        }
        form.append(macroInput({
          key: field.key,
          label,
          type: field.type === "textarea" ? "textarea" : "text",
          value: data[field.key] || "",
        }));
      });
    }
    form.append(patternActions(block, { insertionOrigin }));
    drawerBody.replaceChildren(form);
    form.addEventListener("submit", (event) => { event.preventDefault(); applyPattern(); });
    form.addEventListener("input", (event) => {
      const input = event.target.closest("[data-macro-field]");
      if (!input) return;
      input.removeAttribute("aria-invalid");
      const error = form.querySelector(`[data-macro-error-for="${CSS.escape(input.dataset.macroFieldPath)}"]`);
      if (error) { error.hidden = true; error.textContent = ""; }
      status.textContent = "";
    });
    renumberFaqEntries();
    presentSharedSection(block?.dataset.instanceId || null);
    form.querySelector("textarea, input:not([type='hidden'])")?.focus();
  };

  const explicitlyUpdatePattern = (instanceId) => {
    const writerEditor = getWriterEditor();
    const block = writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`);
    if (!block) {
      showToast("That section pattern instance is no longer in this draft.");
      return false;
    }
    const patternType = block.dataset.patternType || block.dataset.pattern;
    const plan = planExplicitPatternUpdate({
      patternType,
      definitionVersion: block.dataset.patternDefinitionVersion,
      patternData: readPatternData(block),
    });
    if (!plan.ok) {
      const detail = plan.conflicts?.map(({ message }) => message).join(" ") || plan.error || "Resolve the update conflict first.";
      showToast(detail);
      return false;
    }
    if (!selectWriterNode(writerEditor, block, "patternBlock")) {
      showToast("Could not select that section pattern instance.");
      return false;
    }
    let provenance = {};
    try { provenance = JSON.parse(block.dataset.patternProvenance || "{}"); } catch { provenance = {}; }
    if (!provenance || typeof provenance !== "object" || Array.isArray(provenance)) provenance = {};
    const updateRecord = {
      fromVersion: Number(block.dataset.patternDefinitionVersion) || block.dataset.patternDefinitionVersion,
      toVersion: plan.definition.definition.version,
      at: `browser-local://explicit-pattern-update/${instanceId}/v${plan.definition.definition.version}`,
    };
    const updated = updateSelectedWriterNode(writerEditor, "patternBlock", {
      patternData: plan.values,
      definitionId: plan.definition.definition.id,
      definitionVersion: plan.definition.definition.version,
      patternStructure: macroStructureFingerprint(patternType, plan.definition.definition.version),
      lockedPaths: [...(plan.definition.lockedPaths || [])],
      editablePaths: [...(plan.definition.editablePaths || [])],
      provenance: {
        ...provenance,
        mode: provenance.mode || "copy-on-insert",
        propagation: "none",
        explicitLocalUpdates: [...(provenance.explicitLocalUpdates || []), updateRecord],
      },
    });
    if (!updated) return false;
    updateIssues();
    scheduleAutoSave();
    window.requestAnimationFrame(() => {
      if (getDrawerMode() === "issues") renderArticleHealth(flushIssues());
    });
    showToast(`${patternLabel(patternType)} updated locally to v${plan.definition.definition.version}.`);
    return true;
  };

  const insertPatternSection = (type) => {
    const writerEditor = getWriterEditor();
    if (getCurrentSurface() !== "write" || !writerEditor) return;
    const definition = patternInsertDefinition(type);
    if (!definition) return;
    const instanceId = insertWriterPattern(
      writerEditor,
      definition.message,
      type,
      definition.data,
      patternDefinition(type)?.definition,
    );
    closeDrawer();
    window.requestAnimationFrame(() => {
      const block = writerMount.querySelector(`[data-instance-id="${CSS.escape(instanceId)}"]`);
      block?.scrollIntoView?.({ block: "nearest" });
      block?.querySelector(definition.focus)?.focus();
    });
    showToast(`${patternLabel(type)} added`);
  };

  const showPatternEditor = (block = null, requestedType = null, stagedValues = null, insertionOrigin = null) => {
    editingPattern = block;
    activePatternType = block?.dataset.patternType || block?.dataset.pattern || requestedType || "warning";
    if (isMacroLibraryPattern(activePatternType)) {
      showMacroPatternEditor(block, activePatternType, stagedValues, insertionOrigin);
      return;
    }
    insertPatternSection(canonicalPatternType(activePatternType));
  };

  return {
    resetPatternEditorState,
    renumberFaqEntries,
    showPatternGallery,
    showPatternEditor,
    insertPatternSection,
    explicitlyUpdatePattern,
    applyPattern,
    syncSharedSectionFromSelection,
  };
};
