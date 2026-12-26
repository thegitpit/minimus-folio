// The demo: fix a mistake, see the change, preview it, review it, download the review file.
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium, expect, firefox, webkit } from "@playwright/test";
import { PRACTICE_MISTAKE, guides } from "./guides.js";

const SITE = "https://minimus.digital/folio/";
const root = resolve(process.env.DEMO_ROOT || "dist-demo");
const shots = resolve(".artifacts/demo-path");
// A CI runner has no graphics card. WebKit then spends seconds compiling shaders before it paints a new
// kind of surface, and a click waits for that paint. Drawing on the CPU skips most of the compiling.
const launch = (engine) => engine.launch({ env: { ...process.env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" } });
const { createDemoServer } = await import(pathToFileURL(resolve(root, "serve.mjs")).href);
const sizes = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

test("The practice mistake is in the opening sentence and nowhere else", () => {
  assert.ok(guides[0].lead.split(". ")[0].includes(PRACTICE_MISTAKE));
  assert.ok(guides[0].sections.every(([, text]) => !text.includes(PRACTICE_MISTAKE)));
});

describe("Demo path", { concurrency: 3 }, () => {
  const server = createDemoServer();
  let origin;
  before(async () => {
    await mkdir(shots, { recursive: true });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    origin = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    // CI installs every browser. A checkout without one reports a skip, not a pass.
    test(name, async (t) => {
      const browser = await launch(engine).catch((error) => {
        if (process.env.CI || !error.message.includes("Executable doesn't exist")) throw error;
        return null;
      });
      if (!browser) return t.skip(`run: pnpm exec playwright install ${name}`);
      t.after(() => browser.close());
      for (const [size, options] of Object.entries(sizes)) {
        await t.test(size, async () => {
          const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true, ...options });
          const problems = [];
          context.on("page", (page) => {
            page.on("pageerror", (error) => problems.push(error.message));
            page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
          });
          context.on("request", (request) => {
            if (/^https?:/u.test(request.url()) && !request.url().startsWith(origin)) problems.push(request.url());
          });
          const page = await context.newPage();
          page.setDefaultTimeout(8000);
          const path = page.locator("[data-demo-path]");
          const next = path.locator("[data-demo-path-next]");
          const editor = page.locator("[data-writer-editor] .ProseMirror");
          const drawer = page.locator("[data-drawer]");
          const shot = (step) => page.screenshot({ path: resolve(shots, `${name}-${size}-${step}.png`) });

          await page.goto(origin);
          await expect(path).toContainText("Step 1 of 5");
          await expect(editor).toContainText(PRACTICE_MISTAKE);
          await expect(next).toBeInViewport();
          await shot("1-fix");

          await next.click();
          await expect.poll(() => page.evaluate(() => getSelection().toString())).toBe(PRACTICE_MISTAKE);
          await page.keyboard.type("as you type");
          await expect(path).toContainText("Step 2 of 5");
          await expect(editor.locator(":scope > p").first()).toContainText("Folio saves your draft as you type.");
          await shot("2-compare");

          await next.click();
          await expect(drawer.locator(".revision-compare__status")).toContainText("1 change since the starting guide");
          await expect(drawer.locator(".revision-change--changed")).toContainText("as you type");
          await expect(drawer.locator(".revision-change--changed")).toBeInViewport();
          await shot("2-compared");
          await drawer.locator('[data-action="close-drawer"]:visible').first().click();

          await expect(path).toContainText("Step 3 of 5");
          await next.focus();
          await page.keyboard.press("Enter");
          const corrected = page.locator("[data-article-canvas]").getByText("Folio saves your draft as you type.");
          await expect(corrected).toBeInViewport();
          await shot("3-preview");

          await expect(path).toContainText("Step 4 of 5");
          await expect(page.locator("[data-mapping-receipt]")).toBeHidden();
          await expect(next).toBeFocused();
          await next.click();
          const review = page.locator("[data-review-dialog]");
          await expect(review).toBeVisible();
          await expect(review).toContainText("Download review file");
          await shot("4-review");
          await review.getByRole("button", { name: "Keep editing" }).click();

          await expect(path).toContainText("Step 5 of 5");
          await expect(path.getByRole("link", { name: "See a published example" })).toBeVisible();
          const [download] = await Promise.all([
            page.waitForEvent("download"),
            next.click(),
          ]);
          assert.match(download.suggestedFilename(), /\.html$/u);
          await expect(path).toContainText("That is Folio, made by Chris Iacofano.");
          await expect(path.getByRole("link", { name: "Back to minimus.digital" })).toHaveAttribute("href", SITE);
          await shot("5-done");

          const [help] = await Promise.all([
            context.waitForEvent("page"),
            path.getByRole("link", { name: "See a published example" }).click(),
          ]);
          await expect(help).toHaveURL(`${origin}/help/save-a-draft/`);
          await expect(help.locator("h1").first()).toBeVisible();
          await expect(help.locator('input[type="search"]')).toBeVisible();
          await help.screenshot({ path: resolve(shots, `${name}-${size}-4-help.png`) });
          await help.close();

          // The correction and the finished steps survive a reload. Start over brings the mistake back.
          await page.reload();
          await expect(path).toContainText("That is Folio, made by Chris Iacofano.");
          await expect(editor).not.toContainText(PRACTICE_MISTAKE);
          page.once("dialog", (dialog) => dialog.accept());
          await path.getByRole("button", { name: "Start over" }).click();
          await expect(path).toContainText("Step 1 of 5");
          await next.click();
          await expect(editor).toBeVisible();
          await expect(editor).toContainText(PRACTICE_MISTAKE);

          await path.getByRole("button", { name: "Close the demo steps" }).click();
          await expect(path).toBeHidden();
          await page.reload();
          await expect(editor).toContainText(PRACTICE_MISTAKE);
          await expect(path).toBeHidden();
          assert.deepEqual(problems, []);
          await context.close();
        });
      }
    });
  }
});

// What the last button promises: a visitor's own article can be finished, downloaded, and found again.
describe("Your own article", { concurrency: 3 }, () => {
  const server = createDemoServer();
  const hosted = "https://folio.example";
  let origin;
  before(async () => {
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    origin = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    test(name, async (t) => {
      const browser = await launch(engine).catch((error) => {
        if (process.env.CI || !error.message.includes("Executable doesn't exist")) throw error;
        return null;
      });
      if (!browser) return t.skip(`run: pnpm exec playwright install ${name}`);
      t.after(() => browser.close());
      const context = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true });
      // The hosted demo has its own address. Serve the same files there.
      await context.route(`${hosted}/**`, async (route) => {
        const { pathname, search } = new URL(route.request().url());
        await route.fulfill({ response: await route.fetch({ url: origin + pathname + search }) });
      });
      const page = await context.newPage();
      const problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.setDefaultTimeout(8000);
      const title = page.locator("[data-writer-title]");
      const editor = page.locator("[data-writer-editor] .ProseMirror");
      const saved = page.locator("[data-save-state]").first();
      const review = page.locator("[data-review-dialog]");
      const drawer = page.locator("[data-drawer]");
      const open = async (address) => {
        await page.goto(address);
        await expect(editor).toBeVisible();
      };
      // The blur behind a dialog is the slowest of those shaders, and WebKit starts over for each new address.
      // Draw it once there, so the first click inside a dialog does not have to wait for it.
      const drawBlur = () => page.evaluate(async () => {
        const dialog = document.querySelector("[data-articles-dialog]");
        dialog.showModal();
        for (let frame = 0; frame < 2; frame += 1) await new Promise(requestAnimationFrame);
        dialog.close();
      });
      const choose = async (action) => {
        await page.locator('[data-action="articles"]:visible').click();
        await page.locator(`[data-action="${action}"]:visible`).click();
      };
      const finish = async () => {
        await expect(saved).toHaveText("Saved in this browser");
        await page.locator('[data-surface="review"]:visible').click();
        await expect(review).toBeVisible();
        const file = review.locator("[data-review-bundle-download]");
        await expect(file).toBeEnabled();
        const [download] = await Promise.all([page.waitForEvent("download"), file.click()]);
        assert.match(download.suggestedFilename(), /\.html$/u);
        await review.locator('[data-action="mark-ready"]').click();
        await expect(page.locator("[data-review-ready-mark]")).toHaveAttribute("data-state", "ready");
      };

      await open(hosted);
      await drawBlur();
      await page.evaluate(() => localStorage.setItem("folio.demo.guides.demo-path.v1",
        JSON.stringify({ compared: true, previewed: true, reviewed: true, downloaded: true })));
      await page.reload();
      const next = page.locator("[data-demo-path-next]");
      await next.click();
      await expect.poll(() => page.evaluate(() => getSelection().toString())).toBe(PRACTICE_MISTAKE);
      await page.keyboard.type("as you type");
      await expect(next).toHaveText("Write my own article");
      await next.click();
      await expect(page).toHaveURL(/draft=draft-/u);
      await expect(page.locator("[data-started-by]")).toBeHidden();

      // An empty draft is not worth reopening.
      await open(hosted);
      await expect(title).toHaveText("Create and save your first draft");
      await choose("new-custom-draft");
      await title.fill("Change your billing email");
      await editor.click();
      await page.keyboard.type("Open Settings and choose Billing. Type the new address and save.");
      await finish();

      // A plain visit comes back to the article, and the guide is still one click away.
      await open(hosted);
      await expect(title).toHaveText("Change your billing email");
      await expect(editor).toContainText("choose Billing");
      await expect(page.locator("[data-toast]")).toContainText('Reopened "Change your billing email".');
      await open(`${hosted}/?draft=existing`);
      await expect(title).toHaveText("Create and save your first draft");

      await open(hosted);
      await choose("duplicate-current-draft");
      await expect(title).toHaveText("Change your billing email (copy)");
      await finish();

      await choose("new-support-draft");
      await title.fill("The invoice went to the wrong address");
      for (const section of ["Issue", "Resolution"]) {
        await editor.locator(`h2:text-is("${section}") + p`).click();
        await page.keyboard.type(`${section} text for this article.`);
      }
      await finish();

      // On a phone, the line about being ready keeps clear of the save time.
      const wide = page.viewportSize();
      await page.setViewportSize({ width: 360, height: 780 });
      const time = await page.locator(".save-clock__last").boundingBox();
      const ready = await page.locator("[data-review-ready-mark]").boundingBox();
      assert.ok(ready.y >= time.y + time.height, "The ready line overlaps the save time");
      await page.setViewportSize(wide);

      // Protected content from somewhere else still needs its original.
      await page.locator('[data-action="articles"]:visible').click();
      await page.locator("[data-import-draft-input]").setInputFiles({
        name: "storyblok-story.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify({ story: { name: "Imported story", content: {
          _uid: "page-1", component: "kb_article", title: "Imported story",
          body: [
            { _uid: "h-1", component: "heading_block", text: "Overview", level: 2 },
            { _uid: "custom-99", component: "promo_banner", badge: "New" },
          ],
        } } })),
      });
      await expect(title).toHaveText("Imported story");
      await expect(saved).toHaveText("Saved in this browser");
      const blocked = async () => {
        await page.locator('[data-surface="review"]:visible').click();
        await expect(review.locator("[data-review-bundle-download]")).toBeDisabled();
        await review.locator('[data-action="issues"]').click();
        await expect(drawer).toContainText("Protected integrity unchecked");
        await drawer.locator('[data-action="close-drawer"]:visible').first().click();
      };
      await blocked();

      // A copy on this computer still asks who is starting, for people who share a center.
      await open(origin);
      await drawBlur();
      await choose("new-custom-draft");
      await expect(page.locator("[data-started-by]")).toBeVisible();

      // WebKit drops a click when the pressed label is replaced before the release.
      // The check that follows an edit updates Review, and leaving the title updates Preview.
      const button = page.locator('[data-surface="review"]:visible');
      await button.hover();
      await page.mouse.down();
      const checked = button.evaluate((node) => new Promise((done) => {
        new MutationObserver(() => done()).observe(node, { attributeFilter: ["title"] });
      }));
      await title.fill("Reset your password");
      await checked;
      await page.mouse.up();
      await expect(review).toBeVisible();
      await review.getByRole("button", { name: "Keep editing" }).click();
      await title.fill("Reset a password");
      await page.locator("[data-preview-action-label]").click();
      await expect(page.locator('[data-surface="preview"]')).toHaveAttribute("aria-pressed", "true");
      assert.deepEqual(problems, []);
    });
  }
});
