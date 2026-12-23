// The two-minute demo: fix a mistake, see the change, preview it, open the finished help center.
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium, expect, firefox, webkit } from "@playwright/test";
import { PRACTICE_MISTAKE, guides } from "./guides.js";

const root = resolve(process.env.DEMO_ROOT || "dist-demo");
const shots = resolve(".artifacts/demo-path");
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
      const browser = await engine.launch().catch((error) => {
        if (process.env.CI || !error.message.includes("Executable doesn't exist")) throw error;
        return null;
      });
      if (!browser) return t.skip(`run: pnpm exec playwright install ${name}`);
      t.after(() => browser.close());
      for (const [size, options] of Object.entries(sizes)) {
        await t.test(size, async () => {
          const context = await browser.newContext({ serviceWorkers: "block", ...options });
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
          await expect(path).toContainText("Step 1 of 4");
          await expect(editor).toContainText(PRACTICE_MISTAKE);
          await expect(next).toBeInViewport();
          await shot("1-fix");

          await next.click();
          await expect.poll(() => page.evaluate(() => getSelection().toString())).toBe(PRACTICE_MISTAKE);
          await page.keyboard.type("as you type");
          await expect(path).toContainText("Step 2 of 4");
          await expect(editor.locator(":scope > p").first()).toContainText("Folio saves your draft as you type.");
          await shot("2-compare");

          await next.click();
          await expect(drawer.locator(".revision-compare__status")).toContainText("1 change since the starting guide");
          await expect(drawer.locator(".revision-change--changed")).toContainText("as you type");
          await expect(drawer.locator(".revision-change--changed")).toBeInViewport();
          await shot("2-compared");
          await drawer.locator('[data-action="close-drawer"]:visible').first().click();

          await expect(path).toContainText("Step 3 of 4");
          await next.click();
          const corrected = page.locator("[data-article-canvas]").getByText("Folio saves your draft as you type.");
          await expect(corrected).toBeInViewport();
          await shot("3-preview");

          await expect(path).toContainText("Step 4 of 4");
          await expect(page.locator("[data-mapping-receipt]")).toBeHidden();
          const [help] = await Promise.all([
            context.waitForEvent("page"),
            path.getByRole("link", { name: "Open the help center" }).click(),
          ]);
          await expect(help).toHaveURL(`${origin}/help/save-a-draft/`);
          await expect(help.locator("h1").first()).toBeVisible();
          await expect(help.locator('input[type="search"]')).toBeVisible();
          await help.screenshot({ path: resolve(shots, `${name}-${size}-4-help.png`) });
          await help.close();
          await expect(path).toContainText("That is Folio.");
          await shot("5-done");

          // The correction survives a reload, and Start over brings the mistake back.
          await page.reload();
          await expect(path).toContainText("Step 2 of 4");
          await expect(editor).not.toContainText(PRACTICE_MISTAKE);
          await next.click();
          await drawer.locator('[data-action="close-drawer"]:visible').first().click();
          await next.click();
          const [again] = await Promise.all([context.waitForEvent("page"), path.getByRole("link").click()]);
          await again.close();
          page.once("dialog", (dialog) => dialog.accept());
          await path.getByRole("button", { name: "Start over" }).click();
          await expect(path).toContainText("Step 1 of 4");
          await next.click();
          await expect(editor).toBeVisible();
          await expect(editor).toContainText(PRACTICE_MISTAKE);

          await path.getByRole("button", { name: "Close the demo steps" }).click();
          await expect(path).toBeHidden();
          assert.deepEqual(problems, []);
          await context.close();
        });
      }
    });
  }
});
