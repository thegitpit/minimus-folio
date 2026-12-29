// Browser-safe theme codec. Adapters supply file IO and image availability.
// Keep this file free of Node imports so the Writer bundle and the portable
// publisher can share the same decode, resolve and encode path.

export const THEME_DEFAULTS = Object.freeze({
  background: "#f2ead3",
  text: "#323631",
  link: "#2f6567",
  font: "serif",
  layout: "stack",
  logo: "",
});

export const THEME_KEYS = Object.freeze(["version", "background", "text", "link", "font", "layout", "logo"]);

const THEME_KEY_SET = new Set(THEME_KEYS);
const THEME_LAYOUTS = new Set(["stack", "sidebar", "preview"]);
const THEME_COLOR = /^#[0-9A-Fa-f]{6}$/u;
const THEME_IMAGE_HASH = /^[a-f0-9]{64}$/u;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const asBytes = (value) => {
  if (value == null) return null;
  if (value instanceof Uint8Array) return value;
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (typeof value === "string") return textEncoder.encode(value);
  return null;
};

const themeLayout = (value) => (THEME_LAYOUTS.has(value) ? value : THEME_DEFAULTS.layout);

const ownEntries = (value) => Object.entries(value).filter(([key]) => key !== "__proto__" && key !== "constructor" && key !== "prototype");

export const decodeTheme = (input) => {
  if (input == null) {
    return { status: "absent", raw: null, object: null, issues: [], bytes: null, text: null };
  }
  const bytes = asBytes(input);
  if (!bytes) {
    return {
      status: "unreadable",
      raw: null,
      object: null,
      issues: ["theme.json could not be read, so these are the built-in colors."],
      bytes: null,
      text: null,
    };
  }
  if (!bytes.byteLength) {
    return {
      status: "empty",
      raw: null,
      object: null,
      issues: ["theme.json is empty, so these are the built-in colors."],
      bytes,
      text: "",
    };
  }
  const text = textDecoder.decode(bytes);
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      status: "malformed",
      raw: null,
      object: null,
      issues: ["theme.json is not valid JSON, so these are the built-in colors."],
      bytes,
      text,
    };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      status: "invalid",
      raw,
      object: null,
      issues: ["theme.json must be a JSON object, so these are the built-in colors."],
      bytes,
      text,
    };
  }
  const issues = [];
  if (Object.keys(raw).some((key) => !THEME_KEY_SET.has(key))) {
    issues.push("Other theme settings are left out when you save.");
  }
  const version = raw.version;
  let status = "legacy";
  if (version === 1) status = "v1";
  else if (version == null) status = "legacy";
  else if (typeof version === "number" && Number.isInteger(version) && version > 1) status = "future";
  else status = "unsupported-version";
  if (status === "future") {
    issues.push("This theme.json uses a newer format. Folio can preview the known fields, but it will not overwrite the file.");
  } else if (status === "unsupported-version") {
    issues.push("theme.json version is not supported. Folio can preview the known fields, but it will not overwrite the file.");
  }
  if (raw.appearance != null || raw.brand != null || raw.palette != null || raw.dark != null) {
    issues.push("Unsupported nested theme settings stay in the original file.");
    if (status === "legacy" || status === "v1") status = "unsupported-nested";
  }
  return { status, raw, object: raw, issues, bytes, text };
};

const browserColor = (label, value, fallback, issues) => {
  if (typeof value !== "string" || !value.trim()) return fallback;
  const trimmed = value.trim();
  if (!THEME_COLOR.test(trimmed)) {
    issues.push(`${label} is not a six-digit hex color. Saving keeps ${fallback} unless you replace it.`);
  }
  return trimmed;
};

const effectiveColor = (value, fallback) => (
  typeof value === "string" && THEME_COLOR.test(value.trim()) ? value.trim() : fallback
);

const effectiveLogo = (value) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed === "" || THEME_IMAGE_HASH.test(trimmed) ? trimmed : "";
};

