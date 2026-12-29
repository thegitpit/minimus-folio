import { compileCenterTheme } from "../center-folder.js";
import { downloadBlob } from "./export-drawer.js";
import { buildDesignPreviewPage, designPreviewSummary, effectiveDesignTheme } from "./design-preview.js";
import { designChanges, designFields } from "./design-session.js";

const WIDTHS = [1280, 768, 390];
const THEME_COLOR = /^#[0-9A-Fa-f]{6}$/u;

const fieldValue = (root, name) => root.querySelector(`[data-site-design-${name}]`)?.value ?? "";

const bytesToDataUrl = (bytes, type) => {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  let binary = "";
  for (const value of view) binary += String.fromCharCode(value);
  return `data:${type || "image/png"};base64,${btoa(binary)}`;
};

const showStatus = (status, text) => {
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || "";
};

export const createSiteDesign = ({
  root,
  getSession,
  onClose,
  onSaveDraft,
  onApply,
  onRecover,
  onReload,
} = {}) => {
  if (!root) return { open() {}, close() {}, isOpen: () => false };

  const frameScroll = root.querySelector("[data-site-design-frame-scroll]");
  const summary = root.querySelector("[data-site-design-summary]");
  const summaryToggle = root.querySelector("[data-site-design-summary-toggle]");
  const status = root.querySelector("[data-site-design-status]");
  const themeNote = root.querySelector("[data-site-design-theme-note]");
  const logoList = root.querySelector("[data-site-design-logos]");
  const empty = root.querySelector("[data-site-design-empty]");
  const workspace = root.querySelector("[data-site-design-workspace]");
  const draftState = root.querySelector("[data-site-design-draft-state]");
  const review = root.querySelector("[data-site-design-review]");
  const conflict = root.querySelector("[data-site-design-conflict]");
  let session = null;
  let savedDesign = null;
  let dirty = false;
  let reviewed = null;
  let sessionToken = 0;
  let applying = false;
  let draftRevision = null;
  let conflicted = false;
  let view = "home";
  let width = 1280;
  let pane = "preview";
  let summaryExpanded = false;
  const narrowLayout = window.matchMedia("(max-width: 767px)");

  const setBackgroundInert = (on) => {
    for (const child of document.body.children) {
      if (child === root) continue;
      if (on) child.setAttribute("inert", "");
      else child.removeAttribute("inert");
    }
  };

  const applyPane = () => {
    if (workspace) workspace.dataset.siteDesignPane = narrowLayout.matches ? pane : "preview";
    root.querySelectorAll("[data-site-design-pane]").forEach((button) => {
      if (!(button instanceof HTMLButtonElement)) return;
      const active = button.dataset.siteDesignPane === pane;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };

  const paintDraftState = () => {
    if (!draftState) return;
    if (!session?.ready) {
      draftState.textContent = "No center";
      return;
    }
    if (conflicted) draftState.textContent = "Conflict";
    else if (!session.verified) draftState.textContent = dirty ? "Unsaved draft" : "Read-only draft";
    else if (!dirty && session.applied) draftState.textContent = "Applied design";
    else draftState.textContent = dirty ? "Unsaved draft" : "Saved in this browser";
  };

  const markDirty = () => {
    const current = designFields(currentFields());
    const baseline = designFields(savedDesign || session?.theme || {});
    dirty = ["background", "text", "link", "font", "layout", "logo"].some((name) => current[name] !== baseline[name]);
    if (reviewed) {
      reviewed = null;
      hideReview();
    }
    paintDraftState();
  };

  const hideReview = () => {
    if (review) review.hidden = true;
    if (conflict) conflict.hidden = true;
    root.querySelector(".site-design__fields")?.removeAttribute("hidden");
    root.querySelector(".site-design__inspector")?.classList.remove("is-reviewing");
  };

  const showReviewStep = () => {
    root.querySelector(".site-design__inspector")?.classList.add("is-reviewing");
    if (window.matchMedia("(max-width: 767px), (max-height: 32rem)").matches) {
      root.querySelector(".site-design__fields")?.setAttribute("hidden", "");
    }
  };

  const currentFields = () => ({
    background: fieldValue(root, "background"),
    text: fieldValue(root, "text"),
    link: fieldValue(root, "link"),
    font: fieldValue(root, "font") || "serif",
    layout: fieldValue(root, "layout") || "stack",
    logo: root.querySelector("[data-site-design-logo]:checked")?.value
      || session?.pendingLogo
      || "",
  });

  const syncSummaryToggle = () => {
    if (!summary || !summaryToggle) return;
    summary.classList.toggle("is-expanded", summaryExpanded);
    if (!summaryExpanded) summary.scrollTop = 0;
    summary.tabIndex = summaryExpanded ? 0 : -1;
    const overflows = summary.scrollHeight > summary.clientHeight + 1;
    summaryToggle.hidden = !overflows && !summaryExpanded;
    summaryToggle.setAttribute("aria-expanded", String(summaryExpanded));
    summaryToggle.textContent = summaryExpanded ? "Show less" : "Show full description";
  };

  const queueSummarySync = () => {
    requestAnimationFrame(() => syncSummaryToggle());
  };

  const paintSwatches = () => {
    for (const name of ["background", "text", "link"]) {
      const input = root.querySelector(`[data-site-design-${name}]`);
      const swatch = root.querySelector(`[data-site-design-swatch="${name}"]`);
      const picker = root.querySelector(`[data-site-design-picker="${name}"]`);
      const value = input?.value.trim() || "";
      const valid = THEME_COLOR.test(value);
      if (swatch) swatch.style.background = valid ? value : "transparent";
      if (picker && valid) picker.value = value.toLowerCase();
    }
  };

  const renderLogos = (selected = "") => {
    if (!logoList) return;
    const images = session?.images || [];
    const none = document.createElement("label");
    none.className = "site-design__logo";
    const noneInput = document.createElement("input");
    noneInput.type = "radio";
    noneInput.name = "site-design-logo";
    noneInput.dataset.siteDesignLogo = "";
    noneInput.value = "";
    noneInput.checked = !selected;
    const noneText = document.createElement("span");
    noneText.textContent = "No logo";
    none.append(noneInput, noneText);
    const items = [none];
    for (const image of images) {
      const label = document.createElement("label");
      label.className = "site-design__logo";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "site-design-logo";
      input.dataset.siteDesignLogo = "";
      input.value = image.hash;
      input.checked = image.hash === selected;
      const img = document.createElement("img");
      img.src = image.url;
      img.alt = image.alt || "Center image";
      const text = document.createElement("span");
      text.textContent = image.alt || image.hash.slice(0, 12);
      label.append(input, img, text);
      items.push(label);
    }
    logoList.replaceChildren(...items);
    const note = root.querySelector("[data-site-design-logo-note]");
    if (note) {
      note.textContent = images.length
        ? "Choose a verified image already in this center. Site Design does not upload a new file."
        : "This center has no verified image to use as a logo.";
    }
  };

  const withImageUrls = (next) => ({
    ...next,
    images: (next?.images || []).map((image) => ({
      ...image,
      url: image.url || bytesToDataUrl(image.bytes, image.contentType),
    })),
  });

  const previewFrame = () => {
    let frame = root.querySelector("[data-site-design-frame]");
    if (frame || !frameScroll) return frame;
    frame = document.createElement("iframe");
    frame.className = "site-design__frame";
    frame.dataset.siteDesignFrame = "";
    frame.title = "Published page preview";
    frame.tabIndex = -1;
    frame.setAttribute("sandbox", "");
    frameScroll.append(frame);
    return frame;
  };

  const renderPreview = () => {
    const frame = previewFrame();
    if (!session || !frame) return;
    const fields = currentFields();
    const images = session.images || [];
    const hashes = images.map((image) => image.hash);
    const byHash = new Map(images.map((image) => [image.hash, image.url]));
    const html = buildDesignPreviewPage({
      view,
      siteTitle: session.siteTitle,
      articles: session.articles,
      categoryDescriptions: session.categoryDescriptions,
      theme: fields,
      imageHashes: hashes,
      imageSrc: (hash) => byHash.get(hash) || "",
      logoSrc: byHash.get(fields.logo) || "",
      categoryName: session.categoryName,
      articleId: session.articleId,
      screenshotSlots: session.screenshotSlots,
      helpUrl: session.helpUrl,
      siteLinks: session.siteLinks,
      locale: session.locale,
      description: session.description,
    });
    frame.style.width = `${width}px`;
    frame.srcdoc = html;
    const logo = images.find((image) => image.hash === fields.logo);
    if (summary) {
      summary.textContent = designPreviewSummary({
        view,
        theme: fields,
        logoLabel: logo ? (logo.alt || logo.hash.slice(0, 12)) : "",
        width,
      });
      syncSummaryToggle();
    }
    paintSwatches();
    root.querySelectorAll("[data-site-design-view]").forEach((button) => {
      const active = button.dataset.siteDesignView === view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    root.querySelectorAll("[data-site-design-width]").forEach((button) => {
      const active = Number(button.dataset.siteDesignWidth) === width;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };

  const fillFields = (theme) => {
    for (const name of ["background", "text", "link", "font", "layout"]) {
      const input = root.querySelector(`[data-site-design-${name}]`);
      if (input) input.value = theme[name] ?? "";
    }
    paintSwatches();
  };

  const focusable = () => [...root.querySelectorAll("button, input, select, textarea, [href], [tabindex]:not([tabindex='-1'])")]
    .filter((element) => !element.disabled && element.getClientRects().length > 0);

  const open = async () => {
    session = await getSession?.();
    root.hidden = false;
    document.body.dataset.siteDesignOpen = "true";
    setBackgroundInert(true);
    showStatus(status, "");
    summaryExpanded = false;
    if (summary) summary.scrollTop = 0;
    if (!session?.ready) {
      if (empty) empty.hidden = false;
      if (workspace) workspace.hidden = true;
      root.querySelector("[data-site-design-back]")?.focus();
      return;
    }
    if (empty) empty.hidden = true;
    if (workspace) workspace.hidden = false;
    const title = root.querySelector("[data-site-design-title]");
    if (title) title.textContent = session.siteTitle;
    session = withImageUrls(session);
    const pending = session.pendingFields;
    const resumed = pending || session.draft?.design || session.theme;
    session.pendingLogo = pending?.logo && !/^[a-f0-9]{64}$/u.test(String(pending.logo).trim().toLowerCase())
      ? String(pending.logo)
      : "";
    fillFields(resumed);
    renderLogos(session.pendingLogo ? "" : (resumed?.logo || session.theme?.logo || ""));
    savedDesign = designFields(session.draft?.design || session.theme);
    draftRevision = session.draft?.revision || null;
    dirty = Boolean(pending) || Boolean(session.draft?.design);
    conflicted = Boolean(session.draft && session.draftCurrent === false);
    reviewed = null;
    sessionToken += 1;
    paintDraftState();
    hideReview();
    if (conflicted && conflict) {
      conflict.hidden = false;
      showReviewStep();
    }
    const applyButton = root.querySelector("[data-site-design-apply]");
    if (applyButton) applyButton.hidden = !session.writable || !session.verified || session.themeCanApply === false;
    const confirmButton = root.querySelector("[data-site-design-confirm]");
    if (confirmButton) {
      confirmButton.hidden = !session.writable || !session.verified || session.themeCanApply === false;
      confirmButton.disabled = confirmButton.hidden;
    }
    const recoverButton = root.querySelector("[data-site-design-recover]");
    if (recoverButton) recoverButton.hidden = !session.backup || !session.writable || !session.verified;
    const exportButton = root.querySelector("[data-site-design-export]");
    if (exportButton) exportButton.hidden = !session.draft && !dirty;
    if (themeNote) {
      const blocked = session.themeCanApply === false;
      themeNote.hidden = !blocked && !(session.themeNotes || []).length;
      themeNote.textContent = blocked
        ? `${(session.themeNotes || []).join(" ")} This theme.json cannot be replaced. Download the original file, repair it, then try again.`.trim()
        : (session.themeNotes || []).join(" ");
    }
    view = "home";
    width = 1280;
    pane = "preview";
    applyPane();
    renderPreview();
    root.querySelector("[data-site-design-back]")?.focus();
  };

  const close = () => {
    root.querySelector("[data-site-design-frame]")?.remove();
    root.hidden = true;
    delete document.body.dataset.siteDesignOpen;
    setBackgroundInert(false);
    showStatus(status, "");
    summaryExpanded = false;
    if (summary) summary.scrollTop = 0;
    session = null;
    onClose?.();
  };

  const downloadDesign = () => {
    if (!session?.ready) return;
    if (session.themeCanApply === false && !session.draft && !dirty) {
      const original = session.themeOriginalBytes;
      if (original) downloadBlob(new Blob([original], { type: "application/json" }), "theme.json");
      showStatus(status, "Downloaded the original theme.json. Repair it, then download a new design. The center folder is unchanged.");
      return;
    }
    const fields = currentFields();
    if (![fields.background, fields.text, fields.link].every((value) => THEME_COLOR.test(String(value || "").trim()))) {
      showStatus(status, "Enter six-digit hex colors before downloading theme.json.");
      return;
    }
    const compiled = compileCenterTheme({
      ...fields,
      imageHashes: (session.images || []).map((image) => image.hash),
    });
    downloadBlob(new Blob([compiled.bytes], { type: "application/json" }), "theme.json");
    const notes = compiled.notes?.length ? ` ${compiled.notes.join(" ")}` : "";
    showStatus(status, `Downloaded theme.json. The center folder is unchanged. Place the file beside catalog.json, then publish to update the public site.${notes}`);
  };

  root.addEventListener("input", (event) => {
    if (!session?.ready) return;
    if (event.target.matches("[data-site-design-picker]")) {
      const name = event.target.dataset.siteDesignPicker;
      const input = root.querySelector(`[data-site-design-${name}]`);
      if (input) input.value = event.target.value;
    }
    if (event.target.matches("[data-site-design-logo]")) session.pendingLogo = "";
    showStatus(status, "");
    markDirty();
    renderPreview();
  });
  root.addEventListener("change", () => {
    if (!session?.ready) return;
    showStatus(status, "");
    markDirty();
    renderPreview();
  });
  root.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "close-site-design") {
      event.preventDefault();
      close();
      return;
    }
    if (action === "download-site-design") {
      event.preventDefault();
      downloadDesign();
      return;
    }
    if (action === "save-site-design-draft") {
      event.preventDefault();
      const token = sessionToken;
      const fields = currentFields();
      Promise.resolve(onSaveDraft?.(fields)).then((result) => {
        if (token !== sessionToken) return;
        if (result?.ok) {
          const saved = designFields(result.design || fields);
          const current = designFields(currentFields());
          if (["background", "text", "link", "font", "layout", "logo"].some((name) => saved[name] !== current[name])) {
            showStatus(status, "The draft changed while it was saving. Save again to keep the current values.");
            return;
          }
          savedDesign = saved;
          draftRevision = result.revision || draftRevision;
          dirty = false;
          conflicted = false;
          paintDraftState();
          const exportButton = root.querySelector("[data-site-design-export]");
          if (exportButton) exportButton.hidden = false;
          showStatus(status, "Saved a private design draft in this browser. The center folder is unchanged.");
        } else {
          showStatus(status, result?.error || "The private draft could not be saved. The design is still open in this window.");
        }
      }).catch(() => {
        if (token !== sessionToken) return;
        showStatus(status, "The private draft could not be saved. The design is still open in this window.");
      });
      return;
    }
    if (action === "review-site-design") {
      event.preventDefault();
      hideReview();
      if (review) {
        const fields = designFields(currentFields());
        const compiled = compileCenterTheme({
          ...fields,
          imageHashes: (session?.images || []).map((image) => image.hash),
        });
        reviewed = {
          fields,
          bytes: compiled.bytes,
          baseline: session?.theme || {},
        };
        const destination = root.querySelector("[data-site-design-destination]");
        const list = root.querySelector("[data-site-design-changes]");
        if (destination) {
          destination.textContent = session?.writable && session?.verified
            ? `Destination: theme.json in the ${session.folderName || "center"} folder.`
            : "This folder cannot be changed from Site Design. Download the design instead.";
        }
        if (list) {
          const changes = designChanges(session?.theme || {}, fields);
          list.replaceChildren(...(changes.length ? changes : [{ field: "design", from: "current", to: "unchanged" }]).map((change) => {
            const item = document.createElement("li");
            if (change.field === "design") item.textContent = "No design fields changed.";
            else if (change.field === "logo") {
              item.textContent = `logo: ${change.from === "(default)" ? "No logo" : "Selected logo"} → ${change.to === "(default)" ? "No logo" : "Selected logo"}`;
              item.title = `${change.from} → ${change.to}`;
            } else item.textContent = `${change.field}: ${change.from} → ${change.to}`;
            return item;
          }));
        }
        review.hidden = false;
        showReviewStep();
        root.querySelector(".site-design__inspector")?.scrollTo(0, 0);
      }
      return;
    }
    if (action === "return-site-design-fields") {
      event.preventDefault();
      hideReview();
      return;
    }
    if (action === "cancel-site-design-review") {
      event.preventDefault();
      hideReview();
      return;
    }
    if (action === "apply-site-design") {
      event.preventDefault();
      showStatus(status, "Review the design before applying it.");
      return;
    }
    if (action === "confirm-site-design-apply") {
      event.preventDefault();
      if (!reviewed || applying) {
        showStatus(status, "Review the design before applying it.");
        return;
      }
      if (!session?.writable || !session?.verified || session.themeCanApply === false) {
        showStatus(status, "This folder cannot be changed from Site Design. Download the design instead.");
        return;
      }
      const current = designFields(currentFields());
      if (["background", "text", "link", "font", "layout", "logo"].some((name) => current[name] !== reviewed.fields[name])) {
        reviewed = null;
        hideReview();
        showStatus(status, "The design changed after review. Review it again before applying.");
        return;
      }
      applying = true;
      const token = sessionToken;
      const proposal = reviewed;
      Promise.resolve(onApply?.({
        ...proposal.fields,
        reviewedBytes: proposal.bytes,
        revision: draftRevision,
      })).then(async (result) => {
        if (token !== sessionToken) return;
        applying = false;
        if (result?.stale) {
          hideReview();
          conflicted = true;
          if (conflict) conflict.hidden = false;
          showReviewStep();
          paintDraftState();
          showStatus(status, result.error || "theme.json changed after this design was reviewed. The current file was left unchanged.");
          return;
        }
        if (result?.ok) {
          hideReview();
          reviewed = null;
          session = withImageUrls(await getSession?.() || session);
          fillFields(session.theme || proposal.fields);
          renderLogos(session.theme?.logo || "");
          savedDesign = designFields(session.theme || proposal.fields);
          dirty = false;
          conflicted = false;
          draftRevision = null;
          if (session) session.applied = true;
          paintDraftState();
          renderPreview();
          const recoverButton = root.querySelector("[data-site-design-recover]");
          if (recoverButton) recoverButton.hidden = !result.backup;
          showStatus(status, result.wrote === false
            ? "The center theme already matches this design. No file was written."
            : "Applied theme.json to this center. Publish to update the public site.");
          return;
        }
        if (result?.uncertain) {
          const recoverButton = root.querySelector("[data-site-design-recover]");
          if (recoverButton) recoverButton.hidden = !result.backup;
        }
        showStatus(status, result?.error || "The design could not be applied. Inspect the folder before trying again.");
      }).catch(() => {
        if (token !== sessionToken) return;
        applying = false;
        showStatus(status, "The design could not be applied. Inspect the folder before trying again.");
      });
      return;
    }
    if (action === "recover-site-design") {
      event.preventDefault();
      const token = sessionToken;
      Promise.resolve(onRecover?.()).then(async (result) => {
        if (token !== sessionToken) return;
        if (result?.ok) {
          session = withImageUrls(await getSession?.() || session);
          fillFields(session.theme || {});
          renderLogos(session.theme?.logo || "");
          savedDesign = designFields(session.theme || {});
          dirty = false;
          reviewed = null;
          hideReview();
          paintDraftState();
          renderPreview();
        }
        showStatus(status, result?.ok
          ? "Restored the previous theme.json. Publish to update the public site."
          : (result?.error || "The previous theme could not be restored."));
      });
      return;
    }
    if (action === "reload-site-design") {
      event.preventDefault();
      Promise.resolve(onReload?.()).then(async () => {
        session = withImageUrls(await getSession?.() || session);
        fillFields(session.theme || {});
        renderLogos(session.theme?.logo || "");
        hideReview();
        conflicted = Boolean(session.draft);
        paintDraftState();
        renderPreview();
        showStatus(status, "Showing the theme now in the folder. The private draft is still available to export.");
      });
      return;
    }
    if (action === "keep-site-design-draft") {
      event.preventDefault();
      const token = sessionToken;
      const fields = currentFields();
      Promise.resolve(onSaveDraft?.(fields)).then((result) => {
        if (token !== sessionToken) return;
        hideReview();
        if (result?.ok) {
          savedDesign = designFields(result.design || fields);
          draftRevision = result.revision || draftRevision;
          dirty = false;
          conflicted = false;
          paintDraftState();
          showStatus(status, "Kept this private draft. The center folder is unchanged.");
        } else {
          showStatus(status, result?.error || "The private draft could not be saved. Export it before leaving this window.");
        }
      });
      return;
    }
    if (action === "export-site-design-draft") {
      event.preventDefault();
      const fields = currentFields();
      if (![fields.background, fields.text, fields.link].every((value) => THEME_COLOR.test(String(value || "").trim()))) {
        showStatus(status, "Enter six-digit hex colors before exporting the draft.");
        return;
      }
      const compiled = compileCenterTheme({
        ...fields,
        imageHashes: (session?.images || []).map((image) => image.hash),
      });
      downloadBlob(new Blob([compiled.bytes], { type: "application/json" }), "theme.json");
      showStatus(status, "Exported the private draft. The center folder is unchanged.");
      return;
    }
    const viewButton = event.target.closest("[data-site-design-view]");
    if (viewButton) {
      view = viewButton.dataset.siteDesignView;
      renderPreview();
      return;
    }
    const widthButton = event.target.closest("[data-site-design-width]");
    if (widthButton) {
      width = Number(widthButton.dataset.siteDesignWidth) || 1280;
      renderPreview();
      return;
    }
    const paneButton = event.target.closest("[data-site-design-pane]");
    if (paneButton instanceof HTMLButtonElement) {
      pane = paneButton.dataset.siteDesignPane === "settings" ? "settings" : "preview";
      applyPane();
      syncSummaryToggle();
      return;
    }
    if (event.target.closest("[data-site-design-summary-toggle]")) {
      summaryExpanded = !summaryExpanded;
      if (!summaryExpanded && summary) summary.scrollTop = 0;
      syncSummaryToggle();
    }
  });
  narrowLayout.addEventListener("change", () => {
    applyPane();
    queueSummarySync();
  });
  window.addEventListener("resize", queueSummarySync);
  if (summary && typeof ResizeObserver === "function") {
    new ResizeObserver(() => queueSummarySync()).observe(summary);
  }
  document.addEventListener("keydown", (event) => {
    if (root.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab") return;
    const items = focusable();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    } else if (!root.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  });

  return {
    open,
    close,
    isOpen: () => !root.hidden,
    currentTheme: () => effectiveDesignTheme(currentFields(), (session?.images || []).map((image) => image.hash)),
    widths: WIDTHS,
  };
};
