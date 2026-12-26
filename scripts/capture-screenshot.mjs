import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { lstat, readFile, realpath, rename, mkdir, stat, writeFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { readScreenshotSlots, saveScreenshotSlot } from "../center-folder.js";
import { compileScreenshotSlot, localDate, slotIdentity } from "./screenshot-slot.js";

const VIEWPORT = Object.freeze({ width: 1440, height: 960 });

// Every capture opens with these settings, so the same page gives the same pixels.
export const CAPTURE_CONTEXT = Object.freeze({
  viewport: VIEWPORT,
  deviceScaleFactor: 1,
  locale: "en-US",
  timezoneId: "UTC",
  colorScheme: "light",
  reducedMotion: "reduce",
  serviceWorkers: "block",
});

// A pixel counts as changed when any channel moves by more than this. It absorbs anti-aliasing.
export const PIXEL_TOLERANCE = 32;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const SECRET_KEYS = ["account", "authorization", "cookie", "password", "secret", "token"];
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

const nodeFilesystem = (root) => ({
  kind: "node",
  async readFile(relativePath) {
    try {
      return await readFile(join(root, relativePath));
    } catch (error) {
      if (error?.code === "ENOENT") return null;
      throw error;
    }
  },
  async writeFile(relativePath, bytes) {
    const path = join(root, relativePath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  },
  async rename(from, to) {
    await mkdir(dirname(join(root, to)), { recursive: true });
    await rename(join(root, from), join(root, to));
  },
});

export const localCapturePage = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return { ok: false, error: "Name a local page in the screenshot recipe." };
  if (/^[a-z][a-z0-9+.-]*:/iu.test(text)) {
    let url;
    try {
      url = new URL(text);
    } catch {
      return { ok: false, error: "The screenshot page is not a local page." };
    }
    if (url.protocol !== "http:") {
      return { ok: false, error: "The screenshot page must be an http:// page on this machine." };
    }
    if (url.username || url.password) {
      return { ok: false, error: "The screenshot recipe cannot carry an account or a password." };
    }
    if (!LOOPBACK.has(url.hostname)) {
      return { ok: false, error: "The screenshot page must be on this machine." };
    }
    return { ok: true, url: url.href };
  }
  return { ok: true, file: text };
};

export const readCaptureRecipe = (text, { recipeDirectory = "." } = {}) => {
  let raw;
  try {
    raw = JSON.parse(String(text ?? ""));
  } catch {
    return { ok: false, error: "The screenshot recipe is not valid JSON." };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "The screenshot recipe must be a JSON object." };
  }
  if (SECRET_KEYS.some((key) => Object.hasOwn(raw, key))) {
    return { ok: false, error: "The screenshot recipe cannot carry an account or a password." };
  }
  const compiled = compileScreenshotSlot({
    article: raw.article,
    step: raw.step,
    field: raw.field,
    alt: raw.alt,
  });
  if (!compiled.ok) return compiled;
  if (!compiled.slot.alt) return { ok: false, error: "Name the alt text for this screenshot." };
  const page = localCapturePage(raw.page ?? raw.url);
  if (!page.ok) return page;
  if (page.file) {
    return {
      ok: true,
      slot: compiled.slot,
      file: isAbsolute(page.file) ? page.file : resolve(recipeDirectory, page.file),
    };
  }
  return { ok: true, slot: compiled.slot, url: page.url };
};

const hasSecret = (value) => (
  Boolean(value) && typeof value === "object" && !Array.isArray(value)
  && SECRET_KEYS.some((key) => Object.hasOwn(value, key))
);

const PASSWORD_ERROR = "The screenshot recipe cannot carry an account or a password.";

const slotLabel = (raw) => {
  const label = {};
  if (typeof raw?.article === "string" && raw.article.trim()) label.article = raw.article.trim();
  if (typeof raw?.step === "string" && raw.step.trim()) label.step = raw.step.trim();
  else if (typeof raw?.field === "string" && raw.field.trim()) label.field = raw.field.trim();
  return label;
};

export const readCaptureBatch = (text, { recipeDirectory = "." } = {}) => {
  let raw;
  try {
    raw = JSON.parse(String(text ?? ""));
  } catch {
    return { ok: false, error: "The screenshot recipe is not valid JSON." };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "The screenshot recipe must be a JSON object." };
  }
  if (hasSecret(raw)) return { ok: false, error: PASSWORD_ERROR };
  if (!Object.hasOwn(raw, "slots")) {
    const one = readCaptureRecipe(text, { recipeDirectory });
    return one.ok ? { ok: true, list: false, items: [one] } : one;
  }
  if (Object.hasOwn(raw, "version") && raw.version !== 1) {
    return { ok: false, error: "Use version 1 for the screenshot recipe." };
  }
  if (!Array.isArray(raw.slots) || !raw.slots.length) {
    return { ok: false, error: "Name at least one screenshot in the recipe." };
  }
  if (raw.slots.some((item) => hasSecret(item))) return { ok: false, error: PASSWORD_ERROR };
  const items = [];
  const seen = new Set();
  for (const item of raw.slots) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      items.push({ ok: false, error: "Name the article, the step or screenshot field, the alt text, and a local page." });
      continue;
    }
    const parsed = readCaptureRecipe(JSON.stringify(item), { recipeDirectory });
    if (!parsed.ok) {
      items.push({ ...slotLabel(item), ok: false, error: parsed.error });
      continue;
    }
    const key = slotIdentity(parsed.slot);
    if (seen.has(key)) return { ok: false, error: "Name each screenshot once." };
    seen.add(key);
    items.push({ ...parsed, ok: true });
  }
  return { ok: true, list: true, items };
};

