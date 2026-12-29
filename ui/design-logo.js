// Browser side of a Site Design logo: decoding, normalizing, private storage, and the transfer archive.
import { checkLogoPixels, cleanPng, inspectIconImage, inspectLogoImage, isCleanPng, LOGO_LIMITS } from "../scripts/logo-image.js";
import { bytesDigest } from "./design-session.js";
import { storeOnlyZip } from "./export-drawer.js";

const HASH = /^[a-f0-9]{64}$/u;

export const decodeLogo = async (bytes, type) => {
  const blob = new Blob([bytes], { type });
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch (error) {
      if (error?.name !== "TypeError") throw error;
      return createImageBitmap(blob);
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
};

const sizeOf = (image) => ({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });

const encodePng = async (image, width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.clearRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("encode");
  return new Uint8Array(await blob.arrayBuffer());
};

export const verifyLogoDecodes = async (bytes, { strict = true } = {}) => {
  const info = await checkLogoPixels(bytes, inspectLogoImage(bytes, { strict }));
  if (!info.ok) return info;
  try {
    const image = await decodeLogo(bytes, info.type);
    const { width, height } = sizeOf(image);
    image.close?.();
    const same = (width === info.width && height === info.height) || (width === info.height && height === info.width);
    if (!width || !height || !same) return { ok: false, reason: "The image could not be decoded." };
    return info;
  } catch {
    return { ok: false, reason: "The image could not be decoded." };
  }
};

export const normalizeLogoFile = async (file, { icon = false } = {}) => {
  if (!file) return { ok: false, reason: "Choose an image file." };
  if (!file.size) return { ok: false, reason: "The image file is empty." };
  if (file.size > LOGO_LIMITS.bytes) return { ok: false, reason: "The image is larger than 1 MiB." };
  let source;
  try {
    source = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, reason: "Folio could not read that file. Check that it is still available and choose it again." };
  }
  const inspected = icon ? inspectIconImage(source, { strict: true }) : inspectLogoImage(source, { strict: true });
  const info = await checkLogoPixels(source, inspected);
  if (!info.ok) return info;
  if (icon && (info.format !== "png" || info.width !== info.height)) {
    return { ok: false, reason: info.format !== "png" ? "The favicon must be a square PNG image." : "The favicon must be square. Choose a PNG with the same width and height." };
  }
  let image;
  try {
    image = await decodeLogo(source, info.type);
  } catch {
    return { ok: false, reason: "The image could not be decoded." };
  }
  const { width, height } = sizeOf(image);
  const same = (width === info.width && height === info.height) || (width === info.height && height === info.width);
  if (!width || !height || !same) {
    image.close?.();
    return { ok: false, reason: "The image could not be decoded." };
  }
  let encoded;
  try {
    encoded = cleanPng(await encodePng(image, width, height));
  } catch {
    encoded = null;
  } finally {
    image.close?.();
  }
  if (!encoded) return { ok: false, reason: icon ? "This browser could not prepare the favicon." : "This browser could not prepare the logo." };
  const result = await verifyLogoDecodes(encoded);
  if (!result.ok) return { ok: false, reason: `The prepared ${icon ? "favicon" : "logo"} cannot be used. ${result.reason}` };
  if (result.width !== width || result.height !== height) return { ok: false, reason: icon ? "This browser could not prepare the favicon." : "This browser could not prepare the logo." };
  if (icon && result.width !== result.height) return { ok: false, reason: "The favicon must be square. Choose a PNG with the same width and height." };
  return { ok: true, asset: { hash: await bytesDigest(encoded), bytes: encoded, contentType: "image/png", pending: true } };
};

export const normalizeIconFile = (file) => normalizeLogoFile(file, { icon: true });

export const checkPendingLogo = async (hash, bytes) => {
  if (!HASH.test(hash || "") || !bytes) return null;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!isCleanPng(view) || !(await checkLogoPixels(view, inspectLogoImage(view, { strict: true }))).ok) return null;
  if (await bytesDigest(view) !== hash) return null;
  return { hash, bytes: view, contentType: "image/png", pending: true };
};

const imageExtension = (bytes) => {
  const info = inspectLogoImage(bytes);
  if (info.format === "jpeg") return "jpg";
  if (info.format === "webp") return "webp";
  if (info.format === "gif") return "gif";
  return "png";
};

export const checkArchiveAsset = async (hash, bytes, { icon = false, dark = false, pending = false } = {}) => {
  if (!HASH.test(hash || "") || !bytes) return null;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (await bytesDigest(view) !== hash) return null;
  if (pending || isCleanPng(view)) {
    const cleaned = await checkPendingLogo(hash, view);
    if (!cleaned) return null;
    if (icon && (inspectIconImage(view, { strict: true }).ok !== true)) return null;
    if (dark && !inspectLogoImage(view, { strict: true }).ok) return null;
    return cleaned;
  }
  const inspect = icon
    ? inspectIconImage(view, { strict: true })
    : inspectLogoImage(view, { strict: dark });
  const info = await checkLogoPixels(view, inspect);
  if (!info.ok) return null;
  return { hash, bytes: view, contentType: info.type || "application/octet-stream", pending: false, extension: imageExtension(view) };
};

const openAssets = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("folio-design-assets", 1);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains("logos")) request.result.createObjectStore("logos", { keyPath: "key" });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("The private logo store could not be opened."));
});

const readAsset = async (db, key) => new Promise((resolve, reject) => {
  const request = db.transaction("logos").objectStore("logos").get(key);
  request.onsuccess = () => resolve(request.result || null);
  request.onerror = () => reject(request.error);
});

