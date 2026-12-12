import { createServer } from "node:http";
import { lstat, readFile, realpath, rename, mkdir, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { saveScreenshotSlot } from "../center-folder.js";
import { compileScreenshotSlot } from "./screenshot-slot.js";

const VIEWPORT = Object.freeze({ width: 1440, height: 960 });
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

const capturePng = async (url) => {
  const origin = new URL(url).origin;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      serviceWorkers: "block",
    });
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
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
};

const pageUrl = async (recipe) => {
  if (recipe.url) return { url: recipe.url, close: async () => {} };
  let bytes;
  try {
    bytes = await readFile(recipe.file);
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "EISDIR") {
      throw new Error("The screenshot page must be an HTML file on this machine.");
    }
    throw error;
  }
  if (bytes.byteLength > MAX_PAGE_BYTES) throw new Error("The screenshot page is larger than 2 MB.");
  const server = await servePage(bytes);
  return server;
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
  const parsed = readCaptureRecipe(recipeText, { recipeDirectory: dirname(recipePath) });
  if (!parsed.ok) throw new Error(parsed.error);
  let root;
  try {
    root = await realpath(center);
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error("The center folder was not found.");
    throw error;
  }
  if (!(await lstat(root)).isDirectory()) throw new Error("Use a center folder.");
  const reviewPath = join(root, "articles", `${parsed.slot.article}.json`);
  let reviewBefore;
  try {
    reviewBefore = await readFile(reviewPath);
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error(`The center has no article ${parsed.slot.article}.`);
    throw error;
  }
  const opened = await pageUrl(parsed);
  let png;
  try {
    png = await capturePng(opened.url);
  } finally {
    await opened.close();
  }
  const saved = await saveScreenshotSlot({
    filesystem: nodeFilesystem(root),
    article: parsed.slot.article,
    step: parsed.slot.step,
    field: parsed.slot.field,
    alt: parsed.slot.alt,
    bytes: png,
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
    approved: false,
  };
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
  } catch (error) {
    process.stderr.write(`${error?.message || "Screenshot capture failed."}\n`);
    process.exitCode = 1;
  }
}
