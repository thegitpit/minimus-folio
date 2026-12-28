import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium, expect, webkit } from "@playwright/test";
import { openCenterFolder } from "./center-folder.js";
import { sampleCenter, sampleDocument } from "./ui/sample-center.js";
import { createSamplePublication } from "./ui/sample-publication.js";
import { createSampleReview } from "./ui/sample-review.js";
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
    await expect(row("export")).toContainText("Not yet tracked");
    const filter = (name) => page.locator('[data-filter="' + name + '"]');
    const detail = page.locator("[data-detail]");
    const facts = page.locator("[data-facts]");
    const dialog = page.locator("[data-fact-dialog]");
    const save = () => dialog.locator("[type=submit]").click();
    const start = page.locator("[data-start]");
    // WebKit follows the host preference for tabbing to links.
    if (engine === webkit) await page.locator(".sample-skip").focus();
    else await page.keyboard.press("Tab");
    await expect(page.locator(".sample-skip")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
    await start.press("Enter");
    await expect(page.locator("[data-intro]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(start).toBeFocused();
    await start.press("Enter");
    await page.locator("[data-example]").press("Enter");
    await expect(page.locator("[data-title]")).toBeFocused();
    await expect(row("restore")).toHaveAttribute("aria-pressed", "true");
    await expect(detail.locator("del")).toHaveText("14");
    await expect(detail.locator("ins")).toHaveText("30");
    if (width <= 800) {
      await page.locator("[data-back]").press("Enter");
      await expect(row("restore")).toBeFocused();
    }
    await expect(page.locator("[data-coverage]")).toContainText("4 of 5");
    await expect(filter("outdated").locator("strong")).toHaveText("2");
    await expect(filter("current").locator("strong")).toHaveText("1");
    const decision = page.locator("[data-decision]");
    const button = (container, name) => container.getByRole("button", { name }).click();
    const publish = page.locator("[data-publish]");
    const publication = page.locator("[data-publication-dialog]");
    const impact = page.locator("[data-impact]");
    const breakdown = page.locator("[data-breakdown]");
    const reviewReaders = page.getByRole("button", { name: "Review outdated guides" });
    await expect(impact).toHaveText("3 published guides are out of date");
    await expect(breakdown).toHaveText("2 drafts need work · 1 needs approval");
    await reviewReaders.click();
    await expect(page.locator("[data-guide]:visible")).toHaveCount(3);
    await expect(row("restore")).toContainText("Reader · Outdated");
    await expect(row("restore")).toContainText("Writer · Needs approval");
    await expect(detail.locator("del")).toHaveText("6");
    await expect(detail.locator("ins")).toHaveText("4");
    await detail.getByText("Next outdated guide", { exact: false }).click();
    await expect(row("limits")).toHaveAttribute("aria-pressed", "true");
    await detail.getByText("Next outdated guide", { exact: false }).click();
    await expect(row("restore")).toHaveAttribute("aria-pressed", "true");
    await filter("approval").click();
    await expect(page.locator("[data-guide]:visible")).toHaveCount(1);
    await expect(detail.locator("del")).toHaveText("14");
    await expect(detail.locator("ins")).toHaveText("30");
    await filter("needs-checking").click();
    await expect(detail).toContainText("Check the meaning");
    await expect(detail.locator("del")).toHaveCount(0);
    await filter("facts").click();
    await facts.getByText("Edit fact").first().click();
    await dialog.locator("textarea").fill("A share link stops working after 6 hours.");
    await save();
    await expect(page.locator("[data-notice]")).toBeFocused();
    await expect(filter("outdated")).toBeDisabled();
    await expect(filter("current").locator("strong")).toHaveText("3");
    await facts.getByText("Account limits · Matches tracked facts").click();
    await expect(row("limits")).toHaveAttribute("aria-pressed", "true");
    await filter("untracked").click();
    await detail.getByText("Track a fact", { exact: false }).click();
    await dialog.locator("[name=title]").fill("<b>File format</b>");
    await dialog.locator("textarea").fill("Reports download as CSV files.");
    await dialog.locator("[value=export]").uncheck();
    await save();
    await expect(dialog.locator("[role=alert]")).toContainText("at least one guide");
    await dialog.locator("[value=export]").check();
    await save();
    await expect(page.locator("[data-coverage]")).toContainText("5 of 5");
    await expect(detail.locator("small")).toHaveText("<b>File format</b>");
    await expect(row("export")).toContainText("Matches tracked facts");
    await filter("facts").click();
    await facts.getByText("Stop tracking").last().click();
    await page.locator("[data-stop]").click();
    await expect(page.locator("[data-coverage]")).toContainText("4 of 5");
    // Changing the share limit back to six hours left only Restore out of date.
    await reviewReaders.click();
    await button(detail, "Review changes");
    await button(decision, "Approve and finish");
    await expect(impact).toHaveText("1 published guide is out of date");
    await expect(breakdown).toHaveText("1 ready to publish");
    await publish.click();
    await button(publication, "Publish sample");
    await expect(detail).toContainText("30 days");
    await nav("health");
    await expect(impact).toContainText("No published guides flagged as outdated");
    await expect(breakdown).toContainText("1 reader copy needs checking");
    await expect(reviewReaders).toBeHidden();
    await nav("reader");
    await page.locator("[data-rollback]").click();
    await button(publication, "Restore reader copies");
    await expect(detail).toContainText("14 days");
    await nav("health");
    await expect(impact).toHaveText("1 published guide is out of date");
    await page.locator("[data-reset]").click();
    await page.locator("dialog [value=reset]").click();
    await expect(filter("outdated").locator("strong")).toHaveText("2");
    await row("restore").click();
    await expect(page.locator("[data-detail]")).toContainText("Reader copy · Outdated");
    await nav("writer");
    await expect(body).toContainText("30 days");
    await nav("reader");
    await expect(page.locator("[data-detail]")).toContainText("14 days");
    await row("share").click();
    await nav("health");
    const panel = page.locator("[data-writer-health]");
    const toggle = page.locator("[data-panel-toggle]");
    const apply = panel.getByRole("button", { name: "Apply correction" });
    const undo = () => page.locator('[data-command="undo"]').click();
    const summary = page.locator("[data-review-summary]");
    const reset = async () => {
      await page.locator("[data-reset]").click();
      await page.locator("dialog [value=reset]").click();
      await expect(filter("ready").locator("strong")).toHaveText("0");
      await expect(filter("later").locator("strong")).toHaveText("0");
    };
    // Draft-only filtering retains a two-guide run independent of the reader queue.
    await filter("outdated").click();
    await expect(page.locator("[data-guide]:visible")).toHaveCount(2);
    await button(detail, "Open in Writer");
    if (width < 720) {
      await toggle.press("Enter");
      await expect(panel).toBeFocused();
      await page.locator("[data-resume]").press("Enter");
      await expect(body).toBeFocused();
    }
    await expect(row("restore").locator("span")).toBeVisible();
    await expect(panel.getByText("Review changes")).toHaveCount(0);
    await apply.click();
    await button(panel, "Review changes");
    await expect(decision).toContainText("Check the whole guide before approving");
    await expect(decision.locator("del")).toHaveText("6");
    await expect(decision.locator("ins")).toHaveText("4");
    await button(decision, "Cancel");
    await expect(row("share")).toContainText("Needs approval");
    await button(panel, "Review changes");
    await button(decision, "Approve and review next");
    await expect(row("share")).toContainText("Ready to publish");
    await expect(row("limits")).toHaveAttribute("aria-pressed", "true");
    await apply.click();
    await button(panel, "Review changes");
    await button(decision, "Approve and finish");
    await expect(summary).toContainText("Share a project, Account limits");
    await expect(filter("ready").locator("strong")).toHaveText("2");
    await nav("reader");
    await expect(detail).toContainText("6 hours");
    await expect(detail).not.toContainText("4 hours");
    await button(detail, "Compare draft");
    await expect(detail.locator("article").last()).toContainText("4 hours");
    await expect(detail.locator("article").first()).toContainText("6 hours");
    await nav("health");
    await publish.click();
    await expect(publication.locator(".publication-change")).toHaveCount(2);
    await expect(publication).not.toContainText("Restore a project");
    await button(publication, "Cancel");
    await expect(filter("ready").locator("strong")).toHaveText("2");
    await publish.click();
    await button(publication, "Publish sample");
    await expect(detail).toContainText("4 hours");
    await expect(detail).not.toContainText("6 hours");
    await expect(row("share")).toContainText("Matches tracked facts");
    await button(detail, "Compare previous");
    await expect(detail.locator("article").first()).toContainText("6 hours");
    await expect(detail.locator("article").last()).toContainText("4 hours");
    await row("restore").click();
    await expect(detail).toContainText("14 days");
    await expect(detail).not.toContainText("30 days");
    await expect(detail.locator("[data-copy=previous]")).toHaveCount(0);
    if (engine === chromium) {
      const dir = await mkdtemp(resolve(tmpdir(), "folio-sample-site-"));
      t.after(() => rm(dir, { recursive: true, force: true }));
      const downloaded = page.waitForEvent("download");
      await page.locator("[data-download]").click();
      const archive = await downloaded;
      await archive.saveAs(resolve(dir, "reader.zip"));
      execFileSync("unzip", ["-q", "reader.zip"], { cwd: dir });
      const folder = resolve(dir, "sample-readers");
      const files = await Promise.all(["catalog.json", ...sampleCenter().articles.map(({ id }) => "articles/" + id + ".json")]
        .map(async (path) => ({ path, bytes: await readFile(resolve(folder, path)) })));
      const reopened = await openCenterFolder({ files });
      assert.equal(reopened.ok, true);
      assert.deepEqual(reopened.skipped, []);
      assert.equal(reopened.articles.length, 5);
      execFileSync(process.execPath, ["scripts/publish-center.mjs", "--center", resolve(dir, "sample-readers"),
        "--out", resolve(dir, "site")]);
      const html = (name) => readFile(resolve(dir, "site", name, "index.html"), "utf8");
      for (const name of ["share", "limits"]) {
        assert.match(await html(name), /4 hours/);
        assert.doesNotMatch(await html(name), /6 hours/);
      }
      assert.match(await html("restore"), /14 days/);
      assert.doesNotMatch(await html("restore"), /30 days/);
      assert.match(await html("invite"), /one week/);
      assert.match(await html("export"), /CSV/);
    }
    await nav("health");
    await expect(filter("ready")).toBeDisabled();
    await expect(impact).toHaveText("1 published guide is out of date");
    await expect(breakdown).toHaveText("1 needs approval");
    await nav("reader");
    await page.locator("[data-rollback]").click();
    await button(publication, "Restore reader copies");
    await expect(detail).toContainText("6 hours");
    await expect(page.locator("[data-rollback]")).toBeHidden();
    await nav("health");
    await expect(filter("ready").locator("strong")).toHaveText("2");
    await row("limits").click();
    await nav("writer");
    await undo();
    await expect(row("limits")).toContainText("Outdated");
    await page.locator('[data-command="redo"]').click();
    await expect(row("limits")).toContainText("Needs approval");
    await nav("health");
    await filter("ready").click();
    await expect(row("share")).toBeVisible();
    await button(detail, "Edit fact");
    await dialog.locator("textarea").fill("A share link stops working after 3 hours.");
    await save();
    await expect(filter("ready")).toBeDisabled();
    await page.locator("[data-history]").click();
    await expect(decision).toContainText("linked facts changed");
    await expect(decision).toContainText("draft changed");
    await button(decision, "Close");
    await reset();
    await reviewReaders.click();
    await button(detail, "Save for later");
    await expect(row("limits")).toHaveAttribute("aria-pressed", "true");
    if (width < 720) await toggle.click();
    await apply.click();
    await button(panel, "Review changes");
    await button(decision, "Approve and review next");
    await expect(row("restore")).toHaveAttribute("aria-pressed", "true");
    await expect(detail).toContainText("Reader copy · Outdated");
    await button(detail, "Review changes");
    await button(decision, "Approve and finish");
    await expect(summary).toContainText("Saved for later · Share a project");
    await expect(breakdown).toHaveText("1 draft needs work · 2 ready to publish");
    await button(summary, "Dismiss");
    await expect(reviewReaders).toBeFocused();
    await nav("reader");
    await expect(row("restore")).toContainText("Writer · Ready to publish");
    await expect(row("restore")).toContainText("Reader · Outdated");
    await expect(detail).toContainText("14 days");
    await expect(detail).not.toContainText("30 days");
    await nav("health");
    await row("restore").click();
    await button(detail, "Withdraw approval");
    await filter("later").click();
    await expect(row("share")).toHaveAttribute("aria-pressed", "true");
    await button(detail, "Open in Writer");
    await apply.click();
    await nav("health");
    await expect(filter("later")).toBeDisabled();
    await filter("ready").click();
    await button(detail, "Withdraw approval");
    await expect(filter("ready")).toBeDisabled();
    await filter("needs-checking").click();
    await button(detail, "Check equivalent wording");
    await expect(decision.getByRole("radio")).toHaveCount(1);
    await button(decision, "Confirm same meaning");
    await expect(decision.locator("[role=alert]")).toContainText("Select");
    await decision.getByLabel("An invitation lasts one week.").check();
    await button(decision, "Confirm same meaning");
    await expect(row("invite")).toContainText("Matches tracked facts");
    await expect(detail).toContainText("Confirmed");
    await nav("writer");
    for (const [id, text] of [
      ["invite", "Invitations last a fortnight and cannot be resent."],
      ["invite", "Invitations expire after 7 days. They remain valid forever."],
      ["invite", "Invitations expire after 7 days. Invitations last until Friday."],
      ["share", "A share link stops working after 4 hours. Share links never expire."],
    ]) {
      await row(id).click();
      await body.fill(text);
      await expect(row(id)).toContainText("Needs checking");
      await nav("health");
      await expect(detail).toContainText("possible conflict");
      await expect(detail.getByRole("button", { name: /Check equivalent wording|Review changes/ })).toHaveCount(0);
      await expect(publish).toBeHidden();
      await nav("writer");
    }
    await row("invite").click();
    await body.fill("An invitation lasts one week. Pending invitations can be resent once.");
    await nav("health");
    await filter("facts").click();
    await button(facts, "Track a fact");
    await dialog.locator("[name=title]").fill("Resending invitations");
    await dialog.locator("textarea").fill("Pending invitations can be resent once.");
    await dialog.locator("[value=invite]").check();
    await save();
    await filter("all").click();
    await row("invite").click();
    await button(detail, "Check equivalent wording");
    await decision.getByLabel("An invitation lasts one week.").check();
    await button(decision, "Confirm same meaning");
    await button(detail, "Review changes");
    await button(decision, "Approve and finish");
    await publish.click();
    await expect(publication.locator(".publication-change")).toHaveCount(1);
    await expect(publication).toContainText("Invite a teammate");
    await button(publication, "Publish sample");
    await expect(row("invite")).toContainText("Matches tracked facts");
    await row("share").click();
    await expect(detail).toContainText("6 hours");
    await expect(detail).not.toContainText("never expire");
    await reset();
    await page.locator("[data-history]").click();
    await expect(decision).toContainText("No decisions");
    await button(decision, "Close");
    await nav("writer");
    const old = "A share link stops working after 6 hours.";
    if (width < 720) await toggle.click();
    await expect(panel).toBeVisible();
    await expect(body.locator(".sample-highlight")).toHaveText(old);
    await panel.locator("summary").click();
    await expect(panel.locator("[data-checks]")).toContainText("Key takeaways");
    await panel.getByText("Find in article").click();
    await expect.poll(() => page.evaluate(() => getSelection().toString())).toBe(old);
    await page.locator('[data-command="toggleBold"]').click();
    await apply.click();
    await expect(body.locator("strong")).toContainText("4 hours");
    await expect(body.locator(".sample-highlight")).toHaveCount(0);
    await expect(row("limits")).toContainText("Outdated");
    await undo();
    await expect(body.locator("strong")).toContainText("6 hours");
    await expect(body.locator(".sample-highlight")).toHaveText(old);
    await page.locator('[data-command="redo"]').click();
    await expect(body.locator("strong")).toContainText("4 hours");
    await nav("reader");
    await expect(detail).toContainText("6 hours");
    await nav("writer");
    await panel.locator("[data-related=limits]").click();
    await expect(body).toContainText(old);
    await body.fill(old + " " + old);
    await expect(panel).toContainText("Multiple matches");
    await expect(apply).toHaveCount(0);
    await body.fill(old.replace("6", "8"));
    await expect(panel).toContainText("Check the wording manually");
    await expect(apply).toHaveCount(0);
    await toggle.click();
    await expect(panel).toBeHidden();
    await toggle.click();
    await row("export").click();
    await page.locator("[data-track]").click();
    await expect(page.locator("[data-writer-message]")).toContainText("Select one sentence");
    const csv = "Reports download as CSV files.";
    await body.getByText(csv, { exact: true }).click({ clickCount: 3 });
    await page.locator("[data-track]").click();
    await expect(dialog.locator("textarea")).toHaveValue(csv);
    await expect(dialog.locator("[value=export]")).toBeChecked();
    await dialog.locator("[name=title]").fill("Report format");
    await save();
    await expect(panel).toContainText("Report format");
    await expect(row("export")).toContainText("Matches tracked facts");
    await panel.getByText("Review in Health", { exact: false }).click();
    await expect(page.locator("[data-coverage]")).toContainText("5 of 5");
    await page.locator("[data-reset]").click();
    await page.locator("dialog [value=reset]").click();
    await expect(row("export")).toContainText("Not yet tracked");
    await nav("writer");
    await body.fill("A share link stops working after 4 hours.");
    await expect(row("share")).toContainText("Matches tracked facts");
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
    // Use the ordinary Writer in this same browser profile, including its real autosave.
    await page.goto(origin);
    const privateText = "Ordinary Writer draft outside the sample.";
    await body.fill(privateText);
    const saved = () => page.evaluate(() => JSON.stringify(localStorage));
    await expect.poll(saved).toContain(privateText);
    await page.goto(origin + "/?workspace=sample");
    const before = await saved();
    await nav("writer");
    await expect(body).not.toContainText(privateText);
    await body.fill("Discard this sample edit.");
    await reset();
    await expect(page.locator("h1")).toBeFocused();
    assert.equal(await saved(), before);
    await page.getByRole("link", { name: "Exit sample and open Folio" }).click();
    await expect(body).toContainText(privateText);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("Sample decisions stay bound to the reviewed guide and its linked facts", () => {
  const { articles, entries } = sampleCenter();
  const review = createSampleReview(entries);
  const [share, , restore] = articles;
  const inspect = () => review.inspect(restore, sampleDocument(restore, restore.draftFact), false);
  const before = inspect();
  assert.equal(review.decide(restore, before, "approve"), true);
  entries[0].statement = "A share link stops working after 3 hours.";
  assert.equal(inspect().publication, "ready-to-publish");
  review.edited(share);
  assert.equal(inspect().publication, "ready-to-publish");
  review.edited(restore);
  assert.equal(review.decide(restore, before, "approve"), false);
  const updated = inspect();
  assert.equal(updated.publication, "needs-approval");
  entries[1].statement = "Deleted projects stay in the trash for 45 days.";
  assert.equal(review.decide(restore, updated, "approve"), false);
  const stale = inspect();
  assert.equal(stale.publication, "draft");
  assert.equal(review.decide(restore, stale, "approve"), false);
});

test("Sample publication rejects stale batches and rolls back only the latest reader set", () => {
  const { articles } = sampleCenter();
  const [share, limits] = articles;
  const drafts = new Map(articles.map((guide) => [guide, sampleDocument(guide, "A revised sentence.")]));
  const states = new Map([share, limits].map((guide) => [guide, {
    publication: "ready-to-publish", draft: { accuracy: "current" }, revision: 2,
  }]));
  const site = createSamplePublication({ articles, draftFor: (guide) => drafts.get(guide),
    health: (guide) => states.get(guide) ?? { publication: "published" } });
  const proposal = site.plan();
  states.get(limits).revision++;
  assert.equal(site.publish(proposal), false);
  assert.deepEqual(site.readerFor(share), sampleDocument(share));
  const stale = site.plan();
  drafts.get(limits).content[0].content[0].marks = [{ type: "bold" }];
  assert.equal(site.publish(stale), false);
  assert.equal(site.publish(site.plan()), true);
  const firstVersion = site.version();
  states.delete(limits);
  const original = structuredClone(drafts.get(share));
  drafts.get(share).content[0].content[0].text = "Second publication";
  assert.deepEqual(site.readerFor(share), original);
  assert.equal(site.publish(site.plan()), true);
  assert.equal(site.rollback(firstVersion), false);
  assert.equal(site.rollback(site.version()), true);
  assert.deepEqual(site.readerFor(share), original);
  assert.equal(site.rollback(site.version()), false);
  assert.equal(drafts.get(share).content[0].content[0].text, "Second publication");
  site.reset();
  assert.deepEqual(site.readerFor(share), sampleDocument(share));
});

test("Conflicting or unrelated passages cannot qualify a draft for publication", () => {
  const { articles, entries } = sampleCenter();
  const [share, , , invite] = articles;
  for (const [guide, text] of [
    [invite, "Invitations last a fortnight and cannot be resent."],
    [invite, "Invitations expire after 7 days. They remain valid forever."],
    [invite, "They never expire. Invitations expire after 7 days."],
    [invite, "Invitations expire after 7 days. Invitations last until Friday."],
    [invite, "Invitations last until Friday. Invitations expire after 7 days."],
    [invite, "An invitation lasts one week. It remains valid indefinitely."],
    [share, "A share link stops working after 4 hours. They remain valid forever."],
    [invite, "Reports are available for one week."],
    [invite, "An invitation lasts one week. They never expire."],
    [invite, "An invitation lasts one week. Invitations are permanent."],
    [invite, "Invitations never expire after 7 days."],
    [invite, "An invitation lasts one week. Invitations expire after 14 days."],
    [share, "A share link stops working after 4 hours. Share links never expire."],
    [share, "A share link stops working after 4 hours. A share link lasts eight hours."],
  ]) {
    const review = createSampleReview(entries);
    const id = entries.find((entry) => entry.articles.includes(guide.id)).id;
    const draftFor = () => sampleDocument(guide, text);
    const health = () => review.inspect(guide, draftFor(), false);
    const site = createSamplePublication({ articles: [guide], draftFor, health });
    assert.equal(health().draft.accuracy, "needs-checking", text);
    for (const passage of [text, "An invitation lasts one week.", guide.question]) {
      assert.equal(review.decide(guide, health(), "confirm", { id, text: passage }), false, text);
    }
    assert.equal(health().reviewable, false);
    assert.equal(review.decide(guide, health(), "approve"), false);
    assert.equal(site.plan().changes.length, 0);
    assert.equal(site.publish(site.plan()), false);
    assert.deepEqual(site.readerFor(guide), sampleDocument(guide));
  }
});

test("Only matching body evidence survives through review, approval and publication", () => {
  const { articles, entries } = sampleCenter();
  const guide = articles.find((article) => article.id === "invite");
  const review = createSampleReview(entries);
  const evidence = { id: "invite", text: "An invitation lasts one week." };
  const beforeReset = review.inspect(guide, sampleDocument(guide), true);
  review.reset();
  assert.equal(review.decide(guide, beforeReset, "confirm", evidence), false);
  const draft = sampleDocument(guide);
  draft.content[1].content[0].text = "Invitations last seven days.";
  const health = () => review.inspect(guide, draft, false);
  const site = createSamplePublication({ articles: [guide], draftFor: () => draft, health });
  assert.equal(review.decide(guide, health(), "confirm", { ...evidence, text: draft.content[1].content[0].text }), false);
  assert.equal(review.decide(guide, health(), "confirm", evidence), true);
  assert.equal(review.decide(guide, health(), "approve"), true);
  const plan = site.plan();
  assert.equal(plan.changes.length, 1);
  draft.content[3].content[0].text = "Invitations expire after 7 days.";
  assert.equal(site.publish(plan), false);
  assert.equal(health().publication, "needs-approval");
  assert.equal(health().approvedAt, undefined);
  assert.equal(site.plan().changes.length, 0);
});

test("A deferral expires when the linked fact changes", () => {
  const { articles, entries } = sampleCenter();
  const guide = articles[0];
  const review = createSampleReview(entries);
  const inspect = () => review.inspect(guide, sampleDocument(guide), true);
  assert.equal(review.decide(guide, inspect(), "later"), true);
  assert.equal(inspect().later, true);
  entries[0].statement = "A share link stops working after 3 hours.";
  assert.equal(inspect().later, false);
  assert.match(review.history[0].decision, /linked facts changed/);
});

test("Separate linked facts can share a subject without concealing conflicting lifetimes", () => {
  const { entries, articles } = sampleCenter();
  const guide = articles.find((row) => row.id === "invite");
  const resend = "Pending invitations can be resent once.";
  entries.push({ id: "resend", kind: "step", statement: resend, articles: [guide.id], replaces: [] });
  const review = createSampleReview(entries);
  const draftFor = () => sampleDocument(guide, guide.fact + " " + resend);
  const health = () => review.inspect(guide, draftFor(), false);
  const site = createSamplePublication({ articles: [guide], draftFor, health });
  assert.equal(health().draft.accuracy, "needs-checking");
  assert.equal(review.decide(guide, health(), "confirm", { id: "invite", text: guide.fact }), true);
  assert.equal(health().draft.accuracy, "current");
  assert.equal(review.decide(guide, health(), "approve"), true);
  assert.equal(site.publish(site.plan()), true);
  assert.equal(review.inspect(guide, draftFor(), true, site.readerFor(guide)).readers.accuracy, "current");

  const conflict = "Invitations expire after 14 days.";
  entries.push({ id: "another-limit", kind: "limit", statement: conflict, articles: [guide.id], replaces: [] });
  const changed = review.inspect(guide, sampleDocument(guide, guide.fact + " " + resend + " " + conflict), false);
  assert.equal(changed.draft.accuracy, "needs-checking");
  assert.equal(review.decide(guide, changed, "confirm", { id: "invite", text: guide.fact }), false);
  assert.equal(review.decide(guide, changed, "approve"), false);
});

test("Unrelated numbers and durations do not block a supported lifetime", () => {
  const { articles, entries } = sampleCenter();
  const [share, , , invite] = articles;
  const review = createSampleReview(entries);
  for (const [guide, text] of [
    [invite, "Invitations expire after 7 days. The invitation email is 2 sentences long."],
    [invite, "Invitations expire after 7 days. Reports last 3 days. They remain valid forever."],
    [share, "A share link stops working after 4 hours. You can share 3 projects."],
  ]) {
    const state = review.inspect(guide, sampleDocument(guide, text), false);
    assert.equal(state.reviewable, true, text);
  }
});