const servePage = (html) => new Promise((ready, reject) => {
  const server = createServer((request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (!["GET", "HEAD"].includes(request.method || "") || url.pathname !== "/") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    }).end(request.method === "HEAD" ? undefined : html);
  });
  server.once("error", reject);
  server.listen(0, "127.0.0.1", () => {
    ready({
      url: `http://127.0.0.1:${server.address().port}/`,
      close: () => new Promise((done) => server.close(done)),
    });
  });
});

const capturePng = async (url, browser) => {
  const origin = new URL(url).origin;
  const context = await browser.newContext({ ...CAPTURE_CONTEXT, viewport: { ...VIEWPORT } });
  try {
    let blocked = false;
    await context.route("**/*", async (route) => {
      const target = new URL(route.request().url());
      if (target.origin === origin || target.protocol === "data:" || target.protocol === "blob:") {
        return route.continue();
      }
      blocked = true;
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(5000);
    let pageError = "";
    page.on("pageerror", (error) => {
      pageError = error.message || "script error";
    });
    const response = await page.goto(url, { waitUntil: "load" });
    if (!response?.ok()) {
      throw new Error(`The screenshot page returned HTTP ${response?.status() ?? "unknown"}.`);
    }
    if (blocked) throw new Error("The screenshot page tried to reach another machine.");
    if (pageError) throw new Error("The screenshot page hit a script error.");
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    return await page.screenshot({ type: "png", animations: "disabled", caret: "hide" });
  } finally {
    await context.close();
  }
};

// Decodes both images in the Chromium the command already runs, so no image package is needed.
export const comparePngs = async (browser, before, after) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    return await page.evaluate(async ({ left, right, tolerance }) => {
      const decode = async (base64) => {
        const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context2d = canvas.getContext("2d", { willReadFrequently: true });
        context2d.drawImage(bitmap, 0, 0);
        return context2d.getImageData(0, 0, bitmap.width, bitmap.height);
      };
      const a = await decode(left);
      const b = await decode(right);
      if (a.width !== b.width || a.height !== b.height) {
        return { sameSize: false, width: b.width, height: b.height, changedPixels: null };
      }
      let changedPixels = 0;
      for (let index = 0; index < a.data.length; index += 4) {
        if (Math.abs(a.data[index] - b.data[index]) > tolerance
          || Math.abs(a.data[index + 1] - b.data[index + 1]) > tolerance
          || Math.abs(a.data[index + 2] - b.data[index + 2]) > tolerance
          || Math.abs(a.data[index + 3] - b.data[index + 3]) > tolerance) changedPixels += 1;
      }
      return { sameSize: true, width: a.width, height: a.height, changedPixels };
    }, {
      left: Buffer.from(before).toString("base64"),
      right: Buffer.from(after).toString("base64"),
      tolerance: PIXEL_TOLERANCE,
    });
  } finally {
    await context.close();
  }
};

const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex");

// The slot's current image, only when its bytes still pass their hash.
const currentImage = async (filesystem, slot) => {
  const recorded = (await readScreenshotSlots(filesystem))
    .find((item) => slotIdentity(item) === slotIdentity(slot));
  if (!recorded?.hash) return null;
  const bytes = await filesystem.readFile(`images/${recorded.hash}`);
  if (!bytes?.byteLength || sha256Hex(bytes) !== recorded.hash) return null;
  return { hash: recorded.hash, bytes };
};

const pictureChange = async (browser, previous, png) => {
  if (!previous) return { change: "new" };
  if (Buffer.from(previous.bytes).equals(Buffer.from(png))) {
    return { change: "unchanged", changedPixels: 0, changedPercent: 0 };
  }
  let measured;
  try {
    measured = await comparePngs(browser, previous.bytes, png);
  } catch {
    return { change: "new" };
  }
  if (!measured.sameSize) return { change: "changed" };
  const total = measured.width * measured.height;
  const changedPercent = total ? Number(((measured.changedPixels / total) * 100).toFixed(3)) : 0;
  return {
    change: measured.changedPixels ? "changed" : "unchanged",
    changedPixels: measured.changedPixels,
    changedPercent,
  };
};

const isInside = (folder, file) => {
  const path = relative(folder, file);
  return Boolean(path) && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
};