export const loadLogoAsset = async (home, hash) => {
  if (!home || !HASH.test(hash || "")) return null;
  try {
    const db = await openAssets();
    try {
      const row = await readAsset(db, `${home}/${hash}`);
      if (!row || row.home !== home || row.hash !== hash) return null;
      return await checkPendingLogo(hash, new Uint8Array(row.bytes));
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
};

export const saveLogoAsset = async (home, asset) => {
  const checked = await checkPendingLogo(asset?.hash, asset?.bytes);
  if (!home || !checked) throw new Error("The logo could not be verified.");
  const db = await openAssets();
  try {
    const key = `${home}/${checked.hash}`;
    const existing = await readAsset(db, key);
    if (existing && await checkPendingLogo(checked.hash, new Uint8Array(existing.bytes))) return checked;
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("logos", "readwrite");
      transaction.objectStore("logos").put({ key, home, hash: checked.hash, bytes: checked.bytes.slice().buffer });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("The private logo store stopped."));
    });
    const stored = await readAsset(db, key);
    if (!stored || !await checkPendingLogo(checked.hash, new Uint8Array(stored.bytes))) throw new Error("The private logo store did not keep the image.");
    return checked;
  } finally {
    db.close();
  }
};

const namedAssets = async (theme, assets) => {
  const parsed = JSON.parse(new TextDecoder().decode(theme));
  const roles = [
    [parsed.logo, { icon: false, dark: false }],
    [parsed.brand?.darkLogo, { icon: false, dark: true }],
    [parsed.brand?.icon, { icon: true, dark: false }],
  ];
  const wanted = [];
  for (const [value, role] of roles) {
    const hash = String(value || "").trim().toLowerCase();
    if (!hash) continue;
    const existing = wanted.find((item) => item.hash === hash);
    if (existing) {
      existing.icon = existing.icon || role.icon;
      existing.dark = existing.dark || role.dark;
      continue;
    }
    wanted.push({ hash, ...role });
  }
  const checked = [];
  for (const item of wanted) {
    const asset = (assets || []).find((entry) => entry?.hash === item.hash);
    const ready = await checkArchiveAsset(asset?.hash, asset?.bytes, { icon: item.icon, dark: item.dark, pending: asset?.pending === true });
    if (!ready) throw new Error("A selected image could not be verified.");
    checked.push(ready);
  }
  return { parsed, checked };
};

export const designArchive = async ({ theme, logo, assets, purpose = "install" } = {}) => {
  const list = assets || (logo ? [logo] : []);
  const { parsed, checked } = await namedAssets(theme, list);
  if (!checked.length && (parsed.logo || parsed.brand?.darkLogo || parsed.brand?.icon)) {
    throw new Error("A selected image could not be verified.");
  }
  const encoder = new TextEncoder();
  const themeDigest = await bytesDigest(theme);
  if (purpose === "private") {
    const themeName = "draft/theme-draft.json";
    const imageEntries = checked.map((asset) => ({
      name: `draft/image-${asset.hash}.${asset.extension || "png"}`,
      bytes: asset.bytes,
      hash: asset.hash,
    }));
    const sums = `${imageEntries.map((entry) => `${entry.hash}  ${entry.name}`).join("\n")}${imageEntries.length ? "\n" : ""}${themeDigest}  ${themeName}\n`;
    const steps = [
      "This is a private recovery copy. It is not an installation archive.",
      "Keep these files in this browser or in a private folder.",
      "To use the design, open Site Design, review it, and apply it through the normal checks.",
      "Do not copy these files into a center folder and do not publish from this archive.",
      "Each image keeps its original bytes and uses a matching file extension.",
      "SHA256SUMS lists the digest of each file.",
      "",
    ].join("\n");
    const entries = [
      ...imageEntries.map(({ name, bytes }) => ({ name, bytes })),
      { name: themeName, bytes: theme },
      { name: "SHA256SUMS", bytes: encoder.encode(sums) },
      { name: "RECOVERY.txt", bytes: encoder.encode(steps) },
    ];
    const allowed = new Set([...imageEntries.map((entry) => entry.name), themeName, "SHA256SUMS", "RECOVERY.txt"]);
    if (entries.some((entry) => !allowed.has(entry.name))) throw new Error("Unexpected file in the design archive.");
    return storeOnlyZip(entries);
  }
  const imageEntries = checked.map((asset) => ({ name: `images/${asset.hash}`, bytes: asset.bytes, hash: asset.hash }));
  const sums = `${imageEntries.map((entry) => `${entry.hash}  ${entry.name}`).join("\n")}${imageEntries.length ? "\n" : ""}${themeDigest}  theme.json\n`;
  const copies = imageEntries.map((entry, index) => `${index + 2}. Copy ${entry.name} into the images folder of the center. Keep the file name exactly as it is.`);
  const steps = [
    "Move this design into a help center folder.",
    "1. Pause any watcher or other program that writes to the center folder.",
    ...(copies.length ? copies : ["2. This design has no new image file."]),
    `${copies.length + 2}. Then copy theme.json beside catalog.json, replacing the old theme.json.`,
    `${copies.length + 3}. Publish the help center to show the new design.`,
    "SHA256SUMS lists the digest of each file.",
    "",
  ].join("\n");
  const entries = [
    ...imageEntries.map(({ name, bytes }) => ({ name, bytes })),
    { name: "theme.json", bytes: theme },
    { name: "SHA256SUMS", bytes: encoder.encode(sums) },
    { name: "TRANSFER.txt", bytes: encoder.encode(steps) },
  ];
  const allowed = new Set([...imageEntries.map((entry) => entry.name), "theme.json", "SHA256SUMS", "TRANSFER.txt"]);
  if (entries.some((entry) => !allowed.has(entry.name))) throw new Error("Unexpected file in the design archive.");
  return storeOnlyZip(entries);
};