export const resolveTheme = (decoded, { imageHashes } = {}) => {
  const issues = [...(decoded?.issues || [])];
  const object = decoded?.object;
  const raw = {
    background: typeof object?.background === "string" ? object.background.trim() : THEME_DEFAULTS.background,
    text: typeof object?.text === "string" ? object.text.trim() : THEME_DEFAULTS.text,
    link: typeof object?.link === "string" ? object.link.trim() : THEME_DEFAULTS.link,
    font: object?.font === "sans" || object?.font === "serif" ? object.font : THEME_DEFAULTS.font,
    layout: themeLayout(object?.layout),
    logo: typeof object?.logo === "string" ? object.logo.trim() : "",
  };
  if (object) {
    raw.background = browserColor("Background", object.background, THEME_DEFAULTS.background, issues);
    raw.text = browserColor("Text", object.text, THEME_DEFAULTS.text, issues);
    raw.link = browserColor("Link", object.link, THEME_DEFAULTS.link, issues);
    if (object.font != null && object.font !== "" && raw.font !== object.font) issues.push("Font stayed serif.");
    if (object.layout != null && object.layout !== "" && raw.layout !== object.layout) issues.push("Layout stayed stack.");
  }
  const effective = {
    background: effectiveColor(object?.background, THEME_DEFAULTS.background),
    text: effectiveColor(object?.text, THEME_DEFAULTS.text),
    link: effectiveColor(object?.link, THEME_DEFAULTS.link),
    font: object?.font === "sans" || object?.font === "serif" ? object.font : THEME_DEFAULTS.font,
    layout: themeLayout(object?.layout),
    logo: effectiveLogo(object?.logo),
  };
  if (effective.logo && Array.isArray(imageHashes) && !imageHashes.includes(effective.logo)) {
    effective.logo = "";
  }
  const blocked = new Set(["empty", "malformed", "invalid", "unreadable", "future", "unsupported-version", "unsupported-nested"]);
  const status = decoded?.status || "absent";
  return {
    status,
    source: status === "absent" || status === "empty" || status === "malformed" || status === "invalid" || status === "unreadable"
      ? "default"
      : "theme.json",
    raw: object ? raw : { ...THEME_DEFAULTS },
    effective: object ? effective : { ...THEME_DEFAULTS },
    issues,
    canApply: !blocked.has(status),
    canPublish: true,
  };
};

export const encodeThemeV1 = ({ background, text, link, font, layout, logo, imageHashes } = {}) => {
  const notes = [];
  const nextFont = font === "sans" ? "sans" : "serif";
  if (font != null && font !== "" && font !== "sans" && font !== "serif") {
    notes.push("Font stayed serif.");
  }
  const nextLayout = themeLayout(layout);
  if (layout != null && layout !== "" && nextLayout !== layout) {
    notes.push("Layout stayed stack.");
  }
  let nextLogo = String(logo ?? "").trim().toLowerCase();
  if (!nextLogo) nextLogo = "";
  else if (!THEME_IMAGE_HASH.test(nextLogo)) {
    notes.push("Logo was left empty because it is not an image hash.");
    nextLogo = "";
  } else if (Array.isArray(imageHashes) && !imageHashes.includes(nextLogo)) {
    notes.push("Logo was left empty because that image is not in this folder.");
    nextLogo = "";
  }
  const themeColorOrDefault = (label, value, fallback) => {
    const trimmed = String(value ?? "").trim();
    if (THEME_COLOR.test(trimmed)) return trimmed;
    notes.push(`${label} was not a six-digit hex color, so it stayed ${fallback}.`);
    return fallback;
  };
  const theme = {
    version: 1,
    background: themeColorOrDefault("Background", background, THEME_DEFAULTS.background),
    text: themeColorOrDefault("Text", text, THEME_DEFAULTS.text),
    link: themeColorOrDefault("Link", link, THEME_DEFAULTS.link),
    font: nextFont,
    layout: nextLayout,
    logo: nextLogo,
  };
  return {
    theme,
    notes,
    bytes: textEncoder.encode(`${JSON.stringify(theme, null, 2)}\n`),
  };
};

// Settings a cleaned v1 save would leave out or replace.
export const themeRepairLosses = (decoded) => {
  const object = decoded?.object;
  if (!object) return [];
  const losses = Object.keys(object).filter((key) => !THEME_KEY_SET.has(key)).map((key) => `Leaves out ${key}.`);
  for (const name of ["background", "text", "link"]) {
    if (object[name] !== undefined && !(typeof object[name] === "string" && THEME_COLOR.test(object[name].trim()))) {
      losses.push(`Replaces the ${name} value ${JSON.stringify(object[name])}.`);
    }
  }
  if (object.font !== undefined && object.font !== "sans" && object.font !== "serif") losses.push(`Replaces the font value ${JSON.stringify(object.font)}.`);
  if (object.layout !== undefined && !THEME_LAYOUTS.has(object.layout)) losses.push(`Replaces the layout value ${JSON.stringify(object.layout)}.`);
  if (object.logo !== undefined && object.logo !== "" && !(typeof object.logo === "string" && THEME_IMAGE_HASH.test(object.logo.trim()))) {
    losses.push(`Replaces the logo value ${JSON.stringify(object.logo)}.`);
  }
  return losses;
};

export const themeWriteBlocked = (decoded) => {
  const resolved = resolveTheme(decoded);
  return !resolved.canApply;
};