// The picture can be published, so a recipe may name only an HTML page kept with it or in the
// center. The real path is checked, because a link can point anywhere.
const pageUrl = async (recipe, folders) => {
  if (recipe.url) return { url: recipe.url, close: async () => {} };
  let file;
  try {
    file = await realpath(recipe.file);
  } catch (error) {
    if (!["ENOENT", "ENOTDIR"].includes(error?.code)) throw error;
  }
  if (!file || ![".html", ".htm"].includes(extname(file).toLowerCase()) || !(await stat(file)).isFile()) {
    throw new Error("The screenshot page must be an HTML file on this machine.");
  }
  if (!folders.some((folder) => isInside(folder, file))) {
    throw new Error("The screenshot page must be in the recipe's folder or the center folder. For a page anywhere else, serve it and use its http://127.0.0.1 address.");
  }
  const bytes = await readFile(file);
  if (bytes.byteLength > MAX_PAGE_BYTES) throw new Error("The screenshot page is larger than 2 MB.");
  const server = await servePage(bytes);
  return server;
};

const resolveCenter = async (center) => {
  let root;
  try {
    root = await realpath(center);
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error("The center folder was not found.");
    throw error;
  }
  if (!(await lstat(root)).isDirectory()) throw new Error("Use a center folder.");
  return root;
};

const captureParsed = async ({ root, recipeFolder, parsed, browser }) => {
  const reviewPath = join(root, "articles", `${parsed.slot.article}.json`);
  let reviewBefore;
  try {
    reviewBefore = await readFile(reviewPath);
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error(`The center has no article ${parsed.slot.article}.`);
    throw error;
  }
  const opened = await pageUrl(parsed, [recipeFolder, root]);
  let png;
  try {
    png = await capturePng(opened.url, browser);
  } finally {
    await opened.close();
  }
  const filesystem = nodeFilesystem(root);
  const previous = await currentImage(filesystem, parsed.slot);
  const measured = await pictureChange(browser, previous, png);
  const checked = localDate();
  const saved = await saveScreenshotSlot({
    filesystem,
    article: parsed.slot.article,
    step: parsed.slot.step,
    field: parsed.slot.field,
    alt: parsed.slot.alt,
    checked,
    ...(measured.change === "unchanged" ? { hash: previous.hash } : { bytes: png }),
  });
  if (!saved.ok) throw new Error(saved.error || "The screenshot slot could not be saved.");
  const reviewAfter = await readFile(reviewPath);
  if (!reviewBefore.equals(reviewAfter)) {
    throw new Error("The screenshot changed the article. The revision was not approved.");
  }
  return {
    article: saved.slot.article,
    ...(saved.slot.step ? { step: saved.slot.step } : { field: saved.slot.field }),
    alt: saved.slot.alt,
    hash: saved.slot.hash,
    file: `images/${saved.slot.hash}`,
    page: opened.url,
    ...measured,
    checked,
    approved: false,
  };
};

export const captureScreenshot = async ({ center, recipe }) => {
  const recipePath = resolve(recipe);
  let recipeText;
  try {
    recipeText = await readFile(recipePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error("The screenshot recipe was not found.");
    throw error;
  }
  const batch = readCaptureBatch(recipeText, { recipeDirectory: dirname(recipePath) });
  if (!batch.ok) throw new Error(batch.error);
  const root = await resolveCenter(center);
  const recipeFolder = await realpath(dirname(recipePath));
  if (!batch.list) {
    const browser = await chromium.launch();
    try {
      return await captureParsed({ root, recipeFolder, parsed: batch.items[0], browser });
    } finally {
      await browser.close();
    }
  }
  const slots = [];
  const failures = [];
  const runnable = batch.items.some((item) => item.ok);
  const browser = runnable ? await chromium.launch() : null;
  try {
    for (const item of batch.items) {
      if (!item.ok) {
        failures.push({ ...slotLabel(item), error: item.error });
        continue;
      }
      try {
        slots.push(await captureParsed({ root, recipeFolder, parsed: item, browser }));
      } catch (error) {
        failures.push({
          article: item.slot.article,
          ...(item.slot.step ? { step: item.slot.step } : { field: item.slot.field }),
          error: error?.message || "Screenshot capture failed.",
        });
      }
    }
  } finally {
    if (browser) await browser.close();
  }
  return { slots, failures };
};

const parseArgs = (argv) => {
  let center = "";
  let recipe = "";
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--center") center = argv[++index] ?? "";
    else if (arg.startsWith("--center=")) center = arg.slice("--center=".length);
    else if (arg === "--recipe") recipe = argv[++index] ?? "";
    else if (arg.startsWith("--recipe=")) recipe = arg.slice("--recipe=".length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!center || !recipe) throw new Error("Use --center <folder> and --recipe <file>.");
  return { center, recipe };
};

const isMain = import.meta.main ?? (process.argv[1]
  && import.meta.url === pathToFileURL(await realpath(process.argv[1]).catch(() => resolve(process.argv[1]))).href);
if (isMain) {
  try {
    const report = await captureScreenshot(parseArgs(process.argv));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (report.failures?.length) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`${error?.message || "Screenshot capture failed."}\n`);
    process.exitCode = 1;
  }
}
