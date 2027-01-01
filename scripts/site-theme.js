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
  showName: true,
  darkLogo: "",
  icon: "",
});

export const THEME_KEYS = Object.freeze(["version", "background", "text", "link", "font", "layout", "logo"]);
export const THEME_LIMIT = 64 * 1024;
export const THEME_MAX_DEPTH = 8;

const THEME_KEY_SET = new Set(THEME_KEYS);
const THEME_V2_KEYS = new Set([...THEME_KEYS, "brand"]);
const THEME_V2_BRAND_KEYS = new Set(["showName", "darkLogo", "icon"]);
const THEME_LAYOUTS = new Set(["stack", "sidebar", "preview"]);
const THEME_COLOR = /^#[0-9A-Fa-f]{6}$/u;
const THEME_IMAGE_HASH = /^[a-f0-9]{64}$/u;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const strictDecoder = new TextDecoder("utf-8", { fatal: true });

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

const blocked = (status, issues, bytes, text = null) => ({
  status, raw: null, object: null, issues, bytes, text,
});

// Strict JSON for version 2. JSON.parse keeps the last duplicate key, so v2 is scanned first.
const parseThemeJson = (text) => {
  let at = 0;
  const fail = (reason) => ({ ok: false, reason });
  const skip = () => { while (at < text.length && /[ \t\n\r]/u.test(text[at])) at += 1; };
  const parseString = () => {
    if (text[at] !== "\"") return fail("theme.json is not valid JSON, so these are the built-in colors.");
    at += 1;
    let value = "";
    while (at < text.length) {
      const char = text[at];
      if (char === "\"") { at += 1; return { ok: true, value }; }
      if (char === "\\") {
        const next = text[at + 1];
        const simple = { "\"": "\"", "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
        if (next === "u") {
          const hex = text.slice(at + 2, at + 6);
          if (!/^[0-9A-Fa-f]{4}$/u.test(hex)) return fail("theme.json is not valid JSON, so these are the built-in colors.");
          value += String.fromCharCode(Number.parseInt(hex, 16));
          at += 6;
          continue;
        }
        if (!(next in simple)) return fail("theme.json is not valid JSON, so these are the built-in colors.");
        value += simple[next];
        at += 2;
        continue;
      }
      if (char < " ") return fail("theme.json is not valid JSON, so these are the built-in colors.");
      value += char;
      at += 1;
    }
    return fail("theme.json is not valid JSON, so these are the built-in colors.");
  };
  const parseValue = (depth) => {
    skip();
    if (depth > THEME_MAX_DEPTH) return fail("theme.json is nested too deeply.");
    const char = text[at];
    if (char === "{") {
      at += 1;
      const object = {};
      const seen = new Set();
      skip();
      if (text[at] === "}") { at += 1; return { ok: true, value: object }; }
      while (at < text.length) {
        skip();
        const key = parseString();
        if (!key.ok) return key;
        if (UNSAFE_KEYS.has(key.value)) return fail("theme.json contains an unsafe key.");
        if (seen.has(key.value)) return fail("theme.json repeats a key.");
        seen.add(key.value);
        skip();
        if (text[at] !== ":") return fail("theme.json is not valid JSON, so these are the built-in colors.");
        at += 1;
        const child = parseValue(depth + 1);
        if (!child.ok) return child;
        object[key.value] = child.value;
        skip();
        if (text[at] === ",") { at += 1; continue; }
        if (text[at] === "}") { at += 1; return { ok: true, value: object }; }
        return fail("theme.json is not valid JSON, so these are the built-in colors.");
      }
      return fail("theme.json is not valid JSON, so these are the built-in colors.");
    }
    if (char === "[") {
      at += 1;
      const list = [];
      skip();
      if (text[at] === "]") { at += 1; return { ok: true, value: list }; }
      while (at < text.length) {
        const child = parseValue(depth + 1);
        if (!child.ok) return child;
        list.push(child.value);
        skip();
        if (text[at] === ",") { at += 1; continue; }
        if (text[at] === "]") { at += 1; return { ok: true, value: list }; }
        return fail("theme.json is not valid JSON, so these are the built-in colors.");
      }
      return fail("theme.json is not valid JSON, so these are the built-in colors.");
    }
    if (char === "\"") return parseString();
    if (text.startsWith("true", at)) { at += 4; return { ok: true, value: true }; }
    if (text.startsWith("false", at)) { at += 5; return { ok: true, value: false }; }
    if (text.startsWith("null", at)) { at += 4; return { ok: true, value: null }; }
    const number = text.slice(at).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u);
    if (number) { at += number[0].length; return { ok: true, value: Number(number[0]) }; }
    return fail("theme.json is not valid JSON, so these are the built-in colors.");
  };
  const parsed = parseValue(1);
  if (!parsed.ok) return parsed;
  skip();
  if (at !== text.length) return fail("theme.json is not valid JSON, so these are the built-in colors.");
  return parsed;
};

