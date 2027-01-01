import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "@playwright/test";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

export const createStagedSiteServer = ({ directory, base, files }) => {
  const allowed = new Set(files);
  const origin = "http://127.0.0.1";
  const mount = new URL(base, origin).pathname;
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, origin);
      if (url.origin !== origin || !url.pathname.startsWith(mount)
          || !["GET", "HEAD"].includes(request.method)) {
        response.writeHead(404).end();
        return;
      }
      const path = decodeURIComponent(url.pathname.slice(mount.length));
      const page = (path.replace(/\/+$/u, "") + "/index.html").replace(/^\//u, "");
      const file = allowed.has(path) ? path : allowed.has(page) ? page : null;
      if (!file) {
        response.writeHead(404).end();
        return;
      }
      if (file === page && !url.pathname.endsWith("/")) {
        response.writeHead(301, { Location: url.pathname + "/" + url.search }).end();
        return;
      }
      const body = await readFile(join(directory, file));
      response.writeHead(200, {
        "Content-Type": TYPES[extname(file)] || "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      }).end(request.method === "HEAD" ? undefined : body);
    } catch {
      response.writeHead(404).end();
    }
  });
};

const pageKey = (path) => {
  try { path = decodeURI(path); } catch { /* Keep the literal path. */ }
  return path.replace(/\/index\.html$/u, "").replace(/\/+$/u, "") || "/";
};

const fragmentId = (hash) => {
  const fragment = hash.slice(1).split(":~:", 1)[0];
  try { return decodeURIComponent(fragment); } catch { return fragment; }
};

// Enough to show that old addresses lead somewhere. They all come from one template.
const MOVED_CHECKED = 5;

