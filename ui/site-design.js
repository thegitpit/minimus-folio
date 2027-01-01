import { compileCenterTheme } from "../center-folder.js";
import { downloadBlob } from "./export-drawer.js";
import { buildDesignPreviewPage, designPreviewSummary, effectiveDesignTheme } from "./design-preview.js";
import { describeLogo, inspectIconImage, inspectLogoImage } from "../scripts/logo-image.js";
import { checkPendingLogo, designArchive, loadLogoAsset, normalizeIconFile, normalizeLogoFile, verifyLogoDecodes } from "./design-logo.js";
import { baselinesMatch, bytesDigest, decodeBytes, designChanges, designFields, loadBaseline, sameDesign } from "./design-session.js";

const WIDTHS = [1280, 768, 390];
const THEME_COLOR = /^#[0-9A-Fa-f]{6}$/u;
const THEME_IMAGE_HASH = /^[a-f0-9]{64}$/u;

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

const previewImageDecodes = async (url) => {
  if (!url) return false;
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image.naturalWidth > 0 && image.naturalHeight > 0;
  } catch {
    return false;
  }
};

const validColors = (fields) => [fields.background, fields.text, fields.link].every((value) => THEME_COLOR.test(String(value || "").trim()));

export const createSiteDesign = ({
  root,
  getSession,
  refreshSession,
  readAppliedTheme,
  checkLogo,
  onClose,
  onSaveDraft,
  onApply,
  onRecover,
} = {}) => {
  if (!root) return { open() {}, close() {}, isOpen: () => false };

  const frameScroll = root.querySelector("[data-site-design-frame-scroll]");
  const summary = root.querySelector("[data-site-design-summary]");
  const previewStatus = root.querySelector("[data-site-design-preview-status]");
  const summaryToggle = root.querySelector("[data-site-design-summary-toggle]");
  const status = root.querySelector("[data-site-design-status]");
  const themeNote = root.querySelector("[data-site-design-theme-note]");
  const logoList = root.querySelector("[data-site-design-logos]");
  const empty = root.querySelector("[data-site-design-empty]");
  const workspace = root.querySelector("[data-site-design-workspace]");
  const draftState = root.querySelector("[data-site-design-draft-state]");
  const review = root.querySelector("[data-site-design-review]");
  const conflict = root.querySelector("[data-site-design-conflict]");
  const inspector = root.querySelector(".site-design__inspector");
  const fieldsRegion = root.querySelector(".site-design__fields");
  const confirmButton = root.querySelector("[data-site-design-confirm]");
  const repair = root.querySelector("[data-site-design-repair]");
  const repairAccept = root.querySelector("[data-site-design-repair-accept]");
  const draftsRegion = root.querySelector("[data-site-design-drafts]");
  const draftList = root.querySelector("[data-site-design-draft-list]");
  let session = null;
  let draft = null;
  let retained = null;
  let applied = false;
  let conflicted = false;
  let reviewed = null;
  let sessionToken = 0;
  let busy = false;
  let assets = new Map();
  let choosing = 0;
  let choosingDark = 0;
  let choosingIcon = 0;
  let preparing = false;
  let preparingRole = "";
  const preparingRoles = new Set();
  const choiceStamp = () => `${choosing}:${choosingDark}:${choosingIcon}`;
  let surface = "light";
  let reviewing = 0;
  let saveSerial = 0;
  let appliedSave = 0;
  const logoCancel = root.querySelector("[data-site-design-logo-cancel]");
  const logoFile = root.querySelector("[data-site-design-logo-file]");
  const logoChoose = root.querySelector("[data-site-design-logo-choose]");
  const logoRemove = root.querySelector("[data-site-design-logo-remove]");
  const logoThumb = root.querySelector("[data-site-design-logo-thumb]");
  const logoDetails = root.querySelector("[data-site-design-logo-details]");
  const logoReview = root.querySelector("[data-site-design-logo-review]");
  const darkLogoFile = root.querySelector("[data-site-design-dark-logo-file]");
  const iconFile = root.querySelector("[data-site-design-icon-file]");
  const downloadButton = root.querySelector("[data-action='download-site-design']");
  let committing = false;
  let locked = [];
  const progress = root.querySelector("[data-site-design-progress]");
  const backButton = root.querySelector("[data-site-design-back]");
  let step = "";
  let view = "home";
  let width = 1280;
  let pane = "preview";
  let summaryExpanded = false;
  const narrowLayout = window.matchMedia("(max-width: 767px)");
  const shortLayout = window.matchMedia("(max-height: 32rem)");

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

  const canWrite = () => Boolean(session?.ready && session.writable && session.verified && session.themeCanApply !== false && !session.writeBlocked);
  const cannotWrite = () => session?.writeBlocked || "This folder cannot be changed from Site Design. Download the design instead.";

  const lockControls = () => {
    for (const control of inspector?.querySelectorAll("input, select, textarea, button") || []) {
      if (control.disabled) continue;
      control.disabled = true;
      locked.push(control);
    }
  };

  const startBusy = (label) => {
    busy = true;
    committing = false;
    inspector?.setAttribute("aria-busy", "true");
    showStatus(progress, label);
    lockControls();
    progress?.focus({ preventScroll: true });
  };

  const endBusy = () => {
    busy = false;
    committing = false;
    inspector?.removeAttribute("aria-busy");
    showStatus(progress, "");
    for (const control of locked) control.disabled = false;
    locked = [];
    if (backButton) backButton.disabled = false;
    paintState();
  };

  const commitGate = (token) => () => {
    if (token !== sessionToken || !session?.ready) return "Site Design closed before the write started. The center was left unchanged.";
    committing = true;
    if (backButton) backButton.disabled = true;
    return "";
  };
  const centerImage = (hash) => (session?.images || []).find((image) => image.hash === hash) || null;
  const privateHashes = (owner = draft) => [owner?.privateLogo, owner?.privateDarkLogo, owner?.privateIcon].filter(Boolean);
  const privateAsset = (hash, owner = draft) => (hash && privateHashes(owner).includes(hash) && !centerImage(hash) ? assets.get(hash) || null : null);
  const pendingAsset = (hash) => privateAsset(hash);
  const logoImage = (hash) => centerImage(hash) || pendingAsset(hash);
  const selectedHashes = (fields) => [...new Set([fields.logo, fields.darkLogo, fields.icon].filter(Boolean))];
  const verifiedPrivate = async (hash) => {
    if (!THEME_IMAGE_HASH.test(hash || "") || centerImage(hash)) return null;
    const cached = assets.get(hash);
    if (cached?.bytes) {
      const checked = await checkPendingLogo(hash, cached.bytes);
      if (checked) return rememberAsset(checked);
      assets.delete(hash);
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const loaded = await loadLogoAsset(session?.draftHome, hash).catch(() => null);
      if (loaded) return rememberAsset(loaded);
    }
    return null;
  };
  const collectSelected = async (fields, token) => {
    const images = [];
    for (const hash of selectedHashes(fields)) {
      if (token !== sessionToken) return null;
      const center = centerImage(hash);
      if (center?.bytes) {
        images.push(center);
        continue;
      }
      const asset = await verifiedPrivate(hash);
      if (token !== sessionToken) return null;
      if (!asset?.bytes) return false;
      if (fields.icon === hash && !inspectIconImage(asset.bytes, { strict: true }).ok) return false;
      images.push(asset);
    }
    return images;
  };
  const imageHashes = () => {
    const hashes = (session?.images || []).map((image) => image.hash);
    for (const hash of privateHashes()) if (pendingAsset(hash) && !hashes.includes(hash)) hashes.push(hash);
    return hashes;
  };
  const rememberAsset = (asset) => {
    if (!asset) return null;
    const known = assets.get(asset.hash);
    if (known) return known;
    const entry = Object.freeze({ ...asset, url: bytesToDataUrl(asset.bytes, "image/png"), alt: "New logo from this device" });
    assets.set(asset.hash, entry);
    return entry;
  };
  const logoProblem = (hash) => {
    if (!hash) return "";
    const state = session?.logoStates?.[hash];
    if (state === "mismatch") return "The logo file in the center folder does not match its name. Folio will not replace it. Choose another image or remove the logo.";
    if (state === "unreadable") return "The logo file in the center folder could not be read.";
    const image = logoImage(hash);
    if (!image) return "The selected logo is missing. The header shows the site name alone. Choose the same image again to restore it, or remove the logo.";
    const keep = hash === session?.theme?.logo && !pendingAsset(hash);
    const info = inspectLogoImage(image.bytes, { strict: !keep });
    const reason = info.ok ? image.problem : info.reason;
    return reason ? `This image cannot be used as a logo. ${reason}` : "";
  };

  const currentFields = () => ({
    background: fieldValue(root, "background"),
    text: fieldValue(root, "text"),
    link: fieldValue(root, "link"),
    font: fieldValue(root, "font") || "serif",
    layout: fieldValue(root, "layout") || "stack",
    logo: root.querySelector("[data-site-design-logo]:checked")?.value || "",
    showName: root.querySelector("[data-site-design-show-name]") ? root.querySelector("[data-site-design-show-name]").checked : session?.theme?.showName !== false,
    darkLogo: root.querySelector("[data-site-design-dark-logo]:checked")?.value || "",
    icon: root.querySelector("[data-site-design-icon]:checked")?.value || "",
    version: session?.theme?.version === 2 || draft?.saved?.version === 2 ? 2 : 1,
  });

  const reference = () => designFields(draft?.saved || session?.theme || {});
  const isDirty = () => Boolean(session?.ready) && !sameDesign(currentFields(), reference());

  const newDraft = (baseline = session?.baseline) => ({ id: crypto.randomUUID(), revision: null, saved: null, baseline });
  const adoptDraft = (record) => ({
    id: record.draftId,
    revision: record.revision,
    saved: designFields(record.design),
    baseline: loadBaseline(record.baseline) || { state: "unreadable", bytes: null, digest: null },
    privateLogo: record.logoAsset || "",
    privateDarkLogo: record.darkLogoAsset || "",
    privateIcon: record.iconAsset || "",
  });

  const setHidden = (selector, hidden) => {
    const node = root.querySelector(selector);
    if (node) node.hidden = hidden;
  };

  const paintState = () => {
    if (!draftState) return;
    if (!session?.ready) {
      draftState.textContent = "No center";
      return;
    }
    const dirty = isDirty();
    let label = "No changes";
    if (conflicted) label = "Conflict";
    else if (dirty) label = "Unsaved draft";
    else if (draft?.saved) label = "Saved in this browser";
    else if (applied) label = "Applied design";
    else if (!session.verified) label = "Read-only";
    draftState.textContent = label;
    setHidden("[data-site-design-apply]", !canWrite() || conflicted);
    setHidden("[data-site-design-recover]", !canWrite() || !session.recovery || session.recovery.state === "absent");
    setHidden("[data-site-design-backup-export]", !session.backupExport || !["present", "absent"].includes(session.backupExport.state));
    const absentNote = root.querySelector("[data-site-design-absent-recovery]");
    if (absentNote) absentNote.hidden = !(canWrite() && session.recovery?.state === "absent");
    setHidden("[data-site-design-export]", !(dirty || draft?.saved || retained));
    setHidden("[data-site-design-v1-export]", session?.theme?.version !== 2);
    setHidden("[data-site-design-reconcile]", !(canWrite() && (conflicted || retained)));
    if (confirmButton) {
      confirmButton.hidden = !canWrite();
      const upgradeReady = !reviewed?.upgrade || (root.querySelector("[data-site-design-upgrade-tools]")?.checked && root.querySelector("[data-site-design-upgrade-copies]")?.checked);
      confirmButton.disabled = !canWrite() || busy || Boolean(reviewed?.logoProblem) || Boolean(reviewed?.losses.length && !repairAccept?.checked) || !upgradeReady;
    }
    for (const control of root.querySelectorAll("[data-action='save-site-design-draft'], [data-action='review-site-design'], [data-action='download-site-design'], [data-site-design-export]")) {
      control.disabled = preparing;
    }
    if (logoCancel) logoCancel.hidden = !preparingRoles.has("logo");
    const darkCancel = root.querySelector("[data-site-design-dark-logo-cancel]");
    const iconCancel = root.querySelector("[data-site-design-icon-cancel]");
    if (darkCancel) darkCancel.hidden = !preparingRoles.has("darkLogo");
    if (iconCancel) iconCancel.hidden = !preparingRoles.has("icon");
    if (busy) lockControls();
  };

  const syncStep = () => {
    const compact = narrowLayout.matches || shortLayout.matches;
    inspector?.classList.toggle("is-reviewing", Boolean(step));
    if (fieldsRegion) fieldsRegion.hidden = Boolean(step) && compact;
    if (step && narrowLayout.matches && pane !== "settings") {
      pane = "settings";
      applyPane();
    }
  };

  const hideReview = () => {
    reviewing += 1;
    reviewed = null;
    step = "";
    if (review) review.hidden = true;
    if (conflict) conflict.hidden = true;
    syncStep();
  };

  const showStep = (name) => {
    step = name;
    if (review) review.hidden = name !== "review";
    if (conflict) conflict.hidden = name !== "conflict";
    syncStep();
    inspector?.scrollTo(0, 0);
    (name === "review" ? review : conflict)?.querySelector("h2")?.focus({ preventScroll: true });
  };

  const logoLabel = (hash) => {
    if (!hash || hash === "(default)") return "No logo";
    const image = logoImage(hash);
    const label = image ? (image.alt || "Center image") : "Missing logo";
    return label.length > 48 ? `${label.slice(0, 47)}…` : label;
  };

  const changeItems = (changes) => changes.map((change) => {
    const item = document.createElement("li");
    if (change.field === "logo") {
      item.textContent = `logo: ${logoLabel(change.from)} → ${logoLabel(change.to)}`;
      item.title = `${change.from} → ${change.to}`;
      item.setAttribute("aria-label", `logo: ${logoLabel(change.from)} (${change.from}) → ${logoLabel(change.to)} (${change.to})`);
    } else if (change.field === "showName") {
      item.textContent = change.to === false || change.to === "false" ? "Site name: shown → hidden" : "Site name: hidden → shown";
    } else if (change.field === "darkLogo" || change.field === "icon") {
      const label = change.field === "darkLogo" ? "dark logo" : "favicon";
      item.textContent = `${label}: ${logoLabel(change.from)} → ${logoLabel(change.to)}`;
      item.title = `${change.from} → ${change.to}`;
    } else if (change.field === "version") {
      item.textContent = `theme format: ${change.from} → ${change.to}`;
    } else item.textContent = `${change.field}: ${change.from} → ${change.to}`;
    return item;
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

  const roleMeta = {
    logo: { list: logoList, attr: "data-site-design-logo", name: "site-design-logo", empty: "No logo", missing: "Logo missing from this center", invalid: "Logo is not an image hash", note: "[data-site-design-logo-note]", kept: () => session?.theme?.logo, icon: false },
    darkLogo: { list: root.querySelector("[data-site-design-dark-logos]"), attr: "data-site-design-dark-logo", name: "site-design-dark-logo", empty: "No dark logo", missing: "Dark logo missing from this center", invalid: "Dark logo is not an image hash", note: "[data-site-design-dark-logo-note]", kept: () => session?.theme?.darkLogo, icon: false },
    icon: { list: root.querySelector("[data-site-design-icons]"), attr: "data-site-design-icon", name: "site-design-icon", empty: "No favicon", missing: "Favicon missing from this center", invalid: "Favicon is not an image hash", note: "[data-site-design-icon-note]", kept: () => session?.theme?.icon, icon: true },
  };

  const inspectRole = (bytes, role, strict) => (
    roleMeta[role].icon
      ? inspectIconImage(bytes, { strict: true })
      : inspectLogoImage(bytes, { strict: role === "darkLogo" ? true : strict })
  );

  const renderRoleList = (role, selected = "") => {
    const meta = roleMeta[role];
    if (!meta.list) return;
    const images = session?.images || [];
    const none = document.createElement("label");
    none.className = "site-design__logo";
    const noneInput = document.createElement("input");
    noneInput.type = "radio";
    noneInput.name = meta.name;
    noneInput.setAttribute(meta.attr, "");
    noneInput.value = "";
    noneInput.checked = !selected;
    const noneText = document.createElement("span");
    noneText.textContent = meta.empty;
    none.append(noneInput, noneText);
    const items = [none];
    for (const image of images) {
      const label = document.createElement("label");
      label.className = "site-design__logo";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = meta.name;
      input.setAttribute(meta.attr, "");
      input.value = image.hash;
      input.checked = image.hash === selected;
      const img = document.createElement("img");
      img.src = image.url;
      img.alt = image.alt || "Center image";
      const text = document.createElement("span");
      text.textContent = image.alt || `Center image ${image.hash.slice(0, 8)}`;
      const usable = inspectRole(image.bytes, role, image.hash !== meta.kept());
      if (!usable.ok && image.hash !== selected) {
        input.disabled = true;
        text.textContent = `${text.textContent} (cannot be a new ${role === "icon" ? "favicon" : role === "darkLogo" ? "dark logo" : "logo"})`;
      }
      label.append(input, img, text);
      items.push(label);
    }
    const pending = pendingAsset(selected);
    if (pending) {
      const label = document.createElement("label");
      label.className = "site-design__logo";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = meta.name;
      input.setAttribute(meta.attr, "");
      input.value = selected;
      input.checked = true;
      const img = document.createElement("img");
      img.src = pending.url;
      img.alt = "New image from this device";
      const text = document.createElement("span");
      text.textContent = "New image from this device";
      label.append(input, img, text);
      items.splice(1, 0, label);
    } else if (selected && !images.some((image) => image.hash === selected)) {
      const label = document.createElement("label");
      label.className = "site-design__logo";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = meta.name;
      input.setAttribute(meta.attr, "");
      input.value = selected;
      input.checked = true;
      const text = document.createElement("span");
      text.textContent = THEME_IMAGE_HASH.test(selected) ? meta.missing : meta.invalid;
      label.append(input, text);
      items.push(label);
    }
    meta.list.replaceChildren(...items);
    const note = root.querySelector(meta.note);
    if (note) {
      note.textContent = images.length
        ? "Or choose an image already in this center."
        : "This center has no image to use yet.";
    }
  };

  const renderLogos = (selected = "") => {
    renderRoleList("logo", selected);
    renderRoleList("darkLogo", currentFields().darkLogo);
    renderRoleList("icon", currentFields().icon);
  };

  const withImageUrls = (next) => {
    for (const asset of next?.logoAssets || []) rememberAsset(asset);
    return {
    ...next,
    images: (next?.images || []).map((image) => ({
      ...image,
      url: image.url || bytesToDataUrl(image.bytes, image.contentType),
    })),
    };
  };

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

  const paintLogo = (hash) => {
    const image = logoImage(hash);
    const info = image && !image.problem ? inspectLogoImage(image.bytes) : null;
    if (logoThumb) {
      logoThumb.hidden = !info?.ok;
      if (info?.ok) logoThumb.src = image.url;
      else logoThumb.removeAttribute("src");
    }
    if (logoDetails) {
      const problem = logoProblem(hash);
      let text = "No logo. The header shows the site name.";
      if (hash && info?.ok) text = `${describeLogo(info)}.${pendingAsset(hash) ? " Kept in this browser until you apply." : ""}`;
      if (problem) text = info?.ok ? `${describeLogo(info)}. ${problem}` : problem;
      if (preparing) text = "Preparing the logo. Save, review and download wait until it is ready.";
      logoDetails.textContent = text;
    }
    if (logoChoose) logoChoose.textContent = hash ? "Replace logo from device" : "Choose logo from device";
    if (logoRemove) logoRemove.hidden = !hash;
    const paintExtra = (role, value) => {
      const thumb = root.querySelector(`[data-site-design-${role === "darkLogo" ? "dark-logo" : "icon"}-thumb]`);
      const details = root.querySelector(`[data-site-design-${role === "darkLogo" ? "dark-logo" : "icon"}-details]`);
      const choose = root.querySelector(`[data-site-design-${role === "darkLogo" ? "dark-logo" : "icon"}-choose]`);
      const remove = root.querySelector(`[data-site-design-${role === "darkLogo" ? "dark-logo" : "icon"}-remove]`);
      const image = logoImage(value);
      const info = image && !image.problem ? inspectRole(image.bytes, role, false) : null;
      if (thumb) {
        thumb.hidden = !info?.ok;
        if (info?.ok) thumb.src = image.url;
        else thumb.removeAttribute("src");
      }
      if (details) {
        let text = role === "icon" ? "No favicon." : "No dark logo. The dark sample uses the primary logo.";
        if (value && info?.ok) text = `${describeLogo(info)}.${pendingAsset(value) ? " Kept in this browser until you apply." : ""}`;
        if (value && !image) text = role === "icon" ? "The selected favicon is missing. Choose the same image again to restore it, or remove the favicon." : "The selected dark logo is missing. Choose the same image again to restore it, or remove the dark logo.";
        else if (value && !info?.ok) text = image?.problem || `This image cannot be used as a ${role === "icon" ? "favicon" : "dark logo"}.`;
        if (preparingRole === role) text = `Preparing the ${role === "icon" ? "favicon" : "dark logo"}. Save, review and download wait until it is ready.`;
        details.textContent = text;
      }
      if (choose) choose.textContent = value ? (role === "icon" ? "Replace favicon from device" : "Replace dark logo from device") : (role === "icon" ? "Choose favicon from device" : "Choose dark logo from device");
      if (remove) remove.hidden = !value;
    };
    paintExtra("darkLogo", currentFields().darkLogo);
    paintExtra("icon", currentFields().icon);
    if (downloadButton) {
      const pending = [hash, currentFields().darkLogo, currentFields().icon].some((item) => pendingAsset(item));
      downloadButton.textContent = pending && session?.themeCanApply !== false ? "Download design files" : "Download theme.json";
    }
  };

  const PREVIEW_LOAD_MS = 1800;
  const PREVIEW_STALE = "The preview did not load. The last page is still shown. Change a setting to try again.";
  const PREVIEW_UNAVAILABLE = "The preview is unavailable. Change a setting to try again.";
  let previewTicket = 0;
  let previewTimer = 0;
  let previewBinding = null;
  let previewNavPending = 0;
  let previewNavStuck = false;
  let previewNavLoaded = false;
  let previewLoadUntrusted = false;
  let previewDisplayed = false;
  const livePreviewFrame = () => root.querySelector("[data-site-design-frame]");
  const clearPreviewWait = () => {
    if (previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = 0;
    }
    if (previewBinding) {
      previewBinding.frame.removeEventListener("load", previewBinding.onLoad);
      if (!previewBinding.frame.hasAttribute("data-site-design-frame")) previewBinding.frame.remove();
      previewBinding = null;
    }
  };
  const makePreviewFrame = () => {
    const frame = document.createElement("iframe");
    frame.className = "site-design__frame";
    frame.dataset.siteDesignFrame = "";
    frame.title = "Published page preview";
    frame.tabIndex = -1;
    frame.setAttribute("sandbox", "");
    return frame;
  };
  const keepPreviewPlace = () => {
    const focused = document.activeElement;
    const scrollTop = frameScroll?.scrollTop || 0;
    const scrollLeft = frameScroll?.scrollLeft || 0;
    return () => {
      if (frameScroll) {
        frameScroll.scrollTop = scrollTop;
        frameScroll.scrollLeft = scrollLeft;
      }
      if (focused instanceof HTMLElement && focused.isConnected && document.activeElement !== focused) {
        focused.focus({ preventScroll: true });
      }
    };
  };
  const clearPreviewProblem = () => {
    if (!previewStatus) return;
    previewStatus.hidden = true;
    previewStatus.textContent = "";
  };
  const announcePreviewProblem = () => {
    if (!previewStatus) return;
    previewStatus.hidden = false;
    previewStatus.textContent = previewDisplayed ? PREVIEW_STALE : PREVIEW_UNAVAILABLE;
  };
  const mountPreview = (html, ticket, token, attempt) => {
    if (!session || token !== sessionToken || ticket !== previewTicket || !frameScroll) return;
    clearPreviewWait();
    let frame = livePreviewFrame();
    let candidate = null;
    if (!frame) {
      frame = makePreviewFrame();
      frameScroll.append(frame);
    } else if (attempt > 0) {
      candidate = makePreviewFrame();
      candidate.removeAttribute("data-site-design-frame");
      candidate.hidden = true;
      candidate.setAttribute("aria-hidden", "true");
      candidate.style.width = frame.style.width || `${width}px`;
      frameScroll.append(candidate);
    }
    const target = candidate || frame;
    target.style.width = `${width}px`;
    if (!candidate) {
      frame.dataset.previewRevision = String(ticket);
      delete frame.dataset.previewSettled;
      previewLoadUntrusted = previewNavStuck && !previewNavLoaded;
      previewNavStuck = false;
      previewNavLoaded = false;
      previewNavPending = 0;
    } else {
      previewNavPending = 0;
    }
    let finished = false;
    const onLoad = (event) => {
      if (finished || event.target !== target) return;
      if (!session || token !== sessionToken || ticket !== previewTicket || !target.isConnected) return;
      if (target.getAttribute("srcdoc") !== html) return;
      if (!candidate && livePreviewFrame() !== frame) return;
      if (!candidate) previewDisplayed = true;
      if (!candidate) {
        previewNavLoaded = true;
        if (previewNavPending > 0) previewNavPending -= 1;
        if (previewLoadUntrusted) {
          previewLoadUntrusted = false;
          mountPreview(html, ticket, token, 1);
          return;
        }
        if (previewNavPending > 0) return;
      }
      finished = true;
      const restorePlace = keepPreviewPlace();
      if (candidate) {
        const previous = livePreviewFrame();
        candidate.hidden = false;
        candidate.removeAttribute("aria-hidden");
        candidate.dataset.siteDesignFrame = "";
        candidate.dataset.previewRevision = String(ticket);
        candidate.dataset.previewSettled = String(ticket);
        previous?.replaceWith(candidate);
        previewNavPending = 0;
        previewNavStuck = true;
        previewNavLoaded = true;
        previewLoadUntrusted = false;
      } else {
        frame.dataset.previewSettled = String(ticket);
      }
      previewDisplayed = true;
      clearPreviewWait();
      restorePlace();
      clearPreviewProblem();
    };
    target.addEventListener("load", onLoad);
    previewBinding = { frame: target, onLoad };
    const restorePlace = keepPreviewPlace();
    target.srcdoc = html;
    if (!candidate) {
      previewNavStuck = target.getAttribute("srcdoc") === html;
      if (previewNavStuck) previewNavPending = 1;
    }
    restorePlace();
    previewTimer = setTimeout(() => {
      previewTimer = 0;
      if (finished || !session || token !== sessionToken || ticket !== previewTicket) return;
      if (attempt === 0) {
        mountPreview(html, ticket, token, 1);
        return;
      }
      finished = true;
      candidate?.remove();
      clearPreviewWait();
      announcePreviewProblem();
    }, PREVIEW_LOAD_MS);
  };
  const renderPreview = () => {
    const frame = previewFrame();
    if (!session || !frame) return;
    const ticket = ++previewTicket;
    const token = sessionToken;
    const fields = currentFields();
    const images = session.images || [];
    const chosen = logoImage(fields.logo);
    const usable = chosen && !chosen.problem && inspectLogoImage(chosen.bytes).ok ? chosen : null;
    const darkChosen = logoImage(fields.darkLogo);
    const darkUsable = darkChosen && !darkChosen.problem && inspectLogoImage(darkChosen.bytes, { strict: true }).ok ? darkChosen : null;
    const iconChosen = logoImage(fields.icon);
    const iconUsable = iconChosen && !iconChosen.problem && inspectIconImage(iconChosen.bytes, { strict: true }).ok ? iconChosen : null;
    const hashes = imageHashes();
    const byHash = new Map(images.map((image) => [image.hash, image.url]));
    if (usable) byHash.set(usable.hash, usable.url);
    if (darkUsable) byHash.set(darkUsable.hash, darkUsable.url);
    if (iconUsable) byHash.set(iconUsable.hash, iconUsable.url);
    const paint = (logoConfirmed, shown, decodedDark, decodedPrimary) => {
      if (ticket !== previewTicket || token !== sessionToken || !session) return;
      const html = buildDesignPreviewPage({
      view,
      siteTitle: session.siteTitle,
      articles: session.articles,
      categoryDescriptions: session.categoryDescriptions,
      theme: { ...fields, version: fields.showName === false || fields.darkLogo || fields.icon || fields.version === 2 ? 2 : 1, logoConfirmed, surface },
      imageHashes: hashes,
      imageSrc: (hash) => byHash.get(hash) || "",
      logoSrc: decodedPrimary?.url || "",
      darkLogoSrc: decodedDark?.url || "",
      iconHref: iconUsable?.url || "",
      surface,
      categoryName: session.categoryName,
      articleId: session.articleId,
      screenshotSlots: session.screenshotSlots,
      helpUrl: session.helpUrl,
      siteLinks: session.siteLinks,
      locale: session.locale,
      description: session.description,
    });
    mountPreview(html, ticket, token, 0);
    if (summary) {
      summary.textContent = designPreviewSummary({
        view,
        theme: { ...fields, surface },
        logoLabel: shown ? (shown.alt || `Center image ${shown.hash.slice(0, 8)}`) : "",
        width,
      });
      syncSummaryToggle();
    }
    paintSwatches();
    paintLogo(fields.logo);
    };
    void (async () => {
      const decodedPrimary = usable && (await verifyLogoDecodes(usable.bytes, { strict: false })).ok && await previewImageDecodes(usable.url) ? usable : null;
      const decodedDark = darkUsable && (await verifyLogoDecodes(darkUsable.bytes, { strict: true })).ok && await previewImageDecodes(darkUsable.url) ? darkUsable : null;
      if (ticket !== previewTicket || token !== sessionToken || !session) return;
      const shown = surface === "dark" ? (decodedDark || decodedPrimary) : decodedPrimary;
      paint(Boolean(shown), shown, decodedDark, decodedPrimary);
    })();
    root.querySelectorAll("[data-site-design-surface]").forEach((button) => {
      const active = button.dataset.siteDesignSurface === surface;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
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
    const showName = root.querySelector("[data-site-design-show-name]");
    if (showName) showName.checked = theme.showName !== false;
    paintSwatches();
  };

  const focusable = () => [...root.querySelectorAll("button, input, select, textarea, [href], [tabindex]:not([tabindex='-1'])")]
    .filter((element) => !element.disabled && element.getClientRects().length > 0);

  const showFields = (theme) => {
    const fields = designFields(theme || {});
    fillFields(fields);
    renderLogos(fields.logo);
    renderRoleList("darkLogo", fields.darkLogo);
    renderRoleList("icon", fields.icon);
  };

  const paintDrafts = () => {
    if (!draftsRegion || !draftList) return;
    const others = (session?.drafts || []).filter((row) => row.revision !== draft?.revision && row.revision !== retained?.draft?.revision);
    draftsRegion.hidden = !others.length;
    const title = draftsRegion.querySelector("[data-site-design-drafts-title]");
    if (title) title.textContent = session?.verified ? "Other private drafts" : "Saved drafts from picked folders";
    draftList.replaceChildren(...others.map((row) => {
      const item = document.createElement("li");
      const text = document.createElement("span");
      const when = new Date(row.savedAt);
      text.textContent = `${row.design.background}, ${row.design.layout}${session?.verified ? "" : ` from ${row.folderName || "a picked folder"}`}${Number.isNaN(when.getTime()) ? "" : `, saved ${when.toLocaleString()}`}`;
      const use = document.createElement("button");
      use.type = "button";
      use.dataset.action = "use-site-design-draft";
      use.dataset.revision = row.revision;
      use.textContent = session?.verified ? "Open this draft" : "Use this draft here";
      const out = document.createElement("button");
      out.type = "button";
      out.dataset.action = "export-site-design-draft";
      out.dataset.revision = row.revision;
      out.textContent = "Export this draft";
      item.append(text, use, out);
      return item;
    }));
  };

  const paintThemeNote = () => {
    if (!themeNote) return;
    const blocked = session.themeCanApply === false;
    themeNote.hidden = !blocked && !(session.themeNotes || []).length;
    themeNote.textContent = blocked
      ? `${(session.themeNotes || []).join(" ")} This theme.json cannot be replaced. Download the original file, repair it, then try again.`.trim()
      : (session.themeNotes || []).join(" ");
  };

  const showConflict = (live = session) => {
    conflicted = true;
    reviewed = null;
    const list = root.querySelector("[data-site-design-conflict-changes]");
    if (list) {
      const before = session.themeAt?.(draft?.baseline) || null;
      const changes = before ? designChanges(before, live.theme || {}) : [];
      list.replaceChildren(...changeItems(changes));
      if (!changes.length) {
        const item = document.createElement("li");
        item.textContent = "The bytes of theme.json changed.";
        list.append(item);
      }
    }
    showStep("conflict");
    paintState();
  };

  const loadDraft = (record) => {
    draft = adoptDraft(record);
    retained = null;
    applied = false;
    conflicted = false;
    showFields(record.design);
    if (session.verified && !baselinesMatch(draft.baseline, session.baseline)) showConflict();
    if (!session.verified) draft.baseline = session.baseline;
    paintDrafts();
    paintState();
    renderPreview();
  };

  const open = async (options = {}) => {
    sessionToken += 1;
    previewNavPending = 0;
    previewNavStuck = false;
    previewNavLoaded = false;
    previewLoadUntrusted = false;
    if (!livePreviewFrame()) previewDisplayed = false;
    clearPreviewProblem();
    clearV1Review();
    const token = sessionToken;
    endBusy();
    const next = await getSession?.(options);
    if (token !== sessionToken) return;
    assets = new Map();
    choosing += 1;
    choosingDark += 1;
    choosingIcon += 1;
    preparingRoles.clear();
    preparing = false;
    preparingRole = "";
    session = next;
    root.hidden = false;
    document.body.dataset.siteDesignOpen = "true";
    setBackgroundInert(true);
    showStatus(status, "");
    summaryExpanded = false;
    if (summary) summary.scrollTop = 0;
    hideReview();
    if (!session?.ready) {
      if (empty) empty.hidden = false;
      if (workspace) workspace.hidden = true;
      paintState();
      root.querySelector("[data-site-design-back]")?.focus();
      return;
    }
    if (empty) empty.hidden = true;
    if (workspace) workspace.hidden = false;
    const title = root.querySelector("[data-site-design-title]");
    if (title) title.textContent = session.siteTitle;
    session = withImageUrls(session);
    saveSerial = 0;
    appliedSave = 0;
    saveChain = Promise.resolve();
    retained = null;
    applied = false;
    conflicted = false;
    view = "home";
    width = 1280;
    surface = "light";
    pane = "preview";
    applyPane();
    paintThemeNote();
    draft = newDraft();
    showFields(session.theme);
    root.querySelector("[data-site-design-back]")?.focus();
    if (session.pending) {
      draft = newDraft(session.pending.baseline);
      showFields(session.pending.fields);
      if (!baselinesMatch(draft.baseline, session.baseline)) showConflict();
      else if (narrowLayout.matches) {
        pane = "settings";
        applyPane();
      }
    } else if (session.verified && session.drafts?.length) {
      loadDraft(session.drafts[0]);
    }
    paintDrafts();
    paintState();
    renderPreview();
    if (session.notice) showStatus(status, session.notice);
    if (session.pending?.focusLogo && !conflicted) {
      if (narrowLayout.matches) {
        pane = "settings";
        applyPane();
      }
      logoChoose?.focus();
      logoChoose?.scrollIntoView({ block: "nearest" });
    }
  };

  const close = () => {
    sessionToken += 1;
    previewTicket += 1;
    previewNavPending = 0;
    previewNavStuck = false;
    previewNavLoaded = false;
    previewLoadUntrusted = false;
    clearPreviewWait();
    clearV1Review();
    endBusy();
    hideReview();
    root.querySelector("[data-site-design-frame]")?.remove();
    previewDisplayed = false;
    clearPreviewProblem();
    root.hidden = true;
    delete document.body.dataset.siteDesignOpen;
    setBackgroundInert(false);
    showStatus(status, "");
    summaryExpanded = false;
    if (summary) summary.scrollTop = 0;
    session = null;
    draft = null;
    retained = null;
    saveSerial = 0;
    appliedSave = 0;
    saveChain = Promise.resolve();
    assets = new Map();
    choosing += 1;
    choosingDark += 1;
    choosingIcon += 1;
    preparingRoles.clear();
    preparing = false;
    preparingRole = "";
    onClose?.();
  };

  const requestClose = () => {
    if (busy && committing) {
      progress?.focus({ preventScroll: true });
      return;
    }
    close();
  };

  const downloadArchive = async (theme, asset, message, purpose = "install", extra = [], valid = () => true) => {
    const token = sessionToken;
    try {
      const archive = await designArchive({ theme, logo: asset, assets: extra.length ? extra : (asset ? [asset] : []), purpose });
      if (token !== sessionToken || !valid()) return;
      const filename = purpose === "private" ? "folio-design-draft.zip" : "folio-design.zip";
      downloadBlob(new Blob([archive], { type: "application/zip" }), filename);
      const next = purpose === "private"
        ? " Keep this private copy. Review the design in Site Design before installing it."
        : " Copy each selected image into images first, then theme.json beside catalog.json.";
      showStatus(status, `${message} The center folder is unchanged.${next}`);
    } catch {
      if (token === sessionToken && valid()) showStatus(status, "The design files could not be prepared. The design is still open in this window.");
    }
  };

  const checkSelectedLogo = async (hash, token, current) => {
    if (!hash) return "";
    if (THEME_IMAGE_HASH.test(hash) && !await syncLogo(hash, token, current)) {
      return current() ? "The logo file in the center folder could not be checked." : null;
    }
    if (!current()) return null;
    const problem = logoProblem(hash);
    if (problem) return problem;
    const image = logoImage(hash);
    const keep = hash === session?.theme?.logo && !pendingAsset(hash);
    const decoded = await verifyLogoDecodes(image.bytes, { strict: !keep });
    if (!current()) return null;
    return decoded.ok ? "" : `This image cannot be used as a logo. ${decoded.reason}`;
  };

  let downloading = 0;
  const downloadDesign = async () => {
    if (!session?.ready) return;
    if (session.themeCanApply === false) {
      const original = session.themeOriginalBytes;
      if (original) downloadBlob(new Blob([original], { type: "application/json" }), "theme.json");
      showStatus(status, "Downloaded the original theme.json. Repair it, then download a new design. The center folder is unchanged.");
      return;
    }
    const fields = designFields(currentFields());
    if (!validColors(fields)) {
      showStatus(status, "Enter six-digit hex colors before downloading theme.json.");
      return;
    }
    if (waitForLogo()) return;
    downloading += 1;
    const attempt = downloading;
    const token = sessionToken;
    const choice = choiceStamp();
    const current = () => token === sessionToken && attempt === downloading && choice === choiceStamp() && !busy && !preparing && sameDesign(fields, currentFields());
    for (const [hash, role] of [[fields.logo, "logo"], [fields.darkLogo, "dark logo"], [fields.icon, "favicon"]]) {
      if (!hash) continue;
      showStatus(status, "");
      const problem = await checkSelectedLogo(hash, token, current);
      if (token !== sessionToken || attempt !== downloading) return;
      if (problem === null || !current()) {
        if (!preparing && !busy) showStatus(status, "The design changed while the logo was checked. Download it again.");
        return;
      }
      renderPreview();
      if (problem) {
        paintLogo(currentFields().logo);
        renderLogos(currentFields().logo);
        const missing = /missing/.test(problem);
        const text = missing && role === "dark logo"
          ? "The selected dark logo is missing. Choose the same image again to restore it, or remove the dark logo."
          : missing && role === "favicon"
            ? "The selected favicon is missing. Choose the same image again to restore it, or remove the favicon."
            : problem;
        const advice = /remove/.test(text) ? "" : role === "logo" ? " Choose another logo or remove it." : " Choose another image or remove it.";
        showStatus(status, `${text}${advice} Nothing was downloaded.`);
        return;
      }
      if (role === "dark logo") {
        const image = logoImage(hash);
        const info = image ? inspectLogoImage(image.bytes, { strict: true }) : null;
        if (!info?.ok) {
          showStatus(status, `${info?.reason || "This image cannot be used as a dark logo."} Choose another image or remove it. Nothing was downloaded.`);
          return;
        }
      }
      if (role === "favicon") {
        const image = logoImage(hash);
        const info = image ? inspectIconImage(image.bytes, { strict: true }) : null;
        if (!info?.ok) {
          showStatus(status, `${info?.reason || "The favicon must be a square PNG image."} Choose another image or remove it. Nothing was downloaded.`);
          return;
        }
      }
    }
    if ((fields.showName === false || fields.darkLogo || fields.icon) && session.theme?.version !== 2) {
      showStatus(status, "This format 2 design needs a reviewed apply before an installation copy. Export the private draft to keep this choice. Nothing was downloaded.");
      return;
    }
    const compiled = compileCenterTheme({ ...fields, imageHashes: imageHashes() });
    const written = compiled.theme || {};
    const keptRole = (hash, value) => !hash || value === hash;
    if (!keptRole(fields.logo, written.logo) || !keptRole(fields.darkLogo, written.darkLogo || written.brand?.darkLogo) || !keptRole(fields.icon, written.icon || written.brand?.icon)) {
      paintLogo(currentFields().logo);
      renderLogos(currentFields().logo);
      showStatus(status, "A selected image is missing. Choose it again or remove it. Nothing was downloaded.");
      return;
    }
    const selected = [...new Set([fields.logo, fields.darkLogo, fields.icon].filter(Boolean))].map((hash) => logoImage(hash)).filter((image) => image?.bytes);
    const pending = [...new Set([fields.logo, fields.darkLogo, fields.icon].map((hash) => pendingAsset(hash)).filter(Boolean))];
    if (selected.length !== [...new Set([fields.logo, fields.darkLogo, fields.icon].filter(Boolean))].length) {
      paintLogo(currentFields().logo);
      renderLogos(currentFields().logo);
      showStatus(status, "A selected image is missing. Choose it again or remove it. Nothing was downloaded.");
      return;
    }
    if (pending.length) {
      void downloadArchive(compiled.bytes, selected[0], "Downloaded folio-design.zip with theme.json and the selected images.", "install", selected, current);
      return;
    }
    downloadBlob(new Blob([compiled.bytes], { type: "application/json" }), "theme.json");
    const notes = compiled.notes?.length ? ` ${compiled.notes.join(" ")}` : "";
    const kept = fields.version !== 2 && fields.showName === false ? " This v1 download keeps the site name visible. Apply the reviewed format 2 design to hide it." : "";
    showStatus(status, `Downloaded theme.json. The center folder is unchanged. Place the file beside catalog.json, then publish to update the public site.${notes}${kept}`);
  };

  let v1Review = null;
  let v1Epoch = 0;
  let v1Pending = false;
  const v1Panel = () => root.querySelector("[data-site-design-v1-review]");
  const v1Current = (epoch, token) => epoch === v1Epoch && token === sessionToken && Boolean(session?.ready);
  const clearV1Review = () => {
    v1Epoch += 1;
    v1Review = null;
    v1Pending = false;
    const panel = v1Panel();
    if (!panel) return;
    panel.hidden = true;
    const snapshot = panel.querySelector("[data-site-design-v1-snapshot]");
    const list = panel.querySelector("[data-site-design-v1-losses]");
    if (snapshot) snapshot.textContent = "";
    if (list) list.replaceChildren();
    const confirm = panel.querySelector("[data-action='confirm-site-design-v1']");
    if (confirm) confirm.disabled = false;
  };
  const paintV1Warning = () => {
    if (!v1Review) return;
    const unsaved = !sameDesign(currentFields(), v1Review.fields);
    v1Review.unsaved = unsaved;
    const snapshot = root.querySelector("[data-site-design-v1-snapshot]");
    if (!snapshot) return;
    const limit = v1Review.snapshotOnly
      ? " This picked folder is a snapshot from when it was opened. A later change on disk is not visible here."
      : "";
    snapshot.textContent = `This copy uses the applied theme.json, background ${v1Review.fields.background}.${unsaved ? " Unsaved edits are not included." : ""}${limit}`;
  };
  const readApplied = async (epoch, token) => {
    const live = await Promise.resolve(readAppliedTheme?.(session)).catch(() => null);
    if (!v1Current(epoch, token)) return null;
    return live;
  };
  const appliedProblem = (live) => {
    if (!live?.ready) return "This center is no longer open. The v1 copy was not exported.";
    if (live.baseline?.state === "absent") return "theme.json is missing. The v1 copy was not exported.";
    if (live.baseline?.state === "unreadable" || live.themeCanApply === false) return "theme.json cannot be exported as a v1 copy. The v1 copy was not exported.";
    if (designFields(live.theme || {}).version !== 2) return "This center is no longer theme format 2. The v1 copy was not exported.";
    return "";
  };
  const folderLogoProblem = async (hash, epoch, token) => {
    if (!hash) return "";
    const found = await Promise.resolve(checkLogo?.(session, hash)).catch(() => null);
    if (!v1Current(epoch, token)) return null;
    if (!found || found.state !== "present" || !found.image || found.image.problem) {
      return "The applied logo is missing or unreadable in this center.";
    }
    const decoded = await verifyLogoDecodes(found.image.bytes, { strict: false });
    if (!v1Current(epoch, token)) return null;
    return decoded.ok ? "" : `This image cannot be used as a logo. ${decoded.reason}`;
  };
  const openV1Review = async () => {
    if (!session?.ready || busy || v1Pending) return;
    clearV1Review();
    const epoch = v1Epoch;
    const token = sessionToken;
    const snapshotOnly = session.verified !== true;
    v1Pending = true;
    let live = await readApplied(epoch, token);
    if (!live) return;
    let issue = appliedProblem(live);
    if (issue) {
      v1Pending = false;
      showStatus(status, issue);
      return;
    }
    let fields = designFields(live.theme);
    const problem = await folderLogoProblem(fields.logo, epoch, token);
    if (!v1Current(epoch, token) || problem === null) return;
    if (problem) {
      v1Pending = false;
      showStatus(status, `${problem} The v1 copy was not exported.`);
      return;
    }
    live = await readApplied(epoch, token);
    if (!live) return;
    issue = appliedProblem(live);
    if (issue) {
      v1Pending = false;
      showStatus(status, issue);
      return;
    }
    fields = designFields(live.theme);
    const baseline = live.baseline;
    v1Pending = false;
    const losses = ["theme format 2"];
    if (fields.showName === false) losses.push("hidden site name");
    if (fields.darkLogo) losses.push("dark logo");
    if (fields.icon) losses.push("favicon");
    v1Review = { epoch, token, fields, baseline, losses, snapshotOnly, unsaved: false };
    const panel = v1Panel();
    const list = root.querySelector("[data-site-design-v1-losses]");
    paintV1Warning();
    if (list) list.replaceChildren(...losses.map((loss) => {
      const item = document.createElement("li");
      item.textContent = `Leaves out ${loss}.`;
      return item;
    }));
    if (panel) panel.hidden = false;
    showStatus(status, "Review the applied snapshot and the losses before exporting the v1 copy.");
    panel?.querySelector("[data-action='confirm-site-design-v1']")?.focus({ preventScroll: true });
  };
  const confirmV1Export = async () => {
    if (!v1Review || v1Pending || v1Review.epoch !== v1Epoch || v1Review.token !== sessionToken || !session?.ready) return;
    const review = v1Review;
    const epoch = review.epoch;
    const token = review.token;
    v1Pending = true;
    const confirm = root.querySelector("[data-action='confirm-site-design-v1']");
    if (confirm) confirm.disabled = true;
    const problem = await folderLogoProblem(review.fields.logo, epoch, token);
    if (!v1Current(epoch, token) || v1Review !== review || problem === null) return;
    if (problem) {
      clearV1Review();
      showStatus(status, `${problem} The v1 copy was not exported.`);
      return;
    }
    const live = await readApplied(epoch, token);
    if (!live || v1Review !== review) return;
    const issue = appliedProblem(live);
    if (issue || !baselinesMatch(review.baseline, live.baseline) || !sameDesign(designFields(live.theme || {}), review.fields)) {
      clearV1Review();
      showStatus(status, issue || "The applied theme changed. Review the v1 copy again. Nothing was exported.");
      return;
    }
    const hashes = review.fields.logo ? [review.fields.logo] : [];
    const compiled = compileCenterTheme({ ...review.fields, version: 1, imageHashes: hashes });
    if (review.fields.logo && compiled.theme.logo !== review.fields.logo) {
      clearV1Review();
      showStatus(status, "The applied logo is missing from this center. The v1 copy was not exported.");
      return;
    }
    if (!v1Current(epoch, token) || v1Review !== review) return;
    const unsaved = !sameDesign(currentFields(), review.fields);
    const limit = review.snapshotOnly ? " This copy uses the folder snapshot from when the folder was opened." : "";
    clearV1Review();
    downloadBlob(new Blob([compiled.bytes], { type: "application/json" }), "theme-v1.json");
    showStatus(status, `Exported the applied theme as a v1 copy. This copy leaves out ${review.losses.join(" and ")}.${unsaved ? " Unsaved edits are not included." : ""}${limit} The center theme.json is unchanged.`);
  };

  const exportFields = async (fields, owner = draft) => {
    const design = designFields(fields);
    if (!validColors(design)) {
      showStatus(status, "Enter six-digit hex colors before exporting the draft.");
      return;
    }
    const token = sessionToken;
    const selected = await collectSelected(design, token);
    if (selected == null || token !== sessionToken) return;
    if (selected === false) {
      showStatus(status, "A private image could not be verified. Choose it again or remove it. Nothing was exported.");
      return;
    }
    const hashes = imageHashes();
    const privateDesign = { ...design, version: design.showName === false || design.darkLogo || design.icon || design.version === 2 ? 2 : 1 };
    const extra = selectedHashes(design).filter((hash) => !hashes.includes(hash));
    const compiled = compileCenterTheme({ ...privateDesign, imageHashes: extra.length ? [...hashes, ...extra] : hashes });
    const hidden = privateDesign.showName === false ? " The hidden site name is kept in this private copy." : "";
    const pending = selected.filter((image) => image?.hash && !centerImage(image.hash));
    if (pending.length) {
      const liveExport = owner === draft;
      void downloadArchive(compiled.bytes, selected[0], `Exported the private draft with its images in folio-design-draft.zip.${hidden} This private copy is not an installation archive.`, "private", selected, () => token === sessionToken && (!liveExport || sameDesign(design, designFields(currentFields()))));
      return;
    }
    downloadBlob(new Blob([compiled.bytes], { type: "application/json" }), "theme-draft.json");
    showStatus(status, `Exported the private draft with background ${design.background}.${hidden} This private copy is not an installation file. The center folder is unchanged.`);
  };

  const syncLogo = async (hash, token, current = () => true) => {
    if (!checkLogo || !THEME_IMAGE_HASH.test(hash || "")) return true;
    const owner = session;
    const found = await Promise.resolve(checkLogo(owner, hash)).catch(() => ({ state: "unreadable" }));
    if (!found || token !== sessionToken || session !== owner || !current()) return false;
    const images = session.images || [];
    const index = images.findIndex((image) => image.hash === hash);
    const next = images.filter((image) => image.hash !== hash);
    if (found.image) {
      const previous = images[index];
      next.splice(index >= 0 ? index : next.length, 0, {
        ...found.image, alt: previous?.alt || "", url: previous?.url || bytesToDataUrl(found.image.bytes, found.image.contentType),
      });
    }
    session.images = next;
    session.logoStates = { ...session.logoStates, [hash]: found.state };
    return true;
  };

  const setPreparing = (on, role = "") => {
    if (on && role) preparingRoles.add(role);
    else if (!on && role) preparingRoles.delete(role);
    else if (!on) preparingRoles.clear();
    preparing = preparingRoles.size > 0;
    preparingRole = preparing ? (on && role ? role : ([...preparingRoles][0] || "")) : "";
    paintState();
    paintLogo(currentFields().logo);
  };

  const chooseRole = async (role, file) => {
    if (role === "logo") choosing += 1;
    if (role === "darkLogo") choosingDark += 1;
    if (role === "icon") choosingIcon += 1;
    const choice = role === "logo" ? choosing : role === "darkLogo" ? choosingDark : choosingIcon;
    const token = sessionToken;
    const current = () => token === sessionToken && choice === (role === "logo" ? choosing : role === "darkLogo" ? choosingDark : choosingIcon);
    hideReview();
    showStatus(status, "");
    setPreparing(true, role);
    const result = await (role === "icon" ? normalizeIconFile(file) : normalizeLogoFile(file)).catch(() => ({ ok: false, reason: role === "icon" ? "This browser could not prepare the favicon." : "This browser could not prepare the logo." }));
    if (!current()) return;
    const synced = result.ok && await syncLogo(result.asset.hash, token, current);
    if (!current()) return;
    setPreparing(false, role);
    if (!result.ok || !synced) {
      paintState();
      paintLogo(currentFields().logo);
      showStatus(status, `${result.reason || "The center folder could not be checked for this image."} The ${role === "icon" ? "favicon" : role === "darkLogo" ? "dark logo" : "logo"} was not changed.`);
      return;
    }
    hideReview();
    showStatus(status, "");
    rememberAsset(result.asset);
    if (role === "logo") draft.privateLogo = result.asset.hash;
    if (role === "darkLogo") draft.privateDarkLogo = result.asset.hash;
    if (role === "icon") draft.privateIcon = result.asset.hash;
    renderRoleList(role, result.asset.hash);
    applied = false;
    if (v1Review) paintV1Warning();
    paintState();
    renderPreview();
  };

  const chooseLogo = (file) => chooseRole("logo", file);

  const cancelChoice = (role = "") => {
    if (!role || role === "logo") choosing += 1;
    if (!role || role === "darkLogo") choosingDark += 1;
    if (!role || role === "icon") choosingIcon += 1;
    if (preparing && (!role || preparingRoles.has(role))) setPreparing(false, role);
  };

  const waitForLogo = () => {
    if (!preparing) return false;
    const labels = [...preparingRoles].map((role) => (role === "icon" ? "favicon" : role === "darkLogo" ? "dark logo" : "logo"));
    showStatus(status, `Wait for the ${labels.join(" and ")} to finish preparing, or cancel that choice.`);
    return true;
  };

  const edited = (event) => {
    if (!session?.ready || busy) return;
    if (event.target === logoFile || event.target === darkLogoFile || event.target === iconFile) {
      if (event.type !== "change") return;
      const role = event.target === iconFile ? "icon" : event.target === darkLogoFile ? "darkLogo" : "logo";
      const [file] = event.target.files || [];
      event.target.value = "";
      if (file) void chooseRole(role, file);
      return;
    }
    if (event.target.matches("[data-site-design-logo], [data-site-design-dark-logo], [data-site-design-icon]")) {
      const role = event.target.matches("[data-site-design-icon]") ? "icon" : event.target.matches("[data-site-design-dark-logo]") ? "darkLogo" : "logo";
      cancelChoice(role);
      const hash = event.target.value;
      if (event.type === "change" && hash) {
        const token = sessionToken;
        void syncLogo(hash, token).then(() => {
          if (token === sessionToken && !busy && currentFields()[role] === hash) renderPreview();
        });
      }
    }
    if (event.target === repairAccept || event.target.matches("[data-site-design-upgrade-tools], [data-site-design-upgrade-copies]")) {
      paintState();
      return;
    }
    if (event.target.matches("[data-site-design-picker]")) {
      const input = root.querySelector(`[data-site-design-${event.target.dataset.siteDesignPicker}]`);
      if (input) input.value = event.target.value;
    }
    if (reviewed) hideReview();
    applied = false;
    if (v1Review) paintV1Warning();
    else showStatus(status, "");
    paintState();
    renderPreview();
  };
  // Keep a focused field from committing between press and release on Download.
  // WebKit otherwise drops the click, and a pointerup fallback fires for incomplete gestures.
  root.addEventListener("mousedown", (event) => {
    if (event.button !== 0 || downloadButton?.disabled) return;
    if (event.target.closest("[data-action='download-site-design']") !== downloadButton) return;
    event.preventDefault();
  });
  root.addEventListener("input", edited);
  root.addEventListener("change", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) {
      queueMicrotask(() => edited(event));
      return;
    }
    edited(event);
  });

  const watchedLogos = () => [currentFields().logo, currentFields().darkLogo, currentFields().icon, retained?.fields.logo, retained?.fields.darkLogo, retained?.fields.icon, draft?.privateLogo, draft?.privateDarkLogo, draft?.privateIcon].filter(Boolean);

  const refresh = async (token) => {
    const next = await refreshSession?.(session, { watch: watchedLogos() });
    if (token !== sessionToken) return false;
    if (!next?.ready) {
      showStatus(status, "This center is no longer open. Export the draft before you leave.");
      return false;
    }
    session = withImageUrls(next);
    paintThemeNote();
    return true;
  };

  let saving = 0;
  let saveChain = Promise.resolve();
  const saveDraft = () => {
    if (waitForLogo()) return Promise.resolve(false);
    const request = {
      token: sessionToken,
      fields: designFields(currentFields()),
      target: draft,
    };
    saving += 1;
    const run = saveChain.then(() => storeDraft(request), () => storeDraft(request));
    saveChain = run.then(() => undefined, () => undefined);
    return run.finally(() => { saving -= 1; });
  };

  const storeDraft = async (request) => {
    const token = request.token;
    const saveId = ++saveSerial;
    const fields = request.fields;
    const target = request.target;
    if (token !== sessionToken || draft !== target) return null;
    const selected = await collectSelected(fields, token);
    if (selected == null || token !== sessionToken) return null;
    if (selected === false) {
      showStatus(status, "A private image could not be verified. The earlier draft is unchanged. Choose it again, remove it, or try saving again.");
      paintState();
      return false;
    }
    const owned = (hash) => selected.find((image) => image.hash === hash && !centerImage(hash)) || null;
    const asset = owned(fields.logo);
    const darkAsset = owned(fields.darkLogo);
    const iconAsset = owned(fields.icon);
    const result = await Promise.resolve(onSaveDraft?.({
      session, fields, draftId: target.id, parent: target.revision, baseline: target.baseline,
      logoAsset: asset ? { hash: asset.hash, bytes: asset.bytes } : null,
      darkLogoAsset: darkAsset ? { hash: darkAsset.hash, bytes: darkAsset.bytes } : null,
      iconAsset: iconAsset ? { hash: iconAsset.hash, bytes: iconAsset.bytes } : null,
    })).catch(() => null);
    if (token !== sessionToken) return null;
    if (!result?.ok) {
      showStatus(status, result?.error || "The private draft could not be saved. The design is still open in this window. Export it to keep a copy.");
      paintState();
      return false;
    }
    if (draft !== target) return false;
    if (saveId < appliedSave) {
      session.drafts = result.drafts || session.drafts;
      paintDrafts();
      return false;
    }
    appliedSave = saveId;
    target.revision = result.record.revision;
    target.saved = designFields(result.record.design);
    const live = designFields(currentFields());
    if (live.logo === target.saved.logo) target.privateLogo = result.record.logoAsset || "";
    if (live.darkLogo === target.saved.darkLogo) target.privateDarkLogo = result.record.darkLogoAsset || "";
    if (live.icon === target.saved.icon) target.privateIcon = result.record.iconAsset || "";
    if (retained?.draft?.saved && sameDesign(retained.draft.saved, retained.fields)) retained = null;
    session.drafts = result.drafts || session.drafts;
    paintDrafts();
    paintState();
    if (!sameDesign(target.saved, currentFields())) {
      showStatus(status, `Saved the draft with background ${target.saved.background}. Later edits are not saved yet.`);
      return false;
    }
    return true;
  };

  const openReview = async () => {
    if (!session?.ready || busy) return;
    if (conflicted) {
      showConflict();
      return;
    }
    if (waitForLogo()) return;
    hideReview();
    const token = sessionToken;
    const attempt = reviewing;
    const stamp = choiceStamp();
    const current = () => token === sessionToken && attempt === reviewing && !preparing && stamp === choiceStamp();
    const fields = designFields(currentFields());
    const upgrade = session.theme?.version !== 2 && (fields.showName === false || Boolean(fields.darkLogo) || Boolean(fields.icon));
    if (upgrade) fields.version = 2;
    for (const hash of [fields.logo, fields.darkLogo, fields.icon].filter(Boolean)) {
      await syncLogo(hash, token, current);
      if (!current() || !sameDesign({ ...currentFields(), version: fields.version }, fields)) return;
    }
    renderLogos(fields.logo);
    renderPreview();
    const compiled = compileCenterTheme({ ...fields, imageHashes: imageHashes() });
    const digest = await bytesDigest(compiled.bytes);
    const asset = pendingAsset(fields.logo);
    const darkAsset = pendingAsset(fields.darkLogo);
    const iconAsset = pendingAsset(fields.icon);
    let problem = logoProblem(fields.logo);
    const image = logoImage(fields.logo);
    if (!problem && image) {
      const keep = fields.logo === session.theme?.logo && !asset;
      const decoded = await verifyLogoDecodes(image.bytes, { strict: !keep });
      if (!decoded.ok) problem = `This image cannot be used as a logo. ${decoded.reason}`;
    }
    let darkProblem = "";
    let iconProblem = "";
    if (fields.darkLogo) {
      const darkImage = logoImage(fields.darkLogo);
      if (!darkImage) darkProblem = "The selected dark logo is missing. Choose the same image again to restore it, or remove the dark logo.";
      else {
        const info = inspectLogoImage(darkImage.bytes, { strict: true });
        if (!info.ok) darkProblem = `This image cannot be used as a dark logo. ${info.reason}`;
        else {
          const decoded = await verifyLogoDecodes(darkImage.bytes, { strict: true });
          if (!decoded.ok) darkProblem = `This image cannot be used as a dark logo. ${decoded.reason}`;
        }
      }
    }
    if (fields.icon) {
      const iconImage = logoImage(fields.icon);
      if (!iconImage) iconProblem = "The selected favicon is missing. Choose the same image again to restore it, or remove the favicon.";
      else {
        const info = inspectIconImage(iconImage.bytes, { strict: true });
        if (!info.ok) iconProblem = info.reason;
        else {
          const decoded = await verifyLogoDecodes(iconImage.bytes, { strict: true });
          if (!decoded.ok) iconProblem = `This image cannot be used as a favicon. ${decoded.reason}`;
        }
      }
    }
    if (!problem) problem = darkProblem || iconProblem;
    if (!current() || !sameDesign({ ...currentFields(), version: fields.version }, fields)) return;
    const changes = designChanges(session.theme || {}, fields);
    const losses = changes.length ? [...(session.losses || [])] : [];
    reviewed = Object.freeze({
      sessionId: session.sessionId,
      centerId: session.centerId,
      expected: session.baseline,
      fields: Object.freeze(fields),
      reviewedBytes: compiled.bytes,
      reviewedDigest: digest,
      draftId: draft.id,
      revision: draft.revision,
      losses: Object.freeze(losses),
      logoAsset: asset ? Object.freeze({ hash: asset.hash, bytes: new Uint8Array(asset.bytes) }) : null,
      darkLogoAsset: darkAsset ? Object.freeze({ hash: darkAsset.hash, bytes: new Uint8Array(darkAsset.bytes) }) : null,
      iconAsset: iconAsset ? Object.freeze({ hash: iconAsset.hash, bytes: new Uint8Array(iconAsset.bytes) }) : null,
      logoProblem: problem,
      upgrade,
    });
    const upgradeBox = root.querySelector("[data-site-design-upgrade]");
    if (upgradeBox) {
      upgradeBox.hidden = !upgrade;
      for (const box of upgradeBox.querySelectorAll("input")) box.checked = false;
    }
    const warning = root.querySelector("[data-site-design-warning]");
    const pendingCount = [asset, darkAsset, iconAsset].filter(Boolean).length;
    const repairOnly = pendingCount > 0 && !changes.length;
    if (warning) {
      warning.textContent = repairOnly
        ? "A watcher may publish other changes. Pause it before applying. Apply adds only the missing image files and leaves theme.json unchanged."
        : pendingCount
        ? "A watcher may publish other changes. Pause it before applying. Apply adds the selected image files and updates theme.json. It does not publish the site. A multi-file change is not atomic."
        : "A watcher may publish other changes. Pause it before applying. Apply updates theme.json only. It does not publish the site.";
    }
    const paintRoleReview = (role, hash, pending, roleProblem) => {
      const key = role === "darkLogo" ? "dark-logo" : role;
      const box = root.querySelector(`[data-site-design-${key}-review]`);
      if (!box) return;
      const previous = role === "logo" ? (session.theme?.logo || "") : (session.theme?.[role] || "");
      const changed = hash !== previous;
      const image = hash ? logoImage(hash) : null;
      box.hidden = !(pending || roleProblem || changed);
      const thumb = box.querySelector(`[data-site-design-${key}-review-thumb]`);
      const text = box.querySelector(`[data-site-design-${key}-review-text]`);
      if (thumb) {
        thumb.hidden = !image?.url;
        if (image?.url) thumb.src = image.url;
        else thumb.removeAttribute("src");
      }
      if (!text) return;
      const info = image?.bytes ? inspectRole(image.bytes, role, true) : null;
      const details = info?.ok ? ` (${describeLogo(info)})` : "";
      const label = role === "icon" ? "favicon" : role === "darkLogo" ? "dark logo" : "logo";
      const short = hash ? `images/${hash.slice(0, 12)}…` : "";
      if (roleProblem) text.textContent = roleProblem;
      else if (!hash && previous) text.textContent = `Clears the ${label}. theme.json will no longer name that image.`;
      else if (pending && repairOnly) text.textContent = role === "logo"
        ? `Adds the missing logo file${details} as ${short}. theme.json already names this logo and stays unchanged. Adding the image alone can restore the public logo on the next publish.`
        : `Adds the missing ${label} file${details} as ${short}. theme.json already names this ${label} and stays unchanged. Adding the image alone can restore it on the next publish.`;
      else if (pending) text.textContent = `Adds a new ${label} file${details} to the images folder as ${short}, then updates theme.json. A watcher may run when the image file appears, even if theme.json is not updated. Pause watchers and other writers first.`;
      else if (hash) text.textContent = `Uses an image already in this center${details} as the ${label}. No new image file is added.`;
      else text.textContent = `No ${label} is selected.`;
    };
    paintRoleReview("logo", fields.logo, asset, logoProblem(fields.logo) || (problem && !darkProblem && !iconProblem ? problem : ""));
    paintRoleReview("darkLogo", fields.darkLogo, darkAsset, darkProblem);
    paintRoleReview("icon", fields.icon, iconAsset, iconProblem);
    if (session.theme?.version === 2 && (fields.darkLogo || fields.icon) && !(session.theme?.darkLogo || session.theme?.icon)) {
      const warning = root.querySelector("[data-site-design-warning]");
      if (warning) warning.textContent = `${warning.textContent} Older format 2 readers such as the 68546dd build can refuse a dark logo or favicon.`;
    }
    const destination = root.querySelector("[data-site-design-destination]");
    if (destination) {
      destination.textContent = canWrite()
        ? `Destination: theme.json in the ${session.folderName || "center"} folder.`
        : cannotWrite();
    }
    const list = root.querySelector("[data-site-design-changes]");
    if (list) {
      const items = changeItems(changes);
      if (!items.length) {
        const item = document.createElement("li");
        item.textContent = "No design fields changed.";
        items.push(item);
      }
      list.replaceChildren(...items);
    }
    if (repair) {
      repair.hidden = !losses.length || !canWrite();
      repair.querySelector("[data-site-design-repair-list]")?.replaceChildren(...losses.map((loss) => {
        const item = document.createElement("li");
        item.textContent = loss;
        return item;
      }));
      if (repairAccept) repairAccept.checked = false;
    }
    showStep("review");
    paintState();
  };

  const settleOnDisk = async (token, { wasApplied, expected }) => {
    if (!await refresh(token)) return false;
    const later = expected && !sameDesign(currentFields(), expected) ? designFields(currentFields()) : null;
    hideReview();
    draft = newDraft();
    retained = null;
    conflicted = false;
    applied = wasApplied;
    showFields(later || session.theme);
    if (later) applied = false;
    paintDrafts();
    paintState();
    renderPreview();
    return true;
  };

  const finishBusy = (token) => {
    if (token !== sessionToken) return;
    endBusy();
    if (document.activeElement === progress || document.activeElement === document.body) {
      const next = step === "conflict" ? conflict?.querySelector("h2") : root.querySelector("[data-action='review-site-design']");
      next?.focus({ preventScroll: true });
    }
  };

  const confirmApply = async () => {
    if (busy || waitForLogo()) return;
    if (!reviewed) {
      showStatus(status, "Review the design before applying it.");
      return;
    }
    if (!canWrite()) {
      showStatus(status, cannotWrite());
      return;
    }
    if (!sameDesign({ ...currentFields(), version: reviewed.fields.version }, reviewed.fields) || reviewed.sessionId !== session.sessionId) {
      hideReview();
      showStatus(status, "The design changed after review. Review it again before applying.");
      return;
    }
    if (reviewed.logoProblem) {
      showStatus(status, reviewed.logoProblem);
      return;
    }
    if (reviewed.losses.length && !repairAccept?.checked) {
      showStatus(status, "Accept the listed changes to theme.json before applying.");
      return;
    }
    if (reviewed.upgrade && !(root.querySelector("[data-site-design-upgrade-tools]")?.checked && root.querySelector("[data-site-design-upgrade-copies]")?.checked)) {
      showStatus(status, "Confirm the compatible tools and the other copies before upgrading this center.");
      return;
    }
    if (saving) {
      showStatus(status, "Wait for the private draft to finish saving, then apply.");
      return;
    }
    const token = sessionToken;
    const proposal = Object.freeze({
      ...reviewed,
      reviewedBytes: new Uint8Array(reviewed.reviewedBytes),
      repairAccepted: reviewed.losses.length > 0 && repairAccept?.checked === true,
      upgradeAccepted: reviewed.upgrade === true,
    });
    showStatus(status, "");
    startBusy("Applying the reviewed design to theme.json.");
    try {
      const result = await Promise.resolve(onApply?.({ session, proposal, beginCommit: commitGate(token) })).catch(() => ({
        ok: false, uncertain: true, outcome: "unknown",
        error: "Folio could not tell whether theme.json changed. Inspect the folder before changing it.",
      }));
      if (token !== sessionToken) return;
      if (result?.ok || result?.wrote || result?.uncertain) committing = true;
      hideReview();
      if (result?.stale) {
        const live = await refreshSession?.(session, { peek: true }).catch(() => null);
        if (token !== sessionToken) return;
        showConflict(live?.ready ? live : session);
        showStatus(status, result.error || "theme.json changed after this design was reviewed. The current file was left unchanged.");
        return;
      }
      if (result?.ok || result?.outcome === "verified-proposed") {
        if (!await settleOnDisk(token, { wasApplied: result.wrote !== false, expected: proposal.fields })) return;
        const receipt = result.receipt === false ? " The recovery receipt could not be stored in this browser. The backup is still available." : "";
        const retired = result.retireFailed ? " The saved draft could not be cleared from this browser." : "";
        if (result.ok && result.repaired) showStatus(status, `Added the missing logo file. theme.json is unchanged. Publish to update the public site.${retired}`);
        else if (result.ok && result.wrote === false) showStatus(status, `The center theme already matches this design. No file was written.${retired}`);
        else if (result.ok) showStatus(status, `Applied theme.json to this center. Publish to update the public site.${receipt}${retired}`);
        else showStatus(status, `${result.error}${receipt}${retired}`);
        return;
      }
      if (result?.uncertain) {
        const live = await refreshSession?.(session, { watch: watchedLogos() }).catch(() => null);
        if (token !== sessionToken) return;
        if (live?.ready) session = withImageUrls(live);
        if (result.operationId && live?.operationFor) session.backupExport = live.operationFor(result.operationId) || session.backupExport;
        session.recovery = null;
        conflicted = true;
        paintDrafts();
        paintState();
        showStatus(status, result.error);
        return;
      }
      if (result?.assetWritten) {
        const kept = designFields(currentFields());
        const live = await refreshSession?.(session, { watch: watchedLogos() }).catch(() => null);
        if (token !== sessionToken) return;
        if (live?.ready) {
          session = withImageUrls(live);
          showFields(kept);
          renderPreview();
        }
      }
      paintState();
      showStatus(status, result?.error || "The design could not be applied. The center folder is unchanged.");
    } finally {
      finishBusy(token);
    }
  };

  const recover = async () => {
    if (busy || !session?.recovery || !canWrite()) return;
    if (saving) {
      showStatus(status, "Wait for the private draft to finish saving, then recover.");
      return;
    }
    const token = sessionToken;
    const operationId = session.recovery.operationId;
    const before = designFields(currentFields());
    const kept = retained || (isDirty() || draft?.saved ? { fields: before, draft: { ...draft } } : null);
    cancelChoice();
    showStatus(status, "");
    startBusy("Restoring the previous theme.json.");
    try {
      const result = await Promise.resolve(onRecover?.({ session, operationId, beginCommit: commitGate(token) })).catch(() => ({
        ok: false, uncertain: true, error: "Folio could not tell whether theme.json changed. Inspect the folder before changing it.",
      }));
      if (token !== sessionToken) return;
      if (result?.ok || result?.wrote || result?.uncertain) committing = true;
      if (result?.ok || result?.outcome === "verified-proposed") {
        if (!await settleOnDisk(token, { wasApplied: false, expected: before })) return;
        if (kept) {
          retained = kept;
          paintDrafts();
          paintState();
        }
        showStatus(status, result.ok ? "Restored the previous theme.json. Publish to update the public site." : result.error);
        return;
      }
      if (result?.stale || result?.uncertain) {
        session.recovery = null;
        paintState();
      }
      showStatus(status, result?.error || "The previous theme could not be restored.");
    } finally {
      finishBusy(token);
    }
  };

  const reload = async () => {
    if (busy) return;
    sessionToken += 1;
    previewNavPending = 0;
    previewNavStuck = false;
    previewNavLoaded = false;
    previewLoadUntrusted = false;
    cancelChoice();
    const token = sessionToken;
    const kept = retained || { fields: designFields(currentFields()), draft: { ...draft } };
    startBusy("Reading theme.json from the folder.");
    try {
      if (!await refresh(token)) return;
      retained = kept;
      hideReview();
      draft = newDraft();
      conflicted = false;
      applied = false;
      showFields(session.theme);
      paintDrafts();
      paintState();
      renderPreview();
      showStatus(status, "Showing the theme now in the folder. Your draft is still available to export.");
    } finally {
      finishBusy(token);
    }
  };

  const reconcile = async () => {
    if (busy || !canWrite()) return;
    sessionToken += 1;
    previewNavPending = 0;
    previewNavStuck = false;
    previewNavLoaded = false;
    previewLoadUntrusted = false;
    cancelChoice();
    const token = sessionToken;
    const proposal = retained || { fields: designFields(currentFields()), draft };
    startBusy("Reading theme.json from the folder.");
    let ready = false;
    try {
      ready = await refresh(token);
      if (!ready) return;
      hideReview();
      retained = null;
      conflicted = false;
      draft = { ...proposal.draft, baseline: session.baseline };
      showFields(proposal.fields);
      paintDrafts();
      paintState();
      renderPreview();
    } finally {
      finishBusy(token);
    }
    if (ready && token === sessionToken) await openReview();
  };

  root.addEventListener("click", (event) => {
    const control = event.target.closest("[data-action]");
    const action = control?.dataset.action;
    if (action === "close-site-design") {
      event.preventDefault();
      requestClose();
      return;
    }
    if (action && busy) {
      event.preventDefault();
      return;
    }
    if (action === "choose-site-design-logo") {
      event.preventDefault();
      if (session?.ready) logoFile?.click();
      return;
    }
    if (action === "choose-site-design-dark-logo") {
      event.preventDefault();
      if (session?.ready) darkLogoFile?.click();
      return;
    }
    if (action === "choose-site-design-icon") {
      event.preventDefault();
      if (session?.ready) iconFile?.click();
      return;
    }
    if (action === "cancel-site-design-logo" || action === "cancel-site-design-dark-logo" || action === "cancel-site-design-icon") {
      event.preventDefault();
      if (!session?.ready) return;
      const role = action.endsWith("icon") ? "icon" : action.endsWith("dark-logo") ? "darkLogo" : "logo";
      cancelChoice(role);
      showStatus(status, `Cancelled the ${role === "icon" ? "favicon" : role === "darkLogo" ? "dark logo" : "logo"} choice.`);
      root.querySelector(`[data-site-design-${role === "darkLogo" ? "dark-logo" : role}-choose]`)?.focus();
      return;
    }
    if (action === "remove-site-design-logo" || action === "remove-site-design-dark-logo" || action === "remove-site-design-icon") {
      event.preventDefault();
      if (!session?.ready) return;
      const role = action.endsWith("icon") ? "icon" : action.endsWith("dark-logo") ? "darkLogo" : "logo";
      cancelChoice(role);
      if (reviewed) hideReview();
      renderRoleList(role, "");
      applied = false;
      if (v1Review) paintV1Warning();
      else showStatus(status, "");
      paintState();
      renderPreview();
      root.querySelector(`[data-site-design-${role === "darkLogo" ? "dark-logo" : role}-choose]`)?.focus();
      return;
    }
    if (action === "download-site-design") {
      event.preventDefault();
      void downloadDesign();
      return;
    }
    if (action === "export-site-design-v1") {
      event.preventDefault();
      void openV1Review();
      return;
    }
    if (action === "cancel-site-design-v1") {
      event.preventDefault();
      clearV1Review();
      showStatus(status, "The v1 copy was not exported. The center theme.json is unchanged.");
      return;
    }
    if (action === "confirm-site-design-v1") {
      event.preventDefault();
      void confirmV1Export();
      return;
    }
    if (action === "save-site-design-draft") {
      event.preventDefault();
      if (!session?.ready || busy) return;
      showStatus(status, "");
      void saveDraft().then((saved) => {
        if (saved) showStatus(status, "Saved a private design draft in this browser. The center folder is unchanged.");
      });
      return;
    }
    if (action === "review-site-design") {
      event.preventDefault();
      void openReview();
      return;
    }
    if (action === "return-site-design-fields" || action === "cancel-site-design-review") {
      event.preventDefault();
      if (busy) return;
      hideReview();
      paintState();
      root.querySelector("[data-action='review-site-design']")?.focus();
      return;
    }
    if (action === "confirm-site-design-apply") {
      event.preventDefault();
      void confirmApply();
      return;
    }
    if (action === "recover-site-design") {
      event.preventDefault();
      void recover();
      return;
    }
    if (action === "export-site-design-backup") {
      event.preventDefault();
      const backup = session?.backupExport;
      if (!backup) return;
      if (backup.state === "absent") {
        showStatus(status, "The previous design was no theme.json. To return to that state, copy this center, pause writers, and remove theme.json from the copy. Folio does not delete the current file.");
        return;
      }
      const token = sessionToken;
      void (async () => {
        try {
          const bytes = decodeBytes(backup.bytes);
          if (!bytes || await bytesDigest(bytes) !== backup.digest) throw new Error("digest");
          if (token !== sessionToken) return;
          downloadBlob(new Blob([bytes], { type: "application/json" }), "theme-previous.json");
          showStatus(status, "Exported the previous theme.json exactly. The center folder is unchanged.");
        } catch {
          if (token === sessionToken) showStatus(status, "The stored backup does not match its digest, so it was not exported.");
        }
      })();
      return;
    }
    if (action === "reload-site-design") {
      event.preventDefault();
      void reload();
      return;
    }
    if (action === "reconcile-site-design") {
      event.preventDefault();
      void reconcile();
      return;
    }
    if (action === "keep-site-design-draft") {
      event.preventDefault();
      if (busy) return;
      void saveDraft().then((saved) => {
        if (!saved) return;
        hideReview();
        paintState();
        showStatus(status, "Kept this private draft. The center folder is unchanged.");
      });
      return;
    }
    if (action === "export-site-design-draft") {
      event.preventDefault();
      if (!session?.ready) return;
      const revision = control.dataset.revision;
      if (revision) {
        const row = (session.drafts || []).find((item) => item.revision === revision);
        if (row) void exportFields(row.design, adoptDraft(row));
        return;
      }
      if (retained) void exportFields(retained.fields, retained.draft);
      else if (!waitForLogo()) void exportFields(currentFields());
      return;
    }
    if (action === "use-site-design-draft") {
      event.preventDefault();
      if (busy || !session?.ready) return;
      const row = (session.drafts || []).find((item) => item.revision === control.dataset.revision);
      if (!row) return;
      if (isDirty()) {
        showStatus(status, "Save or export the unsaved draft before opening another one.");
        return;
      }
      hideReview();
      cancelChoice();
      loadDraft(row);
      showStatus(status, session.verified ? "Opened the saved private draft." : "Using this saved draft with the picked folder.");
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
    const surfaceButton = event.target.closest("[data-site-design-surface]");
    if (surfaceButton) {
      surface = surfaceButton.dataset.siteDesignSurface === "dark" ? "dark" : "light";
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
    syncStep();
    queueSummarySync();
  });
  shortLayout.addEventListener("change", syncStep);
  window.addEventListener("resize", () => {
    syncStep();
    queueSummarySync();
  });
  if (summary && typeof ResizeObserver === "function") {
    new ResizeObserver(() => queueSummarySync()).observe(summary);
  }
  document.addEventListener("keydown", (event) => {
    if (root.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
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
    currentTheme: () => effectiveDesignTheme(currentFields(), imageHashes()),
    widths: WIDTHS,
  };
};