const v2Problem = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "theme.json must be a JSON object, so these are the built-in colors.";
  for (const key of Object.keys(raw)) {
    if (!THEME_V2_KEYS.has(key)) return `theme.json contains an unsupported setting: ${key}.`;
  }
  for (const name of ["background", "text", "link"]) {
    if (raw[name] !== undefined && (typeof raw[name] !== "string" || !THEME_COLOR.test(raw[name].trim()))) {
      return `${name} must be a six-digit hex color.`;
    }
  }
  if (raw.font !== undefined && raw.font !== "sans" && raw.font !== "serif") return "Font must be serif or sans.";
  if (raw.layout !== undefined && !THEME_LAYOUTS.has(raw.layout)) return "Layout must be stack, sidebar, or preview.";
  if (raw.logo !== undefined && raw.logo !== "" && !(typeof raw.logo === "string" && THEME_IMAGE_HASH.test(raw.logo.trim()))) {
    return "The logo must be empty or an image hash.";
  }
  if (raw.brand !== undefined) {
    if (!raw.brand || typeof raw.brand !== "object" || Array.isArray(raw.brand)) return "brand must be an object.";
    for (const key of Object.keys(raw.brand)) {
      if (!THEME_V2_BRAND_KEYS.has(key)) return `theme.json contains an unsupported setting: brand.${key}.`;
    }
    if (raw.brand.showName !== undefined && typeof raw.brand.showName !== "boolean") return "brand.showName must be true or false.";
    for (const [key, label] of [["darkLogo", "The dark logo"], ["icon", "The icon"]]) {
      const value = raw.brand[key];
      if (value === undefined || value === "") continue;
      if (typeof value !== "string" || (value.trim() !== "" && !THEME_IMAGE_HASH.test(value.trim()))) {
        return `${label} must be empty or an image hash.`;
      }
    }
  }
  return "";
};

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
  if (bytes.byteLength > THEME_LIMIT) {
    return blocked("oversized", ["theme.json is larger than 64 KiB."], bytes);
  }
  let text;
  try {
    text = strictDecoder.decode(bytes);
  } catch {
    return blocked("malformed", ["theme.json is not valid UTF-8, so these are the built-in colors."], bytes);
  }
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
  const strictKeys = parseThemeJson(text);
  if (!strictKeys.ok && /repeats a key|unsafe key|nested too deeply/.test(strictKeys.reason)) {
    return blocked(raw && raw.version === 2 ? "unsupported-v2" : "unsupported-version", [strictKeys.reason], bytes, text);
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw) && raw.version === 2) {
    const strict = parseThemeJson(text);
    if (!strict.ok) return blocked(strict.reason.includes("built-in") ? "malformed" : "unsupported-v2", [strict.reason], bytes, text);
    const problem = v2Problem(strict.value);
    if (problem) return { status: "unsupported-v2", raw: strict.value, object: strict.value, issues: [problem], bytes, text };
    return { status: "v2", raw: strict.value, object: strict.value, issues: [], bytes, text };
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

const brandHash = (decoded, key) => (
  decoded?.status === "v2" ? effectiveLogo(decoded?.object?.brand?.[key]) : ""
);

const dropMissingHash = (hash, imageHashes) => (
  hash && Array.isArray(imageHashes) && !imageHashes.includes(hash) ? "" : hash
);

export const resolveTheme = (decoded, { imageHashes } = {}) => {
  const issues = [...(decoded?.issues || [])];
  const object = decoded?.object;
  const showName = decoded?.status === "v2" ? object?.brand?.showName !== false : true;
  const darkLogo = brandHash(decoded, "darkLogo");
  const icon = brandHash(decoded, "icon");
  const raw = {
    background: typeof object?.background === "string" ? object.background.trim() : THEME_DEFAULTS.background,
    text: typeof object?.text === "string" ? object.text.trim() : THEME_DEFAULTS.text,
    link: typeof object?.link === "string" ? object.link.trim() : THEME_DEFAULTS.link,
    font: object?.font === "sans" || object?.font === "serif" ? object.font : THEME_DEFAULTS.font,
    layout: themeLayout(object?.layout),
    logo: typeof object?.logo === "string" ? object.logo.trim() : "",
    showName,
    darkLogo,
    icon,
    version: decoded?.status === "v2" ? 2 : 1,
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
    showName,
    darkLogo,
    icon,
    version: decoded?.status === "v2" ? 2 : 1,
  };
  effective.logo = dropMissingHash(effective.logo, imageHashes);
  effective.darkLogo = dropMissingHash(effective.darkLogo, imageHashes);
  effective.icon = dropMissingHash(effective.icon, imageHashes);
  const blocked = new Set(["empty", "malformed", "invalid", "unreadable", "oversized", "future", "unsupported-version", "unsupported-nested", "unsupported-v2"]);
  const status = decoded?.status || "absent";
  const usable = object && !blocked.has(status);
  return {
    status,
    source: status === "absent" || status === "empty" || status === "malformed" || status === "invalid" || status === "unreadable" || status === "oversized"
      ? "default"
      : "theme.json",
    raw: usable ? raw : { ...THEME_DEFAULTS },
    effective: usable ? effective : { ...THEME_DEFAULTS },
    issues,
    canApply: !blocked.has(status),
    canPublish: !blocked.has(status),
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

const encodeBrandHash = (value, imageHashes, notes, missing, invalid) => {
  let next = String(value ?? "").trim().toLowerCase();
  if (!next) return "";
  if (!THEME_IMAGE_HASH.test(next)) {
    notes.push(invalid);
    return "";
  }
  if (Array.isArray(imageHashes) && !imageHashes.includes(next)) {
    notes.push(missing);
    return "";
  }
  return next;
};

export const encodeThemeV2 = (input = {}) => {
  const encoded = encodeThemeV1(input);
  const notes = [...encoded.notes];
  const darkLogo = encodeBrandHash(
    input.darkLogo,
    input.imageHashes,
    notes,
    "Dark logo was left empty because that image is not in this folder.",
    "Dark logo was left empty because it is not an image hash.",
  );
  const icon = encodeBrandHash(
    input.icon,
    input.imageHashes,
    notes,
    "Icon was left empty because that image is not in this folder.",
    "Icon was left empty because it is not an image hash.",
  );
  const brand = { showName: input.showName !== false };
  if (darkLogo) brand.darkLogo = darkLogo;
  if (icon) brand.icon = icon;
  const written = {
    ...encoded.theme,
    version: 2,
    brand,
  };
  return {
    theme: { ...written, showName: written.brand.showName, darkLogo, icon },
    notes,
    bytes: textEncoder.encode(`${JSON.stringify(written, null, 2)}\n`),
  };
};

export const encodeTheme = (input = {}) => (input.version === 2 ? encodeThemeV2(input) : encodeThemeV1(input));

// Settings a cleaned v1 save would leave out or replace.
export const themeRepairLosses = (decoded) => {
  const object = decoded?.object;
  if (!object) return [];
  const allowed = decoded?.status === "v2" ? THEME_V2_KEYS : THEME_KEY_SET;
  const losses = Object.keys(object).filter((key) => !allowed.has(key)).map((key) => `Leaves out ${key}.`);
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
  if (decoded?.status === "v2" && object.brand && typeof object.brand === "object" && !Array.isArray(object.brand)) {
    for (const key of Object.keys(object.brand)) {
      if (!THEME_V2_BRAND_KEYS.has(key)) losses.push(`Leaves out brand.${key}.`);
    }
    for (const [key, label] of [["darkLogo", "dark logo"], ["icon", "icon"]]) {
      const value = object.brand[key];
      if (value !== undefined && value !== "" && !(typeof value === "string" && (value.trim() === "" || THEME_IMAGE_HASH.test(value.trim())))) {
        losses.push(`Replaces the ${label} value ${JSON.stringify(value)}.`);
      }
    }
  }
  return losses;
};

export const themeWriteBlocked = (decoded) => {
  const resolved = resolveTheme(decoded);
  return !resolved.canApply;
};