export const verifyStagedSite = async ({ directory, base, files, pages, moved = [], searchArticle, header }) => {
  const server = createStagedSiteServer({ directory, base, files });
  const failures = [];
  const fail = (check, page, message) => failures.push({ check, page, message });
  const report = { status: "failed", pages: 0, images: 0, headingLinks: 0, failures };
  let browser;
  try {
    await new Promise((ready, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", ready);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch();
    const context = await browser.newContext({ serviceWorkers: "block" });
    let activePath = base;
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin || ["data:", "blob:"].includes(url.protocol)) return route.continue();
      fail("network", activePath, `Blocked request to ${url.href}.`);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(3000);
    page.setDefaultNavigationTimeout(5000);
    page.on("pageerror", (error) => fail("script", activePath, error.message));

    const renderedPages = new Map();
    for (const expected of pages) {
      activePath = expected.href;
      try {
        const response = await page.goto(origin + expected.href);
        if (!response?.ok()) throw new Error(`Page returned HTTP ${response?.status() ?? "unknown"}.`);
        const actual = await page.evaluate(() => ({
          title: document.querySelector("main h1")?.textContent,
          headings: [...document.querySelectorAll("main :is(h1,h2,h3,h4,h5,h6)[id]")].map((heading) => heading.id),
          links: [...document.querySelectorAll("main a[href]")].map((anchor) => anchor.href),
          images: [...document.querySelectorAll("main img")].map((image) => ({
            source: image.getAttribute("src"),
            loaded: image.complete && image.naturalWidth > 0,
          })),
        }));
        report.pages++;
        if (actual.title !== expected.title) fail("page", activePath, `Expected the heading “${expected.title}”.`);
        const headings = new Set(actual.headings);
        renderedPages.set(pageKey(new URL(expected.href, origin).pathname), { href: expected.href, headings, links: actual.links });
        for (const anchor of expected.anchors || []) {
          if (!headings.has(anchor)) fail("heading", activePath, `Heading #${anchor} did not render.`);
        }
        const expectedImages = expected.images || [];
        for (const source of expectedImages) {
          if (!actual.images.some((image) => image.source === source)) {
            fail("image", activePath, `Expected image ${source} was missing.`);
          }
        }
        for (const { source, loaded } of actual.images) {
          report.images++;
          if (!loaded) fail("image", activePath, `Image ${source} did not load.`);
        }
        if (header) {
          const shown = await page.evaluate(async () => {
            const link = document.querySelector("header a.site-name");
            const logo = link?.querySelector("img.site-logo");
            let decoded = false;
            if (logo) {
              try {
                await logo.decode();
                decoded = logo.naturalWidth > 0 && logo.naturalHeight > 0;
              } catch {
                decoded = false;
              }
            }
            const icon = document.querySelector("link[rel='icon']");
            return {
              href: link?.getAttribute("href") ?? null,
              name: link?.textContent.trim() ?? "",
              logo: logo ? { source: logo.getAttribute("src"), alt: logo.getAttribute("alt"), decoded } : null,
              extra: document.querySelectorAll("img.site-logo").length,
              icon: icon ? { href: icon.getAttribute("href"), type: icon.getAttribute("type") } : null,
              icons: document.querySelectorAll("link[rel='icon']").length,
            };
          });
          if (shown.href !== header.home) fail("header", activePath, `The site name links to ${shown.href}, not ${header.home}.`);
          if (shown.name !== String(header.siteTitle).trim()) fail("header", activePath, `Expected the site name “${header.siteTitle}”.`);
          if (await page.getByRole("link", { name: String(header.siteTitle), exact: true }).and(page.locator("header a.site-name")).count() !== 1) {
            fail("header", activePath, "The home link does not have the site name as its only accessible name.");
          }
          if (header.logo) {
            if (shown.logo?.source !== header.logo || shown.extra !== 1) fail("logo", activePath, `Expected the logo ${header.logo}.`);
            else if (!shown.logo.decoded) fail("logo", activePath, `The logo ${header.logo} did not decode.`);
            else if (shown.logo.alt !== "") fail("logo", activePath, "The logo adds text to the home link.");
            else report.logos = (report.logos || 0) + 1;
          } else if (shown.extra) {
            fail("logo", activePath, "The header shows a logo that was not expected.");
          }
          if (header.icon) {
            if (shown.icon?.href !== header.icon || shown.icons !== 1) fail("icon", activePath, `Expected the icon ${header.icon}.`);
            else if (shown.icon.type !== "image/png") fail("icon", activePath, "The icon link is not a PNG.");
            else {
              const iconUrl = new URL(header.icon, origin + expected.href).href;
              const iconResponse = await page.request.get(iconUrl);
              if (!iconResponse.ok()) fail("icon", activePath, `The icon ${header.icon} did not load.`);
              else {
                const bytes = Buffer.from(await iconResponse.body());
                const png = bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
                const width = png ? bytes.readUInt32BE(16) : 0;
                const height = png ? bytes.readUInt32BE(20) : 0;
                if (!png) fail("icon", activePath, `The icon ${header.icon} is not a PNG.`);
                else if (!width || width !== height) fail("icon", activePath, `The icon ${header.icon} is not square.`);
                else {
                  const decoded = await page.evaluate(async (source) => {
                    const image = new Image();
                    image.src = source;
                    try {
                      await image.decode();
                      return { width: image.naturalWidth, height: image.naturalHeight };
                    } catch {
                      return { width: 0, height: 0 };
                    }
                  }, iconUrl);
                  if (decoded.width !== width || decoded.height !== height) fail("icon", activePath, `The icon ${header.icon} did not decode.`);
                  else report.icons = (report.icons || 0) + 1;
                }
              }
            }
          } else if (header.siteIcon) {
            // This icon belongs to the site around the help center, so its file is not in the staged folder.
            if (shown.icon?.href !== header.siteIcon || shown.icons !== 1) fail("icon", activePath, `Expected the icon ${header.siteIcon}.`);
            else report.icons = (report.icons || 0) + 1;
          } else if (shown.icons) {
            fail("icon", activePath, "The page shows an icon that was not expected.");
          }
          if (header.darkLogo) {
            const darkUrl = new URL(header.darkLogo, origin + expected.href).href;
            const darkResponse = await page.request.get(darkUrl);
            if (!darkResponse.ok()) fail("darkLogo", activePath, `The dark logo ${header.darkLogo} did not load.`);
            else {
              const bytes = Buffer.from(await darkResponse.body());
              const png = bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
              const width = png ? bytes.readUInt32BE(16) : 0;
              const height = png ? bytes.readUInt32BE(20) : 0;
              const decoded = await page.evaluate(async (source) => {
                const image = new Image();
                image.src = source;
                try {
                  await image.decode();
                  return { width: image.naturalWidth, height: image.naturalHeight };
                } catch {
                  return { width: 0, height: 0 };
                }
              }, darkUrl);
              if (!decoded.width || !decoded.height) fail("darkLogo", activePath, `The dark logo ${header.darkLogo} did not decode.`);
              else if (png && (decoded.width !== width || decoded.height !== height)) fail("darkLogo", activePath, `The dark logo ${header.darkLogo} did not decode.`);
              else report.darkLogos = (report.darkLogos || 0) + 1;
            }
          }
        }
      } catch (error) {
        fail("page", activePath, error.message);
      }
    }

    let sampleHeading;
    for (const source of renderedPages.values()) {
      for (const link of source.links) {
        const url = URL.parse(link);
        if (url?.origin !== origin || !url.hash) continue;
        const target = renderedPages.get(pageKey(url.pathname));
        const anchor = fragmentId(url.hash);
        if (!target || !anchor || anchor.toLowerCase() === "top") continue;
        report.headingLinks++;
        if (target.headings.has(anchor)) sampleHeading ||= { url, anchor, source: source.href };
        else fail("heading-link", source.href, `Heading #${anchor} is missing on ${target.href}.`);
      }
    }
    if (sampleHeading) {
      activePath = sampleHeading.url.pathname;
      try {
        await page.goto(sampleHeading.url.href);
        await page.waitForFunction((anchor) => document.querySelector(":target")?.id === anchor, sampleHeading.anchor);
      } catch {
        fail("heading-link", sampleHeading.source, `The browser did not reach #${sampleHeading.anchor} on ${activePath}.`);
      }
    }

    for (const { from, to, title } of moved.slice(0, MOVED_CHECKED)) {
      activePath = from;
      try {
        await page.goto(origin + from);
        await page.waitForURL((url) => pageKey(url.pathname) === pageKey(new URL(to, origin).pathname));
      } catch {
        fail("moved", from, `This old address did not lead to “${title}”.`);
      }
    }

    activePath = base;
    try {
      await page.goto(origin + base);
      await page.locator("[data-center-search]").fill(searchArticle?.title ?? "folio verification query");
      if (!searchArticle) {
        await page.locator("[data-center-search-empty]").waitFor({ state: "visible" });
      } else {
        const expected = { title: searchArticle.title, href: new URL(searchArticle.href, origin).href };
        const result = await page.waitForFunction(({ title, href }) =>
          [...document.querySelectorAll("[data-center-search-results] a")]
            .find((anchor) => anchor.textContent === title && anchor.href === href), expected);
        await result.asElement().click();
        const target = pageKey(new URL(expected.href).pathname);
        if (pageKey(new URL(page.url()).pathname) !== target
            || await page.locator("main h1").textContent() !== expected.title) {
          throw new Error("The search result opened a different page.");
        }
      }
    } catch {
      const target = searchArticle ? `“${searchArticle.title}”` : "the empty results message";
      fail("search", base, `Search did not open the expected result for ${target}.`);
    }
  } catch (error) {
    fail("browser", base, error.message);
  } finally {
    try {
      await browser?.close();
    } finally {
      if (server.listening) await new Promise((done) => server.close(done));
    }
  }
  report.status = failures.length ? "failed" : "passed";
  return report;
};
