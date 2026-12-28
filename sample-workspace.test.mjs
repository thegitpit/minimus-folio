import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect, webkit } from "@playwright/test";
import { createDemoServer } from "./dist-demo/serve.mjs";

test("The sample workspace is opt-in and keeps edits out of real drafts and reader copies", async (t) => {
  assert.doesNotMatch(await readFile("dist-demo/app.js", "utf8"), /Reset all five guides/);
  execFileSync(process.execPath, ["build.mjs", "--sample-workspace"]);
  const server = createDemoServer({ packageRoot: resolve("dist-sample") });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  for (const [engine, width] of [[chromium, 1440], [webkit, 390]]) {
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) errors.push(request.url());
    });
    await page.addInitScript(() => {
      localStorage.setItem("existing", "untouched");
      sessionStorage.setItem("existing", "untouched");
    });
    await page.goto(origin + "/?workspace=sample");
    const row = (id) => page.locator('[data-guide="' + id + '"]');
    const nav = (view) => page.locator('nav [data-view="' + view + '"]').click();
    const body = page.locator('[contenteditable="true"]:visible');
    await expect(page.locator("[data-guide]")).toHaveCount(5);
    await expect(row("invite")).toContainText("Needs checking");
    await expect(row("export")).toContainText("Untracked");
    await row("restore").click();
    await expect(page.locator("[data-detail]")).toContainText("Reader copy · Outdated");
    await nav("writer");
    await expect(body).toContainText("30 days");
    await nav("reader");
    await expect(page.locator("[data-detail]")).toContainText("14 days");
    await row("share").click();
    await nav("writer");
    await body.fill("A share link stops working after 4 hours.");
    await expect(row("share")).toContainText("Current");
    await expect(row("share")).toContainText("Needs approval");
    await expect(row("limits")).toContainText("Outdated");
    await row("limits").click();
    await row("share").click();
    await expect(body).toContainText("4 hours");
    await nav("reader");
    await expect(page.locator("[data-detail]")).toContainText("6 hours");
    await nav("writer");
    await page.locator('[data-command="undo"]').click();
    await expect(body).toContainText("6 hours");
    await body.fill("A temporary draft.");
    await page.locator("[data-reset]").click();
    await page.locator("dialog [value=cancel]").click();
    await expect(body).toContainText("temporary draft");
    await page.locator("[data-reset]").click();
    await page.locator("dialog [value=reset]").click();
    await expect(row("share")).toContainText("Outdated");
    await nav("writer");
    await expect(body).toContainText("6 hours");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await page.evaluate(() => [localStorage, sessionStorage].every(
      (storage) => storage.length === 1 && storage.getItem("existing") === "untouched",
    )));
    assert.deepEqual(errors, []);
    await page.close();
  }
});
