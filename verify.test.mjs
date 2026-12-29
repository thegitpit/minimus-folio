import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import { chmod, cp, mkdtemp, mkdir, readFile, readdir, rename, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { hostname, tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import vm from "node:vm";
import { chromium, expect } from "@playwright/test";

const closeListeningServer = (server) => new Promise((resolve) => {
  const timer = setTimeout(resolve, 2000);
  server.close(() => {
    clearTimeout(timer);
    resolve();
  });
});

const closeBrowser = async (browser) => {
  const closed = browser.close();
  const finished = await Promise.race([
    closed.then(() => true, () => false),
    delay(3000).then(() => false),
  ]);
  if (!finished) {
    browser.process()?.kill("SIGKILL");
    await Promise.race([closed.then(() => {}, () => {}), delay(1000)]);
  }
};
import { guides, related, catalog } from "./guides.js";
import { compileRelatedLinkFinder } from "./related-link-finder.js";
import { compileArticlePackage, serializeArticlePackage } from "./article-package.js";
import { compileArticleHealth, FOLIO_ARTICLE_HEALTH_VERSION, EDITORIAL_HEALTH_CHECK_IDS } from "./article-health.js";
import { intakeIdentity, sectionBody, supportDocument } from "./article-profile.js";
import { readConfluenceZip, readOpenApi, readSavedArticleHtml, readDocx, readTicketText, readZip, readZendeskBackup, splitChangelog } from "./scripts/inbox-sources.mjs";
import {
  FOLIO_REVIEW_BUNDLE_VERSION,
  compileLocalReviewData,
  compileReviewBundle,
  hasStartedByNote,
  renderReviewBundle,
  reviewFindingsLabel,
  sectionKindsFromContent,
  startedByNote,
} from "./review-bundle.js";
import { FOLIO_REVISION_COMPARE_VERSION, compileRevisionComparison, revisionHealthSignals, screenshotChangeNote } from "./revision-compare.js";
import { createDraftSummary, DRAFT_SUMMARY_VERSION, isDraftSummary } from "./draft-summary.js";
import {
  articleMarkdownFilename,
  browserWorkflowFromReviewImport,
  compileArticleMarkdown,
  IMPORTED_DRAFT_MAX_BYTES,
  parseImportedDraftFile,
  parseImportedDraftJSON,
  parseImportedMarkdown,
} from "./draft-portability.js";
import {
  addScratchDraftToCenter,
  compileCenterTheme,
  openCenterFolder,
  prepareCenterFolderDownload,
  readCenterTheme,
  resolveCenterOpen,
  readCenterGalleryImages,
  readScreenshotSlots,
  saveCenterArticle,
  saveCenterDismissal,
  saveCenterGalleryImage,
  saveCenterTheme,
  recoverCenterDesign,
  saveScreenshotSlot,
} from "./center-folder.js";
import { approveCenterArticle, publicationRevision, publishCenter, readCenterRevisions, withLocalCenterLock } from "./scripts/publish-center.mjs";
import { importMarkdownInbox } from "./scripts/folio-local.mjs";
import { helpCenterWorkflow } from "./scripts/init-center.mjs";
import { createMergedReview } from "./scripts/merged-approval.mjs";
import { reviewChanges } from "./scripts/short-review.mjs";
import { generateReleaseNotes } from "./scripts/generate-release-notes.mjs";
import {
  centerReviewQueue,
  PICTURE_AGE_DAYS,
  proposalDismissed,
  publicationCanonicalJSON,
  sha256Hex,
  withDismissal,
} from "./scripts/publication-revision.js";
import { CAPTURE_CONTEXT, PIXEL_TOLERANCE, captureScreenshot } from "./scripts/capture-screenshot.mjs";
import {
  checkedDate,
  daysBetween,
  localDate,
  parseScreenshotSlots,
  revisionScreenshots,
  serializeScreenshotSlots,
} from "./scripts/screenshot-slot.js";
import * as centerFolderApi from "./center-folder.js";
import { patternDefinition, validateMacroDefinition } from "./section-editor/pattern-definitions.js";
import {
  CENTER_LIBRARY_KEY,
  isCenterArticleId,
  placeImportedDraft,
  readCenterLibrary,
} from "./center-library.js";
import {
  createCustomDraftEntry,
  deleteCustomDraftEntry,
  DRAFT_LIBRARY_KEY,
  draftLimitNotice,
  isCustomDraftId,
  readDraftLibrary,
  upsertCustomDraftEntry,
} from "./draft-library.js";
import { createDemoStorage, demoStorageKey } from "./runtime-boundary.js";
import {
  DEFAULT_STORYBLOK_BLOK_MAPPING,
  compileStoryblokBloks,
  compileStoryblokRichtext,
  storyblokExportFilename,
  validateStoryblokMapping,
} from "./storyblok-plugin.js";
import { packageDemo, validateDemoAllowlist } from "./scripts/package-demo.mjs";
import { createStagedSiteServer, verifyStagedSite } from "./scripts/verify-staged-site.mjs";
import { matchMovedFiles } from "./scripts/moved-files.mjs";
import { watchLocalWorkflow } from "./scripts/watch-local.mjs";
import { backfillWriterDefinitionReceipts, patternAttributeValueEqual } from "./writer-engine.js";

const root = resolve(process.env.DEMO_ROOT || "dist-demo");
const { createDemoServer, safePackagePath } = await import(
  pathToFileURL(root + "/serve.mjs")
);
const output = resolve(".artifacts/walkthrough");
const samplePublishedIds = [
  "folio-save-a-draft", "folio-publish-a-help-center", "folio-check-a-publish",
  "folio-rollback-a-publish", "folio-run-the-local-workflow",
];
test("Static package, routes, notices and exact allowlist", async () => {
  const list = JSON.parse(await readFile("demo/package-allowlist.json"));
  await validateDemoAllowlist(root, list);
  await assert.rejects(
    validateDemoAllowlist(root, { ...list, files: list.files.slice(1) }),
  );
  assert.equal(safePackagePath("/%2e%2e/private"), null);
  const projectLicense = await readFile("LICENSE", "utf8");
  assert.match(projectLicense, /^MIT License\n/);
  assert.equal(await readFile(root + "/LICENSE", "utf8"), projectLicense);
  assert.match(await readFile(root + "/NOTICES.txt", "utf8"), /Tiptap GmbH/);
  assert.match(
    await readFile(root + "/assets/atkinson-hyperlegible-next-OFL.txt", "utf8"),
    /OPEN FONT LICENSE/i,
  );
  assert.match(
    await readFile(root + "/assets/archivo-OFL.txt", "utf8"),
    /OPEN FONT LICENSE/i,
  );
  const code = await readFile(root + "/app.js", "utf8");
  assert.doesNotMatch(code, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/);
  const hosts = [
    ...new Set(
      [...code.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]),
    ),
  ].sort();
  assert.deepEqual(hosts, [
    "prosemirror.net",
    "writer.invalid",
  ]);
  const report = compileRelatedLinkFinder({
    bridge: related,
    currentArticle: related.articles[0],
    document: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Preview sections review bundle" }],
        },
      ],
    },
    now: new Date().toISOString(),
  });
  assert.deepEqual(
    report.suggestions.map((s) => s.href).sort(),
    guides
      .slice(1)
      .map((g) => g.path)
      .sort(),
  );
  const png = await readFile(root + "/" + catalog.assets[0].src);
  assert.deepEqual(
    [png.length, png.readUInt32BE(16), png.readUInt32BE(20)],
    [
      catalog.assets[0].bytes,
      catalog.assets[0].width,
      catalog.assets[0].height,
    ],
  );
});

test("Static portable archive publishes from a symlinked extraction path", async (t) => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-extracted-demo-"));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const artifactDirectory = join(temporary, "artifacts");
  const { archiveName, packageDirectoryName } = await packageDemo({
    buildDirectory: root, artifactDirectory, runBuild: false,
  });
  const extracted = join(temporary, "fresh-extraction");
  const alias = join(temporary, "demo-link");
  await mkdir(extracted);
  execFileSync("tar", ["-xzf", join(artifactDirectory, archiveName), "-C", extracted]);
  await symlink(await realpath(join(extracted, packageDirectoryName)), alias, "dir");
  const output = join(temporary, "help-site");
  const publisher = (...args) => spawnSync(process.execPath, [
    join(alias, "publish-center.mjs"), "--out", output, ...args,
  ], { cwd: extracted, encoding: "utf8", timeout: 10000 });
  const result = publisher("--center", join(alias, "sample-center"), "--base", "/help/");
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.trim(), "the publisher emits a report when invoked through a symlink");
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.published.map(({ id }) => id), samplePublishedIds);
  assert.deepEqual(report.linkWarnings, []);
  const search = await readFile(join(output, "search-index.js"), "utf8");
  const { folioSearch } = vm.runInNewContext(`${search}\nglobalThis`);
  assert.equal(folioSearch("how do I check for broken links").matches[0].href, "/help/check-a-publish");
  const newer = publisher("--center", join(alias, "sample-center"), "--base", "/manual/");
  assert.equal(newer.status, 0, newer.stderr);
  const rollback = publisher("--rollback");
  assert.equal(rollback.status, 0, rollback.stderr);
  assert.equal(JSON.parse(rollback.stdout).operation, "rollback");
  assert.equal(await readFile(join(output, "search-index.js"), "utf8"), search);
});

test("Demo server refuses a link that leaves its folder", async (t) => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-demo-links-"));
  const site = join(temporary, "site");
  const outside = join(temporary, "site-private");
  await mkdir(join(site, "guide"), { recursive: true });
  await mkdir(outside);
  await writeFile(join(site, "guide", "index.html"), "GUIDE");
  await writeFile(join(outside, "index.html"), "PRIVATE");
  await symlink(join(outside, "index.html"), join(site, "leak.txt"));
  await symlink(outside, join(site, "leak"), "dir");
  await symlink(join(site, "guide"), join(site, "alias"), "dir");
  await symlink(site, join(temporary, "site-link"), "dir");
  // The folder itself can be opened through a link.
  const server = createDemoServer({ packageRoot: join(temporary, "site-link") });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(temporary, { recursive: true, force: true });
  });
  const get = async (path) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`);
    return [response.status, await response.text()];
  };
  assert.deepEqual(await get("/guide/"), [200, "GUIDE"]);
  assert.deepEqual(await get("/alias/"), [200, "GUIDE"]);
  for (const path of ["/leak.txt", "/leak/", "/leak/index.html"]) {
    assert.deepEqual(await get(path), [404, "Not found"], path);
  }
});

test("Local review data keeps protected source payloads in the browser", () => {
  const managed = {
    type: "managedBlock",
    attrs: {
      managedId: "demo",
      title: "Protected demo",
      description: "Example block",
      rawSource: "internal-source-bytes",
      originalRawSource: "original-internal-source-bytes",
      sourceComponent: "internal-component",
    },
  };
  const articlePackage = compileArticlePackage({
    title: "Review",
    editorJSON: { type: "doc", content: [managed] },
  });
  const review = compileLocalReviewData(articlePackage);
  assert.deepEqual(JSON.parse(serializeArticlePackage(articlePackage)).document.value.content[0], managed);
  assert.deepEqual(review.document.value.content[0].attrs, {
    managedId: "demo",
    title: "Protected demo",
    description: "Example block",
  });
  assert.doesNotMatch(JSON.stringify(review), /internal-source-bytes|internal-component|rawSource/i);
  assert.deepEqual(articlePackage.document.value.content[0], managed);
  assert.ok(review.checks.source_blocks_preserved.length);
});

test("Existing pattern drafts load when pattern attrs were stored as JSON strings", () => {
  const legacy = {
    type: "doc",
    content: [{
      type: "patternBlock",
      attrs: {
        patternType: "warning",
        message: "Careful",
        patternData: JSON.stringify({ body: "Copy your text first." }),
        lockedPaths: JSON.stringify(["message"]),
        editablePaths: "[]",
        provenance: JSON.stringify({ mode: "copy-on-insert", insertion_origin: "writer-section-gallery" }),
      },
    }],
  };
  const loaded = backfillWriterDefinitionReceipts(legacy);
  const attrs = loaded.content[0].attrs;
  assert.deepEqual(attrs.patternData, { body: "Copy your text first." });
  assert.deepEqual(attrs.lockedPaths, ["message"]);
  assert.deepEqual(attrs.editablePaths, []);
  assert.equal(typeof attrs.provenance, "object");
  assert.equal(Array.isArray(attrs.provenance), false);
  assert.equal(patternAttributeValueEqual(attrs.patternData, JSON.stringify(attrs.patternData)), true);
  assert.equal(patternAttributeValueEqual(attrs.patternData, { body: "Changed" }), false);
  const again = backfillWriterDefinitionReceipts(JSON.parse(JSON.stringify(loaded)));
  assert.deepEqual(again.content[0].attrs.patternData, attrs.patternData);
  assert.equal(legacy.content[0].attrs.patternData.includes("Copy your text first."), true);
});

test("Article Health reports a protected-block edit as drift without Revision Compare", () => {
  const managed = (id, rawSource) => ({
    type: "managedBlock",
    attrs: {
      managedId: id,
      title: "Protected block",
      rawSource,
      sourceComponent: "demo",
    },
  });
  const prose = {
    type: "paragraph",
    content: [{ type: "text", text: "Open the screen and choose the option that finishes the task." }],
  };
  const baselineDocument = { type: "doc", content: [prose, managed("walkthrough", "original-bytes")] };
  const baseline = {
    immutable: true,
    source_kind: "imported_source",
    source_drift: false,
    title: "A titled draft for the reader",
    document: baselineDocument,
  };
  const signalsFor = (document, record = baseline) => revisionHealthSignals({
    baseline: record,
    protectedSourceBaseline: baseline,
    current: { title: baseline.title, document },
    generatedFrom: { entry_mode: "existing", local_document_id: "existing", prototype_version: "test" },
  });
  const comparedDrift = (document, record = baseline) => compileRevisionComparison({
    baseline: record,
    protectedSourceBaseline: baseline,
    current: { title: baseline.title, document },
    generatedFrom: { entry_mode: "existing", local_document_id: "existing", prototype_version: "test" },
  }).baseline.source_drift === true;
  const healthForSignals = (document, signals) => compileArticleHealth({
    articlePackage: compileArticlePackage({
      documentId: "existing",
      title: baseline.title,
      editorJSON: document,
      protectedSourceBaseline: baseline,
    }),
    previewState: { state: "current" },
    draftState: {
      review_status: "draft",
      has_unsaved_changes: false,
      storage_available: true,
      prototype_version: "test",
    },
    revisionSignals: { ...signals, protected_source_present: true },
  });

  const unchanged = signalsFor(baselineDocument);
  assert.equal(unchanged.baseline_available, true);
  assert.equal(unchanged.protected_source_drift, false);
  assert.equal(unchanged.protected_source_drift, comparedDrift(baselineDocument));
  assert.equal(
    healthForSignals(baselineDocument, unchanged).findings.some((finding) => finding.check_id === "protected_source_drift"),
    false,
  );

  const editedDocument = { type: "doc", content: [prose, managed("walkthrough", "edited-bytes")] };
  const edited = signalsFor(editedDocument);
  assert.equal(edited.protected_source_drift, true);
  assert.equal(edited.unavailable_reason, null);
  assert.equal(edited.protected_source_drift, comparedDrift(editedDocument));
  assert.equal(
    healthForSignals(editedDocument, edited).findings.some((finding) => finding.check_id === "protected_source_drift"),
    true,
  );

  const addedDocument = {
    type: "doc",
    content: [prose, managed("walkthrough", "original-bytes"), managed("extra", "new-bytes")],
  };
  const added = signalsFor(addedDocument);
  assert.equal(added.protected_source_drift, true);
  assert.equal(added.protected_source_drift, comparedDrift(addedDocument));
  assert.equal(
    healthForSignals(addedDocument, added).findings.some((finding) => finding.check_id === "protected_source_drift"),
    true,
  );

  const recorded = signalsFor(baselineDocument, { ...baseline, source_drift: true });
  assert.equal(recorded.protected_source_drift, true);
  assert.equal(recorded.protected_source_drift, comparedDrift(baselineDocument, { ...baseline, source_drift: true }));
});

test("Markdown export and JSON draft import are safe and round-trip cleanly", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Read " },
          { type: "text", text: "safe", marks: [{ type: "bold" }, { type: "link", attrs: { href: "/review" } }] },
          { type: "text", text: " and " },
          { type: "text", text: "unsafe", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
        ],
      },
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Steps" }] },
      {
        type: "orderedList",
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "First step" }] }] },
        ],
      },
      {
        type: "patternBlock",
        attrs: { patternType: "warning", message: "Copy your text first." },
      },
      {
        type: "assetBlock",
        attrs: { assetId: "toolbar", alt: "Toolbar screenshot", src: "blob:http://127.0.0.1/temp" },
      },
      {
        type: "managedBlock",
        attrs: { managedId: "m1", title: "Protected block", rawSource: "secret-raw-bytes" },
      },
      {
        type: "paragraph",
        attrs: { templateGuidance: true },
        content: [{ type: "text", text: "Unreplaced guidance" }],
      },
    ],
  };
  const markdown = compileArticleMarkdown({
    title: "Portability Guide",
    document: doc,
    assets: catalog.assets,
  });
  assert.match(markdown, /^# Portability Guide\n\n/);
  assert.match(markdown, /\[(\*\*safe\*\*)\]\(\/review\)/);
  assert.doesNotMatch(markdown, /javascript:/i);
  assert.match(markdown, /## Steps\n\n1\. First step/);
  assert.match(markdown, /> \*\*Warning:\*\* Copy your text first\./);
  assert.match(markdown, /!\[Toolbar screenshot\]\(toolbar\.png\)/);
  assert.match(markdown, /<!-- Protected block: Protected block -->/);
  assert.doesNotMatch(markdown, /secret-raw-bytes|Unreplaced guidance/);
  assert.equal(articleMarkdownFilename("Portability Guide"), "minimus-folio-portability-guide.md");

  const exported = compileLocalReviewData(compileArticlePackage({
    documentId: "existing",
    title: "Portability Guide",
    editorJSON: doc,
  }));
  const imported = parseImportedDraftJSON(JSON.stringify(exported));
  assert.equal(imported.ok, true);
  assert.equal(imported.title, "Portability Guide");
  assert.equal(imported.documentId, "existing");
  assert.doesNotMatch(JSON.stringify(imported.document), /blob:/);

  const polluted = parseImportedDraftJSON('{"type":"doc","__proto__":{"polluted":true},"content":[{"type":"paragraph","content":[{"type":"text","text":"ok"}]}]}');
  assert.equal(polluted.ok, true);
  assert.equal(Object.hasOwn(polluted.document, "__proto__"), false);
  assert.equal(parseImportedDraftJSON("{bad").ok, false);
  assert.equal(parseImportedDraftJSON('{"hello":"world"}').ok, false);
});

test("Started by is a decision note for a Writer draft and a new inbox article", async () => {
  const writer = startedByNote({ name: "Ada", source: "Writer", createdAt: "2026-12-10T20:00:00.000Z" });
  assert.equal(writer.title, "Started by");
  assert.equal(writer.body, "Ada · Writer");
  assert.equal(hasStartedByNote({ activity: [writer] }), true);
  const inbox = startedByNote({ source: "Inbox", filename: "getting-started.md", createdAt: "2026-12-10T20:00:00.000Z" });
  assert.equal(inbox.body, "Inbox · getting-started.md");
  const html = renderReviewBundle(compileReviewBundle({ title: "Starter", reviewNotes: { comments: [], activity: [writer, inbox] } }));
  assert.match(html, /Started by/);
  assert.match(html, /Ada · Writer/);
  assert.match(html, /Inbox · getting-started\.md/);
  const markdown = parseImportedDraftFile("# Title\n\nAda · Writer\n", { filename: "draft.md" });
  assert.equal(markdown.reviewNotes ?? null, null);

  const root = await mkdtemp(join(tmpdir(), "folio-started-by-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    const config = join(root, "config.json");
    await mkdir(center);
    await mkdir(inboxDir);
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    await writeFile(join(inboxDir, "getting-started.md"), "# Getting started\n\nOpen the screen.\n");
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const intake = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", config], { encoding: "utf8" });
    assert.equal(intake.status, 0, intake.stderr);
    const saved = JSON.parse(await readFile(join(center, "articles", "inbox-getting-started.json"), "utf8"));
    assert.equal(saved.notes.activity[0].title, "Started by");
    assert.equal(saved.notes.activity[0].body, "Inbox · getting-started.md");
    const again = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", config], { encoding: "utf8" });
    assert.equal(again.status, 0, again.stderr);
    assert.equal(JSON.parse(again.stdout).intake.articles[0].status, "unchanged");
    const reread = JSON.parse(await readFile(join(center, "articles", "inbox-getting-started.json"), "utf8"));
    assert.equal(reread.notes.activity.length, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Review JSON round-trips comments and decision notes outside Markdown", () => {
  const articlePackage = compileArticlePackage({
    documentId: "existing",
    title: "Noted draft",
    editorJSON: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "The article body." }] }],
    },
  });
  const commentBody = "<script>alert(1)</script> Say this in the comment body " + "B".repeat(1200);
  const activity = [{
    id: "activity-old",
    kind: "change",
    title: "Old change",
    body: "dropped oldest change",
    createdAt: "2026-12-01T00:00:00.000Z",
  }];
  for (let index = 0; index < 48; index += 1) {
    activity.push({
      id: `activity-change-${index}`,
      kind: index === 3 ? "nope" : "change",
      title: index === 3 ? "T".repeat(200) : `Change ${index}`,
      body: index === 3 ? "D".repeat(1300) : `kept change ${index}`,
      createdAt: index === 3 ? "not-a-date" : "2026-12-06T18:00:00.000Z",
    });
  }
  activity.push(
    {
      id: "activity-status",
      kind: "status",
      title: "Marked ready",
      body: "kept status note",
      createdAt: "2026-12-06T18:30:00.000Z",
    },
    {
      id: "activity-decision",
      kind: "decision",
      title: "Decision note",
      body: "Keep this decision note",
      createdAt: "2026-12-06T19:00:00.000Z",
      extra: "drop-me",
    },
  );
  const notes = {
    comments: [
      {
        id: "comment-4",
        quote: "<script>alert(1)</script> " + "Q".repeat(240),
        body: commentBody,
        location: "Opening paragraph " + "L".repeat(180),
        status: "resolved",
        extra: "drop-me",
      },
      {
        id: "comment-2",
        quote: "Open quote",
        body: "Still open",
        location: "Steps",
        status: "open",
      },
    ],
    activity,
  };
  const review = compileLocalReviewData(articlePackage, notes);
  assert.equal(review.notes.comments.length, 2);
  assert.equal(review.notes.comments[0].status, "resolved");
  assert.equal(review.notes.comments[0].quote.length, 240);
  assert.equal(review.notes.comments[0].quote.startsWith("<script>alert(1)</script> "), true);
  assert.equal(review.notes.comments[0].body.length, 1000);
  assert.equal(review.notes.comments[0].body.includes("Say this in the comment body"), true);
  assert.equal(review.notes.comments[0].location.length, 160);
  assert.equal(review.notes.comments[0].location.startsWith("Opening paragraph"), true);
  assert.equal(review.notes.comments[0].extra, undefined);
  assert.equal(review.notes.comments[1].quote, "Open quote");
  assert.equal(review.notes.comments[1].body, "Still open");
  assert.equal(review.notes.comments[1].location, "Steps");
  assert.equal(review.notes.comments[1].status, "open");
  assert.equal(review.notes.activity.length, 50);
  assert.equal(review.notes.activity.some((entry) => entry.body === "dropped oldest change"), false);
  assert.equal(review.notes.activity.some((entry) => entry.kind === "change" && entry.body === "kept change 10"), true);
  assert.equal(review.notes.activity.find((entry) => entry.id === "activity-change-3").kind, "decision");
  assert.equal(review.notes.activity.find((entry) => entry.id === "activity-change-3").title.length, 160);
  assert.equal(review.notes.activity.find((entry) => entry.id === "activity-change-3").body.length, 1200);
  assert.equal(review.notes.activity.find((entry) => entry.id === "activity-change-3").createdAt, "1970-01-01T00:00:00.000Z");
  const status = review.notes.activity.find((entry) => entry.id === "activity-status");
  const decision = review.notes.activity.find((entry) => entry.id === "activity-decision");
  assert.equal(status.kind, "status");
  assert.equal(status.body, "kept status note");
  assert.equal(decision.kind, "decision");
  assert.equal(decision.body, "Keep this decision note");
  assert.equal(decision.extra, undefined);

  const html = renderReviewBundle(compileReviewBundle({
    title: "Noted draft",
    reviewNotes: notes,
    articlePackage,
  }));
  assert.match(html, /id="notes"/);
  assert.match(html, /Resolved comment · Opening paragraph/);
  assert.match(html, /Open comment · Steps/);
  assert.match(html, /Open quote/);
  assert.match(html, /Still open/);
  assert.match(html, /Say this in the comment body/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /Decision · Decision note/);
  assert.match(html, /Keep this decision note/);
  assert.match(html, /Status · Marked ready/);
  assert.match(html, /kept status note/);
  assert.match(html, /Change · Change 10/);
  assert.doesNotMatch(html, /dropped oldest change/);
  assert.doesNotMatch(html, /drop-me/);

  const imported = parseImportedDraftJSON(JSON.stringify(review));
  assert.equal(imported.ok, true);
  assert.equal(imported.documentId, "existing");
  assert.deepEqual(imported.reviewNotes, review.notes);
  assert.doesNotMatch(JSON.stringify(imported.document), /Say this in the comment body|Keep this decision note|Still open|kept status note/);
  const markdown = compileArticleMarkdown({ title: imported.title, document: imported.document });
  assert.match(markdown, /The article body/);
  assert.doesNotMatch(markdown, /Say this in the comment body|Keep this decision note|Still open|Open quote|kept status note|Opening paragraph/);

  const bare = compileLocalReviewData(articlePackage);
  assert.equal(Object.hasOwn(bare, "notes"), false);
  const bareImport = parseImportedDraftJSON(JSON.stringify(bare));
  assert.equal(bareImport.ok, true);
  assert.equal(bareImport.reviewNotes, null);
  const markdownNotes = parseImportedDraftFile("# Title\n\nKeep this decision note\n", { filename: "draft.md" });
  assert.equal(markdownNotes.ok, true);
  assert.equal(markdownNotes.reviewNotes, undefined);
  assert.match(JSON.stringify(markdownNotes.document), /Keep this decision note/);

  const emptyHtml = renderReviewBundle(compileReviewBundle({ title: "Empty notes", reviewNotes: { comments: [], activity: [] } }));
  assert.match(emptyHtml, /No comments were recorded/);
  assert.match(emptyHtml, /No decision notes were recorded/);
  const omitted = renderReviewBundle(compileReviewBundle({ title: "Omitted" }));
  assert.doesNotMatch(omitted, /id="notes"/);
});

test("Health summary names only the counts that are present", () => {
  const truth = {
    health_available: true,
    measured_blockers: 0,
    measured_warnings: 0,
    measured_suggestions: 0,
    unavailable_checks: 0,
  };
  assert.equal(reviewFindingsLabel(truth), "No findings");
  assert.equal(reviewFindingsLabel({ ...truth, measured_suggestions: 2 }), "2 suggestions");
  assert.equal(reviewFindingsLabel({
    ...truth,
    measured_blockers: 1,
    measured_suggestions: 2,
    unavailable_checks: 1,
  }), "1 blocker · 2 suggestions · 1 check unavailable");
  assert.equal(reviewFindingsLabel({ health_available: false }), "Unavailable");
});

test("Fresh browser walkthrough and exported files", async (t) => {
  await mkdir(output, { recursive: true });
  const server = createDemoServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 960 },
  });
  const errors = [],
    external = [],
    requests = [];
  ctx.on("page", (page) => {
    page.on("pageerror", (e) => errors.push(e.stack));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("websocket", (s) => external.push(s.url()));
  });
  ctx.on("request", (req) => requests.push(req.url()));
  ctx.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin === origin ||
      ["data:", "blob:", "file:"].includes(url.protocol)
    )
      return route.continue();
    external.push(url.href);
    return route.abort();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const click = (s) => p.locator(s).click(),
    action = (a) => click('[data-action="' + a + '"]:visible');
  const surface = (a) => click('[data-surface="' + a + '"]');
  const editor = p.locator("[data-writer-editor] .ProseMirror"),
    drawer = p.locator("[data-drawer]");
  const save = () =>
    expect(p.locator("[data-save-state]").first()).toHaveText(
      "Saved in this browser",
    );
  const download = async (selector, name) => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      click(selector),
    ]);
    const path = output + "/" + name;
    await d.saveAs(path);
    return path;
  };
  const res = await p.goto(origin + "/?mode=production");
  assert.match(res.headers()["content-security-policy"], /connect-src 'none'/);
  await expect(p.locator("[data-writer-title]")).toHaveText(guides[0].title);
  await surface("review");
  await action("revision-compare");
  await expect(drawer.locator(".revision-compare__status")).toContainText("No changes since the starting guide");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("Sample comparison data");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("Start typing in Writer");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("2026-12-05T00:00:00Z");
  await expect(drawer.locator(".revision-change")).toHaveCount(0);
  await action("close-drawer");
  const marker = "Local walkthrough edit";
  const commentText = "Carry this comment in the review file";
  const decisionText = "Carry this decision in the review file";
  await editor.locator(":scope > p").first().click();
  await p.keyboard.press("Home");
  await p.keyboard.insertText(marker + " ");
  await save();
  await p.reload();
  await expect(editor).toContainText(marker);
  await surface("preview");
  await expect(p.locator("[data-article-canvas]")).toContainText(marker);
  await surface("write");
  await editor.locator(":scope > p").first().selectText();
  const commentButton = p.locator('[data-writer-command="comment"]');
  await expect(commentButton).toBeEnabled();
  await commentButton.click();
  await drawer.locator("[data-comment-input]").fill(commentText);
  await click("[data-comment-add]");
  await expect(drawer).toContainText(commentText);
  await action("close-drawer");
  await surface("review");
  await action("activity");
  await drawer.locator("[data-activity-input]").fill(decisionText);
  await click("[data-activity-add]");
  await expect(drawer).toContainText(decisionText);
  await action("back-to-review");
  await save();
  await action("issues");
  await p.getByRole("button", { name: "Check again" }).click();
  await expect(drawer).toContainText("0 blockers");
  await action("back-to-review");
  await action("revision-compare");
  await expect(drawer.locator(".revision-compare__status")).toContainText("since the starting guide");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("Sample comparison data");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("Start typing in Writer");
  await expect(drawer.locator(".revision-change--changed")).toContainText(marker);
  await expect(drawer.locator(".revision-change--changed")).not.toContainText("Start typing in Writer");
  await action("back-to-review");
  const html = await download("[data-review-bundle-download]", "review.html");
  const mdPath = await download("[data-markdown-download]", "draft.md");
  const mdText = await readFile(mdPath, "utf8");
  assert.ok(mdText.startsWith(`# ${guides[0].title}\n\n`));
  assert.ok(mdText.includes(marker));
  assert.doesNotMatch(mdText, /Carry this comment in the review file|Carry this decision in the review file/);
  assert.doesNotMatch(mdText, /governed approval|write eligibility|storyblok-shaped-proposal|storyblok_article_uid|ExpandingBlockQuote/i);
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  await click("[data-markdown-copy]");
  await expect
    .poll(() => p.evaluate(() => navigator.clipboard.readText()))
    .toBe(mdText);
  const review = await ctx.newPage();
  await review.goto(pathToFileURL(html).href);
  for (const term of [
    marker,
    "What changed",
    "Article Health",
    guides[0].lead.slice(0, 24),
    "Comments and decisions",
    commentText,
    decisionText,
  ])
    await expect(review.locator("body")).toContainText(new RegExp(term, "i"));
  assert.equal(await review.locator("script").count(), 0);
  const formerWorkflow = /governed approval|write eligibility|storyblok-shaped-proposal|storyblok_article_uid|ExpandingBlockQuote/i;
  assert.doesNotMatch(await review.locator("body").innerText(), formerWorkflow);
  const zip = async (name) => {
    await click(".review-dialog__technical summary");
    await action("export-package");
    await expect(drawer).toContainText("Export review files");
    await click("[data-package-evidence] > summary");
    await p.getByText("Inspect review JSON", { exact: true }).click();
    await p.getByText("Inspect checks JSON", { exact: true }).click();
    const inspectedJSON = await drawer.locator("[data-package-json]").textContent();
    const inspectedChecks = await drawer.locator("[data-receipt-json]").textContent();
    assert.doesNotMatch(await drawer.innerText(), formerWorkflow);
    if (name === "starter") {
      const reviewData = await download("[data-package-download]", "review-data.json");
      const checks = await download("[data-local-receipt-download]", "review-checks.json");
      assert.equal(await readFile(reviewData, "utf8"), inspectedJSON);
      assert.equal(await readFile(checks, "utf8"), inspectedChecks);
    }
    const path = await download("[data-image-handoff-download]", name + ".zip");
    const unzip = (...args) => execFileSync("unzip", args);
    unzip("-t", path);
    const entries = unzip("-Z1", path).toString().trim().split("\n");
    const get = (f) => unzip("-p", path, f);
    const manifest = JSON.parse(get("manifest.json"));
    assert.ok(manifest.source.bridge_sha256.match(/^[a-f0-9]{64}$/));
    const reviewData = get(entries.find((file) => file.endsWith("-review-data-v1.json"))).toString();
    assert.equal(reviewData, inspectedJSON);
    assert.doesNotMatch(reviewData, formerWorkflow);
    const article = JSON.parse(reviewData);
    assert.equal(article.schema_version, "minimus-folio-local-review.v1");
    assert.deepEqual(article.checks, JSON.parse(inspectedChecks));
    assert.equal(article.document.format, "tiptap-json");
    assert.ok(article.content_fingerprint.value);
    const readable = get(entries.find((f) => f.endsWith(".html"))).toString();
    assert.doesNotMatch(readable, formerWorkflow);
    if (name === "starter") {
      assert.ok(readable.includes(marker));
      assert.ok(JSON.stringify(article.document.value).includes(marker));
      assert.match(reviewData, /Carry this comment in the review file/);
      assert.match(reviewData, /Carry this decision in the review file/);
      assert.match(readable, /Decision · Decision note/);
      assert.doesNotMatch(readable, /Carry this comment in the review file[\s\S]*<script/i);
      assert.doesNotMatch(JSON.stringify(article.document.value), /Carry this comment in the review file|Carry this decision in the review file/);
    } else {
      assert.ok(JSON.stringify(article.document.value).includes("Keep a review copy."));
      const png = await readFile(root + "/assets/toolbar.png");
      assert.deepEqual(get("images/toolbar.png"), png);
      assert.ok(readable.includes(png.toString("base64")));
    }
    console.log(name, entries);
  };
  await zip("starter");
  await p.goto(origin);
  await surface("review");
  await action("revision-compare");
  await click("[data-revision-checkpoint]");
  await expect(drawer).toContainText("No changes since the checkpoint");
  await action("close-drawer");
  await action("rename-title");
  await p.locator("[data-writer-title]").fill("My practice draft");
  await p.keyboard.press("Enter");
  await save();
  await p.reload();
  await expect(p.locator("[data-writer-title]")).toHaveText(
    "My practice draft",
  );
  await p.goto(origin);
  await action("articles");
  p.once("dialog", (d) => d.accept());
  await action("reset");
  await p.reload();
  await expect(editor).toContainText(guides[0].lead);
  await expect(editor).not.toContainText(marker);
  await action("articles");
  await p.locator("[data-import-draft-input]").setInputFiles(output + "/review-data.json");
  await save();
  await p.reload();
  await expect(editor).toContainText(marker);
  await expect(editor).not.toContainText(commentText);
  await expect(editor).not.toContainText(decisionText);
  await surface("review");
  await action("comments");
  await expect(drawer).toContainText(commentText);
  await action("close-drawer");
  await surface("review");
  await action("activity");
  await expect(drawer).toContainText(decisionText);
  await expect(drawer).toContainText("Decision");
  await action("close-drawer");
  await action("articles");
  p.once("dialog", (d) => d.accept());
  await action("reset");
  await p.reload();
  await expect(editor).not.toContainText(marker);
  await action("articles");
  await p.locator("article.entry-card", { has: p.getByRole("heading", { name: guides[1].title, exact: true }) }).getByRole("button", { name: "Open guide" }).click();
  await expect(p.locator("[data-writer-title]")).toHaveText(guides[1].title);
  await action("find-related-links");
  await expect(drawer.locator('a[href="/review"]')).toHaveCount(1);
  await action("close-drawer");
  await action("insert-image");
  await expect(drawer).toContainText("Writer Toolbar");
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  await click('[data-asset-inspect="toolbar"]');
  await click("[data-asset-alt-proposal]");
  await expect
    .poll(() => p.evaluate(() => navigator.clipboard.readText()))
    .toBe([
      "Image alt proposal for human review",
      "Asset ID: toolbar",
      "Filename: toolbar.png",
      "Source alt: The Writer toolbar includes Image, Section and Links.",
      "Proposed alt: [describe this image in its article context]",
    ].join("\n"));
  await p.getByRole("button", { name: "Back to gallery" }).click();
  await action("close-drawer");
  await editor.locator(":scope > p").first().click();
  await action("insert-pattern");
  await click('[data-pattern-choice="warning"]');
  await editor
    .locator('[data-pattern-inline-field="message"]')
    .fill("Keep a review copy.");
  await save();
  await p.reload();
  await expect(editor).toContainText("Keep a review copy.");
  await surface("preview");
  await click('[data-preview="narrow"]');
  await expect(p.locator("[data-article-canvas]")).toContainText(
    "Keep a review copy.",
  );
  await surface("review");
  await zip("sections");
  for (const guide of guides) {
    await p.goto(origin + guide.path + "?surface=preview");
    await expect(p.locator("[data-article-title]")).toHaveText(guide.title);
    const links = p.locator("[data-article-canvas] a");
    await expect(links).toHaveCount(2);
    for (const other of guides.filter((g) => g !== guide)) {
      const [tab] = await Promise.all([
        p.waitForEvent("popup"),
        links.filter({ hasText: other.title }).click(),
      ]);
      await expect(tab.locator("[data-writer-title]")).toHaveText(other.title);
      await tab.close();
    }
  }
  for (const [choice, path] of [
    ["create-from-scratch", "blank"],
    ["create-from-template", "template"],
  ]) {
    await action("articles");
    await click("[data-more-starters] > summary");
    if (choice === "create-from-template") await click('[data-document-id="new"]');
    else await action(choice);
    await expect(p).toHaveURL(origin + "/?draft=" + path);
    await editor.locator(":scope > p").first().click();
    await p.keyboard.insertText(marker);
    await save();
    await p.reload();
    await expect(editor).toContainText(marker);
  }
  assert.deepEqual(
    requests.filter(
      (url) => /^https?:/.test(url) && new URL(url).origin !== origin,
    ),
    [],
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    requests.length,
    "requests, zero external requests or browser errors",
  );
});

const paragraph = (text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const healthFor = (content, previewState = { state: "current" }) => compileArticleHealth({
  articlePackage: compileArticlePackage({
    documentId: "scratch",
    title: "A titled draft for the reader",
    editorJSON: { type: "doc", content },
  }),
  previewState,
  draftState: {
    review_status: "draft",
    has_unsaved_changes: false,
    storage_available: true,
    prototype_version: "test",
  },
});
const coverageRow = (html, id) => {
  const match = html.match(new RegExp(`<tr><th scope="row">${id}<br>[\\s\\S]*?</tr>`));
  assert.ok(match, id);
  return match[0];
};

test("Review file badges, section kinds, and article goal summaries", async () => {
  assert.equal(FOLIO_ARTICLE_HEALTH_VERSION, "minimus-folio-article-health.v3");
  assert.equal(FOLIO_REVIEW_BUNDLE_VERSION, "minimus-folio-review-bundle.v1");
  assert.equal(FOLIO_REVISION_COMPARE_VERSION, "minimus-folio-revision-compare.v1");
  assert.equal(DRAFT_SUMMARY_VERSION, "minimus-folio-draft-summary.v1");

  const met = healthFor([paragraph("Open the screen and choose the option that finishes the task.")]);
  assert.equal(met.summary.review_readiness.gate, "clear");
  assert.equal(met.summary.blocker, 0);
  assert.equal(met.eligible_check_ids.includes("answer-first"), true);
  assert.equal(met.coverage.find((check) => check.check_id === "answer-first").verdict, "pass");
  assert.equal(met.eligible_check_ids.includes("key-takeaways"), false);
  assert.equal(met.coverage.find((check) => check.check_id === "key-takeaways").verdict, "pass");
  assert.equal(met.coverage.find((check) => check.check_id === "title_missing").verdict, "pass");
  assert.equal(EDITORIAL_HEALTH_CHECK_IDS.includes("title_missing"), false);
  const metFile = renderReviewBundle(compileReviewBundle({ title: "Met", articleHealth: met }));
  assert.match(coverageRow(metFile, "answer-first"), /class="badge pass">pass</);
  assert.doesNotMatch(coverageRow(metFile, "answer-first"), /Needs a person|Did not run/);
  assert.match(coverageRow(metFile, "key-takeaways"), /Did not run/);
  assert.doesNotMatch(coverageRow(metFile, "key-takeaways"), /Needs a person/);
  assert.equal(compileReviewBundle({ articleHealth: met }).article_health.coverage
    .find((check) => check.check_id === "key-takeaways").verdict, "pass");
  assert.match(coverageRow(metFile, "image_alt_missing"), /Did not run/);
  assert.doesNotMatch(coverageRow(metFile, "image_alt_missing"), /Needs a person/);
  assert.match(coverageRow(metFile, "media-proof"), /Did not run/);
  assert.match(coverageRow(metFile, "media-proof"), /no image/);
  assert.doesNotMatch(coverageRow(metFile, "media-proof"), /Needs a person/);
  assert.match(coverageRow(metFile, "relative-link-handoff"), /Did not run/);
  assert.match(coverageRow(metFile, "relative-link-handoff"), /no link/);
  assert.doesNotMatch(coverageRow(metFile, "relative-link-handoff"), /Needs a person/);
  assert.match(coverageRow(metFile, "title_missing"), /class="badge pass">pass</);

  const suggested = healthFor([
    heading("How do I start?"),
    paragraph("Open the screen and choose the option that finishes the task."),
  ]);
  const answer = suggested.findings.find((finding) => finding.check_id === "answer-first");
  assert.equal(answer.severity, "suggestion");
  assert.equal(suggested.summary.review_readiness.gate, "clear");
  assert.equal(suggested.coverage.find((check) => check.check_id === "answer-first").verdict, "fail");
  const suggestedFile = renderReviewBundle(compileReviewBundle({ title: "Suggestion", articleHealth: suggested }));
  assert.match(coverageRow(suggestedFile, "answer-first"), /class="badge fail">fail</);
  assert.doesNotMatch(coverageRow(suggestedFile, "answer-first"), /Needs a person/);

  const unknown = healthFor([paragraph("Open the screen and choose the option that finishes the task.")], { state: "missing" });
  assert.equal(unknown.coverage.find((check) => check.check_id === "preview_stale").verdict, "unknown");
  const unknownFile = renderReviewBundle(compileReviewBundle({ title: "Unknown", articleHealth: unknown }));
  assert.match(coverageRow(unknownFile, "preview_stale"), /class="badge unknown">unknown</);
  assert.doesNotMatch(coverageRow(unknownFile, "preview_stale"), /Needs a person/);

  assert.deepEqual(sectionKindsFromContent([
    paragraph("Ordinary"),
    heading("A heading"),
    { type: "assetBlock", attrs: { alt: "Shot" } },
    { type: "patternBlock", attrs: { patternType: "warning", message: "Stay put" } },
    { type: "patternBlock", attrs: { patternType: "note", message: "Also a warning" } },
    { type: "orderedList", attrs: { sourceGroup: "fix-steps" }, content: [] },
    { type: "bulletList", attrs: { sourceGroup: "detail-points" }, content: [] },
    { type: "orderedList", content: [] },
    { type: "bulletList", content: [] },
  ]), ["Warning", "Warning", "Steps", "Bullets"]);
  const unchangedWarning = renderReviewBundle(compileReviewBundle({
    title: "Section kinds",
    sectionKinds: ["Warning"],
    articlePackage: compileArticlePackage({
      title: "Section kinds",
      editorJSON: {
        type: "doc",
        content: [{ type: "patternBlock", attrs: { patternType: "warning", message: "Stay put" } }],
      },
    }),
    comparison: {
      status: "changed",
      baseline: { label: "Checkpoint", source_kind: "checkpoint", source_drift: false, availability: "available" },
      summary: { added: 0, changed: 1, moved: 0, removed: 0, total: 1, protected_touched: 0 },
      position_shifts: { count: 0, groups: [] },
      categories: [{ id: "prose", label: "Prose and lists", count: 1 }],
      changes: [{
        category: "prose", kind: "changed", unit: "paragraph", label: "Paragraph",
        baseline_position: 0, current_position: 0, protected: false, position_only: false,
        excerpt: { baseline: "Old sentence", current: "New sentence" }, detail: [],
      }],
    },
  }));
  const comparison = unchangedWarning.slice(unchangedWarning.indexOf('id="comparison"'), unchangedWarning.indexOf('id="section-kinds"'));
  const kinds = unchangedWarning.slice(unchangedWarning.indexOf('id="section-kinds"'), unchangedWarning.indexOf('id="images"'));
  assert.match(comparison, /New sentence/);
  assert.doesNotMatch(comparison, /Warning/);
  assert.match(kinds, /<li>Warning<\/li>/);
  assert.doesNotMatch(unchangedWarning, /<script/i);
  assert.match(unchangedWarning, /minimus-folio-review-bundle\.v1/);
  assert.match(unchangedWarning, /minimus-folio-article-health\.v3/);
  const ignoredDocument = renderReviewBundle(compileReviewBundle({
    title: "No kinds",
    sectionKinds: [],
    articlePackage: compileArticlePackage({
      title: "No kinds",
      editorJSON: { type: "doc", content: [{ type: "patternBlock", attrs: { patternType: "warning", message: "Stay put" } }] },
    }),
  }));
  assert.match(ignoredDocument, /There are no section patterns\./);

  const savedAt = "2026-12-05T18:00:00.000Z";
  const oldHowTo = {
    schema_version: DRAFT_SUMMARY_VERSION,
    saved_at: savedAt,
    title: "Untitled how-to article",
    start_kind: "template",
    article_health: { blockers: 0, warnings: 0, coverage: "complete" },
    preview_state: "never_built",
    review_state: "draft",
    section_instances: [],
  };
  assert.equal(isDraftSummary(oldHowTo), true);
  assert.equal(isDraftSummary({ ...oldHowTo, document_id: "new" }), true);
  assert.equal(isDraftSummary({ ...oldHowTo, document_id: "fix-a-problem" }), true);
  assert.equal(isDraftSummary({ ...oldHowTo, document_id: "existing" }), false);
  assert.equal(isDraftSummary({ ...oldHowTo, start_kind: "blank", document_id: "draft-billing-1" }), true);
  assert.equal(isDraftSummary({ ...oldHowTo, start_kind: "blank", document_id: "scratch" }), true);
  assert.equal(isDraftSummary({ ...oldHowTo, start_kind: "blank", document_id: "new" }), false);
  const goalSummary = createDraftSummary({
    savedAt, title: "Fix a problem", startKind: "template", documentId: "fix-a-problem",
    previewState: "never_built", reviewState: "draft", document: { type: "doc", content: [] },
  });
  assert.equal(goalSummary?.document_id, "fix-a-problem");
  assert.equal(goalSummary?.start_kind, "template");
  assert.equal(createDraftSummary({
    savedAt, title: "Fix a problem", startKind: "template", documentId: "existing",
    previewState: "never_built", reviewState: "draft", document: { type: "doc", content: [] },
  }), null);
  assert.ok(guides[0].sections.some(([, text]) => text.includes("Use template for a how-to outline")));
  const picker = await readFile("index.html", "utf8");
  assert.match(picker, /How-to article/);
  assert.match(picker, /Use template/);
  assert.match(picker, /Blank article/);
  for (const goal of ["Fix a problem", "Explain an idea", "Lay out the details", "Get someone started", "Announce a change"]) {
    assert.ok(picker.indexOf("How-to article") < picker.indexOf(goal));
    assert.ok(picker.indexOf(goal) < picker.indexOf("Blank article"));
  }
});

test("Revision excerpts mark a shortened cut and keep a word whole", () => {
  const words = `${"alpha ".repeat(30)}omega`;
  const token = "x".repeat(140);
  const compared = (text) => compileRevisionComparison({
    baseline: {
      title: "Titled draft",
      immutable: true,
      source_kind: "imported_source",
      captured_at: "2026-12-05T00:00:00Z",
      document: { type: "doc", content: [paragraph("Short baseline sentence.")] },
    },
    current: {
      title: "Titled draft",
      document: { type: "doc", content: [paragraph(text)] },
    },
    generatedFrom: { entry_mode: "existing", local_document_id: "excerpt", prototype_version: "test" },
  });
  const wordCut = compared(words).changes.find((change) => change.excerpt?.current)?.excerpt.current;
  assert.ok(wordCut.endsWith("…"));
  const body = wordCut.slice(0, -1);
  assert.ok(body.length <= 120);
  assert.equal(words.startsWith(body), true);
  assert.equal(words[body.length], " ");
  assert.match(body, /\S$/u);
  const hardCut = compared(token).changes.find((change) => change.excerpt?.current)?.excerpt.current;
  assert.equal(hardCut, `${"x".repeat(120)}…`);
});

test("Editorial standards, compare display, article goals, and review file", async (t) => {
  const server = createDemoServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1440, height: 960 } });
  const errors = [];
  const external = [];
  ctx.on("page", (page) => {
    page.on("pageerror", (e) => errors.push(e.stack));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ["data:", "blob:", "file:"].includes(url.protocol)) return route.continue();
    external.push(url.href);
    return route.abort();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const click = (s) => p.locator(s).click();
  const action = (name) => click(`[data-action="${name}"]:visible`);
  const surface = (name) => click(`[data-surface="${name}"]`);
  const editor = p.locator("[data-writer-editor] .ProseMirror");
  const drawer = p.locator("[data-drawer]");
  const canvas = p.locator("[data-article-canvas]");
  await p.goto(origin + "/");
  await action("insert-pattern");
  await click("[data-pattern-choice='navigation-procedure']");
  await expect(drawer.locator("[data-macro-choose-asset='screenshot']")).toBeVisible();
  await expect(drawer.locator("input[data-macro-field='screenshot']")).toHaveAttribute("type", "hidden");
  await expect(drawer.locator("input[type='text'][data-macro-field='screenshot']")).toHaveCount(0);
  await drawer.locator("[data-macro-choose-asset='screenshot']").click();
  await expect(drawer.locator("[data-asset-choose-file]")).toBeVisible();
  await expect(drawer.locator("[data-asset-drop-note]")).toContainText("drop an image");
  await expect(drawer.locator("[data-asset-file-input]")).toHaveAttribute("accept", /png/);
  await action("close-drawer");
  await surface("review");
  await action("issues");
  await p.getByRole("button", { name: "Check again" }).click();
  await expect(drawer).toContainText("0 blockers");
  const standardIds = await drawer.locator("[data-health-standard]").evaluateAll((nodes) => nodes.map((node) => node.dataset.healthStandard));
  assert.deepEqual(standardIds, [...EDITORIAL_HEALTH_CHECK_IDS]);
  await expect(drawer.locator('[data-health-standard="media-proof"]')).toContainText("Did not run");
  await expect(drawer.locator('[data-health-standard="media-proof"]')).toContainText("no image");
  await expect(drawer.locator('[data-health-standard="media-proof"]')).not.toContainText("Needs a person");
  await expect(drawer.locator('[data-health-standard="media-proof"]')).not.toContainText("Met");
  await expect(drawer.locator('[data-health-standard="answer-first"]')).not.toContainText("Needs a person");
  await expect(drawer.locator('[data-health-standard="answer-first"]')).not.toContainText("Did not run");
  const suggestion = drawer.locator('[data-health-standard-status="suggestion"]');
  if (await suggestion.count()) {
    const title = (await suggestion.first().innerText()).split("—")[0].trim();
    await expect(drawer.locator("details").filter({ hasText: title })).toHaveCount(1);
  }
  await action("back-to-review");
  await action("revision-compare");
  await expect(drawer.locator("[data-revision-view]")).toHaveValue("change-list");
  await expect(drawer.locator(".revision-compare__status")).toContainText("No changes since the starting guide");
  await expect(drawer.locator(".revision-change")).toHaveCount(0);
  await expect(drawer.locator("[data-revision-sample]")).toContainText("Sample comparison data");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("Start typing in Writer");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("2026-12-05T00:00:00Z");
  await action("close-drawer");
  await editor.locator(":scope > p").first().click();
  await p.keyboard.press("Home");
  await p.keyboard.insertText("Compared ");
  await expect(p.locator("[data-save-state]").first()).toHaveText("Saved in this browser");
  await surface("review");
  await action("revision-compare");
  await expect(drawer.locator(".revision-compare__status")).toContainText("1 change since the starting guide");
  await expect(drawer).toContainText("Text edited");
  await expect(drawer.locator(".revision-change--changed")).toContainText(guides[0].lead.slice(0, 24));
  await expect(drawer.locator(".revision-change--changed")).toContainText("Compared");
  await expect(drawer.locator(".revision-change--changed")).not.toContainText("Start typing in Writer");
  await expect(drawer.locator("[data-revision-sample]")).toContainText("Start typing in Writer");
  await drawer.locator("[data-revision-view]").selectOption("in-place");
  await expect(drawer.locator(".revision-change--changed s")).toContainText(guides[0].lead.slice(0, 24));
  await expect(drawer.locator(".revision-change--changed s")).not.toContainText("Start typing in Writer");
  await expect(drawer.locator(".revision-change--changed")).toContainText("Compared");
  await expect(drawer.locator(".revision-change--changed")).not.toContainText("Text edited");
  await drawer.locator("[data-revision-view]").selectOption("new-words");
  await expect(drawer.locator(".revision-change--changed")).toContainText("Compared");
  await expect(drawer.locator(".revision-change--changed")).toContainText(guides[0].lead.slice(0, 24));
  await expect(drawer.locator(".revision-change--changed")).not.toContainText("Start typing in Writer");
  await expect(drawer.locator(".revision-change--changed")).not.toContainText("→");
  await drawer.locator("[data-revision-view]").selectOption("beside");
  const stack = drawer.locator(".revision-change__beside");
  await expect(stack.locator(".revision-change__role").nth(0)).toHaveText("Current");
  await expect(stack.locator(".revision-change__role").nth(1)).toHaveText("Updated");
  await expect(stack.locator("p").nth(0)).toContainText(guides[0].lead.slice(0, 24));
  await expect(stack.locator("p").nth(0)).not.toContainText("Compared");
  await expect(stack.locator("p").nth(1)).toContainText("Compared");
  await drawer.locator("[data-revision-view]").selectOption("hidden");
  await expect(drawer.locator(".revision-compare__status")).toContainText("1 change since the starting guide");
  await expect(drawer.locator(".revision-category")).toHaveCount(0);
  await p.reload();
  await surface("review");
  await action("revision-compare");
  await expect(drawer.locator("[data-revision-view]")).toHaveValue("hidden");
  await p.evaluate(() => localStorage.setItem("folio.demo.guides.revision-compare-view.v1", "nope"));
  await p.reload();
  await surface("review");
  await action("revision-compare");
  await expect(drawer.locator("[data-revision-view]")).toHaveValue("change-list");
  await expect(drawer).toContainText("Text edited");
  await drawer.locator("[data-revision-view]").selectOption("beside");
  await action("back-to-review");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("[data-review-bundle-download]"),
  ]);
  const reviewPath = resolve(".artifacts/walkthrough/compare-review.html");
  await mkdir(resolve(".artifacts/walkthrough"), { recursive: true });
  await download.saveAs(reviewPath);
  const reviewHtml = await readFile(reviewPath, "utf8");
  const comparedSection = reviewHtml.slice(reviewHtml.indexOf('id="comparison"'), reviewHtml.indexOf('id="section-kinds"'));
  assert.match(comparedSection, /Compared/);
  assert.ok(comparedSection.includes(guides[0].lead.slice(0, 24)));
  assert.doesNotMatch(comparedSection, /Start typing in Writer/);
  assert.match(coverageRow(reviewHtml, "media-proof"), /Did not run/);
  assert.match(coverageRow(reviewHtml, "media-proof"), /no image/);
  assert.doesNotMatch(coverageRow(reviewHtml, "media-proof"), /Needs a person/);
  assert.doesNotMatch(reviewHtml, /<script/i);
  await p.locator("[data-review-dialog] button[aria-label='Close']").click();
  await action("insert-image");
  await click('[data-asset-choice="toolbar"]');
  await surface("review");
  await action("revision-compare");
  await drawer.locator("[data-revision-view]").selectOption("in-place");
  await expect(drawer.locator(".revision-change--added").filter({ hasText: /toolbar/i })).toHaveCount(1);
  await expect(drawer.locator(".revision-change--added s")).toHaveCount(0);
  await action("close-drawer");
  await action("articles");
  await p.locator("article.entry-card", { has: p.getByRole("heading", { name: "Fix a problem", exact: true }) }).getByRole("button").click();
  await expect(p).toHaveURL(origin + "/?draft=fix-a-problem");
  await expect(p.locator("[data-writer-title]")).toHaveText("Fix a problem");
  await expect(editor).toContainText("What's going wrong");
  await expect(editor).not.toContainText("Before you begin");
  await expect(editor).toContainText("Find the setting or screen involved.");
  const promptMark = await editor.locator("[data-template-guidance]").first().evaluate((el) => getComputedStyle(el, "::before").content);
  assert.match(promptMark, /Prompt/);
  await surface("review");
  await action("issues");
  await expect(drawer).toContainText("0 blockers");
  await expect(drawer.locator('[data-health-standard="answer-first"]')).toContainText("Met");
  await expect(drawer.locator('[data-health-standard="key-takeaways"]')).toContainText("Suggestion");
  await expect(drawer.locator('[data-health-standard="question-headings"]')).toContainText("Suggestion");
  await expect(drawer.locator('[data-health-standard="question-headings"]')).toContainText("This heading does not read as a question.");
  await expect(drawer.locator("[data-health-standard-action='question-headings']")).toHaveAttribute("aria-label", /Fix it/);
  await expect(drawer.locator("[data-health-standard-action='answer-first']")).toHaveCount(0);
  await expect(drawer.locator("[data-health-standard-action='richer-body-blocks']")).toHaveCount(0);
  await expect(drawer.locator("[data-health-standard-action='media-proof']")).toHaveCount(0);
  await expect(drawer.locator("[data-health-standard-action='relative-link-handoff']")).toHaveCount(0);
  await drawer.locator("[data-health-standard-action='key-takeaways']").click();
  await expect(drawer.locator("[data-key-takeaways-placement]")).toContainText('before "What\'s going wrong"');
  const featureName = drawer.locator("[data-macro-field='featureName']");
  await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(featureName).toBeFocused();
  await featureName.fill("Password reset");
  const readerOutcome = drawer.locator("[data-macro-field='readerOutcome']");
  await readerOutcome.fill("sign in again");
  await expect(readerOutcome).toHaveValue("sign in again");
  await drawer.locator("[data-apply-pattern]").click();
  await expect(editor.locator("[data-pattern-type='quick-answer']")).toContainText("Password reset");
  await expect(editor.getByRole("heading", { name: "What's going wrong", exact: true })).toHaveCount(1);
  const blockOrder = await editor.evaluate((root) =>
    [...root.children].slice(0, 3).map((node) => node.dataset.patternType || node.tagName.toLowerCase()),
  );
  assert.deepEqual(blockOrder.slice(0, 2), ["p", "quick-answer"]);
  await surface("review");
  await action("issues");
  await expect(drawer.locator('[data-health-standard="key-takeaways"]')).toContainText("Met");
  await expect(drawer.locator("[data-health-standard-action='key-takeaways']")).toHaveCount(0);
  await expect(drawer).toContainText("0 blockers");
  await drawer.locator("[data-health-standard-action='question-headings']").click();
  await expect(drawer.locator("[data-question-heading-target]")).toContainText('Replace "Fix it"');
  await expect(drawer.locator("[data-action='back-to-review']")).toBeVisible();
  await drawer.locator("[data-apply-question-heading]").click();
  await expect(editor.locator("h2").filter({ hasText: /^Fix it$/ })).toHaveCount(1);
  await expect(drawer.locator("[data-question-heading-form]")).toBeVisible();
  await drawer.locator("[data-health-standard-cancel='question-headings']").click();
  await expect(drawer.locator("[data-health-standards]")).toBeVisible();
  await expect(drawer.locator("[data-action='back-to-review']")).toBeVisible();
  await expect(drawer.locator('[data-health-standard="question-headings"]')).toContainText("Suggestion");
  await drawer.locator("[data-health-standard-action='question-headings']").click();
  await drawer.locator("[data-heading-question]").fill("How do I fix it?");
  await drawer.locator("[data-apply-question-heading]").click();
  await expect(editor.locator("h2").nth(1)).toHaveText("How do I fix it?");
  await expect(editor.locator("h2").filter({ hasText: /^Fix it$/ })).toHaveCount(0);
  await expect(editor.locator("h2").nth(0)).toHaveText("What's going wrong");
  await surface("review");
  await action("issues");
  await expect(drawer.locator('[data-health-standard="question-headings"]')).toContainText("Met");
  await expect(drawer.locator("[data-health-standard-action='question-headings']")).toHaveCount(0);
  await expect(drawer.locator('[data-health-standard="key-takeaways"]')).toContainText("Met");
  await expect(drawer).toContainText("0 blockers");
  await action("close-drawer");
  await surface("preview");
  await expect(canvas).toContainText("What's going wrong");
  await expect(canvas).toContainText("How do I fix it?");
  const quickAnswer = canvas.locator("[data-article-reading='quick-answer']");
  await expect(quickAnswer.locator("h2")).toHaveText("Quick answer");
  await expect(quickAnswer.locator("h2")).toHaveAttribute("data-preview-component", "SectionTitle");
  await expect(quickAnswer.locator("p").first()).toHaveText("Password reset helps you sign in again.");
  await expect(quickAnswer.locator("p").first()).toHaveAttribute("data-preview-component", "BodyText");
  await expect(quickAnswer.locator("p[data-list-kind='unordered']")).toHaveText("sign in again");
  await expect(quickAnswer).toHaveAttribute("data-preview-support", "supported");
  await expect(canvas.locator(".pattern-block--quick-answer")).toHaveCount(0);
  await expect(canvas.locator("[data-preview-support='browser-local']")).toHaveCount(0);
  await expect(p.locator("[data-preview-support-legend]")).toBeHidden();
  await expect(canvas).not.toContainText("Find the setting or screen involved.");
  await expect(canvas).not.toContainText("Describe the symptom the reader can recognize.");
  await p.reload();
  await surface("preview");
  await expect(canvas).not.toContainText("Find the setting or screen involved.");
  await surface("write");
  await expect(editor).toContainText("Find the setting or screen involved.");
  await editor.locator("[data-template-guidance]").first().click();
  await p.keyboard.type("Noted");
  await expect(editor.locator("p").first()).not.toHaveAttribute("data-template-guidance");
  await surface("review");
  await action("issues");
  await expect(drawer).toContainText("Preview stale");
  await expect(drawer).toContainText("1 blocker");
  await expect(drawer.locator('[data-health-standard="key-takeaways"]')).toContainText("Met");
  await expect(drawer.locator('[data-health-standard="question-headings"]')).toContainText("Met");
  await expect(drawer.locator("[data-health-standard-action='question-headings']")).toHaveCount(0);
  await action("back-to-review");
  const blockedDownload = p.locator("[data-review-bundle-download]");
  await expect(blockedDownload).toBeDisabled();
  await expect(blockedDownload).toContainText("must be fixed before this download");
  await click(".review-dialog__technical summary");
  await action("export-package");
  await expect(drawer.locator("[data-image-handoff-download]")).toBeDisabled();
  await expect(drawer.locator("[data-image-handoff-download]")).toContainText("must be fixed before this download");
  await expect(drawer.locator("[data-package-download]")).toBeDisabled();
  await expect(drawer.locator("[data-package-download]")).toContainText("must be fixed before this download");
  await action("close-drawer");
  await surface("preview");
  await action("refresh-preview");
  await surface("review");
  const readyDownload = p.locator("[data-review-bundle-download]");
  await expect(readyDownload).toBeEnabled();
  const [goalDownload] = await Promise.all([
    p.waitForEvent("download"),
    readyDownload.click(),
  ]);
  const goalPath = resolve(".artifacts/walkthrough/goal-review.html");
  await goalDownload.saveAs(goalPath);
  const goalHtml = await readFile(goalPath, "utf8");
  const goalKinds = goalHtml.slice(goalHtml.indexOf('id="section-kinds"'), goalHtml.indexOf('id="images"'));
  assert.match(goalKinds, /<li>Steps<\/li>/);
  assert.match(goalKinds, /<li>Bullets<\/li>/);
  assert.match(goalKinds, /<li>Quick answer \/ key takeaways<\/li>/);
  assert.doesNotMatch(goalKinds, /Find the setting or screen involved/);
  assert.doesNotMatch(goalHtml, /<script/i);
  const goalChanged = goalHtml.slice(goalHtml.indexOf('id="comparison"'), goalHtml.indexOf('id="section-kinds"'));
  assert.doesNotMatch(goalChanged, /<li>Steps<\/li>|<li>Bullets<\/li>/);
  await p.evaluate((summary) => localStorage.setItem("folio.demo.guides.draft-summary.v1", JSON.stringify(summary)), {
    schema_version: "minimus-folio-draft-summary.v1",
    saved_at: "2026-12-05T18:00:00.000Z",
    title: "Untitled how-to article",
    start_kind: "template",
    article_health: { blockers: 0, warnings: 0, coverage: "complete" },
    preview_state: "never_built",
    review_state: "draft",
    section_instances: [],
  });
  await p.goto(origin + "/?draft=template");
  await expect(p.locator("[data-writer-title]")).toHaveText("Untitled how-to article");
  await expect(editor).toContainText("Before you begin");
  await expect(editor).not.toContainText("What's going wrong");
  await p.goto(origin + "/?draft=fix-a-problem");
  await expect(editor).toContainText("What's going wrong");
  await expect(editor).not.toContainText("Before you begin");
  await p.goto(origin + "/?draft=blank");
  await expect(editor).not.toContainText("Before you begin");
  await expect(editor).not.toContainText("What's going wrong");
  await p.goto(origin + guides[0].path);
  await expect(p.locator("[data-writer-title]")).toHaveText(guides[0].title);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
});

test("Storyblok plugin exports Richtext v2, custom flat Bloks, and round-trips imports safely", () => {
  const assets = [
    { id: "toolbar", title: "Writer toolbar", alt: "Writer toolbar controls", src: "/assets/toolbar.png" },
  ];
  const preservedBlok = {
    _uid: "sb-custom-hero-1",
    component: "pricing_banner",
    headline: "Custom space component",
    cta_label: "Learn more",
  };
  const sampleDoc = {
    type: "doc",
    content: [
      { type: "paragraph", attrs: { templateGuidance: true }, content: [{ type: "text", text: "Prompt to ignore" }] },
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Getting started" }] },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Read the " },
          { type: "text", text: "guide", marks: [{ type: "bold" }, { type: "link", attrs: { href: "/guides/intro" } }] },
          { type: "text", text: " or " },
          { type: "text", text: "email us", marks: [{ type: "link", attrs: { href: "mailto:help@writer.invalid" } }] },
          { type: "text", text: " " },
          { type: "text", text: "bad", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
        ],
      },
      {
        type: "orderedList",
        attrs: { start: 2 },
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Second step" }] }] },
        ],
      },
      { type: "assetBlock", attrs: { assetId: "toolbar", title: "Writer toolbar", alt: "Writer toolbar controls", src: "/assets/toolbar.png" } },
      { type: "patternBlock", attrs: { patternType: "warning", message: "Back up your draft first.", patternData: {} } },
      {
        type: "patternBlock",
        attrs: {
          patternType: "quick-answer",
          message: "",
          patternData: { featureName: "Exports", readerOutcome: "move drafts cleanly", importantLimit: "Offline only" },
        },
      },
      {
        type: "managedBlock",
        attrs: {
          managedId: "sb-custom-hero-1",
          sourceComponent: "pricing_banner",
          title: "pricing_banner",
          rawSource: JSON.stringify(preservedBlok),
        },
      },
    ],
  };

  // 1. Generic Storyblok Richtext v2 export
  const rt = compileStoryblokRichtext({ title: "Storyblok Guide", document: sampleDoc, assets });
  assert.equal(rt.type, "doc");
  assert.ok(!JSON.stringify(rt).includes("Prompt to ignore"), "template guidance must be excluded");
  assert.ok(!JSON.stringify(rt).includes("javascript:"), "unsafe link must be stripped");
  const ol = rt.content.find((node) => node.type === "ordered_list");
  assert.ok(ol, "orderedList must convert to snake_case ordered_list");
  assert.equal(ol.attrs.order, 2);
  assert.equal(ol.content[0].type, "list_item");
  const para = rt.content.find((node) => node.type === "paragraph");
  const emailNode = para.content.find((n) => n.text === "email us");
  assert.equal(emailNode.marks[0].attrs.linktype, "email");
  assert.equal(emailNode.marks[0].attrs.href, "help@writer.invalid");
  const imgNode = rt.content.find((node) => node.type === "image");
  assert.equal(imgNode.attrs.src, "/assets/toolbar.png");
  const blokNode = rt.content.find((node) => node.type === "blok");
  assert.equal(blokNode.attrs.body[0].component, "pricing_banner");

  // 2. Round-trip Storyblok Richtext v2 import
  const rtWithInlineImageAndUnsupported = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Hello ", marks: [{ type: "bold" }, { type: "strike" }, { type: "code" }] },
          { type: "image", attrs: { src: "/assets/toolbar.png", alt: "Toolbar" } },
          { type: "text", text: "Email", marks: [{ type: "link", attrs: { href: "docs@writer.invalid", linktype: "email" } }] },
        ],
      },
      { type: "bullet_list", content: [{ type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "Item one" }] }] }] },
      { type: "code_block", content: [{ type: "text", text: "const x = 1;" }] },
    ],
  };
  const importedRt = parseImportedDraftJSON(JSON.stringify(rtWithInlineImageAndUnsupported));
  assert.equal(importedRt.ok, true);
  assert.equal(importedRt.sourceFormat, "storyblok-richtext");
  assert.ok(importedRt.document.content.some((n) => n.type === "assetBlock" && n.attrs.src === "/assets/toolbar.png"));
  assert.ok(importedRt.document.content.some((n) => n.type === "bulletList"));
  assert.ok(!JSON.stringify(importedRt.document).includes('"strike"'));
  assert.ok(!JSON.stringify(importedRt.document).includes('"codeBlock"'));
  assert.ok(JSON.stringify(importedRt.document).includes("mailto:docs@writer.invalid"));

  // 3. Flat Storyblok Blok export with custom mapping + prototype-pollution safety
  const validated = validateStoryblokMapping('{"__proto__":{"polluted":true},"pageComponent":"help_doc","body":{"component":"prose_item","field":"rich_body"}}');
  assert.equal(validated.ok, true);
  assert.equal(({}).polluted, undefined);
  assert.equal(validated.mapping.pageComponent, "help_doc");
  assert.equal(validated.mapping.body.component, "prose_item");
  assert.equal(validateStoryblokMapping("{bad json").ok, false);

  const bloksPayload = compileStoryblokBloks({
    documentId: "sb-test",
    title: "Storyblok Guide",
    document: sampleDoc,
    assets,
    mapping: validated.mapping,
  });
  assert.equal(bloksPayload.story.name, "Storyblok Guide");
  assert.equal(bloksPayload.story.content.component, "help_doc");
  const bodyBloks = bloksPayload.story.content.body;
  assert.ok(bodyBloks.every((b) => typeof b._uid === "string" && typeof b.component === "string" && !("fields" in b)));
  assert.ok(bodyBloks.some((b) => b.component === "prose_item" && b.rich_body?.type === "doc"));
  assert.ok(bodyBloks.some((b) => b.component === "callout_block" && b.kind === "warning"));
  assert.ok(bodyBloks.some((b) => b.component === "quick_answer" && b.feature_name === "Exports"));
  assert.deepEqual(bodyBloks.find((b) => b.component === "pricing_banner"), preservedBlok);
  assert.equal(storyblokExportFilename("Storyblok Guide", "richtext"), "minimus-folio-storyblok-guide-storyblok-richtext.json");
  assert.equal(storyblokExportFilename("Storyblok Guide", "bloks"), "minimus-folio-storyblok-guide-storyblok-bloks.json");

  // 4. Storyblok Story import round-trip preserving unknown custom bloks verbatim
  const importedStory = parseImportedDraftJSON(JSON.stringify(bloksPayload), { storyblokMapping: validated.mapping });
  assert.equal(importedStory.ok, true);
  assert.equal(importedStory.sourceFormat, "storyblok-story");
  assert.equal(importedStory.title, "Storyblok Guide");
  const managed = importedStory.document.content.find((n) => n.type === "managedBlock");
  assert.ok(managed, "unknown Storyblok blok must import as managedBlock");
  assert.equal(managed.attrs.sourceComponent, "pricing_banner");
  assert.deepEqual(JSON.parse(managed.attrs.rawSource), preservedBlok);

  // Re-exporting imported Storyblok Story preserves the unknown custom blok verbatim!
  const reExported = compileStoryblokBloks({
    documentId: "sb-test",
    title: importedStory.title,
    document: importedStory.document,
    assets,
    mapping: validated.mapping,
  });
  assert.deepEqual(reExported.story.content.body.find((b) => b.component === "pricing_banner"), preservedBlok);
  assert.ok(DEFAULT_STORYBLOK_BLOK_MAPPING.pageComponent === "article");
});

test("Browser Storyblok export/import plugin and stability regressions", async (t) => {
  await mkdir(output, { recursive: true });
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  const external = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(origin) && !u.startsWith("data:") && !u.startsWith("blob:")) external.push(u);
  });

  await p.goto(origin);
  p.setDefaultTimeout(8000);
  const editor = p.locator("[data-writer-editor] .ProseMirror");
  const drawer = p.locator("[data-drawer]");
  await expect(editor).toBeVisible();

  // Regression check 1: Bundled toolbar asset should NOT trigger image_asset_unknown warning
  await p.locator('[data-action="insert-image"]:visible').click();
  await drawer.locator('[data-asset-choice="toolbar"]').click();
  await expect(editor.locator(".writer-asset")).toHaveCount(1);
  await p.locator('[data-surface="review"]').click();
  await p.locator('[data-action="issues"]:visible').click();
  await p.getByRole("button", { name: "Check again" }).click();
  await expect(drawer).not.toContainText("not in the current asset list");
  await p.locator('[data-action="back-to-review"]:visible').click();

  // Storyblok export drawer: Richtext v2 + Custom Blok mapping
  await p.locator("[data-storyblok-plugin] summary").click();
  await p.locator('[data-action="storyblok-export"]:visible').click();
  await expect(drawer).toContainText("Storyblok export");
  const rtText = await drawer.locator("[data-storyblok-json]").textContent();
  const rtParsed = JSON.parse(rtText);
  assert.equal(rtParsed.type, "doc");
  assert.ok(rtParsed.content.some((n) => n.type === "image"));

  await drawer.locator('[data-storyblok-mode="bloks"]').click();
  // Mapping preset updates visual fields & generated JSON
  await drawer.locator('[data-storyblok-preset="help-center"]').click();
  await expect(drawer.locator('[data-storyblok-field-input="pageComponent"]')).toHaveValue("help_article");
  const presetBloks = JSON.parse(await drawer.locator("[data-storyblok-json]").textContent());
  assert.equal(presetBloks.story.content.component, "help_article");
  assert.ok(presetBloks.story.content.body.some((b) => b.component === "body_text"));

  // Editing visual input updates generated JSON without hand-editing raw JSON
  await drawer.locator('[data-storyblok-field-input="pageComponent"]').fill("custom_doc");
  const visualBloks = JSON.parse(await drawer.locator("[data-storyblok-json]").textContent());
  assert.equal(visualBloks.story.content.component, "custom_doc");

  // Editing raw JSON textarea also works and syncs back to visual fields
  const mappingTextarea = drawer.locator("[data-storyblok-mapping-input]");
  const customMap = { ...DEFAULT_STORYBLOK_BLOK_MAPPING, pageComponent: "kb_article" };
  await mappingTextarea.fill(JSON.stringify(customMap, null, 2));
  await expect(drawer.locator('[data-storyblok-field-input="pageComponent"]')).toHaveValue("kb_article");
  const bloksText = await drawer.locator("[data-storyblok-json]").textContent();
  const bloksParsed = JSON.parse(bloksText);
  assert.equal(bloksParsed.story.content.component, "kb_article");
  assert.ok(bloksParsed.story.content.body.every((b) => typeof b._uid === "string" && typeof b.component === "string"));

  // Paste import tab inside Storyblok drawer
  await drawer.locator('[data-storyblok-tab="import"]').click();
  const pastedStory = {
    story: {
      name: "Pasted Storyblok Draft",
      content: {
        _uid: "paste-page-1",
        component: "kb_article",
        title: "Pasted Storyblok Draft",
        body: [
          {
            _uid: "paste-body-1",
            component: "richtext_block",
            content: {
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Pasted directly from Storyblok." }] }],
            },
          },
          { _uid: "paste-cta-1", component: "cta_card", label: "Try now" },
        ],
      },
    },
  };
  await drawer.locator("[data-storyblok-import-input]").fill(JSON.stringify(pastedStory));
  await expect(drawer.locator("[data-storyblok-import-preview]")).toContainText("1 custom blok preserved verbatim");
  await drawer.locator("[data-storyblok-import-submit]").click();
  await expect(p.locator("[data-writer-title]")).toHaveText("Pasted Storyblok Draft");
  await expect(editor).toContainText("Pasted directly from Storyblok.");
  await expect(editor).toContainText("cta_card");

  // Regression check 2: Schema-invalid JSON import fails gracefully without destroying the editor
  await p.locator('[data-action="articles"]:visible').click();
  await p.locator("[data-import-draft-input]").setInputFiles({
    name: "invalid-schema.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ type: "doc", content: [{ type: "nonexistentWidget" }] })),
  });
  await expect(p.locator("[data-import-feedback]")).toBeVisible();
  await expect(p.locator("[data-import-feedback]")).toContainText("not supported");

  // Storyblok Story JSON import preserving unknown custom blok as protected content
  const importedStoryPayload = {
    story: {
      name: "Imported Storyblok Article",
      content: {
        _uid: "page-1",
        component: "kb_article",
        title: "Imported Storyblok Article",
        body: [
          { _uid: "h-1", component: "heading_block", text: "Overview", level: 2 },
          {
            _uid: "b-1",
            component: "richtext_block",
            content: {
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Storyblok round-trip body." }] }],
            },
          },
          { _uid: "custom-99", component: "promo_banner", badge: "New" },
        ],
      },
    },
  };
  await p.locator("[data-import-draft-input]").setInputFiles({
    name: "storyblok-story.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(importedStoryPayload)),
  });
  await expect(p.locator("[data-writer-title]")).toHaveText("Imported Storyblok Article");
  await expect(editor).toContainText("Storyblok round-trip body.");
  await expect(editor).toContainText("promo_banner");

  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
});

test("Markdown import and multi-draft library store work safely", () => {
  const md = [
    "---",
    'title: "Frontmatter Fallback"',
    "---",
    "# Importing Markdown Drafts",
    "",
    "Write with **bold**, *italic*, <u>underlined</u>, `inline code`, [safe link](/guides/intro), and [bad link](javascript:alert(1)).",
    "",
    "## Steps to follow",
    "",
    "2. First numbered item",
    "   - Nested bullet",
    "3. Second item with escaped \\*stars\\*",
    "",
    "#### Deep heading becomes H3",
    "",
    "![Toolbar preview](/assets/toolbar.png)",
    "",
    "> **Warning:** Always review before sharing.",
    "",
    "> Regular quote block.",
    "",
    "```js",
    "const ok = true;",
    "```",
    "",
    "---",
    "<!-- comment to ignore -->",
  ].join("\n");

  const imported = parseImportedDraftFile(md, { filename: "guide.md" });
  assert.equal(imported.ok, true);
  assert.equal(imported.sourceFormat, "markdown");
  assert.equal(imported.title, "Importing Markdown Drafts");
  assert.equal(imported.documentId, null);
  const content = imported.document.content;
  assert.ok(!JSON.stringify(content).includes("javascript:"), "unsafe link must be stripped");
  assert.ok(!JSON.stringify(content).includes('"codeBlock"'), "codeBlock must not be emitted");
  assert.ok(!JSON.stringify(content).includes('"horizontalRule"'), "horizontalRule must not be emitted");
  assert.ok(content.some((n) => n.type === "heading" && n.attrs?.level === 2));
  assert.ok(content.some((n) => n.type === "heading" && n.attrs?.level === 3));
  assert.ok(content.some((n) => n.type === "orderedList" && n.attrs?.start === 2));
  assert.ok(content.some((n) => n.type === "assetBlock" && n.attrs?.src === "/assets/toolbar.png"));
  assert.ok(content.some((n) => n.type === "patternBlock" && n.attrs?.patternType === "warning" && n.attrs?.message === "Always review before sharing."));
  assert.ok(content.some((n) => n.type === "blockquote"));
  assert.ok(JSON.stringify(content).includes("escaped *stars*"));

  // Round-trip compileArticleMarkdown -> parseImportedMarkdown
  const reMarkdown = compileArticleMarkdown({ title: imported.title, document: imported.document });
  const roundTripped = parseImportedMarkdown(reMarkdown, { filename: "roundtrip.md" });
  assert.equal(roundTripped.ok, true);
  assert.equal(roundTripped.title, "Importing Markdown Drafts");
  assert.ok(roundTripped.document.content.some((n) => n.type === "patternBlock" && n.attrs?.patternType === "warning"));
  assert.equal(roundTripped.document.content.filter((n) => n.type === "patternBlock" && n.attrs?.patternType === "warning").length, 1);

  const sectionDoc = {
    type: "doc",
    content: [
      {
        type: "patternBlock",
        attrs: {
          patternType: "quick-answer",
          patternData: { featureName: "Drafts", readerOutcome: "stay in this browser", importantLimit: "Clearing storage removes them." },
        },
      },
      {
        type: "patternBlock",
        attrs: {
          patternType: "faq-group",
          patternData: { entries: [{ question: "Where is it saved?", answer: "In this browser." }] },
        },
      },
      {
        type: "patternBlock",
        attrs: {
          patternType: "navigation-procedure",
          patternData: { startingArea: "Review", destination: "Export", action: "Download Markdown", screenshot: "toolbar", relatedArticle: "/review" },
        },
      },
      {
        type: "patternBlock",
        attrs: {
          patternType: "summary-with-steps",
          patternData: {
            summary: "Show detailed steps",
            summaryCards: [{ heading: "Check the draft", body: "Open Review first.", assetId: "toolbar" }],
            steps: [{ instruction: "Open Review", assetId: "" }, { instruction: "Download the file", assetId: "toolbar" }],
          },
        },
      },
      {
        type: "patternBlock",
        attrs: {
          patternType: "summary-card",
          patternData: { heading: "Summary", body: "One card.", assetId: "toolbar" },
        },
      },
      {
        type: "patternBlock",
        attrs: {
          patternType: "expandable-detail",
          patternData: { variant: "how-why", title: "Why it saves", summary: "", body: "The browser keeps it.", purpose: "So a reload works.", whatToAdd: "" },
        },
      },
      {
        type: "patternBlock",
        attrs: {
          patternType: "step-by-step",
          patternData: { summary: "Show detailed steps", steps: [{ instruction: "Write the step", assetId: "" }, { instruction: "Read it back", assetId: "" }] },
        },
      },
      {
        type: "patternBlock",
        attrs: { patternType: "warning", message: "Copy your text before you reset." },
      },
    ],
  };
  const sectionMarkdown = compileArticleMarkdown({ title: "Section round trip", document: sectionDoc, assets: catalog.assets });
  assert.match(sectionMarkdown, /minimus-folio-section:quick-answer/);
  assert.match(sectionMarkdown, /### Quick answer/);
  assert.match(sectionMarkdown, /> \*\*Warning:\*\* Copy your text before you reset\./);
  const sectionImport = parseImportedMarkdown(sectionMarkdown, { filename: "sections.md" });
  assert.equal(sectionImport.ok, true);
  const restored = sectionImport.document.content.filter((node) => node.type === "patternBlock");
  assert.deepEqual(restored.map((node) => node.attrs.patternType), [
    "quick-answer", "faq-group", "navigation-procedure", "summary-with-steps", "summary-card", "expandable-detail", "step-by-step", "warning",
  ]);
  assert.equal(restored[0].attrs.patternData.featureName, "Drafts");
  assert.equal(restored[0].attrs.patternData.importantLimit, "Clearing storage removes them.");
  assert.equal(restored[1].attrs.patternData.entries[0].question, "Where is it saved?");
  assert.equal(restored[2].attrs.patternData.destination, "Export");
  assert.equal(restored[2].attrs.patternData.screenshot, "toolbar");
  assert.equal(restored[3].attrs.patternData.summaryCards[0].heading, "Check the draft");
  assert.equal(restored[3].attrs.patternData.steps[1].instruction, "Download the file");
  assert.equal(restored[4].attrs.patternData.assetId, "toolbar");
  assert.equal(restored[5].attrs.patternData.variant, "how-why");
  assert.equal(restored[5].attrs.patternData.purpose, "So a reload works.");
  assert.equal(restored[6].attrs.patternData.steps[0].instruction, "Write the step");
  assert.equal(restored[7].attrs.message, "Copy your text before you reset.");
  const ordinaryHeading = parseImportedMarkdown("### Quick answer\n\nThis stays a heading.\n", { filename: "plain.md" });
  assert.ok(ordinaryHeading.document.content.some((node) => node.type === "heading" && node.content?.[0]?.text === "Quick answer"));
  assert.ok(!ordinaryHeading.document.content.some((node) => node.type === "patternBlock"));

  // Multi-draft library storage tests
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const demo = createDemoStorage(storage);
  const first = createCustomDraftEntry([], { title: "Alpha Guide", now: "2026-12-06T10:00:00.000Z" });
  assert.ok(isCustomDraftId(first.id));
  upsertCustomDraftEntry(storage, first);
  const second = createCustomDraftEntry(readDraftLibrary(storage), { title: "Alpha Guide", now: "2026-12-06T10:00:00.000Z" });
  assert.notEqual(second.id, first.id);
  upsertCustomDraftEntry(storage, { ...second, updatedAt: "2026-12-06T11:00:00.000Z" });
  const listed = readDraftLibrary(storage);
  assert.equal(listed.length, 2);
  assert.equal(listed[0].id, second.id, "newest updated draft must appear first");
  demo.setItem(demoStorageKey(first.id, "title"), "Alpha Guide");
  demo.setItem(demoStorageKey(first.id, "tiptap-v1"), '{"type":"doc","content":[]}');
  deleteCustomDraftEntry(storage, demo, first.id);
  assert.equal(readDraftLibrary(storage).length, 1);
  assert.equal(demo.getItem(demoStorageKey(first.id, "title")), null);
  assert.equal(demo.getItem(demoStorageKey(first.id, "tiptap-v1")), null);

  const capped = new Map();
  const cappedStorage = {
    getItem: (k) => (capped.has(k) ? capped.get(k) : null),
    setItem: (k, v) => capped.set(k, String(v)),
    removeItem: (k) => capped.delete(k),
  };
  const cappedDemo = createDemoStorage(cappedStorage);
  const seeded = [];
  for (let index = 0; index < 50; index += 1) {
    const entry = createCustomDraftEntry(readDraftLibrary(cappedStorage), {
      title: index === 0 ? "Oldest draft" : `Draft ${index}`,
      now: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    });
    upsertCustomDraftEntry(cappedStorage, { ...entry, updatedAt: entry.createdAt });
    cappedDemo.setItem(demoStorageKey(entry.id, "title"), entry.title);
    seeded.push(entry);
  }
  const newest = createCustomDraftEntry(readDraftLibrary(cappedStorage), {
    title: "Newest draft",
    now: "2026-12-06T12:00:00.000Z",
  });
  const limited = upsertCustomDraftEntry(cappedStorage, newest, cappedDemo, { keepIds: [seeded[0].id] });
  assert.equal(limited.drafts.length, 50);
  assert.equal(limited.dropped.length, 1);
  assert.equal(limited.dropped[0].title, "Draft 1");
  assert.equal(draftLimitNotice(limited.dropped), ` Removed "Draft 1" to keep the 50 newest drafts.`);
  assert.equal(cappedDemo.getItem(demoStorageKey(limited.dropped[0].id, "title")), null);
  assert.ok(readDraftLibrary(cappedStorage).some((entry) => entry.id === seeded[0].id));
  assert.ok(readDraftLibrary(cappedStorage).some((entry) => entry.title === "Newest draft"));
});

test("Browser multi-draft library and Markdown (.md) import", async (t) => {
  await mkdir(output, { recursive: true });
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  const external = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("request", (r) => {
    const u = r.url();
    if (!u.startsWith(origin) && !u.startsWith("data:") && !u.startsWith("blob:")) external.push(u);
  });

  await p.goto(origin);
  const editor = p.locator("[data-writer-editor] .ProseMirror");
  await expect(editor).toBeVisible();

  // 1. Import a Markdown (.md) file -> lands in a new custom draft in My drafts
  const sampleMd = [
    "# Markdown Imported Article",
    "",
    "Welcome to **Minimus Folio**.",
    "",
    "## Next steps",
    "",
    "- First bullet item",
    "- Second bullet item",
    "",
    "> **Warning:** Keep backups.",
  ].join("\n");
  await p.locator('[data-action="articles"]:visible').click();
  await p.locator("[data-import-draft-input]").setInputFiles({
    name: "imported-guide.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(sampleMd),
  });
  await expect(p.locator("[data-writer-title]")).toHaveText("Markdown Imported Article");
  await expect(editor).toContainText("Welcome to Minimus Folio.");
  await expect(editor).toContainText("Keep backups.");

  // Reloading keeps the custom draft open via /?draft=draft-...
  await p.reload();
  await expect(p.locator("[data-writer-title]")).toHaveText("Markdown Imported Article");
  await expect(editor).toContainText("First bullet item");

  // 2. Create a second blank draft, duplicate it, switch back, and delete a draft
  await p.locator('[data-action="articles"]:visible').click();
  await expect(p.locator("[data-custom-draft-card]")).toHaveCount(1);
  await p.locator('[data-action="new-custom-draft"]:visible').click();
  const starter = p.locator("[data-started-by]");
  await expect(starter).toBeVisible();
  await starter.locator("[data-started-by-name]").fill("Ada");
  await starter.locator("[data-started-by-save]").click();
  await expect(starter).toBeHidden();
  await p.locator('[data-surface="review"]:visible').click();
  await p.locator('[data-action="activity"]:visible').click();
  await expect(p.locator("[data-drawer]")).toContainText("Started by");
  await expect(p.locator("[data-drawer]")).toContainText("Ada · Writer");
  await p.locator('[data-action="close-drawer"]:visible').click();
  await p.reload();
  await expect(p.locator("[data-writer-title]")).toBeVisible();
  await expect(starter).toBeHidden();
  await p.locator("[data-writer-title]").fill("Second Custom Draft");
  await editor.click();
  await p.keyboard.type("Second draft body text.");
  await expect(p.locator("[data-save-state]").first()).toHaveText("Saved in this browser");

  await p.locator('[data-action="articles"]:visible').click();
  await expect(p.locator("[data-custom-draft-card]")).toHaveCount(2);
  await p.locator('[data-action="duplicate-current-draft"]:visible').click();
  await expect(p.locator("[data-writer-title]")).toHaveText("Second Custom Draft (copy)");
  await expect(editor).toContainText("Second draft body text.");

  // Switch back to the Markdown draft, then delete the duplicated copy
  await p.locator('[data-action="articles"]:visible').click();
  await expect(p.locator("[data-custom-draft-card]")).toHaveCount(3);
  const copyCard = p.locator("[data-custom-draft-card]").filter({ hasText: "Second Custom Draft (copy)" });
  p.once("dialog", (d) => d.accept());
  await copyCard.locator("[data-delete-custom-draft]").click();
  await expect(p.locator("[data-custom-draft-card]")).toHaveCount(2);

  const mdCard = p.locator("[data-custom-draft-card]").filter({ hasText: "Markdown Imported Article" });
  await mdCard.locator("[data-open-custom-draft]").click();
  await expect(p.locator("[data-writer-title]")).toHaveText("Markdown Imported Article");
  await expect(editor).toContainText("Welcome to Minimus Folio.");

  await p.evaluate(() => {
    const drafts = [];
    for (let index = 0; index < 50; index += 1) {
      const minute = String(index).padStart(2, "0");
      drafts.push({
        id: `draft-seed-${index}`,
        title: index === 0 ? "Oldest stored draft" : `Stored draft ${index}`,
        createdAt: index === 0 ? "2020-01-01T00:00:00.000Z" : `2026-01-01T00:${minute}:00.000Z`,
        updatedAt: index === 0 ? "2020-01-01T00:00:00.000Z" : `2026-01-01T00:${minute}:00.000Z`,
      });
    }
    localStorage.setItem("folio.demo.guides.draft-library.v1", JSON.stringify({ version: 1, drafts }));
    localStorage.setItem("folio.demo.guides.draft-seed-0.title", "Oldest stored draft");
  });
  await p.reload();
  await expect(p.locator("[data-articles-dialog]")).toBeVisible();
  await p.locator('[data-action="new-custom-draft"]:visible').click();
  await expect(p.locator("[data-toast]")).toContainText('Removed "Oldest stored draft" to keep the 50 newest drafts.');
  await expect.poll(() => p.evaluate(() => localStorage.getItem("folio.demo.guides.draft-seed-0.title"))).toBe(null);

  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
});

const memoryStorage = () => {
  const mem = new Map();
  return {
    getItem: (key) => (mem.has(key) ? mem.get(key) : null),
    setItem: (key, value) => mem.set(key, String(value)),
    removeItem: (key) => mem.delete(key),
  };
};

const reviewImportText = ({ id, title, body = "Imported body." }) => JSON.stringify({
  schema_version: "minimus-folio-local-review.v1",
  article: { title, local_document_id: id },
  document: {
    format: "tiptap-json",
    value: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: body }] }],
    },
  },
});

test("Center registry: review JSON import keeps reset-password across reload", () => {
  const storage = memoryStorage();
  const imported = placeImportedDraft({
    rawText: reviewImportText({ id: "reset-password", title: "Reset your password" }),
    filename: "reset-password.json",
    storage,
    now: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.placement, "center");
  assert.equal(imported.documentId, "reset-password");
  assert.equal(isCenterArticleId("reset-password"), true);
  assert.equal(isCustomDraftId(imported.documentId), false);
  const reloaded = readCenterLibrary(storage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].id, "reset-password", "reload must show reset-password, not a new draft- id");
  assert.equal(readDraftLibrary(storage).some((entry) => entry.id === "reset-password" || isCustomDraftId(entry.id)), false);
  assert.equal(CENTER_LIBRARY_KEY, "folio.demo.guides.center-library.v1");
  assert.notEqual(CENTER_LIBRARY_KEY, DRAFT_LIBRARY_KEY);
  assert.equal(storage.getItem(DRAFT_LIBRARY_KEY), null);
  assert.match(storage.getItem(CENTER_LIBRARY_KEY), /"reset-password"/u);
});

test("Center registry: sample-guide id keeps the starter replace confirm", () => {
  const storage = memoryStorage();
  const existingTitle = guides.find((guide) => guide.id === "existing").title;
  const imported = placeImportedDraft({
    rawText: reviewImportText({ id: "existing", title: "Imported existing" }),
    filename: "existing.json",
    storage,
    hasStoredDraft: (id) => id === "existing",
    now: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.placement, "starter");
  assert.equal(imported.documentId, "existing");
  assert.equal(imported.needsConfirm, true);
  assert.equal(
    imported.confirmMessage,
    `Replace the saved draft in "${existingTitle}" with "Imported existing"?`,
  );
  assert.equal(isCenterArticleId("existing"), false);
  assert.equal(readCenterLibrary(storage).length, 0);
  assert.equal(storage.getItem(CENTER_LIBRARY_KEY), null);

  const accepted = placeImportedDraft({
    rawText: reviewImportText({ id: "existing", title: "Imported existing" }),
    filename: "existing.json",
    storage,
    hasStoredDraft: (id) => id === "existing",
    confirmed: true,
    now: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.documentId, "existing");
  assert.equal(accepted.placement, "starter");
  assert.equal(readCenterLibrary(storage).length, 0);
  assert.equal(readDraftLibrary(storage).length, 0);
});

test("Center registry: Markdown import mints a scratch draft id", () => {
  const storage = memoryStorage();
  const imported = placeImportedDraft({
    rawText: "# Reset a password\n\nSend a new one.\n",
    filename: "reset.md",
    storage,
    now: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.placement, "scratch");
  assert.match(imported.documentId, /^draft-[a-z0-9-]+$/u);
  assert.equal(isCustomDraftId(imported.documentId), true);
  assert.equal(isCenterArticleId(imported.documentId), false);
  assert.equal(readDraftLibrary(storage).some((entry) => entry.id === imported.documentId), true);
  assert.equal(readCenterLibrary(storage).length, 0);
});

test("Center registry: scratch cap leaves the center article in place", () => {
  const storage = memoryStorage();
  const demo = createDemoStorage(storage);
  const imported = placeImportedDraft({
    rawText: reviewImportText({ id: "reset-password", title: "Reset your password" }),
    filename: "reset-password.json",
    storage,
    now: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(imported.documentId, "reset-password");
  demo.setItem(demoStorageKey("reset-password", "title"), "Reset your password");
  const seeded = [];
  for (let index = 0; index < 50; index += 1) {
    const entry = createCustomDraftEntry(readDraftLibrary(storage), {
      title: index === 0 ? "Oldest scratch" : `Scratch ${index}`,
      now: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    });
    upsertCustomDraftEntry(storage, { ...entry, updatedAt: entry.createdAt });
    demo.setItem(demoStorageKey(entry.id, "title"), entry.title);
    seeded.push(entry);
  }
  const newest = createCustomDraftEntry(readDraftLibrary(storage), {
    title: "Newest scratch",
    now: "2026-12-07T15:00:00.000Z",
  });
  const limited = upsertCustomDraftEntry(storage, newest, demo);
  assert.equal(limited.drafts.length, 50);
  assert.equal(limited.dropped.length, 1);
  assert.equal(limited.dropped[0].id, seeded[0].id);
  assert.equal(limited.dropped[0].title, "Oldest scratch");
  assert.equal(demo.getItem(demoStorageKey(seeded[0].id, "title")), null);
  assert.equal(readDraftLibrary(storage).some((entry) => entry.id === seeded[0].id), false);
  assert.equal(readDraftLibrary(storage).some((entry) => entry.id === "reset-password"), false);
  assert.equal(demo.getItem(demoStorageKey("reset-password", "title")), "Reset your password");
  const reloaded = readCenterLibrary(storage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].id, "reset-password");
});

test("Center registry: draft- id import stays on the scratch path", () => {
  const storage = memoryStorage();
  const imported = placeImportedDraft({
    rawText: reviewImportText({ id: "draft-from-review", title: "From review" }),
    filename: "draft-from-review.json",
    storage,
    now: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.placement, "scratch");
  assert.match(imported.documentId, /^draft-[a-z0-9-]+$/u);
  assert.notEqual(imported.documentId, "draft-from-review");
  assert.equal(isCustomDraftId(imported.documentId), true);
  assert.equal(isCenterArticleId("draft-from-review"), false);
  assert.equal(readCenterLibrary(storage).length, 0);
  assert.equal(readDraftLibrary(storage).some((entry) => entry.id === imported.documentId), true);
  assert.equal(readDraftLibrary(storage).some((entry) => entry.id === "draft-from-review"), false);
});

const ONE_PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const centerParagraph = (text) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const centerDocumentText = (document) => document?.content?.[0]?.content?.[0]?.text || "";

const centerReviewJSON = ({ id, title, body, notes, document }) => `${JSON.stringify({
  schema_version: "minimus-folio-local-review.v1",
  article: { title, local_document_id: id },
  document: { format: "tiptap-json", value: document || centerParagraph(body) },
  ...(notes ? { notes } : {}),
}, null, 2)}\n`;

const centerCatalogJSON = (articles) => `${JSON.stringify({ version: 1, articles }, null, 2)}\n`;

const centerRow = (id, path, category = "Account", updated = "2026-12-01T00:00:00.000Z") => ({
  id, path, category, updated,
});

const emptyImageStore = { get: async () => null };

const createNodeCenterFilesystem = (root, { rename: renameImpl } = {}) => ({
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
    if (renameImpl) return renameImpl(from, to);
    await mkdir(dirname(join(root, to)), { recursive: true });
    const { rename } = await import("node:fs/promises");
    await rename(join(root, from), join(root, to));
  },
  async list(relativePath) {
    try {
      return await readdir(join(root, relativePath));
    } catch (error) {
      if (error?.code === "ENOENT") return [];
      throw error;
    }
  },
});

const guardedThemeSave = async (input = {}) => {
  const filesystem = input.filesystem;
  let bytes = null;
  try {
    bytes = filesystem?.readFile ? await filesystem.readFile("theme.json") : null;
  } catch {
    bytes = null;
  }
  const backup = memoryThemeBackup();
  return saveCenterTheme({
    destinationVerified: true,
    requireBackup: true,
    saveBackup: backup.saveBackup,
    expected: bytes == null ? { state: "absent", bytes: null } : { state: bytes.byteLength ? "present" : "empty", bytes },
    ...input,
  });
};

const withCenterFixture = async (run) => {
  const root = await mkdtemp(join(tmpdir(), "minimus-folio-center-"));
  try {
    await mkdir(join(root, "articles"), { recursive: true });
    await mkdir(join(root, "images"), { recursive: true });
    return await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
};

const listRelativeFiles = async (root, directory = root) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listRelativeFiles(root, path));
    else files.push(relative(root, path));
  }
  return files;
};

const decisionNotes = {
  comments: [{
    id: "comment-1",
    quote: "Reset link",
    body: "Say where the link goes",
    location: "Intro",
    status: "open",
  }],
  activity: [{
    id: "activity-1",
    kind: "decision",
    title: "Decision note",
    body: "Keep this decision note",
    createdAt: "2026-12-07T12:00:00.000Z",
  }],
};

test("Center folder: save writes the sidecar, then renames the review file, then the catalog", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const previousReview = centerReviewJSON({
    id: "reset-password",
    title: "Reset your password",
    body: "Previous folder body.",
    notes: decisionNotes,
  });
  const previousCatalog = centerCatalogJSON([
    centerRow("reset-password", "/help/reset-password"),
  ]);
  const document = {
    type: "doc",
    content: [
      {
        type: "assetBlock",
        attrs: {
          assetId: `local-${hash.slice(0, 16)}`,
          localStaged: true,
          contentHash: hash,
          alt: "Diagram",
          title: "diagram.png",
          src: "blob:http://127.0.0.1/temp",
        },
      },
      { type: "paragraph", content: [{ type: "text", text: "See the diagram." }] },
    ],
  };
  const saveInput = (filesystem, opened) => ({
    filesystem,
    id: "reset-password",
    title: "Reset your password",
    document,
    notes: decisionNotes,
    images: [{ contentHash: hash, bytes: ONE_PIXEL_PNG, contentType: "image/png", filename: "diagram.png" }],
    expectedReviewHash: opened.articles[0].reviewHash,
    expectedCatalogRowHash: opened.articles[0].catalogRowHash,
    now: "2026-12-07T18:00:00.000Z",
  });

  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", "reset-password.json"), previousReview);
    await writeFile(join(root, "catalog.json"), previousCatalog);
    const filesystem = createNodeCenterFilesystem(root, {
      rename: (_from, to) => {
        throw new Error(`rename stopped: ${to}`);
      },
    });
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    await assert.rejects(
      () => saveCenterArticle(saveInput(filesystem, opened)),
      (error) => {
        assert.match(error.message, /articles\/reset-password\.json/u);
        return true;
      },
    );
    assert.deepEqual(await readFile(join(root, "images", hash)), ONE_PIXEL_PNG);
    assert.equal(await readFile(join(root, "articles", "reset-password.json"), "utf8"), previousReview);
    assert.equal(await readFile(join(root, "catalog.json"), "utf8"), previousCatalog);
  });

  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", "reset-password.json"), previousReview);
    await writeFile(join(root, "catalog.json"), previousCatalog);
    const filesystem = createNodeCenterFilesystem(root);
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    const saved = await saveCenterArticle(saveInput(filesystem, opened));
    assert.equal(saved.ok, true);
    assert.equal(saved.wrote, true);
    assert.equal(saved.conflict, false);
    const review = JSON.parse(await readFile(join(root, "articles", "reset-password.json"), "utf8"));
    assert.equal(review.schema_version, "minimus-folio-local-review.v1");
    assert.equal(review.article.local_document_id, "reset-password");
    assert.equal(review.notes.comments[0].body, "Say where the link goes");
    assert.equal(review.notes.activity[0].kind, "decision");
    assert.equal(review.notes.activity[0].body, "Keep this decision note");
    assert.equal(review.document.value.content.some((node) => node.type === "assetBlock" && node.attrs.contentHash === hash), true);
    assert.doesNotMatch(JSON.stringify(review), /blob:/u);
    const catalog = JSON.parse(await readFile(join(root, "catalog.json"), "utf8"));
    const row = catalog.articles.find((item) => item.id === "reset-password");
    assert.equal(row.path, "/help/reset-password");
    assert.equal(row.category, "Account");
    assert.equal(row.updated, "2026-12-07T18:00:00.000Z");
    assert.deepEqual(await readFile(join(root, "images", hash)), ONE_PIXEL_PNG);
    assert.equal((await listRelativeFiles(root)).some((path) => path.includes(".tmp")), false);
    assert.equal(saved.review.article.local_document_id, "reset-password");
    assert.equal(saved.review.notes.activity[0].body, "Keep this decision note");
  });
});

test("Center folder: overlapping saves retain both catalog updates", async () => {
  await withCenterFixture(async (folder) => {
    const rows = [centerRow("reset-password", "/help/reset"), centerRow("billing-help", "/help/billing")];
    await writeFile(join(folder, "catalog.json"), centerCatalogJSON(rows));
    for (const { id } of rows) {
      await writeFile(join(folder, "articles", `${id}.json`), centerReviewJSON({ id, title: id, body: "Before" }));
    }
    const filesystem = createNodeCenterFilesystem(folder);
    const opened = await openCenterFolder({ filesystem });
    const firstWrite = Promise.withResolvers();
    const finishFirst = Promise.withResolvers();
    const firstFilesystem = {
      ...filesystem,
      async rename(from, to) {
        if (to === "catalog.json") {
          firstWrite.resolve();
          await finishFirst.promise;
        }
        await filesystem.rename(from, to);
      },
    };
    const now = "2026-12-08T18:00:00.000Z";
    const save = (id, port) => {
      const article = opened.articles.find((item) => item.id === id);
      return saveCenterArticle({
        filesystem: port,
        id,
        title: id,
        document: centerParagraph(`Updated ${id}`),
        expectedReviewHash: article.reviewHash,
        expectedCatalogRowHash: article.catalogRowHash,
        now,
      });
    };
    const first = save("reset-password", firstFilesystem);
    await firstWrite.promise;
    let secondRead = false;
    const second = save("billing-help", {
      ...filesystem,
      async readFile(path) {
        secondRead = true;
        return filesystem.readFile(path);
      },
    });
    await Promise.resolve();
    const readWhileFirstWasPending = secondRead;
    finishFirst.resolve();
    assert.ok((await Promise.all([first, second])).every((result) => result.wrote));
    assert.equal(readWhileFirstWasPending, false);
    const catalog = JSON.parse(await readFile(join(folder, "catalog.json"), "utf8"));
    assert.deepEqual(catalog.articles, rows.map((row) => ({ ...row, updated: now })));
  });
});

test("Center folder: retry completes a review whose catalog write failed", async () => {
  await withCenterFixture(async (folder) => {
    const id = "reset-password";
    const previous = centerCatalogJSON([centerRow(id, "/help/reset")]);
    await writeFile(join(folder, "catalog.json"), previous);
    await writeFile(join(folder, "articles", `${id}.json`), centerReviewJSON({ id, title: id, body: "Before" }));
    const filesystem = createNodeCenterFilesystem(folder);
    const { articles: [article] } = await openCenterFolder({ filesystem });
    const now = "2026-12-08T18:00:00.000Z";
    const input = {
      id,
      title: id,
      document: centerParagraph("After"),
      expectedReviewHash: article.reviewHash,
      expectedCatalogRowHash: article.catalogRowHash,
      now,
    };
    await assert.rejects(saveCenterArticle({
      ...input,
      filesystem: {
        ...filesystem,
        async rename(from, to) {
          if (to === "catalog.json") throw new Error("Catalog write interrupted");
          await filesystem.rename(from, to);
        },
      },
    }), /Catalog write interrupted/u);
    const writtenReview = JSON.parse(await readFile(join(folder, "articles", `${id}.json`), "utf8"));
    assert.equal(centerDocumentText(writtenReview.document.value), "After");
    assert.equal(await readFile(join(folder, "catalog.json"), "utf8"), previous);
    assert.equal((await saveCenterArticle({ ...input, filesystem })).wrote, true);
    const catalog = JSON.parse(await readFile(join(folder, "catalog.json"), "utf8"));
    assert.equal(catalog.articles[0].updated, now);
  });
});

test("Center theme form: save writes theme.json and drops a bad color, a missing logo, and other keys", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  await withCenterFixture(async (root) => {
    await writeFile(join(root, "images", hash), ONE_PIXEL_PNG);
    await writeFile(join(root, "theme.json"), JSON.stringify({
      background: "red",
      text: "#111111",
      link: "#222222",
      font: "comic",
      layout: "canvas",
      logo: "not-a-hash",
      css: "body{color:red}",
    }));
    const filesystem = createNodeCenterFilesystem(root);
    const read = await readCenterTheme(filesystem);
    assert.equal(read.values.background, "red");
    assert.equal(read.values.font, "serif");
    assert.equal(read.values.layout, "stack");
    assert.match(read.notes.join(" "), /Layout stayed stack/);
    assert.match(read.notes.join(" "), /Background is not a six-digit hex color/);
    assert.match(read.notes.join(" "), /Other theme settings are left out/);
    const saved = await guardedThemeSave({
      filesystem,
      repairAccepted: true,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      logo: hash.toUpperCase(),
      layout: "sidebar",
    });
    assert.equal(saved.ok, true);
    assert.equal(saved.wrote, true);
    assert.deepEqual(saved.notes, []);
    const theme = JSON.parse(await readFile(join(root, "theme.json"), "utf8"));
    assert.deepEqual(theme, {
      version: 1,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "sidebar",
      logo: hash,
    });
    const beforeInvalid = await readFile(join(root, "theme.json"));
    const cleared = await guardedThemeSave({
      filesystem,
      background: "red",
      text: "#111111",
      link: "#222222",
      font: "sans",
      logo: "a".repeat(64),
    });
    assert.equal(cleared.ok, false);
    assert.equal(cleared.wrote, false);
    assert.match(cleared.error, /six-digit hex color|logo/i);
    assert.deepEqual(await readFile(join(root, "theme.json")), beforeInvalid);
    const readOnly = await saveCenterTheme({
      filesystem: { kind: "picked-files", readFile: async () => null, writeFile: async () => { throw new Error("read only"); }, list: async () => [hash] },
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      logo: hash,
    });
    assert.equal(readOnly.ok, false);
    assert.equal(readOnly.wrote, false);
    assert.match(readOnly.error, /read-only/);
    assert.equal(JSON.parse(new TextDecoder().decode(readOnly.bytes)).logo, hash);
    const compiled = compileCenterTheme({ background: "#abcdef", text: "#111111", link: "#222222", font: "serif", layout: "canvas", logo: "", imageHashes: [] });
    assert.equal(compiled.theme.logo, "");
    assert.equal(compiled.theme.layout, "stack");
    assert.match(compiled.notes.join(" "), /Layout stayed stack/);
    const preview = compileCenterTheme({ background: "#abcdef", text: "#111111", link: "#222222", font: "serif", layout: "preview", logo: "", imageHashes: [] });
    assert.equal(preview.theme.layout, "preview");
    assert.deepEqual(preview.notes, []);
    assert.equal(Object.hasOwn(preview.theme, "css"), false);
    const readPreview = await readCenterTheme({
      async readFile() {
        return Buffer.from(JSON.stringify({ layout: "preview", css: "body{color:red}" }));
      },
    });
    assert.equal(readPreview.values.layout, "preview");
    assert.match(readPreview.notes.join(" "), /Other theme settings are left out/);
  });
});

test("Browser center theme: Published page saves colors, type, and a logo hash", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const context = await browser.newContext();
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Test center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const requests = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith("blob:") && !url.startsWith("data:")) requests.push(url);
  });
  await page.goto(origin);
  await page.evaluate(async ({ catalog, review, theme, hash, png }) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Test center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    const images = await folder.getDirectoryHandle("images", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", catalog);
    await write(articles, "reset-password.json", review);
    await write(folder, "theme.json", theme);
    await write(images, hash, Uint8Array.from(png));
  }, {
    catalog: centerCatalogJSON([centerRow("reset-password", "/help/reset")]),
    review: centerReviewJSON({ id: "reset-password", title: "Reset your password", body: "Before" }),
    theme: JSON.stringify({ background: "red", text: "#111111", link: "#222222", font: "serif", logo: "", css: "body{color:red}" }),
    hash,
    png: [...ONE_PIXEL_PNG],
  });
  await page.locator('[data-action="articles"]:visible').click();
  await expect(page.locator("[data-center-theme]")).toBeHidden();
  await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  await page.locator('[data-action="articles"]:visible').click();
  const themeSection = page.locator("[data-center-theme]");
  await expect(themeSection).toBeVisible();
  await expect(themeSection.locator("[data-center-theme-background]")).toHaveValue("red");
  await expect(themeSection.locator("[data-center-theme-status]")).toContainText("Other theme settings are left out");
  await themeSection.locator("[data-center-theme-background]").fill("#abcdef");
  await themeSection.locator("[data-center-theme-font]").selectOption("sans");
  await themeSection.locator("[data-center-theme-layout]").selectOption("sidebar");
  await themeSection.getByRole("button", { name: "Choose logo in Site Design", exact: true }).click();
  const designFromForm = page.locator("[data-site-design]");
  await expect(designFromForm).toBeVisible();
  await expect(designFromForm.locator("[data-site-design-background]")).toHaveValue("#abcdef");
  await expect(designFromForm.locator("[data-site-design-layout]")).toHaveValue("sidebar");
  await designFromForm.locator(`[data-site-design-logo][value="${hash}"]`).check();
  await designFromForm.getByRole("button", { name: "Review design", exact: true }).click();
  await expect(designFromForm.locator("[data-site-design-repair]")).toContainText("css");
  await designFromForm.locator("[data-site-design-repair-accept]").check();
  await designFromForm.getByRole("button", { name: "Apply to this center", exact: true }).click();
  await expect(designFromForm.locator("[data-site-design-status]")).toContainText("Applied theme.json");
  await designFromForm.getByRole("button", { name: "Back to Writer", exact: true }).click();
  await page.locator('[data-action="articles"]:visible').click();
  await expect(themeSection.locator("[data-center-theme-background]")).toHaveValue("#abcdef");
  await expect(themeSection.locator("[data-center-theme-font]")).toHaveValue("sans");
  await expect(themeSection.locator("[data-center-theme-logo]")).toHaveValue(hash);
  await expect(themeSection.locator("[data-center-theme-status]")).toBeHidden();
  const saved = await page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Test center");
    const handle = await folder.getFileHandle("theme.json");
    return await (await handle.getFile()).text();
  });
  assert.deepEqual(JSON.parse(saved), {
    version: 1,
    background: "#abcdef",
    text: "#111111",
    link: "#222222",
    font: "sans",
    layout: "sidebar",
    logo: hash,
  });
  await themeSection.locator("[data-center-theme-logo]").evaluate((node) => { node.value = "not-a-hash"; });
  await themeSection.getByRole("button", { name: "Save theme", exact: true }).click();
  await expect(designFromForm).toBeVisible();
  await designFromForm.getByRole("button", { name: "Review design", exact: true }).click();
  await expect(designFromForm.locator("[data-site-design-logo-review]")).toContainText("logo");
  await expect(designFromForm.getByRole("button", { name: "Apply to this center", exact: true })).toBeDisabled();
  await designFromForm.getByRole("button", { name: "Back to Writer", exact: true }).click();
  await page.locator('[data-action="articles"]:visible').click();
  await themeSection.locator("[data-center-theme-logo]").evaluate((node, value) => { node.value = value; }, hash);
  await themeSection.locator("[data-center-theme-layout]").selectOption("preview");
  await themeSection.getByRole("button", { name: "Save theme", exact: true }).click();
  await expect(designFromForm).toBeVisible();
  await designFromForm.getByRole("button", { name: "Review design", exact: true }).click();
  await designFromForm.getByRole("button", { name: "Apply to this center", exact: true }).click();
  await expect(designFromForm.locator("[data-site-design-status]")).toContainText("Applied theme.json");
  await designFromForm.getByRole("button", { name: "Back to Writer", exact: true }).click();
  await page.locator('[data-action="articles"]:visible').click();
  await expect(themeSection.locator("[data-center-theme-layout]")).toHaveValue("preview");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.locator('[data-surface="preview"]:visible').click();
  await expect(page.locator("[data-page-frame]")).toBeVisible();
  await expect(page.locator("[data-page-frame]")).toHaveAttribute("data-layout", "preview");
  await expect(page.locator("[data-article-canvas]")).toContainText("Before");
  await expect(page.locator("[data-related-articles]")).toBeVisible();
  await expect(page.locator("[data-related-articles] h2")).toHaveText("Related articles");
  await expect(page.locator("[data-related-articles-list] a")).toHaveCount(0);
  const figure = page.locator("[data-preview-figure]");
  await expect(figure).toBeVisible();
  await expect(figure).toHaveAttribute("data-alt", "Screenshot");
  await expect(figure.locator("figcaption")).toHaveText("Screenshot");
  await expect(figure.locator("img")).toHaveCount(0);
  const previewSaved = await page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Test center");
    const handle = await folder.getFileHandle("theme.json");
    return await (await handle.getFile()).text();
  });
  assert.equal(JSON.parse(previewSaved).layout, "preview");
  assert.equal(Object.hasOwn(JSON.parse(previewSaved), "css"), false);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
});

test("Browser preview figure uses a screenshot slot and stays empty when the image is missing", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const slots = `${JSON.stringify({
    version: 1,
    slots: [{ alt: "Password reset form", article: "reset-password", field: "screenshot", hash }],
  }, null, 2)}\n`;
  const context = await browser.newContext();
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Slot center");
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("dialog", (dialog) => dialog.accept());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const requests = [];
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith("blob:") && !url.startsWith("data:")) requests.push(url);
  });
  await page.goto(origin);
  await page.evaluate(async ({ catalog, review, theme, slots }) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Slot center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    await folder.getDirectoryHandle("images", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", catalog);
    await write(articles, "reset-password.json", review);
    await write(folder, "theme.json", theme);
    const images = await folder.getDirectoryHandle("images");
    await write(images, "slots.json", slots);
  }, {
    catalog: centerCatalogJSON([centerRow("reset-password", "/help/reset")]),
    review: centerReviewJSON({ id: "reset-password", title: "Reset your password", body: "Before" }),
    theme: JSON.stringify({ layout: "preview" }),
    slots,
  });
  const openFolder = async () => {
    await page.locator('[data-action="articles"]:visible').click();
    await page.getByRole("button", { name: "Open center folder", exact: true }).click();
    await expect(page.locator("[data-writer-title]")).toHaveText("Reset your password");
  };
  await openFolder();
  await page.locator('[data-surface="preview"]:visible').click();
  const figure = page.locator("[data-preview-figure]");
  await expect(figure).toBeVisible();
  await expect(figure).toHaveAttribute("data-alt", "Screenshot");
  await expect(figure.locator("figcaption")).toHaveText("Screenshot");
  await expect(figure.locator("img")).toHaveCount(0);
  await page.evaluate(async ({ hash, png }) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Slot center");
    const images = await folder.getDirectoryHandle("images");
    const handle = await images.getFileHandle(hash, { create: true });
    const writable = await handle.createWritable();
    await writable.write(Uint8Array.from(png));
    await writable.close();
  }, { hash, png: [...ONE_PIXEL_PNG] });
  await openFolder();
  await page.locator('[data-surface="preview"]:visible').click();
  await expect(figure).toHaveAttribute("data-alt", "Password reset form");
  await expect(figure.locator("figcaption")).toHaveText("Password reset form");
  const image = figure.locator("img");
  await expect(image).toHaveAttribute("alt", "Password reset form");
  let width = 0;
  for (let attempt = 0; attempt < 20 && !(width > 0); attempt += 1) {
    width = await image.evaluate((element) => element.naturalWidth);
    if (!(width > 0)) await delay(100);
  }
  assert.ok(width > 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
});

test("Browser center folder: tabs serialize writeback and read-only mode downloads changes", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const context = await browser.newContext();
  await context.addInitScript(() => {
    // Substitute the browser-owned folder for the native picker dialog only.
    window.showDirectoryPicker = async () => {
      if (window.denyCenterPicker) throw new DOMException("Permission denied", "NotAllowedError");
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Test center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const rows = [centerRow("reset-password", "/help/reset"), centerRow("billing-help", "/help/billing")];
  const catalog = centerCatalogJSON(rows);
  const reviewFiles = rows.map(({ id }) => ({
    name: `${id}.json`,
    json: centerReviewJSON({ id, title: id, body: "Before" }),
  }));
  const first = await context.newPage();
  await first.goto(origin);
  await first.evaluate(async ({ catalog, reviewFiles }) => {
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle("Test center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    for (const { directory, name, json } of [
      { directory: folder, name: "catalog.json", json: catalog },
      ...reviewFiles.map((file) => ({ directory: articles, ...file })),
    ]) {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
    }
  }, { catalog, reviewFiles });
  const second = await context.newPage();
  await second.goto(origin);
  const openArticles = (page) => page.locator('[data-action="articles"]:visible').click();
  const saveButton = (page) => page.getByRole("button", { name: "Save center article", exact: true });
  const editor = (page) => page.locator("[data-writer-editor] .ProseMirror");
  for (const [page, { id }] of [[first, rows[0]], [second, rows[1]]]) {
    await openArticles(page);
    await page.getByRole("button", { name: "Open center folder", exact: true }).click();
    await page.getByRole("button", { name: id, exact: true }).click();
    await expect(editor(page)).toHaveText("Before");
    await editor(page).fill(`Updated ${id}`);
    await openArticles(page);
  }

  await first.evaluate(() => new Promise((acquired) => {
    void navigator.locks.request("minimus-folio:center-write", () => new Promise((release) => {
      window.releaseCenterWrite = release;
      acquired();
    }));
  }));
  try {
    await Promise.all([saveButton(first).click(), saveButton(second).click()]);
    await expect.poll(() => first.evaluate(async () => (await navigator.locks.query()).pending.length)).toBe(2);
  } finally {
    await first.evaluate(() => window.releaseCenterWrite());
  }
  for (const [page, { id }] of [[first, rows[0]], [second, rows[1]]]) {
    await expect(page.locator("[data-toast]")).toHaveText(`Saved ${id} to the Test center folder.`);
  }
  const saved = await first.evaluate(async (reviewFiles) => {
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle("Test center");
    const articles = await folder.getDirectoryHandle("articles");
    const read = async (directory, name) => JSON.parse(await (await (await directory.getFileHandle(name)).getFile()).text());
    return {
      catalog: await read(folder, "catalog.json"),
      reviews: await Promise.all(reviewFiles.map(({ name }) => read(articles, name))),
    };
  }, reviewFiles);
  assert.ok(saved.catalog.articles.every((row, index) => row.updated !== rows[index].updated));
  assert.deepEqual(saved.reviews.map((review) => centerDocumentText(review.document.value)), rows.map(({ id }) => `Updated ${id}`));

  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "catalog.json"), centerCatalogJSON([rows[0]]));
    await writeFile(join(folder, "articles", reviewFiles[0].name), reviewFiles[0].json);
    const readOnly = await browser.newPage();
    await readOnly.addInitScript(() => {
      window.showDirectoryPicker = async () => { throw new DOMException("Permission denied", "NotAllowedError"); };
    });
    readOnly.on("dialog", (dialog) => dialog.accept());
    await readOnly.goto(origin);
    await openArticles(readOnly);
    await readOnly.getByRole("button", { name: "Open center folder", exact: true }).click();
    await expect(readOnly.locator("[data-toast]")).toContainText("Try Open center folder read-only.");
    const chooser = readOnly.waitForEvent("filechooser");
    await readOnly.getByRole("button", { name: "Open center folder read-only", exact: true }).click();
    await (await chooser).setFiles(folder);
    await expect(editor(readOnly)).toHaveText("Before");
    await editor(readOnly).fill("Updated in read-only mode");
    await openArticles(readOnly);
    await expect(readOnly.getByRole("button", { name: "Check catalog file", exact: true })).toBeVisible();
    const download = readOnly.waitForEvent("download");
    await saveButton(readOnly).click();
    const file = await download;
    assert.equal(file.suggestedFilename(), reviewFiles[0].name);
    const exported = JSON.parse(await readFile(await file.path(), "utf8"));
    assert.equal(centerDocumentText(exported.document.value), "Updated in read-only mode");
    assert.equal(await readFile(join(folder, "articles", reviewFiles[0].name), "utf8"), reviewFiles[0].json);
    await readOnly.context().close();
  });
});

test("Browser drafts: two tabs on one draft never drop saved text", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const editor = (page) => page.locator("[data-writer-editor] .ProseMirror");
  const title = (page) => page.locator("[data-writer-title]");
  const toast = (page) => page.locator("[data-toast]");
  const saved = (page) => expect(page.locator("[data-save-state]").first()).toHaveAttribute("data-state", "saved");
  const draftId = (page) => new URL(page.url()).searchParams.get("draft");
  // Every saved draft body in this browser, by draft id.
  const bodies = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter((key) => /\.draft-[a-z0-9-]+\.tiptap-v1$/u.test(key))
    .map((key) => [key.split(".").at(-2), localStorage.getItem(key)])));
  const errors = [];
  const openPair = async () => {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      // Added before Writer's listeners, so a test can act like a tab the browser has frozen.
      for (const type of ["storage", "focus", "pageshow"]) {
        window.addEventListener(type, (event) => { if (window.frozen) event.stopImmediatePropagation(); });
      }
    });
    context.on("page", (page) => page.on("pageerror", (error) => errors.push(String(error))));
    const first = await context.newPage();
    await first.goto(origin);
    await first.locator('[data-action="articles"]:visible').click();
    await first.locator('[data-action="new-custom-draft"]:visible').click();
    await title(first).fill("Shared draft");
    await editor(first).fill("Baseline");
    await saved(first);
    const second = await context.newPage();
    await second.goto(first.url());
    await expect(editor(second)).toHaveText("Baseline");
    return { context, first, second, id: draftId(first) };
  };
  await t.test("an unedited tab shows the other tab's save", async () => {
    const { context, first, second, id } = await openPair();
    await editor(first).fill("From the first tab");
    await expect(editor(second)).toHaveText("From the first tab");
    await expect(toast(second)).toContainText("Showing the latest copy");
    await editor(second).fill("Then the second tab");
    await expect(editor(first)).toHaveText("Then the second tab");
    await title(first).fill("Renamed");
    await expect(title(second)).toHaveText("Renamed");
    await saved(first);
    assert.deepEqual(Object.keys(await bodies(first)), [id]);
    await context.close();
  });

  await t.test("edits in both tabs are both kept", async () => {
    const { context, first, second, id } = await openPair();
    await second.evaluate(() => { window.frozen = true; });
    await editor(first).fill("TAB-A-ONLY-PHRASE");
    await saved(first);
    await expect(editor(second)).toHaveText("Baseline");
    await editor(second).fill("TAB-B-ONLY-PHRASE");
    await expect(toast(second)).toContainText("Another tab changed this draft.");
    await expect(title(second)).toHaveText("Shared draft (edited in another tab)");
    await saved(second);
    const copyId = draftId(second);
    assert.notEqual(copyId, id);
    const stored = await bodies(first);
    assert.match(stored[id], /TAB-A-ONLY-PHRASE/u);
    assert.match(stored[copyId], /TAB-B-ONLY-PHRASE/u);
    // Typing carries on in the same editor, and later saves stay in the copy.
    await editor(second).press("End");
    await editor(second).pressSequentially(" and more");
    await saved(second);
    await first.reload();
    await expect(editor(first)).toHaveText("TAB-A-ONLY-PHRASE");
    await second.reload();
    await expect(editor(second)).toHaveText("TAB-B-ONLY-PHRASE and more");
    await second.locator('[data-action="articles"]:visible').click();
    await expect(second.locator("[data-custom-draft-card]")).toHaveCount(2);
    await context.close();
  });

  await t.test("an edit still waiting to save when the tab closes is kept", async () => {
    const { context, first, second, id } = await openPair();
    // One task, so neither tab can react between the other tab's save and leaving the page.
    await second.evaluate(({ key }) => {
      const other = JSON.parse(localStorage.getItem(key));
      other.content[0].content = [{ type: "text", text: "Saved elsewhere" }];
      document.querySelector("[data-writer-editor]").minimusFolioWriter.insertContent("Not saved yet ");
      localStorage.setItem(key, JSON.stringify(other));
      window.dispatchEvent(new Event("pagehide"));
    }, { key: `folio.demo.guides.${id}.tiptap-v1` });
    const stored = await bodies(first);
    assert.match(stored[id], /Saved elsewhere/u);
    assert.ok(Object.entries(stored).some(([key, body]) => key !== id && body.includes("Not saved yet")));
    await context.close();
  });

  await t.test("saves at the same moment are both kept", async () => {
    const { context, first, second, id } = await openPair();
    const key = `folio.demo.guides.${id}.tiptap-v1`;
    const before = (await bodies(first))[id];
    await editor(second).fill("Saved first");
    await saved(second);
    // The other tab replaced the draft without having seen "Saved first".
    await second.evaluate(({ key, before }) => {
      const other = JSON.parse(before);
      other.content[0].content = [{ type: "text", text: "Saved second" }];
      const newValue = JSON.stringify(other);
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent("storage", { key, oldValue: before, newValue, storageArea: localStorage }));
    }, { key, before });
    await expect(title(second)).toHaveText("Shared draft (edited in another tab)");
    const stored = await bodies(second);
    assert.match(stored[id], /Saved second/u);
    assert.match(stored[draftId(second)], /Saved first/u);
    await context.close();
  });

  await t.test("notes saved at the same moment are both kept", async () => {
    const { context, second, id } = await openPair();
    const key = `folio.demo.guides.${id}.workflow`;
    const before = await second.evaluate((key) => localStorage.getItem(key), key);
    await second.locator("[data-started-by-name]").fill("Ada");
    await second.locator("[data-started-by-save]").click();
    await saved(second);
    // Only the notes differ, so the article body sends no storage event.
    await second.evaluate(({ key, before }) => {
      const newValue = JSON.stringify({ ...JSON.parse(before), activity: [{ id: "activity-1", kind: "decision", title: "Started by", body: "Grace", createdAt: new Date().toISOString() }] });
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent("storage", { key, oldValue: before, newValue, storageArea: localStorage }));
    }, { key, before });
    await expect(title(second)).toHaveText("Shared draft (edited in another tab)");
    await saved(second);
    const notes = await second.evaluate((ids) => ids.map((id) => localStorage.getItem(`folio.demo.guides.${id}.workflow`)), [id, draftId(second)]);
    assert.match(notes[0], /Grace/u);
    assert.match(notes[1], /Ada/u);
    await context.close();
  });

  await t.test("typing while the other tab's images load keeps the notes", async () => {
    const { context, first, second, id } = await openPair();
    await second.locator("[data-started-by-name]").fill("Ada");
    await second.locator("[data-started-by-save]").click();
    await saved(second);
    // Hold the image store open so the refresh is still waiting when the edit happens.
    await second.evaluate(() => {
      IDBFactory.prototype.open = () => { window.heldImageRequest = {}; return window.heldImageRequest; };
    });
    await first.evaluate((key) => {
      const other = JSON.parse(localStorage.getItem(key));
      other.content.push({ type: "assetBlock", attrs: { localStaged: true, contentHash: "a".repeat(64) } });
      localStorage.setItem(key, JSON.stringify(other));
    }, `folio.demo.guides.${id}.tiptap-v1`);
    await second.waitForFunction(() => window.heldImageRequest?.onerror);
    await editor(second).fill("Typed while images load");
    await second.evaluate(() => window.heldImageRequest.onerror(new Event("error")));
    await expect(title(second)).toHaveText("Shared draft (edited in another tab)");
    await saved(second);
    await expect(editor(second)).toHaveText("Typed while images load");
    const notes = await second.evaluate((id) => localStorage.getItem(`folio.demo.guides.${id}.workflow`), draftId(second));
    assert.match(notes, /Ada/u);
    await context.close();
  });

  await t.test("an open comment is not interrupted, and a reset elsewhere is reported", async () => {
    const { context, first, second } = await openPair();
    await second.locator('[data-surface="review"]:visible').click();
    await second.locator('[data-action="activity"]:visible').click();
    await expect(second.locator("[data-drawer]")).toBeVisible();
    await editor(first).fill("Changed while the drawer is open");
    await saved(first);
    await second.waitForTimeout(300);
    await expect(editor(second)).toHaveText("Baseline");
    await second.locator('[data-action="close-drawer"]:visible').click();
    await second.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(editor(second)).toHaveText("Changed while the drawer is open");
    first.on("dialog", (dialog) => dialog.accept());
    await first.locator('[data-action="articles"]:visible').click();
    await first.getByRole("button", { name: /^Delete/u }).first().click();
    await expect(toast(second)).toContainText("Another tab deleted or reset this draft.");
    await expect(editor(second)).toHaveText("Changed while the drawer is open");
    await editor(second).fill("Kept after the delete");
    await saved(second);
    await second.reload();
    await expect(editor(second)).toHaveText("Kept after the delete");
    await context.close();
  });
  assert.deepEqual(errors, []);
});

test("Browser center folder: choosing an article again never brings back old text", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const page = await browser.newPage();
  await page.addInitScript(() => {
    // Substitute the browser-owned folder for the native picker dialog only.
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Test center");
    FileSystemFileHandle.prototype.move = undefined;
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const prompts = [];
  let accept = false;
  page.on("dialog", (dialog) => {
    prompts.push(dialog.message());
    return accept ? dialog.accept() : dialog.dismiss();
  });
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const ids = ["billing-help", "reset-password"];
  const writeFolderFile = (path, text) => page.evaluate(async ({ path, text }) => {
    const parts = path.split("/");
    let folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Test center", { create: true });
    for (const name of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(name, { create: true });
    const writable = await (await folder.getFileHandle(parts.at(-1), { create: true })).createWritable();
    await writable.write(text);
    await writable.close();
  }, { path, text });
  await writeFolderFile("catalog.json", centerCatalogJSON(ids.map((id) => centerRow(id, `/help/${id}`))));
  for (const id of ids) await writeFolderFile(`articles/${id}.json`, centerReviewJSON({ id, title: id, body: "Before" }));
  const editor = page.locator("[data-writer-editor] .ProseMirror");
  const title = page.locator("[data-writer-title]");
  const toast = page.locator("[data-toast]");
  const openList = () => page.locator('[data-action="articles"]:visible').click();
  const choose = async (id) => {
    await openList();
    await page.locator("[data-center-articles]").getByRole("button", { name: id }).click();
    await expect(title).toHaveText(id);
  };
  const saveToFolder = async () => {
    await openList();
    await page.getByRole("button", { name: "Save center article", exact: true }).click();
    await expect(toast).toContainText("to the Test center folder.");
    await page.keyboard.press("Escape");
  };
  await openList();
  await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  await page.locator("[data-center-articles]").getByRole("button", { name: "reset-password" }).click();
  await expect(editor).toHaveText("Before");

  // An article nobody changed opens again without a question.
  await choose("billing-help");
  await choose("reset-password");
  assert.deepEqual(prompts, []);

  // Saved to the folder: the saved text comes back.
  await editor.fill("Saved to the folder");
  await saveToFolder();
  await choose("billing-help");
  await choose("reset-password");
  await expect(editor).toHaveText("Saved to the folder");
  assert.deepEqual(prompts, []);

  // Edited but not saved to the folder: Folio asks, and Cancel keeps the edit.
  await editor.fill("Only in this browser");
  await choose("billing-help");
  await choose("reset-password");
  await expect(toast).toHaveText("Kept the browser copy.");
  await expect(editor).toHaveText("Only in this browser");
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /differs from the copy in this browser/u);
  accept = true;
  await choose("reset-password");
  await expect(editor).toHaveText("Saved to the folder");
  assert.equal(prompts.length, 2);

  // Changed in the folder by someone else, with no edits here: the newer file opens.
  await writeFolderFile("articles/reset-password.json", centerReviewJSON({ id: "reset-password", title: "reset-password", body: "From a colleague" }));
  await choose("reset-password");
  await expect(editor).toHaveText("From a colleague");
  assert.equal(prompts.length, 2);
  await expect(page.locator("[data-center-articles]")).not.toContainText("folder differs");

  // Removed from the folder: the browser copy stays open.
  await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Test center");
    await (await folder.getDirectoryHandle("articles")).removeEntry("billing-help.json");
  });
  await openList();
  await page.locator("[data-center-articles]").getByRole("button", { name: "billing-help" }).click();
  await expect(toast).toContainText("could not be read from the folder");
  await expect(title).toHaveText("reset-password");
  assert.deepEqual(errors, []);
});

test("Import refuses an HTML report and a file that is not text", () => {
  const html = "<!doctype html><title>Review</title><p>Report</p>";
  for (const [text, filename] of [[html, "review.html"], [html, "REVIEW.HTM"], [`\n ${html}`, "review.txt"], ["<html lang=en></html>", ""]]) {
    const parsed = parseImportedDraftFile(text, { filename });
    assert.equal(parsed.ok, false, filename);
    assert.match(parsed.error, /HTML review report cannot restore a draft/u);
  }
  const zip = parseImportedDraftFile("PK\u0003\u0004\u0000\u0000", { filename: "review.zip" });
  assert.equal(zip.ok, false);
  assert.match(zip.error, /not a text file/u);
  assert.equal(parseImportedDraftFile("# Title\n\nUse `<!doctype html>` at the top.", { filename: "guide.md" }).ok, true);
  assert.equal(parseImportedDraftFile("Plain notes", { filename: "notes.txt" }).ok, true);
});

test("Browser drafts: a saved Blank article is listed in My drafts", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const editor = page.locator("[data-writer-editor] .ProseMirror");
  const title = page.locator("[data-writer-title]");
  const saved = () => expect(page.locator("[data-save-state]").first()).toHaveAttribute("data-state", "saved");
  const openList = () => page.locator('[data-action="articles"]:visible').click();
  const card = page.locator('[data-custom-draft-card="scratch"]');
  const starter = page.locator('article:has([data-action="create-from-scratch"])');
  const showStarters = () => page.locator("details", { has: starter }).evaluate((node) => { node.open = true; });

  await openList();
  await expect(card).toHaveCount(0);
  await showStarters();
  await expect(starter).toContainText("Empty document");
  await starter.getByRole("button", { name: "Start writing" }).click();
  await openList();
  await expect(card).toHaveCount(0);
  await page.keyboard.press("Escape");
  await title.fill("Pier 4 opening hours");
  await editor.fill("Open at six.");
  await saved();
  await page.goto(`http://127.0.0.1:${server.address().port}/?draft=existing`);
  await openList();
  await expect(card.getByRole("heading")).toHaveText("Pier 4 opening hours");
  await expect(card.locator("[data-add-to-center]")).toHaveCount(0);
  await showStarters();
  await expect(starter).toContainText("Pier 4 opening hours");
  await expect(starter).not.toContainText("Empty document");
  await expect(starter.getByRole("button")).toHaveText("Continue writing");

  await card.locator("[data-duplicate-custom-draft]").click();
  await expect(title).toHaveText("Pier 4 opening hours (copy)");
  await expect(editor).toHaveText("Open at six.");
  await openList();
  await card.locator("[data-open-custom-draft]").click();
  await expect(title).toHaveText("Pier 4 opening hours");
  await expect(editor).toHaveText("Open at six.");

  // Deleting it empties the slot, also when it is open, and leaves the copy.
  await openList();
  await card.locator("[data-delete-custom-draft]").click();
  await expect(card).toHaveCount(0);
  await expect(page.locator("[data-custom-draft-card]")).toHaveCount(1);
  await showStarters();
  await expect(starter).toContainText("Empty document");
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes(".scratch."))), []);
  await starter.getByRole("button", { name: "Start writing" }).click();
  await expect(title).toHaveText("");
  await expect(editor).toHaveText("");

  // Resetting it from the list takes it off the list.
  await editor.fill("Written again");
  await saved();
  await openList();
  await expect(card.getByRole("heading")).toHaveText("Untitled article");
  await page.locator('[data-action="reset"]:visible').first().click();
  await expect(card).toHaveCount(0);
  assert.deepEqual(errors, []);
});

test("Browser drafts: edited templates are listed in My drafts", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("dialog", (dialog) => dialog.accept());
  const editor = page.locator("[data-writer-editor] .ProseMirror");
  const title = page.locator("[data-writer-title]");
  const cards = page.locator("[data-custom-draft-card]");
  const card = (id) => page.locator(`[data-custom-draft-card="${id}"]`);
  const starter = (id) => page.locator(`article:has([data-action="create-from-template"][data-document-id="${id}"])`);
  const openList = () => page.locator('[data-action="articles"]:visible').click();
  const saved = () => expect(page.locator("[data-save-state]").first()).toHaveAttribute("data-state", "saved");
  const templates = ["new", "fix-a-problem", "explain-an-idea", "lay-out-the-details", "get-someone-started", "announce-a-change"];

  // Opening a template, or saving it without a change, does not make it a draft.
  for (const id of templates) {
    await page.goto(`${origin}/?draft=${id === "new" ? "template" : id}`);
    await expect(editor).toBeVisible();
    await title.focus();
    await title.blur();
    await saved();
  }
  await openList();
  await expect(cards).toHaveCount(0);
  await expect(starter("new")).toContainText("4 sections");
  await page.keyboard.press("Escape");

  // An edited title is enough, and so is edited text.
  for (const id of templates) {
    await page.goto(`${origin}/?draft=${id === "new" ? "template" : id}`);
    if (id === "fix-a-problem") {
      await editor.locator("p").first().click();
      await page.keyboard.type("Edited text. ");
    } else await title.fill(`My ${id}`);
    await saved();
  }
  await page.goto(`${origin}/?draft=existing`);
  await openList();
  await expect(cards).toHaveCount(templates.length);
  await expect(card("new").getByRole("heading")).toHaveText("My new");
  await expect(card("new").locator("[data-add-to-center]")).toHaveCount(0);
  await expect(starter("new")).toContainText("My new");
  await expect(starter("new").getByRole("button")).toHaveText("Continue writing");

  await card("fix-a-problem").locator("[data-duplicate-custom-draft]").click();
  await expect(editor).toContainText("Edited text.");
  await openList();
  await card("new").locator("[data-open-custom-draft]").click();
  await expect(title).toHaveText("My new");

  // Deleting one brings the template back, also when it is open.
  await openList();
  await card("new").locator("[data-delete-custom-draft]").click();
  await expect(card("new")).toHaveCount(0);
  await expect(starter("new")).toContainText("4 sections");
  await starter("new").getByRole("button", { name: "Use template" }).click();
  await expect(title).toHaveText("Untitled how-to article");
  await openList();
  await expect(card("new")).toHaveCount(0);
  await expect(card("explain-an-idea")).toHaveCount(1);
  assert.deepEqual(errors, []);
});

test("Browser drafts: edits survive a reload when storage is full", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const errors = [];
  const editor = (page) => page.locator("[data-writer-editor] .ProseMirror");
  const title = (page) => page.locator("[data-writer-title]");
  const state = (page) => page.locator("[data-save-state]").first();
  const open = async (path = "/") => {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(String(error)));
    page.leaving = [];
    page.on("dialog", (dialog) => { page.leaving.push(dialog.type()); return dialog.accept(); });
    await page.goto(`${origin}${path}`);
    return { context, page };
  };
  const newDraft = async (page) => {
    await page.locator('[data-action="articles"]:visible').click();
    await page.locator('[data-action="new-custom-draft"]:visible').click();
    await title(page).fill("Full");
    await editor(page).fill("Saved before");
    await expect(state(page)).toHaveAttribute("data-state", "saved");
  };
  const fill = (page) => page.evaluate(() => {
    for (let size = 1024 * 1024; size >= 1; size = Math.floor(size / 2)) {
      try {
        for (let index = 0; ; index += 1) localStorage.setItem(`filler-${size}-${index}`, "x".repeat(size));
      } catch {
        // Full at this size. Try a smaller piece.
      }
    }
  });
  const empty = (page) => page.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.startsWith("filler-")).forEach((key) => localStorage.removeItem(key)));
  const long = `Typed when full ${"word ".repeat(400)}`.trim();

  await t.test("a saved draft keeps its newer text and saves once there is room", async () => {
    const { context, page } = await open();
    await newDraft(page);
    await fill(page);
    await editor(page).fill(long);
    await expect(state(page)).toHaveAttribute("data-state", "error");
    await expect(page.locator("[data-toast]")).toContainText("storage is full");
    await page.reload();
    assert.deepEqual(page.leaving, ["beforeunload"]);
    await expect(editor(page)).toHaveText(long);
    await expect(title(page)).toHaveText("Full");
    await expect(state(page)).toHaveAttribute("data-state", "error");
    await empty(page);
    await page.reload();
    await expect(editor(page)).toHaveText(long);
    await expect(state(page)).toHaveAttribute("data-state", "saved");
    page.leaving.length = 0;
    await page.reload();
    assert.deepEqual(page.leaving, []);
    await expect(editor(page)).toHaveText(long);
    assert.deepEqual(await page.evaluate(() => Object.keys(sessionStorage)), []);
    await context.close();
  });

  await t.test("the starter guide and a draft that never saved come back", async () => {
    const guide = await open();
    await expect(editor(guide.page)).toBeVisible();
    await fill(guide.page);
    await editor(guide.page).fill(long);
    await expect(state(guide.page)).toHaveAttribute("data-state", "error");
    await guide.page.reload();
    await expect(editor(guide.page)).toHaveText(long);
    await guide.context.close();

    const fresh = await open();
    await expect(editor(fresh.page)).toBeVisible();
    await fill(fresh.page);
    await fresh.page.locator('[data-action="articles"]:visible').click();
    await fresh.page.locator('[data-action="new-custom-draft"]:visible').click();
    await title(fresh.page).fill("Never saved");
    await editor(fresh.page).fill(long);
    await expect(state(fresh.page)).toHaveAttribute("data-state", "error");
    await fresh.page.reload();
    await expect(title(fresh.page)).toHaveText("Never saved");
    await expect(editor(fresh.page)).toHaveText(long);
    await fresh.context.close();
  });

  await t.test("an unsaved draft that is not open stays listed and guarded", async () => {
    const { context, page } = await open();
    await newDraft(page);
    const openId = new URL(page.url()).searchParams.get("draft");
    await fill(page);
    await page.locator('[data-action="articles"]:visible').click();
    await page.locator('[data-action="new-custom-draft"]:visible').click();
    await title(page).fill("Never saved");
    await editor(page).fill(long);
    await expect(state(page)).toHaveAttribute("data-state", "error");
    const card = () => page.locator("[data-custom-draft-card]").filter({ hasText: "Never saved" });
    const listed = async () => {
      await page.locator('[data-action="articles"]:visible').click();
      await expect(card()).toHaveCount(1);
    };
    await listed();
    await page.locator(`[data-open-custom-draft="${openId}"]`).click();
    await expect(title(page)).toHaveText("Full");
    await page.reload();
    await expect(title(page)).toHaveText("Full");
    page.leaving.length = 0;
    await page.reload();
    assert.deepEqual(page.leaving, ["beforeunload"]);
    await expect(title(page)).toHaveText("Full");
    await empty(page);
    await listed();
    await expect(card()).toContainText("Edits not saved");
    await card().locator("[data-duplicate-custom-draft]").click();
    await expect(title(page)).toHaveText("Never saved (copy)");
    await expect(editor(page)).toHaveText(long);
    await expect(state(page)).toHaveAttribute("data-state", "saved");
    await page.locator('[data-action="articles"]:visible').click();
    await card().filter({ hasText: "Edits not saved" }).locator("[data-open-custom-draft]").click();
    await expect(editor(page)).toHaveText(long);
    await expect(state(page)).toHaveAttribute("data-state", "saved");
    page.leaving.length = 0;
    await page.reload();
    assert.deepEqual(page.leaving, []);
    await expect(editor(page)).toHaveText(long);
    await context.close();
  });

  await t.test("text another tab saved meanwhile is kept too", async () => {
    const { context, page } = await open();
    await newDraft(page);
    const id = new URL(page.url()).searchParams.get("draft");
    await fill(page);
    await editor(page).fill(long);
    await expect(state(page)).toHaveAttribute("data-state", "error");
    await page.evaluate((key) => {
      for (const name of Object.keys(localStorage)) if (name.startsWith("filler-")) localStorage.removeItem(name);
      const other = JSON.parse(localStorage.getItem(key));
      other.content[0].content = [{ type: "text", text: "From another tab" }];
      localStorage.setItem(key, JSON.stringify(other));
    }, `folio.demo.guides.${id}.tiptap-v1`);
    await page.reload();
    await expect(title(page)).toHaveText("Full (edited in another tab)");
    await expect(editor(page)).toHaveText(long);
    const stored = await page.evaluate((key) => localStorage.getItem(key), `folio.demo.guides.${id}.tiptap-v1`);
    assert.match(stored, /From another tab/u);
    await context.close();
  });
  assert.deepEqual(errors, []);
});

test("Center folder: open hydrates a sidecar when the image store is empty", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const document = {
    type: "doc",
    content: [{
      type: "assetBlock",
      attrs: {
        assetId: `local-${hash.slice(0, 16)}`,
        localStaged: true,
        contentHash: hash,
        alt: "Diagram",
        title: "diagram.png",
      },
    }],
  };
  await withCenterFixture(async (root) => {
    await writeFile(join(root, "images", hash), ONE_PIXEL_PNG);
    await writeFile(join(root, "articles", "reset-password.json"), centerReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      document,
    }));
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password"),
    ]));
    const opened = await openCenterFolder({
      filesystem: createNodeCenterFilesystem(root),
      imageStore: emptyImageStore,
    });
    assert.equal(opened.ok, true);
    assert.equal(opened.articles.length, 1);
    const image = opened.articles[0].images.find((item) => item.contentHash === hash);
    assert.ok(image, "the sidecar hash is returned with the article");
    assert.equal(Buffer.from(image.bytes).toString("hex"), ONE_PIXEL_PNG.toString("hex"));
    assert.equal(opened.articles[0].document.content[0].attrs.contentHash, hash);
  });
});

test("Center folder: a changed review file or catalog row refuses the save", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const notes = decisionNotes;
  const originalReview = centerReviewJSON({
    id: "reset-password",
    title: "Reset your password",
    body: "Opened body.",
    notes,
  });
  const originalCatalog = centerCatalogJSON([
    centerRow("reset-password", "/help/reset-password"),
    centerRow("other-article", "/help/other", "Billing"),
  ]);
  const document = centerParagraph("Browser body.");
  const images = [{ contentHash: hash, bytes: ONE_PIXEL_PNG, contentType: "image/png", filename: "diagram.png" }];

  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", "reset-password.json"), originalReview);
    await writeFile(join(root, "catalog.json"), originalCatalog);
    const filesystem = createNodeCenterFilesystem(root);
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    const article = opened.articles.find((item) => item.id === "reset-password");
    const changedReview = centerReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      body: "Someone else edited the folder.",
      notes,
    });
    await writeFile(join(root, "articles", "reset-password.json"), changedReview);
    const refused = await saveCenterArticle({
      filesystem,
      id: "reset-password",
      title: "Reset your password",
      document,
      notes,
      images,
      expectedReviewHash: article.reviewHash,
      expectedCatalogRowHash: article.catalogRowHash,
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(refused.ok, false);
    assert.equal(refused.conflict, true);
    assert.equal(refused.wrote, false);
    assert.deepEqual(refused.choices, ["keep-browser", "load-folder"]);
    assert.equal(await readFile(join(root, "articles", "reset-password.json"), "utf8"), changedReview);
    assert.equal(await readFile(join(root, "catalog.json"), "utf8"), originalCatalog);
    assert.equal(await readFile(join(root, "images", hash)).then(() => true, () => false), false);

    const loaded = await saveCenterArticle({
      filesystem,
      id: "reset-password",
      title: "Reset your password",
      document,
      notes,
      images,
      expectedReviewHash: article.reviewHash,
      expectedCatalogRowHash: article.catalogRowHash,
      choice: "load-folder",
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(loaded.wrote, false);
    assert.equal(loaded.applied, "folder");
    assert.equal(centerDocumentText(loaded.document), "Someone else edited the folder.");
    assert.equal(loaded.notes.activity[0].body, "Keep this decision note");
    assert.equal(await readFile(join(root, "articles", "reset-password.json"), "utf8"), changedReview);
    assert.equal(await readFile(join(root, "images", hash)).then(() => true, () => false), false);

    const kept = await saveCenterArticle({
      filesystem,
      id: "reset-password",
      title: "Reset your password",
      document,
      notes,
      images,
      expectedReviewHash: article.reviewHash,
      expectedCatalogRowHash: article.catalogRowHash,
      choice: "keep-browser",
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(kept.ok, true);
    assert.equal(kept.wrote, true);
    const written = JSON.parse(await readFile(join(root, "articles", "reset-password.json"), "utf8"));
    assert.equal(centerDocumentText(written.document.value), "Browser body.");
    assert.equal(written.article.local_document_id, "reset-password");
    assert.equal(written.notes.activity[0].body, "Keep this decision note");
  });

  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", "reset-password.json"), originalReview);
    await writeFile(join(root, "catalog.json"), originalCatalog);
    const filesystem = createNodeCenterFilesystem(root);
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    const article = opened.articles.find((item) => item.id === "reset-password");
    const changedCatalog = centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account", "2026-12-06T00:00:00.000Z"),
      centerRow("other-article", "/help/other", "Billing"),
    ]);
    await writeFile(join(root, "catalog.json"), changedCatalog);
    const refused = await saveCenterArticle({
      filesystem,
      id: "reset-password",
      title: "Reset your password",
      document,
      notes,
      images,
      expectedReviewHash: article.reviewHash,
      expectedCatalogRowHash: article.catalogRowHash,
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(refused.ok, false);
    assert.equal(refused.conflict, true);
    assert.equal(refused.wrote, false);
    assert.deepEqual(refused.choices, ["keep-browser", "load-folder"]);
    assert.equal(await readFile(join(root, "articles", "reset-password.json"), "utf8"), originalReview);
    assert.equal(await readFile(join(root, "catalog.json"), "utf8"), changedCatalog);
    assert.equal(await readFile(join(root, "images", hash)).then(() => true, () => false), false);
  });
});

test("Center folder: a different browser copy asks before the folder replaces it", async () => {
  const folderNotes = {
    comments: [],
    activity: [{
      id: "activity-folder",
      kind: "decision",
      title: "Folder decision",
      body: "Ship the folder note",
      createdAt: "2026-12-07T12:00:00.000Z",
    }],
  };
  const browserCopy = {
    id: "reset-password",
    title: "Reset your password",
    document: centerParagraph("Browser sentence."),
    notes: {
      comments: [],
      activity: [{
        id: "activity-browser",
        kind: "decision",
        title: "Browser decision",
        body: "Keep the browser note",
        createdAt: "2026-12-07T12:00:00.000Z",
      }],
    },
  };
  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", "reset-password.json"), centerReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      body: "Folder sentence.",
      notes: folderNotes,
    }));
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password"),
    ]));
    const storage = memoryStorage();
    const opened = await openCenterFolder({
      filesystem: createNodeCenterFilesystem(root),
      browserCopies: { "reset-password": browserCopy },
      imageStore: emptyImageStore,
      storage,
    });
    const article = opened.articles[0];
    assert.equal(article.needsConfirm, true);
    assert.match(article.confirmMessage, /folder/iu);
    assert.match(article.confirmMessage, /browser/iu);
    assert.equal(readCenterLibrary(storage).length, 0);

    const pending = resolveCenterOpen({ article, browserCopy, storage });
    assert.equal(pending.needsConfirm, true);
    assert.equal(pending.applied, null);
    assert.equal(centerDocumentText(pending.document), "Browser sentence.");
    assert.equal(pending.notes.activity[0].body, "Keep the browser note");
    assert.equal(readCenterLibrary(storage).length, 0);

    const declined = resolveCenterOpen({ article, browserCopy, choice: "keep-browser", storage });
    assert.equal(declined.needsConfirm, false);
    assert.equal(declined.applied, "browser");
    assert.equal(centerDocumentText(declined.document), "Browser sentence.");
    assert.equal(declined.notes.activity[0].body, "Keep the browser note");
    assert.equal(readCenterLibrary(storage).length, 0);
    assert.equal(await readFile(join(root, "articles", "reset-password.json"), "utf8").then((text) => text.includes("Folder sentence.")), true);

    const loaded = resolveCenterOpen({ article, browserCopy, choice: "load-folder", storage });
    assert.equal(loaded.needsConfirm, false);
    assert.equal(loaded.applied, "folder");
    assert.equal(centerDocumentText(loaded.document), "Folder sentence.");
    assert.equal(loaded.notes.activity[0].body, "Ship the folder note");
    assert.equal(loaded.id, "reset-password");
    assert.equal(readCenterLibrary(storage).map((entry) => entry.id).join(","), "reset-password");
    assert.equal(readDraftLibrary(storage).length, 0);
  });
});

test("Center folder: a review file larger than 2 MB opens and the single-file importer still refuses it", async () => {
  const body = "A".repeat(IMPORTED_DRAFT_MAX_BYTES);
  const review = centerReviewJSON({
    id: "large-article",
    title: "Large article",
    body,
  });
  assert.ok(Buffer.byteLength(review) > IMPORTED_DRAFT_MAX_BYTES);
  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", "large-article.json"), review);
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow("large-article", "/help/large-article"),
    ]));
    const opened = await openCenterFolder({
      filesystem: createNodeCenterFilesystem(root),
      imageStore: emptyImageStore,
    });
    assert.equal(opened.ok, true);
    assert.equal(opened.articles[0].id, "large-article");
    assert.equal(centerDocumentText(opened.articles[0].document), body);
    assert.equal(opened.skipped.length, 0);
  });
  const imported = parseImportedDraftJSON(review);
  assert.equal(imported.ok, false);
  assert.match(imported.error, /2 MB/u);
  const importedFile = parseImportedDraftFile(review, { filename: "large-article.json" });
  assert.equal(importedFile.ok, false);
  assert.equal(IMPORTED_DRAFT_MAX_BYTES, 2 * 1024 * 1024);
});

test("Center folder: a mismatched, missing, duplicate, or uncataloged review is skipped", async () => {
  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", "mismatch.json"), centerReviewJSON({
      id: "other-name",
      title: "Mismatched",
      body: "The file id is not the catalog id.",
    }));
    await writeFile(join(root, "articles", "dup-a.json"), centerReviewJSON({
      id: "dup-a",
      title: "Duplicate A",
      body: "Same path as B.",
    }));
    await writeFile(join(root, "articles", "dup-b.json"), centerReviewJSON({
      id: "dup-b",
      title: "Duplicate B",
      body: "Same path as A.",
    }));
    await writeFile(join(root, "articles", "kept.json"), centerReviewJSON({
      id: "kept",
      title: "Kept article",
      body: "This row matches.",
      notes: decisionNotes,
    }));
    await writeFile(join(root, "articles", "orphan.json"), centerReviewJSON({
      id: "orphan",
      title: "Orphan review",
      body: "Not in the catalog.",
    }));
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow("mismatch", "/help/mismatch"),
      centerRow("missing-file", "/help/missing"),
      centerRow("dup-a", "/help/same"),
      centerRow("dup-b", "/help/same", "Billing"),
      centerRow("kept", "/help/kept"),
    ]));
    const storage = memoryStorage();
    const opened = await openCenterFolder({
      filesystem: createNodeCenterFilesystem(root),
      imageStore: emptyImageStore,
      storage,
    });
    assert.equal(opened.ok, true);
    assert.deepEqual(opened.articles.map((article) => article.id), ["kept"]);
    assert.equal(opened.articles.some((article) => String(article.id).startsWith("draft-")), false);
    const skipped = new Map(opened.skipped.map((item) => [item.id, item.reason]));
    assert.equal(skipped.get("mismatch"), "id-mismatch");
    assert.equal(skipped.get("missing-file"), "missing-review-file");
    assert.equal(skipped.get("dup-a"), "duplicate-path");
    assert.equal(skipped.get("dup-b"), "duplicate-path");
    assert.equal(skipped.get("orphan"), "review-not-in-catalog");
    for (const item of opened.skipped) {
      assert.doesNotMatch(item.id, /^draft-/u);
      assert.equal(item.mintedId, undefined);
      assert.equal(Object.values(item).some((value) => typeof value === "string" && value.startsWith("draft-")), false);
    }
    assert.equal(readCenterLibrary(storage).length, 0);
    assert.equal(readDraftLibrary(storage).length, 0);
    const applied = resolveCenterOpen({ article: opened.articles[0], storage });
    assert.equal(applied.applied, "folder");
    assert.equal(applied.id, "kept");
    assert.deepEqual(readCenterLibrary(storage).map((entry) => entry.id), ["kept"]);
    assert.equal(readDraftLibrary(storage).some((entry) => String(entry.id).startsWith("draft-")), false);
  });
});

test("Center folder: a download names the folder it replaces and does not claim a comparison", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const prepared = await prepareCenterFolderDownload({
    id: "reset-password",
    title: "Reset your password",
    document: centerParagraph("Browser body."),
    notes: decisionNotes,
    images: [{ contentHash: hash, bytes: ONE_PIXEL_PNG, contentType: "image/png", filename: "diagram.png" }],
    pickedCatalogBytes: Buffer.from(centerCatalogJSON([
      centerRow("other-article", "/help/other", "Billing"),
      centerRow("reset-password", "/help/reset-password"),
    ])),
    folderName: "center",
    now: "2026-12-07T18:00:00.000Z",
  });
  assert.equal(prepared.ok, true);
  assert.equal(prepared.comparedFolder, false);
  assert.equal(prepared.comparedReviewFile, false);
  assert.equal(prepared.conflict, false);
  assert.match(prepared.prompt, /center/u);
  assert.match(prepared.prompt, /catalog\.json/u);
  assert.match(prepared.prompt, /articles\/reset-password\.json/u);
  assert.match(prepared.prompt, new RegExp(hash, "u"));
  assert.doesNotMatch(prepared.prompt, /compared|up to date|no conflict|unchanged|stale/iu);
  const paths = prepared.files.map((file) => file.path).sort();
  assert.deepEqual(paths, [
    `articles/reset-password.json`,
    "catalog.json",
    `images/${hash}`,
  ].sort());
  const sidecar = prepared.files.find((file) => file.path === `images/${hash}`);
  assert.equal(Buffer.from(sidecar.bytes).toString("hex"), ONE_PIXEL_PNG.toString("hex"));
  const review = JSON.parse(Buffer.from(prepared.files.find((file) => file.path.startsWith("articles/")).bytes).toString("utf8"));
  assert.equal(review.article.local_document_id, "reset-password");
  assert.equal(review.notes.activity[0].body, "Keep this decision note");
  const catalog = JSON.parse(Buffer.from(prepared.files.find((file) => file.path === "catalog.json").bytes).toString("utf8"));
  assert.deepEqual(catalog.articles.map((row) => row.id), ["other-article", "reset-password"]);

  const withoutCatalog = await prepareCenterFolderDownload({
    id: "reset-password",
    title: "Reset your password",
    document: centerParagraph("Browser body."),
    notes: decisionNotes,
    images: [],
    folderName: "center",
  });
  assert.equal(withoutCatalog.ok, true);
  assert.equal(withoutCatalog.files.some((file) => file.path === "catalog.json"), false);
  assert.doesNotMatch(withoutCatalog.prompt, /catalog\.json/u);

  const picked = Buffer.from(centerReviewJSON({
    id: "reset-password",
    title: "Reset your password",
    body: "Folder body changed.",
  }));
  const checked = await prepareCenterFolderDownload({
    id: "reset-password",
    title: "Reset your password",
    document: centerParagraph("Browser body."),
    notes: decisionNotes,
    images: [],
    catalog: { version: 1, articles: [centerRow("reset-password", "/help/reset-password")] },
    folderName: "center",
    expectedReviewHash: createHash("sha256").update(picked).digest("hex").replace(/./u, "0"),
    pickedReviewBytes: picked,
  });
  assert.equal(checked.ok, false);
  assert.equal(checked.conflict, true);
  assert.equal(checked.comparedFolder, false);
  assert.equal(checked.comparedReviewFile, true);
  assert.equal(checked.wrote, false);
  assert.deepEqual(checked.choices, ["keep-browser", "load-folder"]);
  assert.equal(checked.files, null);
});

test("publishable mark survives import into empty storage and the workflow stays draft", async () => {
  const id = "reset-password";
  await withCenterFixture(async (root) => {
    await writeFile(join(root, "articles", `${id}.json`), centerReviewJSON({
      id,
      title: "Reset your password",
      body: "Previous folder body.",
      notes: decisionNotes,
    }));
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow(id, "/help/reset-password"),
    ]));
    const filesystem = createNodeCenterFilesystem(root);
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    const saved = await saveCenterArticle({
      filesystem,
      id,
      title: "Reset your password",
      document: centerParagraph("Publish this body."),
      notes: decisionNotes,
      expectedReviewHash: opened.articles[0].reviewHash,
      expectedCatalogRowHash: opened.articles[0].catalogRowHash,
      publishable: true,
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(saved.ok, true);
    assert.equal(saved.wrote, true);

    const raw = await readFile(join(root, "articles", `${id}.json`), "utf8");
    const file = JSON.parse(raw);
    assert.equal(file.schema_version, "minimus-folio-local-review.v1");
    assert.equal(file.publishable, true);
    assert.equal(file.notes.comments[0].body, "Say where the link goes");

    const storage = memoryStorage();
    const imported = parseImportedDraftJSON(raw);
    const placed = placeImportedDraft({
      parsed: imported,
      filename: `${id}.json`,
      storage,
      now: "2026-12-07T19:00:00.000Z",
    });
    assert.equal(imported.ok, true);
    assert.equal(placed.ok, true);
    assert.equal(placed.placement, "center");
    assert.equal(placed.documentId, id);
    assert.equal(readCenterLibrary(storage).map((entry) => entry.id).join(","), id);
    assert.equal(readDraftLibrary(storage).length, 0);
    assert.equal(imported.publishable, true);

    const workflow = browserWorkflowFromReviewImport(imported, {
      comments: [{ id: "comment-9", quote: "Ready quote", body: "Ready body", location: "Body", status: "open" }],
      activity: [{ id: "activity-9", kind: "status", title: "Marked ready", body: "ready flag", createdAt: "2026-12-07T18:00:00.000Z" }],
      suggestion: { status: "dismissed" },
      reviewStatus: "ready",
      readyMarkedAt: "2026-12-07T18:00:00.000Z",
    });
    const demo = createDemoStorage(storage);
    demo.setItem(demoStorageKey(id, "workflow"), JSON.stringify(workflow));
    const storedWorkflow = JSON.parse(demo.getItem(demoStorageKey(id, "workflow")));
    assert.equal(storedWorkflow.reviewStatus, "draft");
    assert.equal(storedWorkflow.readyMarkedAt, null);
    assert.equal(imported.publishable, true);
    assert.notEqual(imported.publishable, file.review.status);
    assert.equal(storedWorkflow.comments[0].body, "Say where the link goes");
    assert.equal(storedWorkflow.comments[0].status, "open");
    assert.equal(storedWorkflow.activity[0].body, "Keep this decision note");
    assert.equal(storedWorkflow.suggestion.status, "dismissed");
    assert.equal(await readFile(join(root, "articles", `${id}.json`), "utf8").then((text) => JSON.parse(text).publishable), true);

    const articlePackage = compileArticlePackage({
      documentId: id,
      title: "Reset your password",
      editorJSON: centerParagraph("Publish this body."),
    });
    const serializedTrue = compileLocalReviewData(articlePackage, decisionNotes, true);
    assert.equal(serializedTrue.publishable, true);
    assert.notEqual(serializedTrue.publishable, serializedTrue.review.status);
    assert.equal(parseImportedDraftJSON(JSON.stringify(serializedTrue)).publishable, true);
    const serializedAbsent = compileLocalReviewData(articlePackage, decisionNotes);
    assert.equal(Object.hasOwn(serializedAbsent, "publishable"), false);
    assert.notEqual(parseImportedDraftJSON(JSON.stringify(serializedAbsent)).publishable, true);
    const serializedFalse = compileLocalReviewData(articlePackage, decisionNotes, false);
    assert.equal(serializedFalse.publishable, false);
    assert.equal(parseImportedDraftJSON(JSON.stringify(serializedFalse)).publishable, false);
    assert.equal(parseImportedDraftJSON(JSON.stringify(serializedFalse)).reviewNotes.comments[0].body, "Say where the link goes");
  });
});

test("a review file with no publishable field imports as not publishable and comments still round-trip", () => {
  const raw = centerReviewJSON({
    id: "reset-password",
    title: "Reset your password",
    body: "Unmarked body.",
    notes: decisionNotes,
  });
  assert.equal(Object.hasOwn(JSON.parse(raw), "publishable"), false);
  const storage = memoryStorage();
  const imported = parseImportedDraftJSON(raw);
  const placed = placeImportedDraft({
    parsed: imported,
    filename: "reset-password.json",
    storage,
    now: "2026-12-07T19:00:00.000Z",
  });
  assert.equal(imported.ok, true);
  assert.equal(placed.placement, "center");
  assert.equal(readCenterLibrary(storage).map((entry) => entry.id).join(","), "reset-password");
  assert.notEqual(imported.publishable, true);
  assert.equal(imported.reviewNotes.comments[0].body, "Say where the link goes");
  assert.equal(imported.reviewNotes.comments[0].status, "open");
  assert.equal(imported.reviewNotes.comments[0].quote, "Reset link");
  assert.equal(imported.reviewNotes.activity[0].kind, "decision");
  assert.equal(imported.reviewNotes.activity[0].body, "Keep this decision note");

  const explicitFalse = parseImportedDraftJSON(JSON.stringify({ ...JSON.parse(raw), publishable: false }));
  assert.equal(explicitFalse.ok, true);
  assert.equal(explicitFalse.publishable, false);
  assert.notEqual(explicitFalse.publishable, true);
  assert.equal(explicitFalse.reviewNotes.comments[0].body, "Say where the link goes");
  assert.equal(explicitFalse.reviewNotes.activity[0].body, "Keep this decision note");
});

const placeScratchDraft = (storage, rawText, filename) => {
  const parsed = parseImportedDraftFile(rawText, { filename });
  assert.equal(parsed.ok, true);
  const placed = placeImportedDraft({
    parsed,
    filename,
    storage,
    now: "2026-12-07T12:00:00.000Z",
  });
  assert.equal(placed.ok, true);
  assert.equal(placed.placement, "scratch");
  assert.equal(isCustomDraftId(placed.documentId), true);
  assert.equal(readDraftLibrary(storage).some((entry) => entry.id === placed.documentId), true);
  assert.equal(readCenterLibrary(storage).some((entry) => entry.id === placed.documentId), false);
  return { parsed, placed, scratchId: placed.documentId };
};

test("Add to center: a scratch draft joins only with a free id, unique path, and category", async () => {
  const addInput = (filesystem, scratch, { id, path, category }) => ({
    filesystem,
    imageStore: emptyImageStore,
    storage,
    scratchId: scratch.scratchId,
    id,
    path,
    category,
    title: scratch.parsed.title,
    document: scratch.parsed.document,
    now: "2026-12-07T18:00:00.000Z",
  });
  let storage;

  await withCenterFixture(async (root) => {
    storage = memoryStorage();
    const scratch = placeScratchDraft(
      storage,
      "# Reset your password\n\nSend a new link.\n",
      "reset.md",
    );
    const filesystem = createNodeCenterFilesystem(root);
    const added = await addScratchDraftToCenter(addInput(filesystem, scratch, {
      id: "reset-password",
      path: "/reset-password",
      category: "billing",
    }));
    assert.equal(added.openId, "reset-password");
    assert.equal(added.wrote, true);
    assert.equal(added.scratchId, scratch.scratchId);
    assert.notEqual(added.openId, scratch.scratchId);
    assert.equal(readDraftLibrary(storage).some((entry) => entry.id === scratch.scratchId), true);
    assert.equal(readDraftLibrary(storage).some((entry) => entry.id === "reset-password"), false);

    const reviewText = await readFile(join(root, "articles", "reset-password.json"), "utf8");
    const review = JSON.parse(reviewText);
    assert.equal(review.schema_version, "minimus-folio-local-review.v1");
    assert.equal(review.article.local_document_id, "reset-password");
    assert.equal(centerDocumentText(review.document.value), "Send a new link.");
    assert.equal(Object.hasOwn(review, "publishable"), false);
    assert.notEqual(review.publishable, true);
    assert.equal(await filesystem.readFile(`articles/${scratch.scratchId}.json`), null);

    const catalogText = await readFile(join(root, "catalog.json"), "utf8");
    const catalog = JSON.parse(catalogText);
    const row = catalog.articles.find((item) => item.id === "reset-password");
    assert.ok(row, "the folder catalog gains a row for the new center id");
    assert.equal(row.path, "/reset-password");
    assert.equal(row.category, "billing");
    assert.equal(row.updated, "2026-12-07T18:00:00.000Z");

    const second = placeScratchDraft(
      storage,
      "# Send a reset link\n\nUse the same path.\n",
      "send-reset.md",
    );
    const refusedPath = await addScratchDraftToCenter(addInput(filesystem, second, {
      id: "send-a-reset-link",
      path: "/reset-password",
      category: "billing",
    }));
    assert.equal(refusedPath.ok, false);
    assert.equal(refusedPath.wrote, false);
    assert.equal(await readFile(join(root, "catalog.json"), "utf8"), catalogText);
    assert.equal(await readFile(join(root, "articles", "reset-password.json"), "utf8"), reviewText);
    assert.equal(await filesystem.readFile("articles/send-a-reset-link.json"), null);
    assert.equal(readDraftLibrary(storage).some((entry) => entry.id === second.scratchId), true);
    assert.equal(readDraftLibrary(storage).some((entry) => entry.id === "send-a-reset-link"), false);

    const refusedId = await addScratchDraftToCenter(addInput(filesystem, second, {
      id: "reset-password",
      path: "/other-reset",
      category: "billing",
    }));
    assert.equal(refusedId.ok, false);
    assert.equal(refusedId.wrote, false);
    assert.equal(await readFile(join(root, "catalog.json"), "utf8"), catalogText);
    assert.equal(await readFile(join(root, "articles", "reset-password.json"), "utf8"), reviewText);
    assert.equal(await filesystem.readFile("articles/other-reset.json"), null);
  });

  await withCenterFixture(async (root) => {
    storage = memoryStorage();
    const scratch = placeScratchDraft(
      storage,
      "# Reset your password\n\nSend a new link.\n",
      "reset.md",
    );
    const filesystem = createNodeCenterFilesystem(root);
    for (const category of ["", "   "]) {
      const refused = await addScratchDraftToCenter(addInput(filesystem, scratch, {
        id: "reset-password",
        path: "/reset-password",
        category,
      }));
      assert.equal(refused.ok, false);
      assert.equal(refused.wrote, false);
      assert.equal(await filesystem.readFile("catalog.json"), null);
      assert.equal(await filesystem.readFile("articles/reset-password.json"), null);
      assert.equal(readDraftLibrary(storage).some((entry) => entry.id === scratch.scratchId), true);
    }
  });

  await withCenterFixture(async (root) => {
    storage = memoryStorage();
    const story = {
      story: {
        id: 90210,
        uuid: "6c1e0a3a-storyblok-reset",
        slug: "reset-password",
        name: "Reset from Storyblok",
        content: {
          _uid: "page-sb",
          component: "article",
          title: "Reset from Storyblok",
          body: [{
            _uid: "body-sb",
            component: "richtext_block",
            content: {
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Sent from Storyblok." }] }],
            },
          }],
        },
      },
    };
    const scratch = placeScratchDraft(storage, JSON.stringify(story), "storyblok-story.json");
    assert.equal(scratch.parsed.sourceFormat, "storyblok-story");
    assert.notEqual(scratch.scratchId, String(story.story.id));
    assert.notEqual(scratch.scratchId, story.story.uuid);
    assert.notEqual(scratch.scratchId, story.story.slug);
    const filesystem = createNodeCenterFilesystem(root);
    const added = await addScratchDraftToCenter(addInput(filesystem, scratch, {
      id: "billing-reset",
      path: "/billing-reset",
      category: "billing",
    }));
    assert.equal(added.openId, "billing-reset");
    assert.equal(added.scratchId, scratch.scratchId);
    assert.notEqual(added.openId, String(story.story.id));
    assert.notEqual(added.openId, story.story.uuid);
    assert.notEqual(added.openId, story.story.slug);
    assert.notEqual(added.openId, scratch.scratchId);
    const review = JSON.parse(await readFile(join(root, "articles", "billing-reset.json"), "utf8"));
    assert.equal(review.article.local_document_id, "billing-reset");
    assert.equal(centerDocumentText(review.document.value), "Sent from Storyblok.");
    assert.equal(Object.hasOwn(review, "publishable"), false);
    assert.equal(await filesystem.readFile("articles/90210.json"), null);
    assert.equal(await filesystem.readFile(`articles/${story.story.uuid}.json`), null);
    assert.equal(await filesystem.readFile("articles/reset-password.json"), null);
    assert.equal(await filesystem.readFile(`articles/${scratch.scratchId}.json`), null);
    assert.equal(readDraftLibrary(storage).some((entry) => entry.id === scratch.scratchId), true);
    assert.equal(readDraftLibrary(storage).some((entry) => entry.id === "billing-reset"), false);
    const catalog = JSON.parse(await readFile(join(root, "catalog.json"), "utf8"));
    assert.equal(catalog.articles.find((item) => item.id === "billing-reset").path, "/billing-reset");
    assert.equal(catalog.articles.some((item) => item.id === String(story.story.id) || item.id === story.story.slug), false);
  });

  await withCenterFixture(async (root) => {
    storage = memoryStorage();
    const scratch = placeScratchDraft(
      storage,
      "# Reset your password\n\nSend a new link.\n",
      "reset.md",
    );
    const filesystem = createNodeCenterFilesystem(root);
    for (const id of ["existing", "draft-foo"]) {
      const refused = await addScratchDraftToCenter(addInput(filesystem, scratch, {
        id,
        path: "/reset-password",
        category: "billing",
      }));
      assert.equal(refused.ok, false);
      assert.equal(refused.wrote, false);
      assert.notEqual(refused.openId, id);
      assert.equal(await filesystem.readFile("catalog.json"), null);
      assert.equal(await filesystem.readFile(`articles/${id}.json`), null);
      assert.equal(await filesystem.readFile("articles/reset-password.json"), null);
      assert.equal(readDraftLibrary(storage).some((entry) => entry.id === scratch.scratchId), true);
    }
  });
});

const centerLinkCatalog = {
  articles: [
    { id: "pay-invoice", path: "/pay-invoice", title: "Pay a billing invoice", category: "billing", updated: "2026-12-07T16:00:00.000Z" },
    { id: "update-billing", path: "/update-billing", title: "Update billing details", category: "billing", updated: "2026-12-07T18:00:00.000Z" },
    { id: "account-billing", path: "/account-billing", title: "Billing overview", category: "account", updated: "2026-12-07T17:00:00.000Z" },
    { id: "loose-note", path: "/loose-billing", title: "Billing notes", category: "", updated: "2026-12-07T15:00:00.000Z" },
  ],
};

const centerLinkDocument = (href) => ({
  type: "doc",
  content: [{
    type: "paragraph",
    content: [{
      type: "text",
      text: "Read the billing article",
      marks: [{ type: "link", attrs: { href } }],
    }],
  }],
});

const centerLinkHealth = (href, linkAuthority) => compileArticleHealth({
  articlePackage: compileArticlePackage({
    documentId: "pay-invoice",
    title: "Pay a billing invoice",
    editorJSON: centerLinkDocument(href),
  }),
  previewState: { state: "current" },
  draftState: {
    review_status: "draft",
    has_unsaved_changes: false,
    storage_available: true,
    prototype_version: "test",
  },
  linkAuthority,
});

const loadCatalogLinkModules = async () => {
  const finder = await import("./related-link-finder.js");
  const health = await import("./article-health.js");
  return { finder, health };
};

test("Center article catalog link: billing title match suggests the other billing article", async () => {
  const { finder } = await loadCatalogLinkModules();
  const bridge = typeof finder.relatedLinkBridgeForDocument === "function"
    ? finder.relatedLinkBridgeForDocument({
      centerArticle: true,
      catalog: centerLinkCatalog,
      sampleBridge: related,
    })
    : null;
  const report = compileRelatedLinkFinder({
    bridge,
    currentArticle: {
      id: "pay-invoice",
      path: "/pay-invoice",
      title: "Pay a billing invoice",
      category: "billing",
    },
    document: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Pay the billing invoice." }] }] },
    now: "2026-12-07T20:00:00.000Z",
  });
  assert.deepEqual(report.suggestions.map((suggestion) => suggestion.href), ["/update-billing"]);
  assert.equal(report.suggestions[0].path, "/update-billing");
  assert.equal(report.suggestions.some((suggestion) => suggestion.href === "/review"), false);
});

test("catalog link: a center catalog path is navigable and available", async () => {
  const { health } = await loadCatalogLinkModules();
  const linkAuthority = typeof health.linkAuthorityForDocument === "function"
    ? health.linkAuthorityForDocument({
      centerArticle: true,
      catalog: centerLinkCatalog,
      sampleAuthority: { kind: "in_repo", routes: ["/review"], navigable_routes: ["/review"], covered_namespaces: [], asset_paths: [] },
    })
    : { kind: "none" };
  const report = centerLinkHealth("/update-billing", linkAuthority);
  assert.equal(report.link_authority.verified, 1);
  assert.equal(report.findings.some((finding) => finding.check_id === "link_internal_route_missing"), false);
  assert.equal(report.findings.some((finding) => finding.check_id === "link_internal_route_unverifiable"), false);
  assert.equal(report.summary.blocker, 0);
});

test("catalog link: /not-in-catalog stays an unverifiable warning", async () => {
  const { health } = await loadCatalogLinkModules();
  const linkAuthority = typeof health.linkAuthorityForDocument === "function"
    ? health.linkAuthorityForDocument({
      centerArticle: true,
      catalog: centerLinkCatalog,
      sampleAuthority: { kind: "in_repo", routes: ["/review"], navigable_routes: ["/review"], covered_namespaces: ["/"], asset_paths: [] },
    })
    : { kind: "none" };
  const report = centerLinkHealth("/not-in-catalog", linkAuthority);
  const unverifiable = report.findings.find((finding) => finding.check_id === "link_internal_route_unverifiable");
  assert.equal(unverifiable?.severity, "warning");
  assert.equal(report.findings.some((finding) => finding.check_id === "link_internal_route_missing"), false);
  assert.equal(report.findings.some((finding) => finding.severity === "blocker"), false);
});

test("Center article catalog link: a scratch draft with an empty category gets no center suggestions", async () => {
  const { finder } = await loadCatalogLinkModules();
  const bridge = typeof finder.relatedLinkBridgeForDocument === "function"
    ? finder.relatedLinkBridgeForDocument({
      centerArticle: false,
      catalog: centerLinkCatalog,
      sampleBridge: related,
    })
    : null;
  const report = compileRelatedLinkFinder({
    bridge,
    currentArticle: {
      id: "scratch",
      path: "",
      title: "Pay a billing invoice",
      category: "",
    },
    document: { type: "doc", content: [] },
    now: "2026-12-07T20:00:00.000Z",
  });
  assert.equal(bridge, related);
  assert.equal(report.suggestions.length, 0);
  assert.equal(report.suggestions.some((suggestion) => suggestion.path === "/update-billing"), false);
});

test("catalog link: sample-guide health still uses the build-time routes", async () => {
  const { finder, health } = await loadCatalogLinkModules();
  const buildTimeAuthority = {
    kind: "in_repo",
    version: "article-health-link-authority.v3",
    routes: ["/first-draft", "/sections", "/review"],
    navigable_routes: ["/first-draft", "/sections", "/review"],
    covered_namespaces: [],
    asset_paths: [],
  };
  const linkAuthority = typeof health.linkAuthorityForDocument === "function"
    ? health.linkAuthorityForDocument({
      centerArticle: false,
      catalog: centerLinkCatalog,
      sampleAuthority: buildTimeAuthority,
    })
    : { kind: "none", routes: [], navigable_routes: [] };
  const sampleBridge = typeof finder.relatedLinkBridgeForDocument === "function"
    ? finder.relatedLinkBridgeForDocument({
      centerArticle: false,
      catalog: centerLinkCatalog,
      sampleBridge: related,
    })
    : null;
  assert.equal(sampleBridge, related);
  assert.deepEqual(linkAuthority.routes, buildTimeAuthority.routes);
  assert.equal(linkAuthority.routes.includes("/update-billing"), false);
  const reviewHealth = centerLinkHealth("/review", linkAuthority);
  assert.equal(reviewHealth.link_authority.kind, "in_repo");
  assert.equal(reviewHealth.link_authority.verified, 1);
  assert.equal(reviewHealth.findings.some((finding) => finding.check_id === "link_internal_route_missing"), false);
  assert.equal(reviewHealth.findings.some((finding) => finding.check_id === "link_internal_route_unverifiable"), false);
  const catalogOnly = centerLinkHealth("/update-billing", linkAuthority);
  assert.equal(catalogOnly.link_authority.verified, 0);
  assert.equal(catalogOnly.findings.find((finding) => finding.check_id === "link_internal_route_unverifiable")?.severity, "warning");
  assert.equal(catalogOnly.findings.some((finding) => finding.check_id === "link_internal_route_missing"), false);
});

const NO_MATCH_MESSAGE = "No articles match that search.";
const SHARED_SECTION_TEXT = "Shared section text that publish must not read.";
const PRIVATE_REVIEW_NOTE = "private-review-note-should-not-publish";
const STORYBLOK_EXPORT_MARKER = "STORYBLOK_EXPORT_MARKER";

const publishReviewJSON = ({ id, title, body, document, notes, publishable, related }) => `${JSON.stringify({
  schema_version: "minimus-folio-local-review.v1",
  article: { title, local_document_id: id },
  document: { format: "tiptap-json", value: document || centerParagraph(body) },
  ...(notes ? { notes } : {}),
  ...(publishable === true || publishable === false ? { publishable } : {}),
  ...(related ? { related } : {}),
}, null, 2)}\n`;

const withPublishDirs = async (run) => {
  const center = await mkdtemp(join(tmpdir(), "minimus-folio-center-"));
  const workspace = await mkdtemp(join(tmpdir(), "minimus-folio-help-site-"));
  const out = join(workspace, "output");
  try {
    await mkdir(out);
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(center, "images"), { recursive: true });
    return await run(center, out);
  } finally {
    await rm(center, { recursive: true, force: true });
    await rm(workspace, { recursive: true, force: true });
  }
};

const spawnPublishCenter = (center, out, extra = [], nodeArgs = []) => spawnSync(process.execPath, [
  ...nodeArgs,
  resolve("scripts/publish-center.mjs"),
  "--center",
  center,
  "--out",
  out,
  ...extra,
], { encoding: "utf8" });

const runPublishCenter = (center, out, extra = []) => {
  const result = spawnPublishCenter(center, out, extra);
  assert.equal(
    result.status,
    0,
    `publish-center.mjs failed\n${result.stderr || ""}\n${result.stdout || ""}`,
  );
  return JSON.parse(result.stdout);
};

const spawnRollback = (out, nodeArgs = []) => spawnSync(process.execPath, [
  ...nodeArgs, resolve("scripts/publish-center.mjs"), "--rollback", "--out", out,
], { encoding: "utf8" });

const publishFault = (code) => ["--import", `data:text/javascript,${encodeURIComponent(`
  import fs from "node:fs/promises";
  import { syncBuiltinESMExports } from "node:module";
  import { basename, dirname } from "node:path";
  ${code}
  syncBuiltinESMExports();
`)}`];

const publicFiles = async (out) => (await listRelativeFiles(out))
  .map((file) => file.replaceAll("\\", "/"))
  .sort();

const publicText = async (out) => {
  const chunks = [];
  for (const file of await publicFiles(out)) {
    chunks.push(await readFile(join(out, file), "utf8"));
  }
  return chunks.join("\n");
};

const writePublishableResetArticle = async (center, { imageHash = null, includeImage = false } = {}) => {
  const content = [
    { type: "paragraph", content: [{ type: "text", text: "Send a reset link to the inbox." }] },
    { type: "paragraph", content: [{ type: "text", text: "Terms & conditions apply." }] },
    {
      type: "patternBlock",
      attrs: {
        patternType: "warning",
        message: "Copy the current password first.",
        patternData: { body: "Copy the current password first." },
      },
    },
  ];
  if (includeImage) {
    content.push({
      type: "assetBlock",
      attrs: {
        contentHash: imageHash,
        alt: "Reset diagram",
        title: "diagram.png",
        src: "blob:http://127.0.0.1/temp",
      },
    });
  }
  await writeFile(join(center, "articles", "reset-password.json"), publishReviewJSON({
    id: "reset-password",
    title: "Reset your password",
    document: { type: "doc", content },
    publishable: true,
    notes: {
      comments: [{
        id: "comment-1",
        quote: "Reset link",
        body: PRIVATE_REVIEW_NOTE,
        location: "Intro",
        status: "open",
      }],
    },
  }));
};

test("Confluence, OpenAPI, a Zendesk backup, and a changelog become drafts", async () => {
  assert.deepEqual(splitChangelog("Intro\n\n## [1.1.0]\n\nAdded publish.\n\n## Unreleased\n\nAdded intake.\n").map((section) => section.title), ["1.1.0", "Unreleased"]);
  const backup = readZendeskBackup(JSON.stringify({
    articles: [
      { id: 9, title: "Reset", body: "<p>Send a link.</p>", draft: false },
      { id: 10, title: "Secret", body: "<p>Hidden.</p>", draft: true },
    ],
  }));
  assert.equal(backup.ok, true);
  assert.equal(backup.skippedDrafts, 1);
  assert.equal(backup.articles.length, 1);
  assert.equal(backup.articles[0].title, "Reset");
  const spec = readOpenApi(`openapi: 3.0.3
info:
  title: Pets
paths:
  /pets:
    get:
      summary: List pets
      description: Returns the pets.
      parameters:
        - name: limit
          in: query
          description: How many
      responses:
        "200":
          description: A list
`);
  assert.equal(spec.ok, true, spec.error);
  assert.equal(spec.articles[0].title, "List pets");
  assert.match(JSON.stringify(spec.articles[0].blocks), /limit/);
  const page = `<html><head><title>Install - Space - Confluence</title></head><body><div id="main-content" class="wiki-content"><p>Open the installer.</p><img src="attachments/screen.png" alt="Installer"></div></body></html>`;
  const zip = (files) => Buffer.concat(files.map(([name, content]) => {
    const data = Buffer.from(content);
    const compressed = deflateRawSync(data);
    const nameBuf = Buffer.from(name);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    return Buffer.concat([header, nameBuf, compressed]);
  }));
  const packed = zip([
    ["index.html", "<html></html>"],
    ["install.html", page],
    ["attachments/screen.png", ONE_PIXEL_PNG],
  ]);
  const confluence = readConfluenceZip(packed);
  assert.equal(confluence.ok, true, confluence.error);
  assert.equal(confluence.pages.length, 1);
  assert.equal(confluence.pages[0].title, "Install");
  assert.equal(confluence.pages[0].blocks.some((block) => block.type === "image-bytes"), true);

  const root = await mkdtemp(join(tmpdir(), "folio-more-doors-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    await mkdir(center);
    await mkdir(inboxDir);
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    await writeFile(join(inboxDir, "CHANGELOG.md"), "## 1.2.0\n\nAdded folders.\n");
    await writeFile(join(inboxDir, "openapi.yaml"), "openapi: 3.0.3\ninfo:\n  title: Pets\npaths:\n  /pets:\n    get:\n      summary: List pets\n      description: Returns the pets.\n");
    await writeFile(join(inboxDir, "articles.json"), JSON.stringify({
      articles: [{ id: 9, title: "Reset", body: "<p>Send a link.</p>", draft: false }],
    }));
    await writeFile(join(inboxDir, "space.zip"), packed);
    await writeFile(join(root, "config.json"), JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const intake = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", join(root, "config.json")], { encoding: "utf8" });
    assert.equal(intake.status, 0, intake.stderr);
    const report = JSON.parse(intake.stdout);
    assert.deepEqual(report.intake.issues, []);
    const ids = report.intake.articles.map((article) => article.id).sort();
    assert.deepEqual(ids, ["inbox-changelog-1-2-0", "inbox-confluence-install", "inbox-openapi-get-pets", "inbox-zendesk-9"]);
    const changelog = JSON.parse(await readFile(join(center, "articles", "inbox-changelog-1-2-0.json"), "utf8"));
    assert.match(JSON.stringify(changelog.document), /Added folders/);
    const operation = JSON.parse(await readFile(join(center, "articles", "inbox-openapi-get-pets.json"), "utf8"));
    assert.equal(operation.article.title, "List pets");
    assert.equal(operation.profile, "reference");
    assert.match(JSON.stringify(operation.document), /Overview/);
    assert.match(JSON.stringify(operation.document), /Returns the pets/);
    assert.notEqual(operation.publishable, true);
    const zendesk = JSON.parse(await readFile(join(center, "articles", "inbox-zendesk-9.json"), "utf8"));
    assert.match(JSON.stringify(zendesk.document), /Send a link/);
    const pageArticle = JSON.parse(await readFile(join(center, "articles", "inbox-confluence-install.json"), "utf8"));
    assert.match(JSON.stringify(pageArticle.document), /Open the installer/);
    assert.match(JSON.stringify(pageArticle.document), /contentHash/);
    assert.equal((await readdir(join(center, "images"))).length, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Inbox intake keeps a section marker, a local image, and a Started by note", async () => {
  const root = await mkdtemp(join(tmpdir(), "folio-inbox-writer-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    await mkdir(center);
    await mkdir(inboxDir);
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    await writeFile(join(inboxDir, "shot.png"), ONE_PIXEL_PNG);
    await writeFile(join(inboxDir, "reset.md"), `# Reset your password

Send a reset link.

<!-- minimus-folio-section:warning {"message":"Copy the password first."} -->
<!-- /minimus-folio-section -->

![Reset screen](shot.png)
`);
    await writeFile(join(root, "config.json"), JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const intake = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", join(root, "config.json")], { encoding: "utf8" });
    assert.equal(intake.status, 0, intake.stderr);
    const saved = JSON.parse(await readFile(join(center, "articles", "inbox-reset.json"), "utf8"));
    const body = JSON.stringify(saved.document);
    assert.match(body, /"patternType":"warning"/);
    assert.match(body, /Copy the password first/);
    assert.match(body, /"contentHash":"[a-f0-9]{64}"/);
    assert.equal(saved.notes.activity[0].title, "Started by");
    assert.equal(saved.notes.activity[0].body, "Inbox · reset.md");
    assert.equal(saved.inbox_source.file, "reset.md");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Markdown intake keeps a docs folder, a front-matter title, and a nearby image", async () => {
  const root = await mkdtemp(join(tmpdir(), "folio-docs-inbox-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    const config = join(root, "config.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(inboxDir, "setup", "images"), { recursive: true });
    await mkdir(join(inboxDir, "node_modules"), { recursive: true });
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    await writeFile(join(inboxDir, "setup", "images", "screen.png"), ONE_PIXEL_PNG);
    await writeFile(join(inboxDir, "setup", "index.md"), `---
title: "Install the app"
---

Open the installer.

![Installer](images/screen.png)

See [the note](../note.md).
`);
    await writeFile(join(inboxDir, "note.md"), "# A short note\n\nRead this first.\n");
    await writeFile(join(inboxDir, "node_modules", "secret.md"), "# Secret\n\nDo not import.\n");
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const intake = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", config], { encoding: "utf8" });
    assert.equal(intake.status, 0, intake.stderr);
    const report = JSON.parse(intake.stdout);
    assert.deepEqual(report.intake.issues, []);
    assert.deepEqual(report.intake.articles.map((article) => article.id).sort(), ["inbox-note", "inbox-setup"]);
    const saved = JSON.parse(await readFile(join(center, "articles", "inbox-setup.json"), "utf8"));
    assert.equal(saved.article.title, "Install the app");
    assert.equal(saved.inbox_source.file, "setup/index.md");
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    assert.equal(catalog.articles.find((row) => row.id === "inbox-setup").path, "/guides/setup");
    assert.equal(catalog.articles.find((row) => row.id === "inbox-note").path, "/guides/note");
    const body = JSON.stringify(saved.document);
    assert.match(body, /\/guides\/note/);
    assert.match(body, /contentHash/);
    assert.equal(await readdir(join(center, "images")).then((names) => names.length), 1);
    assert.equal(await readFile(join(center, "articles", "inbox-node-modules-secret.json"), "utf8").catch((error) => error.code), "ENOENT");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Review names the center folder steps when Article Health is clear", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(origin);
  await page.locator('[data-surface="preview"]').click();
  await expect(page.locator("[data-page-frame]")).toBeVisible();
  await page.locator('[data-surface="review"]').click();
  await expect(page.locator("[data-review-folder-steps]")).toBeVisible();
  await expect(page.locator("[data-review-open-center]")).toHaveText("Open center folder");
  await expect(page.locator("[data-review-save-center]")).toHaveText("Save center article");
  await expect(page.locator("[data-review-save-center]")).toBeDisabled();
  assert.deepEqual(errors, []);
});

test("A reference article keeps task checks quiet, and a How-to opens its empty field", async (t) => {
  const referencePackage = compileArticlePackage({
    documentId: "scratch",
    title: "List pets",
    editorJSON: {
      type: "doc",
      content: [heading("Parameters"), paragraph("limit (query): How many")],
    },
  });
  const referenceHealth = compileArticleHealth({
    articlePackage: referencePackage,
    previewState: { state: "current" },
    draftState: { review_status: "draft", has_unsaved_changes: false, storage_available: true, prototype_version: "test" },
    profile: "reference",
  });
  assert.equal(referenceHealth.summary.review_readiness.gate, "clear");
  assert.equal(referenceHealth.coverage.find((check) => check.check_id === "reference_facts_empty").verdict, "pass");
  assert.equal(referenceHealth.coverage.find((check) => check.check_id === "question-headings").verdict, "unknown");
  assert.equal(referenceHealth.coverage.find((check) => check.check_id === "question-headings").reason, "This check runs on a task article.");
  const bare = compileArticleHealth({
    articlePackage: compileArticlePackage({
      documentId: "scratch",
      title: "List pets",
      editorJSON: { type: "doc", content: [paragraph("Returns the pets.")] },
    }),
    previewState: { state: "current" },
    draftState: { review_status: "draft", has_unsaved_changes: false, storage_available: true, prototype_version: "test" },
    profile: "reference",
  });
  assert.equal(bare.findings.some((finding) => finding.check_id === "reference_heading_missing"), true);
  const emptyHowTo = healthFor([{
    type: "patternBlock",
    attrs: {
      patternType: "summary-with-steps",
      definitionVersion: 6,
      patternData: {
        summary: "Show detailed steps",
        summaryCards: [{ heading: "Check the draft", body: "Open Review first." }],
        steps: [{ instruction: "Open Review" }, { instruction: "" }],
      },
    },
  }]);
  const stepFinding = emptyHowTo.findings.find((finding) => finding.detail.includes("Step 2 instruction"));
  assert.equal(stepFinding.focus.available, true);
  assert.match(stepFinding.subject.path, /\.steps\[1\]\.instruction$/u);

  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto(origin);
  await page.locator('[data-action="articles"]:visible').click();
  await page.locator("[data-more-starters] > summary").click();
  await page.locator("article.entry-card", { has: page.getByRole("heading", { name: "Lay out the details", exact: true }) }).getByRole("button").click();
  await expect(page.locator("[data-writer-title]")).toHaveText("Lay out the details");
  await page.locator('[data-surface="review"]').click();
  await expect(page.locator("[data-article-profile]")).toContainText("Reference profile");
  await expect(page.locator("[data-article-profile-confidence]")).toBeHidden();
  await page.locator('[data-action="issues"]').click();
  await expect(page.locator('[data-health-standard="question-headings"]')).toContainText("Did not run");
  await expect(page.locator('[data-health-standard="question-headings"]')).toContainText("This check runs on a task article.");
  await page.locator('[data-action="close-drawer"]').click();
  await page.locator('[data-action="articles"]:visible').click();
  await page.locator('[data-action="create-from-scratch"]:visible').click();
  await page.locator("[data-writer-editor] .ProseMirror > p").first().click();
  await page.locator('[data-action="insert-pattern"]').click();
  await page.locator('[data-pattern-choice="summary-with-steps"]').click();
  await page.locator('[data-pattern-inline-field="summary-heading"]').fill("Check the draft");
  await page.locator('[data-pattern-inline-field="summary-body"]').fill("Open Review first.");
  const steps = page.locator('[data-pattern-inline-field="step-instruction"]');
  await steps.nth(0).fill("Open Review");
  await steps.nth(1).fill("Read the findings");
  await page.locator('[data-surface="preview"]').click();
  const canvas = page.locator("[data-article-canvas]");
  await expect(canvas).toContainText("Open Review");
  await expect(canvas).toContainText("Read the findings");
  await expect(canvas.locator("[data-mapping-evidence]")).toContainText("Mapping status");
  await expect(canvas.locator(".preview-limitation__label")).toHaveCount(0);
  await page.locator('[data-surface="review"]').click();
  await page.locator('[data-action="issues"]').click();
  const stepRow = page.locator(".article-health__finding", { hasText: "Step 3 instruction" });
  await expect(stepRow.locator("[data-health-focus]")).toBeEnabled();
  await stepRow.locator("[data-health-focus]").click();
  await expect(page.locator('[data-pattern-inline-field="step-instruction"]').nth(2)).toBeFocused();
  assert.deepEqual(errors, []);
});

test("A new support draft names the profile and the four parts", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  t.after(async () => {
    await browser.close();
    await new Promise((done) => server.close(done));
  });
  const page = await browser.newPage();
  const errors = [];
  const external = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith("data:") && !url.startsWith("blob:")) external.push(url);
  });
  await page.goto(origin);
  await page.locator('[data-action="articles"]:visible').click();
  await page.locator('[data-action="new-support-draft"]:visible').click();
  await expect(page.locator("[data-writer-title]")).toHaveText("Support article");
  assert.deepEqual(errors, []);
  const editor = page.locator("[data-writer-editor] .ProseMirror");
  await expect(editor).toContainText("Issue");
  await expect(editor).toContainText("Environment");
  await expect(editor).toContainText("Resolution");
  await expect(editor).toContainText("Cause");
  await page.locator('[data-surface="review"]').click();
  await expect(page.locator("[data-article-profile]")).toContainText("Support profile");
  await expect(page.locator("[data-article-profile-confidence]")).toHaveValue("work-in-progress");
  await expect(page.locator("[data-review-publishable]")).toBeHidden();
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
});

test("Saved HTML, a Word file, and a ticket become center drafts", async () => {
  assert.equal(sectionBody(supportDocument(), "Issue"), "");
  assert.equal(sectionBody(supportDocument({ issue: "The link expired.", resolution: "Send a new link." }), "Resolution"), "Send a new link.");

  const saved = readSavedArticleHtml(`<h1 class="article-title">Reset the password</h1><section class="article-body"><p>Send a reset link.</p><img src="https://cdn.example/remote.png" alt="Remote"></section>`);
  assert.equal(saved.ok, true);
  assert.equal(saved.title, "Reset the password");
  assert.equal(readSavedArticleHtml("<p>No body</p>").ok, false);
  const ticket = readTicketText("Password reset failed\n\nIssue\nThe link expired.\n\nResolution\nSend a new link.\n", "reset.txt");
  assert.equal(sectionBody(ticket.document, "Issue"), "The link expired.");
  assert.equal(sectionBody(ticket.document, "Resolution"), "Send a new link.");

  const png = ONE_PIXEL_PNG;
  const documentXml = `<?xml version="1.0"?><w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Install the app</w:t></w:r></w:p><w:p><w:r><w:t>Open the installer.</w:t></w:r></w:p></w:body></w:document>`;
  const zip = (files) => Buffer.concat(files.map(([name, content]) => {
      const data = Buffer.from(content);
      const compressed = deflateRawSync(data);
      const nameBuf = Buffer.from(name);
      const header = Buffer.alloc(30);
      header.writeUInt32LE(0x04034b50, 0);
      header.writeUInt16LE(20, 4);
      header.writeUInt16LE(8, 8);
      header.writeUInt32LE(compressed.length, 18);
      header.writeUInt32LE(data.length, 22);
      header.writeUInt16LE(nameBuf.length, 26);
      return Buffer.concat([header, nameBuf, compressed]);
    }));
  const docx = readDocx(zip([["word/document.xml", documentXml]]));
  assert.equal(docx.ok, true);
  assert.equal(docx.title, "Install the app");
  assert.equal(readZip(zip([["word/document.xml", documentXml]])).get("word/document.xml").toString("utf8"), documentXml);

  const root = await mkdtemp(join(tmpdir(), "folio-saved-page-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inboxDir);
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    await writeFile(join(inboxDir, "shot.png"), png);
    await writeFile(join(inboxDir, "page.html"), `<h1 class="article-title">Reset the password</h1><section class="article-body"><p>Send a reset link.</p><img src="shot.png" alt="Reset screen"><img src="https://cdn.example/remote.png" alt="Remote"></section>`);
    await writeFile(join(inboxDir, "install.docx"), zip([["word/document.xml", documentXml]]));
    await writeFile(join(inboxDir, "ticket.txt"), "Password reset failed\n\nIssue\nThe link expired.\n\nResolution\nSend a new link.\n");
    await writeFile(join(root, "config.json"), JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const intake = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", join(root, "config.json")], { encoding: "utf8" });
    assert.equal(intake.status, 0, intake.stderr);
    const report = JSON.parse(intake.stdout);
    assert.deepEqual(report.intake.issues, []);
    const htmlArticle = JSON.parse(await readFile(join(center, "articles", "inbox-page.json"), "utf8"));
    assert.equal(htmlArticle.article.title, "Reset the password");
    assert.match(JSON.stringify(htmlArticle.document), /Send a reset link/);
    assert.equal(htmlArticle.profile, "product");
    assert.deepEqual(report.intake.articles.find((article) => article.file === "page.html").skippedImages, [{
      src: "https://cdn.example/remote.png",
      dropAs: "remote.png",
      alt: "Remote",
    }]);
    assert.equal(report.status, "needs-attention");
    const word = JSON.parse(await readFile(join(center, "articles", "inbox-install.json"), "utf8"));
    assert.equal(word.article.title, "Install the app");
    assert.match(JSON.stringify(word.document), /Open the installer/);
    const solved = JSON.parse(await readFile(join(center, "articles", "inbox-ticket.json"), "utf8"));
    assert.equal(solved.profile, "support");
    assert.equal(solved.confidence, "work-in-progress");
    assert.notEqual(solved.publishable, true);
    assert.equal(solved.notes.activity[0].title, "Started by");
    assert.equal(solved.notes.activity[0].body, "Inbox · ticket.txt");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Intake lists skipped remote images and takes a dropped local copy", async () => {
  const root = await mkdtemp(join(tmpdir(), "folio-skipped-images-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    const config = join(root, "config.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inboxDir);
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    await writeFile(join(inboxDir, "page.html"), `<h1 class="article-title">Reset the password</h1><section class="article-body"><p>Send a reset link.</p><img src="https://cdn.example/remote.png" alt="Remote"><img src="https://cdn.example/other/remote.png" alt="Other"></section>`);
    await writeFile(join(inboxDir, "guide.md"), "# Guide\n\nOpen the screen.\n\n![Screen](https://cdn.example/screen.png)\n");
    await writeFile(join(inboxDir, "articles.json"), JSON.stringify({
      articles: [{ id: 9, title: "Reset", body: "<p>Send a link.</p><img src=\"https://cdn.example/desk.png\" alt=\"Desk\">", draft: false }],
    }));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const intake = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", config], { encoding: "utf8" });
    assert.equal(intake.status, 0, intake.stderr);
    const report = JSON.parse(intake.stdout);
    assert.equal(report.status, "needs-attention");
    assert.deepEqual(report.intake.issues, []);
    const html = report.intake.articles.find((article) => article.file === "page.html");
    assert.deepEqual(html.skippedImages, [
      { src: "https://cdn.example/remote.png", dropAs: "remote.png", alt: "Remote" },
      { src: "https://cdn.example/other/remote.png", dropAs: "remote-2.png", alt: "Other" },
    ]);
    assert.deepEqual(report.intake.articles.find((article) => article.file === "guide.md").skippedImages, [{
      src: "https://cdn.example/screen.png",
      dropAs: "screen.png",
      alt: "Screen",
    }]);
    assert.deepEqual(report.intake.articles.find((article) => article.id === "inbox-zendesk-9").skippedImages, [{
      src: "https://cdn.example/desk.png",
      dropAs: "desk.png",
      alt: "Desk",
    }]);
    const listed = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "review", config, "--short"], { encoding: "utf8" });
    assert.equal(listed.status, 0, listed.stderr);
    assert.match(listed.stdout, /inbox-page: a picture was left out\. https:\/\/cdn\.example\/remote\.png\. Drop a local copy named remote\.png in the inbox\./);
    assert.match(listed.stdout, /Drop a local copy named remote-2\.png in the inbox\./);
    assert.match(listed.stdout, /Drop a local copy named screen\.png in the inbox\./);
    assert.match(listed.stdout, /Drop a local copy named desk\.png in the inbox\./);
    const before = JSON.parse(await readFile(join(center, "articles", "inbox-page.json"), "utf8"));
    assert.doesNotMatch(JSON.stringify(before.document), /cdn\.example/);
    assert.doesNotMatch(JSON.stringify(before.document), /contentHash/);

    await writeFile(join(inboxDir, "remote.png"), ONE_PIXEL_PNG);
    await writeFile(join(inboxDir, "screen.png"), ONE_PIXEL_PNG);
    const filled = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", config], { encoding: "utf8" });
    assert.equal(filled.status, 0, filled.stderr);
    const next = JSON.parse(filled.stdout);
    const page = next.intake.articles.find((article) => article.file === "page.html");
    assert.equal(page.status, "updated");
    assert.deepEqual(page.skippedImages, [{
      src: "https://cdn.example/other/remote.png",
      dropAs: "remote-2.png",
      alt: "Other",
    }]);
    assert.equal(next.intake.articles.find((article) => article.file === "guide.md").skippedImages, undefined);
    const saved = JSON.parse(await readFile(join(center, "articles", "inbox-page.json"), "utf8"));
    const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
    assert.match(JSON.stringify(saved.document), new RegExp(hash));
    assert.equal(JSON.stringify(saved.document).includes("https://cdn.example"), false);
    assert.deepEqual(await readFile(join(center, "images", hash)), ONE_PIXEL_PNG);
    const guide = JSON.parse(await readFile(join(center, "articles", "inbox-guide.json"), "utf8"));
    assert.match(JSON.stringify(guide.document), new RegExp(hash));
    const again = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "review", config, "--short"], { encoding: "utf8" });
    assert.match(again.stdout, /Drop a local copy named remote-2\.png in the inbox\./);
    assert.doesNotMatch(again.stdout, /Drop a local copy named remote\.png in the inbox\./);
    assert.doesNotMatch(again.stdout, /Drop a local copy named screen\.png in the inbox\./);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("A theme file sets colors, type, and a logo, and a bad color stays at the built-in value", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "images", hash), ONE_PIXEL_PNG);
    await writeFile(join(center, "articles", "reset-password.json"), publishReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      body: "Send a reset link.",
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password"),
    ]));
    const plain = runPublishCenter(center, out);
    assert.equal(plain.theme.source, "default");
    assert.equal(plain.theme.font, "serif");
    assert.equal(plain.theme.layout, "stack");
    assert.equal(plain.theme.logo, false);
    const plainHome = await readFile(join(out, "index.html"), "utf8");
    assert.match(plainHome, /--folio-background: #f2ead3/);
    assert.match(plainHome, /Georgia/);
    assert.match(plainHome, /class="layout-stack"/);
    assert.doesNotMatch(plainHome, /class="site-logo"/);

    await writeFile(join(center, "theme.json"), JSON.stringify({
      version: 1,
      background: "#112233",
      text: "#abcdef",
      link: "red;",
      font: "sans",
      logo: hash,
      css: "body{background:url(https://evil.example)}",
    }));
    const themed = runPublishCenter(center, out);
    assert.equal(themed.theme.source, "theme.json");
    assert.equal(themed.theme.font, "sans");
    assert.equal(themed.theme.logo, true);
    const home = await readFile(join(out, "index.html"), "utf8");
    const article = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    assert.match(home, /--folio-background: #112233/);
    assert.match(home, /--folio-text: #abcdef/);
    assert.match(home, /--folio-link: #2f6567/);
    assert.match(home, /system-ui, sans-serif/);
    assert.doesNotMatch(home, /evil\.example/);
    assert.match(home, /class="site-logo"/);
    assert.match(home, new RegExp(`src="/images/${hash}\\.png"`));
    assert.match(article, new RegExp(`src="/images/${hash}\\.png"`));
    assert.equal((await publicFiles(out)).includes(`images/${hash}.png`), true);

    await writeFile(join(center, "theme.json"), "{");
    const blocked = spawnPublishCenter(center, out);
    assert.equal(blocked.status, 1, blocked.stderr || blocked.stdout);
    const ignored = JSON.parse(blocked.stdout);
    assert.equal(ignored.theme.source, "default");
    assert.match(ignored.theme.blocked, /not valid JSON/);
    const restored = await readFile(join(out, "index.html"), "utf8");
    assert.match(restored, /--folio-background: #112233/);
    assert.match(restored, /class="site-logo"/);

    await writeFile(join(center, "theme.json"), JSON.stringify({
      layout: "sidebar",
      background: "#112233",
      text: "#abcdef",
      link: "#2f6567",
      font: "serif",
    }));
    const sidebar = runPublishCenter(center, out);
    assert.equal(sidebar.theme.layout, "sidebar");
    const sideHome = await readFile(join(out, "index.html"), "utf8");
    const sideArticle = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    assert.match(sideHome, /class="layout-sidebar"/);
    assert.match(sideHome, /grid-template-columns: 12rem minmax\(0, 40rem\)/);
    assert.match(sideHome, /aria-label="Categories"/);
    assert.match(sideArticle, /Send a reset link\./);
    assert.match(sideArticle, /class="layout-sidebar"/);
    const layoutBrowser = await chromium.launch({ headless: true });
    try {
      const layoutPage = await layoutBrowser.newPage({ viewport: { width: 1100, height: 800 } });
      await layoutPage.setContent(sideHome.replace(/<script\b[^>]*>[\s\S]*?<\/script>/u, ""));
      const beside = async () => {
        const nav = await layoutPage.locator("nav").boundingBox();
        const article = await layoutPage.locator("main").boundingBox();
        assert.ok(nav && article);
        assert.ok(nav.x + nav.width <= article.x + 1);
        assert.ok(article.y < nav.y + nav.height);
      };
      await beside();
      await layoutPage.setViewportSize({ width: 400, height: 800 });
      const nav = await layoutPage.locator("nav").boundingBox();
      const article = await layoutPage.locator("main").boundingBox();
      assert.ok(nav && article);
      assert.ok(article.y >= nav.y + nav.height - 1);
    } finally {
      await layoutBrowser.close();
    }
    await writeFile(join(center, "theme.json"), JSON.stringify({ layout: "canvas" }));
    const namedOnly = runPublishCenter(center, out);
    assert.equal(namedOnly.theme.layout, "stack");
    assert.match(await readFile(join(out, "index.html"), "utf8"), /class="layout-stack"/);

    await writeFile(join(center, "articles", "reset-password.json"), publishReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      body: "Send a reset link.",
      publishable: true,
      related: ["/help/change-password"],
    }));
    await writeFile(join(center, "articles", "change-password.json"), publishReviewJSON({
      id: "change-password",
      title: "Change your password",
      body: "Pick a new password.",
      publishable: true,
    }));
    await writeFile(join(center, "articles", "billing-note.json"), publishReviewJSON({
      id: "billing-note",
      title: "Read a bill",
      body: "Open the latest bill.",
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password"),
      centerRow("change-password", "/help/change-password"),
      centerRow("billing-note", "/help/billing-note", "Billing"),
    ]));
    await writeFile(join(center, "theme.json"), JSON.stringify({
      layout: "preview",
      font: "papyrus",
      css: "body{background:url(https://evil.example)}",
    }));
    const preview = runPublishCenter(center, out);
    assert.equal(preview.theme.layout, "preview");
    assert.equal(preview.theme.font, "serif");
    const previewHome = await readFile(join(out, "index.html"), "utf8");
    const previewArticle = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const previewChange = await readFile(join(out, "help/change-password/index.html"), "utf8");
    const relatedSection = (html) => html.match(/<nav class="related-articles"[\s\S]*?<\/nav>/u)?.[0] || "";
    const figure = (html) => html.match(/<figure class="preview-figure"[\s\S]*?<\/figure>/u)?.[0] || "";
    assert.match(previewHome, /class="layout-preview"/);
    assert.doesNotMatch(previewHome, /data-preview-figure|class="related-articles"/);
    assert.match(previewArticle, /class="layout-preview"/);
    assert.match(previewArticle, /Send a reset link\./);
    assert.match(previewArticle, /connect-src 'none'/);
    assert.doesNotMatch(previewArticle, /evil\.example|fonts\.google|fonts\.gstatic|@import/);
    const resetRelated = relatedSection(previewArticle);
    assert.match(resetRelated, /Related articles/);
    assert.match(resetRelated, /href="\/help\/change-password"/);
    assert.match(resetRelated, /Change your password/);
    assert.doesNotMatch(resetRelated, /Read a bill|billing-note/);
    const resetFigure = figure(previewArticle);
    assert.match(resetFigure, /data-preview-figure/);
    assert.match(resetFigure, /data-alt="Screenshot"/);
    assert.match(resetFigure, /<figcaption>Screenshot<\/figcaption>/);
    assert.doesNotMatch(resetFigure, /<img/u);
    const changeRelated = relatedSection(previewChange);
    assert.match(changeRelated, /Related articles/);
    assert.doesNotMatch(changeRelated, /href=/);
    assert.match(figure(previewChange), /<figcaption>Screenshot<\/figcaption>/);
    const listed = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    const listedReset = listed.articles.find((article) => article.id === "reset-password");
    const listedChange = listed.articles.find((article) => article.id === "change-password");
    assert.match(listedReset.body, /Send a reset link\./);
    assert.match(listedReset.body, /Related articles/);
    assert.doesNotMatch(listedReset.body, /Screenshot/);
    assert.doesNotMatch(listedChange.body, /Related articles|Screenshot/);
  });
});

test("A screenshot slot keeps its article, step or field, and alt text, and new image bytes do not approve the revision", async () => {
  const otherPng = Buffer.concat([ONE_PIXEL_PNG, Buffer.from([0])]);
  const stepHash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const fieldHash = createHash("sha256").update(otherPng).digest("hex");
  await withPublishDirs(async (center, out) => {
    const filesystem = createNodeCenterFilesystem(center);
    const id = "reset-password";
    const reviewPath = join(center, "articles", `${id}.json`);
    const articleBefore = publishReviewJSON({
      id,
      title: "Reset your password",
      body: "Send a reset link.",
      publishable: true,
    });
    await writeFile(reviewPath, articleBefore);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow(id, "/help/reset-password"),
    ]));
    await writeFile(join(center, "theme.json"), JSON.stringify({ layout: "preview" }));
    const figureOf = (html) => html.match(/<figure class="preview-figure"[\s\S]*?<\/figure>/u)?.[0] || "";
    const articleText = () => readFile(reviewPath, "utf8");

    const refused = await saveScreenshotSlot({
      filesystem,
      article: id,
      step: "2",
      field: "screenshot",
      alt: "Both",
    });
    assert.equal(refused.ok, false);
    assert.match(refused.error, /step or a screenshot field/);
    const readOnly = await saveScreenshotSlot({
      filesystem: { kind: "picked-files", writeFile: async () => {} },
      article: id,
      field: "screenshot",
      alt: "Password reset form",
    });
    assert.equal(readOnly.ok, false);
    assert.equal(readOnly.wrote, false);
    assert.equal(await readFile(join(center, "images", "slots.json")).catch((error) => error.code), "ENOENT");

    const step = await saveScreenshotSlot({
      filesystem,
      article: id,
      step: "2",
      alt: "Open settings",
      bytes: ONE_PIXEL_PNG,
    });
    assert.equal(step.ok, true);
    assert.equal(step.slot.article, id);
    assert.equal(step.slot.step, "2");
    assert.equal(step.slot.alt, "Open settings");
    assert.equal(step.slot.hash, stepHash);
    assert.equal(step.slot.field, undefined);
    assert.deepEqual(await readFile(join(center, "images", stepHash)), ONE_PIXEL_PNG);
    assert.equal(await articleText(), articleBefore);
    const stepOnly = runPublishCenter(center, out);
    assert.deepEqual(stepOnly.blockers, []);
    const stepPage = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const stepFigure = figureOf(stepPage);
    assert.match(stepFigure, new RegExp(`src="/images/${stepHash}\\.png"`));
    assert.match(stepFigure, /alt="Open settings"/);
    assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /data-preview-figure/);

    const missing = await saveScreenshotSlot({
      filesystem,
      article: id,
      field: "screenshot",
      alt: "Password reset form",
      hash: fieldHash,
    });
    assert.equal(missing.ok, true);
    assert.equal(missing.slot.hash, fieldHash);
    assert.equal(await articleText(), articleBefore);
    const recorded = await readScreenshotSlots(filesystem);
    assert.deepEqual(recorded.map((slot) => slot.field || slot.step), ["screenshot", "2"]);
    const hidden = runPublishCenter(center, out);
    assert.deepEqual(hidden.blockers, []);
    const emptyPage = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const emptyFigure = figureOf(emptyPage);
    assert.match(emptyFigure, /data-alt="Screenshot"/);
    assert.match(emptyFigure, /<figcaption>Screenshot<\/figcaption>/);
    assert.doesNotMatch(emptyFigure, /<img|Open settings|Password reset form/u);
    const listed = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    assert.doesNotMatch(listed.articles.find((article) => article.id === id).body, /Screenshot|Password reset form|Open settings/);

    const shown = await saveScreenshotSlot({
      filesystem,
      article: id,
      field: "screenshot",
      alt: "Password reset form",
      bytes: otherPng,
    });
    assert.equal(shown.slot.hash, fieldHash);
    assert.equal((await readScreenshotSlots(filesystem)).length, 2);
    assert.equal(await articleText(), articleBefore);
    const withImage = runPublishCenter(center, out);
    assert.deepEqual(withImage.blockers, []);
    const imagePage = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const imageFigure = figureOf(imagePage);
    assert.match(imageFigure, new RegExp(`src="/images/${fieldHash}\\.png"`));
    assert.match(imageFigure, /alt="Password reset form"/);
    assert.doesNotMatch(imageFigure, /Open settings/);
    assert.equal((await publicFiles(out)).includes(`images/${fieldHash}.png`), true);

    const approval = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
    ], { encoding: "utf8" });
    assert.equal(approval.status, 0, approval.stderr);
    const approvedRevision = JSON.parse(await articleText()).approved_revision;
    assert.match(approvedRevision, /^[a-f0-9]{64}$/u);
    const replaced = await saveScreenshotSlot({
      filesystem,
      article: id,
      field: "screenshot",
      alt: "Password reset form",
      bytes: ONE_PIXEL_PNG,
    });
    assert.equal(replaced.ok, true);
    assert.equal(replaced.slot.hash, stepHash);
    assert.equal(replaced.slot.field, "screenshot");
    assert.equal(JSON.parse(await articleText()).approved_revision, approvedRevision);
    assert.equal(JSON.parse(await articleText()).publishable, true);
    const waiting = runPublishCenter(center, out);
    assert.deepEqual(waiting.blockers, []);
    assert.deepEqual(waiting.held, [{
      id,
      path: "/help/reset-password",
      reason: "approval is stale",
      page: "kept",
    }]);
    assert.equal(await readFile(join(out, "help/reset-password/index.html"), "utf8"), imagePage);
  });
});

test("Center gallery lists folder images with article alt text and writes a chosen file by hash", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const document = {
      type: "doc",
      content: [{
        type: "assetBlock",
        attrs: { contentHash: hash, alt: "Password reset form", title: "reset.png" },
      }],
    };
    await writeFile(join(root, "articles", "reset-password.json"), centerReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      document,
    }));
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset"),
    ]));
    await writeFile(join(root, "images", hash), ONE_PIXEL_PNG);
    await writeFile(join(root, "images", "slots.json"), "{}\n");
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    assert.equal(opened.ok, true);
    assert.equal(opened.galleryImages.length, 1);
    assert.equal(opened.galleryImages[0].hash, hash);
    assert.equal(opened.galleryImages[0].alt, "Password reset form");
    const listed = await readCenterGalleryImages(filesystem, opened.articles);
    assert.deepEqual(listed.map((image) => image.hash), [hash]);
    const other = Buffer.concat([ONE_PIXEL_PNG, Buffer.from([1])]);
    const saved = await saveCenterGalleryImage({ filesystem, bytes: other });
    assert.equal(saved.ok, true);
    assert.equal(saved.wrote, true);
    assert.equal(createHash("sha256").update(other).digest("hex"), saved.hash);
    assert.deepEqual(await readFile(join(root, "images", saved.hash)), other);
    const article = await readFile(join(root, "articles", "reset-password.json"), "utf8");
    assert.equal(JSON.parse(article).approved_revision, undefined);
    const again = await saveCenterGalleryImage({ filesystem, bytes: other });
    assert.equal(again.wrote, false);
    assert.equal(again.hash, saved.hash);
  });
});

test("Center review queue lists a missing approval and a stale screenshot", async () => {
  const document = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Send a reset link." }] }],
  };
  const picture = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const words = {
    id: "billing-help",
    path: "/help/billing",
    title: "Billing",
    category: "Account",
    document,
  };
  const canonical = publicationCanonicalJSON(words);
  assert.equal(await sha256Hex(canonical), createHash("sha256").update(canonical).digest("hex"));
  assert.equal(publicationRevision(words), createHash("sha256").update(canonical).digest("hex"));
  const approved = publicationRevision(words);
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const missing = JSON.parse(centerReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      document,
    }));
    missing.publishable = true;
    missing.inbox_source = { file: "reset.md" };
    const stale = JSON.parse(centerReviewJSON({
      id: "billing-help",
      title: "Billing",
      document,
    }));
    stale.publishable = true;
    stale.approved_revision = approved;
    const quiet = JSON.parse(centerReviewJSON({
      id: "draft-note",
      title: "Draft note",
      document,
    }));
    await writeFile(join(root, "articles", "reset-password.json"), `${JSON.stringify(missing, null, 2)}\n`);
    await writeFile(join(root, "articles", "billing-help.json"), `${JSON.stringify(stale, null, 2)}\n`);
    await writeFile(join(root, "articles", "draft-note.json"), `${JSON.stringify(quiet, null, 2)}\n`);
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset"),
      centerRow("billing-help", "/help/billing"),
      centerRow("draft-note", "/help/draft"),
    ]));
    await writeFile(join(root, "images", picture), ONE_PIXEL_PNG);
    await writeFile(join(root, "images", "slots.json"), `${JSON.stringify({
      version: 1,
      slots: [{ alt: "Password reset form", article: "billing-help", field: "screenshot", hash: picture }],
    }, null, 2)}\n`);
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    assert.equal(opened.ok, true);
    const rows = await centerReviewQueue({
      articles: opened.articles,
      slots: await readScreenshotSlots(filesystem),
      verifiedHashes: (await readCenterGalleryImages(filesystem, opened.articles)).map((image) => image.hash),
    });
    assert.deepEqual(rows.map((row) => row.id), ["reset-password", "billing-help"]);
    assert.equal(rows[0].status, "missing");
    assert.equal(rows[0].reason, "reset.md");
    assert.equal(rows[1].status, "stale");
    assert.equal(rows[1].reason, "Picture");
    assert.equal(rows[1].picture.afterAlt, "Password reset form");
    assert.equal(screenshotChangeNote(rows[1].picture), "The screenshot is “Password reset form”.");
  });
});

test("A review row names words, a picture, or both", async () => {
  const oldDocument = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Read an invoice." }] }],
  };
  const newDocument = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Read the new invoice." }] }],
  };
  const picture = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const replacement = createHash("sha256").update(Uint8Array.of(1, 2, 3, 4)).digest("hex");
  const bothPrior = {
    id: "both-help",
    path: "/help/both",
    title: "Both",
    category: "Account",
    document: oldDocument,
    screenshots: [{ alt: "Old invoice", field: "screenshot", hash: picture }],
  };
  const missingPrior = {
    id: "missing-picture",
    path: "/help/missing",
    title: "Missing",
    category: "Account",
    document: oldDocument,
    screenshots: [{ alt: "Password reset form", field: "screenshot", hash: picture }],
  };
  const wordsPrior = {
    id: "words-only",
    path: "/help/words",
    title: "Words",
    category: "Account",
    document: oldDocument,
  };
  const article = (id, path, title, document, approved) => ({
    id,
    path,
    title,
    category: "Account",
    document,
    publishable: true,
    metadata: { approved_revision: approved },
  });
  const rows = await centerReviewQueue({
    articles: [
      article("both-help", "/help/both", "Both", newDocument, publicationRevision(bothPrior)),
      article("missing-picture", "/help/missing", "Missing", oldDocument, publicationRevision(missingPrior)),
      article("words-only", "/help/words", "Words", newDocument, publicationRevision(wordsPrior)),
    ],
    slots: [
      { alt: "New invoice", article: "both-help", field: "screenshot", hash: replacement },
      { alt: "Password reset form", article: "missing-picture", field: "screenshot", hash: picture },
    ],
    verifiedHashes: [replacement],
    snapshots: {
      "both-help": bothPrior,
      "missing-picture": missingPrior,
      "words-only": wordsPrior,
    },
  });
  assert.equal(rows.find((row) => row.id === "both-help").reason, "Words and picture");
  assert.equal(screenshotChangeNote(rows.find((row) => row.id === "both-help").picture), "The screenshot alt text changed from “Old invoice” to “New invoice”.");
  assert.equal(rows.find((row) => row.id === "missing-picture").reason, "Picture missing");
  assert.equal(screenshotChangeNote(rows.find((row) => row.id === "missing-picture").picture), "The screenshot “Password reset form” is missing.");
  assert.equal(rows.find((row) => row.id === "words-only").reason, "Words");
  assert.equal(rows.find((row) => row.id === "words-only").picture, null);
  for (const row of rows) {
    assert.doesNotMatch(row.reason, new RegExp(picture));
    assert.doesNotMatch(screenshotChangeNote(row.picture || {}), new RegExp(picture));
    assert.doesNotMatch(screenshotChangeNote(row.picture || {}), new RegExp(replacement));
  }
});

test("A dismissed inbox file stays out until its contents change, and a dismissed release update is not written again", async () => {
  await withPublishDirs(async (center, out) => {
    const inbox = join(center, "inbox");
    await mkdir(inbox);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    const sourceFile = join(inbox, "reset.md");
    await writeFile(sourceFile, "# Reset your password\n\nSend a reset link.\n");
    const added = await importMarkdownInbox({ center, inbox, category: "Account", pathPrefix: "/help" });
    assert.equal(added.issues.length, 0, JSON.stringify(added.issues));
    assert.equal(added.articles[0].status, "added");
    const id = added.articles[0].id;
    const articlePath = join(center, "articles", `${id}.json`);
    const saved = JSON.parse(await readFile(articlePath, "utf8"));
    const filesystem = createNodeCenterFilesystem(center);
    const dismissed = await saveCenterDismissal({
      filesystem,
      id,
      dismissed: { inbox: { "reset.md": saved.inbox_source.input } },
    });
    assert.equal(dismissed.ok, true);
    assert.equal(publicationRevision({
      id,
      path: "/help/reset",
      title: saved.article.title,
      category: "Account",
      document: saved.document.value,
    }), publicationRevision({
      id,
      path: "/help/reset",
      title: saved.article.title,
      category: "Account",
      document: JSON.parse(await readFile(articlePath, "utf8")).document.value,
    }));
    const skipped = await importMarkdownInbox({ center, inbox, category: "Account", pathPrefix: "/help" });
    assert.equal(skipped.articles[0].status, "dismissed");
    await writeFile(sourceFile, "# Reset your password\n\nSend a new link.\n");
    const changed = await importMarkdownInbox({ center, inbox, category: "Account", pathPrefix: "/help" });
    assert.equal(changed.articles[0].status, "updated");

    const releaseArticle = "billing-help";
    const document = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Read the invoice." }] }] };
    const review = JSON.parse(centerReviewJSON({ id: releaseArticle, title: "Billing", document }));
    review.publishable = true;
    await writeFile(join(center, "articles", `${releaseArticle}.json`), `${JSON.stringify(review, null, 2)}\n`);
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    catalog.articles.push(centerRow(releaseArticle, "/help/billing"));
    await writeFile(join(center, "catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`);
    const source = join(center, "release.json");
    const change = "The reset link now expires after one hour.";
    await writeFile(source, JSON.stringify({
      version: "1.2.3",
      summary: "Password reset links expire sooner.",
      changes: ["Reset links expire after one hour."],
      updates: [{ id: releaseArticle, change }],
    }));
    const first = await generateReleaseNotes({ inbox, center, source, category: "Account", pathPrefix: "/help" });
    assert.equal(first.updates[0].action, "updated");
    const written = JSON.parse(await readFile(join(center, "articles", `${releaseArticle}.json`), "utf8"));
    written.dismissed = { updates: { "1.2.3": written.release_notice.updates["1.2.3"] } };
    written.document.value.content = document.content;
    await writeFile(join(center, "articles", `${releaseArticle}.json`), `${JSON.stringify(written, null, 2)}\n`);
    const second = await generateReleaseNotes({ inbox, center, source, category: "Account", pathPrefix: "/help" });
    assert.equal(second.updates[0].action, "dismissed");
    const held = JSON.parse(await readFile(join(center, "articles", `${releaseArticle}.json`), "utf8"));
    assert.equal(JSON.stringify(held.document.value.content), JSON.stringify(document.content));
    delete held.dismissed;
    delete held.release_notice.updates["1.2.3"];
    await writeFile(join(center, "articles", `${releaseArticle}.json`), `${JSON.stringify(held, null, 2)}\n`);
    const third = await generateReleaseNotes({ inbox, center, source, category: "Account", pathPrefix: "/help" });
    assert.equal(third.updates[0].action, "updated");
    const restored = await readFile(join(center, "articles", `${releaseArticle}.json`), "utf8");
    assert.match(restored, /expires after one hour/);
    const approved = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"),
      "--center", center,
      "--approve", releaseArticle,
    ], { encoding: "utf8" });
    assert.equal(approved.status, 0, approved.stderr);
    const before = runPublishCenter(center, out);
    assert.deepEqual(before.blockers, []);
    const page = await readFile(join(out, "help/billing/index.html"), "utf8");
    const marked = JSON.parse(await readFile(join(center, "articles", `${releaseArticle}.json`), "utf8"));
    marked.dismissed = { updates: { "1.2.3": marked.release_notice.updates["1.2.3"] } };
    await writeFile(join(center, "articles", `${releaseArticle}.json`), `${JSON.stringify(marked, null, 2)}\n`);
    const after = runPublishCenter(center, out);
    assert.deepEqual(after.blockers, []);
    assert.equal(await readFile(join(out, "help/billing/index.html"), "utf8"), page);
  });
});

test("Browser image gallery lists a center-folder image and its article alt text", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const document = {
    type: "doc",
    content: [{
      type: "assetBlock",
      attrs: { contentHash: hash, alt: "Password reset form", title: "reset.png" },
    }],
  };
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const storage = await navigator.storage.getDirectory();
      return storage.getDirectoryHandle("Gallery center");
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("dialog", (dialog) => dialog.accept());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(async ({ catalog, review, hash, png }) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Gallery center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    const images = await folder.getDirectoryHandle("images", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", catalog);
    await write(articles, "reset-password.json", review);
    await write(images, hash, Uint8Array.from(png));
  }, {
    catalog: centerCatalogJSON([centerRow("reset-password", "/help/reset")]),
    review: centerReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      document,
    }),
    hash,
    png: [...ONE_PIXEL_PNG],
  });
  await page.locator('[data-action="articles"]:visible').click();
  await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  await expect(page.locator("[data-writer-title]")).toHaveText("Reset your password");
  await page.getByRole("button", { name: "Image: choose from the image gallery" }).click();
  const card = page.locator(`[data-center-image="${hash}"]`);
  await expect(card).toBeVisible();
  await expect(card).toHaveText("Alt: Password reset form");
  await expect(page.locator("[data-asset-source-status]")).toContainText("center folder");
  assert.deepEqual(errors, []);
});

test("Browser review queue lists a missing approval and a stale screenshot", async (t) => {
  const server = createDemoServer(root);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const document = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Send a reset link." }] }],
  };
  const picture = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const approved = publicationRevision({
    id: "billing-help",
    path: "/help/billing",
    title: "Billing",
    category: "Account",
    document,
  });
  const missing = JSON.parse(centerReviewJSON({
    id: "reset-password",
    title: "Reset your password",
    document,
  }));
  missing.publishable = true;
  missing.inbox_source = { file: "reset.md" };
  const stale = JSON.parse(centerReviewJSON({
    id: "billing-help",
    title: "Billing",
    document,
  }));
  stale.publishable = true;
  stale.approved_revision = approved;
  const oldDocument = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Read an invoice." }] }],
  };
  const newDocument = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Read the new invoice." }] }],
  };
  const bothSnapshot = {
    id: "both-help",
    path: "/help/both",
    title: "Both",
    category: "Account",
    document: oldDocument,
    screenshots: [{ alt: "Old invoice", field: "screenshot", hash: picture }],
  };
  const bothApproved = publicationRevision(bothSnapshot);
  const both = JSON.parse(centerReviewJSON({ id: "both-help", title: "Both", document: newDocument }));
  both.publishable = true;
  both.approved_revision = bothApproved;
  const aged = JSON.parse(centerReviewJSON({ id: "aged-help", title: "Aged", document }));
  aged.publishable = true;
  aged.approved_revision = publicationRevision({
    id: "aged-help",
    path: "/help/aged",
    title: "Aged",
    category: "Account",
    document,
    screenshots: [{ alt: "Old export", field: "screenshot", hash: picture }],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const storage = await navigator.storage.getDirectory();
      return storage.getDirectoryHandle("Queue center");
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const billingSnapshot = {
    id: "billing-help",
    path: "/help/billing",
    title: "Billing",
    category: "Account",
    document,
  };
  await page.evaluate(async ({ catalog, missingReview, staleReview, bothReview, agedReview, searchReview, snapshotName, snapshot, billingSnapshotName, billingSnapshot, slots, picture, png }) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Queue center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    const images = await folder.getDirectoryHandle("images", { create: true });
    const approved = await folder.getDirectoryHandle(".folio-approved", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", catalog);
    await write(articles, "reset-password.json", missingReview);
    await write(articles, "billing-help.json", staleReview);
    await write(articles, "both-help.json", bothReview);
    await write(articles, "aged-help.json", agedReview);
    await write(articles, "search-reset-a-password.json", searchReview);
    await write(approved, snapshotName, snapshot);
    await write(approved, billingSnapshotName, billingSnapshot);
    await write(images, "slots.json", slots);
    await write(images, picture, Uint8Array.from(png));
  }, {
    catalog: centerCatalogJSON([
      centerRow("reset-password", "/help/reset"),
      centerRow("billing-help", "/help/billing"),
      centerRow("both-help", "/help/both"),
      centerRow("aged-help", "/help/aged"),
      centerRow("search-reset-a-password", "/help/reset-a-password", "Files"),
    ]),
    agedReview: `${JSON.stringify(aged, null, 2)}\n`,
    missingReview: `${JSON.stringify(missing, null, 2)}\n`,
    staleReview: `${JSON.stringify(stale, null, 2)}\n`,
    bothReview: `${JSON.stringify(both, null, 2)}\n`,
    searchReview: `${JSON.stringify({
      article: { local_document_id: "search-reset-a-password", title: "reset a password" },
      document: { format: "tiptap-json", value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "This search does not have a page yet." }] }] } },
      publishable: false,
      search_gap: { query: "reset a password" },
    }, null, 2)}\n`,
    snapshotName: `${bothApproved}.json`,
    snapshot: `${JSON.stringify(bothSnapshot, null, 2)}\n`,
    billingSnapshotName: `${approved}.json`,
    billingSnapshot: `${JSON.stringify(billingSnapshot, null, 2)}\n`,
    slots: `${JSON.stringify({
      version: 1,
      slots: [
        { alt: "Password reset form", article: "billing-help", field: "screenshot", hash: picture },
        { alt: "New invoice", article: "both-help", field: "screenshot", hash: picture },
        { alt: "Old export", article: "aged-help", field: "screenshot", hash: picture, checked: "2020-01-01" },
      ],
    }, null, 2)}\n`,
    picture,
    png: [...ONE_PIXEL_PNG],
  });
  await page.locator('[data-action="articles"]:visible').click();
  await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  await page.locator("[data-articles-dialog]").getByRole("button", { name: "Close", exact: true }).click();
  await page.locator('[data-surface="review"]').click();
  const missingRow = page.locator('[data-review-queue-article="reset-password"]');
  const staleRow = page.locator('[data-review-queue-article="billing-help"]');
  await expect(missingRow).toContainText("Not approved");
  await expect(missingRow).toContainText("reset.md");
  await expect(staleRow).toContainText("Approval is stale");
  await expect(staleRow).toContainText("Picture");
  await expect(staleRow).toContainText("The screenshot is “Password reset form”.");
  await expect(staleRow.locator("img")).toHaveAttribute("alt", "Password reset form");
  const bothRow = page.locator('[data-review-queue-article="both-help"]');
  await expect(bothRow).toContainText("Words and picture");
  await expect(bothRow).toContainText("The screenshot alt text changed from “Old invoice” to “New invoice”.");
  await expect(bothRow.locator("img")).toHaveAttribute("alt", "New invoice");
  await expect(bothRow).not.toContainText(picture);
  const searchRow = page.locator('[data-review-queue-article="search-reset-a-password"]');
  await expect(searchRow).toContainText("Unpublished");
  await expect(searchRow).toContainText("reset a password");
  await expect(page.locator('[data-review-queue-dismiss="search-reset-a-password"]')).toHaveCount(0);
  const agedRow = page.locator('[data-review-queue-article="aged-help"]');
  await expect(agedRow).toContainText("Picture is old · Not checked since 2020-01-01");
  await page.locator('[data-review-queue-dismiss="aged-help"]').click();
  await expect(agedRow).toBeHidden();
  await page.locator("[data-review-queue] summary").click();
  await expect(page.locator('[data-review-queue-dismiss="aged-help"]')).toHaveText("Restore");
  await page.locator('[data-review-queue-dismiss="aged-help"]').click();
  await expect(agedRow).toBeVisible();
  await staleRow.click();
  await expect(page.locator("[data-writer-title]")).toHaveText("Billing");
  await page.locator('[data-surface="review"]').click();
  await page.locator('[data-action="revision-compare"]:visible').click();
  const drawer = page.locator("[data-drawer]");
  await expect(drawer.locator(".revision-compare__status")).toContainText("No changes since the last approved revision");
  await expect(drawer).not.toContainText(picture);
  await page.locator('[data-action="close-drawer"]').click();
  await page.locator('[data-surface="review"]').click();
  await bothRow.click();
  await expect(page.locator("[data-writer-title]")).toHaveText("Both");
  await page.locator('[data-surface="review"]').click();
  await expect(page.locator("[data-review-revision-reference]")).toContainText("Since the last approved revision");
  await page.locator('[data-action="revision-compare"]:visible').click();
  await expect(drawer.locator(".revision-compare__status")).toContainText("since the last approved revision");
  await expect(drawer).toContainText("Read the new invoice.");
  await expect(drawer).not.toContainText(picture);
  await page.locator('[data-action="close-drawer"]').click();
  await page.locator('[data-surface="review"]').click();
  await page.locator('[data-review-queue-dismiss="reset-password"]').click();
  await expect(page.locator('[data-review-queue-article="reset-password"]')).toBeHidden();
  await page.locator("[data-review-queue] summary").click();
  await expect(page.locator('[data-review-queue-dismiss="reset-password"]')).toHaveText("Restore");
  await page.locator('[data-review-queue-dismiss="reset-password"]').click();
  await expect(page.locator('[data-review-queue-article="reset-password"]')).toBeVisible();
  await expect(page.locator('[data-review-queue-dismiss="reset-password"]')).toHaveText("Not relevant");
});

test("A local screenshot command fills one slot and does not approve the revision", async () => {
  await withPublishDirs(async (center, out) => {
    const id = "reset-password";
    const reviewPath = join(center, "articles", `${id}.json`);
    const pagePath = join(center, "reset.html");
    const recipePath = join(center, "screenshot.json");
    await writeFile(pagePath, "<!DOCTYPE html><title>Reset</title><h1>Reset your password</h1>\n");
    await writeFile(reviewPath, publishReviewJSON({
      id,
      title: "Reset your password",
      body: "Send a reset link.",
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow(id, "/help/reset-password"),
    ]));
    await writeFile(join(center, "theme.json"), JSON.stringify({ layout: "preview" }));
    const capture = async (recipe) => {
      await writeFile(recipePath, JSON.stringify(recipe));
      return spawnSync(process.execPath, [
        resolve("scripts/capture-screenshot.mjs"),
        "--center", center,
        "--recipe", recipePath,
      ], { encoding: "utf8", timeout: 30000 });
    };
    const remote = await capture({
      article: id,
      field: "screenshot",
      alt: "Password reset form",
      page: "https://example.com/reset",
    });
    assert.equal(remote.status, 1, remote.stdout);
    assert.match(remote.stderr, /on this machine/);
    const secret = await capture({
      article: id,
      field: "screenshot",
      alt: "Password reset form",
      page: "reset.html",
      password: "nope",
    });
    assert.equal(secret.status, 1, secret.stdout);
    assert.match(secret.stderr, /account or a password/);
    assert.equal(await readFile(join(center, "images", "slots.json")).catch((error) => error.code), "ENOENT");

    const approval = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
    ], { encoding: "utf8" });
    assert.equal(approval.status, 0, approval.stderr);
    const approved = await readFile(reviewPath);
    const published = runPublishCenter(center, out);
    assert.deepEqual(published.blockers, []);
    const before = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    assert.match(before, /<figcaption>Screenshot<\/figcaption>/);
    assert.doesNotMatch(before, /<img/u);

    const first = await capture({
      article: id,
      field: "screenshot",
      alt: "Password reset form",
      page: "reset.html",
    });
    assert.equal(first.status, 0, first.stderr);
    const report = JSON.parse(first.stdout);
    assert.equal(report.article, id);
    assert.equal(report.field, "screenshot");
    assert.equal(report.alt, "Password reset form");
    assert.equal(report.approved, false);
    assert.match(report.hash, /^[a-f0-9]{64}$/u);
    assert.equal(report.file, `images/${report.hash}`);
    const png = await readFile(join(center, "images", report.hash));
    assert.equal(png[0], 0x89);
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert.equal(createHash("sha256").update(png).digest("hex"), report.hash);
    const slots = JSON.parse(await readFile(join(center, "images", "slots.json"), "utf8"));
    assert.deepEqual(slots.slots, [{
      alt: "Password reset form",
      article: id,
      field: "screenshot",
      hash: report.hash,
      checked: report.checked,
    }]);
    assert.deepEqual(await readFile(reviewPath), approved);
    const again = await capture({
      article: id,
      field: "screenshot",
      alt: "Password reset form",
      page: "reset.html",
    });
    assert.equal(again.status, 0, again.stderr);
    assert.equal(JSON.parse(again.stdout).hash, report.hash);
    assert.deepEqual(await readFile(reviewPath), approved);
    const waiting = runPublishCenter(center, out);
    assert.deepEqual(waiting.blockers, []);
    assert.deepEqual(waiting.held, [{
      id,
      path: "/help/reset-password",
      reason: "approval is stale",
      page: "kept",
    }]);
    assert.equal(await readFile(join(out, "help/reset-password/index.html"), "utf8"), before);
  });
});

test("A screenshot list refreshes every slot and a password writes nothing", async () => {
  await withPublishDirs(async (center, out) => {
    const recipePath = join(center, "screenshots.json");
    const article = async (id, title, body) => {
      const path = join(center, "articles", `${id}.json`);
      await writeFile(path, publishReviewJSON({ id, title, body, publishable: true }));
      const approval = spawnSync(process.execPath, [
        resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
      ], { encoding: "utf8" });
      assert.equal(approval.status, 0, approval.stderr);
      return { path, approved: await readFile(path) };
    };
    await writeFile(join(center, "reset.html"), "<!DOCTYPE html><title>Reset</title><h1>Reset your password</h1>\n");
    await writeFile(join(center, "billing.html"), "<!DOCTYPE html><title>Billing</title><h1>Read an invoice</h1>\n");
    await writeFile(join(center, "export.html"), "<!DOCTYPE html><title>Export</title><h1>Export the file</h1>\n");
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password"),
      centerRow("billing-help", "/help/billing"),
      centerRow("export-file", "/help/export"),
    ]));
    await writeFile(join(center, "theme.json"), JSON.stringify({ layout: "preview" }));
    const reset = await article("reset-password", "Reset your password", "Send a reset link.");
    const billing = await article("billing-help", "Billing", "Read an invoice.");
    const exported = await article("export-file", "Export", "Export the file.");
    const published = runPublishCenter(center, out);
    assert.deepEqual(published.blockers, []);
    const beforeReset = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const capture = async (recipe) => {
      await writeFile(recipePath, JSON.stringify(recipe));
      return spawnSync(process.execPath, [
        resolve("scripts/capture-screenshot.mjs"),
        "--center", center,
        "--recipe", recipePath,
      ], { encoding: "utf8", timeout: 60000 });
    };
    const secret = await capture({
      version: 1,
      slots: [
        { article: "reset-password", field: "screenshot", alt: "Password reset form", page: "reset.html" },
        { article: "billing-help", field: "screenshot", alt: "Invoice", page: "billing.html", password: "nope" },
      ],
    });
    assert.equal(secret.status, 1, secret.stdout);
    assert.match(secret.stderr, /account or a password/);
    assert.equal(await readFile(join(center, "images", "slots.json")).catch((error) => error.code), "ENOENT");

    const listed = await capture({
      version: 1,
      slots: [
        { article: "reset-password", field: "screenshot", alt: "Password reset form", page: "reset.html" },
        { article: "billing-help", field: "screenshot", alt: "Invoice", page: "billing.html" },
      ],
    });
    assert.equal(listed.status, 0, listed.stderr);
    const report = JSON.parse(listed.stdout);
    assert.deepEqual(report.failures, []);
    assert.deepEqual(report.slots.map((item) => item.article), ["reset-password", "billing-help"]);
    assert.equal(report.slots[0].approved, false);
    assert.notEqual(report.slots[0].hash, report.slots[1].hash);
    for (const item of report.slots) {
      const png = await readFile(join(center, "images", item.hash));
      assert.equal(createHash("sha256").update(png).digest("hex"), item.hash);
    }
    assert.deepEqual(await readFile(reset.path), reset.approved);
    assert.deepEqual(await readFile(billing.path), billing.approved);
    const slots = JSON.parse(await readFile(join(center, "images", "slots.json"), "utf8"));
    const rows = await centerReviewQueue({
      articles: [
        {
          id: "reset-password",
          path: "/help/reset-password",
          title: "Reset your password",
          category: "Account",
          document: JSON.parse(reset.approved).document.value,
          publishable: true,
          metadata: JSON.parse(reset.approved),
        },
        {
          id: "billing-help",
          path: "/help/billing",
          title: "Billing",
          category: "Account",
          document: JSON.parse(billing.approved).document.value,
          publishable: true,
          metadata: JSON.parse(billing.approved),
        },
      ],
      slots: slots.slots,
      verifiedHashes: report.slots.map((item) => item.hash),
    });
    assert.deepEqual(rows.map((row) => row.id), ["reset-password", "billing-help"]);
    assert.deepEqual(rows.map((row) => row.status), ["stale", "stale"]);
    assert.deepEqual(rows.map((row) => row.reason), ["Picture", "Picture"]);
    const waiting = runPublishCenter(center, out);
    assert.deepEqual(waiting.held.map(({ id, page }) => [id, page]), [["reset-password", "kept"], ["billing-help", "kept"]]);
    assert.equal(await readFile(join(out, "help/reset-password/index.html"), "utf8"), beforeReset);

    const partial = await capture({
      version: 1,
      slots: [
        { article: "reset-password", field: "screenshot", alt: "Password reset form", page: "reset.html" },
        { article: "billing-help", field: "screenshot", alt: "Invoice", page: "missing.html" },
        { article: "export-file", step: "download", alt: "Export the file", page: "export.html" },
      ],
    });
    assert.equal(partial.status, 1, partial.stdout);
    const partialReport = JSON.parse(partial.stdout);
    assert.deepEqual(partialReport.slots.map((item) => item.article), ["reset-password", "export-file"]);
    assert.deepEqual(partialReport.failures, [{
      article: "billing-help",
      field: "screenshot",
      error: "The screenshot page must be an HTML file on this machine.",
    }]);
    assert.equal(partialReport.slots[0].hash, report.slots[0].hash);
    const after = JSON.parse(await readFile(join(center, "images", "slots.json"), "utf8"));
    assert.deepEqual(after.slots.map((item) => item.article), ["billing-help", "export-file", "reset-password"]);
    assert.equal(after.slots.find((item) => item.article === "billing-help").hash, report.slots[1].hash);
    const exportPng = await readFile(join(center, "images", partialReport.slots[1].hash));
    assert.equal(createHash("sha256").update(exportPng).digest("hex"), partialReport.slots[1].hash);
    assert.deepEqual(await readFile(exported.path), exported.approved);
    assert.deepEqual(await readFile(billing.path), billing.approved);
  });
});

test("Publish the public directory from publishable rows only", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "images", hash), ONE_PIXEL_PNG);
    await mkdir(join(center, "sections"), { recursive: true });
    await writeFile(join(center, "sections", "warning.json"), `${JSON.stringify({
      id: "warning",
      body: SHARED_SECTION_TEXT,
    })}\n`);
    await writeFile(join(center, "reset-password-storyblok-richtext.json"), `${JSON.stringify({
      marker: STORYBLOK_EXPORT_MARKER,
      story: { content: { component: "help_doc" } },
    })}\n`);
    await writePublishableResetArticle(center, { includeImage: true, imageHash: hash });
    await writeFile(join(center, "articles", "billing-note.json"), publishReviewJSON({
      id: "billing-note",
      title: "Unmarked billing article",
      body: "Keep this billing secret.",
    }));
    await writeFile(join(center, "articles", "closed-note.json"), publishReviewJSON({
      id: "closed-note",
      title: "Closed note",
      body: "This closed note stays unpublished.",
      publishable: false,
    }));
    const catalog = centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
      centerRow("billing-note", "/help/billing-note", "Billing"),
      centerRow("closed-note", "/help/closed-note", "Billing"),
    ]);
    await writeFile(join(center, "catalog.json"), catalog);

    const report = runPublishCenter(center, out);
    const files = await publicFiles(out);
    const home = await readFile(join(out, "index.html"), "utf8");
    const article = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const category = await readFile(join(out, "categories/account/index.html"), "utf8");

    assert.equal(report.base, "/");
    assert.deepEqual(report.published.map((row) => row.id), ["reset-password"]);
    assert.equal(report.published[0].path, "/help/reset-password");
    assert.equal(report.published[0].href, "/help/reset-password");
    assert.equal(report.published[0].file, "help/reset-password/index.html");
    assert.equal(report.skipped.find((row) => row.id === "billing-note").reason, "not publishable");
    assert.equal(report.skipped.find((row) => row.id === "closed-note").reason, "not publishable");
    assert.equal(files.includes("index.html"), true);
    assert.equal(files.includes("help/reset-password/index.html"), true);
    assert.equal(files.includes("categories/account/index.html"), true);
    assert.equal(files.some((file) => file.includes("billing-note") || file.includes("closed-note") || file.includes("categories/billing")), false);
    assert.match(home, /href="\/help\/reset-password"/);
    assert.match(home, /href="\/categories\/account"/);
    assert.match(home, />Account</);
    assert.doesNotMatch(home, /Unmarked billing article|Closed note|Billing/);
    assert.match(category, /href="\/help\/reset-password"/);
    assert.match(article, /Send a reset link to the inbox\./);
    assert.match(article, /Terms &amp; conditions apply\./);
    assert.match(article, /Copy the current password first\./);
    assert.doesNotMatch(article, /src="blob:|blob:http/);
    assert.match(article, new RegExp(`src="/images/${hash}\\.png"`));
    assert.match(article, /alt="Reset diagram"/);
    assert.deepEqual(await readFile(join(out, "images", `${hash}.png`)), ONE_PIXEL_PNG);
    assert.equal((await publicText(out)).includes(SHARED_SECTION_TEXT), false);
    assert.equal(await readFile(join(center, "catalog.json"), "utf8"), catalog);
    assert.equal(files.includes("catalog.json"), false);
  });
});

test("Publish retains one prior build and rollback swaps the intact sites", async () => {
  await withPublishDirs(async (center, outParent) => {
    const out = join(outParent, "nested", "site");
    const id = "reset-password";
    const retained = join(dirname(out), ".site.folio-previous");
    await writePublishableResetArticle(center);
    const catalog = join(center, "catalog.json");
    await writeFile(catalog, centerCatalogJSON([centerRow(id, "/help/old-password-page")]));
    runPublishCenter(center, out);
    const manifest = JSON.parse(await readFile(join(out, ".folio-publish-manifest"), "utf8"));
    assert.equal(manifest.format, "minimus-folio-public-site.v1");
    assert.ok(manifest.files["help/old-password-page/index.html"]);
    const first = await publicText(out);
    const missing = spawnRollback(out);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /No retained build/u);

    await writeFile(catalog, centerCatalogJSON([centerRow(id, "/help/reset-password")]));
    runPublishCenter(center, out);
    const second = await publicText(out);
    const files = await publicFiles(out);
    assert.ok(files.includes("help/reset-password/index.html"));
    assert.match(await readFile(join(out, "help/old-password-page/index.html"), "utf8"), /This page moved to <a href="\/help\/reset-password">/u);
    assert.equal(await publicText(retained), first);

    await writeFile(catalog, centerCatalogJSON([centerRow(id, "/help/new-password-page")]));
    runPublishCenter(center, out, ["--check"]);
    assert.equal(await publicText(out), second);
    assert.equal(await publicText(retained), first);
    runPublishCenter(center, out, ["--base", "/manual/"]);
    const third = await publicText(out);
    assert.match(third, /\/manual\/help\/new-password-page/u);
    assert.equal(await publicText(retained), second);
    runPublishCenter(center, out, ["--base", "/manual/"]);
    assert.equal(await publicText(retained), second);

    const rollback = spawnRollback(out);
    assert.equal(rollback.status, 0, rollback.stderr);
    const report = JSON.parse(rollback.stdout);
    assert.equal(report.operation, "rollback");
    assert.deepEqual(report.changes.articles.updated, [{ id, path: "/help/reset-password" }]);
    assert.equal(await publicText(out), second);
    assert.equal(await publicText(retained), third);
    assert.deepEqual(JSON.parse(await readFile(catalog, "utf8")).articles.map(({ path }) => path), ["/help/new-password-page"]);
    const redo = spawnRollback(out);
    assert.equal(redo.status, 0, redo.stderr);
    assert.equal(await publicText(out), third);
    assert.equal(await publicText(retained), second);
    assert.deepEqual((await readdir(dirname(out))).sort(), [".site.folio-previous", "site"]);
  });
});

test("Rollback and publish preserve both builds when validation or replacement fails", async () => {
  await withPublishDirs(async (center, outParent) => {
    const out = join(outParent, "site");
    const retained = join(outParent, ".site.folio-previous");
    const catalog = join(center, "catalog.json");
    const setPath = (path) => writeFile(catalog, centerCatalogJSON([centerRow("reset-password", path)]));
    await writePublishableResetArticle(center);
    await setPath("/first");
    runPublishCenter(center, out);
    await setPath("/second");
    runPublishCenter(center, out);
    const activeText = await publicText(out);
    const retainedText = await publicText(retained);

    const retainedHome = join(retained, "index.html");
    const savedHome = await readFile(retainedHome);
    await writeFile(retainedHome, "Edited retained home");
    let result = spawnRollback(out);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /retained build failed verification/u);
    assert.equal(await readFile(retainedHome, "utf8"), "Edited retained home");
    assert.equal(await publicText(out), activeText);
    await setPath("/third");
    result = spawnPublishCenter(center, out);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /retained build failed verification/u);
    assert.equal(await readFile(retainedHome, "utf8"), "Edited retained home");
    assert.equal(await publicText(out), activeText);
    await writeFile(retainedHome, savedHome);

    const localFile = join(out, "local.txt");
    await writeFile(localFile, "Keep this file.");
    result = spawnRollback(out);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /cannot replace safely/u);
    assert.equal(await readFile(localFile, "utf8"), "Keep this file.");
    assert.equal(await publicText(retained), retainedText);
    await rm(localFile);

    const lock = join(outParent, ".site.folio-publish-lock");
    await mkdir(lock);
    result = spawnRollback(out);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Another publish is active/u);
    assert.equal(await publicText(out), activeText);
    assert.equal(await publicText(retained), retainedText);
    await rm(lock, { recursive: true });

    const fault = publishFault(`
      const rename = fs.rename;
      fs.rename = async (from, to) => {
        if (basename(from) === "previous" && basename(to) === ".site.folio-previous") {
          throw new Error("Injected previous build retention failure");
        }
        return rename(from, to);
      };
    `);
    for (const attempt of [() => spawnRollback(out, fault), () => spawnPublishCenter(center, out, [], fault)]) {
      const result = attempt();
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Injected previous build retention failure/u);
      assert.equal(await publicText(out), activeText);
      assert.equal(await publicText(retained), retainedText);
    }
    assert.deepEqual((await readdir(outParent)).sort(), [".site.folio-previous", "site"]);
  });
});

test("Publish preserves unmarked output and refuses to replace added or locally edited files", async () => {
  await withPublishDirs(async (center, outParent) => {
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    const legacy = join(outParent, "legacy");
    await mkdir(legacy);
    await writeFile(join(legacy, "index.html"), "Previous unmarked home page.");
    await writeFile(join(legacy, "search-index.js"), "Previous unmarked search.");
    const rejected = (out) => {
      const result = spawnPublishCenter(center, out);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Choose a new or empty directory/u);
    };
    rejected(legacy);
    assert.equal(await readFile(join(legacy, "index.html"), "utf8"), "Previous unmarked home page.");
    assert.equal(await readFile(join(legacy, "search-index.js"), "utf8"), "Previous unmarked search.");

    const out = join(outParent, "site");
    runPublishCenter(center, out);
    const unrelated = join(out, "notes.txt");
    const home = join(out, "index.html");
    const untouched = await readFile(home, "utf8");
    await writeFile(unrelated, "Publisher must keep this file.");
    rejected(out);
    assert.equal(await readFile(unrelated, "utf8"), "Publisher must keep this file.");
    assert.equal(await readFile(home, "utf8"), untouched);
    await rm(unrelated);

    await writeFile(home, "Local changes to the public home page.");
    rejected(out);
    assert.equal(await readFile(home, "utf8"), "Local changes to the public home page.");
    assert.deepEqual((await readdir(outParent)).sort(), ["legacy", "site"]);
  });
});

test("Publish preserves the previous site after a staging write, verification, or promotion failure", async () => {
  await withPublishDirs(async (center, outParent) => {
    const out = join(outParent, "site");
    await writePublishableResetArticle(center);
    const catalog = join(center, "catalog.json");
    await writeFile(catalog, centerCatalogJSON([centerRow("reset-password", "/help/previous")]));
    runPublishCenter(center, out);
    const previousFiles = await publicFiles(out);
    const previousText = await publicText(out);
    await writeFile(catalog, centerCatalogJSON([centerRow("reset-password", "/help/replacement")]));

    const writeFailure = publishFault(`
      const write = fs.writeFile;
      fs.writeFile = async (path, ...args) => {
        if (basename(path) === "search-index.js") throw new Error("Injected search-index write failure");
        return write(path, ...args);
      };
    `);
    const corruptedWrite = publishFault(`
      const write = fs.writeFile;
      fs.writeFile = async (path, data, ...args) => {
        return write(path, basename(path) === "search-index.js" ? "Incomplete search index" : data, ...args);
      };
    `);
    const promotionFailure = publishFault(`
      const rename = fs.rename;
      fs.rename = async (from, to) => {
        if (basename(dirname(from)).startsWith(".folio-publish-")) throw new Error("Injected site promotion failure");
        return rename(from, to);
      };
    `);
    for (const [fault, message] of [
      [writeFailure, /Injected search-index write failure/u],
      [corruptedWrite, /The staged public site failed verification/u],
      [promotionFailure, /Injected site promotion failure/u],
    ]) {
      const result = spawnPublishCenter(center, out, [], fault);
      assert.equal(result.status, 1);
      assert.match(result.stderr, message);
      assert.deepEqual(await publicFiles(out), previousFiles);
      assert.equal(await publicText(out), previousText);
      assert.deepEqual(await readdir(outParent), ["site"]);
    }

    const restoreFailure = publishFault(`
      const rename = fs.rename;
      fs.rename = async (from, to) => {
        if (basename(to) === "site") throw new Error("Injected installation and rollback failure");
        return rename(from, to);
      };
    `);
    const result = spawnPublishCenter(center, out, [], restoreFailure);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /recovery directory at .*\.site\.folio-publish-lock/u);
    const recovery = join(outParent, ".site.folio-publish-lock", "previous");
    assert.deepEqual(await publicFiles(recovery), previousFiles);
    assert.equal(await publicText(recovery), previousText);
    assert.deepEqual(await readdir(outParent), [".site.folio-publish-lock"]);
  });
});

test("The portable Minimus Folio Help Center can be edited, published, browsed, and republished", async (t) => {
  await withPublishDirs(async (center, out) => {
    await cp(join(root, "sample-center"), center, { recursive: true });
    const base = "/folio-help/";
    const publish = () => {
      const result = spawnSync(process.execPath, [
        join(root, "publish-center.mjs"), "--center", center, "--out", out, "--base", base,
      ], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return JSON.parse(result.stdout);
    };
    const first = publish();
    assert.deepEqual(first.published.map(({ id }) => id), samplePublishedIds);
    assert.deepEqual(first.skipped, [
      { id: "folio-review-a-draft", path: "/review-a-draft", reason: "not publishable" },
      { id: "folio-share-a-draft", path: "/share-a-draft", reason: "not publishable" },
    ]);
    assert.deepEqual(first.omittedImages, []);
    assert.deepEqual(first.linkWarnings, []);

    const demoServer = createDemoServer();
    const siteServer = createStagedSiteServer({
      directory: out, base, files: (await publicFiles(out)).filter((file) => !file.startsWith(".")),
    });
    const servers = [demoServer, siteServer];
    let browser;
    t.after(async () => {
      await browser?.close();
      await Promise.all(servers.map((server) => new Promise((done) => server.close(done))));
    });
    await Promise.all(servers.map((server) => new Promise((done) => server.listen(0, "127.0.0.1", done))));
    browser = await chromium.launch();
    const site = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const siteURL = `http://127.0.0.1:${siteServer.address().port}${base}`;
    const siteTitle = "Minimus Folio Help Center";
    const publishTitle = "Publish a help center from Minimus Folio";
    const draftTitle = "Save a draft in Minimus Folio";
    const siteHeading = (title) => site.getByRole("heading", { name: title, exact: true });
    const searchResults = site.locator("[data-center-search-results]");
    const search = site.getByRole("searchbox", { name: "Search" });

    await site.goto(siteURL);
    await expect(siteHeading(siteTitle)).toBeVisible();
    const breadcrumb = site.getByRole("navigation", { name: "Breadcrumb" });
    const help = site.getByRole("link", { name: "Get help" });
    await expect(help).toHaveAttribute("href", "mailto:hello@minimus.digital");
    const writingDescription = "Start a draft, use Writer, and keep a copy you can reopen.";
    await expect(site.getByText(writingDescription)).toBeVisible();
    await site.locator("main").getByRole("link", { name: "Writing", exact: true }).click();
    await expect(siteHeading("Writing")).toBeVisible();
    await expect(site.getByText(writingDescription)).toBeVisible();
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText("Writing");
    await site.getByRole("link", { name: draftTitle, exact: true }).click();
    await expect(siteHeading(draftTitle)).toBeVisible();
    await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(draftTitle);
    await expect(breadcrumb.getByRole("link", { name: "Writing", exact: true })).toHaveAttribute("href", `${base}categories/writing`);
    await expect(breadcrumb.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("href", base);
    assert.equal(await site.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    const toolbar = site.getByRole("img", { name: "The Writer toolbar includes Image, Section and Links." });
    await expect.poll(() => toolbar.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    await site.getByRole("link", { name: publishTitle, exact: true }).click();
    await expect(siteHeading(publishTitle)).toBeVisible();
    await expect(site).toHaveURL(/#build-the-public-site$/u);
    await expect(site.locator("#build-the-public-site")).toHaveText("Build the public site");
    await breadcrumb.getByRole("link", { name: "Publishing", exact: true }).click();
    const checkTitle = "Check and approve a help center update";
    await site.getByRole("link", { name: checkTitle, exact: true }).click();
    await expect(siteHeading(checkTitle)).toBeVisible();
    await expect(help).toBeVisible();
    await expect(site.locator("main")).toContainText("--check");
    await site.getByRole("link", { name: draftTitle, exact: true }).click();
    await expect(siteHeading(draftTitle)).toBeVisible();
    const queries = [
      ["How do I reopen my draft?", draftTitle],
      ["Where do I add a warning section?", draftTitle],
      ["How do I export Markdown?", draftTitle],
      ["Can I reopen a draft in the same browser?", draftTitle],
      ["How do I build a static site?", publishTitle],
      ["How do I publish under /help/?", publishTitle],
      ["How do I mark an article publishable?", publishTitle],
      ["How do I check for broken links and missing images?", checkTitle],
      ["Where can I approve a saved revision?", checkTitle],
      ["Where do I see publish blockers?", checkTitle],
      ["How do I roll back a publish?", "Roll back a help center publish"],
      ["How do I generate release notes?", "Run the local publishing workflow"],
    ];
    for (const [query, title] of queries) {
      await search.fill(query);
      await expect(searchResults.getByRole("link").first(), query).toHaveText(title);
    }
    await searchResults.getByRole("link", { name: "Run the local publishing workflow" }).click();
    await expect(siteHeading("Run the local publishing workflow")).toBeVisible();
    await expect(site.locator("main strong").filter({ hasText: "--revision REVISION_ID" })).toBeVisible();
    assert.equal(await site.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await search.fill("broken links");
    await expect(searchResults.getByRole("link")).toHaveCount(1);
    const firstResult = searchResults.getByRole("listitem").first();
    await expect(firstResult).toContainText("Publishing");
    await expect(firstResult.locator("p")).toContainText("broken links and missing images");
    assert.equal(await site.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await firstResult.getByRole("link", { name: checkTitle }).click();
    await expect(siteHeading(checkTitle)).toBeVisible();
    await expect(site).toHaveURL(`${siteURL}check-a-publish/`);
    await search.fill("Review a draft before sharing");
    await expect(searchResults.getByRole("link", { name: "Review a draft before sharing" })).toHaveCount(0);
    await search.fill("two-factor authentication");
    const noResults = site.locator("[data-center-search-empty]");
    await expect(noResults).toHaveText(NO_MATCH_MESSAGE);
    await expect(noResults).toBeVisible();
    assert.equal(await site.getByRole("status").textContent(), NO_MATCH_MESSAGE);
    await search.fill("");
    await expect(noResults).toBeHidden();
    await expect(searchResults.getByRole("link")).toHaveCount(0);

    const editor = await browser.newPage();
    await editor.addInitScript(() => { window.showDirectoryPicker = undefined; });
    editor.on("dialog", (dialog) => dialog.accept());
    await editor.goto(`http://127.0.0.1:${demoServer.address().port}`);
    const openArticles = () => editor.locator('[data-action="articles"]:visible').click();
    await openArticles();
    const chooser = editor.waitForEvent("filechooser");
    await editor.getByRole("button", { name: "Open center folder", exact: true }).click();
    await (await chooser).setFiles(center);
    await editor.getByRole("button", { name: draftTitle, exact: true }).click();
    await expect(editor.locator("[data-writer-title]")).toHaveText(draftTitle);
    const writerToolbar = editor.locator("[data-writer-editor]").getByRole("img", {
      name: "The Writer toolbar includes Image, Section and Links.",
    });
    await expect.poll(() => writerToolbar.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    await openArticles();
    await editor.getByRole("button", { name: publishTitle, exact: true }).click();
    await expect(editor.locator("[data-writer-title]")).toHaveText(publishTitle);
    const opening = editor.locator("[data-writer-editor] .ProseMirror p").first();
    await expect(opening).toContainText("Save the articles you want to share");
    await opening.click();
    await editor.keyboard.press("End");
    const sentence = "Preview this help center after republishing.";
    await editor.keyboard.insertText(` ${sentence} `);
    await expect(opening).toContainText(sentence);
    await openArticles();
    const download = editor.waitForEvent("download");
    await editor.getByRole("button", { name: "Save center article", exact: true }).click();
    const reviewFile = await download;
    assert.equal(reviewFile.suggestedFilename(), "folio-publish-a-help-center.json");
    await reviewFile.saveAs(join(center, "articles", reviewFile.suggestedFilename()));

    const next = publish();
    assert.deepEqual(next.published, first.published);
    assert.deepEqual(next.linkWarnings, first.linkWarnings);
    assert.deepEqual(next.changes.articles, {
      added: [], updated: [{ id: "folio-publish-a-help-center", path: "/publish-a-help-center" }], removed: [],
    });
    const publishedArticle = `${siteURL}publish-a-help-center`;
    await site.goto(publishedArticle);
    await expect(site.locator("main")).toContainText(sentence);
    await search.fill(sentence);
    await expect(searchResults.getByRole("link", { name: publishTitle, exact: true })).toBeVisible();

    const articlePicker = editor.locator("[data-articles-dialog]");
    for (const title of [checkTitle, "Roll back a help center publish", "Run the local publishing workflow"]) {
      if (!await articlePicker.isVisible()) await openArticles();
      await editor.getByRole("button", { name: title, exact: true }).click();
      await expect(editor.locator("[data-writer-title]")).toHaveText(title);
    }
    await expect(editor.locator("[data-writer-editor]")).toContainText("--revision REVISION_ID");
  });
});

test("Publish reports the Folio sample link when its destination becomes unpublished", async () => {
  await withPublishDirs(async (center, out) => {
    await cp(join(root, "sample-center"), center, { recursive: true });
    const options = ["--base", "/folio-help/"];
    assert.deepEqual(runPublishCenter(center, out, options).linkWarnings, []);
    const reviewPath = join(center, "articles", "folio-publish-a-help-center.json");
    const destination = JSON.parse(await readFile(reviewPath, "utf8"));
    await writeFile(reviewPath, JSON.stringify({ ...destination, publishable: false }));
    const before = await publicText(out);
    const check = runPublishCenter(center, out, [...options, "--check"]);
    assert.deepEqual(check.changes.articles, {
      added: [], updated: [], removed: [{ id: "folio-publish-a-help-center", path: "/publish-a-help-center" }],
    });
    assert.equal(await publicText(out), before);
    const result = runPublishCenter(center, out, options);
    assert.deepEqual(result, check);
    assert.deepEqual(result.published.map(({ id }) => id), samplePublishedIds.filter((id) => id !== "folio-publish-a-help-center"));
    assert.deepEqual(result.linkWarnings, [{
      source: {
        id: "folio-save-a-draft",
        path: "/save-a-draft",
        title: "Save a draft in Minimus Folio",
      },
      linkText: "Publish a help center from Minimus Folio",
      destination: "/publish-a-help-center#build-the-public-site",
      reason: "target is not publishable",
    }]);
    assert.equal((await publicFiles(out)).includes("publish-a-help-center/index.html"), false);
  });
});

test("Publish check is read-only and an approval binds the public revision", async () => {
  await withPublishDirs(async (center, outParent) => {
    const id = "reset-password";
    const out = join(outParent, "nested", "site");
    const reviewPath = join(center, "articles", `${id}.json`);
    await writePublishableResetArticle(center);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([centerRow(id, "/help/reset")]));
    const strict = ["--require-approval"];
    const check = runPublishCenter(center, out, [...strict, "--check"]);
    assert.deepEqual(check.blockers, [{ id, path: "/help/reset", reason: "revision has no approval" }]);
    assert.deepEqual(await readdir(outParent), []);
    const approval = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
    ], { encoding: "utf8" });
    assert.equal(approval.status, 0, approval.stderr);
    const first = runPublishCenter(center, out, strict);
    assert.deepEqual(first.blockers, []);
    const lastPublished = await publicText(out);
    const review = JSON.parse(await readFile(reviewPath, "utf8"));
    review.notes = decisionNotes;
    await writeFile(reviewPath, JSON.stringify(review));
    const notesOnly = runPublishCenter(center, out, [...strict, "--check"]);
    assert.deepEqual(notesOnly.blockers, []);
    assert.deepEqual(notesOnly.changes.files, { added: [], updated: [], removed: [] });

    const filesystem = createNodeCenterFilesystem(center);
    const { articles: [article] } = await openCenterFolder({ filesystem });
    const changed = await saveCenterArticle({
      filesystem, id, title: article.title, document: centerParagraph("Revised instructions."),
      notes: article.notes, publishable: true, expectedReviewHash: article.reviewHash, expectedCatalogRowHash: article.catalogRowHash,
    });
    assert.ok(changed.wrote);
    assert.equal(changed.review.approved_revision, review.approved_revision);
    const waiting = runPublishCenter(center, out);
    assert.deepEqual(waiting.blockers, []);
    assert.deepEqual(waiting.held, [{ id, path: "/help/reset", reason: "approval is stale", page: "kept" }]);
    assert.equal(await publicText(out), lastPublished);
  });
});

const linkParagraph = (text, href) => ({
  type: "paragraph", content: [{ type: "text", text, marks: [{ type: "link", attrs: { href } }] }],
});

const writeCenterArticles = async (center, articles) => {
  for (const { id, title, body, document, related, publishable = true } of articles) {
    const path = join(center, "articles", `${id}.json`);
    const saved = await readFile(path, "utf8").then(JSON.parse, () => ({}));
    const next = JSON.parse(publishReviewJSON({ id, title, body, document, related, publishable }));
    await writeFile(path, `${JSON.stringify({ ...next, ...(saved.approved_revision ? { approved_revision: saved.approved_revision } : {}) }, null, 2)}\n`);
  }
  await writeFile(join(center, "catalog.json"), centerCatalogJSON(
    articles.map(({ id, path, category, updated }) => centerRow(id, path, category, updated)),
  ));
};

test("An article waiting for approval keeps its approved page while the others are published", async () => {
  await withPublishDirs(async (center, out) => {
    const share = { id: "share", path: "/help/share", title: "Share a file", body: "A link lasts 6 hours." };
    const reset = { id: "reset", path: "/help/reset", title: "Reset a password", body: "The email takes five minutes.", related: ["share"] };
    await writeCenterArticles(center, [share, reset]);
    for (const id of ["share", "reset"]) await approveCenterArticle({ center, id });
    const policy = { center, out, requireApproval: true, blockOnWarnings: true };
    assert.deepEqual((await publishCenter(policy)).held, []);
    const sharePage = await readFile(join(out, "help/share/index.html"), "utf8");

    // The waiting edit changes everything an approval covers, and the save date.
    const edited = {
      ...share, path: "/help/share-files", title: "Unapproved title", body: "A link lasts 4 hours.", category: "Files",
      updated: "2026-12-09T00:00:00.000Z",
    };
    await writeCenterArticles(center, [edited, { ...reset, body: "The email takes two minutes." }]);
    await approveCenterArticle({ center, id: "reset" });
    const report = await publishCenter(policy);
    assert.deepEqual(report.blockers, []);
    assert.deepEqual(report.held, [{ id: "share", path: "/help/share", reason: "approval is stale", page: "kept" }]);
    assert.deepEqual(report.changes.articles, { added: [], updated: [{ id: "reset", path: "/help/reset" }], removed: [] });
    assert.equal(await readFile(join(out, "help/share/index.html"), "utf8"), sharePage);
    const resetPage = await readFile(join(out, "help/reset/index.html"), "utf8");
    assert.match(resetPage, /two minutes/);
    assert.match(resetPage, /<a href="\/help\/share">Share a file<\/a>/);
    assert.doesNotMatch(await publicText(out), /Unapproved title|4 hours|share-files|Files<|2026-12-09/);

    // The approved copy is enough on a computer that has never published the site.
    const fresh = `${out}-fresh`;
    assert.deepEqual((await publishCenter({ ...policy, out: fresh })).blockers, []);
    assert.equal(await publicText(fresh), await publicText(out));

    // A new article waits without holding back the site. It is not removed from a site it was never on.
    const added = { id: "export", path: "/help/export", title: "Export a file", body: "Choose Export." };
    await writeCenterArticles(center, [edited, { ...reset, body: "The email takes two minutes." }, added]);
    const withNew = await publishCenter(policy);
    assert.deepEqual(withNew.blockers, []);
    assert.deepEqual(withNew.held.map(({ id, reason, page }) => [id, reason, page]), [
      ["share", "approval is stale", "kept"], ["export", "revision has no approval", "left out"],
    ]);
    // Without a record of the public site, Folio cannot tell a new article from one that would disappear.
    assert.deepEqual((await publishCenter({ ...policy, out: `${out}-other`, check: true })).blockers, [
      { id: "export", path: "/help/export", reason: "revision has no approval" },
    ]);

    // A review file that cannot be read does not take its page down.
    const resetReview = await readFile(join(center, "articles", "reset.json"), "utf8");
    await writeFile(join(center, "articles", "reset.json"), "{");
    const damaged = await publishCenter(policy);
    assert.deepEqual(damaged.blockers, []);
    assert.deepEqual(damaged.held.find(({ id }) => id === "reset"), {
      id: "reset", path: "/help/reset", reason: "review file is not readable", page: "kept",
    });
    assert.equal(await readFile(join(out, "help/reset/index.html"), "utf8"), resetPage);

    // Another article can still link to a page that Folio kept this way.
    await writeFile(join(center, "articles", "reset.json"), resetReview);
    await writeFile(join(center, "articles", "share.json"), "{");
    const linked = await publishCenter(policy);
    assert.deepEqual(linked.blockers, []);
    assert.deepEqual(linked.linkWarnings, []);
    assert.equal(linked.held.find(({ id }) => id === "share").page, "kept");
    assert.equal(await readFile(join(out, "help/reset/index.html"), "utf8"), resetPage);
  });
});

test("A stale approval without its approved copy still blocks the site", async () => {
  await withPublishDirs(async (center, out) => {
    const article = { id: "share", path: "/help/share", title: "Share a file", body: "A link lasts 6 hours." };
    await writeCenterArticles(center, [article]);
    const { approvedRevision } = await approveCenterArticle({ center, id: "share" });
    await publishCenter({ center, out });
    const before = await publicText(out);
    const copy = join(center, ".folio-approved", `${approvedRevision}.json`);
    const saved = await readFile(copy, "utf8");
    await writeCenterArticles(center, [{ ...article, body: "A link lasts 4 hours." }]);

    await writeFile(copy, saved.replace("6 hours", "9 hours"));
    assert.match((await publishCenter({ center, out })).blockers[0].reason, /^approval is stale: The approved snapshot failed verification/);
    await rm(copy);
    assert.deepEqual((await publishCenter({ center, out })).blockers, [{ id: "share", path: "/help/share", reason: "approval is stale" }]);
    assert.equal(await publicText(out), before);

    // An approval saved by an earlier version of Folio has no date, so the page keeps the one readers see.
    const { updated, ...earlier } = JSON.parse(saved);
    assert.equal(updated, "2026-12-01T00:00:00.000Z");
    await writeFile(copy, JSON.stringify(earlier));
    assert.deepEqual((await publishCenter({ center, out })).blockers, []);
    assert.equal(await publicText(out), before);
  });
});

test("An approved article with a broken link keeps the page readers have", async () => {
  await withPublishDirs(async (center, out) => {
    const share = { id: "share", path: "/help/share", title: "Share a file", body: "A link lasts 6 hours." };
    const reset = { id: "reset", path: "/help/reset", title: "Reset a password", body: "The email takes five minutes." };
    await writeCenterArticles(center, [share, reset]);
    for (const id of ["share", "reset"]) await approveCenterArticle({ center, id });
    const policy = { center, out, requireApproval: true, blockOnWarnings: true };
    await publishCenter(policy);
    const sharePage = await readFile(join(out, "help/share/index.html"), "utf8");

    const broken = { ...share, document: { type: "doc", content: [linkParagraph("Billing", "/help/billing")] } };
    const added = { id: "export", path: "/help/export", title: "Export", document: { type: "doc", content: [linkParagraph("Plans", "/help/plans")] } };
    await writeCenterArticles(center, [broken, { ...reset, body: "The email takes two minutes." }, added]);
    for (const id of ["share", "reset", "export"]) await approveCenterArticle({ center, id });
    const report = await publishCenter(policy);
    assert.deepEqual(report.blockers, []);
    assert.deepEqual(report.linkWarnings, []);
    assert.deepEqual(report.held.map(({ id, reason, page, linkWarnings }) => [id, reason, page, linkWarnings[0].destination]), [
      ["share", "a link or picture does not work", "kept", "/help/billing"],
      ["export", "a link or picture does not work", "left out", "/help/plans"],
    ]);
    assert.equal(await readFile(join(out, "help/share/index.html"), "utf8"), sharePage);
    assert.match(await readFile(join(out, "help/reset/index.html"), "utf8"), /two minutes/);

    // A page that did not change cannot be put back, so a link broken by another article still stops the site.
    const pointing = { ...share, document: { type: "doc", content: [linkParagraph("Reset", "/help/reset")] } };
    await writeCenterArticles(center, [pointing, { ...reset, body: "The email takes two minutes." }]);
    await approveCenterArticle({ center, id: "share" });
    assert.deepEqual((await publishCenter(policy)).blockers, []);
    await writeCenterArticles(center, [pointing, { ...reset, body: "The email takes two minutes.", publishable: false }]);
    const stopped = await publishCenter(policy);
    assert.deepEqual(stopped.blockers, [{ reason: "publish policy blocks link or image warnings" }]);
    assert.equal(stopped.linkWarnings[0].source.id, "share");
  });
});

test("Publish does not remove most of the site unless it is told to", async () => {
  await withPublishDirs(async (center, out) => {
    const articles = ["a", "b", "c", "d"].map((id) => ({ id, path: `/help/${id}`, title: `Article ${id}`, body: `About ${id}.` }));
    await writeCenterArticles(center, articles);
    runPublishCenter(center, out);
    const before = await publicText(out);
    await writeCenterArticles(center, articles.slice(0, 1));
    const refused = spawnPublishCenter(center, out);
    assert.equal(refused.status, 1);
    assert.match(JSON.parse(refused.stdout).blockers[0].reason, /^this would remove 3 of the 4 public articles\..*--allow-removals/);
    assert.equal(await publicText(out), before);
    // Taking down half of the site is an ordinary edit.
    await writeCenterArticles(center, articles.slice(0, 2));
    runPublishCenter(center, out);
    await writeCenterArticles(center, articles);
    runPublishCenter(center, out);
    await writeCenterArticles(center, articles.slice(0, 1));
    assert.equal(runPublishCenter(center, out, ["--allow-removals"]).changes.articles.removed.length, 3);
    assert.equal((await publicFiles(out)).includes("help/b/index.html"), false);
  });
});

test("Publish keeps a web host's files in the output and names a file it did not write", async () => {
  await withPublishDirs(async (center, out) => {
    const article = { id: "share", path: "/help/share", title: "Share a file", body: "A link lasts 6 hours." };
    await writeCenterArticles(center, [article]);
    // A new Pages checkout has these files before the first publish.
    await mkdir(join(out, ".git"));
    await writeFile(join(out, ".git", "HEAD"), "ref: refs/heads/main\n");
    await writeFile(join(out, "CNAME"), "help.example.com\n");
    await writeFile(join(out, ".DS_Store"), "Finder");
    runPublishCenter(center, out);
    await writeFile(join(out, ".nojekyll"), "");
    await writeFile(join(out, "help", ".DS_Store"), "Finder");
    const hosted = async () => [
      await readFile(join(out, "CNAME"), "utf8"), await readFile(join(out, ".git", "HEAD"), "utf8"), await readFile(join(out, ".nojekyll"), "utf8"),
    ];
    const expected = ["help.example.com\n", "ref: refs/heads/main\n", ""];

    await writeCenterArticles(center, [{ ...article, body: "A link lasts 4 hours." }]);
    runPublishCenter(center, out);
    assert.deepEqual(await hosted(), expected);
    assert.match(await publicText(out), /4 hours/);
    assert.deepEqual((await readdir(join(dirname(out), ".output.folio-previous"))).filter((name) => [".git", "CNAME", ".nojekyll"].includes(name)), []);
    assert.equal(spawnRollback(out).status, 0);
    assert.deepEqual(await hosted(), expected);
    assert.match(await publicText(out), /6 hours/);

    await writeFile(join(out, "help", "notes.txt"), "Mine");
    assert.match(spawnPublishCenter(center, out).stderr, /cannot replace safely: Folio did not write help\/notes\.txt\./);
    await rm(join(out, "help", "notes.txt"));
    const page = join(out, "help", "share", "index.html");
    const original = await readFile(page, "utf8");
    await writeFile(page, "Mine");
    assert.match(spawnPublishCenter(center, out).stderr, /help\/share\/index\.html was changed after Folio wrote it/);
    await rm(page);
    assert.match(spawnPublishCenter(center, out).stderr, /help\/share\/index\.html is missing/);
    await writeFile(page, original);
    // A link is not a file the host keeps.
    await rm(join(out, "CNAME"));
    await symlink("/etc/hosts", join(out, "CNAME"));
    assert.match(spawnPublishCenter(center, out).stderr, /Folio did not write CNAME/);
  });
});

test("A center lock is cleared only when the process that made it is gone", async () => {
  await withCenterFixture(async (center) => {
    const lock = join(center, ".folio-local-lock");
    const owner = { pid: process.pid, host: hostname(), started: new Date().toISOString(), token: randomUUID() };
    const gone = spawnSync(process.execPath, ["-e", ""]).pid;
    const attempt = async () => {
      const cleared = [];
      try {
        return [await withLocalCenterLock(center, async () => "ran", { onCleared: ({ pid }) => cleared.push(pid) }), cleared];
      } catch (error) {
        assert.equal(error.code, "FOLIO_CENTER_BUSY");
        return [error.message, cleared];
      }
    };
    assert.deepEqual(await attempt(), ["ran", []]);
    await writeFile(lock, JSON.stringify({ ...owner, pid: gone }));
    assert.deepEqual(await attempt(), ["ran", [gone]]);
    // After a restart, another program or a new container can have the same process ID.
    await writeFile(lock, JSON.stringify({ ...owner, pid: process.ppid, started: "2020-01-01T00:00:00.000Z" }));
    assert.deepEqual(await attempt(), ["ran", [process.ppid]]);
    await writeFile(lock, JSON.stringify(owner));
    assert.deepEqual(await attempt(), ["ran", [process.pid]]);

    const kept = [
      [{ ...owner, pid: process.ppid }, new RegExp(`Process ${process.ppid} is using it`)],
      [{ ...owner, pid: gone, host: "another-computer" }, /made on another-computer/],
    ];
    for (const [other, message] of kept) {
      await writeFile(lock, JSON.stringify(other));
      assert.match((await attempt())[0], message);
      assert.deepEqual(JSON.parse(await readFile(lock, "utf8")), other);
      await rm(lock);
    }
    await mkdir(lock);
    assert.match((await attempt())[0], /does not say which process made it/);
    await rm(lock, { recursive: true });

    // Two operations in one process take turns, and nothing is left behind.
    await withLocalCenterLock(center, async () => assert.match((await attempt())[0], /is using it/));
    assert.deepEqual((await readdir(center)).filter((name) => name.startsWith(".folio")), []);
  });
});

test("Commands that find the same abandoned lock still take turns", async () => {
  await withCenterFixture(async (center) => {
    const lock = join(center, ".folio-local-lock");
    const gone = spawnSync(process.execPath, ["-e", ""]).pid;
    const abandoned = () => ({ pid: gone, host: hostname(), started: new Date().toISOString(), token: randomUUID() });
    const folioFiles = async () => (await readdir(center)).filter((name) => name.startsWith(".folio"));
    for (let round = 0; round < 60; round += 1) {
      await writeFile(lock, JSON.stringify(abandoned()));
      let active = 0;
      let mostActive = 0;
      let ran = 0;
      await Promise.all(Array.from({ length: 12 }, async (_, index) => {
        await delay(index % 4);
        await withLocalCenterLock(center, async () => {
          active += 1;
          ran += 1;
          mostActive = Math.max(mostActive, active);
          await delay(2);
          active -= 1;
        }).catch((error) => { if (error.code !== "FOLIO_CENTER_BUSY") throw error; });
      }));
      assert.equal(mostActive, 1, "Two commands held the center lock at once.");
      assert.ok(ran > 0);
      assert.deepEqual(await folioFiles(), []);
    }

    // A command that crashed while it was clearing a lock does not leave that lock stuck.
    const first = abandoned();
    const second = abandoned();
    await writeFile(lock, JSON.stringify(first));
    await writeFile(`${lock}-clearing-${first.token}`, JSON.stringify(second));
    await writeFile(`${lock}-clearing-${second.token}`, JSON.stringify(abandoned()));
    assert.equal(await withLocalCenterLock(center, async () => "ran"), "ran");
    assert.deepEqual(await folioFiles(), []);
  });
});

test("Local watcher notices every file that intake and publish read", async () => {
  await withCenterFixture(async (root) => {
    const center = join(root, "center");
    const inbox = join(root, "inbox");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(center, "images"));
    await mkdir(join(inbox, "setup", ".pictures"), { recursive: true });
    await mkdir(join(inbox, "node_modules"));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    const hash = "a".repeat(64);
    const inputs = [
      "inbox/setup/install.md", "inbox/setup/page.html", "inbox/guide.docx", "inbox/ticket.txt", "inbox/space.zip",
      "inbox/openapi.yaml", "inbox/articles.json", "inbox/setup/.pictures/toolbar.png",
      "center/theme.json", "center/images/slots.json", `center/images/${hash}`, "center/articles/share.json", `center/.folio-approved/${hash}.json`,
    ];
    inputs.push("app-workflow.json");
    const ignored = ["inbox/notes.json", "inbox/node_modules/readme.md", "inbox/.draft.md", "center/.folio-write-1", "center/images/readme.txt"];
    await mkdir(join(center, ".folio-approved"));
    const shutdown = new AbortController();
    let runs = 0;
    let today = "2026-12-01";
    const watching = watchLocalWorkflow({
      config: { center, inbox, facts: join(root, "app-workflow.json") }, state: join(root, "state.json"), signal: shutdown.signal, intervalMs: 5, settleMs: 10,
      today: () => today,
      run: async () => ({ status: "complete" }),
      onReport: () => { runs += 1; },
    });
    const settle = async (count) => expect.poll(() => runs, { timeout: 3000, intervals: [5] }).toBe(count);
    try {
      await settle(1);
      for (const [index, file] of inputs.entries()) {
        await writeFile(join(root, file), "changed");
        await settle(index + 2).catch(() => assert.fail(`The watcher did not notice ${file}.`));
      }
      for (const file of ignored) await writeFile(join(root, file), "changed");
      await delay(100);
      assert.equal(runs, inputs.length + 1);

      // Nothing is saved on the day a picture gets old. That day still brings one run, and the days around it none.
      await writeFile(join(center, "images/slots.json"), serializeScreenshotSlots([{ article: "share", field: "screenshot", alt: "Share", hash, checked: "2025-12-10" }]));
      await settle(inputs.length + 2);
      for (const [day, more] of [["2026-12-10", 0], ["2026-12-11", 1], ["2026-12-12", 0]]) {
        const before = runs;
        today = day;
        if (more) await settle(before + 1);
        await delay(60);
        assert.equal(runs, before + more, day);
      }
    } finally {
      shutdown.abort();
      await watching;
    }
  });
});

test("A lock released while its owner is being read is not reported as an unknown lock", async () => {
  await withCenterFixture(async (center) => {
    // Many short holders make some of them read the owner just after the lock is gone.
    const until = Date.now() + 1500;
    const messages = new Set();
    let ran = 0;
    await Promise.all(Array.from({ length: 12 }, async () => {
      while (Date.now() < until) {
        try {
          await withLocalCenterLock(center, async () => { ran += 1; });
        } catch (error) {
          assert.equal(error.code, "FOLIO_CENTER_BUSY");
          messages.add(error.message);
        }
      }
    }));
    assert.ok(ran > 10);
    assert.deepEqual([...messages].filter((text) => /does not say/u.test(text)), []);
    // A lock file that names no owner is still left alone.
    await writeFile(join(center, ".folio-local-lock"), "");
    await assert.rejects(withLocalCenterLock(center, async () => {}), /does not say which process made it/u);
  });
});

test("Local watcher tries an unfinished run again, and says when it is waiting", async () => {
  await withCenterFixture(async (root) => {
    const center = join(root, "center");
    const inbox = join(root, "inbox");
    const state = join(root, "state.json");
    await mkdir(center);
    await mkdir(inbox);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    const watching = (options) => {
      const shutdown = new AbortController();
      const seen = { reports: [], notices: [], runs: 0 };
      const done = watchLocalWorkflow({
        config: { center, inbox }, state, signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(15000)]),
        intervalMs: 5, settleMs: 10, retryMs: 20, busyNoticeMs: 20, errorDelayMs: 10,
        onReport: (report) => seen.reports.push(report.status),
        onNotice: (text) => seen.notices.push(text),
        ...options,
        run: async (...args) => { seen.runs += 1; return options.run(seen.runs, ...args); },
      });
      return { seen, stop: async () => { shutdown.abort(); await done; } };
    };
    // A report comes after the lock is released, so the center is free to change once it arrives.
    const until = (read, value) => expect.poll(read, { timeout: 3000, intervals: [5] }).toBe(value);

    // The same failure is reported once. The retry that works is reported too.
    let watcher = watching({ run: async (count) => ({ status: count < 4 ? "failed" : "complete" }) });
    await until(() => watcher.seen.reports.at(-1), "complete");
    assert.deepEqual(watcher.seen.reports, ["failed", "complete"]);
    await delay(80);
    assert.equal(watcher.seen.runs, 4);
    await watcher.stop();

    // A finished run stays quiet after a restart. An unfinished one is tried again.
    watcher = watching({ run: async () => ({ status: "complete" }) });
    await delay(60);
    assert.equal(watcher.seen.runs, 0);
    await writeFile(join(inbox, "one.md"), "# One\n");
    await until(() => watcher.seen.reports.length, 1);
    await watcher.stop();
    watcher = watching({ run: async () => ({ status: "blocked" }), retryMs: 60_000 });
    await writeFile(join(inbox, "two.md"), "# Two\n");
    await until(() => watcher.seen.reports.length, 1);
    await watcher.stop();
    watcher = watching({ run: async () => ({ status: "needs-attention" }) });
    await until(() => watcher.seen.reports.length, 1);
    await delay(60);
    assert.equal(watcher.seen.runs, 1);

    // A lock from a process that is gone is cleared with a message. Another lock is waited for with a message.
    const lock = join(center, ".folio-local-lock");
    const gone = spawnSync(process.execPath, ["-e", ""]).pid;
    await writeFile(lock, JSON.stringify({ pid: gone, host: hostname(), started: new Date().toISOString(), token: randomUUID() }));
    await writeFile(join(inbox, "three.md"), "# Three\n");
    await until(() => watcher.seen.reports.length, 2);
    assert.deepEqual(watcher.seen.notices, [`Cleared a lock left by process ${gone}, which is no longer running.`]);
    await writeFile(lock, JSON.stringify({ pid: process.ppid, host: hostname(), started: new Date().toISOString(), token: randomUUID() }));
    await writeFile(join(inbox, "four.md"), "# Four\n");
    await until(() => watcher.seen.notices.length, 2);
    await delay(60);
    assert.match(watcher.seen.notices[1], new RegExp(`^Waiting\\..*Process ${process.ppid} is using it`));
    assert.equal(watcher.seen.notices.length, 2);
    await rm(lock);
    await until(() => watcher.seen.reports.length, 3);

    // A center that goes away for a while does not stop the watcher.
    await rename(center, `${center}-away`);
    await until(() => watcher.seen.notices.length, 3);
    assert.match(watcher.seen.notices[2], /^Trying again\. ENOENT/);
    await rename(`${center}-away`, center);
    await writeFile(join(inbox, "five.md"), "# Five\n");
    await until(() => watcher.seen.reports.length, 4);
    await watcher.stop();
  });
});

test("Reconcile compares an article edited in both places and keeps the copy that is named", async () => {
  await withCenterFixture(async (root) => {
    const center = join(root, "center");
    const inbox = join(root, "inbox");
    const config = join(root, "folio-local.json");
    const source = join(inbox, "share.md");
    const file = join(center, "articles", "inbox-share.json");
    await mkdir(center);
    await mkdir(inbox);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const inboxCopy = (hours) => writeFile(source, `# Share a file\n\nA link lasts ${hours} hours.\n`);
    const editCenter = async (from, to) => writeFile(file, (await readFile(file, "utf8")).replaceAll(from, to));
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const run = () => {
      const result = call("run", config);
      assert.equal(result.status, 0, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    const approve = () => approveCenterArticle({ center, id: "inbox-share" });
    const page = () => readFile(join(root, "site/guides/share/index.html"), "utf8");
    await inboxCopy(6);
    await writeFile(join(inbox, "reset.md"), "# Reset a password\n\nOpen the email.\n");
    run();
    await approve();
    run();
    assert.match(call("reconcile", config, "inbox-share").stderr, /was not edited in both/);

    // The conflict names the command, and the other article still goes out.
    await editCenter("6 hours", "5 hours");
    await inboxCopy(4);
    await approveCenterArticle({ center, id: "inbox-reset" });
    const conflict = run();
    assert.equal(conflict.status, "needs-attention");
    assert.equal(conflict.intake.issues[0].id, "inbox-share");
    assert.match(await readFile(join(root, "site/guides/reset/index.html"), "utf8"), /Open the email/);
    assert.match(call("review", config, "--short").stdout, /share\.md: .*reconcile .*inbox-share\n/);
    const before = await readFile(file, "utf8");
    const shown = call("reconcile", config, "inbox-share");
    assert.equal(shown.status, 0, shown.stderr);
    assert.match(shown.stdout, /^- A link lasts 5 hours\.$/m);
    assert.match(shown.stdout, /^\+ A link lasts 4 hours\.$/m);
    assert.equal(await readFile(file, "utf8"), before);

    // The center copy stays as it was. The same inbox file is settled, and a later one is a new conflict.
    assert.equal(JSON.parse(call("reconcile", config, "inbox-share", "--use", "center").stdout).kept, "center");
    assert.match(await readFile(file, "utf8"), /5 hours/);
    assert.deepEqual(run().intake.issues, []);
    await inboxCopy(3);
    assert.equal(run().intake.issues.length, 1);

    // The inbox copy needs its own approval.
    assert.equal(JSON.parse(call("reconcile", config, "inbox-share", "--use", "inbox").stdout).kept, "inbox");
    assert.equal(run().publish.held[0].id, "inbox-share");
    assert.match(await page(), /6 hours/);
    await approve();
    assert.equal(run().status, "complete");
    assert.match(await page(), /3 hours/);

    // The same edit on both sides is not a conflict, and it keeps the approval of the center copy.
    await editCenter("3 hours", "2 hours");
    await approve();
    await inboxCopy(2);
    const agreed = run();
    assert.equal(agreed.status, "complete");
    assert.equal(agreed.intake.articles.find(({ id }) => id === "inbox-share").status, "kept");
    assert.match(await page(), /2 hours/);
    await inboxCopy(1);
    assert.deepEqual(run().intake.issues, []);
    assert.equal(call("reconcile", config, "inbox-share", "--use", "both").status, 1);
  });
});

// A GitHub repository in miniature: a bare remote, a person's clone, and a fresh shallow checkout for each run.
const withHelpCenterRepository = async (run) => {
  const temporary = await realpath(await mkdtemp(join(tmpdir(), "folio-action-")));
  try {
    const origin = join(temporary, "origin.git");
    const mine = join(temporary, "mine");
    // The Action installs nothing, so the scripts run from a copy that has no packages.
    const folio = join(temporary, "folio");
    await mkdir(folio);
    const sources = (await readdir(".")).filter((name) => (name.endsWith(".js") && name !== "app.js") || name === "package.json");
    await Promise.all([
      ...sources.map((file) => cp(file, join(folio, file))),
      ...["scripts", "section-editor"].map((name) => cp(name, join(folio, name), { recursive: true })),
    ]);
    const git = (folder, ...args) => {
      const result = spawnSync("git", ["-C", folder, "-c", "user.name=Writer", "-c", "user.email=writer@example.com", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
      assert.equal(result.status, 0, `git ${args.join(" ")}\n${result.stderr}`);
      return result.stdout.trim();
    };
    spawnSync("git", ["init", "--quiet", "--bare", "--initial-branch=main", origin]);
    spawnSync("git", ["init", "--quiet", "--initial-branch=main", mine]);
    git(mine, "remote", "add", "origin", origin);
    const init = (folder = mine, ...args) => {
      const result = spawnSync(process.execPath, [join(folio, "scripts/folio-local.mjs"), "init", folder, ...args], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    };
    const push = (message) => {
      git(mine, "add", "--all");
      git(mine, "commit", "--quiet", "--message", message);
      git(mine, "push", "--quiet", "origin", "main");
    };
    let count = 0;
    const checkout = () => {
      const folder = join(temporary, `runner-${count += 1}`);
      const result = spawnSync("git", ["clone", "--quiet", "--depth", "1", "--branch", "main", pathToFileURL(origin).href, folder], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return folder;
    };
    const act = async ({ folder = checkout(), command, ...inputs } = {}) => {
      const [summary, output] = [`${folder}-summary.md`, `${folder}-output.txt`];
      // Not spawnSync, because a test can answer the action's requests to GitHub from this process.
      const child = spawn(process.execPath, [join(folio, "scripts/folio-action.mjs"), ...(command ? [command] : [])], {
        cwd: folder,
        env: {
          ...process.env, FOLIO_BASE: "/help", FOLIO_CONFIG: "folio-local.json", FOLIO_APPROVE: "", FOLIO_ALLOW_REMOVALS: "", FOLIO_SITE_BRANCH: "folio-site",
          GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output, GITHUB_REPOSITORY: "acme/help", GITHUB_SERVER_URL: "https://github.com",
          GITHUB_WORKFLOW_REF: "acme/help/.github/workflows/help-center.yml@refs/heads/main", GITHUB_ACTOR: "sam", GITHUB_ACTOR_ID: "42",
          GITHUB_RUN_ID: String(count), FOLIO_PAGES: "", FOLIO_OPEN_ISSUE: "", FOLIO_TOKEN: "",
          ...inputs,
        },
      });
      const result = { stdout: "", stderr: "" };
      for (const stream of ["stdout", "stderr"]) child[stream].on("data", (chunk) => { result[stream] += chunk; });
      result.status = await new Promise((done) => child.once("close", done));
      const outputs = Object.fromEntries((await readFile(output, "utf8")).trim().split("\n").map((line) => line.split("=")));
      return { ...result, summary: command ? "" : await readFile(summary, "utf8"), outputs, folder };
    };
    const line = ({ summary }, id) => summary.match(new RegExp(`^${id}@[a-f0-9]{12}$`, "mu"))?.[0];
    const site = (path) => git(origin, "show", `folio-site:${path}`);
    await run({ temporary, origin, mine, init, push, checkout, act, line, site, git: (...args) => git(mine, ...args), remote: (...args) => git(origin, ...args) });
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
};

test("Init writes a help center that GitHub Actions can publish and keeps files that are there", async () => {
  await withHelpCenterRepository(async ({ mine, init }) => {
    const created = ["folio-local.json", "center/catalog.json", "inbox/getting-started.md", ".gitignore", ".github/workflows/help-center.yml"];
    const first = init(mine, "--title", "  Acme   Help ");
    for (const file of created) assert.ok(first.includes(`Created ${file}\n`), file);
    assert.equal(JSON.parse(await readFile(join(mine, "center/catalog.json"), "utf8")).title, "Acme Help");
    await writeFile(join(mine, "folio-local.json"), "mine");
    await writeFile(join(mine, ".gitignore"), "dist");
    await rm(join(mine, "inbox"), { recursive: true });
    await mkdir(join(mine, "inbox"));
    assert.match(init(), /Kept folio-local\.json/);
    assert.equal(await readFile(join(mine, "folio-local.json"), "utf8"), "mine");
    assert.deepEqual(await readdir(join(mine, "inbox")), []);
    assert.match(await readFile(join(mine, ".gitignore"), "utf8"), /^dist\n\/site\/\n/);
    const ignored = await readFile(join(mine, ".gitignore"), "utf8");
    init();
    assert.equal(await readFile(join(mine, ".gitignore"), "utf8"), ignored);

    // Inside an app's repository, the workflow goes to the top and points down to the help center.
    await rm(join(mine, ".github"), { recursive: true });
    init(join(mine, "docs", "help"));
    const nested = await readFile(join(mine, ".github/workflows/help-center.yml"), "utf8");
    assert.match(nested, /- "docs\/help\/inbox\/\*\*"/);
    assert.match(nested, /config: "docs\/help\/folio-local\.json"/);
    assert.match(nested, /- "docs\/help\/app-workflow\.json"/);
    // A picture gets old when nobody pushes. GitHub's scheduled event has no repository in it, so the job cannot ask for one.
    assert.match(nested, /schedule:\n    - cron: "43 7 \* \* 1"\n/);
    assert.match(nested, /\n    if: github\.event_name == 'schedule' \|\| github\.ref_name == /);
    // The README shows the same workflow for people who start without a copy of Folio.
    assert.ok((await readFile("README.md", "utf8")).includes(helpCenterWorkflow({ ref: "main" })));
    const action = await readFile("action.yml", "utf8");
    for (const input of ["config", "base", "approve", "allow-removals", "site-branch", "pages", "open-issue", "token"]) {
      assert.ok(action.includes(`\${{ inputs.${input} }}`), input);
    }
    // Inputs reach the script as environment variables. A value placed in a command could run as one.
    assert.doesNotMatch(action, /run:.*\$\{\{/u);
  });
});

test("The GitHub Action saves drafts, publishes what is approved, and keeps readers on the approved page", async () => {
  await withHelpCenterRepository(async ({ mine, init, push, checkout, act, line, site, git, remote }) => {
    init();
    push("Start");
    const first = await act();
    assert.equal(first.status, 0, first.stdout);
    assert.equal(first.outputs.status, "complete");
    assert.match(first.summary, /### Waiting for approval: 1/);
    assert.match(first.summary, /This is the first article in your help center\./);
    assert.match(first.summary, /https:\/\/github\.com\/acme\/help\/actions\/workflows\/help-center\.yml/);
    assert.match(first.stdout, /^::notice title=Help center::1 article waiting/mu);
    assert.equal(remote("log", "--format=%an: %s", "-1", "main"), "github-actions[bot]: Update help center drafts");
    assert.equal(remote("ls-tree", "--name-only", "-r", "folio-site").includes("getting-started"), false);

    // The approval names the person who ran the workflow. A line that does not fit is refused on its own.
    const approval = line(first, "inbox-getting-started");
    const second = await act({ FOLIO_APPROVE: `${approval} inbox-getting-started@000000000000,$(touch${"\t"}oops)` });
    assert.equal(second.status, 0, second.stdout);
    assert.match(second.summary, /Approved: `inbox-getting-started`/);
    assert.match(second.summary, /The review revision changed for inbox-getting-started/);
    assert.match(second.summary, /This is not an approval line/);
    assert.match(second.stdout, /^::warning title=Help center::3 approvals not accepted/mu);
    assert.equal(remote("log", "--format=%an <%ae>: %s", "-1", "main"), "sam <42+sam@users.noreply.github.com>: Approve inbox-getting-started");
    const page = site("guides/getting-started/index.html");
    assert.match(page, /href="\/help\/categories\/guides"/);
    assert.ok(await readFile(join(second.outputs.site, "index.html"), "utf8"));

    // A run with nothing new adds no commits.
    const before = remote("rev-parse", "main", "folio-site");
    assert.equal((await act()).outputs.status, "complete");
    assert.equal(remote("rev-parse", "main", "folio-site"), before);

    // An edit waits while a second article is added by someone else during the run.
    git("pull", "--quiet", "--rebase", "origin", "main");
    const article = join(mine, "inbox/getting-started.md");
    await writeFile(article, (await readFile(article, "utf8")).replace("Edit it, or replace it with your own.", "Changed text."));
    push("Edit");
    const folder = checkout();
    await writeFile(join(mine, "inbox/export.md"), "# Export <b>a</b> file\n\nChoose Export.\n\n```\n</details>\n```\n");
    push("Add an article");
    const third = await act({ folder });
    assert.equal(third.status, 0, third.stdout);
    assert.equal(third.outputs.status, "needs-attention");
    assert.match(third.summary, /```diff\n(?:.*\n)*\+ .*Changed text\./);
    assert.equal(site("guides/getting-started/index.html"), page);
    assert.match(remote("show", "main:inbox/export.md"), /Choose Export/);
    assert.match(remote("show", "main:center/articles/inbox-getting-started.json"), /Changed text/);

    // Article text cannot close the block it is shown in.
    const fourth = await act();
    assert.match(fourth.summary, /<summary>Export &lt;b&gt;a&lt;\/b&gt; file<\/summary>/);
    assert.match(fourth.summary, /To approve all 2:/);
    const approvals = fourth.summary.slice(fourth.summary.indexOf("To approve all 2:")).match(/^inbox-.*$/gmu).join(" ");
    assert.equal((await act({ FOLIO_APPROVE: approvals })).outputs.status, "complete");
    assert.match(site("guides/getting-started/index.html"), /Changed text/);
    assert.match(remote("log", "--format=%B", "-1", "main"), /^Approve 2 help center articles\n\ninbox-/);
  });
});

test("The GitHub Action leaves the last site up when it cannot finish", async () => {
  await withHelpCenterRepository(async ({ origin, mine, init, push, checkout, act, site, git, remote }) => {
    // The workflow file and some Markdown are enough to start.
    await mkdir(join(mine, "inbox"));
    for (const id of ["one", "two", "three"]) await writeFile(join(mine, `inbox/${id}.md`), `# Article ${id}\n\nAbout ${id}.\n`);
    push("Start");
    const started = await act();
    assert.equal(started.outputs.status, "complete", started.stdout);
    assert.match(remote("show", "main:folio-local.json"), /"requireApproval": true/);
    const approvals = started.summary.match(/^inbox-.*@.*$/gmu).join("\n");
    await act({ FOLIO_APPROVE: approvals });
    const live = remote("rev-parse", "folio-site");
    assert.match(site("guides/one/index.html"), /About one/);

    // Someone else saves the same article while a run is working on it.
    git("pull", "--quiet", "--rebase", "origin", "main");
    await writeFile(join(mine, "inbox/one.md"), "# Article one\n\nAbout one, edited.\n");
    push("Edit one");
    const folder = checkout();
    const review = join(mine, "center/articles/inbox-one.json");
    await writeFile(review, (await readFile(review, "utf8")).replaceAll("About one.", "About one, in the center."));
    push("Edit one in the center");
    const raced = await act({ folder });
    assert.equal(raced.status, 1);
    assert.deepEqual([raced.outputs.status, raced.outputs.site], ["failed", ""]);
    assert.match(raced.summary, /main changed the same articles while Folio was working\. Nothing was published\. Run the workflow again\./);
    assert.match(raced.stdout, /^::error title=Help center::The run stopped/mu);
    assert.equal(remote("rev-parse", "folio-site"), live);

    // Most of the site going away at once needs a person.
    const catalog = join(mine, "center/catalog.json");
    await rm(join(mine, "inbox"), { recursive: true });
    await writeFile(catalog, JSON.stringify({ version: 1, articles: [] }));
    push("Lose the articles");
    const emptied = await act();
    assert.deepEqual([emptied.status, emptied.outputs.status, emptied.outputs.site], [1, "blocked", ""]);
    assert.match(emptied.summary, /this would remove 3 of the 3 public articles/);
    assert.equal(remote("rev-parse", "folio-site"), live);
    assert.equal((await act({ FOLIO_ALLOW_REMOVALS: "true" })).outputs.status, "complete");
    assert.notEqual(remote("rev-parse", "folio-site"), live);

    // Git leaves an empty inbox out of the checkout. The check for Chromium has to work before the inbox is put back.
    for (const [verifySite, needed] of [[true, "true"], [false, "false"]]) {
      const probe = checkout();
      const settings = join(probe, "folio-local.json");
      await writeFile(settings, JSON.stringify({ ...JSON.parse(await readFile(settings, "utf8")), verifySite }));
      assert.equal(await stat(join(probe, "inbox")).catch((error) => error.code), "ENOENT");
      assert.equal((await act({ folder: probe, command: "needs-browser" })).outputs.needed, needed);
    }

    // Setup mistakes say what to change.
    const missing = await act({ FOLIO_CONFIG: "help/folio.json" });
    assert.match(missing.summary, /There is no Folio config at help\/folio\.json/);
    const detached = checkout();
    git("-C", detached, "checkout", "--quiet", "--detach");
    assert.match((await act({ folder: detached })).summary, /Set ref on actions\/checkout to github\.ref_name/);
    assert.match((await act({ FOLIO_SITE_BRANCH: "main" })).summary, /needs a different name/);
    const occupied = checkout();
    await mkdir(join(occupied, "site"));
    await writeFile(join(occupied, "site", "mine.txt"), "Mine");
    assert.match((await act({ folder: occupied })).summary, /site already has files\. Set "out" in the config to a folder this repository does not use/);
    assert.equal(await readFile(join(occupied, "site", "mine.txt"), "utf8"), "Mine");
    await writeFile(join(origin, "hooks", "update"), "#!/bin/sh\n[ \"$1\" = refs/heads/main ] && echo 'GH006: Protected branch update failed' && exit 1\nexit 0\n", { mode: 0o755 });
    const protectedRun = checkout();
    await mkdir(join(protectedRun, "inbox"));
    await writeFile(join(protectedRun, "inbox/new.md"), "# New\n\nA new article.\n");
    const refused = await act({ folder: protectedRun });
    assert.equal(refused.status, 1);
    assert.match(refused.summary, /could not save drafts and approvals to main\. Allow GitHub Actions to push to it/);
  });
});

// The parts of GitHub that the action talks to, with one repository's Pages settings and issues.
const withGitHub = async (run) => {
  const github = { pages: { status: 404 }, issues: [], comments: [], writes: [], refuse: 0, failures: 0, pulls: new Map(), asked: 0 };
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null;
    const url = new URL(request.url, "http://127.0.0.1");
    const reply = (status, value = {}) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
    const path = url.pathname.replace("/repos/acme/help", "");
    // The Cloud Agent host probes newly opened local ports with an unauthenticated HEAD.
    if (request.method === "HEAD" && !request.headers.authorization) {
      response.writeHead(404).end();
      return;
    }
    assert.equal(request.headers.authorization, "Bearer test-token");
    if (github.failures) { github.failures -= 1; return reply(502); }
    if (path === "/pages") return reply(github.pages.status, github.pages.site);
    if (path.startsWith("/commits/")) {
      github.asked += 1;
      return github.refusePulls ? reply(403) : reply(200, github.pulls.get(path.split("/")[2]) || []);
    }
    if (github.refuse) return reply(github.refuse);
    if (request.method !== "GET") github.writes.push(`${request.method} ${path}`);
    const number = Number(path.split("/")[2]);
    if (request.method === "GET" && path === "/issues") {
      assert.equal(url.searchParams.get("labels"), "help center");
      return reply(200, github.issues.filter(({ labels }) => labels.includes("help center")).toReversed());
    }
    if (request.method === "POST" && path === "/issues") {
      github.issues.push({ number: github.issues.length + 1, state: "open", ...body });
      return reply(201, github.issues.at(-1));
    }
    if (request.method === "PATCH") return reply(200, Object.assign(github.issues[number - 1], body));
    if (github.commentsFail) return reply(503);
    github.comments.push(body.body);
    return reply(201);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    await run(github, { GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, FOLIO_TOKEN: "test-token" });
  } finally {
    await new Promise((done) => server.close(done));
  }
};

test("Each run reports facts and pictures that went out of date", async () => {
  await withCenterFixture(async (root) => {
    const [center, inbox, config, list] = ["center", "inbox", "folio-local.json", "app-workflow.json"].map((name) => join(root, name));
    await mkdir(join(center, "images"), { recursive: true });
    await mkdir(inbox);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    const settings = { center: "center", inbox: "inbox", out: "site" };
    const configure = (more = {}) => writeFile(config, JSON.stringify({ ...settings, ...more }));
    const put = (name, text) => writeFile(join(inbox, `${name}.md`), text);
    const share = (hours) => `# Share a note\n\nA share link stops working after ${hours} hours.\n`;
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const run = () => {
      const result = call("run", config);
      assert.equal(result.status, 0, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    const problems = () => call("review", config, "--short").stdout;
    const facts = (...entries) => writeFile(list, JSON.stringify({
      version: 1, entries: entries.map(([id, statement, ...articles]) => ({ id, kind: "limit", statement, articles })),
    }));
    const four = "A share link stops working after 4 hours.";
    const plans = "The Free plan keeps at most 3 open projects.";
    await configure();
    await put("share", share(6));
    await put("plans", `# Plans\n\n${plans}\n`);

    // Without a list or a dated picture there is nothing to check, and the report says nothing about it.
    run();
    for (const id of ["inbox-share", "inbox-plans"]) await approveCenterArticle({ center, id });
    const plain = run();
    assert.equal(plain.status, "complete");
    assert.equal(plain.checks, undefined);

    // The page is published and approved, and it is wrong.
    await facts(["link-age", four, "inbox-share"], ["free", plans, "inbox-plans"]);
    const wrong = run();
    assert.equal(wrong.status, "needs-attention");
    assert.deepEqual(wrong.checks, { facts: {
      source: "app-workflow.json",
      status: "outdated",
      behind: [{
        id: "inbox-share", fact: "link-age", statement: four, status: "outdated",
        reason: "The article does not state this fact.", similar: "A share link stops working after 6 hours.",
      }],
    } });
    const line = `inbox-share: Readers see "A share link stops working after 6 hours." The fact list says "${four}" If both are true, add the first one to the list.\n`;
    assert.ok(problems().includes(line), problems());

    // A fix that only waits for approval is listed with the approvals, not a second time as a problem.
    await put("share", share(4));
    const waiting = run();
    assert.deepEqual(waiting.checks.facts.behind.map(({ id, status }) => [id, status]), [["inbox-share", "needs-approval"]]);
    assert.equal(waiting.checks.facts.status, "needs-approval");
    assert.doesNotMatch(problems(), /The fact list says/);
    await approveCenterArticle({ center, id: "inbox-share" });
    // The run that publishes the fix already sees it on the page.
    const fixed = run();
    assert.equal(fixed.status, "complete");
    assert.deepEqual(fixed.checks, { facts: { source: "app-workflow.json", status: "current", behind: [] } });

    // A list that cannot be used is reported, and the site is published all the same.
    await writeFile(list, "{");
    await put("plans", `# Plans\n\n${plans} Paid plans have no limit.\n`);
    run();
    await approveCenterArticle({ center, id: "inbox-plans" });
    const broken = run();
    assert.equal(broken.status, "needs-attention");
    assert.deepEqual(broken.checks.facts, { source: "app-workflow.json", status: "failed", error: "The app workflow file is not valid JSON." });
    assert.match(await readFile(join(root, "site/guides/plans/index.html"), "utf8"), /no limit/);
    assert.match(problems(), /app-workflow\.json: The app workflow file is not valid JSON\./);
    await configure({ facts: false });
    assert.equal(run().checks, undefined);
    await configure({ facts: "docs/facts.json" });
    assert.match(run().checks.facts.error, /The config names this fact list, but it is not there/);
    await configure({ facts: 3 });
    assert.match(call("run", config).stderr, /Set facts to the path of your fact list/);
    await rm(list);
    await configure();

    // A dated picture that nobody checked for a year is reported until it is captured again or marked not relevant.
    const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
    await writeFile(join(center, "images", hash), ONE_PIXEL_PNG);
    const picture = (checked) => writeFile(join(center, "images/slots.json"), serializeScreenshotSlots([
      { article: "inbox-share", field: "screenshot", alt: "Share", hash, checked },
    ]));
    await picture("2020-03-01");
    // The new picture itself waits for approval first.
    assert.equal(run().checks, undefined);
    await approveCenterArticle({ center, id: "inbox-share" });
    const old = run();
    assert.equal(old.status, "needs-attention");
    assert.deepEqual(old.checks, { pictures: [{ id: "inbox-share", checked: "2020-03-01" }] });
    assert.match(problems(), /inbox-share: A picture has not been checked since 2020-03-01\. Capture it again, or choose Not relevant in Writer\./);
    const file = join(center, "articles/inbox-share.json");
    const review = JSON.parse(await readFile(file, "utf8"));
    await writeFile(file, JSON.stringify({ ...review, dismissed: withDismissal(null, { checked: "2020-03-01" }) }));
    assert.equal(run().status, "complete");
    await picture("2019-03-01");
    assert.equal(run().checks.pictures.length, 1);
    await picture(localDate());
    assert.equal(run().status, "complete");
  });
});

test("The GitHub Action opens an issue for a page that went out of date and closes it when it is right", async () => {
  await withHelpCenterRepository(async ({ mine, init, push, act, line, git, site }) => withGitHub(async (github, api) => {
    const run = (inputs) => act({ ...api, FOLIO_OPEN_ISSUE: "true", ...inputs });
    const save = async (files, message) => {
      git("pull", "--quiet", "--rebase", "origin", "main");
      for (const [file, text] of Object.entries(files)) await writeFile(join(mine, file), text);
      push(message);
      return run();
    };
    const share = (hours) => `# Share a note\n\nA share link stops working after ${hours} hours.\n`;
    const list = (hours, article = "inbox-share") => JSON.stringify({ version: 1, entries: [
      { id: "link-age", kind: "limit", statement: `A share link stops working after ${hours} hours.`, articles: [article] },
    ] });
    init();
    await rm(join(mine, "inbox/getting-started.md"));
    push("Set up");
    const first = await save({ "inbox/share.md": share(6), "app-workflow.json": list(6) }, "Start");
    // The new article is waiting, and the fact it states is not a second thing to do.
    assert.match(github.issues[0].body, /^1 article is waiting for approval\./);
    assert.doesNotMatch(github.issues[0].body, /problem/);
    await run({ FOLIO_APPROVE: line(first, "inbox-share") });
    assert.equal(github.issues[0].state, "closed");

    // Only the list changed. The page is still published, and the person who changed the list hears about it.
    const changed = await save({ "app-workflow.json": list(4) }, "Change a fact");
    assert.equal(changed.status, 0);
    assert.equal(changed.outputs.status, "needs-attention");
    assert.match(site("guides/share/index.html"), /6 hours/);
    const problem = 'inbox-share: Readers see "A share link stops working after 6 hours." The fact list says "A share link stops working after 4 hours."';
    assert.ok(changed.summary.includes(`### Needs a person\n\n\`\`\`text\n${problem}`), changed.summary);
    assert.equal(github.issues.length, 2);
    assert.equal(github.issues[1].title, "Help center: 1 problem to fix");
    assert.ok(github.issues[1].body.includes(problem));

    // The weekly run finds the same thing and stays quiet.
    const writes = github.writes.length;
    await run();
    assert.deepEqual(github.writes.slice(writes), ["PATCH /issues/2"]);
    assert.equal(github.comments.length, 0);

    const fix = await save({ "inbox/share.md": share(4) }, "Fix the page");
    assert.equal(github.issues[1].title, "Help center: 1 article waiting for approval");
    await run({ FOLIO_APPROVE: line(fix, "inbox-share") });
    assert.equal(github.issues[1].state, "closed");
    assert.match(site("guides/share/index.html"), /4 hours/);
  }));
});

test("The GitHub Action keeps one issue open while a person is needed", async () => {
  await withHelpCenterRepository(async ({ mine, init, push, act, line, git }) => withGitHub(async (github, api) => {
    const run = (inputs) => act({ ...api, FOLIO_OPEN_ISSUE: "true", ...inputs });
    const article = (name, text) => writeFile(join(mine, `inbox/${name}.md`), text);
    init();
    await article("getting-started", "# Hello @someone ```\n\nChoose Start.\n");
    push("Start");
    const first = await run();
    assert.equal(first.status, 0, first.stdout);
    assert.equal(github.issues.length, 1);
    const [issue] = github.issues;
    assert.equal(issue.title, "Help center: 1 article waiting for approval");
    assert.deepEqual(issue.labels, ["help center"]);
    assert.match(issue.body, /^1 article is waiting for approval\./);
    assert.match(issue.body, /\(https:\/\/github\.com\/acme\/help\/actions\/runs\/1\)/);
    // A title stays inside its block, so it cannot notify someone or add its own text.
    assert.match(issue.body, /\n````text\nHello @someone ```\n````\n/);
    // People approve from the summary, where they can read the change.
    assert.equal(issue.body.includes(line(first, "inbox-getting-started")), false);

    // The same article does not send another message, even after a new edit.
    git("pull", "--quiet", "--rebase", "origin", "main");
    await article("getting-started", "# Hello\n\nChoose Begin.\n");
    push("Edit");
    await run();
    assert.deepEqual([github.issues.length, github.comments.length], [1, 0]);
    assert.match(issue.body, /actions\/runs\/2\)/);

    // A second article does, and only that one is named.
    git("pull", "--quiet", "--rebase", "origin", "main");
    await article("export", "# Export a file\n\nChoose Export.\n");
    push("Add");
    const both = await run();
    assert.equal(issue.title, "Help center: 2 articles waiting for approval");
    assert.equal(github.comments.length, 1);
    assert.match(github.comments[0], /^New: 1 article is waiting for approval\.\n\n```text\nExport a file\n```/);

    await run({ FOLIO_APPROVE: `${line(both, "inbox-export")} ${line(both, "inbox-getting-started")}` });
    assert.deepEqual([issue.state, issue.state_reason], ["closed", "completed"]);
    const writes = github.writes.length;
    await run();
    assert.equal(github.writes.length, writes);

    // The next edit opens a new issue. If a person closes it, the same edit stays quiet and a later one does not.
    const edit = async (text) => {
      git("pull", "--quiet", "--rebase", "origin", "main");
      await article("export", `# Export a file\n\n${text}\n`);
      push(text);
      return run();
    };
    await edit("Choose Export again.");
    assert.equal(github.issues.length, 2);
    Object.assign(github.issues[1], { state: "closed", state_reason: "not_planned" });
    await run();
    assert.equal(github.issues.length, 2);
    await edit("Choose Export once more.");
    assert.equal(github.issues.length, 3);

    // A problem that is not an approval is listed too.
    git("pull", "--quiet", "--rebase", "origin", "main");
    await article("picture", "# A picture\n\n![Missing](missing.png)\n");
    push("Add a missing picture");
    await run();
    assert.match(github.comments.at(-1), /^New: 1 problem needs a person\.\n\n```text\npicture\.md: /);

    // When GitHub refuses the comment, the next run sends it.
    git("pull", "--quiet", "--rebase", "origin", "main");
    await article("import", "# Import a file\n\nChoose Import.\n");
    push("Add another");
    github.commentsFail = true;
    const sent = github.comments.length;
    assert.match((await run()).stdout, /Folio could not open an issue to say what is waiting\. GitHub answered 503/);
    assert.equal(github.comments.length, sent);
    github.commentsFail = false;
    await run();
    assert.equal(github.comments.length, sent + 1);
    assert.match(github.comments.at(-1), /^New: 1 article is waiting for approval\.\n\n```text\nImport a file\n```/);

    // A run that fails before it has a publish plan still says so.
    const settings = join(mine, "folio-local.json");
    const saved = await readFile(settings, "utf8");
    git("pull", "--quiet", "--rebase", "origin", "main");
    await writeFile(settings, JSON.stringify({ ...JSON.parse(saved), base: "help" }));
    push("Break the base");
    const failed = await run();
    assert.equal(failed.status, 1);
    assert.match(github.comments.at(-1), /The base path must be a single absolute path/);
    git("pull", "--quiet", "--rebase", "origin", "main");
    await writeFile(settings, saved);
    push("Repair the base");
    await run();
    assert.doesNotMatch(github.issues.at(-1).body, /base path/);

    // The site matters more than the message about it.
    github.refuse = 403;
    const refused = await run();
    assert.equal(refused.status, 0, refused.stdout);
    assert.match(refused.stdout, /^::notice title=Help center::Folio could not open an issue.*issues: write permission/mu);
  }));
});

test("The GitHub Action reads the address from the Pages settings and says when Pages is off", async () => {
  await withHelpCenterRepository(async ({ init, push, act, line, site, remote }) => withGitHub(async (github, api) => {
    init();
    push("Start");
    const run = (inputs) => act({ ...api, FOLIO_PAGES: "true", FOLIO_BASE: "", ...inputs });
    const start = remote("rev-parse", "main");
    const off = await run();
    assert.equal(off.status, 1);
    assert.match(off.summary, /GitHub Pages is off for this repository\. In Settings, open Pages, set Source to GitHub Actions/);
    assert.match(off.summary, /\[Open the Pages settings\]\(https:\/\/github\.com\/acme\/help\/settings\/pages\)/);
    assert.match(off.stdout, /^::error title=Help center::.*GitHub Pages is off/mu);
    github.pages = { status: 200, site: { build_type: "legacy", html_url: "https://acme.github.io/help/" } };
    assert.match((await run()).summary, /set to deploy from a branch/);
    github.pages = { status: 403 };
    assert.match((await run()).summary, /pages: write permission/);
    // Nothing is saved until the setting is right.
    assert.equal(remote("rev-parse", "main"), start);

    // A short outage is tried again.
    github.pages = { status: 200, site: { build_type: "workflow", html_url: "https://acme.github.io/help/" } };
    github.failures = 1;
    const first = await run();
    assert.equal(first.status, 0, first.stdout);
    await run({ FOLIO_APPROVE: line(first, "inbox-getting-started") });
    assert.match(site("index.html"), /href="\/help\/guides\/getting-started"/);
    // A custom domain serves the site from the top.
    github.pages.site.html_url = "https://help.example.com/";
    await run();
    assert.match(site("index.html"), /href="\/guides\/getting-started"/);
  }));
});

// A clone where changes arrive as direct pushes or as merged pull requests.
const withMergedChanges = async (run) => withHelpCenterRepository(async (repository) => withGitHub(async (github, api) => {
  const { mine, init, push, act, git } = repository;
  let number = 0;
  const write = async (files) => {
    for (const [file, contents] of Object.entries(files)) {
      const path = join(mine, "inbox", file);
      await mkdir(dirname(path), { recursive: true });
      if (contents === null) await rm(path);
      else await writeFile(path, contents);
    }
  };
  const latest = () => git("pull", "--quiet", "--rebase", "origin", "main");
  const direct = async (files) => {
    latest();
    await write(files);
    push("Push directly");
    return git("rev-parse", "HEAD");
  };
  // Every file is its own commit, as in a real branch.
  const merge = async (files, { squash = false, pull = {} } = {}) => {
    latest();
    git("checkout", "--quiet", "-B", "change");
    for (const [file, contents] of Object.entries(files)) {
      await write({ [file]: contents });
      git("add", "--all");
      git("commit", "--quiet", "--message", `Change ${file}`);
    }
    git("checkout", "--quiet", "main");
    if (squash) {
      git("merge", "--quiet", "--squash", "change");
      git("commit", "--quiet", "--message", "Squash");
    } else git("merge", "--quiet", "--no-ff", "--message", "Merge pull request", "change");
    git("push", "--quiet", "origin", "main");
    const commit = git("rev-parse", "HEAD");
    number += 1;
    github.pulls.set(commit, [{
      number, merged_at: "2026-12-25T00:00:00Z", merge_commit_sha: commit, merged_by: { login: "robin" },
      base: { ref: "main", repo: { full_name: "Acme/Help" } }, ...pull,
    }]);
    return commit;
  };
  const go = (inputs) => act({ ...api, ...inputs });
  // Why merging did not approve an article, from its part of the summary.
  const reason = ({ summary }, id) => {
    const part = summary.split("<details>").find((text) => text.includes(`\n${id}@`)) || "";
    return /Merging did not approve it:\n\n```text\n(.*)\n```/u.exec(part)?.[1] || "";
  };
  init();
  const settings = join(mine, "folio-local.json");
  const allow = async (approveMergedChanges) => {
    await writeFile(settings, JSON.stringify({ ...JSON.parse(await readFile(settings, "utf8")), approveMergedChanges }));
  };
  await allow(true);
  push("Set up");
  await run({ ...repository, github, direct, merge, go, reason, allow, latest });
}));

test("A merged pull request can approve the article it changed", async () => {
  await withMergedChanges(async ({ github, direct, merge, go, reason, line, site, remote, allow, latest, push }) => {
    // The first push was direct, so it waits, and the summary says why.
    await direct({ "share.md": "# Share a note\n\nA link lasts 6 hours.\n" });
    const first = await go();
    assert.match(reason(first, "inbox-share"), /^inbox\/share\.md was changed in [a-f0-9]{7}, which is not from a merged pull request\.$/);
    assert.equal((await go({ FOLIO_APPROVE: `${line(first, "inbox-share")} ${line(first, "inbox-getting-started")}` })).outputs.status, "complete");

    const commit = await merge({ "share.md": "# Share a note\n\nA link lasts 4 hours.\n" });
    const merged = await go();
    assert.equal(merged.outputs.status, "complete", merged.stdout);
    assert.match(merged.summary, /Approved by merging: `inbox-share` in \[#1\]\(https:\/\/github\.com\/acme\/help\/pull\/1\)/);
    assert.doesNotMatch(merged.summary, /Waiting for approval/);
    assert.match(site("guides/share/index.html"), /4 hours/);
    assert.equal(remote("log", "--format=%an: %B", "-1", "main"), "github-actions[bot]: Approve inbox-share\n\ninbox-share, merged in #1 by robin");
    const review = JSON.parse(remote("show", "main:center/articles/inbox-share.json"));
    assert.deepEqual(review.approval_policy, {
      rule: "merged-pull-request.v1", pull: 1, commit, mergedBy: "robin", revision: review.approved_revision,
    });

    // A new article and its picture, merged as one commit.
    await merge({ "images/toolbar.png": ONE_PIXEL_PNG, "write.md": "# Write a note\n\nChoose New.\n\n![Toolbar](images/toolbar.png)\n" }, { squash: true });
    assert.equal((await go()).outputs.status, "complete");
    assert.match(site("guides/write/index.html"), /alt="Toolbar"/);

    // A merge that only replaces the picture shows it, so it counts.
    const larger = Buffer.concat([ONE_PIXEL_PNG, Buffer.from([0])]);
    await merge({ "images/toolbar.png": larger });
    assert.match((await go()).summary, /Approved by merging: `inbox-write` in \[#3\]/);
    assert.ok(site("guides/write/index.html").includes(createHash("sha256").update(larger).digest("hex")));

    // A changelog is one file with an article for each release. Adding one approves only that one.
    const release = (version, text) => `## ${version}\n\n${text}\n\n`;
    const log = `${release("1.1.0", "Notes save faster.")}${release("1.0.0", "The first release.")}`;
    await direct({ "CHANGELOG.md": `# Changelog\n\n${log}` });
    const waiting = await go();
    assert.match(waiting.summary, /Waiting for approval: 2/);
    await go({ FOLIO_APPROVE: ["inbox-changelog-1-1-0", "inbox-changelog-1-0-0"].map((id) => line(waiting, id)).join(" ") });
    await merge({ "CHANGELOG.md": `# Changelog\n\n${release("1.2.0", "Links last longer.")}${log}` });
    const added = await go();
    assert.match(added.summary, /Approved by merging: `inbox-changelog-1-2-0` in \[#4\]\([^)]*\)\n/);
    assert.match(site("guides/changelog-1-2-0/index.html"), /Links last longer/);

    // Renaming the file in a pull request moves the article, and its old address leads to the new one.
    await merge({ "CHANGELOG.md": null });
    await merge({ "write.md": null, "start/write-a-note.md": "# Write a note\n\nChoose New.\n\n![Toolbar](../images/toolbar.png)\n" });
    const renamed = await go();
    assert.match(renamed.summary, /Approved by merging: `inbox-write` in \[#6\]/);
    assert.match(site("guides/start/write-a-note/index.html"), /Choose New/);
    assert.match(site("guides/write/index.html"), /content="0; url=\/help\/guides\/start\/write-a-note"/);
    assert.match(renamed.summary, /### Still public without a file\n[^#]*inbox-changelog-1-2-0 \(CHANGELOG\.md\)/);

    // Two merges can reach one run. Both were reviewed.
    await merge({ "share.md": "# Share a note\n\nA link lasts 3 hours.\n" });
    await merge({ "share.md": "# Share a note\n\nA link lasts 2 hours.\n" });
    await go();
    assert.match(site("guides/share/index.html"), /2 hours/);

    // With the option off, a merge waits as before and GitHub is not asked.
    latest();
    await allow(false);
    push("Turn it off");
    await merge({ "share.md": "# Share a note\n\nA link lasts 1 hour.\n" });
    const asked = github.asked;
    const off = await go();
    assert.match(off.summary, /Waiting for approval: 1/);
    assert.equal(reason(off, "inbox-share"), "");
    assert.equal(github.asked, asked);

    // Turning it on again does not approve what was already waiting. Approving that by hand puts it right.
    latest();
    await allow(true);
    push("Turn it on");
    const on = await go();
    assert.match(on.summary, /Waiting for approval: 1/);
    await go({ FOLIO_APPROVE: line(on, "inbox-share") });
    await merge({ "share.md": "# Share a note\n\nA link lasts 9 hours.\n" });
    await go();
    assert.match(site("guides/share/index.html"), /9 hours/);
  });
});

test("A merged pull request does not approve anything it did not show", async () => {
  await withMergedChanges(async ({ mine, github, direct, merge, go, reason, line, site, git, latest, push }) => {
    const note = (hours, more = "") => `# Share a note\n\nA link lasts ${hours} hours.\n${more}`;
    const picture = "\n![Toolbar](images/toolbar.png)\n";
    await direct({ "share.md": note(6, picture), "images/toolbar.png": ONE_PIXEL_PNG, "getting-started.md": null });
    const approve = async (run) => go({ FOLIO_APPROVE: line(run, "inbox-share") });
    await approve(await go());
    const settle = async () => assert.equal((await approve(await go())).outputs.status, "complete");
    const waits = async (expected) => {
      const run = await go();
      assert.match(reason(run, "inbox-share"), expected);
      return run;
    };

    // A direct push waits. A later merge does not carry it along.
    await direct({ "share.md": note(5, picture) });
    await waits(/share\.md was changed in [a-f0-9]{7}, which is not from a merged pull request/);
    await merge({ "share.md": note(5, `${picture}\nReviewed line.\n`) });
    await waits(/^An earlier change to it is still waiting\.$/);
    assert.match(site("guides/share/index.html"), /6 hours/);
    await settle();

    // The same holds when both reach one run, and when the direct push only replaced the picture.
    await direct({ "share.md": note(4, picture) });
    await merge({ "share.md": note(4, `${picture}\nAnother reviewed line.\n`) });
    await waits(/share\.md was changed in [a-f0-9]{7}/);
    await settle();
    await direct({ "images/toolbar.png": Buffer.concat([ONE_PIXEL_PNG, Buffer.from([0])]) });
    await merge({ "share.md": note(3, picture) });
    await waits(/^inbox\/images\/toolbar\.png was changed in [a-f0-9]{7}/);
    await settle();

    // A pull request that is open, or merged somewhere else, is not a review of this branch.
    await merge({ "share.md": note(2, picture) }, { pull: { merged_at: null } });
    await waits(/not from a merged pull request/);
    await settle();
    await merge({ "share.md": note(1, picture) }, { pull: { base: { ref: "next", repo: { full_name: "acme/help" } } } });
    await waits(/not from a merged pull request/);
    await settle();

    // An edit in the center was not in the pull request.
    latest();
    const file = join(mine, "center/articles/inbox-share.json");
    await writeFile(file, (await readFile(file, "utf8")).replaceAll("A link lasts", "Each link lasts"));
    push("Edit in the center");
    await merge({ "share.md": note(8, picture) });
    const both = await go();
    assert.match(both.summary, /share\.md: The center article was edited after import/);
    assert.doesNotMatch(both.summary, /Approved by merging/);
    latest();
    await writeFile(file, (await readFile(file, "utf8")).replaceAll("Each link lasts", "A link lasts"));
    push("Undo the edit");
    await settle();

    // A person took the article off the site. A merge does not put it back.
    latest();
    const published = await readFile(file, "utf8");
    const { approved_revision: _, ...unpublished } = JSON.parse(published);
    await writeFile(file, JSON.stringify({ ...unpublished, publishable: false }));
    push("Unpublish");
    await merge({ "share.md": note(10, picture) });
    await waits(/^It is not published now, so a person decides\.$/);
    assert.throws(() => site("guides/share/index.html"));
    await settle();

    // GitHub shows a renamed file by its name. Its text could still be waiting under the old one.
    await direct({ "draft.md": "# A draft\n\nNobody has read this text, and it is long enough to be recognized after a move.\n" });
    await go();
    await merge({ "draft.md": null, "final.md": "# A draft\n\nNobody has read this text, and it is long enough to be recognized after a move.\n" }, { squash: true });
    assert.match(reason(await go(), "inbox-draft"), /^It is not published now, so a person decides\.$/);
    // The same goes for a file that comes into the inbox from another folder.
    const outside = "# Outside\n\nThis text was pushed to another folder, where Folio does not look at it.\n";
    await direct({ "../notes/outside.md": outside });
    await merge({ "../notes/outside.md": null, "outside.md": outside }, { squash: true });
    assert.match(reason(await go(), "inbox-outside"), /moved or renamed/);

    // The site is still published when the pull requests cannot be read.
    github.refusePulls = true;
    await merge({ "share.md": note(7, picture) });
    const refused = await waits(/pull-requests: read permission/);
    assert.equal(refused.status, 0, refused.stdout);
    github.refusePulls = false;
    await settle();

    // After a rewrite, the commit that was approved is no longer part of the branch.
    latest();
    git("checkout", "--quiet", "--orphan", "rewritten");
    git("add", "--all");
    git("commit", "--quiet", "--message", "Rewrite");
    git("branch", "--quiet", "--force", "main", "HEAD");
    git("checkout", "--quiet", "main");
    git("push", "--quiet", "--force", "origin", "main");
    await merge({ "share.md": note(12, picture) });
    await waits(/The history of this branch changed after the last approval/);
    await settle();

    // A direct edit under the old name does not slip through with the rename that follows it.
    const slipped = note(12, `${picture}\nNot reviewed.\n`);
    await direct({ "share.md": slipped });
    await merge({ "share.md": null, "shared.md": slipped });
    await waits(/^inbox\/shared\.md was changed in [a-f0-9]{7}, which is not from a merged pull request\.$/);
    await settle();

    // Neither does a file from another folder that takes the article's place. GitHub shows that as a name too.
    const swapped = note(12, `${picture}\nSwapped in.\n`);
    await direct({ "../notes/swapped.md": swapped });
    await merge({ "shared.md": null, "../notes/swapped.md": null, "swapped.md": swapped });
    await waits(/^inbox\/swapped\.md was moved from notes\/swapped\.md, so the pull request did not show all of its text\.$/);
    await settle();

    // Or one that takes its name, after a run without it.
    await merge({ "swapped.md": null });
    await go();
    const returned = note(12, `${picture}\nReturned.\n`);
    await direct({ "../notes/returned.md": returned });
    await merge({ "../notes/returned.md": null, "swapped.md": returned });
    await waits(/^inbox\/swapped\.md was moved from notes\/returned\.md, so/);
    await settle();

    // Or an edit under a name that the article had only between two runs.
    await merge({ "swapped.md": null, "between.md": returned });
    const between = note(12, `${picture}\nBetween.\n`);
    await direct({ "between.md": between });
    await merge({ "between.md": null, "last.md": between });
    await waits(/^inbox\/last\.md was moved from inbox\/between\.md, so/);
    await settle();

    // A rename that a merged pull request shows next to the change is approved.
    await merge({ "last.md": null, "share.md": note(11, `${picture}\nBetween.\n`) });
    assert.match((await go()).summary, /Approved by merging: `inbox-share`/);
    assert.match(site("guides/share/index.html"), /11 hours/);
  });

  // A Word file and a ZIP are one opaque change in a pull request.
  const review = createMergedReview({
    git: () => assert.fail("The history is not needed."), github: () => assert.fail("GitHub is not needed."), branch: "main", repository: "acme/help", head: "a".repeat(40), inbox: "inbox/",
  });
  assert.deepEqual(await review({ file: "guide.docx", pictures: [], since: "b".repeat(40) }, new Set()), {
    reason: "A pull request does not show the text of inbox/guide.docx.",
  });

  // A long run of changes is not one review, and asking about each would be too many requests.
  const [since, head] = ["b".repeat(40), "a".repeat(40)];
  const steps = Array.from({ length: 31 }, (_, index) => String(index).padStart(40, "0"));
  const many = createMergedReview({
    git: async (args) => ({ code: 0, text: args.includes("--is-shallow-repository") ? "false" : args.includes("--verify") ? since : steps.join("\n") }),
    github: () => assert.fail("GitHub is not asked."), branch: "main", repository: "acme/help", head, inbox: "inbox/",
  });
  assert.deepEqual(await many({ file: "guide.md", pictures: [], since }, new Set()), {
    reason: "inbox/guide.md changed more than 30 times since it was last approved.",
  });
});

test("Only a new article uses the commit another article in its file was read at", async () => {
  await withCenterFixture(async (root) => {
    const [center, inbox] = [join(root, "center"), join(root, "inbox")];
    await mkdir(center);
    await mkdir(inbox);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    const read = async (commit, versions) => {
      const changes = [];
      await writeFile(join(inbox, "CHANGELOG.md"), `# Changelog\n\n${versions.map((version) => `## ${version}\n\nAbout ${version}.\n`).join("\n")}`);
      await importMarkdownInbox({ center, inbox, category: "Guides", pathPrefix: "/guides", commit, onChange: (change) => changes.push(change) });
      return Object.fromEntries(changes.map(({ id, isNew, since }) => [id.slice(-5), [isNew, since]]));
    };
    const [first, second] = ["a".repeat(40), "b".repeat(40)];
    assert.deepEqual(await read(first, ["1.1.0", "1.0.0"]), { "1-1-0": [true, undefined], "1-0-0": [true, undefined] });
    const file = join(center, "articles", "inbox-changelog-1-0-0.json");
    const review = JSON.parse(await readFile(file, "utf8"));
    assert.equal(review.inbox_source.commit, first);
    delete review.inbox_source.commit;
    await writeFile(file, JSON.stringify(review));
    assert.deepEqual(await read(second, ["1.2.0", "1.1.0", "1.0.0"]), {
      "1-2-0": [true, first], "1-1-0": [false, first], "1-0-0": [false, undefined],
    });
  });
});

test("An article that moved can still be opened at every address it had", async () => {
  await withPublishDirs(async (center, out) => {
    const read = (path, site = out) => readFile(join(site, path, "index.html"), "utf8");
    const leadsTo = async (from, to) => {
      const page = await read(from.slice(1));
      assert.ok(page.includes(`<meta http-equiv="refresh" content="0; url=${to}">`), page);
      assert.ok(page.includes(`<link rel="canonical" href="${to}">`));
      assert.match(page, /<meta name="robots" content="noindex">/);
    };
    const share = (path, extra = {}) => ({ id: "share", path, title: "Share a <note>", body: "Copy the link.", ...extra });
    const reset = {
      id: "reset", path: "/help/reset", title: "Reset", related: ["/help/share"], document: { type: "doc", content: [linkParagraph("Share", "/help/share")] },
    };
    const policy = { center, out, requireApproval: true, blockOnWarnings: true };
    const publish = async (articles, options = {}) => {
      await writeCenterArticles(center, articles);
      for (const { id } of articles) await approveCenterArticle({ center, id });
      const report = await publishCenter({ ...policy, ...options });
      assert.deepEqual(report.blockers, []);
      assert.deepEqual(report.held, []);
      return report;
    };
    assert.equal((await publish([share("/help/share"), reset])).moved, undefined);
    const resetPage = await read("help/reset");
    await publish([share("/help/share-a-note"), reset]);
    const moved = await publish([share("/guides/share"), reset]);
    assert.deepEqual(moved.moved, [
      { id: "share", from: "/help/share", to: "/guides/share" }, { id: "share", from: "/help/share-a-note", to: "/guides/share" },
    ]);
    // Both go straight to the page, not from one old address to the next.
    await leadsTo("/help/share", "/guides/share");
    await leadsTo("/help/share-a-note", "/guides/share");
    assert.match(await read("help/share"), /Share a &lt;note&gt;/);
    // A link in another article still works, and a related name follows the article.
    assert.deepEqual(moved.linkWarnings, []);
    const linked = await read("help/reset");
    assert.match(linked, /<a href="\/help\/share">Share<\/a>/);
    assert.match(linked, /<li><a href="\/guides\/share">Share a &lt;note&gt;<\/a><\/li>/);
    assert.equal(linked.replace('<li><a href="/guides/share">', '<li><a href="/help/share">'), resetPage);
    // Search, the sitemap, and the article list name only the page itself.
    for (const file of ["sitemap.xml", "articles.json", "search-index.js"]) {
      const listed = (await readFile(join(out, file), "utf8")).replaceAll('href=\\"/help/share\\"', "").replaceAll('<a href=\\"/help/share\\">', "");
      assert.doesNotMatch(listed, /share-a-note|"\/help\/share"|<loc>\/help\/share</, file);
    }

    // The approvals remember the addresses, so a new output has them too. The host's base applies to both sides.
    const fresh = `${out}-fresh`;
    await publish([share("/guides/share"), reset], { out: fresh, base: "/docs/" });
    assert.match(await read("help/share", fresh), /url=\/docs\/guides\/share"/);

    // A new article at an old address is the page people get.
    const other = { id: "other", path: "/help/share", title: "Another page", body: "This is another page." };
    const reused = await publish([share("/guides/share"), reset, other]);
    assert.deepEqual(reused.moved.map(({ from }) => from), ["/help/share-a-note"]);
    assert.match(await read("help/share"), /This is another page/);
    // When that one moves on, the address follows the article that had it last.
    await publish([share("/guides/share"), reset, { ...other, path: "/help/other" }]);
    await leadsTo("/help/share", "/help/other");

    // A list on the catalog row replaces what Folio found, for a center that came from somewhere else.
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    catalog.articles.find(({ id }) => id === "share").movedFrom = ["/hc/en-us/articles/42-share", "not an address"];
    await writeFile(join(center, "catalog.json"), JSON.stringify(catalog));
    assert.deepEqual((await publishCenter(policy)).moved.map(({ from }) => from), ["/hc/en-us/articles/42-share", "/help/share"]);
    await leadsTo("/hc/en-us/articles/42-share", "/guides/share");

    // An article that is taken down does not leave a page that leads nowhere.
    await writeCenterArticles(center, [share("/guides/share", { publishable: false }), reset, { ...other, path: "/help/other" }]);
    const down = await publishCenter({ ...policy, blockOnWarnings: false });
    assert.deepEqual(down.moved.map(({ id }) => id), ["other"]);
  });
});

test("An article published without an approval keeps its old addresses", async () => {
  await withPublishDirs(async (center, out) => {
    const article = (path) => ({ id: "share", path, title: "Share", body: "Copy the link." });
    for (const path of ["/help/one", "/help/two", "/help/three"]) {
      await writeCenterArticles(center, [article(path)]);
      runPublishCenter(center, out);
    }
    const again = runPublishCenter(center, out);
    assert.deepEqual(again.changes.files, { added: [], updated: [], removed: [] });
    assert.deepEqual(again.moved.map(({ from, to }) => [from, to]), [["/help/one", "/help/three"], ["/help/two", "/help/three"]]);
    // Two addresses that differ only in case are one folder on many computers.
    await writeCenterArticles(center, [article("/help/One")]);
    assert.deepEqual(runPublishCenter(center, out).moved.map(({ from }) => from), ["/help/three", "/help/two"]);
  });
});

test("A reader who follows an old address reaches the page and the heading, and a wrong one offers search", async () => {
  await withPublishDirs(async (center, out) => {
    const article = (path) => ({
      id: "share", path, title: "Share a note",
      document: { type: "doc", content: [
        { type: "heading", attrs: { level: 2, stableAnchor: "stop-sharing" }, content: [{ type: "text", text: "Stop sharing" }] },
        ...centerParagraph("Turn off the link.").content,
      ] },
    });
    await writeCenterArticles(center, [article("/help/share")]);
    runPublishCenter(center, out, ["--base", "/docs/"]);
    await writeCenterArticles(center, [article("/guides/share")]);
    const checked = await publishCenter({ center, out, base: "/docs/", verifyStaged: verifyStagedSite });
    assert.equal(checked.verification.status, "passed", JSON.stringify(checked.verification));

    const server = createStagedSiteServer({ directory: out, base: "/docs/", files: await publicFiles(out) });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    const browser = await chromium.launch();
    try {
      const origin = `http://127.0.0.1:${server.address().port}`;
      const page = await browser.newPage();
      const problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
      await page.goto(`${origin}/docs/help/share`);
      await expect(page).toHaveURL(`${origin}/docs/guides/share/`);
      await page.goto(`${origin}/docs/help/share#stop-sharing`);
      await expect(page).toHaveURL(/\/docs\/guides\/share\/#stop-sharing$/u);
      await expect(page.locator(":target")).toHaveText("Stop sharing");
      // Without scripts, the page still sends the reader on.
      const plain = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
      await plain.goto(`${origin}/docs/help/share`);
      await expect(plain).toHaveURL(`${origin}/docs/guides/share/`);

      await page.goto(`${origin}/docs/404.html`);
      await expect(page.locator("main h1")).toHaveText("Page not found");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
      await page.locator("[data-center-search]").fill("turn off the link");
      await page.locator("[data-center-search-results] a").first().click();
      await expect(page).toHaveURL(/\/docs\/guides\/share/u);
      assert.deepEqual(problems, []);
    } finally {
      await browser.close();
      await new Promise((done) => server.close(done));
    }
  });
});

test("A renamed inbox file keeps its article, and its old address leads to the new one", async () => {
  await withCenterFixture(async (root) => {
    const [center, inbox] = [join(root, "center"), join(root, "inbox")];
    const config = join(root, "folio-local.json");
    await mkdir(center);
    await mkdir(join(inbox, "setup"), { recursive: true });
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", blockOnWarnings: true }));
    const put = (file, text) => writeFile(join(inbox, file), text);
    const move = async (from, to) => {
      await mkdir(dirname(join(inbox, to)), { recursive: true });
      await rename(join(inbox, from), join(inbox, to));
    };
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const run = () => {
      const result = call("run", config);
      assert.equal(result.status, 0, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    const statuses = ({ intake }) => Object.fromEntries(intake.articles.map(({ file, id, status, from }) => [file, [id, status, ...(from ? [from] : [])]]));
    const page = (path) => readFile(join(root, "site", path, "index.html"), "utf8");
    const share = (hours) => `# Share a note\n\nOpen the note, choose Share, and copy the link.\n\nA link lasts ${hours} hours.\n`;
    await put("share.md", share(6));
    await put("reset.md", "# Reset a password\n\nOpen the email. See [Share a note](share.md).\n");
    await put("setup/install.md", "# Install the app\n\nDownload the installer and open it.\n");
    run();
    const ids = ["inbox-share", "inbox-reset", "inbox-setup-install"];
    for (const id of ids) await approveCenterArticle({ center, id });
    run();
    const resetPage = await page("guides/reset");

    // Readers keep the old page until the move is approved. The article that links to it does not need another look.
    await move("share.md", "sharing/share-a-note.md");
    await put("sharing/share-a-note.md", share(4));
    const waiting = run();
    assert.deepEqual(statuses(waiting), {
      "reset.md": ["inbox-reset", "unchanged"], "setup/install.md": ["inbox-setup-install", "unchanged"],
      "sharing/share-a-note.md": ["inbox-share", "moved", "share.md"],
    });
    assert.deepEqual(waiting.publish.held.map(({ id, path }) => [id, path]), [["inbox-share", "/guides/share"]]);
    assert.match(await page("guides/share"), /6 hours/);
    const review = call("review", config, "--short").stdout;
    assert.match(review, /- Address: \/guides\/share\n\+ Address: \/guides\/sharing\/share-a-note\n/);
    assert.match(review, /- A link lasts 6 hours\.\n\+ A link lasts 4 hours\./);
    await approveCenterArticle({ center, id: "inbox-share" });
    assert.equal(run().status, "complete");
    assert.match(await page("guides/sharing/share-a-note"), /4 hours/);
    assert.match(await page("guides/share"), /url=\/guides\/sharing\/share-a-note"/);
    assert.equal(await page("guides/reset"), resetPage);

    // The next edit and the next move are still the same article.
    await put("sharing/share-a-note.md", share(3));
    assert.deepEqual(statuses(run())["sharing/share-a-note.md"], ["inbox-share", "updated"]);
    await move("sharing/share-a-note.md", "share-notes.md");
    assert.deepEqual(statuses(run())["share-notes.md"], ["inbox-share", "moved", "sharing/share-a-note.md"]);
    await approveCenterArticle({ center, id: "inbox-share" });
    run();
    for (const old of ["guides/share", "guides/sharing/share-a-note"]) assert.match(await page(old), /url=\/guides\/share-notes"/);

    // A new file with the old name is a new article with an ID of its own. It takes the address once it is approved.
    await put("share.md", "# Share a folder\n\nFolders are shared in a different way. Ask an administrator.\n");
    assert.deepEqual(statuses(run())["share.md"], ["inbox-share-2", "added"]);
    await approveCenterArticle({ center, id: "inbox-share-2" });
    run();
    assert.match(await page("guides/share"), /Ask an administrator/);
    assert.deepEqual(statuses(run())["share.md"], ["inbox-share-2", "unchanged"]);

    // The same name after another separator is the same ID, which was an error before.
    await move("setup/install.md", "setup-install.md");
    assert.deepEqual(statuses(run())["setup-install.md"], ["inbox-setup-install", "moved", "setup/install.md"]);

    // A different text is a new article. The old page stays, and the report names it.
    await rm(join(inbox, "reset.md"));
    await put("passwords.md", "# Passwords\n\nA password has at least twelve characters. It expires every year, on the day you set it.\n");
    const replaced = run();
    assert.deepEqual(statuses(replaced)["passwords.md"], ["inbox-passwords", "added"]);
    assert.deepEqual(replaced.intake.missing, [{ file: "reset.md", id: "inbox-reset" }]);
    assert.match(call("review", config, "--short").stdout, /reset\.md was deleted, but the page of inbox-reset is still public\./);
    assert.match(await page("guides/reset"), /Open the email/);
    // Removing the row takes the page down, and it does not come back.
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    await writeFile(join(center, "catalog.json"), JSON.stringify({ ...catalog, articles: catalog.articles.filter(({ id }) => id !== "inbox-reset") }));
    assert.equal(run().intake.missing, undefined);
    run();
    await assert.rejects(page("guides/reset"), /ENOENT/);
  });
});

test("A file that fits two missing articles equally well stays a new article", () => {
  const item = (file, ...lines) => ({ file, title: lines[0], document: { type: "doc", content: lines.slice(1).map((text) => centerParagraph(text).content[0]) } });
  const match = (missing, added) => Object.fromEntries(matchMovedFiles(missing, added));
  const stub = ["Coming soon", "This page is not written yet."];
  assert.deepEqual(match([item("a.md", ...stub), item("b.md", ...stub)], [item("c.md", ...stub)]), {});
  // The file name settles it when a whole folder moves.
  assert.deepEqual(match([item("old/a.md", ...stub), item("old/b.md", ...stub)], [item("new/a.md", ...stub), item("new/b.md", ...stub)]), {
    "new/a.md": "old/a.md", "new/b.md": "old/b.md",
  });
  const text = ["Share a note", "Open the note and choose Share.", "Copy the link and send it.", "A link lasts 6 hours."];
  assert.deepEqual(match([item("a.md", ...text)], [item("b.md", ...text.slice(0, 3), "A link lasts 4 hours.")]), { "b.md": "a.md" });
  assert.deepEqual(match([item("a.md", ...text)], [item("b.md", text[0], "Notes are private.", "Nobody else can read them.")]), {});
  // Two new files can look like the one that is gone. The closer one is the article.
  assert.deepEqual(match([item("a.md", ...text)], [item("b.md", ...text.slice(0, 3), "Links do not expire."), item("c.md", ...text)]), { "c.md": "a.md" });
});

test("Local workflow imports Markdown and images, publishes approved revisions, and protects edited articles", async () => {
  await withCenterFixture(async (root) => {
    const center = join(root, "center");
    const inbox = join(root, "inbox");
    const out = join(root, "site");
    const config = join(root, "config.json");
    const source = join(inbox, "getting-started.md");
    const firstArticle = "# Getting started\n\n## Setup\n\nSee [Editor tips](editor-tips.md#tips).\n\n![Writer toolbar](toolbar.png)\n";
    await mkdir(center);
    await mkdir(inbox);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", blockOnWarnings: true }));
    await writeFile(source, firstArticle);
    await writeFile(join(inbox, "editor-tips.md"), "# Editor tips\n\n## Tips\n\nOpen Preview.\n");
    await writeFile(join(inbox, "toolbar.png"), ONE_PIXEL_PNG);
    const run = (status = 0) => {
      const result = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "run", config], { encoding: "utf8" });
      assert.equal(result.status, status, `${result.stderr}\n${result.stdout}`);
      return JSON.parse(result.stdout);
    };
    const approve = (id) => {
      const result = spawnSync(process.execPath, [
        resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
      ], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
    };
    const first = run();
    assert.deepEqual(first.intake.articles.map(({ status }) => status), ["added", "added"]);
    assert.deepEqual(first.publish.published, []);
    assert.equal((await readdir(join(center, "images"))).length, 1);
    const articlePath = join(center, "articles", "inbox-getting-started.json");
    const imported = await readFile(articlePath, "utf8");
    const repeat = run();
    assert.deepEqual(repeat.intake.articles.map(({ status }) => status), ["unchanged", "unchanged"]);
    assert.equal(await readFile(articlePath, "utf8"), imported);

    approve("inbox-editor-tips");
    approve("inbox-getting-started");
    const live = run();
    assert.equal(live.publish.published.length, 2);
    assert.deepEqual(live.publish.linkWarnings, []);
    const livePage = await readFile(join(out, "guides/getting-started/index.html"), "utf8");
    assert.match(livePage, /href="\/guides\/editor-tips#tips"/u);
    assert.match(livePage, /alt="Writer toolbar"/u);

    await writeFile(source, firstArticle + "\nAn inbox update.\n");
    const stale = run();
    assert.equal(stale.status, "needs-attention");
    assert.deepEqual(stale.publish.blockers, []);
    assert.deepEqual(stale.publish.held, [{
      id: "inbox-getting-started", path: "/guides/getting-started", reason: "approval is stale", page: "kept",
    }]);
    assert.equal(await readFile(join(out, "guides/getting-started/index.html"), "utf8"), livePage);
    approve("inbox-getting-started");
    assert.equal(run().publish.changes.articles.updated[0].id, "inbox-getting-started");

    const edited = JSON.parse(await readFile(articlePath, "utf8"));
    edited.document.value.content.push(...centerParagraph("An edit made in Folio.").content);
    const editedText = JSON.stringify(edited);
    await writeFile(articlePath, editedText);
    await writeFile(source, firstArticle + "\nA competing inbox edit.\n");
    const queue = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "review", config], { encoding: "utf8" });
    assert.equal(queue.status, 0, queue.stderr);
    assert.match(JSON.parse(queue.stdout).inboxIssues[0].reason, /edited after import/u);
    const conflict = run();
    assert.equal(conflict.status, "needs-attention");
    assert.equal(conflict.intake.applied, true);
    assert.match(conflict.intake.issues[0].reason, /edited after import/u);
    assert.equal(conflict.intake.issues[0].file, "getting-started.md");
    assert.equal(await readFile(articlePath, "utf8"), editedText);
    assert.deepEqual(JSON.parse(await readFile(join(root, "folio-run-report.json"), "utf8")), conflict);
  });
});

test("Review queue compares against the approved snapshot and rejects approval from an outdated diff", async () => {
  await withCenterFixture(async (root) => {
    const center = join(root, "center");
    const inbox = join(root, "inbox");
    const out = join(root, "out");
    const config = join(root, "workflow.json");
    const id = "reset-password";
    const articleFile = join(center, "articles", `${id}.json`);
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inbox);
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "out" }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([centerRow(id, "/help/reset")]));
    await writeFile(articleFile, publishReviewJSON({
      id, title: "Reset your password", body: "Use the approved steps.",
      notes: decisionNotes, publishable: false,
    }));
    const call = (command, ...args) => spawnSync(process.execPath, [
      resolve("scripts/folio-local.mjs"), command, config, ...args,
    ], { encoding: "utf8" });
    const successful = (command, ...args) => {
      const result = call(command, ...args);
      assert.equal(result.status, 0, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    const first = successful("review", id);
    assert.equal(first.items[0].status, "draft");
    assert.equal(first.selected.diff.baseline, "new");
    assert.deepEqual((await readdir(center)).sort(), ["articles", "catalog.json"]);
    assert.equal(call("approve", id).status, 1);
    successful("approve", id, "--revision", first.selected.revision);
    successful("run");
    assert.deepEqual(successful("review").items, []);
    const approvedPage = await readFile(join(out, "help/reset/index.html"), "utf8");
    const approved = JSON.parse(await readFile(articleFile, "utf8"));
    const snapshotFile = join(center, ".folio-approved", `${first.selected.revision}.json`);
    const snapshot = await readFile(snapshotFile, "utf8");
    assert.equal(JSON.parse(snapshot).document.content[0].content[0].text, "Use the approved steps.");
    assert.doesNotMatch(snapshot, /comment-1|decision note/iu);
    assert.equal((await publicFiles(out)).some((path) => path.includes(".folio-approved")), false);

    const draft = (text) => JSON.stringify({
      ...approved, document: { ...approved.document, value: centerParagraph(text) },
    });
    await writeFile(articleFile, draft("Use the proposed steps."));
    const proposed = successful("review", id);
    assert.equal(proposed.selected.status, "stale-approval");
    assert.equal(proposed.selected.approvedRevision, first.selected.revision);
    assert.equal(proposed.selected.diff.baseline, "approved");
    const changes = JSON.stringify(proposed.selected.diff.comparison.changes);
    assert.match(changes, /Use the approved steps/u);
    assert.match(changes, /Use the proposed steps/u);
    assert.deepEqual(proposed.publishBlockers, []);
    assert.equal(proposed.held[0].reason, "approval is stale");

    const newer = draft("Use the latest steps.");
    await writeFile(articleFile, newer);
    const rejected = call("approve", id, "--revision", proposed.selected.revision);
    assert.equal(rejected.status, 1);
    assert.match(rejected.stderr, /The review revision changed/u);
    assert.equal(await readFile(articleFile, "utf8"), newer);
    assert.deepEqual(await readdir(join(center, ".folio-approved")), [`${first.selected.revision}.json`]);
    assert.equal(await readFile(join(out, "help/reset/index.html"), "utf8"), approvedPage);

    const current = successful("review", id);
    assert.notEqual(current.selected.revision, proposed.selected.revision);
    assert.match(JSON.stringify(current.selected.diff.comparison.changes), /Use the latest steps/u);
    successful("approve", id, "--revision", current.selected.revision);
    assert.equal(await readFile(snapshotFile, "utf8"), snapshot);
    assert.deepEqual(successful("review").items, []);
    successful("run");
    assert.match(await readFile(join(out, "help/reset/index.html"), "utf8"), /Use the latest steps/u);
  });
});

test("Local browser verification blocks a staged search failure and preserves the previous site", async () => {
  await withCenterFixture(async (temporary) => {
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const out = join(temporary, "out");
    const config = join(temporary, "workflow.json");
    await cp(join(root, "sample-center"), center, { recursive: true });
    await mkdir(inbox);
    await writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "out", base: "/folio-help/", verifySite: true,
    }));
    const approve = (id) => {
      const result = spawnSync(process.execPath, [
        resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
      ], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
    };
    const run = (status, startup = []) => {
      const result = spawnSync(process.execPath, [
        ...startup, resolve("scripts/folio-local.mjs"), "run", config,
      ], { encoding: "utf8" });
      assert.equal(result.status, status, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    for (const id of samplePublishedIds) approve(id);
    assert.deepEqual(run(0).publish.verification, { status: "passed", pages: 9, images: 1, headingLinks: 1, failures: [] });
    assert.deepEqual(run(0).publish.verification, { status: "skipped", reason: "output is unchanged" });
    const before = await publicText(out);

    const id = "folio-save-a-draft";
    const reviewPath = join(center, "articles", `${id}.json`);
    const review = JSON.parse(await readFile(reviewPath, "utf8"));
    const sentence = "This edit should only appear after browser verification.";
    review.document.value.content.push(...centerParagraph(sentence).content);
    await writeFile(reviewPath, JSON.stringify(review));
    approve(id);

    // Make the staged files pass their checksum verification while breaking search behavior.
    const brokenSearch = publishFault(`
      import { createHash } from "node:crypto";
      const write = fs.writeFile;
      const contents = "/* Search initialization is missing. */";
      fs.writeFile = async (file, data, ...args) => {
        if (basename(dirname(file)) === "site") {
          if (basename(file) === "search-index.js") data = contents;
          if (basename(file) === ".folio-publish-manifest") {
            const manifest = JSON.parse(data);
            manifest.files["search-index.js"] = createHash("sha256").update(contents).digest("hex");
            data = JSON.stringify(manifest);
          }
        }
        return write(file, data, ...args);
      };
    `);
    const blocked = run(1, brokenSearch);
    assert.equal(blocked.status, "blocked");
    assert.equal(blocked.publish.verification.status, "failed");
    assert.deepEqual(blocked.publish.verification.failures.map(({ check, page }) => ({ check, page })), [
      { check: "search", page: "/folio-help/" },
    ]);
    assert.deepEqual(blocked.publish.blockers, [{ reason: "staged site browser verification failed" }]);
    assert.deepEqual(JSON.parse(await readFile(join(temporary, "folio-run-report.json"), "utf8")), blocked);
    assert.equal(await publicText(out), before);
    assert.equal((await readdir(temporary)).some((name) => name.startsWith(".folio-publish-")), false);

    const brokenContent = publishFault(`
      import { createHash } from "node:crypto";
      const write = fs.writeFile;
      const hashes = new Map();
      fs.writeFile = async (file, data, ...args) => {
        const name = basename(file);
        const folder = basename(dirname(file));
        let relative;
        if (folder === "images" && name.endsWith(".png")) {
          data = "Not a PNG image.";
          relative = "images/" + name;
        }
        if (folder === "publish-a-help-center" && name === "index.html") {
          data = data.replace(' id="build-the-public-site"', "");
          relative = folder + "/" + name;
        }
        if (relative) hashes.set(relative, createHash("sha256").update(data).digest("hex"));
        if (name === ".folio-publish-manifest") {
          const manifest = JSON.parse(data);
          for (const [path, hash] of hashes) manifest.files[path] = hash;
          data = JSON.stringify(manifest);
        }
        return write(file, data, ...args);
      };
    `);
    const broken = run(1, brokenContent);
    assert.deepEqual(broken.publish.verification.failures.map(({ check }) => check).sort(), ["heading", "heading-link", "image"]);
    assert.equal(await publicText(out), before);

    const restored = run(0);
    assert.equal(restored.publish.verification.status, "passed");
    assert.ok((await readFile(join(out, "save-a-draft/index.html"), "utf8")).includes(sentence));
  });
});

const startWorkflowWatcher = (config, workflow = resolve("scripts/folio-local.mjs")) => {
  const child = spawn(process.execPath, [workflow, "watch", config], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const closed = new Promise((done) => child.once("close", (status) => done(status)));
  const reports = [];
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const lines = createInterface({ input: child.stdout });
  lines.on("line", (line) => reports.push(line));
  return {
    reports,
    async waitForReport(count) {
      try {
        await expect.poll(() => reports.length, { timeout: 12000 }).toBe(count);
      } catch (error) {
        throw new Error(stderr || error.message, { cause: error });
      }
      return JSON.parse(reports[count - 1]);
    },
    async stop() {
      child.kill("SIGTERM");
      assert.equal(await closed, 0, stderr);
    },
  };
};

test("Local watcher groups inbox files, publishes on approval, and resumes without repeat runs", async () => {
  await withCenterFixture(async (root) => {
    const center = join(root, "center");
    const inbox = join(root, "inbox");
    const out = join(root, "out");
    const config = join(root, "folio-local.json");
    const checkpoint = join(root, "folio-local.watch-state.json");
    const source = join(inbox, "writer.md");
    const markdown = "# Write in Folio\n\nUse Preview to check your article.\n\n![Writer toolbar](images/toolbar.png)\n";
    await mkdir(center);
    await mkdir(join(inbox, "images"), { recursive: true });
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    await writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "out", base: "/folio-help/", verifySite: true, blockOnWarnings: true,
    }));

    let watcher = startWorkflowWatcher(config);
    try {
      assert.equal((await watcher.waitForReport(1)).status, "complete");
      await writeFile(source, markdown);
      await delay(150);
      await writeFile(join(inbox, "images", "toolbar.png"), ONE_PIXEL_PNG);
      const intake = await watcher.waitForReport(2);
      assert.deepEqual(intake.intake.articles, [{ file: "writer.md", id: "inbox-writer", status: "added" }]);
      assert.deepEqual(intake.intake.issues, []);
      assert.deepEqual(intake.publish.published, []);
      await delay(1100);
      assert.equal(watcher.reports.length, 2);

      const approve = spawnSync(process.execPath, [
        resolve("scripts/publish-center.mjs"), "--center", center, "--approve", "inbox-writer",
      ], { encoding: "utf8" });
      assert.equal(approve.status, 0, approve.stderr);
      const published = await watcher.waitForReport(3);
      assert.equal(published.publish.verification.status, "passed");
      assert.equal(published.publish.verification.images, 1);
      const article = join(out, "guides/writer/index.html");
      const previousPage = await readFile(article, "utf8");
      assert.match(previousPage, /Use Preview to check your article/u);
      await watcher.stop();
      watcher = null;

      const saved = await readFile(checkpoint, "utf8");
      watcher = startWorkflowWatcher(config);
      await delay(1350);
      assert.equal(watcher.reports.length, 0);
      assert.equal(await readFile(checkpoint, "utf8"), saved);

      await writeFile(source, markdown + "\nThis edit needs approval.\n");
      const waiting = await watcher.waitForReport(1);
      assert.equal(waiting.status, "needs-attention");
      assert.equal(waiting.publish.held[0].reason, "approval is stale");
      assert.equal(await readFile(article, "utf8"), previousPage);
    } finally {
      await watcher?.stop();
    }
  });
});

test("Local watcher processes an outside edit made during a workflow run", async () => {
  await withCenterFixture(async (center) => {
    const inbox = join(center, "inbox");
    const catalog = join(center, "catalog.json");
    const state = join(center, "watch-state.json");
    await mkdir(inbox);
    await writeFile(catalog, centerCatalogJSON([]));
    const shutdown = new AbortController();
    const reports = [];
    await watchLocalWorkflow({
      config: { center, inbox },
      state,
      signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(4000)]),
      intervalMs: 20,
      settleMs: 40,
      async run(onInputWrite) {
        if (!reports.length) {
          const updated = centerCatalogJSON([centerRow("writer", "/writer")]);
          await writeFile(catalog, updated);
          onInputWrite(catalog, updated);
          await writeFile(join(inbox, "writer.md"), "# Write in Folio\n");
        }
        return { status: "complete" };
      },
      onReport(report) {
        reports.push(report);
        if (reports.length === 2) shutdown.abort();
      },
    });
    assert.equal(reports.length, 2);
  });
});

test("Generated release notes update one watched draft and publish after revision approval", async () => {
  await withCenterFixture(async (temporary) => {
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    const source = join(temporary, "release-notes.json");
    const initial = {
      version: "v1.2.3",
      summary: "1. Folio preserves literal ~~notes~~ in release text.",
      changes: ["Inspect [Article Health] before publishing.", "Writer shows the original toolbar."],
      relatedLinks: [{ title: "Publish a help center", href: "/publish-a-help-center#build-the-public-site" }],
    };
    await cp(join(root, "sample-center"), center, { recursive: true });
    await mkdir(inbox);
    await writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "site", base: "/folio-help/", verifySite: true, blockOnWarnings: true,
    }));
    await writeFile(source, JSON.stringify(initial));
    for (const id of samplePublishedIds) {
      const result = spawnSync(process.execPath, [
        resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
      ], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
    }
    const call = (command, ...args) => spawnSync(process.execPath, [
      resolve("scripts/folio-local.mjs"), command, config, ...args,
    ], { encoding: "utf8" });
    const successful = (command, ...args) => {
      const result = call(command, ...args);
      assert.equal(result.status, 0, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    const watcher = startWorkflowWatcher(config);
    const articleId = "inbox-release-notes-1-2-3";
    const publicFile = join(temporary, "site", "guides", "release-notes-1-2-3", "index.html");
    let generated;
    try {
      assert.equal((await watcher.waitForReport(1)).publish.verification.status, "passed");
      generated = successful("generate-release", source);
      assert.equal(generated.action, "created");
      assert.equal(generated.file, "release-notes-1.2.3.md");
      assert.equal(generated.articleId, articleId);
      const staged = await watcher.waitForReport(2);
      assert.deepEqual(staged.intake.articles, [{ file: generated.file, id: articleId, status: "added" }]);
      assert.equal(staged.publish.published.some(({ id }) => id === articleId), false);
      const first = successful("review", articleId).selected;
      assert.equal(first.title, "Release notes for 1.2.3");
      assert.equal(centerDocumentText(first.diff.current.document), initial.summary);
      successful("approve", articleId, "--revision", first.revision);
      assert.equal((await watcher.waitForReport(3)).publish.verification.status, "passed");
      const before = await readFile(publicFile, "utf8");
      assert.match(before, /Inspect \[Article Health\] before publishing\./u);
      assert.match(before, /href="\/folio-help\/publish-a-help-center#build-the-public-site"/u);
      assert.doesNotMatch(before, /minimus-folio-release-notes\.v1/u);

      const mtime = (await stat(generated.path, { bigint: true })).mtimeNs;
      assert.equal(successful("generate-release", source).action, "unchanged");
      assert.equal((await stat(generated.path, { bigint: true })).mtimeNs, mtime);
      await delay(1100);
      assert.equal(watcher.reports.length, 3);

      const amended = { ...initial, changes: [initial.changes[0], "Writer shows the updated toolbar."] };
      await writeFile(source, JSON.stringify(amended));
      const update = successful("generate-release", source);
      assert.equal(update.action, "updated");
      assert.equal(update.path, generated.path);
      assert.equal(update.articleId, articleId);
      const waiting = await watcher.waitForReport(4);
      assert.deepEqual(waiting.intake.articles, [{ file: generated.file, id: articleId, status: "updated" }]);
      assert.equal(waiting.publish.held[0].reason, "approval is stale");
      assert.equal(await readFile(publicFile, "utf8"), before);
      const current = successful("review", articleId).selected;
      assert.notEqual(current.revision, first.revision);
      const changes = JSON.stringify(current.diff.comparison.changes);
      assert.match(changes, /Writer shows the original toolbar/u);
      assert.match(changes, /Writer shows the updated toolbar/u);
      successful("approve", articleId, "--revision", current.revision);
      assert.equal((await watcher.waitForReport(5)).publish.verification.status, "passed");
      assert.match(await readFile(publicFile, "utf8"), /Writer shows the updated toolbar/u);
      const rollback = successful("rollback");
      assert.equal(rollback.operation, "rollback");
      assert.equal(await readFile(publicFile, "utf8"), before);
      const stillApproved = successful("review", articleId).selected;
      assert.equal(stillApproved.status, "approved");
      assert.equal(stillApproved.revision, current.revision);
      await delay(1150);
      assert.equal(watcher.reports.length, 5);
      assert.equal(await readFile(publicFile, "utf8"), before);
    } finally {
      await watcher.stop();
    }

    const authored = (await readFile(generated.path, "utf8")) + "\nA hand-edited inbox paragraph.\n";
    await writeFile(generated.path, authored);
    const refused = call("generate-release", source);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /authored edits/u);
    assert.equal(await readFile(generated.path, "utf8"), authored);

    const versions = [];
    for (const version of ["1.2.3-rc.1", "1.2.3-rc-1"]) {
      await writeFile(source, JSON.stringify({ ...initial, version }));
      versions.push(successful("generate-release", source));
    }
    assert.notEqual(versions[0].articleId, versions[1].articleId);
  });
});

test("A release notice updates a named article and creates unpublished drafts", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-release-notice-"));
  try {
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    const source = join(temporary, "release-notes.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inbox);
    const original = {
      article: { local_document_id: "reset", title: "Reset a password" },
      document: {
        value: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Send a reset link." }] },
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Open the screen" }] },
            { type: "paragraph", content: [{ type: "text", text: "Choose Reset." }] },
          ],
        },
      },
      notes: { comments: [], activity: [] },
      publishable: true,
    };
    await writeFile(join(center, "articles", "reset.json"), JSON.stringify(original, null, 2) + "\n");
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      version: 1,
      articles: [{ id: "reset", path: "/guides/reset", category: "Guides", updated: "2026-12-08T00:00:00.000Z" }],
    }, null, 2) + "\n");
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site" }));
    const release = {
      version: "1.2.3",
      summary: "This release adds a reset check.",
      changes: ["Check the reset link before publishing."],
      updates: [{ id: "reset", change: "The reset link now expires in one hour." }],
      articles: [
        { title: "Check a link", profile: "reference", summary: "A link check runs before the site is replaced." },
        { title: "Walk through reset", profile: "how-to", summary: "Open the reset screen and send a new link." },
      ],
    };
    await writeFile(source, JSON.stringify(release));
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const first = call("generate-release", config, source);
    assert.equal(first.status, 0, first.stderr || first.stdout);
    const created = JSON.parse(first.stdout);
    assert.equal(created.action, "created");
    assert.deepEqual(created.updates, [{ id: "reset", action: "updated" }]);
    assert.deepEqual(created.articles.map((article) => article.profile), ["reference", "product"]);
    assert.deepEqual(created.articles.map((article) => article.action), ["created", "created"]);
    const reset = JSON.parse(await readFile(join(center, "articles", "reset.json"), "utf8"));
    assert.equal(reset.publishable, true);
    assert.match(JSON.stringify(reset.document), /Send a reset link/);
    assert.match(JSON.stringify(reset.document), /Choose Reset/);
    assert.match(JSON.stringify(reset.document), /What changed in 1\.2\.3/);
    assert.match(JSON.stringify(reset.document), /expires in one hour/);
    const reference = JSON.parse(await readFile(join(center, "articles", "release-1-2-3-check-a-link.json"), "utf8"));
    assert.equal(reference.publishable, false);
    assert.equal(reference.profile, "reference");
    assert.match(JSON.stringify(reference.document), /The details/);
    assert.match(JSON.stringify(reference.notes.activity[0].body), /Release · release-notes\.json/);
    const steps = JSON.parse(await readFile(join(center, "articles", "release-1-2-3-walk-through-reset.json"), "utf8"));
    assert.equal(steps.profile, "product");
    assert.match(JSON.stringify(steps.document), /Steps/);
    const resetMtime = (await stat(join(center, "articles", "reset.json"), { bigint: true })).mtimeNs;
    const again = JSON.parse(call("generate-release", config, source).stdout);
    assert.equal(again.action, "unchanged");
    assert.equal(again.updates[0].action, "unchanged");
    assert.equal(again.articles[0].action, "unchanged");
    assert.equal((await stat(join(center, "articles", "reset.json"), { bigint: true })).mtimeNs, resetMtime);

    await writeFile(source, JSON.stringify({
      ...release,
      updates: [{ id: "reset", change: "The reset link now expires in two hours." }],
    }));
    const amended = JSON.parse(call("generate-release", config, source).stdout);
    assert.equal(amended.updates[0].action, "updated");
    const amendedReset = JSON.parse(await readFile(join(center, "articles", "reset.json"), "utf8"));
    assert.match(JSON.stringify(amendedReset.document), /two hours/);
    assert.doesNotMatch(JSON.stringify(amendedReset.document), /one hour/);
    assert.match(JSON.stringify(amendedReset.document), /Choose Reset/);

    amendedReset.document.value.content.at(-1).content[0].text = "A person rewrote this change.";
    const editedPath = join(center, "articles", "reset.json");
    const edited = JSON.stringify(amendedReset, null, 2) + "\n";
    await writeFile(editedPath, edited);
    const refused = call("generate-release", config, source);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /edited after the 1\.2\.3 release notice/);
    assert.equal(await readFile(editedPath, "utf8"), edited);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("Section pattern reference previews approval, publishes a generated update, and queues authored changes", async () => {
  await withCenterFixture(async (temporary) => {
    const checkout = join(temporary, "checkout");
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    await Promise.all([mkdir(checkout), mkdir(inbox), mkdir(center)]);
    const sources = (await readdir(".")).filter((name) => name.endsWith(".js") || name === "package.json");
    await Promise.all([
      ...sources.map((file) => cp(file, join(checkout, file))),
      ...["scripts", "section-editor"].map((folder) => cp(folder, join(checkout, folder), { recursive: true })),
      symlink(resolve("node_modules"), join(checkout, "node_modules"), "dir"),
    ]);
    const checkoutAlias = join(temporary, "checkout-link");
    await symlink(await realpath(checkout), checkoutAlias, "dir");
    const workflow = join(checkoutAlias, "scripts/folio-local.mjs");
    const definitions = join(checkout, "section-editor/pattern-definitions.js");
    const id = "inbox-section-pattern-reference";
    const articlePath = join(center, "articles", id + ".json");
    const publicPath = join(temporary, "site", "guides/section-pattern-reference/index.html");
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    await writeFile(join(inbox, "manual.md"), "# Manual draft\n\nThis article needs an editor.\n");
    const setMode = (patternReference) => writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "site", patternReference,
    }));
    const call = (...args) => {
      const result = spawnSync(process.execPath, [workflow, ...args], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr || result.stdout);
      return JSON.parse(result.stdout);
    };
    await setMode("report");
    const dryRun = call("run", config);
    assert.equal(dryRun.patternReference.decision, "would-approve");
    const draft = JSON.parse(await readFile(articlePath, "utf8"));
    assert.equal(draft.publishable, false);
    assert.equal(draft.approved_revision, undefined);
    assert.deepEqual(dryRun.publish.published, []);
    const current = call("review", config, id);
    assert.equal(current.selected.revision, dryRun.patternReference.revision);

    await setMode("approve");
    const watcher = startWorkflowWatcher(config, workflow);
    try {
      const first = await watcher.waitForReport(1);
      assert.equal(first.patternReference.decision, "approved");
      assert.equal(first.publish.verification.status, "passed");
      assert.deepEqual(first.publish.published.map((article) => article.id), [id]);
      assert.match(await readFile(publicPath, "utf8"), /<table>.*<th><p>Pattern<\/p><\/th>.*<th><p>Description<\/p><\/th>/u);
      const source = await readFile(definitions, "utf8");
      const updatedDescription = "Call attention to a risk before the reader proceeds.";
      await writeFile(definitions, source.replace("Call out a risk or required action.", updatedDescription));
      const update = await watcher.waitForReport(2);
      assert.equal(update.patternReference.decision, "approved");
      assert.equal(update.publish.verification.status, "passed");
      assert.notEqual(update.patternReference.revision, first.patternReference.revision);
      assert.notEqual(update.patternReference.sourceFingerprint, first.patternReference.sourceFingerprint);
      const saved = JSON.parse(await readFile(articlePath, "utf8"));
      assert.deepEqual(saved.approval_policy, {
        rule: update.patternReference.rule, sourceFingerprint: update.patternReference.sourceFingerprint,
        revision: saved.approved_revision,
      });
      const snapshot = JSON.parse(await readFile(join(center, ".folio-approved", saved.approved_revision + ".json"), "utf8"));
      assert.deepEqual(snapshot.approval_policy, saved.approval_policy);
      const previousSite = await readFile(publicPath, "utf8");
      assert.ok(previousSite.includes(updatedDescription));

      saved.document.value.content.push(...centerParagraph("An editor added a separate recommendation.").content);
      await writeFile(articlePath, JSON.stringify(saved));
      const reviewRun = await watcher.waitForReport(3);
      assert.equal(reviewRun.patternReference.decision, "review-required");
      assert.equal(reviewRun.status, "needs-attention");
      assert.equal(await readFile(publicPath, "utf8"), previousSite);
      const queue = call("review", config, id);
      assert.equal(queue.selected.status, "stale-approval");
      assert.equal(queue.patternReference.decision, "review-required");
      assert.match(JSON.stringify(queue.selected.diff.comparison.changes), /editor added a separate recommendation/u);
      saved.document.value = snapshot.document;
      saved.publishable = false;
      delete saved.approved_revision;
      await writeFile(articlePath, JSON.stringify(saved));
      const unpublished = await watcher.waitForReport(4);
      assert.match(unpublished.patternReference.reason, /unpublished and needs an explicit approval/u);
      assert.equal(unpublished.status, "complete");
      assert.deepEqual(unpublished.publish.published, []);
    } finally {
      await watcher.stop();
    }
  });
});

test("Publish checks rendered links and saved heading anchors within the output base", async () => {
  await withPublishDirs(async (center, out) => {
    const heading = (stableAnchor, text) => ({
      type: "heading",
      attrs: { level: 2, stableAnchor },
      content: [{ type: "text", text }],
    });
    const link = (href, text, marks = []) => ({
      type: "text", text, marks: [...marks, { type: "link", attrs: { href } }],
    });
    const paragraph = (...content) => ({ type: "paragraph", content });
    const valid = [
      link("?print=1#overview", "This section"),
      link("#top", "Top of the page"),
      link("#:~:text=Overview", "Highlighted text"),
      link("../target/index.html?print=1#caf%C3%A9", "A heading on the other page"),
      link("/manual/t%61rget/#quote%22test", "A heading with a quoted anchor"),
      link("/?from=manual", "Home"),
      link("/categories/guides", "Category"),
      link("/search-index.js", "Search asset"),
      link("../../../another-site", "Outside the mounted site"),
      link("https://example.com/manual/elsewhere", "External page"),
      link("mailto:help@example.com", "Email"),
    ].map((node) => paragraph(node));
    const source = { id: "link-source", title: "Check published links" };
    await writeFile(join(center, "articles", "link-source.json"), publishReviewJSON({
      ...source,
      publishable: true,
      document: { type: "doc", content: [
        heading("overview", "Overview"),
        paragraph({ type: "text", text: "Read more about café setup in the linked guide." }),
        ...valid,
        paragraph(link("../missing?print=1", "Missing "), link("../missing?print=1", "article", [{ type: "bold" }])),
        paragraph(link("/manual/no-review#intro", "Article without a review file")),
        paragraph(link("#not-here", "Removed section")),
        paragraph(link("/manual/target#not-there", "Removed section on the other page")),
        {
          ...paragraph(link("/template-only-link", "Template-only link")),
          attrs: { templateGuidance: true },
        },
      ] },
    }));
    await writeFile(join(center, "articles", "link-target.json"), publishReviewJSON({
      id: "link-target",
      title: "Link target",
      publishable: true,
      document: { type: "doc", content: [
        heading("café", "Café setup"),
        heading('quote"test', "Quoted anchor"),
      ] },
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow(source.id, "/manual/source", "Guides"),
      centerRow("link-target", "/manual/target", "Guides"),
      centerRow("missing-review", "/manual/no-review", "Guides"),
    ]));
    const result = runPublishCenter(center, out, ["--base", "/folio-help/"]);
    assert.deepEqual(result.linkWarnings, [
      ["Missing article", "../missing?print=1", "target is missing from the published site"],
      ["Article without a review file", "/manual/no-review#intro", "target is missing from the published site"],
      ["Removed section", "#not-here", "heading anchor is missing"],
      ["Removed section on the other page", "/manual/target#not-there", "heading anchor is missing"],
    ].map(([linkText, destination, reason]) => ({
      source: { ...source, path: "/manual/source" },
      linkText,
      destination,
      reason,
    })));
    const targetPage = await readFile(join(out, "manual/target/index.html"), "utf8");
    assert.match(targetPage, /<h2 id="café">Café setup<\/h2>/u);
    assert.match(targetPage, /<h2 id="quote&quot;test">Quoted anchor<\/h2>/u);
    const search = await readFile(join(out, "search-index.js"), "utf8");
    assert.doesNotMatch(search, /Template-only link/u);
    const { folioSearch } = vm.runInNewContext(`${search}\nglobalThis`);
    assert.deepEqual(Array.from(folioSearch("setup cafe").matches, ({ title }) => title), [
      "Link target", source.title,
    ]);
  });
});

test("Publish the public directory loads search-index.js without fetch", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "images", hash), ONE_PIXEL_PNG);
    await writePublishableResetArticle(center, { includeImage: true, imageHash: hash });
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
    ]));
    runPublishCenter(center, out);
    const files = await publicFiles(out);
    const article = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const search = await readFile(join(out, "search-index.js"), "utf8");
    assert.equal(files.includes("search-index.js"), true);
    assert.match(article, /<script src="\/search-index\.js"><\/script>/);
    assert.match(article, /connect-src 'none'/);
    assert.match(article, /script-src 'self'/);
    assert.doesNotMatch(article, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/);
    assert.doesNotMatch(search, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/);
  });
});

test("Published pages load search and pictures whether or not the host adds a trailing slash", async () => {
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "images", hash), ONE_PIXEL_PNG);
    await writePublishableResetArticle(center, { includeImage: true, imageHash: hash });
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
    ]));
    await writeFile(join(center, "theme.json"), JSON.stringify({ logo: hash }));
    for (const base of ["/", "/folio-help/"]) {
      runPublishCenter(center, out, ["--base", base]);
      const files = await publicFiles(out);
      const sourcesOn = {};
      for (const file of files.filter((name) => name.endsWith("index.html"))) {
        const html = await readFile(join(out, file), "utf8");
        const sources = [...html.matchAll(/<(?:script|img)\b[^>]*\ssrc="([^"]+)"/gu)].map((match) => match[1]);
        sourcesOn[file] = sources.length;
        const page = `${base}${file.slice(0, -"index.html".length)}`;
        for (const address of new Set([page, page === "/" ? page : page.slice(0, -1)])) {
          for (const source of sources) {
            const { pathname } = new URL(source, `https://help.test${address}`);
            assert.ok(pathname.startsWith(base) && files.includes(pathname.slice(base.length)),
              `${address} loads ${pathname}, which is not a published file`);
          }
        }
      }
      // Each page has the search script and the logo. The article also has its picture.
      assert.deepEqual(sourcesOn, {
        "categories/account/index.html": 2, "help/reset-password/index.html": 3, "index.html": 2,
      });
      const { articles } = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
      assert.match(articles[0].body, new RegExp(`src="${base}images/${hash}\\.png"`));
    }
  });
});

test("Publish the public directory leaves out Storyblok and review JSON", async () => {
  await withPublishDirs(async (center, out) => {
    await writePublishableResetArticle(center);
    await writeFile(join(center, "reset-password-storyblok-richtext.json"), `${JSON.stringify({
      marker: STORYBLOK_EXPORT_MARKER,
    })}\n`);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
    ]));
    runPublishCenter(center, out);
    const files = await publicFiles(out);
    const text = await publicText(out);
    const list = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    assert.deepEqual(files.filter((file) => file.endsWith(".json")), ["articles.json"]);
    assert.equal(list.format, "minimus-folio-public-articles.v1");
    assert.deepEqual(list.articles.map((article) => article.id), ["reset-password"]);
    assert.equal(list.articles[0].title, "Reset your password");
    assert.equal(list.articles[0].url, "/help/reset-password");
    assert.equal(list.articles[0].updated, "2026-12-01T00:00:00.000Z");
    assert.equal(list.articles[0].draft, false);
    assert.equal(Object.hasOwn(list.articles[0], "locale"), false);
    assert.match(list.articles[0].body, /Send a reset link to the inbox\./);
    assert.doesNotMatch(list.articles[0].body, /private-review-note-should-not-publish/);
    assert.equal(files.some((file) => file.includes("storyblok") || file.includes("articles/")), false);
    assert.equal(text.includes(STORYBLOK_EXPORT_MARKER), false);
    assert.equal(text.includes("minimus-folio-local-review.v1"), false);
    assert.equal(text.includes(PRIVATE_REVIEW_NOTE), false);
    assert.doesNotMatch(text, /was this helpful|did this article help|data-feedback/i);
  });
});

test("Publish the public directory prefixes the article href with the base", async () => {
  await withPublishDirs(async (center, out) => {
    await writePublishableResetArticle(center);
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      articles: [centerRow("reset-password", "/help/reset-password", "Account")],
      categoryDescriptions: { Account: "Access & recovery <details>" },
      helpUrl: "/help/reset-password",
    }));
    const report = runPublishCenter(center, out, ["--base", "/minimus-folio/"]);
    const home = await readFile(join(out, "index.html"), "utf8");
    const search = await readFile(join(out, "search-index.js"), "utf8");
    assert.equal(report.base, "/minimus-folio/");
    assert.equal(report.published[0].path, "/help/reset-password");
    assert.equal(report.published[0].href, "/minimus-folio/help/reset-password");
    assert.match(home, /href="\/minimus-folio\/help\/reset-password"/);
    assert.match(home, /href="\/minimus-folio\/help\/reset-password">Get help<\/a>/u);
    assert.doesNotMatch(home, /aria-label="Site"/u);
    assert.match(home, /Access &amp; recovery &lt;details&gt;/u);
    assert.match(search, /\/minimus-folio\/help\/reset-password/);
  });
});

test("A help center can link back to the site it belongs to", async () => {
  await withPublishDirs(async (center, out) => {
    await writePublishableResetArticle(center);
    const catalog = (siteLinks) => writeFile(join(center, "catalog.json"), JSON.stringify({
      articles: [centerRow("reset-password", "/help/reset-password", "Account")],
      helpUrl: "/help/reset-password",
      siteLinks,
    }));
    await catalog([{ label: "Try <it>", url: "https://example.com/app" }, { label: "Account", url: "/help/reset-password" }]);
    runPublishCenter(center, out, ["--base", "/docs/"]);
    for (const page of ["index.html", "help/reset-password/index.html"]) {
      assert.ok((await readFile(join(out, page), "utf8")).includes(
        '<nav aria-label="Site"><a href="https://example.com/app">Try &lt;it&gt;</a><a href="/docs/help/reset-password">Account</a><a href="/docs/help/reset-password">Get help</a></nav>',
      ), page);
    }
    for (const broken of ["https://example.com", [{ label: "", url: "https://example.com" }], [{ label: "Run", url: "javascript:alert(1)" }]]) {
      await catalog(broken);
      await assert.rejects(readCenterRevisions(center), /siteLinks must list a label/u);
    }
  });
});

test("Publish the public directory records a missing sidecar without an image src", async () => {
  const missingHash = createHash("sha256").update("missing-sidecar").digest("hex");
  await withPublishDirs(async (center, out) => {
    await writePublishableResetArticle(center, { includeImage: true, imageHash: missingHash });
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
    ]));
    const report = runPublishCenter(center, out);
    const article = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const files = await publicFiles(out);
    assert.equal(report.published[0].id, "reset-password");
    assert.match(article, /Send a reset link to the inbox\./);
    assert.doesNotMatch(article, /<img\b/);
    assert.equal(article.includes(missingHash), false);
    assert.equal(files.some((file) => file.includes(missingHash)), false);
    assert.equal(report.omittedImages[0].id, "reset-password");
    assert.equal(report.omittedImages[0].hash, missingHash);
    assert.equal(report.omittedImages[0].reason, "missing sidecar");
  });
});

test("Publish the public directory shows a static no-match message", async () => {
  await withPublishDirs(async (center, out) => {
    await writePublishableResetArticle(center);
    await writeFile(join(center, "articles", "billing-note.json"), publishReviewJSON({
      id: "billing-note",
      title: "Unmarked billing article",
      body: "Keep this billing secret.",
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
      centerRow("billing-note", "/help/billing-note", "Billing"),
    ]));
    runPublishCenter(center, out);
    const before = await publicFiles(out);
    const home = await readFile(join(out, "index.html"), "utf8");
    const search = await readFile(join(out, "search-index.js"), "utf8");
    assert.match(home, new RegExp(`<p data-center-search-empty hidden>${NO_MATCH_MESSAGE}</p>`));
    assert.doesNotMatch(search, /localStorage|indexedDB|failed[-_ ]?search|sendBeacon|\bfetch\b|XMLHttpRequest|WebSocket/);
    const empty = { hidden: true };
    const results = { nodes: [], replaceChildren(...nodes) { this.nodes = nodes; } };
    let listener = null;
    const input = {
      value: "billing secret",
      addEventListener(_type, fn) { listener = fn; },
    };
    const sandbox = {
      document: {
        readyState: "complete",
        addEventListener() {},
        querySelector(selector) {
          if (selector === "[data-center-search]") return input;
          if (selector === "[data-center-search-results]") return results;
          if (selector === "[data-center-search-empty]") return empty;
          return null;
        },
      },
    };
    vm.runInNewContext(search, sandbox);
    assert.equal(typeof listener, "function");
    listener();
    assert.equal(empty.hidden, false);
    assert.deepEqual(results.nodes, []);
    const missed = sandbox.folioSearch("billing secret");
    assert.equal(missed.message, NO_MATCH_MESSAGE);
    assert.equal(missed.matches.length, 0);
    const found = sandbox.folioSearch("reset link");
    assert.equal(found.message, "");
    assert.equal(found.matches.some((match) => match.href === "/help/reset-password" && match.title === "Reset your password"), true);
    assert.deepEqual(await publicFiles(out), before);
    assert.equal(before.some((file) => /failed[-_ ]?search/i.test(file)), false);
  });
});

test("Publish the public directory names and omits an inconsistent catalog row", async () => {
  await withPublishDirs(async (center, out) => {
    await writePublishableResetArticle(center);
    await writeFile(join(center, "articles", "wrong-id.json"), publishReviewJSON({
      id: "other-name",
      title: "Mismatched review",
      body: "This id does not match the catalog.",
      publishable: true,
    }));
    await writeFile(join(center, "articles", "shared-one.json"), publishReviewJSON({
      id: "shared-one",
      title: "Shared one",
      body: "First article at a shared path.",
      publishable: true,
    }));
    await writeFile(join(center, "articles", "shared-two.json"), publishReviewJSON({
      id: "shared-two",
      title: "Shared two",
      body: "Second article at a shared path.",
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
      centerRow("gone-article", "/help/gone", "Account"),
      centerRow("wrong-id", "/help/wrong", "Account"),
      centerRow("shared-one", "/help/shared", "Account"),
      centerRow("shared-two", "/help/shared", "Account"),
    ]));
    const report = runPublishCenter(center, out);
    const files = await publicFiles(out);
    const text = await publicText(out);
    const reason = (id) => report.skipped.find((row) => row.id === id)?.reason;
    assert.deepEqual(report.published.map((row) => row.id), ["reset-password"]);
    assert.equal(reason("gone-article"), "review file is missing");
    assert.equal(reason("wrong-id"), "catalog id does not match local_document_id");
    assert.equal(reason("shared-one"), "duplicate catalog path");
    assert.equal(reason("shared-two"), "duplicate catalog path");
    assert.equal(report.published.some((row) => row.id === "other-name" || row.id === "wrong-id" || row.id === "gone-article"), false);
    assert.equal(files.some((file) => /other-name|wrong-id|gone-article|shared-one|shared-two|draft-/.test(file)), false);
    assert.equal(text.includes("This id does not match the catalog."), false);
    assert.equal(text.includes("First article at a shared path."), false);
    assert.equal(text.includes("Second article at a shared path."), false);
  });
});

const SHARED_INSTANCE_TEXT = "Copy the current password first.";
const NEWER_SHARED_INSTANCE_TEXT = "Use a manager-approved password.";
const NEWER_SHARED_PAGE_TEXT = "NEWER_SHARED_SECTION_PAGE_TEXT";
const MISSING_SHARED_LOCAL_TEXT = "LOCAL_COPY_STILL_PUBLISHED";

const sharedWarningDocument = (text, provenance = {}) => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Keep this paragraph." }] },
    {
      type: "patternBlock",
      attrs: {
        instanceId: "pattern-warning",
        patternType: "warning",
        message: text,
        patternData: { body: text },
        provenance: {
          mode: "copy-on-insert",
          insertion_origin: "writer-section-gallery",
          propagation: "none",
          ...provenance,
        },
      },
    },
  ],
});

const sharedPatternAttrs = (document) => document.content.find((node) => node.type === "patternBlock").attrs;

const replaceSharedRecordText = (value, from, to) => {
  if (typeof value === "string") return value.split(from).join(to);
  if (Array.isArray(value)) return value.map((item) => replaceSharedRecordText(item, from, to));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, replaceSharedRecordText(child, from, to)]));
  }
  return value;
};

test("shared section: saving an instance writes sections/<id>.json and stores the id and hash", async () => {
  const saveSharedSection = centerFolderApi.saveSharedSection;
  assert.equal(
    typeof saveSharedSection,
    "function",
    "saveSharedSection should write sections/<id>.json and store the id and hash on the instance",
  );
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const document = sharedWarningDocument(SHARED_INSTANCE_TEXT);
    const before = structuredClone(document);
    const saved = await saveSharedSection({
      filesystem,
      document,
      instanceId: "pattern-warning",
      sharedId: "password-warning",
    });
    assert.equal(saved.ok, true);
    assert.deepEqual(document, before);
    const filePath = join(root, "sections", "password-warning.json");
    const bytes = await readFile(filePath);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const record = JSON.parse(bytes.toString("utf8"));
    assert.equal(record.id, "password-warning");
    assert.equal(JSON.stringify(record).includes(SHARED_INSTANCE_TEXT), true);
    const attrs = sharedPatternAttrs(saved.document);
    assert.equal(attrs.provenance.mode, "copy-on-insert");
    assert.equal(attrs.provenance.sharedSectionId, "password-warning");
    assert.equal(attrs.provenance.sharedSourceHash, hash);
    assert.equal(attrs.message, SHARED_INSTANCE_TEXT);
    assert.equal(attrs.patternData.body, SHARED_INSTANCE_TEXT);
    assert.equal(sharedPatternAttrs(document).provenance.sharedSectionId, undefined);
    assert.equal(saved.document.content[0].content[0].text, "Keep this paragraph.");
  });
});

test("shared section: a different shared-record hash is offered as a replacement and the document stays unchanged", async () => {
  const saveSharedSection = centerFolderApi.saveSharedSection;
  const inspectSharedSection = centerFolderApi.inspectSharedSection;
  assert.equal(typeof saveSharedSection, "function");
  assert.equal(typeof inspectSharedSection, "function");
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const saved = await saveSharedSection({
      filesystem,
      document: sharedWarningDocument(SHARED_INSTANCE_TEXT),
      instanceId: "pattern-warning",
      sharedId: "password-warning",
    });
    const filePath = join(root, "sections", "password-warning.json");
    const record = JSON.parse(await readFile(filePath, "utf8"));
    await writeFile(filePath, `${JSON.stringify(replaceSharedRecordText(record, SHARED_INSTANCE_TEXT, NEWER_SHARED_INSTANCE_TEXT), null, 2)}\n`);
    const before = structuredClone(saved.document);
    const inspected = await inspectSharedSection({
      filesystem,
      document: saved.document,
      instanceId: "pattern-warning",
    });
    assert.equal(inspected.offer, true);
    assert.match(inspected.message, /Local edits to that instance will be replaced/);
    assert.deepEqual(saved.document, before);
    assert.deepEqual(inspected.document, before);
    assert.equal(sharedPatternAttrs(inspected.document).message, SHARED_INSTANCE_TEXT);
    assert.equal(sharedPatternAttrs(inspected.document).patternData.body, SHARED_INSTANCE_TEXT);
    assert.equal(sharedPatternAttrs(inspected.document).provenance.sharedSourceHash, sharedPatternAttrs(before).provenance.sharedSourceHash);
    const reread = JSON.parse(await readFile(filePath, "utf8"));
    assert.equal(reread.message || reread.patternData?.body, NEWER_SHARED_INSTANCE_TEXT);
  });
});

test("shared section: accepting replacement updates the instance text and the stored hash", async () => {
  const saveSharedSection = centerFolderApi.saveSharedSection;
  const acceptSharedSectionReplacement = centerFolderApi.acceptSharedSectionReplacement;
  assert.equal(typeof saveSharedSection, "function");
  assert.equal(typeof acceptSharedSectionReplacement, "function");
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const saved = await saveSharedSection({
      filesystem,
      document: sharedWarningDocument(SHARED_INSTANCE_TEXT),
      instanceId: "pattern-warning",
      sharedId: "password-warning",
    });
    const filePath = join(root, "sections", "password-warning.json");
    const record = JSON.parse(await readFile(filePath, "utf8"));
    await writeFile(filePath, `${JSON.stringify(replaceSharedRecordText(record, SHARED_INSTANCE_TEXT, NEWER_SHARED_INSTANCE_TEXT), null, 2)}\n`);
    const bytes = await readFile(filePath);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const before = structuredClone(saved.document);
    const accepted = await acceptSharedSectionReplacement({
      filesystem,
      document: saved.document,
      instanceId: "pattern-warning",
    });
    assert.equal(accepted.ok, true);
    assert.deepEqual(saved.document, before);
    const attrs = sharedPatternAttrs(accepted.document);
    assert.equal(attrs.message, NEWER_SHARED_INSTANCE_TEXT);
    assert.equal(attrs.patternData.body, NEWER_SHARED_INSTANCE_TEXT);
    assert.equal(attrs.provenance.mode, "copy-on-insert");
    assert.equal(attrs.provenance.insertion_origin, "writer-section-gallery");
    assert.equal(attrs.provenance.sharedSectionId, "password-warning");
    assert.equal(attrs.provenance.sharedSourceHash, hash);
    assert.notEqual(attrs.provenance.sharedSourceHash, sharedPatternAttrs(before).provenance.sharedSourceHash);
    assert.equal(accepted.document.content[0].content[0].text, "Keep this paragraph.");
    assert.equal(attrs.patternType, "warning");
  });
});

test("shared section: publish after a shared-record change emits the previous instance text", async () => {
  await withPublishDirs(async (center, out) => {
    const previous = SHARED_INSTANCE_TEXT;
    await writeFile(join(center, "articles", "reset-password.json"), publishReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      document: sharedWarningDocument(previous, {
        sharedSectionId: "password-warning",
        sharedSourceHash: "stale-hash-not-the-file",
      }),
      publishable: true,
    }));
    await mkdir(join(center, "sections"), { recursive: true });
    await writeFile(join(center, "sections", "password-warning.json"), `${JSON.stringify({
      id: "password-warning",
      patternType: "warning",
      message: NEWER_SHARED_PAGE_TEXT,
      patternData: { body: NEWER_SHARED_PAGE_TEXT },
      updatePolicy: { mode: "copy-on-insert", propagation: "never-automatic" },
    }, null, 2)}\n`);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
    ]));
    const report = runPublishCenter(center, out);
    const article = await readFile(join(out, "help/reset-password/index.html"), "utf8");
    const published = await publicText(out);
    const publisher = await readFile(resolve("scripts/publish-center.mjs"), "utf8");
    assert.deepEqual(report.published.map((row) => row.id), ["reset-password"]);
    assert.match(article, /Copy the current password first\./);
    assert.equal(published.includes(NEWER_SHARED_PAGE_TEXT), false);
    assert.equal(publisher.includes("sections/"), false);
    assert.equal(publisher.includes("fetch("), false);
  });
});

test("shared section: a missing shared record still publishes the instance text", async () => {
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "articles", "reset-password.json"), publishReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      document: sharedWarningDocument(MISSING_SHARED_LOCAL_TEXT, {
        sharedSectionId: "missing-warning",
        sharedSourceHash: "missing-file-hash",
      }),
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password", "Account"),
    ]));
    const report = runPublishCenter(center, out);
    const published = await publicText(out);
    assert.deepEqual(report.published.map((row) => row.id), ["reset-password"]);
    assert.equal(published.includes(MISSING_SHARED_LOCAL_TEXT), true);
    assert.equal((await listRelativeFiles(center)).some((file) => file.replaceAll("\\", "/").startsWith("sections/")), false);
  });
});

test("shared section: a definition update policy other than copy-on-insert and never-automatic is rejected", () => {
  const current = patternDefinition("quick-answer");
  assert.equal(validateMacroDefinition(current).some((error) => error.path === "updatePolicy"), false);
  for (const updatePolicy of [
    { mode: "live-link", propagation: "automatic" },
    { mode: "copy-on-insert", propagation: "automatic" },
    { mode: "copy-on-insert", propagation: "on-publish" },
    { mode: "automatic", propagation: "never-automatic" },
    { mode: "copy-on-insert" },
    {},
  ]) {
    const errors = validateMacroDefinition({ ...current, updatePolicy });
    assert.equal(
      errors.some((error) => error.path === "updatePolicy"),
      true,
      `update policy ${JSON.stringify(updatePolicy)} must stay rejected`,
    );
  }
});

test("Center folder: omitted notes match empty browser notes, and publishable is part of the fingerprint", async () => {
  await withCenterFixture(async (root) => {
    const id = "reset-password";
    await writeFile(join(root, "articles", `${id}.json`), centerReviewJSON({
      id,
      title: "Reset your password",
      body: "Same body.",
    }));
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow(id, "/help/reset-password"),
    ]));
    const document = centerParagraph("Same body.");
    const opened = await openCenterFolder({
      filesystem: createNodeCenterFilesystem(root),
      imageStore: emptyImageStore,
      browserCopies: {
        [id]: {
          id,
          title: "Reset your password",
          document,
          notes: { comments: [], activity: [] },
          publishable: false,
        },
      },
    });
    assert.equal(opened.articles[0].needsConfirm, false);

    await writeFile(join(root, "articles", `${id}.json`), publishReviewJSON({
      id,
      title: "Reset your password",
      body: "Same body.",
      publishable: true,
    }));
    const marked = await openCenterFolder({
      filesystem: createNodeCenterFilesystem(root),
      imageStore: emptyImageStore,
      browserCopies: {
        [id]: {
          id,
          title: "Reset your password",
          document,
          notes: { comments: [], activity: [] },
          publishable: false,
        },
      },
    });
    assert.equal(marked.articles[0].needsConfirm, true);
  });
});

test("Center folder: an unreadable catalog is not replaced, and a missing catalog with a known row hash is refused", async () => {
  await withCenterFixture(async (root) => {
    const id = "reset-password";
    const reviewPath = join(root, "articles", `${id}.json`);
    await writeFile(reviewPath, centerReviewJSON({ id, title: "Reset your password", body: "Keep this body." }));
    await writeFile(join(root, "catalog.json"), "{");
    const beforeReview = await readFile(reviewPath);
    const beforeCatalog = await readFile(join(root, "catalog.json"));
    const unreadable = await saveCenterArticle({
      filesystem: createNodeCenterFilesystem(root),
      id,
      title: "Reset your password",
      document: centerParagraph("Replacement body."),
      expectedReviewHash: "",
      expectedCatalogRowHash: "",
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(unreadable.ok, false);
    assert.equal(unreadable.wrote, false);
    assert.match(unreadable.error, /catalog\.json/);
    assert.deepEqual(await readFile(reviewPath), beforeReview);
    assert.deepEqual(await readFile(join(root, "catalog.json")), beforeCatalog);

    await rm(join(root, "catalog.json"));
    const missing = await saveCenterArticle({
      filesystem: createNodeCenterFilesystem(root),
      id,
      title: "Reset your password",
      document: centerParagraph("Replacement body."),
      expectedReviewHash: "",
      expectedCatalogRowHash: "known-row",
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.wrote, false);
    assert.match(missing.error, /no catalog\.json/);
    assert.equal(await readFile(reviewPath, "utf8"), beforeReview.toString("utf8"));
  });
});

test("Add to center: a review file with no catalog row can be finished", async () => {
  await withCenterFixture(async (root) => {
    const id = "reset-password";
    await writeFile(join(root, "articles", `${id}.json`), centerReviewJSON({
      id,
      title: "Old title",
      body: "Interrupted body.",
    }));
    await writeFile(join(root, "catalog.json"), centerCatalogJSON([
      centerRow("other-article", "/help/other", "Billing"),
    ]));
    const filesystem = createNodeCenterFilesystem(root);
    const added = await addScratchDraftToCenter({
      filesystem,
      imageStore: emptyImageStore,
      scratchId: "draft-scratch",
      id,
      path: "/help/reset-password",
      category: "Account",
      title: "Reset your password",
      document: centerParagraph("Recovered body."),
      now: "2026-12-07T18:00:00.000Z",
    });
    assert.equal(added.ok, true);
    assert.equal(added.wrote, true);
    assert.equal(added.openId, id);
    const review = JSON.parse(await readFile(join(root, "articles", `${id}.json`), "utf8"));
    assert.equal(centerDocumentText(review.document.value), "Recovered body.");
    const catalog = JSON.parse(await readFile(join(root, "catalog.json"), "utf8"));
    assert.deepEqual(catalog.articles.map((row) => row.id), ["other-article", id]);
  });
});

test("Publish refuses to delete the center folder when the public directory overlaps it", async () => {
  const center = await mkdtemp(join(tmpdir(), "minimus-folio-center-"));
  try {
    await mkdir(join(center, "articles"), { recursive: true });
    const reviewPath = join(center, "articles", "reset-password.json");
    const catalogPath = join(center, "catalog.json");
    await writeFile(reviewPath, publishReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      body: "Keep this article.",
      publishable: true,
    }));
    await writeFile(catalogPath, centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password"),
    ]));
    const beforeReview = await readFile(reviewPath);
    const beforeCatalog = await readFile(catalogPath);
    const nested = join(center, "public");
    await mkdir(nested);
    for (const out of [center, nested]) {
      const result = spawnSync(process.execPath, [
        resolve("scripts/publish-center.mjs"),
        "--center",
        center,
        "--out",
        out,
      ], { encoding: "utf8" });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /separate from the center folder/u);
      assert.deepEqual(await readFile(reviewPath), beforeReview);
      assert.deepEqual(await readFile(catalogPath), beforeCatalog);
    }
  } finally {
    await rm(center, { recursive: true, force: true });
  }
});

test("Publish skips a symlinked image sidecar and a hash that does not match the bytes", async () => {
  const secret = Buffer.from("not-a-center-image");
  const hash = createHash("sha256").update(secret).digest("hex");
  const outside = await mkdtemp(join(tmpdir(), "minimus-folio-secret-"));
  await withPublishDirs(async (center, out) => {
    const secretPath = join(outside, "secret.txt");
    await writeFile(secretPath, secret);
    await symlink(secretPath, join(center, "images", hash));
    const mismatched = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
    await writeFile(join(center, "images", mismatched), secret);
    await writeFile(join(center, "articles", "reset-password.json"), publishReviewJSON({
      id: "reset-password",
      title: "Reset your password",
      document: {
        type: "doc",
        content: [{
          type: "assetBlock",
          attrs: { contentHash: hash, alt: "Secret", title: "secret.png" },
        }, {
          type: "assetBlock",
          attrs: { contentHash: mismatched, alt: "Mismatch", title: "mismatch.png" },
        }],
      },
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("reset-password", "/help/reset-password"),
    ]));
    runPublishCenter(center, out);
    const published = await publicText(out);
    assert.equal(published.includes("not-a-center-image"), false);
    assert.equal(published.includes(`images/${hash}`), false);
    assert.equal(published.includes(`images/${mismatched}`), false);
    assert.equal((await listRelativeFiles(out)).some((file) => file.includes(hash) || file.includes(mismatched)), false);
  });
  await rm(outside, { recursive: true, force: true });
});

test("Publish keeps an article whose path collides with its category page, and renders underline", async () => {
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "articles", "account-home.json"), publishReviewJSON({
      id: "account-home",
      title: "Account home",
      document: {
        type: "doc",
        content: [{
          type: "paragraph",
          content: [{
            type: "text",
            text: "Underlined account note",
            marks: [{ type: "underline" }, { type: "link", attrs: { href: "file:///etc/passwd" } }],
          }, {
            type: "text",
            text: " and a web link",
            marks: [{ type: "link", attrs: { href: "https://example.com/reset" } }],
          }],
        }],
      },
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("account-home", "/categories/account", "Account"),
    ]));
    runPublishCenter(center, out);
    const article = await readFile(join(out, "categories/account/index.html"), "utf8");
    assert.match(article, /<u>Underlined account note<\/u>/);
    assert.equal(article.includes("file:"), false);
    assert.match(article, /href="https:\/\/example.com\/reset"/);
    const category = await readFile(join(out, "categories/account-2/index.html"), "utf8");
    assert.match(category, /Account home/);
    assert.doesNotMatch(category, /<u>Underlined account note<\/u>/);
  });
});

test("shared section: an unchanged shared record is not offered and cannot replace the instance", async () => {
  const saveSharedSection = centerFolderApi.saveSharedSection;
  const inspectSharedSection = centerFolderApi.inspectSharedSection;
  const acceptSharedSectionReplacement = centerFolderApi.acceptSharedSectionReplacement;
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const saved = await saveSharedSection({
      filesystem,
      document: sharedWarningDocument(SHARED_INSTANCE_TEXT),
      instanceId: "pattern-warning",
      sharedId: "password-warning",
    });
    const local = structuredClone(saved.document);
    local.content.find((node) => node.type === "patternBlock").attrs.message = "Local edit stays.";
    const before = structuredClone(local);
    const inspected = await inspectSharedSection({
      filesystem,
      document: local,
      instanceId: "pattern-warning",
    });
    assert.equal(inspected.offer, false);
    assert.deepEqual(local, before);
    const accepted = await acceptSharedSectionReplacement({
      filesystem,
      document: local,
      instanceId: "pattern-warning",
    });
    assert.equal(accepted.ok, false);
    assert.equal(local.content.find((node) => node.type === "patternBlock").attrs.message, "Local edit stays.");
  });
});

test("Intake keeps a draft profile and category, and explanation stays off the task checks", async () => {
  assert.deepEqual(intakeIdentity("explanation"), { profile: "reference", job: "explanation" });
  assert.deepEqual(intakeIdentity("tutorial"), { profile: "product", job: "lesson" });
  assert.deepEqual(intakeIdentity("how-to"), { profile: "product", job: "how-to" });
  assert.deepEqual(intakeIdentity("reference"), { profile: "reference", job: "reference" });
  assert.deepEqual(intakeIdentity("wizard"), { profile: "product", job: "" });
  assert.deepEqual(intakeIdentity("product", "limits"), { profile: "product", job: "limits" });
  assert.deepEqual(intakeIdentity("troubleshooting"), {
    profile: "support", job: "troubleshooting", confidence: "work-in-progress",
  });
  const explained = compileArticleHealth({
    articlePackage: compileArticlePackage({
      documentId: "scratch",
      title: "Cash and accrual",
      editorJSON: {
        type: "doc",
        content: [heading("The difference"), paragraph("Cash records money when it moves.")],
      },
    }),
    previewState: { state: "current" },
    draftState: { review_status: "draft", has_unsaved_changes: false, storage_available: true, prototype_version: "test" },
    profile: intakeIdentity("explanation").profile,
  });
  assert.equal(explained.coverage.find((check) => check.check_id === "question-headings").verdict, "unknown");
  assert.equal(explained.coverage.find((check) => check.check_id === "question-headings").reason, "This check runs on a task article.");
  assert.equal(explained.coverage.find((check) => check.check_id === "reference_facts_empty").verdict, "pass");

  const root = await mkdtemp(join(tmpdir(), "folio-intake-identity-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    const config = join(root, "config.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(inboxDir, "forecast"), { recursive: true });
    await mkdir(join(inboxDir, "statements"), { recursive: true });
    await mkdir(join(inboxDir, "files"), { recursive: true });
    await mkdir(join(inboxDir, "getting-started"), { recursive: true });
    await mkdir(join(inboxDir, "limits"), { recursive: true });
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    const draft = (profile, category, extra = "") => `---
title: "A private draft"
profile: ${profile}
category: ${category}
${extra}---

Cash records money when it moves.
`;
    await writeFile(join(inboxDir, "forecast", "cash-and-accrual.md"), draft("explanation", "Forecast"));
    await writeFile(join(inboxDir, "statements", "three-statements.md"), draft("reference", "Statements"));
    await writeFile(join(inboxDir, "files", "save-and-export.md"), draft("how-to", "Files"));
    await writeFile(join(inboxDir, "getting-started", "index.md"), draft("tutorial", "Getting started"));
    await writeFile(join(inboxDir, "limits", "what-money-leaves-out.md"), draft("product", "Limits", "job: limits\n"));
    await writeFile(join(inboxDir, "forecast", "mystery.md"), draft("wizard", "Forecast"));
    await writeFile(join(inboxDir, "forecast", "common-questions.md"), draft("faq", "Forecast"));
    await writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "site", category: "Money", pathPrefix: "/help",
    }));
    const call = () => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", config], { encoding: "utf8" });
    const first = call();
    assert.equal(first.status, 0, first.stderr);
    const saved = async (id) => JSON.parse(await readFile(join(center, "articles", `${id}.json`), "utf8"));
    const catalog = () => readFile(join(center, "catalog.json"), "utf8").then((text) => JSON.parse(text));
    const row = async (id) => (await catalog()).articles.find((item) => item.id === id);
    const explanation = await saved("inbox-forecast-cash-and-accrual");
    assert.equal(explanation.profile, "reference");
    assert.equal(explanation.confidence, undefined);
    assert.equal((await row("inbox-forecast-cash-and-accrual")).job, "explanation");
    assert.equal((await row("inbox-forecast-cash-and-accrual")).category, "Forecast");
    assert.equal((await saved("inbox-statements-three-statements")).profile, "reference");
    assert.equal((await row("inbox-statements-three-statements")).job, "reference");
    assert.equal((await row("inbox-statements-three-statements")).category, "Statements");
    assert.equal((await saved("inbox-files-save-and-export")).profile, "product");
    assert.equal((await row("inbox-files-save-and-export")).job, "how-to");
    assert.equal((await row("inbox-files-save-and-export")).category, "Files");
    assert.equal((await row("inbox-getting-started")).path, "/help/getting-started");
    assert.equal((await row("inbox-getting-started")).job, "lesson");
    assert.equal((await row("inbox-getting-started")).category, "Getting started");
    assert.equal((await saved("inbox-limits-what-money-leaves-out")).profile, "product");
    assert.equal((await row("inbox-limits-what-money-leaves-out")).job, "limits");
    assert.equal((await saved("inbox-forecast-mystery")).profile, "product");
    assert.equal(Object.hasOwn(await row("inbox-forecast-mystery"), "job"), false);
    assert.equal((await row("inbox-forecast-common-questions")).job, "faq");
    assert.equal((await catalog()).articles.every((item) => item.category !== "Money"), true);
    const again = JSON.parse(call().stdout);
    assert.equal(again.intake.articles.every((item) => item.status === "unchanged"), true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Publish copies locale, description, canonical, sitemap, and robots, including when the base repeats a path", async () => {
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "articles", "cash.json"), publishReviewJSON({
      id: "cash",
      title: "Cash and accrual",
      publishable: true,
      document: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Cash records money when it moves." }] },
          { type: "paragraph", content: [
            { type: "text", text: "Save the file", marks: [{ type: "link", attrs: { href: "/help/save" } }] },
            { type: "text", text: " and " },
            { type: "text", text: "Missing page", marks: [{ type: "link", attrs: { href: "/help/missing" } }] },
          ] },
        ],
      },
    }));
    await writeFile(join(center, "articles", "save.json"), publishReviewJSON({
      id: "save",
      title: "Save the file",
      body: "Save writes a forecast file.",
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      title: "Money Help",
      locale: "fr",
      description: "Forecast help for a small team.",
      categoryDescriptions: { Forecast: "How a forecast is organized." },
      articles: [
        centerRow("cash", "/help/cash", "Forecast"),
        centerRow("save", "/help/save", "Forecast"),
      ],
    }));
    const report = runPublishCenter(center, out, ["--base", "/docs/"]);
    const article = await readFile(join(out, "help/cash/index.html"), "utf8");
    const home = await readFile(join(out, "index.html"), "utf8");
    const category = await readFile(join(out, "categories/forecast/index.html"), "utf8");
    const sitemap = await readFile(join(out, "sitemap.xml"), "utf8");
    const robots = await readFile(join(out, "robots.txt"), "utf8");
    assert.equal(report.published[0].href, "/docs/help/cash");
    assert.match(article, /<html lang="fr">/);
    assert.match(article, /<meta name="description" content="Cash records money when it moves\.">/);
    assert.match(article, /<link rel="canonical" href="\/docs\/help\/cash">/);
    assert.match(article, /href="\/docs\/help\/save"/);
    assert.match(article, /<meta property="og:title" content="Cash and accrual · Money Help">/);
    assert.match(article, /<meta property="og:description" content="Cash records money when it moves\.">/);
    assert.doesNotMatch(article, /og:image|https?:\/\//);
    assert.match(article, /connect-src 'none'/);
    assert.match(home, /<meta name="description" content="Forecast help for a small team\.">/);
    assert.match(home, /<link rel="canonical" href="\/docs\/">/);
    assert.match(category, /<meta name="description" content="How a forecast is organized\.">/);
    assert.match(sitemap, /<loc>\/docs\/help\/cash<\/loc>/);
    assert.match(sitemap, /<loc>\/docs\/categories\/forecast<\/loc>/);
    assert.equal(robots, "User-agent: *\nAllow: /\n\nSitemap: /docs/sitemap.xml\n");

    const root = runPublishCenter(center, out, ["--base", "/"]);
    const rootPage = await readFile(join(out, "help/cash/index.html"), "utf8");
    const rootSitemap = await readFile(join(out, "sitemap.xml"), "utf8");
    assert.equal(root.published[0].href, "/help/cash");
    assert.match(rootPage, /<link rel="canonical" href="\/help\/cash">/);
    assert.match(rootPage, /href="\/help\/save"/);
    assert.match(rootSitemap, /<loc>\/help\/cash<\/loc>/);
    assert.doesNotMatch(rootSitemap, /\/help\/help\//);

    const repeated = runPublishCenter(center, out, ["--base", "/help/"]);
    const kept = await readFile(join(out, "cash/index.html"), "utf8");
    const helpSitemap = await readFile(join(out, "sitemap.xml"), "utf8");
    const listed = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    assert.equal(repeated.base, "/help/");
    assert.equal(repeated.published[0].href, "/help/cash");
    assert.equal(repeated.published[0].file, "cash/index.html");
    assert.equal(repeated.published[1].href, "/help/save");
    assert.deepEqual(repeated.linkWarnings, [{
      source: { id: "cash", path: "/help/cash", title: "Cash and accrual" },
      linkText: "Missing page",
      destination: "/help/missing",
      reason: "target is missing from the published site",
    }]);
    assert.match(kept, /href="\/help\/save"/);
    assert.match(kept, /href="\/help\/categories\/forecast"/);
    assert.match(kept, /<link rel="canonical" href="\/help\/cash">/);
    assert.doesNotMatch(kept, /\/help\/help\//);
    assert.match(helpSitemap, /<loc>\/help\/cash<\/loc>/);
    assert.match(helpSitemap, /<loc>\/help\/save<\/loc>/);
    assert.match(helpSitemap, /<loc>\/help\/categories\/forecast<\/loc>/);
    assert.doesNotMatch(helpSitemap, /\/help\/help\//);
    assert.deepEqual(listed.articles.map((item) => item.url), ["/help/cash", "/help/save"]);
  });
});

const sitemapRows = (xml) => [...xml.matchAll(/<url>([\s\S]*?)<\/url>/gu)].map(([, body]) => ({
  loc: body.match(/<loc>([^<]*)<\/loc>/u)?.[1] || "",
  lastmod: body.match(/<lastmod>([^<]*)<\/lastmod>/u)?.[1] || "",
}));

test("Publish sitemap lastmod matches the published article and omits an empty date", async () => {
  await withPublishDirs(async (center, out) => {
    await writeFile(join(center, "articles", "cash.json"), publishReviewJSON({
      id: "cash", title: "Cash and accrual", body: "Cash records money when it moves.", publishable: true,
    }));
    await writeFile(join(center, "articles", "save.json"), publishReviewJSON({
      id: "save", title: "Save the file", body: "Save writes a forecast file.", publishable: true,
    }));
    await writeFile(join(center, "articles", "tax.json"), publishReviewJSON({
      id: "tax", title: "Tax notes", body: "Tax is recorded with the invoice.", publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      version: 1,
      articles: [
        centerRow("cash", "/help/cash", "Forecast", "2026-12-01T00:00:00.000Z"),
        centerRow("save", "/help/save", "Forecast", "2026-12-08T12:30:00.000Z"),
        centerRow("tax", "/help/tax", "Tax", ""),
      ],
    }));
    runPublishCenter(center, out, ["--base", "/docs/"]);
    const listed = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    const rows = sitemapRows(await readFile(join(out, "sitemap.xml"), "utf8"));
    const byLoc = Object.fromEntries(rows.map((row) => [row.loc, row.lastmod]));
    assert.equal(listed.articles.find((item) => item.id === "cash").updated, "2026-12-01T00:00:00.000Z");
    assert.equal(listed.articles.find((item) => item.id === "save").updated, "2026-12-08T12:30:00.000Z");
    assert.equal(listed.articles.find((item) => item.id === "tax").updated, "");
    assert.equal(byLoc["/docs/help/cash"], listed.articles.find((item) => item.id === "cash").updated);
    assert.equal(byLoc["/docs/help/save"], listed.articles.find((item) => item.id === "save").updated);
    assert.equal(byLoc["/docs/help/tax"], "");
    assert.equal(byLoc["/docs/categories/forecast"], "2026-12-08T12:30:00.000Z");
    assert.equal(byLoc["/docs/categories/tax"], "");
    assert.equal(byLoc["/docs/"], "2026-12-08T12:30:00.000Z");
    assert.match(await readFile(join(out, "help/cash/index.html"), "utf8"), /datetime="2026-12-01T00:00:00.000Z"/);
    assert.doesNotMatch(await readFile(join(out, "help/tax/index.html"), "utf8"), /<time datetime=/);
    assert.doesNotMatch(await readFile(join(out, "sitemap.xml"), "utf8"), /<loc>\/docs\/help\/tax<\/loc><lastmod>/);

    await writeFile(join(center, "catalog.json"), JSON.stringify({
      version: 1,
      articles: [
        centerRow("cash", "/help/cash", "Forecast", "not-a-date"),
        centerRow("save", "/help/save", "Forecast", ""),
        centerRow("tax", "/help/tax", "Tax", "also-invalid"),
      ],
    }));
    runPublishCenter(center, out, ["--base", "/docs/"]);
    const undated = sitemapRows(await readFile(join(out, "sitemap.xml"), "utf8"));
    assert.equal(undated.every((row) => row.lastmod === ""), true);
    assert.doesNotMatch(await readFile(join(out, "sitemap.xml"), "utf8"), /<lastmod>/);
    const undatedList = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    assert.equal(undatedList.articles.every((item) => item.updated === ""), true);
  });
});

const writeForecastHelp = async (center, paths) => {
  for (const id of Object.keys(paths)) {
    await writeFile(join(center, "articles", `${id}.json`), publishReviewJSON({
      id, title: `About ${id}`, body: `This page explains ${id}.`, publishable: true,
    }));
  }
  await writeFile(join(center, "catalog.json"), centerCatalogJSON(
    Object.entries(paths).map(([id, path]) => centerRow(id, path, "Forecast")),
  ));
};

test("Published pages are written where their links point for any base", async () => {
  await withPublishDirs(async (center, out) => {
    await writeForecastHelp(center, { cash: "/help/cash", save: "/help/files/save", tax: "/tax" });
    for (const base of ["/", "/docs/", "/help/", "/categories/"]) {
      runPublishCenter(center, out, ["--base", base]);
      const files = await publicFiles(out);
      const pages = files.filter((file) => file.endsWith("index.html"));
      const linked = new Set();
      for (const page of pages) {
        const html = await readFile(join(out, page), "utf8");
        for (const [, href] of html.matchAll(/\shref="([^"]+)"/gu)) linked.add(href);
      }
      const sitemap = await readFile(join(out, "sitemap.xml"), "utf8");
      for (const [, href] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/gu)) linked.add(href);
      const reached = new Set();
      for (const href of linked) {
        assert.ok(href.startsWith(base), `${href} is outside ${base}`);
        const file = `${href.slice(base.length).replace(/\/?$/u, "/")}index.html`.replace(/^\//u, "");
        assert.ok(pages.includes(file), `${href} points to ${file}, which was not published at ${base}`);
        reached.add(file);
      }
      assert.deepEqual([...reached].sort(), [...pages].sort(), `every page is linked at ${base}`);
      assert.match(await readFile(join(out, "robots.txt"), "utf8"), new RegExp(`Sitemap: ${base}sitemap\\.xml`));
    }
  });
});

test("Publish refuses two pages at one address and keeps the current site", async () => {
  await withPublishDirs(async (center, out) => {
    await writeForecastHelp(center, { cash: "/help/cash", save: "/help/save" });
    runPublishCenter(center, out, ["--base", "/help/"]);
    const before = await listRelativeFiles(out);

    await writeForecastHelp(center, { start: "/help", save: "/help/save" });
    const home = await publishCenter({ center, out, base: "/help/" });
    assert.deepEqual(home.blockers, [
      { id: "start", path: "/help", reason: "address is the help center home page" },
    ]);

    await writeForecastHelp(center, { cash: "/help/cash", money: "/cash", save: "/help/save" });
    const shared = await publishCenter({ center, out, base: "/help/" });
    assert.deepEqual(shared.blockers, [
      { id: "cash", path: "/help/cash", reason: "address is used by another article" },
      { id: "money", path: "/cash", reason: "address is used by another article" },
    ]);
    assert.deepEqual(await listRelativeFiles(out), before);
    assert.deepEqual((await publishCenter({ center, out, base: "/" })).blockers, []);

    // A category moves aside for an article, as it does without a repeated base.
    await writeForecastHelp(center, { cash: "/help/cash", own: "/help/categories/forecast" });
    const category = await publishCenter({ center, out, base: "/help/" });
    assert.deepEqual(category.blockers, []);
    assert.match(await readFile(join(out, "categories/forecast/index.html"), "utf8"), /<h1>About own<\/h1>/);
    assert.match(await readFile(join(out, "categories/forecast-2/index.html"), "utf8"), /<h1>Forecast<\/h1>/);
  });
});

test("Moving a help center to the base its paths start with keeps approvals and can be rolled back", async () => {
  await withPublishDirs(async (center, out) => {
    await writeForecastHelp(center, { cash: "/help/cash", save: "/help/save" });
    for (const id of ["cash", "save"]) await approveCenterArticle({ center, id });
    const policy = { center, out, requireApproval: true, blockOnWarnings: true };
    assert.deepEqual((await publishCenter({ ...policy, base: "/" })).blockers, []);
    const before = await publicFiles(out);
    assert.ok(before.includes("help/cash/index.html"));

    const moved = await publishCenter({ ...policy, base: "/help/" });
    assert.deepEqual(moved.blockers, []);
    assert.deepEqual(moved.changes.files.removed.toSorted(), ["help/cash/index.html", "help/save/index.html"]);
    const after = await publicFiles(out);
    assert.ok(after.includes("cash/index.html") && after.includes("save/index.html"));
    assert.equal(after.some((file) => file.startsWith("help/")), false);

    assert.equal(spawnRollback(out).status, 0);
    assert.deepEqual(await publicFiles(out), before);
  });
});

test("Publish leaves out a support article whose confidence is still work in progress", async () => {
  await withPublishDirs(async (center, out) => {
    const reviewPath = join(center, "articles", "funding-needed.json");
    const review = (confidence) => `${JSON.stringify({
      schema_version: "minimus-folio-local-review.v1",
      article: { title: "Funding needed", local_document_id: "funding-needed" },
      document: {
        format: "tiptap-json",
        value: supportDocument({
          issue: "The forecast asks for funding.",
          resolution: "Add cash in an earlier month.",
        }),
      },
      profile: "support",
      confidence,
      publishable: true,
    }, null, 2)}\n`;
    await writeFile(reviewPath, review("work-in-progress"));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("funding-needed", "/help/troubleshooting/funding-needed", "Limits"),
    ]));
    const blocked = runPublishCenter(center, out);
    assert.equal(blocked.published.length, 0);
    assert.equal(blocked.skipped[0].reason, "support confidence is not validated");
    assert.equal(await readFile(join(out, "help/troubleshooting/funding-needed/index.html"), "utf8").catch((error) => error.code), "ENOENT");
    const approve = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", "funding-needed",
    ], { encoding: "utf8" });
    assert.equal(approve.status, 1);
    assert.match(approve.stderr, /work-in-progress/);
    assert.match(await readFile(reviewPath, "utf8"), /"publishable": true/);

    await writeFile(reviewPath, review("validated"));
    const published = runPublishCenter(center, out);
    assert.deepEqual(published.published.map((item) => item.id), ["funding-needed"]);
    assert.match(await readFile(join(out, "help/troubleshooting/funding-needed/index.html"), "utf8"), /Add cash in an earlier month/);
  });
});

test("A shared release fact updates every named article and intake does not copy the generated note", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-shared-fact-"));
  try {
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    const source = join(temporary, "release-notes.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inbox);
    const article = (id, title, body) => `${JSON.stringify({
      article: { local_document_id: id, title },
      document: { value: { type: "doc", content: [paragraph(body)] } },
      notes: { comments: [], activity: [] },
      publishable: false,
    }, null, 2)}\n`;
    await writeFile(join(center, "articles", "save-and-export.json"), article(
      "save-and-export", "Save and export", "Save the forecast file.",
    ));
    await writeFile(join(center, "articles", "add-subscription.json"), article(
      "add-subscription", "Add subscription revenue", "Add a subscription line.",
    ));
    await writeFile(join(center, "articles", "read-a-cell.json"), article(
      "read-a-cell", "Read a cell", "Show the math for one cell.",
    ));
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      version: 1,
      articles: [
        centerRow("save-and-export", "/help/files/save-and-export", "Files"),
        centerRow("add-subscription", "/help/forecast/add-subscription-revenue", "Forecast"),
        centerRow("read-a-cell", "/help/forecast/read-a-cell", "Forecast"),
      ],
    }, null, 2) + "\n");
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const change = "Subscription revenue is recognized when the invoice is recorded.";
    await writeFile(source, JSON.stringify({
      version: "1.4.0",
      summary: "A private test release.",
      changes: ["The revenue rule is stated once."],
      facts: [{ id: "revenue-rule", change, articles: ["save-and-export"] }],
    }));
    const refusedEarly = call("generate-release", config, source);
    assert.equal(refusedEarly.status, 1);
    assert.match(refusedEarly.stderr, /at least two articles/);
    assert.doesNotMatch(await readFile(join(center, "articles", "save-and-export.json"), "utf8"), /What changed in 1\.4\.0/);

    await writeFile(source, JSON.stringify({
      version: "1.4.0",
      summary: "A private test release.",
      changes: ["The revenue rule is stated once."],
      facts: [{ id: "revenue-rule", change, articles: ["save-and-export", "add-subscription"] }],
      articles: [{ title: "Private test release note", profile: "product", summary: "This note already exists as a draft." }],
    }));
    const created = call("generate-release", config, source);
    assert.equal(created.status, 0, created.stderr);
    const report = JSON.parse(created.stdout);
    assert.deepEqual(report.updates.map((item) => item.action), ["updated", "updated"]);
    assert.deepEqual(report.updates.map((item) => item.fact), ["revenue-rule", "revenue-rule"]);
    const save = JSON.parse(await readFile(join(center, "articles", "save-and-export.json"), "utf8"));
    const subscription = JSON.parse(await readFile(join(center, "articles", "add-subscription.json"), "utf8"));
    assert.match(JSON.stringify(save.document), /Save the forecast file/);
    assert.match(JSON.stringify(save.document), new RegExp(change));
    assert.match(JSON.stringify(subscription.document), /Add a subscription line/);
    assert.match(JSON.stringify(subscription.document), new RegExp(change));
    assert.deepEqual(save.release_notice.facts["revenue-rule"].articles, ["add-subscription", "save-and-export"]);
    assert.deepEqual(subscription.release_notice.facts["revenue-rule"].articles, ["add-subscription", "save-and-export"]);
    const again = JSON.parse(call("generate-release", config, source).stdout);
    assert.deepEqual(again.updates.map((item) => item.action), ["unchanged", "unchanged"]);

    const intake = call("intake", config);
    assert.equal(intake.status, 0, intake.stderr);
    const intakeReport = JSON.parse(intake.stdout);
    assert.deepEqual(intakeReport.intake.articles, [{
      file: "release-notes-1.4.0.md",
      status: "skipped",
      reason: "The release command already created this note.",
    }]);
    assert.equal(await readFile(join(center, "articles", "inbox-release-notes-1-4-0.json"), "utf8").catch((error) => error.code), "ENOENT");
    assert.equal((await readFile(join(center, "articles", "release-1-4-0-private-test-release-note.json"), "utf8")).includes("This note already exists as a draft."), true);

    const beforeSave = await readFile(join(center, "articles", "save-and-export.json"), "utf8");
    const beforeSubscription = await readFile(join(center, "articles", "add-subscription.json"), "utf8");
    await writeFile(source, JSON.stringify({
      version: "1.5.0",
      summary: "A later private test release.",
      changes: ["The revenue rule changed again."],
      facts: [{
        id: "revenue-rule",
        change: "Subscription revenue is recognized when cash arrives.",
        articles: ["save-and-export", "read-a-cell"],
      }],
    }));
    const partial = call("generate-release", config, source);
    assert.equal(partial.status, 1);
    assert.match(partial.stderr, /add-subscription/);
    assert.equal(await readFile(join(center, "articles", "save-and-export.json"), "utf8"), beforeSave);
    assert.equal(await readFile(join(center, "articles", "add-subscription.json"), "utf8"), beforeSubscription);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("One inbox conflict does not block the other files", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-inbox-conflict-"));
  try {
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inbox);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
    const save = join(inbox, "save-and-export.md");
    const subscription = join(inbox, "add-subscription.md");
    await writeFile(save, "# Save and export\n\nSave the forecast file.\n");
    await writeFile(subscription, "# Add subscription revenue\n\nAdd a subscription line.\n");
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const first = call("intake", config);
    assert.equal(first.status, 0, first.stderr);
    const savePath = join(center, "articles", "inbox-save-and-export.json");
    const subscriptionPath = join(center, "articles", "inbox-add-subscription.json");
    const imported = JSON.parse(await readFile(savePath, "utf8"));
    imported.document.value.content.push(...centerParagraph("An edit made in the center.").content);
    const conflicted = JSON.stringify(imported, null, 2) + "\n";
    await writeFile(savePath, conflicted);
    const catalogBefore = await readFile(join(center, "catalog.json"), "utf8");
    const saveRow = JSON.parse(catalogBefore).articles.find((row) => row.id === "inbox-save-and-export");
    await writeFile(save, "# Save and export\n\nSave the forecast file.\n\nA competing inbox edit.\n");
    await writeFile(subscription, "# Add subscription revenue\n\nAdd a subscription line.\n\nName the billing period.\n");
    await writeFile(join(inbox, "read-a-cell.md"), "# Read a cell\n\nShow the math for one cell.\n");
    const second = call("intake", config);
    assert.equal(second.status, 1, second.stdout);
    const report = JSON.parse(second.stdout);
    assert.equal(report.status, "blocked");
    assert.equal(report.intake.applied, true);
    assert.deepEqual(report.intake.issues, [{
      file: "save-and-export.md",
      id: "inbox-save-and-export",
      reason: "The center article was edited after import. Use reconcile to compare the two copies and keep one.",
    }]);
    assert.deepEqual(report.intake.articles.map(({ file, status }) => ({ file, status })), [
      { file: "add-subscription.md", status: "updated" },
      { file: "read-a-cell.md", status: "added" },
    ]);
    assert.equal(await readFile(savePath, "utf8"), conflicted);
    assert.equal(JSON.parse(await readFile(join(center, "catalog.json"), "utf8")).articles
      .find((row) => row.id === "inbox-save-and-export").updated, saveRow.updated);
    assert.match(await readFile(subscriptionPath, "utf8"), /Name the billing period/);
    assert.match(await readFile(join(center, "articles", "inbox-read-a-cell.json"), "utf8"), /Show the math for one cell/);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("A facts-only release does not become a center article, and a refused follow-up leaves the named articles unchanged", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-facts-only-"));
  try {
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    const source = join(temporary, "release-notes.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inbox);
    const article = (id, title, body) => `${JSON.stringify({
      article: { local_document_id: id, title },
      document: { value: { type: "doc", content: [paragraph(body)] } },
      notes: { comments: [], activity: [] },
      publishable: false,
    }, null, 2)}\n`;
    await writeFile(join(center, "articles", "save-and-export.json"), article(
      "save-and-export", "Save and export", "Save the forecast file.",
    ));
    await writeFile(join(center, "articles", "add-subscription.json"), article(
      "add-subscription", "Add subscription revenue", "Add a subscription line.",
    ));
    await writeFile(join(center, "articles", "read-a-cell.json"), article(
      "read-a-cell", "Read a cell", "Show the math for one cell.",
    ));
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      version: 1,
      articles: [
        centerRow("save-and-export", "/help/files/save-and-export", "Files"),
        centerRow("add-subscription", "/help/forecast/add-subscription-revenue", "Forecast"),
        centerRow("read-a-cell", "/help/forecast/read-a-cell", "Forecast"),
      ],
    }, null, 2) + "\n");
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const change = "Subscription revenue is recognized when the invoice is recorded.";
    await writeFile(source, JSON.stringify({
      version: "1.4.0",
      summary: "A private facts-only release.",
      changes: ["The revenue rule is stated once."],
      facts: [{ id: "revenue-rule", change, articles: ["save-and-export", "add-subscription"] }],
    }));
    const created = call("generate-release", config, source);
    assert.equal(created.status, 0, created.stderr);
    const report = JSON.parse(created.stdout);
    assert.equal(report.file, "release-notes-1.4.0.md");
    assert.deepEqual(report.updates.map((item) => item.action), ["updated", "updated"]);
    assert.match(await readFile(join(inbox, "release-notes-1.4.0.md"), "utf8"), /facts-only/u);
    const beforeSave = await readFile(join(center, "articles", "save-and-export.json"), "utf8");
    const beforeSubscription = await readFile(join(center, "articles", "add-subscription.json"), "utf8");
    const beforeCell = await readFile(join(center, "articles", "read-a-cell.json"), "utf8");
    assert.match(beforeSave, new RegExp(change));
    assert.match(beforeSubscription, new RegExp(change));
    const intake = call("intake", config);
    assert.equal(intake.status, 0, intake.stderr);
    assert.deepEqual(JSON.parse(intake.stdout).intake.articles, [{
      file: "release-notes-1.4.0.md",
      status: "skipped",
      reason: "A facts-only release does not add this file as a center article.",
    }]);
    assert.equal(await readFile(join(center, "articles", "inbox-release-notes-1-4-0.json"), "utf8").catch((error) => error.code), "ENOENT");
    assert.equal(JSON.parse(await readFile(join(center, "catalog.json"), "utf8")).articles
      .some((row) => String(row.id).startsWith("release-") || String(row.id).startsWith("inbox-release-notes-")), false);

    await writeFile(source, JSON.stringify({
      version: "1.5.0",
      summary: "A later private facts-only release.",
      changes: ["The revenue rule changed again."],
      facts: [{
        id: "revenue-rule",
        change: "Subscription revenue is recognized when cash arrives.",
        articles: ["save-and-export", "read-a-cell"],
      }],
    }));
    const partial = call("generate-release", config, source);
    assert.equal(partial.status, 1);
    assert.match(partial.stderr, /add-subscription/);
    assert.match(await readFile(join(inbox, "release-notes-1.5.0.md"), "utf8"), /facts-only/u);
    assert.equal(await readFile(join(center, "articles", "save-and-export.json"), "utf8"), beforeSave);
    assert.equal(await readFile(join(center, "articles", "add-subscription.json"), "utf8"), beforeSubscription);
    assert.equal(await readFile(join(center, "articles", "read-a-cell.json"), "utf8"), beforeCell);
    const again = call("intake", config);
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(JSON.parse(again.stdout).intake.articles, [
      {
        file: "release-notes-1.4.0.md",
        status: "skipped",
        reason: "A facts-only release does not add this file as a center article.",
      },
      {
        file: "release-notes-1.5.0.md",
        status: "skipped",
        reason: "A facts-only release does not add this file as a center article.",
      },
    ]);
    assert.equal(await readFile(join(center, "articles", "inbox-release-notes-1-4-0.json"), "utf8").catch((error) => error.code), "ENOENT");
    assert.equal(await readFile(join(center, "articles", "inbox-release-notes-1-5-0.json"), "utf8").catch((error) => error.code), "ENOENT");
    assert.equal(await readFile(join(center, "articles", "save-and-export.json"), "utf8"), beforeSave);
    assert.equal(await readFile(join(center, "articles", "add-subscription.json"), "utf8"), beforeSubscription);
    assert.equal(await readFile(join(center, "articles", "read-a-cell.json"), "utf8"), beforeCell);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("An app workflow check names articles that miss a changed fact", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-app-workflow-"));
  try {
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    const workflow = join(temporary, "app-workflow.json");
    const source = join(temporary, "release-notes.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inbox);
    const limit = "A forecast horizon is at most 120 months.";
    const changed = "A forecast horizon is at most 60 months.";
    const step = "Save writes a forecast file you keep on disk.";
    const article = (id, title, body) => `${JSON.stringify({
      article: { local_document_id: id, title },
      document: { value: { type: "doc", content: [paragraph(body)] } },
      notes: { comments: [], activity: [] },
      publishable: false,
    }, null, 2)}\n`;
    await writeFile(join(center, "articles", "limits.json"), article("limits", "What the forecast leaves out", limit));
    await writeFile(join(center, "articles", "question-limits.json"), article(
      "question-limits", "Questions about limits", `The horizon sentence is ${limit}`,
    ));
    await writeFile(join(center, "articles", "save-and-export.json"), article("save-and-export", "Save and export", step));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("limits", "/help/limits/what-money-leaves-out", "Limits"),
      centerRow("question-limits", "/help/forecast/question-limits", "Forecast"),
      centerRow("save-and-export", "/help/files/save-and-export", "Files"),
    ]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { encoding: "utf8" });
    const writeWorkflow = (entries, extra = {}) => writeFile(workflow, JSON.stringify({ version: 1, ...extra, entries }));
    await writeWorkflow([
      { id: "horizon", kind: "limit", statement: "A forecast horizon is  at most 120 months.", articles: ["limits", "question-limits"] },
      { id: "save-forecast", kind: "step", statement: step, articles: ["save-and-export"] },
    ]);
    const current = call("check-workflow", config, workflow);
    assert.equal(current.status, 0, current.stderr);
    const currentReport = JSON.parse(current.stdout);
    assert.equal(currentReport.format, "minimus-folio-app-workflow.v1");
    assert.equal(currentReport.status, "complete");
    assert.deepEqual(currentReport.stale, []);
    assert.equal(currentReport.entries[0].statement, limit);

    await writeWorkflow([
      { id: "horizon", kind: "limit", statement: changed, articles: ["limits", "question-limits"] },
      { id: "save-forecast", kind: "step", statement: step, articles: ["save-and-export"] },
    ]);
    const limitsPath = join(center, "articles", "limits.json");
    const beforeLimits = await readFile(limitsPath, "utf8");
    const staleRun = call("check-workflow", config, workflow);
    assert.equal(staleRun.status, 1);
    const staleReport = JSON.parse(staleRun.stdout);
    assert.equal(staleReport.status, "stale");
    assert.deepEqual(staleReport.stale, [
      { id: "horizon", kind: "limit", articleId: "limits", reason: "The article does not state this fact.", similar: limit },
      {
        id: "horizon",
        kind: "limit",
        articleId: "question-limits",
        reason: "The article does not state this fact.",
        similar: `The horizon sentence is ${limit}`,
      },
    ]);
    assert.equal(staleReport.entries[1].articles[0].status, "current");
    assert.equal(await readFile(limitsPath, "utf8"), beforeLimits);
    assert.deepEqual(await readdir(inbox), []);

    const release = {
      version: "1.6.0",
      summary: "The horizon limit changed.",
      changes: ["The horizon sentence is stated on every named article."],
      facts: [{ id: "horizon", change: changed, articles: ["limits", "question-limits"] }],
    };
    await writeFile(source, JSON.stringify(release));
    const released = call("generate-release", config, source);
    assert.equal(released.status, 0, released.stderr);
    const contradicted = call("check-workflow", config, workflow);
    assert.equal(contradicted.status, 1);
    assert.deepEqual(JSON.parse(contradicted.stdout).stale.map((item) => item.similar), [limit, `The horizon sentence is ${limit}`]);
    await writeFile(source, JSON.stringify({ ...release, facts: [{ ...release.facts[0], replaces: [limit] }] }));
    const replaced = call("generate-release", config, source);
    assert.equal(replaced.status, 0, replaced.stderr);
    const after = call("check-workflow", config, workflow);
    assert.equal(after.status, 0, after.stderr);
    assert.equal(JSON.parse(after.stdout).status, "complete");
    assert.match(await readFile(limitsPath, "utf8"), /at most 60 months/);
    assert.doesNotMatch(JSON.stringify(JSON.parse(await readFile(limitsPath, "utf8")).document), /at most 120 months/);

    await writeWorkflow([{ id: "horizon", kind: "limit", statement: "Too short.", articles: ["limits"] }]);
    const shortSentence = call("check-workflow", config, workflow);
    assert.equal(shortSentence.status, 1);
    assert.match(shortSentence.stderr, /one full sentence/);
    await writeWorkflow([{ id: "horizon", kind: "screenshot", statement: changed, articles: ["limits"] }]);
    const screenshot = call("check-workflow", config, workflow);
    assert.equal(screenshot.status, 1);
    assert.match(screenshot.stderr, /step, a default, or a limit/);
    await writeFile(workflow, JSON.stringify({ version: 1, analytics: true, entries: [] }));
    const analytics = call("check-workflow", config, workflow);
    assert.equal(analytics.status, 1);
    assert.match(analytics.stderr, /steps, defaults, and limits/);
    await writeFile(workflow, JSON.stringify({
      version: 1,
      host: "local",
      entries: [{ id: "horizon", kind: "limit", statement: changed, articles: ["limits"] }],
    }));
    const host = call("check-workflow", config, workflow);
    assert.equal(host.status, 1);
    assert.match(host.stderr, /steps, defaults, and limits/);
    await writeWorkflow([{ id: "horizon", kind: "limit", statement: changed, articles: ["missing-article"] }]);
    const missing = call("check-workflow", config, workflow);
    assert.equal(missing.status, 1);
    assert.deepEqual(JSON.parse(missing.stdout).stale, [
      { id: "horizon", kind: "limit", articleId: "missing-article", reason: "No center article has this id." },
    ]);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("A stale app workflow fact becomes an unapproved draft", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-workflow-draft-"));
  const workspace = await mkdtemp(join(tmpdir(), "folio-workflow-draft-site-"));
  const out = join(workspace, "output");
  try {
    await mkdir(out);
    const center = join(temporary, "center");
    const inbox = join(temporary, "inbox");
    const config = join(temporary, "folio-local.json");
    const workflow = join(temporary, "app-workflow.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(inbox);
    const limit = "A forecast horizon is at most 120 months.";
    const changed = "A forecast horizon is at most 60 months.";
    const article = (id, title, body) => `${JSON.stringify({
      article: { local_document_id: id, title },
      document: { value: { type: "doc", content: [paragraph(body)] } },
      notes: { comments: [], activity: [] },
      publishable: true,
    }, null, 2)}\n`;
    const limitsPath = join(center, "articles", "limits.json");
    const questionsPath = join(center, "articles", "question-limits.json");
    await writeFile(limitsPath, article("limits", "What the forecast leaves out", limit));
    await writeFile(questionsPath, article("question-limits", "Questions about limits", `The horizon sentence is ${limit}`));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("limits", "/help/limits/what-money-leaves-out", "Limits"),
      centerRow("question-limits", "/help/forecast/question-limits", "Forecast"),
    ]));
    await writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "site", pathPrefix: "/help", category: "Limits",
    }));
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], {
      cwd: temporary,
      encoding: "utf8",
    });
    const approve = (id) => spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", id,
    ], { encoding: "utf8" });
    assert.equal(approve("limits").status, 0, approve("limits").stderr);
    assert.equal(approve("question-limits").status, 0, approve("question-limits").stderr);
    const published = runPublishCenter(center, out);
    assert.deepEqual(published.blockers, []);
    const beforePage = await readFile(join(out, "help/limits/what-money-leaves-out/index.html"), "utf8");
    assert.match(beforePage, /120 months/);
    assert.doesNotMatch(beforePage, /60 months/);
    const approvedLimits = JSON.parse(await readFile(limitsPath, "utf8")).approved_revision;

    const beforeDraft = await readFile(limitsPath, "utf8");
    await writeFile(workflow, JSON.stringify({
      version: 1,
      entries: [{ id: "horizon", kind: "limit", statement: changed, articles: ["missing-article", "limits"] }],
    }));
    const blocked = call("draft-workflow", config, workflow, "--version", "1.6.0");
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /missing-article/);
    assert.equal(await readFile(limitsPath, "utf8"), beforeDraft);

    await writeFile(workflow, JSON.stringify({
      version: 1,
      entries: [{ id: "horizon", kind: "limit", statement: changed, replaces: [limit], articles: ["limits", "question-limits"] }],
    }));
    const drafted = call("draft-workflow", config, workflow, "--version", "1.6.0");
    assert.equal(drafted.status, 0, drafted.stderr);
    const report = JSON.parse(drafted.stdout);
    assert.equal(report.status, "complete");
    assert.deepEqual(report.drafted, ["horizon"]);
    const limits = JSON.parse(await readFile(limitsPath, "utf8"));
    const questions = JSON.parse(await readFile(questionsPath, "utf8"));
    assert.match(JSON.stringify(limits.document), /60 months/);
    assert.match(JSON.stringify(questions.document), /60 months/);
    assert.doesNotMatch(JSON.stringify([limits.document, questions.document]), /120 months/);
    assert.equal(limits.approved_revision, approvedLimits);
    assert.equal(limits.publishable, true);
    const rows = await centerReviewQueue({
      articles: [{
        id: "limits",
        path: "/help/limits/what-money-leaves-out",
        title: limits.article.title,
        category: "Limits",
        document: limits.document.value,
        publishable: true,
        metadata: limits,
      }],
      slots: [],
      verifiedHashes: [],
    });
    assert.equal(rows[0].status, "stale");
    assert.equal(rows[0].reason, "Words · horizon");
    assert.deepEqual(runPublishCenter(center, out).held.map(({ id }) => id), ["limits", "question-limits"]);
    assert.equal(await readFile(join(out, "help/limits/what-money-leaves-out/index.html"), "utf8"), beforePage);

    const draftedText = await readFile(limitsPath, "utf8");
    await writeFile(limitsPath, draftedText.replace("60 months", "60 months today"));
    const edited = call("draft-workflow", config, workflow, "--version", "1.6.0");
    assert.equal(edited.status, 1);
    assert.match(edited.stderr, /limits/);
  } finally {
    await rm(temporary, { recursive: true, force: true });
    await rm(workspace, { recursive: true, force: true });
  }
});

const factCenter = async (articles) => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-fact-change-"));
  const center = join(temporary, "center");
  const config = join(temporary, "folio-local.json");
  const workflow = join(temporary, "app-workflow.json");
  await mkdir(join(center, "articles"), { recursive: true });
  await mkdir(join(temporary, "inbox"));
  const path = (id) => join(center, "articles", `${id}.json`);
  for (const [id, content] of Object.entries(articles)) {
    await writeFile(path(id), `${JSON.stringify({
      article: { local_document_id: id, title: `About ${id}` },
      document: { value: { type: "doc", content } },
      notes: { comments: [], activity: [] },
      publishable: true,
    }, null, 2)}\n`);
  }
  await writeFile(join(center, "catalog.json"), centerCatalogJSON(
    Object.keys(articles).map((id) => centerRow(id, `/help/${id}`, "Help")),
  ));
  await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
  const call = (...args) => {
    const result = spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { cwd: temporary, encoding: "utf8" });
    return { ...result, report: result.stdout ? JSON.parse(result.stdout) : null };
  };
  return {
    temporary,
    center,
    path,
    raw: (id) => readFile(path(id), "utf8"),
    content: async (id) => JSON.parse(await readFile(path(id), "utf8")).document.value.content,
    write: (entries) => writeFile(workflow, JSON.stringify({ version: 1, entries })),
    check: () => call("check-workflow", config, workflow),
    draft: (version) => call("draft-workflow", config, workflow, "--version", version),
    status: () => call("status", config, workflow),
    run: () => call("run", config),
    rollback: () => call("rollback", config),
    approve: (id) => {
      const { revision } = call("review", config, id).report.selected;
      return call("approve", config, id, "--revision", revision);
    },
    release: async (source) => {
      const file = join(temporary, "release-notes.json");
      await writeFile(file, JSON.stringify(source));
      return call("generate-release", config, file);
    },
  };
};

test("A changed fact replaces the earlier sentence instead of adding a second one", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "folio-fact-change-site-"));
  const out = join(workspace, "output");
  const old = "A share link at least six hours old asks for a new code.";
  const next = "A share link at least four hours old asks for a new code.";
  const later = "A share link at least five hours old asks for a new code.";
  const bold = [{ type: "bold" }];
  const center = await factCenter({
    share: [
      paragraph("Open a file and choose Share."),
      { type: "paragraph", content: [
        { type: "text", text: "A share link at least " },
        { type: "text", text: "six hours", marks: bold },
        { type: "text", text: " old asks for a new code. Nothing else expires." },
      ] },
    ],
  });
  const entry = { id: "link-age", kind: "limit", statement: next, articles: ["share"] };
  try {
    await mkdir(out);
    await center.write([{ ...entry, statement: old }]);
    assert.equal(center.check().status, 0);

    // Folio has not seen this sentence change before, so it quotes the old one and writes nothing.
    await center.write([entry]);
    const before = await center.raw("share");
    const stale = center.check();
    assert.equal(stale.status, 1);
    assert.deepEqual(stale.report.stale, [{
      id: "link-age", kind: "limit", articleId: "share", reason: "The article does not state this fact.", similar: old,
    }]);
    const unnamed = center.draft("1.1.0");
    assert.equal(unnamed.status, 1);
    assert.match(unnamed.stderr, /share/);
    assert.ok(unnamed.stderr.includes(old), unnamed.stderr);
    assert.match(unnamed.stderr, /replaces/);
    assert.equal(await center.raw("share"), before);
    assert.deepEqual(await readdir(join(center.temporary, "inbox")), []);

    await center.write([{ ...entry, replaces: [old] }]);
    assert.equal(center.check().report.stale[0].earlier, old);
    const drafted = center.draft("1.1.0");
    assert.equal(drafted.status, 0, drafted.stderr);
    assert.equal(drafted.report.status, "complete");
    assert.deepEqual(drafted.report.updates, [{ id: "share", action: "replaced", fact: "link-age", replaced: [old] }]);
    assert.deepEqual(await center.content("share"), [
      paragraph("Open a file and choose Share."),
      { type: "paragraph", content: [
        { type: "text", text: "A share link at least " },
        { type: "text", text: "four hours", marks: bold },
        { type: "text", text: " old asks for a new code. Nothing else expires." },
      ] },
    ]);
    assert.equal(center.check().status, 0);
    assert.equal(center.draft("1.1.0").status, 0);

    const approve = () => spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center.center, "--approve", "share",
    ], { encoding: "utf8" });
    assert.equal(approve().status, 0);
    assert.deepEqual(runPublishCenter(center.center, out).blockers, []);
    const page = await readFile(join(out, "help/share/index.html"), "utf8");
    assert.match(page, /four hours/);
    assert.doesNotMatch(page, /six hours|What changed in/);

    // Folio wrote the four-hour sentence, so the next change needs no help.
    await center.write([{ ...entry, statement: later }]);
    assert.equal(center.check().report.stale[0].earlier, next);
    const again = center.draft("1.2.0");
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(again.report.updates[0].replaced, [next]);
    const text = JSON.stringify(await center.content("share"));
    assert.match(text, /five hours/);
    assert.doesNotMatch(text, /six hours|four hours|What changed in/);

    // The current sentence alone does not make the article current while an earlier one remains.
    const saved = JSON.parse(await center.raw("share"));
    saved.document.value.content.push(paragraph(next));
    await writeFile(center.path("share"), JSON.stringify(saved));
    const both = center.check();
    assert.equal(both.status, 1);
    assert.deepEqual(both.report.stale, [{
      id: "link-age", kind: "limit", articleId: "share",
      reason: "The article still states the earlier version of this fact.", earlier: next,
    }]);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
    await rm(workspace, { recursive: true, force: true });
  }
});

test("A shared release fact replaces the earlier sentence in every named article", async () => {
  const first = "A forecast horizon is at most 120 months.";
  const second = "A forecast horizon is at most 60 months.";
  const third = "A forecast horizon is at most 48 months.";
  const center = await factCenter({
    limits: [paragraph(first)],
    questions: [paragraph(`The horizon sentence is ${first}`)],
    files: [paragraph("Save writes a forecast file.")],
    extra: [paragraph("Choose a horizon before you start.")],
  });
  const release = (version, change, extra = {}) => center.release({
    version,
    summary: "The horizon limit changed.",
    changes: ["The horizon sentence is stated on every named article."],
    facts: [{ id: "horizon", change, articles: ["limits", "questions", "files"], ...extra }],
  });
  try {
    const refused = await release("1.6.0", second, { replaces: "A forecast horizon" });
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /replaces/);

    const released = await release("1.6.0", second, { replaces: [first] });
    assert.equal(released.status, 0, released.stderr);
    assert.deepEqual(released.report.updates.map((item) => item.action), ["replaced", "replaced", "updated"]);
    assert.deepEqual(await center.content("limits"), [paragraph(second)]);
    assert.deepEqual(await center.content("questions"), [paragraph(`The horizon sentence is ${second}`)]);
    assert.match(JSON.stringify(await center.content("files")), /What changed in 1\.6\.0/);
    const rerun = await release("1.6.0", second, { replaces: [first] });
    assert.deepEqual(rerun.report.updates.map((item) => item.action), ["unchanged", "unchanged", "unchanged"]);

    // A release section Folio wrote for the old sentence gives way to the new section.
    const later = await release("1.7.0", third);
    assert.equal(later.status, 0, later.stderr);
    assert.deepEqual(await center.content("limits"), [paragraph(third)]);
    const files = await center.content("files");
    assert.equal(files.length, 3);
    assert.match(JSON.stringify(files), /What changed in 1\.7\.0/);
    assert.doesNotMatch(JSON.stringify(files), /1\.6\.0|60 months/);

    // Adding an article to the fact leaves the articles that already state it alone.
    const before = await center.content("limits");
    const joined = await release("1.8.0", third, { articles: ["limits", "questions", "files", "extra"] });
    assert.equal(joined.status, 0, joined.stderr);
    assert.deepEqual(joined.report.updates.map((item) => item.action), ["unchanged", "unchanged", "unchanged", "updated"]);
    assert.deepEqual(await center.content("limits"), before);
    assert.equal(JSON.parse(await center.raw("limits")).release_notice.facts.horizon.articles.includes("extra"), true);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

const linkAge = "A share link at least four hours old asks for a new code.";
const linkCount = "A file keeps at most 12 share links at one time.";
const guestLimit = "A guest can open at most 5 shared files each day.";
const factEntry = (id, statement, articles = ["share"], extra = {}) => ({ id, kind: "limit", statement, articles, ...extra });

test("Two changed facts on one article are drafted in one release", async () => {
  const old = "A share link at least six hours old asks for a new code.";
  const center = await factCenter({
    share: [paragraph("Open a file and choose Share."), paragraph(`${old} Nothing else expires.`)],
    fresh: [paragraph("Choose a plan before you share.")],
    other: [paragraph("Save writes a file on this machine.")],
  });
  const catalogRow = async (id) => JSON.parse(await readFile(join(center.center, "catalog.json"), "utf8")).articles.find((row) => row.id === id);
  try {
    const approve = (id) => spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center.center, "--approve", id,
    ], { encoding: "utf8" });
    for (const id of ["share", "fresh", "other"]) assert.equal(approve(id).status, 0);
    const approved = JSON.parse(await center.raw("share")).approved_revision;
    const other = await center.raw("other");
    const otherRow = await catalogRow("other");

    // One fact is on two articles, and each article also has a fact of its own.
    await center.write([
      factEntry("link-count", linkCount, ["share", "fresh"]),
      factEntry("link-age", linkAge, ["share"], { replaces: [old] }),
      factEntry("guest-limit", guestLimit, ["fresh"]),
    ]);
    const drafted = center.draft("1.0.1");
    assert.equal(drafted.status, 0, drafted.stderr);
    assert.equal(drafted.report.status, "complete");
    assert.deepEqual(drafted.report.drafted, ["link-count", "link-age", "guest-limit"]);
    assert.deepEqual(drafted.report.updates, [
      { id: "share", action: "updated", fact: "link-count" },
      { id: "fresh", action: "updated", fact: "link-count" },
      { id: "share", action: "replaced", fact: "link-age", replaced: [old] },
      { id: "fresh", action: "updated", fact: "guest-limit" },
    ]);
    assert.deepEqual(await center.content("share"), [
      paragraph("Open a file and choose Share."),
      paragraph(`${linkAge} Nothing else expires.`),
      heading("What changed in 1.0.1"),
      paragraph(linkCount),
    ]);
    assert.deepEqual(await center.content("fresh"), [
      paragraph("Choose a plan before you share."),
      heading("What changed in 1.0.1"),
      paragraph(linkCount),
      paragraph(guestLimit),
    ]);
    assert.equal(center.check().status, 0);
    assert.equal(JSON.parse(await center.raw("share")).approved_revision, approved);
    assert.equal(await center.raw("other"), other);
    assert.deepEqual(await catalogRow("other"), otherRow);

    const [share, fresh, catalog] = [
      await center.raw("share"), await center.raw("fresh"), await readFile(join(center.center, "catalog.json"), "utf8"),
    ];
    const rerun = center.draft("1.0.1");
    assert.equal(rerun.status, 0, rerun.stderr);
    assert.deepEqual(rerun.report.updates, []);
    assert.equal(await center.raw("share"), share);
    assert.equal(await center.raw("fresh"), fresh);
    assert.equal(await readFile(join(center.center, "catalog.json"), "utf8"), catalog);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A release section keeps its other facts when one of them changes", async () => {
  const laterCount = "A file keeps at most 20 share links at one time.";
  const center = await factCenter({ share: [paragraph("Open a file and choose Share.")] });
  const section = async () => (await center.content("share")).slice(1);
  try {
    await center.write([factEntry("link-age", linkAge), factEntry("link-count", linkCount)]);
    assert.equal(center.draft("1.0.1").status, 0);
    assert.deepEqual(await section(), [heading("What changed in 1.0.1"), paragraph(linkAge), paragraph(linkCount)]);

    // A person's bold text stays on a fact the next draft does not change.
    const styled = JSON.parse(await center.raw("share"));
    const bold = { type: "paragraph", content: [
      { type: "text", text: "A share link " },
      { type: "text", text: linkAge.slice("A share link ".length), marks: [{ type: "bold" }] },
    ] };
    styled.document.value.content[2] = bold;
    await writeFile(center.path("share"), JSON.stringify(styled));

    // A third fact, and a changed one, join the same release.
    await center.write([factEntry("link-age", linkAge), factEntry("link-count", laterCount), factEntry("guest-limit", guestLimit)]);
    const joined = center.draft("1.0.1");
    assert.equal(joined.status, 0, joined.stderr);
    assert.deepEqual(joined.report.updates, [
      { id: "share", action: "replaced", fact: "link-count", replaced: [linkCount] },
      { id: "share", action: "updated", fact: "guest-limit" },
    ]);
    assert.deepEqual(await section(), [heading("What changed in 1.0.1"), bold, paragraph(laterCount), paragraph(guestLimit)]);
    assert.equal(center.check().status, 0);

    // In a later release, only the changed fact leaves the earlier section.
    await center.write([factEntry("link-age", linkAge), factEntry("link-count", linkCount), factEntry("guest-limit", guestLimit)]);
    const later = center.draft("1.0.2");
    assert.equal(later.status, 0, later.stderr);
    assert.deepEqual(await section(), [
      heading("What changed in 1.0.1"), bold, paragraph(guestLimit),
      heading("What changed in 1.0.2"), paragraph(linkCount),
    ]);
    assert.equal(center.check().status, 0);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A hand-edited section with several facts is refused", async () => {
  const center = await factCenter({ share: [paragraph("Open a file and choose Share.")] });
  const refuses = async (change, version, message) => {
    const saved = JSON.parse(drafted);
    change(saved.document.value.content);
    const edited = JSON.stringify(saved);
    await writeFile(center.path("share"), edited);
    const refused = center.draft(version);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, message);
    assert.equal(await center.raw("share"), edited);
  };
  let drafted;
  try {
    await center.write([factEntry("link-age", linkAge), factEntry("link-count", linkCount)]);
    assert.equal(center.draft("1.0.1").status, 0);
    drafted = await center.raw("share");
    await center.write([factEntry("link-age", linkAge), factEntry("link-count", linkCount), factEntry("guest-limit", guestLimit)]);
    await refuses((content) => { content[3].content[0].text += " Ask an owner for more."; }, "1.0.1", /edited after the 1\.0\.1 release notice/);
    await refuses((content) => { content.push(paragraph("A person added this line.")); }, "1.0.1", /edited after the 1\.0\.1 release notice/);
    await refuses((content) => { content.splice(2, 2); }, "1.0.1", /edited after the 1\.0\.1 release notice/);
    await refuses((content) => { content.splice(2, 1); }, "1.0.1", /no longer has the 1\.0\.1 change/);
    await refuses((content) => { content.splice(1, 3); }, "1.0.1", /no longer has the 1\.0\.1 change/);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A dismissed release change stays dismissed when another fact changes on the same article", async () => {
  const center = await factCenter({
    share: [paragraph("Open a file and choose Share.")],
    second: [paragraph("Choose a plan before you share.")],
  });
  const row = async () => {
    const review = JSON.parse(await center.raw("share"));
    const rows = await centerReviewQueue({
      articles: [{
        id: "share", path: "/help/share", title: review.article.title, category: "Help",
        document: review.document.value, publishable: true, metadata: review,
      }],
      slots: [],
      verifiedHashes: [],
    });
    return rows[0];
  };
  // Not relevant hides the row, and a person takes the drafted section out.
  const dismiss = async () => {
    const review = JSON.parse(await center.raw("share"));
    review.dismissed = withDismissal(review.dismissed, (await row()).proposal);
    review.document.value.content = [paragraph("Open a file and choose Share.")];
    await writeFile(center.path("share"), JSON.stringify(review));
    assert.equal((await row()).dismissed, true);
  };
  const actions = (result) => result.report.updates.filter((item) => item.id === "share").map((item) => [item.fact, item.action]);
  try {
    const two = [factEntry("link-count", linkCount, ["share", "second"]), factEntry("link-age", linkAge)];
    await center.write(two);
    assert.equal(center.draft("1.0.1").status, 0);
    assert.equal((await row()).dismissed, false);
    await dismiss();

    const before = await center.raw("share");
    const again = center.draft("1.0.1");
    assert.deepEqual(actions(again), [["link-count", "dismissed"], ["link-age", "dismissed"]]);
    assert.equal(await center.raw("share"), before);

    await center.write([...two, factEntry("guest-limit", guestLimit)]);
    const joined = center.draft("1.0.1");
    assert.deepEqual(actions(joined), [["link-count", "dismissed"], ["link-age", "dismissed"], ["guest-limit", "updated"]]);
    assert.deepEqual((await center.content("share")).slice(1), [heading("What changed in 1.0.1"), paragraph(guestLimit)]);
    assert.equal((await row()).dismissed, false);

    // The sentences did not change, so a later release does not bring them back.
    await dismiss();
    const changed = "A guest can open at most 8 shared files each day.";
    await center.write([...two, factEntry("guest-limit", changed)]);
    const later = center.draft("1.0.2");
    assert.deepEqual(actions(later), [["link-count", "dismissed"], ["link-age", "dismissed"], ["guest-limit", "updated"]]);
    assert.deepEqual((await center.content("share")).slice(1), [heading("What changed in 1.0.2"), paragraph(changed)]);

    // Once the sentence changes, the old dismissal no longer applies, even when the sentence changes back.
    const shorter = "A share link at least two hours old asks for a new code.";
    for (const [version, statement, action] of [["1.0.3", shorter, "updated"], ["1.0.4", linkAge, "replaced"]]) {
      await center.write([two[0], factEntry("link-age", statement), factEntry("guest-limit", changed)]);
      assert.deepEqual(actions(center.draft(version)), [["link-count", "dismissed"], ["link-age", action]]);
      assert.deepEqual((await center.content("share")).slice(3), [heading(`What changed in ${version}`), paragraph(statement)]);
    }
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A release names an article again only for a different fact", async () => {
  const center = await factCenter({
    share: [paragraph("Open a file and choose Share.")],
    second: [paragraph("Choose a plan before you share.")],
  });
  const release = (source) => center.release({ version: "1.0.1", summary: "Sharing changed.", changes: ["Sharing changed."], ...source });
  try {
    const before = await center.raw("share");
    for (const source of [
      { updates: [{ id: "share", change: linkAge }, { id: "share", change: linkCount }] },
      { updates: [{ id: "share", change: linkAge, fact: "link-age" }, { id: "share", change: linkCount }] },
      { updates: [{ id: "share", change: linkAge, fact: "link-age" }, { id: "share", change: linkCount, fact: "link-age" }] },
      { updates: [{ id: "share", change: linkAge }, { path: "/help/share", change: linkCount }] },
      { facts: [{ id: "link-age", change: linkAge, articles: ["share", "second"] }], updates: [{ id: "share", change: linkCount }] },
    ]) {
      const refused = await release(source);
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, /Name share once in this release, or give each change its own fact id\./);
      assert.equal(await center.raw("share"), before);
    }
    const source = {
      updates: [{ id: "share", change: "Dark mode", fact: "dark-mode" }, { path: "/help/share", change: "Light mode", fact: "light-mode" }],
    };
    const released = await release(source);
    assert.equal(released.status, 0, released.stderr);
    assert.deepEqual((await center.content("share")).slice(1), [heading("What changed in 1.0.1"), paragraph("Dark mode"), paragraph("Light mode")]);
    const written = await center.raw("share");
    assert.deepEqual((await release(source)).report.updates.map((item) => item.action), ["unchanged", "unchanged"]);
    assert.equal(await center.raw("share"), written);

    // A change without a fact id takes the place of the last one like it, and leaves the facts alone.
    for (const change of ["Sharing has a new icon.", "Sharing has a new menu."]) {
      const plain = await release({ updates: [{ id: "share", change }] });
      assert.equal(plain.status, 0, plain.stderr);
      assert.deepEqual((await center.content("share")).slice(2).map((node) => node.content[0].text), ["Dark mode", "Light mode", change]);
    }
    const renamed = await release({ updates: [{ id: "share", change: "Dark theme", fact: "dark-mode" }] });
    assert.equal(renamed.status, 0, renamed.stderr);
    assert.deepEqual(
      (await center.content("share")).slice(2).map((node) => node.content[0].text),
      ["Light mode", "Sharing has a new menu.", "Dark theme"],
    );
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("Two facts on one article do not overwrite or question each other", async () => {
  const free = "The Free plan keeps at most 3 open projects in one shared folder.";
  const pro = "The Pro plan keeps at most 9 open projects in one shared folder.";
  const old = "The Free plan keeps at most 5 open projects in one shared folder.";
  const small = "A small workspace keeps 2 owners.";
  const medium = "A small workspace keeps 4 owners.";
  const large = "A small workspace keeps 6 owners.";
  const center = await factCenter({
    plans: [paragraph(old)],
    saves: [paragraph("Save keeps at most 5 files."), paragraph("Auto Save keeps at most 5 files.")],
    owners: [paragraph(small), paragraph(medium)],
  });
  try {
    // The old sentence belongs to the Free fact, so Folio does not ask whether it is the Pro one.
    await center.write([factEntry("free-limit", free, ["plans"], { replaces: [old] }), factEntry("pro-limit", pro, ["plans"])]);
    const drafted = center.draft("1.0.1");
    assert.equal(drafted.status, 0, drafted.stderr);
    assert.deepEqual(await center.content("plans"), [paragraph(free), heading("What changed in 1.0.1"), paragraph(pro)]);

    // One earlier sentence is the end of another, and each fact still changes only its own.
    await center.write([
      factEntry("save-limit", "Save keeps at most 9 files.", ["saves"], { replaces: ["Save keeps at most 5 files."] }),
      factEntry("auto-limit", "Auto Save keeps at most 7 files.", ["saves"], { replaces: ["Auto Save keeps at most 5 files."] }),
    ]);
    const nested = center.draft("1.0.1");
    assert.equal(nested.status, 0, nested.stderr);
    assert.deepEqual(nested.report.updates.map((item) => item.fact), ["save-limit", "auto-limit"]);
    assert.deepEqual(await center.content("saves"), [
      paragraph("Save keeps at most 9 files."), paragraph("Auto Save keeps at most 7 files."),
    ]);

    // One fact takes a sentence that another fact in the same release leaves behind.
    const chain = await center.release({
      version: "1.0.2",
      summary: "Owner limits changed.",
      changes: ["Owner limits changed."],
      updates: [
        { id: "owners", change: medium, fact: "first-limit", replaces: [small] },
        { id: "owners", change: large, fact: "second-limit", replaces: [medium] },
      ],
    });
    assert.equal(chain.status, 0, chain.stderr);
    const text = JSON.stringify(await center.content("owners"));
    assert.ok(text.includes(medium) && text.includes(large), text);
    assert.ok(!text.includes(small), text);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("Workflow evidence stays within a title or a single passage across inline formatting", async () => {
  const statement = "Invitations expire after 7 days.";
  const marked = { type: "paragraph", content: [
    { type: "text", text: "Invitations expire after " },
    { type: "text", text: "7 days", marks: [{ type: "bold" }] },
    { type: "text", text: "." },
  ] };
  const center = await factCenter({
    joined: [paragraph("7 days. Other text.")],
    split: [paragraph("Invitations expire after"), paragraph("7 days.")],
    marked: [marked], title: [paragraph("Other text.")],
  });
  try {
    for (const [id, title] of [["joined", "Invitations expire after"], ["title", statement]]) {
      const article = JSON.parse(await center.raw(id));
      article.article.title = title;
      await writeFile(center.path(id), JSON.stringify(article));
    }
    await center.write([{ id: "expiry", kind: "limit", statement, articles: ["joined", "split", "marked", "title"] }]);
    const result = center.check();
    assert.equal(result.status, 1, result.stderr);
    assert.deepEqual(result.report.stale.map((row) => row.articleId).sort(), ["joined", "split"]);

    // Never append a new limit alongside an ambiguous earlier one.
    const before = await center.raw("split");
    await center.write([{ id: "expiry", kind: "limit", statement: "Invitations expire after 5 days.",
      replaces: [statement], articles: ["split"] }]);
    const draft = center.draft("1.1.0");
    assert.equal(draft.status, 1);
    assert.match(draft.stderr, /Edit that sentence in Writer/);
    assert.equal(await center.raw("split"), before);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("Drafting a split current fact refuses the whole batch without duplicating the sentence", async (t) => {
  const statement = "Invitations expire after 7 days.";
  const start = "Invitations expire after";
  const end = "7 days. Keep this.";
  const old = "Invitations expire after 5 days.";
  for (const [name, title, blocks] of [
    ["title and body", start, [paragraph(end)]],
    ["two paragraphs", "Invitations", [paragraph(start), paragraph(end)]],
    ["heading and paragraph", "Invitations", [{ ...paragraph(start), type: "heading", attrs: { level: 2 } }, paragraph(end)]],
    ["split current and intact earlier", start, [paragraph(end), paragraph(old)]],
  ]) {
    await t.test(name, async () => {
      const center = await factCenter({ first: [paragraph("Invite a teammate.")], split: blocks });
      try {
        const article = JSON.parse(await center.raw("split"));
        article.article.title = title;
        await writeFile(center.path("split"), JSON.stringify(article));
        await center.write([{ id: "expiry", kind: "limit", statement, articles: ["first", "split"], replaces: [old] }]);
        const snapshot = () => Promise.all([
          center.raw("first"), center.raw("split"), readFile(join(center.center, "catalog.json"), "utf8"),
          readdir(join(center.temporary, "inbox")),
        ]);
        const before = await snapshot();
        const check = center.check();
        assert.equal(check.status, 1);
        assert.match(check.report.stale.find((item) => item.articleId === "split").reason, /separate passages/);
        const draft = center.draft("1.3.0");
        assert.equal(draft.status, 1, draft.stdout);
        assert.match(draft.stderr, /split.*Edit that sentence in Writer/);
        assert.deepEqual(await snapshot(), before);
      } finally {
        await rm(center.temporary, { recursive: true, force: true });
      }
    });
  }
});

test("Direct release generation keeps its private receipt but refuses a split fact", async () => {
  const center = await factCenter({
    first: [paragraph("Invite someone.")],
    split: [paragraph("Invitations expire after"), paragraph("7 days.")],
  });
  try {
    const change = "Invitations expire after 7 days.";
    const before = await Promise.all(["first", "split"].map(center.raw));
    const result = await center.release({
      version: "1.3.0", summary: "Invitation limits.", changes: [change],
      facts: [{ id: "expiry", change, articles: ["first", "split"] }],
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /separate passages in split/);
    assert.deepEqual(await Promise.all(["first", "split"].map(center.raw)), before);
    assert.match(await readFile(join(center.temporary, "inbox", "release-notes-1.3.0.md"), "utf8"), /facts-only/);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A split fact preserves an existing inbox note and drafting resumes after a Writer edit", async () => {
  const statement = "Invitations expire after 7 days.";
  const center = await factCenter({ invite: [paragraph("Invitations expire after"), paragraph("7 days. Keep this.")] });
  try {
    const version = "1.3.0";
    const note = await center.release({ version, summary: "First draft.", changes: ["Keep this release note."] });
    assert.equal(note.status, 0, note.stderr);
    const path = join(center.temporary, "inbox", note.report.file);
    const before = await readFile(path);
    await center.write([{ id: "expiry", kind: "limit", statement, articles: ["invite"] }]);
    const refused = center.draft(version);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /invite.*separate passages/);
    assert.deepEqual(await readFile(path), before);

    const article = JSON.parse(await center.raw("invite"));
    article.document.value.content = [paragraph(statement + " Keep this.")];
    await writeFile(center.path("invite"), JSON.stringify(article));
    const edited = await center.raw("invite");
    const retry = center.draft(version);
    assert.equal(retry.status, 0, retry.stderr);
    assert.deepEqual(retry.report.drafted, []);
    assert.equal(await center.raw("invite"), edited);
    assert.deepEqual(await readFile(path), before);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("An app workflow check separates an outdated sentence from another true fact", async () => {
  const free = "The Free plan keeps at most 3 open projects.";
  const pro = "The Pro plan keeps at most 10 open projects.";
  const old = "The Free plan keeps at most 5 open projects.";
  const answer = { type: "patternBlock", attrs: { patternType: "faq-group", patternData: { entries: [{ question: "How many projects?", answer: old }] } } };
  const center = await factCenter({
    plans: [paragraph(free), paragraph(old), paragraph(pro)],
    faq: [answer],
  });
  const entry = { id: "free-limit", kind: "limit", statement: free, articles: ["plans"] };
  try {
    await center.write([entry]);
    const similar = center.check();
    assert.equal(similar.status, 1);
    assert.deepEqual(similar.report.stale, [{
      id: "free-limit", kind: "limit", articleId: "plans",
      reason: "A similar sentence in the article may be out of date.", similar: old,
    }]);

    // Listing the other sentence as its own fact says that both are true.
    await center.write([entry, { id: "other-limit", kind: "limit", statement: old, articles: ["plans"] }]);
    assert.equal(center.check().status, 0);

    await center.write([{ ...entry, replaces: [old] }, { id: "pro-limit", kind: "limit", statement: pro, articles: ["plans"] }]);
    const drafted = center.draft("1.1.0");
    assert.equal(drafted.status, 0, drafted.stderr);
    assert.deepEqual(await center.content("plans"), [paragraph(free), paragraph(free), paragraph(pro)]);

    // A sentence inside a section pattern is found, and left for a person to edit.
    await center.write([{ ...entry, articles: ["faq"], replaces: [old] }]);
    const before = await center.raw("faq");
    assert.equal(center.check().report.stale[0].earlier, old);
    const section = center.draft("1.2.0");
    assert.equal(section.status, 1);
    assert.match(section.stderr, /faq/);
    assert.ok(section.stderr.includes(old), section.stderr);
    assert.equal(await center.raw("faq"), before);

    for (const replaces of [old, ["Too short."], [`Note that ${free}`], [free]]) {
      await center.write([{ ...entry, replaces }]);
      const refused = center.check();
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, /replaces/);
    }
    await center.write([{ ...entry, replaces: [pro] }, { id: "pro-limit", kind: "limit", statement: pro, articles: ["plans"] }]);
    assert.match(center.check().stderr, /pro-limit/);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A short review shows every change that needs a new approval", () => {
  const cell = (type, text) => ({ type, attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [paragraph(text)] });
  const item = (text) => ({ type: "listItem", content: [paragraph(text)] });
  const article = {
    id: "share",
    path: "/help/share",
    title: "Share a file",
    category: "Files",
    related: ["limits"],
    screenshots: [{ alt: "The Share menu", hash: "a".repeat(64), step: "open" }],
    document: { type: "doc", content: [
      { type: "heading", attrs: { level: 2, stableAnchor: "links" }, content: [{ type: "text", text: "Links" }] },
      { type: "paragraph", content: [
        { type: "text", text: "Open the " },
        { type: "text", text: "Share menu", marks: [{ type: "link", attrs: { href: "https://example.com/share" } }] },
        { type: "hardBreak" },
        { type: "text", text: "and choose Copy.", marks: [{ type: "bold" }] },
      ] },
      { type: "bulletList", content: [item("One link per file"), item("Two owners")] },
      { type: "table", content: [
        { type: "tableRow", content: [cell("tableHeader", "Plan"), cell("tableHeader", "Links")] },
        { type: "tableRow", content: [cell("tableCell", "Free"), cell("tableCell", "3")] },
      ] },
      { type: "codeBlock", attrs: { language: "sh" }, content: [{ type: "text", text: "folio share\nfolio list" }] },
      { type: "assetBlock", attrs: { alt: "The Export menu", contentHash: "b".repeat(64), width: "50%" } },
      { type: "patternBlock", attrs: { patternType: "warning", message: "Links are public", patternData: JSON.stringify({ entries: [{ answer: "Yes" }] }) } },
      { type: "blockquote", content: [paragraph("Ask an owner first.")] },
      { type: "horizontalRule" },
    ] },
  };
  const changes = (edit) => {
    const next = structuredClone(article);
    edit(next, next.document.content);
    return reviewChanges(article, next).flat();
  };
  assert.deepEqual(changes(() => {}), []);
  assert.deepEqual(changes((next) => { next.path = "/help/sharing"; }), ["- Address: /help/share", "+ Address: /help/sharing"]);
  assert.deepEqual(changes((next) => { next.related = ["limits", "owners"]; }), ["- Related articles: limits", "+ Related articles: limits, owners"]);
  assert.deepEqual(changes((next) => { next.screenshots[0].hash = ""; }), [
    "- Picture: The Share menu [file: aaaaaaaaaaaa, step: open]", "+ Picture: The Share menu [file: missing, step: open]",
  ]);
  // Words can stay the same while the link behind them changes.
  assert.deepEqual(changes((_, blocks) => { blocks[1].content[1].marks[0].attrs.href = "https://example.com/other"; }), [
    "- Open the [Share menu](https://example.com/share)", "+ Open the [Share menu](https://example.com/other)",
  ]);
  assert.deepEqual(changes((_, blocks) => { blocks[3].content[1].content[1].content = [paragraph("5")]; }), ["- | Free | 3 |", "+ | Free | 5 |"]);
  assert.deepEqual(changes((_, blocks) => { blocks[4].content[0].text = "folio share\nfolio links"; }), ["-     folio list", "+     folio links"]);
  assert.deepEqual(changes((_, blocks) => { blocks[5].attrs.contentHash = "c".repeat(64); }), [
    "- Image: The Export menu [file: bbbbbbbbbbbb, width: 50%]", "+ Image: The Export menu [file: cccccccccccc, width: 50%]",
  ]);
  assert.deepEqual(changes((_, blocks) => { blocks[6].attrs.patternData = JSON.stringify({ entries: [{ answer: "No" }] }); }), [
    "- Section pattern patternData.entries.0.answer: Yes", "+ Section pattern patternData.entries.0.answer: No",
  ]);
  assert.deepEqual(changes((_, blocks) => { blocks.splice(2, 1); }), ["- - One link per file", "- - Two owners"]);
  // One list becomes two. The words match, so the line says why it is here.
  assert.deepEqual(changes((_, blocks) => {
    blocks.splice(2, 1, { type: "bulletList", content: [item("One link per file")] }, { type: "bulletList", content: [item("Two owners")] });
  }), ["~ - Two owners (same text, different layout or settings)"]);

  // Change, remove, and add to every value in the revision. None of it may go unmentioned.
  let edits = 0;
  const editEach = (at) => {
    const value = at.reduce((node, key) => node[key], article);
    if (value && typeof value === "object") {
      for (const key of Object.keys(value)) editEach([...at, key]);
      if (Array.isArray(value)) return;
    }
    const parentOf = (next) => at.slice(0, -1).reduce((node, key) => node[key], next);
    const last = at.at(-1);
    const variants = value && typeof value === "object"
      ? [(next) => { at.reduce((node, key) => node[key], next).added = "new"; }]
      : [(next) => { parentOf(next)[last] = `${value}x`; }, (next) => { delete parentOf(next)[last]; }];
    for (const edit of variants) {
      const next = structuredClone(article);
      edit(next);
      if (publicationRevision(next) === publicationRevision(article)) continue;
      edits += 1;
      assert.ok(reviewChanges(article, next).flat().length, `${at.join(".")} changed without a line in the review`);
    }
  };
  for (const key of Object.keys(article)) editEach([key]);
  assert.ok(edits > 150, String(edits));
});

test("A short review can be approved with the short revision ID it prints", async () => {
  const center = await factCenter({
    share: [paragraph("A link lasts 6 hours.")],
    limits: [paragraph("Three projects."), paragraph("Two owners.")],
  });
  // The printed commands have to survive a config path with a space and an apostrophe.
  const config = join(center.temporary, "it's folio.json");
  await rename(join(center.temporary, "folio-local.json"), config);
  const run = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], { cwd: center.temporary, encoding: "utf8" });
  const review = (...args) => {
    const result = run("review", config, ...args, "--short");
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const printed = (text, label) => [...text.matchAll(new RegExp(`^${label}: (.+)$`, "gmu"))].map((match) => match[1]);
  const shell = (command) => spawnSync("sh", ["-c", command], { cwd: center.temporary, encoding: "utf8" });
  const edit = async (from, to) => writeFile(center.path("share"), (await center.raw("share")).replace(from, to));
  try {
    // A new article is named in the list. Its approval command comes with its text.
    const queue = review();
    assert.deepEqual(printed(queue, "Approve"), []);
    assert.doesNotMatch(queue, /6 hours/u);
    const reads = printed(queue, "Read all \\d+ lines");
    assert.equal(reads.length, 2);
    for (const read of reads) {
      const opened = shell(read);
      assert.equal(opened.status, 0, opened.stderr);
      const [approve] = printed(opened.stdout, "Approve");
      assert.match(approve, /--revision [a-f0-9]{12}$/u);
      assert.equal(shell(approve).status, 0);
    }
    assert.equal(review(), "Nothing is waiting for approval.\n");
    assert.match(review("share"), /Approved\. Nothing is waiting\./u);

    await edit("6 hours", "4 hours");
    const changed = review();
    assert.match(changed, /^About share\nshare\nChanged since it was approved\.\n\n- A link lasts 6 hours\.\n\+ A link lasts 4 hours\.\n\nApprove: /u);
    assert.doesNotMatch(changed, /Three projects|Two owners/u);
    assert.equal(changed, review("share"));

    // The short ID still names one exact revision.
    const [approve] = printed(changed, "Approve");
    const revision = approve.slice(-12);
    await edit("4 hours", "2 hours");
    const before = await center.raw("share");
    const outdated = shell(approve);
    assert.equal(outdated.status, 1);
    assert.match(outdated.stderr, /The review revision changed for share/u);
    await edit("2 hours", "4 hours");
    for (const wrong of [revision.slice(0, 11), revision.toUpperCase(), `${revision}zz`, ""]) {
      if (wrong === revision) continue;
      assert.equal(run("approve", config, "share", "--revision", wrong).status, 1, wrong);
    }
    assert.match(run("approve", config, "share", "--revision", revision.slice(0, 11)).stderr, /at least its first 12 characters/u);
    assert.equal(run("approve", config, "share", "--revision", "0".repeat(12)).status, 1);
    assert.equal(await center.raw("share"), before.replace("2 hours", "4 hours"));
    assert.equal(shell(approve).status, 0);
    assert.equal(JSON.parse(await center.raw("share")).approved_revision.slice(0, 12), revision);

    // Text cannot move the cursor to hide a change.
    await edit("4 hours", "4 hours\\u001b[2K\\u202e");
    assert.match(review("share"), /\+ A link lasts 4 hours\\u\{1b\}\[2K\\u\{202e\}\./u);

    // Without the approved copy there is nothing to compare, so the whole article is shown.
    await rm(join(center.center, ".folio-approved"), { recursive: true });
    assert.match(review(), /no saved snapshot\.\n\nRead all/u);
    await rm(center.path("limits"));
    assert.match(review(), /Other problems\nlimits: review file is missing\n$/u);
    assert.match(run("review", config, "missing", "--short").stderr, /No consistent center article with id missing/u);
    assert.match(run("review", config, "share", "--shrt").stderr, /^Use init/u);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("Status follows a changed fact until readers can see it", async () => {
  const old = "A share link stops working after 6 hours.";
  const next = "A share link stops working after 4 hours.";
  const free = "The Free plan keeps at most 3 open projects.";
  const center = await factCenter({
    share: [{ type: "paragraph", content: [
      { type: "text", text: "A share link stops working after " },
      { type: "text", text: "6 hours", marks: [{ type: "bold" }] },
      { type: "text", text: ". Nothing else expires." },
    ] }],
    limits: [paragraph(old), paragraph(free)],
  });
  const site = join(center.temporary, "site");
  const link = { id: "link-age", kind: "limit", statement: old, articles: ["share", "limits"] };
  const plan = { id: "free-limit", kind: "limit", statement: free, articles: ["limits"] };
  // The overall status, then the status of each article that states the link fact.
  const statuses = () => {
    const { report } = center.status();
    return [report.status, ...report.entries[0].articles.map((article) => article.status)];
  };
  try {
    await center.write([link, plan]);
    assert.equal(center.check().report.status, "complete");
    const drafts = center.status();
    assert.equal(drafts.status, 1, drafts.stderr);
    assert.equal(drafts.report.format, "minimus-folio-publish-status.v1");
    assert.deepEqual(drafts.report.entries[0].articles[0], {
      id: "share", status: "needs-approval", reason: "The saved article is waiting for approval.",
    });

    for (const id of ["share", "limits"]) assert.equal(center.approve(id).status, 0);
    assert.deepEqual(statuses(), ["needs-publish", "needs-publish", "needs-publish"]);
    assert.equal(center.run().status, 0);
    const published = center.status();
    assert.equal(published.status, 0, published.stderr);
    assert.equal(published.report.status, "current");
    assert.deepEqual(published.report.entries.map((entry) => [entry.id, entry.status]), [["link-age", "current"], ["free-limit", "current"]]);

    await center.write([{ ...link, statement: next, replaces: [old] }, plan]);
    const changed = center.status();
    assert.equal(changed.status, 1);
    assert.equal(changed.report.status, "outdated");
    assert.deepEqual(changed.report.entries[0].articles[0], {
      id: "share", status: "outdated", reason: "The article does not state this fact.", earlier: old,
    });
    assert.equal(changed.report.entries[1].status, "current");

    // The saved articles state the new sentence here, so the fact check passes while readers still see the old one.
    assert.equal(center.draft("1.1.0").status, 0);
    assert.equal(center.check().report.status, "complete");
    const saved = [await center.raw("share"), await center.raw("limits")];
    const drafted = center.status();
    assert.deepEqual(drafted.report.entries[0].articles, ["share", "limits"].map((id) => ({
      id, status: "needs-approval", reason: "The saved article is waiting for approval.", earlier: old,
    })));
    // The other fact on the waiting article did not change, and readers can already see it.
    assert.equal(drafted.report.entries[1].status, "current");
    assert.deepEqual([await center.raw("share"), await center.raw("limits")], saved);

    // One waiting article holds back its own page only, and the report names it.
    assert.equal(center.approve("share").status, 0);
    assert.deepEqual(statuses(), ["needs-approval", "needs-publish", "needs-approval"]);
    const waiting = center.status().report;
    assert.deepEqual(waiting.publishBlockers, []);
    assert.deepEqual(waiting.held, [{ id: "limits", path: "/help/limits", reason: "approval is stale", page: "kept" }]);
    assert.equal(center.run().status, 0);
    assert.deepEqual(statuses(), ["needs-approval", "current", "needs-approval"]);

    assert.equal(center.approve("limits").status, 0);
    assert.deepEqual(statuses(), ["needs-publish", "current", "needs-publish"]);
    assert.equal(center.run().status, 0);
    assert.deepEqual(statuses(), ["current", "current", "current"]);

    assert.equal(center.rollback().status, 0);
    const rolledBack = center.status().report;
    assert.equal(rolledBack.status, "needs-publish");
    // The two approvals went out one at a time, so rollback takes back only the second one.
    assert.deepEqual(rolledBack.entries[0].articles.map(({ id, status, earlier }) => [id, status, earlier]), [
      ["share", "current", undefined], ["limits", "needs-publish", old],
    ]);

    await writeFile(join(site, "help/share/index.html"), "edited by hand");
    const edited = center.status();
    assert.equal(edited.status, 1);
    assert.equal(edited.report, null);
    assert.match(edited.stderr, /cannot replace safely/);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("Status reads a fact from every kind of public block", async () => {
  const facts = {
    paragraph: `Projects & files named "Draft" stay under <drafts> for 30 days.`,
    heading: "Search looks in titles and headings first.",
    list: "Choose Export, then save the file to your computer.",
    table: "The Team plan keeps at most 40 open projects.",
    code: "Run the export command once for each project.",
    pattern: "Sharing is off until an owner turns it on.",
    alt: "The Export menu lists three file types.",
    guidance: "Say how long an export link keeps working.",
  };
  const hash = createHash("sha256").update(ONE_PIXEL_PNG).digest("hex");
  const cell = (type, text) => ({ type, content: [paragraph(text)] });
  const [start, end] = facts.paragraph.split("stay ");
  const center = await factCenter({
    blocks: [
      { type: "paragraph", content: [
        { type: "text", text: start },
        { type: "text", text: "stay", marks: [{ type: "link", attrs: { href: "https://example.com/?a=1&b=2" } }] },
        { type: "hardBreak" },
        { type: "text", text: end, marks: [{ type: "italic" }] },
      ] },
      { type: "heading", attrs: { level: 2, stableAnchor: "search" }, content: [{ type: "text", text: facts.heading }] },
      { type: "orderedList", content: [{ type: "listItem", content: [paragraph(facts.list)] }] },
      { type: "table", content: [
        { type: "tableRow", content: [cell("tableHeader", "Plan"), cell("tableHeader", "Limit")] },
        { type: "tableRow", content: [cell("tableCell", "Team"), cell("tableCell", facts.table)] },
      ] },
      { type: "codeBlock", content: [{ type: "text", text: facts.code.replace("once ", "once\n") }] },
      { type: "patternBlock", attrs: { patternType: "warning", message: facts.pattern } },
      { type: "assetBlock", attrs: { contentHash: hash, alt: facts.alt } },
    ],
    guidance: [
      paragraph("An export link opens the file."),
      { type: "paragraph", attrs: { templateGuidance: true }, content: [{ type: "text", text: facts.guidance }] },
    ],
  });
  const manifestPath = join(center.temporary, "site", ".folio-publish-manifest");
  try {
    await mkdir(join(center.center, "images"));
    await writeFile(join(center.center, "images", hash), ONE_PIXEL_PNG);
    await center.write(Object.entries(facts).map(([id, statement]) => ({
      id, kind: "limit", statement, articles: [id === "guidance" ? id : "blocks"],
    })));
    for (const id of ["blocks", "guidance"]) assert.equal(center.approve(id).status, 0);
    const run = center.run();
    assert.equal(run.status, 0);
    // The run that publishes the page already says so. The next one would be a week later.
    assert.equal(run.report.status, "needs-attention");
    assert.deepEqual(run.report.checks.facts.behind.map(({ id, status, reason }) => [id, status, reason]), [
      ["guidance", "outdated", "The public page leaves this sentence out."],
    ]);
    assert.equal(center.check().report.status, "complete");
    const { report } = center.status();
    assert.deepEqual(report.entries.filter((entry) => entry.status !== "current").map((entry) => entry.articles), [[{
      id: "guidance", status: "outdated", reason: "The public page leaves this sentence out.",
    }]]);

    // Folio 1.1.0 did not write articles.json, so there is no page text to read.
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    delete manifest.files["articles.json"];
    await rm(join(center.temporary, "site", "articles.json"));
    await writeFile(manifestPath, JSON.stringify(manifest));
    const earlier = center.status();
    assert.equal(earlier.status, 1);
    assert.match(earlier.stderr, /Publish it again/);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("Release notes do not carry Folio's name into another help center", async () => {
  const center = await factCenter({ limits: [paragraph("Save writes a forecast file.")] });
  const inbox = join(center.temporary, "inbox");
  const source = {
    version: "1.4.0",
    summary: "The horizon limit changed.",
    changes: ["A forecast horizon is at most 60 months."],
  };
  const intake = () => importMarkdownInbox({ center: center.center, inbox, category: "Help", pathPrefix: "/help" });
  const rows = async () => JSON.parse(await readFile(join(center.center, "catalog.json"), "utf8")).articles;
  try {
    const generated = await center.release(source);
    assert.equal(generated.status, 0, generated.stderr);
    assert.equal(generated.report.file, "release-notes-1.4.0.md");
    assert.equal(generated.report.articleId, "inbox-release-notes-1-4-0");
    await intake();
    assert.equal((await rows()).at(-1).path, "/help/release-notes-1-4-0");
    const article = JSON.parse(await center.raw("inbox-release-notes-1-4-0"));
    assert.equal(article.article.title, "Release notes for 1.4.0");
    assert.doesNotMatch(JSON.stringify([article.article.title, article.document.value, await rows()]), /folio/iu);

    // A release generated before this change keeps its file, so its public address does not move.
    const text = (await readFile(join(inbox, "release-notes-1.4.0.md"), "utf8"));
    const body = text.slice(text.indexOf("\n") + 1).replace("Release notes for 1.4.0", "Minimus Folio 1.3.0 release notes");
    const older = `<!-- minimus-folio-release-notes.v1 version=1.3.0 sha256=${createHash("sha256").update(body).digest("hex")} -->\n${body}`;
    await writeFile(join(inbox, "folio-release-1.3.0.md"), older);
    await intake();
    const again = await center.release({ ...source, version: "1.3.0" });
    assert.equal(again.status, 0, again.stderr);
    assert.equal(again.report.file, "folio-release-1.3.0.md");
    assert.equal(again.report.action, "updated");
    assert.equal(again.report.articleId, "inbox-folio-release-1-3-0");
    assert.deepEqual(await readdir(inbox), ["folio-release-1.3.0.md", "release-notes-1.4.0.md"]);
    await intake();
    assert.equal((await rows()).length, 3);
    assert.equal(JSON.parse(await center.raw("inbox-folio-release-1-3-0")).article.title, "Release notes for 1.3.0");
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A saved issue export becomes an unapproved draft", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-issue-draft-"));
  try {
    const center = join(temporary, "center");
    const config = join(temporary, "folio-local.json");
    const issues = join(temporary, "issues.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(temporary, "inbox"));
    const writeArticle = (id, title, body) => writeFile(
      join(center, "articles", `${id}.json`),
      publishReviewJSON({ id, title, body, publishable: true }),
    );
    await writeArticle("save-and-export", "Save and export", "Save writes a forecast file.");
    await writeArticle("export-file", "Export a file", "Export stays on this machine.");
    await writeArticle("share-a-file", "Share a file", "Share a file you keep.");
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("save-and-export", "/help/files/save-and-export"),
      centerRow("export-file", "/help/files/export"),
      centerRow("share-a-file", "/help/files/share"),
    ]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
    const call = (...args) => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), ...args], {
      cwd: temporary,
      encoding: "utf8",
    });
    const approve = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", "save-and-export",
    ], { encoding: "utf8" });
    assert.equal(approve.status, 0, approve.stderr);
    const savePath = join(center, "articles", "save-and-export.json");
    const approved = JSON.parse(await readFile(savePath, "utf8")).approved_revision;
    const before = await readFile(savePath, "utf8");

    await writeFile(issues, JSON.stringify([
      { number: 12, title: "Save writes a file.", state: "CLOSED", articles: ["save-and-export"], token: "nope" },
    ]));
    const secret = call("draft-issues", config, issues, "--version", "1.7.0");
    assert.equal(secret.status, 1);
    assert.match(secret.stderr, /token or a password/);
    assert.equal(await readFile(savePath, "utf8"), before);

    await writeFile(issues, JSON.stringify([
      { number: 12, title: "Save writes a file.", state: "CLOSED" },
    ]));
    const unnamed = call("draft-issues", config, issues, "--version", "1.7.0");
    assert.equal(unnamed.status, 0, unnamed.stderr);
    assert.deepEqual(JSON.parse(unnamed.stdout).skipped, [{
      id: "issue-12",
      reason: "No article title or heading matches this issue.",
    }]);
    assert.equal(await readFile(savePath, "utf8"), before);

    await writeFile(issues, JSON.stringify([
      { number: 12, title: "Save writes a file.", state: "CLOSED", articles: ["save-and-export"] },
      { number: 13, title: "Still open.", state: "OPEN", articles: ["save-and-export"] },
      { number: 14, title: "A pull request.", state: "CLOSED", pull_request: { url: "https://example.test/pull/14" }, articles: ["export-file"] },
    ]));
    const drafted = call("draft-issues", config, issues, "--version", "1.7.0");
    assert.equal(drafted.status, 0, drafted.stderr);
    const report = JSON.parse(drafted.stdout);
    assert.equal(report.status, "complete");
    assert.deepEqual(report.drafted, [{ id: "issue-12", articles: ["save-and-export"] }]);
    assert.deepEqual(report.skipped.map((item) => item.id), ["issue-13", "issue-14"]);
    const saved = JSON.parse(await readFile(savePath, "utf8"));
    assert.match(JSON.stringify(saved.document), /Save writes a file/);
    assert.equal(saved.approved_revision, approved);
    assert.equal(saved.publishable, true);

    await writeFile(issues, JSON.stringify({
      issues: [{
        identifier: "ENG-14",
        title: "Export writes a spreadsheet.",
        state: { type: "completed", name: "Done" },
        articles: ["export-file", "share-a-file"],
      }],
    }));
    const shared = call("draft-issues", config, issues, "--version", "1.8.0");
    assert.equal(shared.status, 0, shared.stderr);
    const sharedReport = JSON.parse(shared.stdout);
    assert.deepEqual(sharedReport.drafted, [{ id: "eng-14", articles: ["export-file", "share-a-file"] }]);
    const exported = JSON.parse(await readFile(join(center, "articles", "export-file.json"), "utf8"));
    const sharedFile = JSON.parse(await readFile(join(center, "articles", "share-a-file.json"), "utf8"));
    assert.match(JSON.stringify(exported.document), /Export writes a spreadsheet/);
    assert.match(JSON.stringify(sharedFile.document), /Export writes a spreadsheet/);
    assert.deepEqual(exported.release_notice.facts["eng-14"].articles, ["export-file", "share-a-file"]);
    assert.equal(exported.approved_revision, undefined);

    const exportBefore = await readFile(join(center, "articles", "export-file.json"), "utf8");
    await writeFile(issues, JSON.stringify([
      { number: 18, title: "Export adds a header row.", state: "closed", articles: ["export-file"] },
      { number: 19, title: "Export adds a date.", state: "closed", articles: ["export-file"] },
    ]));
    const repeated = call("draft-issues", config, issues, "--version", "1.9.0");
    assert.equal(repeated.status, 1);
    assert.match(repeated.stderr, /both name export-file/);
    assert.equal(await readFile(join(center, "articles", "export-file.json"), "utf8"), exportBefore);
    await writeFile(issues, JSON.stringify([
      { number: 20, title: "export a file", state: "closed" },
      { number: 21, title: "No such page", state: "closed" },
    ]));
    const matched = call("draft-issues", config, issues, "--version", "1.9.0");
    assert.equal(matched.status, 0, matched.stderr);
    const matchedReport = JSON.parse(matched.stdout);
    assert.deepEqual(matchedReport.drafted, [{ id: "issue-20", articles: ["export-file"] }]);
    assert.deepEqual(matchedReport.skipped, [{
      id: "issue-21",
      reason: "No article title or heading matches this issue.",
    }]);
    const sharePath = join(center, "articles", "share-a-file.json");
    const shareArticle = JSON.parse(await readFile(sharePath, "utf8"));
    shareArticle.document.value.content.unshift({
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Export a file" }],
    });
    await writeFile(sharePath, JSON.stringify(shareArticle));
    await writeFile(issues, JSON.stringify([
      { number: 22, title: "Export a file", state: "closed" },
    ]));
    const ambiguous = call("draft-issues", config, issues, "--version", "1.10.0");
    assert.equal(ambiguous.status, 0, ambiguous.stderr);
    assert.deepEqual(JSON.parse(ambiguous.stdout).drafted, []);
    assert.deepEqual(JSON.parse(ambiguous.stdout).skipped, [{
      id: "issue-22",
      reason: "More than one article matches this issue.",
    }]);
    assert.equal(await readFile(join(center, "articles", "export-file.json"), "utf8") !== exportBefore, true);
    const afterAmbiguous = JSON.parse(await readFile(join(center, "articles", "export-file.json"), "utf8"));
    assert.equal(afterAmbiguous.release_notice?.updates?.["1.10.0"], undefined);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("An approved article exports as a Zendesk file and HubSpot is not written", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-desk-export-"));
  try {
    const center = join(temporary, "center");
    const out = join(temporary, "desk");
    const config = join(temporary, "folio-local.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(temporary, "inbox"));
    await mkdir(out);
    await writeFile(join(center, "articles", "save-and-export.json"), publishReviewJSON({
      id: "save-and-export",
      title: "Save and export",
      document: {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Export a spreadsheet" }] },
          { type: "paragraph", content: [{ type: "text", text: "Save writes a file." }] },
        ],
      },
      publishable: true,
    }));
    await writeFile(join(center, "articles", "draft-note.json"), publishReviewJSON({
      id: "draft-note",
      title: "Still a draft",
      body: "Do not export this.",
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("save-and-export", "/help/files/save-and-export", "Files"),
      centerRow("draft-note", "/help/files/draft", "Files"),
    ]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
    const approve = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", "save-and-export",
    ], { encoding: "utf8" });
    assert.equal(approve.status, 0, approve.stderr);
    const call = spawnSync(process.execPath, [
      resolve("scripts/folio-local.mjs"), "export-desk", config, out,
    ], { cwd: temporary, encoding: "utf8" });
    assert.equal(call.status, 0, call.stderr);
    const report = JSON.parse(call.stdout);
    assert.deepEqual(report.zendesk, ["save-and-export"]);
    assert.equal(report.omitted[0].id, "draft-note");
    assert.match(report.hubspot, /does not write a HubSpot file/);
    const exported = JSON.parse(await readFile(join(out, "zendesk-articles.json"), "utf8"));
    assert.equal(exported.articles[0].draft, false);
    assert.equal(exported.articles[0].title, "Save and export");
    assert.match(exported.articles[0].body, /<h2>Export a spreadsheet<\/h2>/);
    assert.match(exported.articles[0].body, /<p>Save writes a file\.<\/p>/);
    assert.doesNotMatch(exported.articles[0].body, /<script|<style|javascript:/iu);
    assert.equal(await readFile(join(out, "hubspot-articles.json"), "utf8").catch((error) => error.code), "ENOENT");
    const inside = spawnSync(process.execPath, [
      resolve("scripts/folio-local.mjs"), "export-desk", config, center,
    ], { cwd: temporary, encoding: "utf8" });
    assert.equal(inside.status, 1);
    assert.match(inside.stderr, /outside the center/);
    const alias = join(temporary, "center-link");
    await symlink(center, alias, "dir");
    for (const target of [alias, join(alias, "desk")]) {
      const linked = spawnSync(process.execPath, [
        resolve("scripts/folio-local.mjs"), "export-desk", config, target,
      ], { cwd: temporary, encoding: "utf8" });
      assert.equal(linked.status, 1, linked.stdout);
      assert.match(linked.stderr, /outside the center/);
    }
    assert.equal(await readFile(join(center, "zendesk-articles.json")).catch((error) => error.code), "ENOENT");
    assert.equal(await readFile(join(center, "desk", "zendesk-articles.json")).catch((error) => error.code), "ENOENT");
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("A dropped search list names queries the center does not answer", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-search-gaps-"));
  try {
    const center = join(temporary, "center");
    const config = join(temporary, "folio-local.json");
    const searches = join(temporary, "searches.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(temporary, "inbox"));
    const article = {
      article: { local_document_id: "export-file", title: "Save and export" },
      document: {
        value: {
          type: "doc",
          content: [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Export a spreadsheet" }] },
            { type: "paragraph", content: [{ type: "text", text: "The body mentions a password reset without a heading." }] },
          ],
        },
      },
      publishable: true,
    };
    const articlePath = join(center, "articles", "export-file.json");
    await writeFile(articlePath, `${JSON.stringify(article, null, 2)}\n`);
    const before = await readFile(articlePath, "utf8");
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("export-file", "/help/files/export"),
    ]));
    await writeFile(config, JSON.stringify({ center: "center", inbox: "inbox", out: "site", pathPrefix: "/help" }));
    const call = (file) => spawnSync(process.execPath, [
      resolve("scripts/folio-local.mjs"), "check-searches", config, file,
    ], { cwd: temporary, encoding: "utf8" });
    await writeFile(searches, JSON.stringify({
      version: 1,
      queries: ["export a spreadsheet", "Save  and export", "reset a password"],
    }));
    const gaps = call(searches);
    assert.equal(gaps.status, 1);
    const report = JSON.parse(gaps.stdout);
    assert.equal(report.format, "minimus-folio-search-gaps.v1");
    assert.equal(report.status, "gaps");
    assert.deepEqual(report.queries, [
      { query: "export a spreadsheet", status: "answered", articleId: "export-file" },
      { query: "Save and export", status: "answered", articleId: "export-file" },
      { query: "reset a password", status: "missing" },
    ]);
    assert.deepEqual(report.missing, ["reset a password"]);
    assert.equal(await readFile(articlePath, "utf8"), before);

    await writeFile(searches, JSON.stringify({ version: 1, queries: ["export a spreadsheet"] }));
    const complete = call(searches);
    assert.equal(complete.status, 0, complete.stderr);
    assert.equal(JSON.parse(complete.stdout).status, "complete");

    await writeFile(searches, JSON.stringify({ version: 1, analytics: true, queries: ["export a spreadsheet"] }));
    const analytics = call(searches);
    assert.equal(analytics.status, 1);
    assert.match(analytics.stderr, /Analytics and host setup stay out/);
    assert.equal(await readFile(articlePath, "utf8"), before);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("Review lists an unpublished search draft and publish leaves the stub off the site", async () => {
  const stub = "This search does not have a page yet.";
  const document = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: stub }] }] };
  const rows = await centerReviewQueue({
    articles: [{
      id: "search-reset-a-password",
      path: "/help/reset-a-password",
      title: "reset a password",
      category: "Files",
      document,
      publishable: false,
      metadata: { search_gap: { query: "reset a password" } },
    }],
    slots: [],
    verifiedHashes: [],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "draft");
  assert.equal(rows[0].reason, "reset a password");
  assert.equal(rows[0].proposal, null);

  await withPublishDirs(async (center, out) => {
    const review = JSON.parse(publishReviewJSON({
      id: "search-reset-a-password",
      title: "reset a password",
      document,
      publishable: true,
    }));
    review.search_gap = { query: "reset a password" };
    review.approved_revision = publicationRevision({
      id: "search-reset-a-password",
      path: "/help/reset-a-password",
      title: "reset a password",
      category: "Files",
      document,
    });
    await writeFile(join(center, "articles", "search-reset-a-password.json"), `${JSON.stringify(review, null, 2)}\n`);
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("search-reset-a-password", "/help/reset-a-password", "Files"),
    ]));
    const published = runPublishCenter(center, out);
    assert.deepEqual(published.published, []);
    assert.equal(published.skipped[0].reason, "the search page has no answer yet");
    assert.equal(published.blockers.length, 0);
    assert.equal(await readFile(join(out, "help/reset-a-password/index.html"), "utf8").catch((error) => error.code), "ENOENT");
  });
});

test("A missing search becomes an unpublished draft and an edited draft is kept", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-search-draft-"));
  try {
    const center = join(temporary, "center");
    const config = join(temporary, "folio-local.json");
    const searches = join(temporary, "searches.json");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(temporary, "inbox"));
    await writeFile(join(center, "articles", "export-file.json"), publishReviewJSON({
      id: "export-file",
      title: "Save and export",
      document: {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Export a spreadsheet" }] },
        ],
      },
      publishable: true,
    }));
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([
      centerRow("export-file", "/help/files/export"),
    ]));
    await writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "site", pathPrefix: "/help", category: "Files",
    }));
    await writeFile(searches, JSON.stringify({
      version: 1,
      queries: ["export a spreadsheet", "reset a password"],
    }));
    const call = () => spawnSync(process.execPath, [
      resolve("scripts/folio-local.mjs"), "draft-searches", config, searches,
    ], { cwd: temporary, encoding: "utf8" });
    const created = call();
    assert.equal(created.status, 0, created.stderr);
    const report = JSON.parse(created.stdout);
    assert.deepEqual(report.drafted, [{
      id: "search-reset-a-password",
      path: "/help/reset-a-password",
      query: "reset a password",
      action: "created",
    }]);
    const draftPath = join(center, "articles", "search-reset-a-password.json");
    const draft = JSON.parse(await readFile(draftPath, "utf8"));
    assert.equal(draft.publishable, false);
    assert.equal(draft.article.title, "reset a password");
    assert.match(JSON.stringify(draft.document), /This search does not have a page yet/);
    assert.equal(draft.approved_revision, undefined);
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    assert.equal(catalog.articles.some((row) => row.id === "search-reset-a-password"), true);
    assert.equal(JSON.parse(call().stdout).drafted[0].action, "unchanged");

    draft.document.value.content[0].content[0].text = "Send a reset link from the sign-in page.";
    await writeFile(draftPath, `${JSON.stringify(draft, null, 2)}\n`);
    const afterEdit = JSON.parse(call().stdout);
    assert.equal(afterEdit.drafted.length, 0);
    assert.match(await readFile(draftPath, "utf8"), /Send a reset link from the sign-in page/);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("Intake stores the related articles a draft names", async () => {
  const named = parseImportedMarkdown([
    "---",
    "title: \"Cash and accrual\"",
    "related:",
    "  - /help/forecast/modes",
    "  - \"/help/forecast/modes\"",
    "  - inbox-forecast-which-mode",
    "---",
    "",
    "Cash records money when it moves.",
    "",
  ].join("\n"), { filename: "cash-and-accrual.md" });
  assert.equal(named.ok, true);
  assert.deepEqual(named.related, ["/help/forecast/modes", "inbox-forecast-which-mode"]);
  const root = await mkdtemp(join(tmpdir(), "folio-related-intake-"));
  try {
    const center = join(root, "center");
    const inboxDir = join(root, "inbox");
    const config = join(root, "config.json");
    const source = join(inboxDir, "forecast", "cash-and-accrual.md");
    await mkdir(join(center, "articles"), { recursive: true });
    await mkdir(join(inboxDir, "forecast"), { recursive: true });
    await writeFile(join(center, "catalog.json"), JSON.stringify({ version: 1, articles: [] }));
    await writeFile(source, [
      "---",
      "title: \"Cash and accrual\"",
      "related:",
      "  - /help/forecast/modes",
      "  - inbox-forecast-which-mode",
      "---",
      "",
      "Cash records money when it moves.",
      "",
    ].join("\n"));
    await writeFile(config, JSON.stringify({
      center: "center", inbox: "inbox", out: "site", category: "Money", pathPrefix: "/help",
    }));
    const call = () => spawnSync(process.execPath, [resolve("scripts/folio-local.mjs"), "intake", config], { encoding: "utf8" });
    const first = call();
    assert.equal(first.status, 0, first.stderr);
    const id = "inbox-forecast-cash-and-accrual";
    const readArticle = () => readFile(join(center, "articles", `${id}.json`), "utf8").then((text) => JSON.parse(text));
    assert.deepEqual((await readArticle()).related, ["/help/forecast/modes", "inbox-forecast-which-mode"]);
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    assert.equal(Object.hasOwn(catalog.articles[0], "related"), false);
    assert.equal(JSON.parse(call().stdout).intake.articles[0].status, "unchanged");
    await writeFile(source, "Cash records money when it moves.\n");
    const cleared = call();
    assert.equal(cleared.status, 0, cleared.stderr);
    assert.equal(JSON.parse(cleared.stdout).intake.articles[0].status, "updated");
    assert.equal(Object.hasOwn(await readArticle(), "related"), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("A published page links to related articles and warns when a target is missing or unpublished", async () => {
  await withPublishDirs(async (center, out) => {
    const source = { id: "cash", path: "/help/cash", title: "Cash and accrual" };
    await writeFile(join(center, "articles", "cash.json"), publishReviewJSON({
      id: source.id,
      title: source.title,
      body: "Cash records money when it moves.",
      publishable: true,
      related: [
        "/help/modes",
        "/help/modes",
        "inbox-which-mode",
        "/help/missing",
        "https://example.com/not-an-article",
        "/help/cash",
      ],
    }));
    await writeFile(join(center, "articles", "modes.json"), publishReviewJSON({
      id: "modes",
      title: "Cash mode",
      body: "Cash mode records money when it moves.",
      publishable: true,
    }));
    await writeFile(join(center, "articles", "inbox-which-mode.json"), publishReviewJSON({
      id: "inbox-which-mode",
      title: "Which mode to open",
      body: "Open a forecast in cash mode.",
      publishable: false,
    }));
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      title: "Money Help",
      articles: [
        centerRow(source.id, source.path, "Forecast"),
        centerRow("modes", "/help/modes", "Forecast"),
        centerRow("inbox-which-mode", "/help/which-mode", "Forecast"),
      ],
    }));
    const report = runPublishCenter(center, out, ["--base", "/docs/"]);
    assert.deepEqual(report.blockers, []);
    assert.deepEqual(report.linkWarnings, [
      { source, linkText: "Which mode to open", destination: "/help/which-mode", reason: "target is not publishable" },
      { source, linkText: "/help/missing", destination: "/help/missing", reason: "target is missing from the published site" },
      {
        source,
        linkText: "https://example.com/not-an-article",
        destination: "https://example.com/not-an-article",
        reason: "target is missing from the published site",
      },
    ]);
    const page = await readFile(join(out, "help/cash/index.html"), "utf8");
    const navStart = page.indexOf("<nav class=\"related-articles\"");
    const nav = page.slice(navStart, page.indexOf("</nav>", navStart) + "</nav>".length);
    assert.match(nav, /aria-label="Related articles"/);
    assert.match(nav, /<h2 id="related-articles">Related articles<\/h2>/);
    assert.match(nav, /<a href="\/docs\/help\/modes">Cash mode<\/a>/);
    assert.equal(nav.includes("Which mode to open"), false);
    assert.equal(nav.includes("/docs/help/which-mode"), false);
    assert.equal(nav.includes("/docs/help/missing"), false);
    assert.equal(nav.split('href="/docs/help/modes"').length, 2);
    assert.equal(nav.includes("/docs/help/cash"), false);
    assert.equal(page.includes("example.com"), false);
    assert.equal(page.includes("Which mode to open"), false);
    assert.equal(page.includes("was this helpful"), false);
    assert.match(page, /connect-src 'none'/);
    const modes = await readFile(join(out, "help/modes/index.html"), "utf8");
    assert.equal(modes.includes("<nav class=\"related-articles\""), false);
    assert.equal((await publicFiles(out)).includes("help/which-mode/index.html"), false);
    const listed = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    const cashBody = listed.articles.find((item) => item.id === "cash").body;
    assert.match(cashBody, /href="\/docs\/help\/modes"/);
    assert.equal(cashBody.includes("Which mode to open"), false);
    assert.equal(cashBody.includes("/docs/help/missing"), false);

    const reviewPath = join(center, "articles", "cash.json");
    const review = JSON.parse(await readFile(reviewPath, "utf8"));
    review.related = ["/help/modes"];
    await writeFile(reviewPath, `${JSON.stringify(review, null, 2)}\n`);
    const next = runPublishCenter(center, out, ["--base", "/docs/"]);
    assert.deepEqual(next.blockers, []);
    assert.deepEqual(next.linkWarnings, []);
    assert.deepEqual(next.changes.articles, {
      added: [], updated: [{ id: "cash", path: "/help/cash" }], removed: [],
    });
    const narrowed = await readFile(join(out, "help/cash/index.html"), "utf8");
    assert.match(narrowed, /<a href="\/docs\/help\/modes">Cash mode<\/a>/);
    assert.equal(narrowed.includes("Which mode to open"), false);
  });
});

test("A screenshot recipe cannot photograph a file outside its folders", async () => {
  await withPublishDirs(async (center) => {
    const id = "reset-password";
    const temporary = await mkdtemp(join(tmpdir(), "folio-recipe-"));
    try {
      await writeFile(join(center, "articles", `${id}.json`), captureArticleJSON(id, id));
      await writeFile(join(center, "catalog.json"), centerCatalogJSON([centerRow(id, `/help/${id}`)]));
      await writeFile(join(center, "center.html"), "<h1>Center page</h1>");
      const recipes = join(temporary, "recipes");
      await mkdir(recipes);
      const recipe = join(recipes, "screenshot.json");
      await writeFile(join(recipes, "page.html"), "<h1>Recipe page</h1>");
      await writeFile(join(recipes, "notes.txt"), "PRIVATE");
      await writeFile(join(temporary, "private.txt"), "PRIVATE");
      await writeFile(join(temporary, "outside.html"), "PRIVATE");
      await symlink(join(temporary, "private.txt"), join(recipes, "text-link.html"));
      await symlink(join(temporary, "outside.html"), join(recipes, "page-link.html"));
      const capture = async (page) => {
        await writeFile(recipe, JSON.stringify({ article: id, field: "screenshot", alt: "Page", page }));
        return captureScreenshot({ center, recipe });
      };
      for (const page of [join(temporary, "private.txt"), "../private.txt", "notes.txt", "text-link.html", "missing.html", "."]) {
        await assert.rejects(capture(page), /must be an HTML file/u, page);
      }
      for (const page of [join(temporary, "outside.html"), "../outside.html", "page-link.html"]) {
        await assert.rejects(capture(page), /recipe's folder or the center folder/u, page);
      }
      assert.deepEqual(await readdir(join(center, "images")), []);
      assert.match((await capture("page.html")).hash, /^[a-f0-9]{64}$/u);
      assert.match((await capture(join(center, "center.html"))).hash, /^[a-f0-9]{64}$/u);
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });
});

const captureArticleJSON = (id, title) => publishReviewJSON({ id, title, body: `${title}.`, publishable: true });

const captureQueueArticle = async (center, id) => {
  const raw = JSON.parse(await readFile(join(center, "articles", `${id}.json`), "utf8"));
  return {
    id,
    path: `/help/${id}`,
    title: raw.article.title,
    category: "Account",
    document: raw.document.value,
    publishable: true,
    metadata: raw,
  };
};

const withCaptureCenter = async (pages, run) => withPublishDirs(async (center, out) => {
  const ids = Object.keys(pages);
  for (const id of ids) {
    await writeFile(join(center, "articles", `${id}.json`), captureArticleJSON(id, id));
    await writeFile(join(center, `${id}.html`), pages[id]);
  }
  await writeFile(join(center, "catalog.json"), centerCatalogJSON(ids.map((id) => centerRow(id, `/help/${id}`))));
  const recipe = join(center, "screenshots.json");
  await writeFile(recipe, JSON.stringify({
    version: 1,
    slots: ids.map((id) => ({ article: id, field: "screenshot", alt: `${id} page`, page: `${id}.html` })),
  }));
  const capture = async () => {
    const report = await captureScreenshot({ center, recipe });
    assert.deepEqual(report.failures, []);
    return report.slots;
  };
  return run({ center, out, capture });
});

const plainPage = (body, style = "") => `<!DOCTYPE html><title>Page</title><style>body{margin:40px;font:16px sans-serif}${style}</style>${body}\n`;

test("Screenshot captures use one fixed set of browser settings", async () => {
  assert.equal(Object.isFrozen(CAPTURE_CONTEXT), true);
  assert.deepEqual(CAPTURE_CONTEXT, {
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "light",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  assert.equal(PIXEL_TOLERANCE, 32);
  await withCaptureCenter({
    motion: plainPage("", "body{background:#000}@media (prefers-reduced-motion: reduce) and (prefers-color-scheme: light){body{background:#fff}}"),
    plain: plainPage("", "body{background:#fff}"),
  }, async ({ capture }) => {
    const [motion, plain] = await capture();
    assert.equal(motion.hash, plain.hash);
  });
});

test("A recapture of an unchanged page keeps the slot hash and leaves Review alone", async () => {
  await withCaptureCenter({
    "reset-password": plainPage("<h1>Reset your password</h1><input autofocus value=\"name\">", "h1{animation:spin 1s infinite}@keyframes spin{to{transform:rotate(360deg)}}"),
  }, async ({ center, capture }) => {
    const [first] = await capture();
    assert.equal(first.change, "new");
    assert.equal(Object.hasOwn(first, "changedPixels"), false);
    assert.equal(first.checked, localDate());
    const approval = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", "reset-password",
    ], { encoding: "utf8" });
    assert.equal(approval.status, 0, approval.stderr);
    const filesBefore = (await readdir(join(center, "images"))).sort();
    const [second] = await capture();
    assert.equal(second.change, "unchanged");
    assert.equal(second.changedPixels, 0);
    assert.equal(second.changedPercent, 0);
    assert.equal(second.hash, first.hash);
    assert.deepEqual((await readdir(join(center, "images"))).sort(), filesBefore);
    const slots = parseScreenshotSlots(await readFile(join(center, "images", "slots.json"), "utf8")).slots;
    assert.equal(slots[0].checked, localDate());
    const rows = await centerReviewQueue({
      articles: [await captureQueueArticle(center, "reset-password")],
      slots,
      verifiedHashes: [first.hash],
    });
    assert.deepEqual(rows, []);
  });
});

test("A recapture reports a changed word and ignores a slight colour shift", async () => {
  await withCaptureCenter({
    billing: plainPage("<h1>Read an invoice</h1>", "h1{color:#000000}"),
  }, async ({ center, capture }) => {
    const [first] = await capture();
    const approval = spawnSync(process.execPath, [
      resolve("scripts/publish-center.mjs"), "--center", center, "--approve", "billing",
    ], { encoding: "utf8" });
    assert.equal(approval.status, 0, approval.stderr);

    await writeFile(join(center, "billing.html"), plainPage("<h1>Read an invoice</h1>", "h1{color:#0a0a0a}"));
    const [shifted] = await capture();
    assert.equal(shifted.change, "unchanged");
    assert.equal(shifted.hash, first.hash);

    await writeFile(join(center, "billing.html"), plainPage("<h1>Read a receipt</h1>", "h1{color:#000000}"));
    const [changed] = await capture();
    assert.equal(changed.change, "changed");
    assert.ok(changed.changedPixels > 0);
    assert.ok(changed.changedPercent > 0 && changed.changedPercent < 1);
    assert.notEqual(changed.hash, first.hash);
    const slots = parseScreenshotSlots(await readFile(join(center, "images", "slots.json"), "utf8")).slots;
    const article = await captureQueueArticle(center, "billing");
    const approved = article.metadata.approved_revision;
    const snapshot = JSON.parse(await readFile(join(center, ".folio-approved", `${approved}.json`), "utf8"));
    const rows = await centerReviewQueue({
      articles: [article],
      slots,
      verifiedHashes: [changed.hash],
      snapshots: { billing: snapshot },
    });
    assert.deepEqual(rows.map((row) => [row.status, row.reason]), [["stale", "Picture"]]);
  });
});

test("A missing or damaged earlier picture is captured as new", async () => {
  await withCaptureCenter({
    export: plainPage("<h1>Export the file</h1>"),
  }, async ({ center, capture }) => {
    const [first] = await capture();
    await rm(join(center, "images", first.hash));
    const [missing] = await capture();
    assert.equal(missing.change, "new");
    assert.equal(missing.hash, first.hash);
    assert.equal(createHash("sha256").update(await readFile(join(center, "images", first.hash))).digest("hex"), first.hash);

    await writeFile(join(center, "images", first.hash), "not a picture");
    await writeFile(join(center, "export.html"), plainPage("<h1>Export the report</h1>"));
    const [damaged] = await capture();
    assert.equal(damaged.change, "new");
    assert.notEqual(damaged.hash, first.hash);
  });
});

test("The sample center's screenshot list captures two new slots, then two unchanged slots", async () => {
  const root = await mkdtemp(join(tmpdir(), "folio-sample-capture-"));
  try {
    const center = join(root, "sample-center");
    await cp("demo/sample-center", center, { recursive: true });
    const recipe = join(center, "screenshots.json");
    const slotKeys = (slots) => slots.map((slot) => [slot.article, slot.field]);
    const expected = [
      ["folio-publish-a-help-center", "screenshot"],
      ["folio-review-a-draft", "screenshot"],
    ];

    const first = await captureScreenshot({ center, recipe });
    assert.deepEqual(first.failures, []);
    assert.deepEqual(slotKeys(first.slots), expected);
    assert.deepEqual(first.slots.map((slot) => slot.change), ["new", "new"]);
    assert.notEqual(first.slots[0].hash, first.slots[1].hash);

    const second = await captureScreenshot({ center, recipe });
    assert.deepEqual(second.failures, []);
    assert.deepEqual(slotKeys(second.slots), expected);
    assert.deepEqual(second.slots.map((slot) => slot.change), ["unchanged", "unchanged"]);
    assert.deepEqual(second.slots.map((slot) => slot.hash), first.slots.map((slot) => slot.hash));

    for (const page of ["publish-home.html", "review.html"]) {
      const html = await readFile(join("demo/sample-center/pages", page), "utf8");
      assert.doesNotMatch(html, /<script|<link|\bsrc=|url\(|@import|https?:/iu, page);
    }
    const allowlist = JSON.parse(await readFile("demo/package-allowlist.json", "utf8"));
    assert.equal(allowlist.files.some((file) => file.startsWith("sample-center/pages/")), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("A screenshot slot keeps a valid checked date outside the publication revision", async () => {
  assert.equal(checkedDate("2026-02-28"), "2026-02-28");
  assert.equal(checkedDate("2026-02-30"), "");
  assert.equal(checkedDate("yesterday"), "");
  assert.equal(daysBetween("2025-11-02", "2026-12-14"), 407);
  assert.equal(daysBetween("2026-03-07", "2026-03-09"), 2);
  assert.equal(localDate(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
  const hash = "a".repeat(64);
  const parsed = parseScreenshotSlots(JSON.stringify({
    version: 1,
    slots: [
      { article: "billing", field: "screenshot", alt: "Invoice", hash, checked: "yesterday" },
      { article: "reset", step: "send", alt: "Send", hash, checked: "2026-12-01" },
    ],
  })).slots;
  assert.deepEqual(parsed, [
    { alt: "Invoice", article: "billing", hash, field: "screenshot" },
    { alt: "Send", article: "reset", hash, step: "send", checked: "2026-12-01" },
  ]);
  const written = JSON.parse(serializeScreenshotSlots(parsed));
  assert.equal(written.version, 1);
  assert.equal(written.slots[1].checked, "2026-12-01");
  assert.equal(Object.hasOwn(written.slots[0], "checked"), false);
  const dated = [{ alt: "Send", article: "reset", hash, step: "send", checked: "2026-12-01" }];
  const later = [{ ...dated[0], checked: "2026-12-14" }];
  assert.deepEqual(revisionScreenshots(dated, "reset"), [{ alt: "Send", hash, step: "send" }]);
  const article = { id: "reset", path: "/help/reset", title: "Reset", category: "Account", document: centerParagraph("Reset.") };
  assert.equal(
    publicationCanonicalJSON({ ...article, screenshots: revisionScreenshots(dated, "reset") }),
    publicationCanonicalJSON({ ...article, screenshots: revisionScreenshots(later, "reset") }),
  );
});

// Reads one article's Review row from a center folder, and marks or restores it the way Review does.
const reviewRow = (center, id, pictures = () => ({})) => {
  const filesystem = createNodeCenterFilesystem(center.center);
  const read = async () => {
    const opened = await openCenterFolder({ filesystem, imageStore: emptyImageStore });
    assert.equal(opened.ok, true);
    const article = opened.articles.find((item) => item.id === id);
    const rows = await centerReviewQueue({ articles: opened.articles, ...pictures() });
    return { stored: article.metadata.dismissed || null, row: rows.find((item) => item.id === id) };
  };
  const mark = async (restore = false) => {
    const { stored, row } = await read();
    const saved = await saveCenterDismissal({ filesystem, id, dismissed: withDismissal(stored, row.proposal, restore) });
    assert.equal(saved.ok, true);
    return read();
  };
  return { read, mark };
};

test("A new release change brings back a row whose older shared fact was marked not relevant", async () => {
  const shared = "Uploads are limited to ten files.";
  const added = "Reports use the account time zone.";
  const center = await factCenter({
    uploads: [paragraph("Choose a file to add.")],
    limits: [paragraph("Each plan has limits.")],
  });
  const size = { id: "upload-size", kind: "limit", statement: shared, articles: ["uploads", "limits"] };
  const zone = { id: "report-zone", kind: "default", statement: added, articles: ["uploads"] };
  const { read, mark } = reviewRow(center, "uploads");
  const release = (version, source) => center.release({
    version,
    summary: "The upload limit is stated again.",
    changes: ["The upload limit did not change."],
    ...source,
  });
  try {
    await center.write([size]);
    const first = center.draft("1.0.1");
    assert.equal(first.status, 0, first.stderr);
    assert.equal((await read()).row.dismissed, false);
    assert.equal((await mark()).row.dismissed, true);

    // The same sentence in a later release is still the change that was marked, however the release names it.
    const again = await release("1.0.2", { facts: [{ id: size.id, change: shared, articles: size.articles }] });
    assert.equal(again.status, 0, again.stderr);
    assert.equal((await read()).row.dismissed, true);
    const named = await release("1.0.3", { updates: [{ id: "uploads", change: shared }] });
    assert.equal(named.status, 0, named.stderr);
    const restated = await read();
    assert.deepEqual(Object.keys(restated.row.proposal.updates), ["1.0.1", "1.0.3"]);
    assert.equal(restated.row.dismissed, true);

    await center.write([size, zone]);
    const second = center.draft("1.0.4");
    assert.equal(second.status, 0, second.stderr);
    assert.ok((await center.raw("uploads")).includes(added));
    assert.equal((await read()).row.dismissed, false);

    // Not relevant covers the new change as well, and Restore clears both.
    assert.equal((await mark()).row.dismissed, true);
    const restored = await mark(true);
    assert.equal(restored.row.dismissed, false);
    assert.equal(restored.stored, null);
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A dismissal covers a release change only when that change or its shared fact was marked", () => {
  const size = "upload-size:aaa";
  const zone = "report-zone:bbb";
  const covers = (dismissed, updates) => proposalDismissed(dismissed, { updates, facts: { "upload-size": Object.values(updates).at(-1) } });
  const one = { updates: { "1.0.1": size }, facts: { "upload-size": size } };
  assert.equal(covers(one, { "1.0.1": size }), true);
  assert.equal(covers(one, { "1.0.1": size, "1.0.2": size }), true);
  assert.equal(covers(one, { "1.0.1": size, "1.0.2": "aaa" }), true);
  assert.equal(covers(one, { "1.0.1": `${zone} ${size}` }), false);
  assert.equal(covers(one, { "1.0.1": size, "1.0.2": zone }), false);
  assert.equal(covers(one, { "1.0.1": size, "1.0.2": `${zone} ${size}` }), false);
  assert.equal(proposalDismissed(one, { updates: { "1.0.1": size, "1.0.2": zone }, facts: { "upload-size": size } }), false);

  // A shared fact marked beside another change covers only its own sentence.
  const both = { updates: { "1.0.1": `${zone} ${size}` }, facts: { "upload-size": `${zone} ${size}` } };
  assert.equal(covers(both, { "1.0.1": `${zone} ${size}`, "1.0.2": size }), true);
  assert.equal(covers(both, { "1.0.1": `${zone} ${size}`, "1.0.2": "report-zone:ccc" }), false);

  // A fact that changed and was marked again does not cover the sentence it had before.
  const changed = { updates: { "1.0.1": size, "1.0.2": "upload-size:ddd" }, facts: { "upload-size": "upload-size:ddd" } };
  assert.equal(covers(changed, { "1.0.1": size, "1.0.2": "upload-size:ddd" }), true);
  assert.equal(covers(changed, { "1.0.1": size, "1.0.2": "upload-size:ddd", "1.0.3": size }), false);

  // Receipts written before fact ids were recorded hold the digest alone.
  const older = { updates: { "1.0.1": "aaa" }, facts: { "upload-size": "aaa" } };
  assert.equal(covers(older, { "1.0.1": "aaa", "1.0.2": size }), true);
  assert.equal(covers(older, { "1.0.1": "aaa", "1.0.2": zone }), false);

  for (const proposal of [{ inbox: { "reset.md": "ccc" } }, { screenshots: "ddd" }, { checked: "2025-11-08" }, { revision: "eee" }]) {
    assert.equal(proposalDismissed(withDismissal(one, proposal), proposal), true);
    assert.equal(proposalDismissed(one, proposal), false);
  }
});

// Marks a row, drafts a release change on the article, and checks that the row returns, can be marked again, and can be restored.
const releaseAfterDismissal = async (center, { read, mark }, changeSource) => {
  const zone = "Reports use the account time zone.";
  assert.equal((await read()).row.dismissed, false);
  assert.equal((await mark()).row.dismissed, true);

  await center.write([{ id: "report-zone", kind: "default", statement: zone, articles: ["uploads"] }]);
  const drafted = center.draft("1.0.1");
  assert.equal(drafted.status, 0, drafted.stderr);
  assert.ok((await center.raw("uploads")).includes(zone));
  assert.equal((await read()).row.dismissed, false);

  assert.equal((await mark()).row.dismissed, true);
  assert.equal(center.draft("1.0.1").status, 0);
  assert.equal((await read()).row.dismissed, true);
  const restored = await mark(true);
  assert.equal(restored.row.dismissed, false);
  assert.equal(restored.stored, null);

  // A new inbox file or a captured picture still brings the row back.
  assert.equal((await mark()).row.dismissed, true);
  await changeSource();
  assert.equal((await read()).row.dismissed, false);
  assert.equal((await mark()).row.dismissed, true);
};

// A center with one article that has never been approved.
const unapprovedCenter = async (metadata = {}) => {
  const center = await factCenter({ uploads: [] });
  const review = JSON.parse(centerReviewJSON({ id: "uploads", title: "Uploads", document: centerParagraph("Choose a file to add.") }));
  await writeFile(center.path("uploads"), JSON.stringify({ ...review, publishable: true, ...metadata }));
  return center;
};

test("A new release change brings back a row marked not relevant for its inbox file", async () => {
  const center = await unapprovedCenter({ inbox_source: { file: "uploads.md", input: "first" } });
  const setInput = async (input) => {
    const review = JSON.parse(await center.raw("uploads"));
    review.inbox_source.input = input;
    await writeFile(center.path("uploads"), JSON.stringify(review));
  };
  try {
    await releaseAfterDismissal(center, reviewRow(center, "uploads"), () => setInput("second"));
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("A new release change brings back a row marked not relevant for the picture of an unapproved article", async () => {
  const center = await unapprovedCenter();
  const hash = "a".repeat(64);
  let captured = [];
  const review = reviewRow(center, "uploads", () => ({
    slots: [{ alt: "Upload form", article: "uploads", field: "screenshot", hash }],
    verifiedHashes: captured,
  }));
  try {
    assert.equal((await review.read()).row.reason, "Picture missing");
    await releaseAfterDismissal(center, review, () => { captured = [hash]; });
  } finally {
    await rm(center.temporary, { recursive: true, force: true });
  }
});

test("Marking a picture not relevant leaves the release changes in approved words alone", async () => {
  const base = {
    id: "uploads", path: "/help/uploads", title: "Uploads", category: "Help",
    document: centerParagraph("Uploads are limited to ten files."), publishable: true,
  };
  const hash = "a".repeat(64);
  const [row] = await centerReviewQueue({
    articles: [{
      ...base,
      approvedRevision: publicationRevision(base),
      releaseNotice: { updates: { "1.0.1": "upload-size:aaa" }, facts: { "upload-size": { version: "1.0.1", articles: ["limits", "uploads"] } } },
    }],
    slots: [{ alt: "Upload form", article: "uploads", field: "screenshot", hash }],
    verifiedHashes: [hash],
  });
  assert.equal(row.reason, "Picture");
  assert.deepEqual(Object.keys(row.proposal), ["screenshots"]);
});

test("Review lists an approved article whose picture was not checked in a year", async () => {
  assert.equal(PICTURE_AGE_DAYS, 365);
  const hash = "b".repeat(64);
  const base = {
    id: "billing",
    path: "/help/billing",
    title: "Billing",
    category: "Account",
    document: centerParagraph("Read an invoice."),
    publishable: true,
  };
  const screenshots = [{ alt: "Invoice", hash, field: "screenshot" }];
  const approvedRevision = await sha256Hex(publicationCanonicalJSON({ ...base, screenshots }));
  const slotOn = (checked) => [{ alt: "Invoice", article: "billing", hash, field: "screenshot", ...(checked ? { checked } : {}) }];
  const queue = (checked, dismissed = null) => centerReviewQueue({
    articles: [{ ...base, approvedRevision, dismissed }],
    slots: slotOn(checked),
    verifiedHashes: [hash],
    today: "2026-12-14",
  });
  const aged = await queue("2025-11-09");
  assert.deepEqual(aged, [{
    id: "billing",
    title: "Billing",
    status: "aged",
    reason: "Not checked since 2025-11-09",
    picture: null,
    dismissed: false,
    proposal: { checked: "2025-11-09" },
  }]);
  assert.deepEqual(await queue("2026-02-17"), []);
  assert.deepEqual(await queue(""), []);

  const dismissed = withDismissal(null, aged[0].proposal);
  assert.deepEqual(dismissed, { checked: "2025-11-09" });
  assert.equal((await queue("2025-11-09", dismissed))[0].dismissed, true);
  assert.equal((await queue("2025-10-01", dismissed))[0].dismissed, false);
  assert.equal(proposalDismissed(dismissed, { checked: "2025-10-01" }), false);
  assert.equal(withDismissal(dismissed, aged[0].proposal, true), null);
});

test("Documentation Health separates reader evidence, draft accuracy and revision approval", async () => {
  const { documentationHealth, workflowEntries } = await import("./scripts/documentation-health.js");
  const statement = "A share link stops working after 4 hours.";
  const earlier = statement.replace("4", "6");
  const fact = { id: "expiry", statement, replaces: [earlier], articles: ["links", "limits"], kind: "limit" };
  const entries = workflowEntries({ version: 1, entries: [fact] });
  const copy = (text) => ({ document: { type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text }] },
  ] } });
  const input = { id: "links", entries, draft: copy(statement), draftRevision: "new",
    published: copy(earlier), publishedRevision: "old", approvedRevision: "old" };
  const check = (changes = {}) => documentationHealth({ ...input, ...changes });
  assert.equal(check().readers.accuracy, "outdated");
  assert.equal(check().readers.findings[0].earlier, earlier);
  assert.equal(check().draft.accuracy, "current");
  assert.equal(check().publication, "needs-approval");
  assert.equal(check({ approvedRevision: "new" }).publication, "ready-to-publish");
  assert.equal(check({ publishedRevision: "new", published: input.draft }).publication, "published");
  assert.equal(check({ published: undefined }).readers.accuracy, "unknown");
  assert.equal(check({ draftRevision: undefined }).publication, "unknown");
  assert.equal(check({ id: "other" }).draft.accuracy, "untracked");
  assert.equal(check({ id: "limits", draft: copy(earlier + " " + statement) }).draft.accuracy, "outdated");
  assert.equal(check({ draft: copy(statement.replace("4", "3")) }).draft.accuracy, "needs-checking");
  assert.equal(check({ draft: copy("Try another link.") }).draft.accuracy, "needs-checking");
  assert.throws(() => workflowEntries({ version: 1, entries: [fact, fact] }), /once/);
  const { build } = await import("esbuild");
  await build({ entryPoints: ["scripts/documentation-health.js"], bundle: true, platform: "browser", write: false });
});

const DESIGN_SAMPLE_HASH = "5d3436200e616a5045344d191cd8c362e1b0e98934407655954cbe3a9b1de1fa";
const designFixture = async (name) => JSON.parse(await readFile(join("test-fixtures", "design", name), "utf8"));

const copyDesignSample = async (center) => {
  await cp(resolve("demo/sample-center"), center, { recursive: true });
};

const diskIgnoresCase = async (directory) => {
  const lower = join(directory, "folio-case-probe");
  const upper = join(directory, "FOLIO-CASE-PROBE");
  await writeFile(lower, "probe");
  try {
    await readFile(upper);
    return true;
  } catch {
    return false;
  } finally {
    await rm(lower, { force: true });
    await rm(upper, { force: true });
  }
};

const publishDesignCenter = (center, out, extra = [], publisher = resolve("scripts/publish-center.mjs")) => {
  const result = spawnSync(process.execPath, [publisher, "--center", center, "--out", out, ...extra], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
};

const readDesignPage = async (out, path) => {
  const relative = path === "/" ? "index.html" : `${path.replace(/^\//u, "")}/index.html`;
  try {
    return await readFile(join(out, relative), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") throw new Error(`missing published page for ${path}`);
    throw error;
  }
};

const designFileDigests = async (out) => {
  const files = await publicFiles(out);
  const hashes = {};
  for (const file of files) hashes[file] = createHash("sha256").update(await readFile(join(out, file))).digest("hex");
  return { files, hashes };
};

const assertDesignCheckLeavesOutputEmpty = (center, out, extra = []) => {
  const checked = spawnPublishCenter(center, out, ["--check", ...extra]);
  assert.equal(checked.status, 0, checked.stderr);
  return readdir(out).then((names) => assert.deepEqual(names, []));
};

test("D01 T0 pins the untouched sample center theme contract", async () => {
  const expected = await designFixture("t0-sample.json");
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await assertDesignCheckLeavesOutputEmpty(center, out, ["--base", base]);
      const report = publishDesignCenter(center, out, ["--base", base]);
      assert.deepEqual(report.published.map(({ id }) => id), expected.publishedIds);
      assert.deepEqual(report.skipped, expected.skipped);
      assert.deepEqual(report.theme, expected.theme);
      const published = await designFileDigests(out);
      assert.deepEqual(published.files, expected.files);
      assert.deepEqual(published.hashes, expected.hashes[base]);
      const publicCopy = await publicText(out);
      for (const title of expected.privateTitles) assert.equal(publicCopy.includes(title), false);
      const home = await readDesignPage(out, "/");
      assert.match(home, new RegExp(`--folio-background: ${expected.background}`));
      assert.match(home, /Georgia/);
      assert.match(home, /class="layout-stack"/);
      assert.doesNotMatch(home, /class="site-logo"/);
      assert.match(home, /data-center-search/);
      if (base === "/help/") assert.match(home, /href="\/help\/save-a-draft"/);
      const category = await readDesignPage(out, "/categories/writing");
      assert.match(category, /class="layout-stack"/);
      const article = await readDesignPage(out, "/save-a-draft");
      assert.match(article, /Save a draft in Minimus Folio/);
      const notFound = await readFile(join(out, "404.html"), "utf8");
      assert.match(notFound, /--folio-background: #f2ead3/);
      const repeat = publishDesignCenter(center, out, ["--base", base]);
      assert.deepEqual(repeat.changes.articles, { added: [], updated: [], removed: [] });
      assert.deepEqual(repeat.changes.files, { added: [], updated: [], removed: [] });
    });
  }
});

test("D01 T1 pins versionless and v1 theme output at both bases", async () => {
  const themeBody = {
    background: "#abcdef",
    text: "#111111",
    link: "#222222",
    font: "sans",
    logo: DESIGN_SAMPLE_HASH,
  };
  for (const base of ["/", "/help/"]) {
    for (const layout of ["stack", "sidebar", "preview"]) {
      for (const version of [undefined, 1]) {
        await withPublishDirs(async (center, out) => {
          await copyDesignSample(center);
          const theme = { ...themeBody, layout, ...(version ? { version } : {}) };
          await writeFile(join(center, "theme.json"), `${JSON.stringify(theme, null, 2)}\n`);
          await assertDesignCheckLeavesOutputEmpty(center, out, ["--base", base]);
          const report = publishDesignCenter(center, out, ["--base", base]);
          assert.equal(report.theme.source, "theme.json");
          assert.equal(report.theme.font, "sans");
          assert.equal(report.theme.layout, layout);
          assert.equal(report.theme.logo, true);
          for (const path of ["/", "/categories/writing", "/save-a-draft"]) {
            const html = await readDesignPage(out, path);
            assert.match(html, /--folio-background: #abcdef/);
            assert.match(html, /--folio-text: #111111/);
            assert.match(html, /--folio-link: #222222/);
            assert.match(html, /system-ui, sans-serif/);
            assert.match(html, new RegExp(`class="layout-${layout}"`));
            assert.match(html, /class="site-logo"/);
            assert.match(html, /rel="canonical"/);
            assert.match(html, /data-center-search/);
          }
          const notFound = await readFile(join(out, "404.html"), "utf8");
          assert.match(notFound, /--folio-background: #abcdef/);
          assert.match(notFound, new RegExp(`class="layout-${layout}"`));
          assert.match(notFound, /data-center-search/);
          const again = publishDesignCenter(center, out, ["--base", base]);
          assert.deepEqual(again.changes.files, { added: [], updated: [], removed: [] });
        });
      }
    }
  }
});

test("D01 T2 pins logo case and missing-image behavior", async () => {
  const disagreements = await designFixture("adapter-disagreements.json");
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      const filesystem = createNodeCenterFilesystem(center);
      const sampleBytes = await readFile(join(center, "images", DESIGN_SAMPLE_HASH));
      await writeFile(join(center, "theme.json"), JSON.stringify({ logo: DESIGN_SAMPLE_HASH.toUpperCase() }));
      const browser = await readCenterTheme(filesystem);
      assert.equal(browser.values.logo, DESIGN_SAMPLE_HASH.toUpperCase());
      assert.equal(disagreements.uppercaseLogo.browserKeepsUppercase, true);
      const upper = publishDesignCenter(center, out, ["--base", base]);
      assert.equal(upper.theme.logo, false);
      assert.equal(disagreements.uppercaseLogo.cliAcceptsUppercase, false);
      assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /class="site-logo"/);

      await writeFile(join(center, "theme.json"), JSON.stringify({ logo: DESIGN_SAMPLE_HASH }));
      const lower = publishDesignCenter(center, out, ["--base", base]);
      assert.equal(lower.theme.logo, true);
      assert.match(await readFile(join(out, "index.html"), "utf8"), /class="site-logo"/);

      const caseInsensitive = await diskIgnoresCase(center);
      if (!caseInsensitive) {
        await rename(join(center, "images", DESIGN_SAMPLE_HASH), join(center, "images", DESIGN_SAMPLE_HASH.toUpperCase()));
        const upperFile = publishDesignCenter(center, out, ["--base", base]);
        assert.equal(upperFile.theme.logo, false);
        assert.equal(disagreements.uppercaseLogo.uppercaseFilenameIsMissing, true);
        await rename(join(center, "images", DESIGN_SAMPLE_HASH.toUpperCase()), join(center, "images", DESIGN_SAMPLE_HASH));
      }

      await writeFile(join(center, "theme.json"), JSON.stringify({ logo: "a".repeat(64) }));
      const missing = publishDesignCenter(center, out, ["--base", base]);
      assert.equal(missing.theme.logo, false);
      assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /class="site-logo"/);

      await writeFile(join(center, "theme.json"), JSON.stringify({ logo: DESIGN_SAMPLE_HASH }));
      await writeFile(join(center, "images", DESIGN_SAMPLE_HASH), Buffer.concat([sampleBytes, Buffer.from("x")]));
      const changed = publishDesignCenter(center, out, ["--base", base]);
      assert.equal(changed.theme.logo, false);
      assert.equal(changed.omittedImages.some((image) => image.reason === disagreements.changedLogoBytes.reason), true);
      await writeFile(join(center, "images", DESIGN_SAMPLE_HASH), sampleBytes);

      await writeFile(join(center, "images", DESIGN_SAMPLE_HASH), Buffer.from("not-an-image"));
      const unknown = publishDesignCenter(center, out, ["--base", base]);
      assert.equal(unknown.theme.logo, false);
      await writeFile(join(center, "images", DESIGN_SAMPLE_HASH), sampleBytes);

      await writeFile(join(center, "logo.png"), sampleBytes);
      await writeFile(join(center, "theme.json"), JSON.stringify({ logo: disagreements.filenameFallback.logoName }));
      const fallbackBrowser = await readCenterTheme(filesystem);
      assert.equal(fallbackBrowser.values.logo, disagreements.filenameFallback.logoName);
      const fallback = publishDesignCenter(center, out, ["--base", base]);
      assert.equal(fallback.theme.logo, disagreements.filenameFallback.cliAcceptsFilename);
      assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /logo\.png/);

      await writeFile(join(center, "theme.json"), JSON.stringify({ logo: DESIGN_SAMPLE_HASH }));
      if (process.getuid?.() !== 0) {
        const imagePath = join(center, "images", DESIGN_SAMPLE_HASH);
        await chmod(imagePath, 0);
        try {
          const blocked = spawnPublishCenter(center, out, ["--base", base]);
          assert.notEqual(blocked.status, 0);
          assert.match(blocked.stderr, /EACCES|permission denied/i);
        } finally {
          await chmod(imagePath, 0o644);
        }
      }

      const saved = await guardedThemeSave({
        filesystem,
        background: "#abcdef",
        text: "#111111",
        link: "#222222",
        font: "sans",
        layout: "stack",
        logo: DESIGN_SAMPLE_HASH.toUpperCase(),
      });
      assert.equal(saved.theme.logo, DESIGN_SAMPLE_HASH);
      assert.equal(disagreements.uppercaseLogo.saveLowercasesWhenPresent, true);
    });
  }
});

test("D01 T3 pins raw browser values against cleaned CLI output", async () => {
  const disagreements = await designFixture("adapter-disagreements.json");
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      const raw = { background: "red", font: "bogus", layout: "canvas", css: "body{color:red}" };
      await writeFile(join(center, "theme.json"), JSON.stringify(raw));
      const browser = await readCenterTheme(createNodeCenterFilesystem(center));
      assert.equal(browser.values.background, disagreements.invalidBackground.browserRaw);
      assert.equal(browser.values.font, "serif");
      assert.equal(browser.values.layout, "stack");
      assert.equal(disagreements.invalidBackground.firstDivergentField, "background");
      assert.match(browser.notes.join(" "), /Background is not a six-digit hex color/);
      assert.match(browser.notes.join(" "), /Font stayed serif/);
      assert.match(browser.notes.join(" "), /Layout stayed stack/);
      assert.match(browser.notes.join(" "), /Other theme settings are left out/);
      assert.equal(disagreements.extraCssKey.browserNotesExtraKeys, true);
      await assertDesignCheckLeavesOutputEmpty(center, out, ["--base", base]);
      const report = publishDesignCenter(center, out, ["--base", base]);
      assert.equal(report.theme.source, "theme.json");
      assert.equal(report.theme.font, "serif");
      assert.equal(report.theme.layout, "stack");
      const home = await readFile(join(out, "index.html"), "utf8");
      assert.match(home, new RegExp(`--folio-background: ${disagreements.invalidBackground.cliEffective}`));
      assert.doesNotMatch(home, /body\{color:red\}/);
      assert.equal(disagreements.extraCssKey.cliIgnoresSilently, true);
      const beforeSave = await readFile(join(center, "theme.json"));
      const saved = await guardedThemeSave({
        filesystem: createNodeCenterFilesystem(center),
        ...browser.values,
      });
      assert.equal(saved.ok, false);
      assert.equal(saved.wrote, false);
      assert.deepEqual(await readFile(join(center, "theme.json")), beforeSave);
    });
  }
});

test("D01 T4 pins unreadable and future theme files without rewriting them on read", async () => {
  const cases = [
    ["missing", null],
    ["empty", ""],
    ["array", "[]"],
    ["null", "null"],
    ["malformed", "{"],
    ["version-9", JSON.stringify({ version: 9, background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "sidebar", logo: "" })],
    ["string-version", JSON.stringify({ version: "1", background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "stack", logo: "" })],
    ["nested-v2", JSON.stringify({ version: 2, appearance: { background: "#abcdef" } })],
  ];
  for (const base of ["/", "/help/"]) {
    for (const [name, contents] of cases) {
      await withPublishDirs(async (center, out) => {
        await copyDesignSample(center);
        if (contents !== null) await writeFile(join(center, "theme.json"), contents);
        const before = contents;
        const browser = await readCenterTheme(createNodeCenterFilesystem(center));
        if (contents === null) {
          const report = publishDesignCenter(center, out, ["--base", base]);
          assert.equal(report.theme.source, "default");
          assert.match(await readFile(join(out, "index.html"), "utf8"), /--folio-background: #f2ead3/);
        } else {
          const blocked = spawnSync(process.execPath, [resolve("scripts/publish-center.mjs"), "--center", center, "--out", out, "--base", base], { encoding: "utf8" });
          assert.equal(blocked.status, 1, blocked.stderr || blocked.stdout);
          const report = JSON.parse(blocked.stdout);
          assert.equal(typeof report.theme.blocked, "string");
          assert.equal(await readFile(join(center, "theme.json"), "utf8"), before);
          await assert.rejects(readFile(join(out, "index.html"), "utf8"));
          const checked = spawnSync(process.execPath, [resolve("scripts/publish-center.mjs"), "--center", center, "--out", out, "--base", base, "--check"], { encoding: "utf8" });
          assert.equal(checked.status, 0, checked.stderr || checked.stdout);
          assert.match(JSON.parse(checked.stdout).theme.blocked, /unchanged|Repair|restore|64 KiB|JSON|object|newer|supported/i);
        }
      });
    }
    const oversized = `${JSON.stringify({ background: "#abcdef", padding: "x".repeat(70_000) })}\n`;
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "theme.json"), oversized);
      const blocked = spawnSync(process.execPath, [resolve("scripts/publish-center.mjs"), "--center", center, "--out", out, "--base", base], { encoding: "utf8" });
      assert.equal(blocked.status, 1, blocked.stderr || blocked.stdout);
      assert.match(JSON.parse(blocked.stdout).theme.blocked, /64 KiB/);
      assert.equal(await readFile(join(center, "theme.json"), "utf8"), oversized);
      await assert.rejects(readFile(join(out, "index.html"), "utf8"));
    });
  }
});

test("D01 T5 keeps the unpublished related-title warning after public links omit the draft", async () => {
  const expected = await designFixture("t5-related-canary.json");
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      const savePath = join(center, "articles", "folio-save-a-draft.json");
      const reviewPath = join(center, "articles", "folio-review-a-draft.json");
      const save = JSON.parse(await readFile(savePath, "utf8"));
      const review = JSON.parse(await readFile(reviewPath, "utf8"));
      save.related = [expected.unpublishedId];
      review.article.title = expected.canary;
      await writeFile(savePath, `${JSON.stringify(save, null, 2)}\n`);
      await writeFile(reviewPath, `${JSON.stringify(review, null, 2)}\n`);
      const report = publishDesignCenter(center, out, ["--base", base]);
      assert.deepEqual(report.linkWarnings, [{
        source: { id: "folio-save-a-draft", path: "/save-a-draft", title: "Save a draft in Minimus Folio" },
        linkText: expected.canary,
        destination: "/review-a-draft",
        reason: expected.warningReason,
      }]);
      const guide = await readDesignPage(out, "/save-a-draft");
      const articles = await readFile(join(out, "articles.json"), "utf8");
      const search = await readFile(join(out, "search-index.js"), "utf8");
      const sitemap = await readFile(join(out, "sitemap.xml"), "utf8");
      assert.equal(guide.includes(expected.canary), expected.presentInPublishedGuide);
      assert.equal(articles.includes(expected.canary), expected.presentInArticlesJson);
      assert.equal(search.includes(expected.canary), expected.presentInSearch);
      assert.equal(sitemap.includes(expected.canary), expected.presentInSitemap);
      await assert.rejects(readDesignPage(out, "/review-a-draft"), /missing published page/);
    });
  }
});

const publicBytesContain = async (out, needle) => {
  for (const file of await publicFiles(out)) {
    if ((await readFile(join(out, file))).includes(needle)) return true;
  }
  return false;
};

test("D04 related links omit unpublished titles and keep private warnings", async () => {
  const expected = await designFixture("t5-related-canary.json");
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      const savePath = join(center, "articles", "folio-save-a-draft.json");
      const reviewPath = join(center, "articles", "folio-review-a-draft.json");
      const save = JSON.parse(await readFile(savePath, "utf8"));
      const review = JSON.parse(await readFile(reviewPath, "utf8"));
      save.related = [expected.unpublishedId, "folio-publish-a-help-center"];
      review.article.title = expected.canary;
      await writeFile(savePath, `${JSON.stringify(save, null, 2)}\n`);
      await writeFile(reviewPath, `${JSON.stringify(review, null, 2)}\n`);
      const report = publishDesignCenter(center, out, ["--base", base]);
      assert.deepEqual(report.linkWarnings, [{
        source: { id: "folio-save-a-draft", path: "/save-a-draft", title: "Save a draft in Minimus Folio" },
        linkText: expected.canary,
        destination: "/review-a-draft",
        reason: expected.warningReason,
      }]);
      const guide = await readDesignPage(out, "/save-a-draft");
      assert.match(guide, /Publish a help center from Minimus Folio/);
      assert.equal(guide.includes(expected.canary), false);
      assert.equal(await publicBytesContain(out, expected.canary), expected.presentInPublicBytes);
      const blockedOut = `${out}-blocked`;
      await mkdir(blockedOut);
      const blocked = await publishCenter({ center, out: blockedOut, base, blockOnWarnings: true });
      assert.deepEqual(blocked.blockers, [{ reason: "publish policy blocks link or image warnings" }]);
      assert.equal(blocked.linkWarnings[0].linkText, expected.canary);
      await rm(blockedOut, { recursive: true, force: true });
    });
  }

  await withPublishDirs(async (center, out) => {
    const source = { id: "cash", path: "/help/cash", title: "Cash and accrual" };
    await writeFile(join(center, "articles", "cash.json"), publishReviewJSON({
      id: source.id,
      title: source.title,
      body: "Cash records money when it moves. Ask billing about a missing page.",
      publishable: true,
      related: ["modes", "inbox-which-mode", "/help/missing", "cash"],
    }));
    await writeFile(join(center, "articles", "modes.json"), publishReviewJSON({
      id: "modes",
      title: "Cash mode",
      body: "Cash mode records money when it moves.",
      publishable: true,
    }));
    await writeFile(join(center, "articles", "inbox-which-mode.json"), publishReviewJSON({
      id: "inbox-which-mode",
      title: "Which mode to open",
      body: "Open a forecast in cash mode.",
      publishable: false,
    }));
    await writeFile(join(center, "catalog.json"), JSON.stringify({
      title: "Money Help",
      articles: [
        centerRow(source.id, source.path, "Forecast"),
        centerRow("modes", "/help/modes", "Forecast"),
        centerRow("inbox-which-mode", "/help/which-mode", "Forecast"),
      ],
    }));
    const first = runPublishCenter(center, out, ["--base", "/docs/"]);
    const renamed = JSON.parse(await readFile(join(center, "articles", "modes.json"), "utf8"));
    renamed.article.title = "Renamed cash mode";
    await writeFile(join(center, "articles", "modes.json"), `${JSON.stringify(renamed, null, 2)}\n`);
    const cash = JSON.parse(await readFile(join(center, "articles", "cash.json"), "utf8"));
    cash.related = ["modes", "/help/old-modes", "inbox-which-mode", "/help/missing", "cash"];
    await writeFile(join(center, "articles", "cash.json"), `${JSON.stringify(cash, null, 2)}\n`);
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    catalog.articles.find((row) => row.id === "modes").movedFrom = ["/help/old-modes"];
    await writeFile(join(center, "catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`);
    const report = runPublishCenter(center, out, ["--base", "/docs/"]);
    assert.deepEqual(first.linkWarnings.map(({ destination }) => destination), ["/help/which-mode", "/help/missing"]);
    assert.deepEqual(report.linkWarnings, [
      { source, linkText: "Which mode to open", destination: "/help/which-mode", reason: "target is not publishable" },
      { source, linkText: "/help/missing", destination: "/help/missing", reason: "target is missing from the published site" },
    ]);
    const page = await readFile(join(out, "help/cash/index.html"), "utf8");
    assert.match(page, /<a href="\/docs\/help\/modes">Renamed cash mode<\/a>/);
    assert.equal(page.includes("Which mode to open"), false);
    assert.equal(page.includes("/docs/help/which-mode"), false);
    assert.equal(page.includes("/docs/help/missing"), false);
    assert.equal(page.includes("/docs/help/old-modes"), false);
    assert.match(page, /Ask billing about a missing page/);
    const listed = JSON.parse(await readFile(join(out, "articles.json"), "utf8"));
    assert.equal(listed.articles.find((item) => item.id === "cash").body.includes("Which mode to open"), false);
  });

  await withPublishDirs(async (center, out) => {
    const live = { id: "share", path: "/help/share", title: "Share a file", body: "A link lasts 6 hours." };
    const reset = {
      id: "reset", path: "/help/reset", title: "Reset a password", body: "The email takes five minutes.", related: ["share"],
    };
    await writeCenterArticles(center, [live, reset]);
    for (const id of ["share", "reset"]) await approveCenterArticle({ center, id });
    const policy = { center, out, requireApproval: true };
    await publishCenter(policy);
    await writeCenterArticles(center, [{ ...live, title: "Draft share title" }, reset]);
    await approveCenterArticle({ center, id: "reset" });
    const held = await publishCenter(policy);
    assert.equal(held.held[0].page, "kept");
    const page = await readFile(join(out, "help/reset/index.html"), "utf8");
    assert.match(page, /<a href="\/help\/share">Share a file<\/a>/);
    assert.equal(page.includes("Draft share title"), false);
  });
});

test("D01 approval bytes stay unchanged across a theme-only republish and rollback restores the prior site", async () => {
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    await approveCenterArticle({ center, id: "folio-save-a-draft" });
    const approvedDir = join(center, ".folio-approved");
    const approvedBefore = Object.fromEntries(await Promise.all((await readdir(approvedDir)).sort().map(async (name) => (
      [name, await readFile(join(approvedDir, name))]
    ))));
    const catalogBefore = await readFile(join(center, "catalog.json"));
    publishDesignCenter(center, out, ["--base", "/help/"]);
    const firstHome = await readFile(join(out, "index.html"), "utf8");
    await writeFile(join(center, "theme.json"), JSON.stringify({
      version: 1, background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "sidebar", logo: "",
    }));
    const themed = publishDesignCenter(center, out, ["--base", "/help/"]);
    assert.equal(themed.theme.layout, "sidebar");
    const approvedAfter = Object.fromEntries(await Promise.all((await readdir(approvedDir)).sort().map(async (name) => (
      [name, await readFile(join(approvedDir, name))]
    ))));
    assert.deepEqual(Object.keys(approvedAfter), Object.keys(approvedBefore));
    for (const name of Object.keys(approvedBefore)) assert.deepEqual(approvedAfter[name], approvedBefore[name]);
    assert.deepEqual(await readFile(join(center, "catalog.json")), catalogBefore);
    const rollback = spawnRollback(out);
    assert.equal(rollback.status, 0, rollback.stderr);
    assert.equal(await readFile(join(out, "index.html"), "utf8"), firstHome);
  });
});

test("D01 portable publisher matches the source theme contract", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "folio-d01-extracted-"));
  try {
    const artifactDirectory = join(temporary, "artifacts");
    const { archiveName, packageDirectoryName } = await packageDemo({
      buildDirectory: root, artifactDirectory, runBuild: false,
    });
    const extracted = join(temporary, "fresh-extraction");
    await mkdir(extracted);
    execFileSync("tar", ["-xzf", join(artifactDirectory, archiveName), "-C", extracted]);
    const portablePublisher = join(extracted, packageDirectoryName, "publish-center.mjs");
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "theme.json"), JSON.stringify({
        version: 1, background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "preview", logo: DESIGN_SAMPLE_HASH,
      }));
      for (const base of ["/", "/help/"]) {
        const source = publishDesignCenter(center, out, ["--base", base]);
        const portableOut = `${out}-portable`;
        await mkdir(portableOut);
        const portable = publishDesignCenter(center, portableOut, ["--base", base], portablePublisher);
        assert.deepEqual(portable.theme, source.theme);
        const sourceFiles = await designFileDigests(out);
        const portableFiles = await designFileDigests(portableOut);
        assert.deepEqual(portableFiles, sourceFiles);
        await rm(portableOut, { recursive: true, force: true });
      }
    });
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("D01 duplicate catalog paths stay skipped and a missing dark field keeps the v1 page", async () => {
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    catalog.articles[1].path = catalog.articles[0].path;
    await writeFile(join(center, "catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`);
    await writeFile(join(center, "theme.json"), JSON.stringify({
      background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "stack", logo: "",
    }));
    const report = publishDesignCenter(center, out);
    assert.equal(report.skipped.filter((row) => row.reason === "duplicate catalog path").length, 2);
    assert.equal(report.published.some((row) => row.id === "folio-save-a-draft"), false);
    assert.match(await readFile(join(out, "index.html"), "utf8"), /--folio-background: #abcdef/);
    assert.equal(Object.hasOwn(JSON.parse(await readFile(join(center, "theme.json"), "utf8")), "dark"), false);
  });
});

test("D01 read-only theme download keeps the compiled bytes and a mismatched fixture fails", async () => {
  const expected = await designFixture("t0-sample.json");
  const mismatch = await designFixture("mismatch.json");
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    const report = publishDesignCenter(center, out);
    assert.equal(report.published.length, expected.publishedIds.length);
    assert.throws(() => assert.equal(report.published.length, mismatch.publishedCount));
  });
  const downloaded = await saveCenterTheme({
    filesystem: { kind: "picked-files", readFile: async () => null, writeFile: async () => { throw new Error("read only"); }, list: async () => [] },
    background: "#abcdef",
    text: "#111111",
    link: "#222222",
    font: "sans",
    layout: "stack",
    logo: "",
  });
  assert.equal(downloaded.ok, false);
  assert.equal(downloaded.wrote, false);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(downloaded.bytes)), {
    version: 1,
    background: "#abcdef",
    text: "#111111",
    link: "#222222",
    font: "sans",
    layout: "stack",
    logo: "",
  });
});

test("D02 shared codec keeps browser raw values and CLI effective values", async () => {
  const { decodeTheme, resolveTheme, encodeThemeV1 } = await import("./scripts/site-theme.js");
  const source = await readFile("scripts/site-theme.js", "utf8");
  assert.doesNotMatch(source, /from ["']node:/);
  const decoded = decodeTheme(JSON.stringify({
    background: "red",
    font: "bogus",
    layout: "canvas",
    css: "body{color:red}",
  }));
  const resolved = resolveTheme(decoded);
  assert.equal(resolved.raw.background, "red");
  assert.equal(resolved.effective.background, "#f2ead3");
  assert.equal(resolved.effective.font, "serif");
  assert.equal(resolved.effective.layout, "stack");
  assert.equal(resolved.canApply, true);
  const encoded = encodeThemeV1({
    background: "red",
    text: "#111111",
    link: "#222222",
    font: "sans",
    layout: "stack",
    logo: "",
  });
  assert.equal(encoded.theme.background, "#f2ead3");
  assert.equal(encoded.theme.version, 1);
  assert.equal(new TextDecoder().decode(encoded.bytes).endsWith("\n"), true);
});

test("D02 future and damaged theme files stay byte-identical after a refused save", async () => {
  const cases = [
    ["future", JSON.stringify({ version: 9, background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "sidebar", logo: "" })],
    ["malformed", "{"],
    ["empty", ""],
    ["nested", JSON.stringify({ version: 2, appearance: { background: "#abcdef" } })],
  ];
  for (const [name, contents] of cases) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "theme.json"), contents);
      const before = await readFile(join(center, "theme.json"));
      const browser = await readCenterTheme(createNodeCenterFilesystem(center));
      assert.equal(browser.canApply, false, name);
      const saved = await guardedThemeSave({
        filesystem: createNodeCenterFilesystem(center),
        background: "#abcdef",
        text: "#111111",
        link: "#222222",
        font: "sans",
        layout: "stack",
        logo: "",
      });
      assert.equal(saved.ok, false);
      assert.equal(saved.wrote, false);
      assert.deepEqual(await readFile(join(center, "theme.json")), before);
      const blocked = spawnSync(process.execPath, [resolve("scripts/publish-center.mjs"), "--center", center, "--out", out], { encoding: "utf8" });
      assert.equal(blocked.status, 1, blocked.stderr || blocked.stdout);
      const report = JSON.parse(blocked.stdout);
      assert.equal(typeof report.theme.blocked, "string");
      assert.deepEqual(await readFile(join(center, "theme.json")), before);
      await assert.rejects(readFile(join(out, "index.html"), "utf8"));
    });
  }
});

test("D02 portable package includes the shared theme codec", async () => {
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    await writeFile(join(center, "theme.json"), JSON.stringify({
      version: 1, background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "stack", logo: "",
    }));
    const source = publishDesignCenter(center, out);
    const portableOut = `${out}-portable`;
    await mkdir(portableOut);
    const portable = publishDesignCenter(center, portableOut, [], join(root, "publish-center.mjs"));
    assert.deepEqual(portable.theme, source.theme);
    assert.equal(await readFile(join(root, "site-theme.js"), "utf8"), await readFile("scripts/site-theme.js", "utf8"));
    await rm(portableOut, { recursive: true, force: true });
  });
});

test("D03 shared reader frame keeps published bytes and an inert preview", async () => {
  const source = await readFile("scripts/reader-frame.js", "utf8");
  assert.doesNotMatch(source, /from ["']node:/);
  const { renderReaderFrame } = await import("./scripts/reader-frame.js");
  const { build } = await import("esbuild");
  await build({ entryPoints: ["scripts/reader-frame.js"], bundle: true, platform: "browser", write: false });
  const preview = renderReaderFrame({
    title: 'Save "draft"',
    siteTitle: "Help",
    main: "<h1>Save draft</h1>",
    searchSrc: "search-index.js",
    homeHref: "/",
    categoryLinks: "",
    preview: true,
  });
  assert.doesNotMatch(preview, /<script/);
  assert.doesNotMatch(preview, /\bfetch\s*\(/);
  assert.match(preview, /Save &quot;draft&quot;/);
  assert.match(preview, /connect-src 'none'/);
  assert.match(preview, /pointer-events: none/);
  assert.match(preview, /data-center-search disabled/);
  assert.match(preview, /<button type="submit" disabled>/);
  const expected = await designFixture("t0-sample.json");
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      publishDesignCenter(center, out, ["--base", base]);
      const published = await designFileDigests(out);
      assert.deepEqual(published.hashes, expected.hashes[base]);
      const portableOut = `${out}-portable`;
      await mkdir(portableOut);
      publishDesignCenter(center, portableOut, ["--base", base], join(root, "publish-center.mjs"));
      assert.deepEqual(await designFileDigests(portableOut), published);
      assert.equal(await readFile(join(out, "404.html"), "utf8"), await readFile(join(portableOut, "404.html"), "utf8"));
      await rm(portableOut, { recursive: true, force: true });
    });
  }
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    await writeFile(join(center, "theme.json"), JSON.stringify({
      version: 1, background: "#abcdef", text: "#111111", link: "#222222", font: "sans", layout: "sidebar", logo: DESIGN_SAMPLE_HASH,
    }));
    publishDesignCenter(center, out, ["--base", "/help/"]);
    const portableOut = `${out}-portable`;
    await mkdir(portableOut);
    publishDesignCenter(center, portableOut, ["--base", "/help/"], join(root, "publish-center.mjs"));
    assert.equal(await readFile(join(out, "index.html"), "utf8"), await readFile(join(portableOut, "index.html"), "utf8"));
    assert.equal(await readFile(join(out, "404.html"), "utf8"), await readFile(join(portableOut, "404.html"), "utf8"));
    assert.equal(await readFile(join(root, "reader-frame.js"), "utf8"), source);
    await rm(portableOut, { recursive: true, force: true });
  });
});

test("D05 Site Design preview matches published pages and download republishes a disposable copy", async () => {
  const source = await readFile("scripts/reader-content.js", "utf8");
  assert.doesNotMatch(source, /from ["']node:/);
  const { build } = await import("esbuild");
  await build({ entryPoints: ["scripts/reader-content.js"], bundle: true, platform: "browser", write: false });
  await build({ entryPoints: ["ui/design-preview.js"], bundle: true, platform: "browser", write: false });
  const { buildDesignPreviewPage } = await import("./ui/design-preview.js");
  const { compileCenterTheme } = await import("./center-folder.js");

  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    const theme = {
      version: 1,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "sidebar",
      logo: DESIGN_SAMPLE_HASH,
    };
    await writeFile(join(center, "theme.json"), `${JSON.stringify(theme, null, 2)}\n`);
    const before = await readFile(join(center, "theme.json"));
    publishDesignCenter(center, out, ["--base", "/"]);
    const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
    const articles = [];
    for (const row of catalog.articles) {
      const review = JSON.parse(await readFile(join(center, "articles", `${row.id}.json`), "utf8"));
      articles.push({
        id: row.id,
        title: review.article.title,
        path: row.path,
        category: row.category,
        updated: row.updated,
        publishable: review.publishable === true,
        document: review.document.value,
        related: review.related || [],
      });
    }
    const imageSrc = (hash) => hash === DESIGN_SAMPLE_HASH ? `/images/${hash}.png` : "";
    const preview = {
      siteTitle: catalog.title,
      articles,
      theme,
      imageHashes: [DESIGN_SAMPLE_HASH],
      imageSrc,
      logoSrc: imageSrc(DESIGN_SAMPLE_HASH),
      articleId: "folio-save-a-draft",
      categoryName: "Writing",
      categoryDescriptions: catalog.categoryDescriptions,
      helpUrl: catalog.helpUrl,
      siteLinks: catalog.siteLinks,
      locale: catalog.locale,
      description: catalog.description,
    };
    const home = buildDesignPreviewPage({ ...preview, view: "home" });
    const category = buildDesignPreviewPage({ ...preview, view: "category" });
    const article = buildDesignPreviewPage({ ...preview, view: "article" });
    const publishedHome = await readFile(join(out, "index.html"), "utf8");
    const publishedCategory = await readFile(join(out, "categories/writing/index.html"), "utf8");
    const publishedArticle = await readFile(join(out, "save-a-draft/index.html"), "utf8");
    const withoutSearchScript = (html) => html.replace(/<script src="[^"]*search-index\.js"><\/script>\n/u, "");
    const withoutPreviewChrome = (html) => html
      .replace(/  a \{ pointer-events: none; cursor: default; \}\n  form, form \* \{ pointer-events: none; \}\n/u, "")
      .replace(/ data-center-search disabled/u, " data-center-search")
      .replace(/<button type="submit" disabled>/u, "<button type=\"submit\">");
    for (const [previewHtml, publishedHtml] of [[home, publishedHome], [category, publishedCategory], [article, publishedArticle]]) {
      assert.match(previewHtml, /--folio-background: #abcdef/);
      assert.match(publishedHtml, /--folio-background: #abcdef/);
      assert.match(previewHtml, /class="layout-sidebar"/);
      assert.match(publishedHtml, /class="layout-sidebar"/);
      assert.match(previewHtml, /class="site-logo"/);
      assert.match(publishedHtml, /class="site-logo"/);
      assert.doesNotMatch(previewHtml, /<script/);
      assert.match(previewHtml, /pointer-events: none/);
      assert.equal(withoutPreviewChrome(previewHtml), withoutSearchScript(publishedHtml));
    }
    assert.match(home, /<h1>Minimus Folio Help Center<\/h1>/);
    assert.match(publishedHome, /<h1>Minimus Folio Help Center<\/h1>/);
    assert.match(home, /Get help/);
    assert.doesNotMatch(home, /<nav class="breadcrumbs"/);
    assert.match(category, /<h1>Writing<\/h1>/);
    assert.match(article, /<h1>Save a draft in Minimus Folio<\/h1>/);
    assert.equal(article.includes("Review a draft before sharing"), false);

    const compiled = compileCenterTheme({ ...theme, imageHashes: [DESIGN_SAMPLE_HASH] });
    const copy = `${center}-copy`;
    const copyOut = `${out}-copy`;
    await cp(center, copy, { recursive: true });
    await writeFile(join(copy, "theme.json"), compiled.bytes);
    await mkdir(copyOut);
    publishDesignCenter(copy, copyOut, ["--base", "/"]);
    assert.equal(await readFile(join(copyOut, "index.html"), "utf8"), publishedHome);
    assert.deepEqual(await readFile(join(center, "theme.json")), before);
    await rm(copy, { recursive: true, force: true });
    await rm(copyOut, { recursive: true, force: true });
    assert.equal(await readFile(join(root, "reader-content.js"), "utf8"), source);
  });
});

test("D05 browser Site Design keeps the Writer selection and leaves the center unchanged", async (t) => {
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({ acceptDownloads: true });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Sample center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith("blob:") && !url.startsWith("data:")) requests.push(url);
  });
  await page.goto(origin);
  const sampleRoot = resolve("demo/sample-center");
  const sampleFiles = {
    catalog: await readFile(join(sampleRoot, "catalog.json"), "utf8"),
    articles: Object.fromEntries(await Promise.all([
      "folio-save-a-draft", "folio-publish-a-help-center", "folio-check-a-publish",
      "folio-rollback-a-publish", "folio-run-the-local-workflow", "folio-review-a-draft", "folio-share-a-draft",
    ].map(async (id) => [id, await readFile(join(sampleRoot, "articles", `${id}.json`), "utf8")]))),
    hash: DESIGN_SAMPLE_HASH,
    image: [...await readFile(join(sampleRoot, "images", DESIGN_SAMPLE_HASH))],
  };
  await page.evaluate(async (files) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Sample center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    const images = await folder.getDirectoryHandle("images", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", files.catalog);
    for (const [id, text] of Object.entries(files.articles)) await write(articles, `${id}.json`, text);
    await write(images, files.hash, Uint8Array.from(files.image));
  }, sampleFiles);
  await page.locator('[data-action="articles"]:visible').click();
  await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  await expect(page.locator("[data-writer-title]")).toBeVisible();
  const writerTitle = await page.locator("[data-writer-title]").textContent();
  if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
    await page.locator('[data-action="articles"]:visible').click();
  }
  await page.getByRole("button", { name: "Site Design", exact: true }).click();
  const design = page.locator("[data-site-design]");
  await expect(design).toBeVisible();
  await expect(design.locator("[data-site-design-frame]")).toBeVisible();
  await expect(design.locator("[data-site-design-frame]")).toHaveAttribute("sandbox", "");
  await expect(design.locator("[data-site-design-frame]")).toHaveAttribute("tabindex", "-1");
  await design.locator("[data-site-design-background]").fill("#abcdef");
  await design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
  await design.locator("[data-site-design-font]").selectOption("sans");
  await expect(design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`)).toBeChecked();
  await design.locator("[data-site-design-view='article']").click();
  await design.locator("[data-site-design-width='390']").click();
  const frame = design.frameLocator("[data-site-design-frame]");
  await expect(frame.locator("h1")).toContainText("Save a draft");
  await expect(frame.locator("html")).toHaveCSS("--folio-background", "#abcdef");
  await expect(frame.locator(".site-logo")).toBeVisible();
  await expect(frame.getByRole("link", { name: "Get help" })).toBeVisible();
  assert.equal(await frame.locator(".site-logo").evaluate((logo) => logo.complete && logo.naturalWidth > 0), true);
  await frame.getByRole("link", { name: "Get help" }).click({ timeout: 1000 }).catch(() => {});
  await expect(frame.locator("h1")).toContainText("Save a draft");
  await expect(design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`)).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(design).toBeHidden();
  await expect(page.locator("[data-articles-dialog]")).toBeHidden();
  await expect(page.locator("[data-writer-title]")).toHaveText(writerTitle);
  if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
    await page.locator('[data-action="articles"]:visible').click();
  }
  await page.getByRole("button", { name: "Site Design", exact: true }).click();
  await expect(design).toBeVisible();
  await design.locator("[data-site-design-background]").fill("#abcdef");
  await design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
  await design.locator("[data-site-design-font]").selectOption("sans");
  await design.locator("[data-site-design-view='article']").click();
  await design.locator("[data-site-design-width='390']").click();
  await design.locator("[data-site-design-link]").fill("#12");
  await design.getByRole("button", { name: "Download theme.json", exact: true }).click();
  await expect(design.locator("[data-site-design-status]")).toContainText("six-digit hex colors");
  await design.locator("[data-site-design-link]").fill("#155e58");
  const downloadPromise = page.waitForEvent("download");
  await design.getByRole("button", { name: "Download theme.json", exact: true }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), "theme.json");
  await design.getByRole("button", { name: "Back to Writer", exact: true }).click();
  await expect(design).toBeHidden();
  await expect(page.locator("[data-writer-title]")).toHaveText(writerTitle);
  const savedTheme = await page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Sample center");
    try {
      const handle = await folder.getFileHandle("theme.json");
      return await (await handle.getFile()).text();
    } catch {
      return "";
    }
  });
  assert.equal(savedTheme, "");
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
});

test("D04 related links keep live category and base-prefixed article addresses", async () => {
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    const savePath = join(center, "articles", "folio-save-a-draft.json");
    const save = JSON.parse(await readFile(savePath, "utf8"));
    save.related = ["/categories/writing", "/help/publish-a-help-center", "folio-publish-a-help-center"];
    await writeFile(savePath, `${JSON.stringify(save, null, 2)}\n`);
    const report = publishDesignCenter(center, out, ["--base", "/help/"]);
    assert.deepEqual(report.linkWarnings, []);
    const guide = await readDesignPage(out, "/save-a-draft");
    assert.match(guide, /<a href="\/help\/categories\/writing">Writing<\/a>/);
    assert.match(guide, /<a href="\/help\/publish-a-help-center">Publish a help center from Minimus Folio<\/a>/);
  });
});

test("D05 preview omits unpublished support drafts and invalid updated dates", async () => {
  const { buildDesignPreviewPage } = await import("./ui/design-preview.js");
  const html = buildDesignPreviewPage({
    view: "home",
    siteTitle: "Help Center",
    articles: [
      {
        id: "live-guide",
        title: "Live guide",
        path: "/live-guide",
        category: "Writing",
        updated: "soon",
        publishable: true,
        document: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Live text." }] }] },
      },
      {
        id: "support-draft",
        title: "Support draft",
        path: "/support-draft",
        category: "Writing",
        publishable: true,
        profile: "support",
        confidence: "work-in-progress",
        document: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hidden support text." }] }] },
      },
    ],
  });
  assert.match(html, /Live guide/);
  assert.doesNotMatch(html, /Support draft/);
  const article = buildDesignPreviewPage({
    view: "article",
    siteTitle: "Help Center",
    articleId: "live-guide",
    articles: [
      {
        id: "live-guide",
        title: "Live guide",
        path: "/live-guide",
        category: "Writing",
        updated: "soon",
        publishable: true,
        document: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Live text." }] }] },
      },
    ],
  });
  assert.doesNotMatch(article, /Updated /);
  assert.doesNotMatch(article, /soon/);
});

test("D05 browser Site Design refuses a half-typed color and keeps a newer theme intact", async (t) => {
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({ acceptDownloads: true });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Sample center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const page = await context.newPage();
  await page.goto(origin);
  const sampleRoot = resolve("demo/sample-center");
  const sampleFiles = {
    catalog: await readFile(join(sampleRoot, "catalog.json"), "utf8"),
    articles: Object.fromEntries(await Promise.all([
      "folio-save-a-draft", "folio-publish-a-help-center", "folio-check-a-publish",
      "folio-rollback-a-publish", "folio-run-the-local-workflow", "folio-review-a-draft", "folio-share-a-draft",
    ].map(async (id) => [id, await readFile(join(sampleRoot, "articles", `${id}.json`), "utf8")]))),
    hash: DESIGN_SAMPLE_HASH,
    image: [...await readFile(join(sampleRoot, "images", DESIGN_SAMPLE_HASH))],
    theme: `${JSON.stringify({ version: 9, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack" }, null, 2)}\n`,
  };
  await page.evaluate(async (files) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Sample center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    const images = await folder.getDirectoryHandle("images", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", files.catalog);
    await write(folder, "theme.json", files.theme);
    for (const [id, text] of Object.entries(files.articles)) await write(articles, `${id}.json`, text);
    await write(images, files.hash, Uint8Array.from(files.image));
  }, sampleFiles);
  await page.locator('[data-action="articles"]:visible').click();
  await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  await expect(page.locator("[data-writer-title]")).toBeVisible();
  if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
    await page.locator('[data-action="articles"]:visible').click();
  }
  await page.getByRole("button", { name: "Site Design", exact: true }).click();
  const design = page.locator("[data-site-design]");
  await expect(design).toBeVisible();
  await expect(design.locator("[data-site-design-theme-note]")).toContainText("newer format");
  const originalDownload = page.waitForEvent("download");
  await design.getByRole("button", { name: "Download theme.json", exact: true }).click();
  const original = await originalDownload;
  assert.equal(original.suggestedFilename(), "theme.json");
  const originalPath = await original.path();
  assert.equal(await readFile(originalPath, "utf8"), sampleFiles.theme);
  await expect(design.locator("[data-site-design-status]")).toContainText("original theme.json");
});

test("D05 Site Design preview widths match the requested layout viewport", async (t) => {
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Sample center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const page = await context.newPage();
  await page.goto(origin);
  const sampleRoot = resolve("demo/sample-center");
  const sampleFiles = {
    catalog: await readFile(join(sampleRoot, "catalog.json"), "utf8"),
    articles: Object.fromEntries(await Promise.all([
      "folio-save-a-draft", "folio-publish-a-help-center", "folio-check-a-publish",
      "folio-rollback-a-publish", "folio-run-the-local-workflow", "folio-review-a-draft", "folio-share-a-draft",
    ].map(async (id) => [id, await readFile(join(sampleRoot, "articles", `${id}.json`), "utf8")]))),
    hash: DESIGN_SAMPLE_HASH,
    image: [...await readFile(join(sampleRoot, "images", DESIGN_SAMPLE_HASH))],
  };
  await page.evaluate(async (files) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Sample center", { create: true });
    const articles = await folder.getDirectoryHandle("articles", { create: true });
    const images = await folder.getDirectoryHandle("images", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", files.catalog);
    for (const [id, text] of Object.entries(files.articles)) await write(articles, `${id}.json`, text);
    await write(images, files.hash, Uint8Array.from(files.image));
  }, sampleFiles);
  await page.locator('[data-action="articles"]:visible').click();
  await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  await expect(page.locator("[data-writer-title]")).toBeVisible();
  if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
    await page.locator('[data-action="articles"]:visible').click();
  }
  await page.getByRole("button", { name: "Site Design", exact: true }).click();
  const design = page.locator("[data-site-design]");
  await expect(design).toBeVisible();
  for (const width of [1280, 768, 390]) {
    await design.locator(`[data-site-design-width="${width}"]`).click();
    const measured = await design.frameLocator("[data-site-design-frame]").locator("html").evaluate((el) => el.ownerDocument.defaultView.innerWidth);
    assert.equal(measured, width);
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await expect(design.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  await expect(design.locator("[data-site-design-workspace]")).toHaveAttribute("data-site-design-pane", "preview");
  await design.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(design.locator("[data-site-design-workspace]")).toHaveAttribute("data-site-design-pane", "settings");
  const download = design.getByRole("button", { name: "Download theme.json", exact: true });
  await expect(download).toBeVisible();
  const inspector = await design.locator(".site-design__inspector").evaluate((el) => ({
    clientHeight: el.clientHeight,
    downloadHeight: el.querySelector("[data-action='download-site-design']").getBoundingClientRect().height,
  }));
  assert.equal(inspector.clientHeight > 200, true);
  assert.equal(inspector.downloadHeight >= 44, true);
  await design.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(design.locator("[data-site-design-frame]")).toBeVisible();
  await design.getByRole("button", { name: "Back to Writer", exact: true }).click();
  await expect(design).toBeHidden();
});

const SITE_DESIGN_SAMPLE_IDS = [
  "folio-save-a-draft", "folio-publish-a-help-center", "folio-check-a-publish",
  "folio-rollback-a-publish", "folio-run-the-local-workflow", "folio-review-a-draft", "folio-share-a-draft",
];
const LONG_LOGO_ALT = Array.from({ length: 10 }, () => "The Writer toolbar screenshot shows Image, Section, and Links.").join(" ");

const revealWriterArticles = async (page) => {
  if (await page.locator('[data-action="articles"]:visible').count()) return;
  const menu = page.getByRole("button", { name: "Menu: Minimus Folio navigation and status" });
  if (await menu.isVisible()) await menu.click();
};

const seedSiteDesignCenter = async (page, { alt } = {}) => {
  const sampleRoot = resolve("demo/sample-center");
  const articles = Object.fromEntries(await Promise.all(SITE_DESIGN_SAMPLE_IDS.map(async (id) => [
    id,
    await readFile(join(sampleRoot, "articles", `${id}.json`), "utf8"),
  ])));
  if (alt) {
    const parsed = JSON.parse(articles["folio-save-a-draft"]);
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.type === "assetBlock" && node.attrs?.contentHash === DESIGN_SAMPLE_HASH) node.attrs.alt = alt;
      for (const child of node.content || []) walk(child);
    };
    walk(parsed.document?.value);
    articles["folio-save-a-draft"] = JSON.stringify(parsed);
  }
  await page.evaluate(async (files) => {
    const storage = await navigator.storage.getDirectory();
    const folder = await storage.getDirectoryHandle("Sample center", { create: true });
    const articleDir = await folder.getDirectoryHandle("articles", { create: true });
    const images = await folder.getDirectoryHandle("images", { create: true });
    const write = async (directory, name, data) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
    };
    await write(folder, "catalog.json", files.catalog);
    for (const [id, text] of Object.entries(files.articles)) await write(articleDir, `${id}.json`, text);
    await write(images, files.hash, Uint8Array.from(files.image));
  }, {
    catalog: await readFile(join(sampleRoot, "catalog.json"), "utf8"),
    articles,
    hash: DESIGN_SAMPLE_HASH,
    image: [...await readFile(join(sampleRoot, "images", DESIGN_SAMPLE_HASH))],
  });
};

const openSiteDesignFromWriter = async (page) => {
  await revealWriterArticles(page);
  await page.locator('[data-action="articles"]:visible').click();
  const published = page.locator("[data-center-theme]");
  if (await published.isHidden()) {
    await page.getByRole("button", { name: "Open center folder", exact: true }).click();
  }
  await expect(published).toBeVisible();
  await expect(page.locator("[data-center-theme-background]")).not.toHaveValue("");
  await expect(page.locator("[data-writer-title]")).toBeVisible();
  if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
    await revealWriterArticles(page);
    await page.locator('[data-action="articles"]:visible').click();
  }
  await page.getByRole("button", { name: "Site Design", exact: true }).click();
  const design = page.locator("[data-site-design]");
  await expect(design).toBeVisible();
  await expect(design.locator("[data-site-design-workspace]")).toBeVisible();
  await expect(design.locator("[data-site-design-background]")).not.toHaveValue("");
  return design;
};

const visiblePreviewPixels = (design) => design.evaluate((root) => {
  const scroll = root.querySelector("[data-site-design-frame-scroll]");
  const frame = root.querySelector("[data-site-design-frame]");
  if (!scroll || !frame) return { usable: 0, heading: false };
  const clip = (rect) => {
    let top = rect.top;
    let bottom = rect.bottom;
    let left = rect.left;
    let right = rect.right;
    let node = scroll;
    while (node) {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      const clipsY = node === scroll || /(auto|scroll|hidden|clip)/u.test(style.overflowY);
      const clipsX = node === scroll || /(auto|scroll|hidden|clip)/u.test(style.overflowX);
      if (clipsY) {
        const padTop = node === scroll ? parseFloat(style.paddingTop) || 0 : 0;
        const padBottom = node === scroll ? parseFloat(style.paddingBottom) || 0 : 0;
        top = Math.max(top, box.top + padTop);
        bottom = Math.min(bottom, box.bottom - padBottom);
      }
      if (clipsX) {
        const padLeft = node === scroll ? parseFloat(style.paddingLeft) || 0 : 0;
        const padRight = node === scroll ? parseFloat(style.paddingRight) || 0 : 0;
        left = Math.max(left, box.left + padLeft);
        right = Math.min(right, box.right - padRight);
      }
      node = node.parentElement;
    }
    return { top, bottom, left, right };
  };
  const frameBox = frame.getBoundingClientRect();
  const visible = clip(frameBox);
  const usable = Math.max(0, visible.bottom - visible.top);
  return { usable, clip: visible, scrollHeight: scroll.clientHeight };
});

const firstSummaryWord = (design) => design.evaluate((root) => {
  const summary = root.querySelector("[data-site-design-summary]");
  const frame = root.querySelector("[data-site-design-frame]");
  const text = summary?.firstChild;
  if (!summary || !text) return { uncovered: false };
  const value = text.textContent || "";
  const start = value.indexOf("Previewing");
  if (start < 0) return { uncovered: false, value };
  const range = document.createRange();
  range.setStart(text, start);
  range.setEnd(text, start + "Previewing".length);
  const box = range.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return {
    uncovered: Boolean(hit && (hit === summary || summary.contains(hit))),
    iframeOverWord: hit === frame,
    scrollTop: summary.scrollTop,
    hit: hit ? hit.tagName : null,
    wordTop: box.top,
    wordBottom: box.bottom,
  };
});

const lastSummaryLineReachable = (design) => design.evaluate((root) => {
  const summary = root.querySelector("[data-site-design-summary]");
  const text = summary?.firstChild;
  if (!summary || !text) return { reachable: false };
  summary.scrollTop = summary.scrollHeight;
  const value = text.textContent || "";
  const needle = "This preview does not change the center folder.";
  const start = value.lastIndexOf(needle);
  if (start < 0) return { reachable: false, value };
  const range = document.createRange();
  range.setStart(text, start);
  range.setEnd(text, start + needle.length);
  const box = range.getBoundingClientRect();
  const summaryBox = summary.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + Math.min(12, box.width / 2), box.top + box.height / 2);
  return {
    reachable: box.bottom > summaryBox.top && box.top < summaryBox.bottom
      && Boolean(hit && (hit === summary || summary.contains(hit))),
    scrollTop: summary.scrollTop,
    hit: hit ? hit.tagName : null,
  };
});

const headingVisibleInPreview = async (design) => {
  const preview = await visiblePreviewPixels(design);
  const heading = await design.frameLocator("[data-site-design-frame]").locator("h1").boundingBox();
  if (!heading || preview.usable <= 0) return { ...preview, heading: false };
  const headingVisible = heading.y + heading.height > preview.clip.top
    && heading.y < preview.clip.bottom
    && heading.x + heading.width > preview.clip.left
    && heading.x < preview.clip.right;
  return { ...preview, heading: headingVisible };
};

const focusedControlFits = (design) => design.evaluate((root) => {
  const inspector = root.querySelector(".site-design__inspector");
  const input = root.querySelector("[data-site-design-background]");
  const label = input?.closest("label");
  if (!inspector || !input || !label) return { ok: false };
  input.focus();
  label.scrollIntoView({ block: "nearest", inline: "nearest" });
  const box = inspector.getBoundingClientRect();
  const style = getComputedStyle(inspector);
  const top = box.top + (parseFloat(style.paddingTop) || 0);
  const bottom = box.bottom - (parseFloat(style.paddingBottom) || 0);
  const labelBox = label.getBoundingClientRect();
  const inputBox = input.getBoundingClientRect();
  const outline = 4;
  return {
    ok: labelBox.top >= top - 1
      && inputBox.bottom + outline <= bottom + 1
      && inputBox.height >= 44
      && labelBox.height > 0
      && document.activeElement === input,
    fields: root.querySelector(".site-design__fields")?.clientHeight || 0,
    inspector: inspector.clientHeight,
    input: inputBox.height,
  };
});

test("D05 Site Design keeps usable controls and preview when messages and descriptions grow", async (t) => {
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 568, height: 320 },
  });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Sample center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith("blob:") && !url.startsWith("data:")) requests.push(url);
  });
  await page.goto(origin);
  await seedSiteDesignCenter(page);
  let design = await openSiteDesignFromWriter(page);
  await expect(design.locator(".site-design__panes")).toHaveAttribute("role", "group");
  await expect(design.locator(".site-design__panes")).toHaveAttribute("aria-label", "Site Design pane");
  await design.getByRole("button", { name: "Settings", exact: true }).click();
  const download = design.getByRole("button", { name: "Download theme.json", exact: true });
  const pending = page.waitForEvent("download");
  await download.click();
  assert.equal((await pending).suggestedFilename(), "theme.json");
  await expect(design.locator("[data-site-design-status]")).toContainText("Downloaded theme.json");
  const afterDownload = await focusedControlFits(design);
  assert.equal(afterDownload.ok, true, JSON.stringify(afterDownload));
  await design.locator("[data-site-design-background]").fill("#abcdef");
  await expect(design.locator("[data-site-design-status]")).toBeHidden();
  await design.locator("[data-site-design-background]").fill("#f2f6f7");
  const again = page.waitForEvent("download");
  await download.click();
  await again;
  await expect(design.locator("[data-site-design-status]")).toContainText("Downloaded theme.json");
  await design.getByRole("button", { name: "Back to Writer", exact: true }).click();
  await expect(design).toBeHidden();
  await expect(page.locator("[data-writer-title]")).toBeVisible();
  design = await openSiteDesignFromWriter(page);
  await design.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(design.locator("[data-site-design-status]")).toBeHidden();
  const afterReopen = await focusedControlFits(design);
  assert.equal(afterReopen.ok, true, JSON.stringify(afterReopen));

  await page.setViewportSize({ width: 320, height: 568 });
  await design.getByRole("button", { name: "Preview", exact: true }).click();
  await design.locator("[data-site-design-width='390']").click();
  for (const width of [390, 768, 1280]) {
    await design.locator(`[data-site-design-width="${width}"]`).click();
    const measured = await design.frameLocator("[data-site-design-frame]").locator("html").evaluate((el) => el.ownerDocument.defaultView.innerWidth);
    assert.equal(measured, width);
  }
  await design.locator("[data-site-design-width='390']").click();
  const stockPreview = await visiblePreviewPixels(design);
  assert.equal(stockPreview.usable >= 48, true, JSON.stringify(stockPreview));

  await page.goto(origin);
  await seedSiteDesignCenter(page, { alt: LONG_LOGO_ALT });
  design = await openSiteDesignFromWriter(page);
  await design.getByRole("button", { name: "Settings", exact: true }).click();
  await design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
  await design.getByRole("button", { name: "Preview", exact: true }).click();
  await design.locator("[data-site-design-width='390']").click();
  await expect(design.frameLocator("[data-site-design-frame]").locator(".site-logo")).toBeVisible();
  const longPreview = await visiblePreviewPixels(design);
  assert.equal(longPreview.usable >= 48, true, JSON.stringify(longPreview));
  await design.locator(".site-design__stage").evaluate((stage) => { stage.scrollTop = 0; });
  await design.locator("[data-site-design-frame-scroll]").evaluate((scroll) => { scroll.scrollTop = 0; });
  await design.frameLocator("[data-site-design-frame]").locator("h1").scrollIntoViewIfNeeded();
  const afterScroll = await headingVisibleInPreview(design);
  assert.equal(afterScroll.heading, true, JSON.stringify(afterScroll));
  const summary = design.locator("[data-site-design-summary]");
  await expect(summary).toContainText(LONG_LOGO_ALT);
  const toggle = design.getByRole("button", { name: "Show full description", exact: true });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(summary).toBeVisible();
  await expect(summary).toContainText(LONG_LOGO_ALT);
  await expect(summary).toContainText("This preview does not change the center folder.");
  await expect(design.getByRole("button", { name: "Show less", exact: true })).toBeVisible();
  await design.locator("[data-site-design-frame-scroll]").evaluate((scroll) => { scroll.scrollTop = 0; });
  await design.locator(".site-design__stage").evaluate((stage) => { stage.scrollTop = 0; });
  await summary.evaluate((el) => { el.scrollTop = 0; });
  const expandedWord = await firstSummaryWord(design);
  assert.equal(expandedWord.uncovered, true, JSON.stringify(expandedWord));
  assert.equal(expandedWord.iframeOverWord, false, JSON.stringify(expandedWord));
  const lastLine = await lastSummaryLineReachable(design);
  assert.equal(lastLine.reachable, true, JSON.stringify(lastLine));
  await design.getByRole("button", { name: "Show less", exact: true }).click();
  const collapsedWord = await firstSummaryWord(design);
  assert.equal(collapsedWord.scrollTop, 0, JSON.stringify(collapsedWord));
  assert.equal(collapsedWord.uncovered, true, JSON.stringify(collapsedWord));
  const expandedPreview = await visiblePreviewPixels(design);
  assert.equal(expandedPreview.usable >= 48, true, JSON.stringify(expandedPreview));

  await design.getByRole("button", { name: "Settings", exact: true }).click();
  await design.locator('[data-site-design-logo][value=""]').check();
  await design.getByRole("button", { name: "Preview", exact: true }).click();
  await page.setViewportSize({ width: 750, height: 850 });
  await expect(design.getByRole("button", { name: "Show full description", exact: true })).toBeHidden();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(design.getByRole("button", { name: "Show full description", exact: true })).toBeVisible();
  const resizedWord = await firstSummaryWord(design);
  assert.equal(resizedWord.uncovered, true, JSON.stringify(resizedWord));

  await page.setViewportSize({ width: 390, height: 844 });
  await design.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(design.getByRole("button", { name: "Download theme.json", exact: true })).toBeVisible();
  await design.getByRole("button", { name: "Preview", exact: true }).click();
  const phonePreview = await visiblePreviewPixels(design);
  assert.equal(phonePreview.usable >= 48, true, JSON.stringify(phonePreview));
  await design.getByRole("button", { name: "Back to Writer", exact: true }).click();
  await expect(design).toBeHidden();
  await expect(page.locator("[data-writer-title]")).toBeVisible();
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
});

test("D06 apply refuses a stale theme and keeps the previous bytes", async () => {
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    await writeFile(join(root, "theme.json"), `${JSON.stringify({
      version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    }, null, 2)}\n`);
    const original = await readFile(join(root, "theme.json"));
    const saved = await saveCenterTheme({
      filesystem,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "sidebar",
      logo: "",
      expected: { state: "present", bytes: Buffer.from("changed-elsewhere") },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: memoryThemeBackup().saveBackup,
    });
    assert.equal(saved.ok, false);
    assert.equal(saved.wrote, false);
    assert.equal(saved.stale, true);
    assert.deepEqual(await readFile(join(root, "theme.json")), original);
  });
});

test("D06 apply stops when the previous theme cannot be backed up", async () => {
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    await writeFile(join(root, "theme.json"), `${JSON.stringify({
      version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    }, null, 2)}\n`);
    const original = await readFile(join(root, "theme.json"));
    const saved = await saveCenterTheme({
      filesystem,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "sidebar",
      logo: "",
      expected: { state: "present", bytes: original },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: async () => {
        throw new Error("backup denied");
      },
    });
    assert.equal(saved.ok, false);
    assert.equal(saved.wrote, false);
    assert.deepEqual(await readFile(join(root, "theme.json")), original);
  });
});

test("D06 browser Site Design saves a private draft without changing the center", async (t) => {
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Sample center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const page = await context.newPage();
  await page.goto(origin);
  await seedSiteDesignCenter(page);
  await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    const handle = await folder.getFileHandle("theme.json", { create: true });
    const writable = await handle.createWritable();
    await writable.write(`${JSON.stringify({
      version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    }, null, 2)}\n`);
    await writable.close();
  });
  const before = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    const file = await (await folder.getFileHandle("theme.json")).getFile();
    return await file.text();
  });
  let design = await openSiteDesignFromWriter(page);
  await design.locator("[data-site-design-background]").fill("#abcdef");
  await design.getByRole("button", { name: "Save draft", exact: true }).click();
  await design.getByRole("button", { name: "Apply design", exact: true }).click();
  await expect(design.locator("[data-site-design-review]")).toBeVisible();
  await design.getByRole("button", { name: "Back to settings", exact: true }).click();
  await expect(design.locator("[data-site-design-status]")).toContainText("center folder is unchanged");
  await expect(design.locator("[data-site-design-draft-state]")).toHaveText("Saved in this browser");
  const afterDraft = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    try {
      const file = await (await folder.getFileHandle("theme.json")).getFile();
      return await file.text();
    } catch {
      return null;
    }
  });
  assert.equal(afterDraft, before);
  await design.getByRole("button", { name: "Back to Writer", exact: true }).click();
  design = await openSiteDesignFromWriter(page);
  await expect(design.locator("[data-site-design-background]")).toHaveValue("#abcdef");
  await design.getByRole("button", { name: "Review design", exact: true }).click();
  await expect(design.locator("[data-site-design-review]")).toBeVisible();
  await expect(design.locator("[data-site-design-changes]")).toContainText("background");
  await design.getByRole("button", { name: "Apply to this center", exact: true }).click();
  await expect(design.locator("[data-site-design-status]")).toContainText("Applied theme.json");
  const applied = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    const file = await (await folder.getFileHandle("theme.json")).getFile();
    return JSON.parse(await file.text());
  });
  assert.equal(applied.background, "#abcdef");
  await design.getByRole("button", { name: "Recover previous design", exact: true }).click();
  await expect(design.locator("[data-site-design-status]")).toContainText("Restored the previous theme.json");
});

const memoryThemeBackup = () => {
  let saved = null;
  return {
    saveBackup: async (backup) => {
      saved = {
        state: backup.state,
        digest: backup.digest,
        bytes: backup.bytes ? Buffer.from(backup.bytes) : null,
      };
      return saved;
    },
    read: () => saved,
  };
};

test("D06 browser review writes only the confirmed proposal and recovery leaves a newer file", async (t) => {
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => closeListeningServer(server));
  const browser = await chromium.launch({ timeout: 15000 });
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle("Sample center");
    };
    FileSystemFileHandle.prototype.move = undefined;
  });
  const page = await context.newPage();
  await page.goto(origin);
  await seedSiteDesignCenter(page);
  await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    const handle = await folder.getFileHandle("theme.json", { create: true });
    const writable = await handle.createWritable();
    await writable.write(`${JSON.stringify({
      version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    }, null, 2)}\n`);
    await writable.close();
  });
  const design = await openSiteDesignFromWriter(page);
  await design.locator("[data-site-design-background]").fill("#abcdef");
  await design.getByRole("button", { name: "Review design", exact: true }).click();
  await expect(design.locator("[data-site-design-changes]")).toContainText("#abcdef");
  await design.locator("[data-site-design-background]").fill("#ffddee");
  await expect(design.locator("[data-site-design-review]")).toBeHidden();
  const unchanged = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    return JSON.parse(await (await (await folder.getFileHandle("theme.json")).getFile()).text());
  });
  assert.equal(unchanged.background, "#f2ead3");
  await design.getByRole("button", { name: "Review design", exact: true }).click();
  await design.getByRole("button", { name: "Apply to this center", exact: true }).click();
  await expect(design.locator("[data-site-design-status]")).toContainText("Applied theme.json");
  await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    const handle = await folder.getFileHandle("theme.json", { create: true });
    const writable = await handle.createWritable();
    await writable.write(`${JSON.stringify({ version: 2, brand: { name: "Future" } })}\n`);
    await writable.close();
  });
  await design.getByRole("button", { name: "Recover previous design", exact: true }).click();
  await expect(design.locator("[data-site-design-status]")).toContainText("left unchanged");
  const future = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
    return await (await (await folder.getFileHandle("theme.json")).getFile()).text();
  });
  assert.match(future, /"version":2/);
});

test("D06 apply refuses an unreviewed write, invalid values, and an oversized original", async () => {
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const original = Buffer.from(`${JSON.stringify({
      version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    }, null, 2)}\n`);
    await writeFile(join(root, "theme.json"), original);
    const backup = memoryThemeBackup();
    const unreviewed = await saveCenterTheme({
      filesystem,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "stack",
      logo: "",
    });
    assert.equal(unreviewed.ok, false);
    assert.equal(unreviewed.wrote, false);
    assert.deepEqual(await readFile(join(root, "theme.json")), original);

    const invalid = await saveCenterTheme({
      filesystem,
      background: "red",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "stack",
      logo: "",
      expected: { state: "present", bytes: original },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: backup.saveBackup,
    });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.wrote, false);
    assert.deepEqual(await readFile(join(root, "theme.json")), original);

    const missingLogo = await saveCenterTheme({
      filesystem,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "stack",
      logo: "a".repeat(64),
      expected: { state: "present", bytes: original },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: backup.saveBackup,
    });
    assert.equal(missingLogo.ok, false);
    assert.equal(missingLogo.wrote, false);
    assert.deepEqual(await readFile(join(root, "theme.json")), original);

    const oversized = Buffer.from(`${JSON.stringify({
      version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "", pad: "x".repeat(70_000),
    })}\n`);
    await writeFile(join(root, "theme.json"), oversized);
    const over = await saveCenterTheme({
      filesystem,
      background: "#abcdef",
      text: "#111111",
      link: "#222222",
      font: "sans",
      layout: "stack",
      logo: "",
      expected: { state: "present", bytes: oversized },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: backup.saveBackup,
    });
    assert.equal(over.ok, false);
    assert.equal(over.wrote, false);
    assert.deepEqual(await readFile(join(root, "theme.json")), oversized);
  });
});

test("D06 recovery refuses a changed or corrupt backup and restores only a verified result", async () => {
  const { recoverCenterDesign } = await import("./center-folder.js");
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const original = Buffer.from(`${JSON.stringify({
      version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    }, null, 2)}\n`);
    await writeFile(join(root, "theme.json"), original);
    const backup = memoryThemeBackup();
    const applied = await saveCenterTheme({
      filesystem,
      background: "#abcdef",
      text: "#323631",
      link: "#2f6567",
      font: "serif",
      layout: "stack",
      logo: "",
      expected: { state: "present", bytes: original },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: backup.saveBackup,
      centerId: "center-a",
    });
    assert.equal(applied.ok, true);
    const appliedBytes = await readFile(join(root, "theme.json"));
    const future = Buffer.from(`${JSON.stringify({ version: 2, brand: { name: "Future" } })}\n`);
    await writeFile(join(root, "theme.json"), future);
    const blocked = await recoverCenterDesign({
      filesystem,
      centerId: "center-a",
      backup: {
        version: 1,
        centerId: "center-a",
        state: "present",
        digest: createHash("sha256").update(original).digest("hex"),
        bytes: original.toString("base64"),
        appliedDigest: createHash("sha256").update(appliedBytes).digest("hex"),
        appliedBytes: appliedBytes.toString("base64"),
      },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: backup.saveBackup,
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.wrote, false);
    assert.deepEqual(await readFile(join(root, "theme.json")), future);

    await writeFile(join(root, "theme.json"), appliedBytes);
    const corrupt = await recoverCenterDesign({
      filesystem,
      centerId: "center-a",
      backup: {
        version: 1,
        centerId: "center-a",
        state: "present",
        digest: createHash("sha256").update(original).digest("hex"),
        bytes: Buffer.from("damaged").toString("base64"),
        appliedDigest: createHash("sha256").update(appliedBytes).digest("hex"),
        appliedBytes: appliedBytes.toString("base64"),
      },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: backup.saveBackup,
    });
    assert.equal(corrupt.ok, false);
    assert.equal(corrupt.wrote, false);
    assert.deepEqual(await readFile(join(root, "theme.json")), appliedBytes);

    const restored = await recoverCenterDesign({
      filesystem,
      centerId: "center-a",
      backup: {
        version: 1,
        centerId: "center-a",
        state: "present",
        digest: createHash("sha256").update(original).digest("hex"),
        bytes: original.toString("base64"),
        appliedDigest: createHash("sha256").update(appliedBytes).digest("hex"),
        appliedBytes: appliedBytes.toString("base64"),
      },
      destinationVerified: true,
      requireBackup: true,
      saveBackup: backup.saveBackup,
    });
    assert.equal(restored.ok, true);
    assert.deepEqual(await readFile(join(root, "theme.json")), original);
  });
});

const D06_THEME = Object.freeze({
  version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
});
const D06_BASE = `${JSON.stringify(D06_THEME, null, 2)}\n`;
const d06Json = (patch = {}) => JSON.stringify({ ...D06_THEME, ...patch });

const d06Theme = (page, value) => page.evaluate(async (next) => {
  const folder = await window.showDirectoryPicker();
  const handle = await folder.getFileHandle("theme.json", { create: true });
  if (next !== undefined) {
    const writable = await handle.createWritable();
    await writable.write(next);
    await writable.close();
  }
  return (await handle.getFile()).text();
}, value);

const d06Ui = (design) => {
  const status = design.locator("[data-site-design-status]");
  const background = design.locator("[data-site-design-background]");
  const action = (name) => design.locator(`[data-action="${name}"]`);
  const review = async () => {
    await action("review-site-design").first().click();
    await expect(design.locator("[data-site-design-review]")).toBeVisible();
    return design.locator("[data-site-design-changes]").textContent();
  };
  const confirm = async () => {
    await action("confirm-site-design-apply").click();
    await expect(status).toBeVisible();
    return status.textContent();
  };
  return {
    design, status, background, action, review, confirm,
    state: () => design.locator("[data-site-design-draft-state]").textContent(),
    save: async () => {
      await status.evaluate((node) => { node.textContent = ""; node.hidden = true; });
      await action("save-site-design-draft").click();
      await expect(status).toBeVisible();
      return status.textContent();
    },
    apply: async (color) => {
      await background.fill(color);
      await review();
      const message = await confirm();
      assert.match(message, /Applied theme\.json/);
      return message;
    },
    recover: async () => {
      await status.evaluate((node) => { node.textContent = ""; node.hidden = true; });
      await action("recover-site-design").click();
      await expect(status).toBeVisible();
      return status.textContent();
    },
  };
};

const withD06Browser = async (t, engine, run, options = {}) => {
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => closeListeningServer(server));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await engine.launch({ timeout: 20000, env: { ...process.env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" } }).catch((error) => {
    if (process.env.CI || !error.message.includes("Executable doesn't exist")) throw error;
    return null;
  });
  if (!browser) return t.skip(`run: pnpm exec playwright install ${engine.name()}`);
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, hasTouch: true, ...options.context });
  const problems = [];
  context.on("page", (page) => page.on("pageerror", (error) => problems.push(error.message)));
  context.on("request", (request) => {
    if (/^https?:/u.test(request.url()) && !request.url().startsWith(origin)) problems.push(request.url());
  });
  if (!options.picked) {
    await context.addInitScript(() => {
      window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
      if (window.FileSystemFileHandle) FileSystemFileHandle.prototype.move = undefined;
    });
  }
  const page = async () => {
    const next = await context.newPage();
    next.setDefaultTimeout(8000);
    await next.goto(origin);
    return next;
  };
  const first = await page();
  if (!options.picked) {
    await seedSiteDesignCenter(first);
    await d06Theme(first, options.theme ?? D06_BASE);
  }
  await run({ context, first, page, origin, open: async (target) => d06Ui(await openSiteDesignFromWriter(target)) });
  assert.deepEqual(problems, []);
};

const d06Download = async (page, trigger) => {
  const [download] = await Promise.all([page.waitForEvent("download"), trigger()]);
  return readFile(await download.path(), "utf8");
};

const d06DenyNextStream = (page) => page.evaluate(() => {
  const create = FileSystemFileHandle.prototype.createWritable;
  FileSystemFileHandle.prototype.createWritable = async function denied(...args) {
    if (this.name === "theme.json") {
      FileSystemFileHandle.prototype.createWritable = create;
      throw new DOMException("Denied before opening the stream", "NotAllowedError");
    }
    return create.apply(this, args);
  };
});

const d06Records = (page, prefix) => page.evaluate((start) => Object.keys(localStorage)
  .filter((key) => key.startsWith(start))
  .sort()
  .map((key) => ({ key, value: JSON.parse(localStorage.getItem(key)) })), prefix);

test("D06 follow-up: opening reads theme.json once and a color edit keeps an outside layout", async (t) => {
  await withD06Browser(t, chromium, async ({ first }) => {
    await first.locator('[data-action="articles"]:visible').click();
    await first.getByRole("button", { name: "Open center folder", exact: true }).click();
    if (!await first.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
      await first.locator('[data-action="articles"]:visible').click();
    }
    await expect(first.locator("[data-center-theme-background]")).toHaveValue("#f2ead3");
    await first.evaluate((next) => {
      const get = FileSystemFileHandle.prototype.getFile;
      window.themeReads = 0;
      FileSystemFileHandle.prototype.getFile = async function counted(...args) {
        if (this.name === "theme.json") {
          window.themeReads += 1;
          if (window.themeReads === 2) {
            const writable = await this.createWritable();
            await writable.write(next);
            await writable.close();
          }
        }
        return get.apply(this, args);
      };
    }, d06Json({ layout: "sidebar" }));
    await first.getByRole("button", { name: "Site Design", exact: true }).click();
    const design = first.locator("[data-site-design]");
    await expect(design).toBeVisible();
    assert.equal(await first.evaluate(() => window.themeReads), 1);
    const ui = d06Ui(design);
    assert.equal(JSON.parse(await d06Theme(first)).layout, "sidebar");
    await ui.background.fill("#abcdef");
    assert.doesNotMatch(await ui.review(), /layout/);
    assert.match(await ui.confirm(), /changed after/);
    assert.equal(await d06Theme(first), d06Json({ layout: "sidebar" }));
    await ui.action("reload-site-design").click();
    await expect(design.locator("[data-site-design-layout]")).toHaveValue("sidebar");
  });
});

test("D06 follow-up: recovery stays bound to the operation the tab showed", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const a = await open(first);
    await a.apply("#abcdef");
    const second = await page();
    const b = await open(second);
    await b.apply("#eeffcc");
    const green = await d06Theme(first);
    const message = await a.recover();
    assert.doesNotMatch(message, /Restored the previous theme\.json/);
    assert.match(message, /left unchanged/);
    assert.equal(await d06Theme(first), green);
    assert.match(await b.recover(), /Restored the previous theme\.json/);
    assert.equal(JSON.parse(await d06Theme(first)).background, "#abcdef");
  });
});

test("D06 follow-up: a denied recovery or second Apply keeps the last usable backup", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await ui.apply("#abcdef");
    const applied = await d06Theme(first);
    await d06DenyNextStream(first);
    assert.doesNotMatch(await ui.recover(), /Restored the previous theme\.json/);
    assert.equal(await d06Theme(first), applied);
    await d06DenyNextStream(first);
    await ui.background.fill("#ffccdd");
    await ui.review();
    assert.match(await ui.confirm(), /unchanged/);
    assert.equal(await d06Theme(first), applied);
    await expect(ui.background).toHaveValue("#ffccdd");
    await expect(ui.design.locator("[data-site-design-review]")).toBeHidden();
    assert.match(await ui.recover(), /Restored the previous theme\.json/);
    assert.equal(await d06Theme(first), D06_BASE);
  });
});

test("D06 follow-up: a failed receipt after commit still reports the verified design and allows recovery", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    let ui = await open(first);
    await first.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function limited(key, value) {
        if (key.startsWith("folio.design.backup.") && JSON.parse(value).appliedBytes) {
          throw new DOMException("No more room", "QuotaExceededError");
        }
        return set.call(this, key, value);
      };
    });
    await ui.background.fill("#abcdef");
    await ui.review();
    const message = await ui.confirm();
    assert.match(message, /Applied theme\.json/);
    assert.match(message, /receipt/);
    assert.equal(JSON.parse(await d06Theme(first)).background, "#abcdef");
    await ui.design.locator("[data-site-design-back]").click();
    ui = await open(first);
    assert.match(await ui.recover(), /Restored the previous theme\.json/);
    assert.equal(await d06Theme(first), D06_BASE);
  });
});

test("D06 follow-up: a close that commits and then throws is recoverable, and a mismatch is exportable", async (t) => {
  for (const mode of ["close", "mismatch"]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      const ui = await open(first);
      await first.evaluate((kind) => {
        const create = FileSystemFileHandle.prototype.createWritable;
        FileSystemFileHandle.prototype.createWritable = async function faulty(...args) {
          const writable = await create.apply(this, args);
          if (this.name === "theme.json") {
            FileSystemFileHandle.prototype.createWritable = create;
            const close = writable.close.bind(writable);
            writable.close = async () => {
              await close();
              if (kind === "close") throw new Error("close failed");
              const fresh = await create.call(this);
              await fresh.write('{"version":1,"background":"#bbccdd"}');
              await fresh.close();
            };
          }
          return writable;
        };
      }, mode);
      await ui.background.fill("#abcdef");
      await ui.review();
      const message = await ui.confirm();
      await expect(ui.action("confirm-site-design-apply")).toBeHidden();
      if (mode === "close") {
        assert.match(message, /on disk/);
        assert.equal(JSON.parse(await d06Theme(first)).background, "#abcdef");
        assert.match(await ui.recover(), /Restored the previous theme\.json/);
        assert.equal(await d06Theme(first), D06_BASE);
      } else {
        assert.match(message, /different/);
        await expect(ui.action("recover-site-design")).toBeHidden();
        const exported = await d06Download(first, () => ui.action("export-site-design-backup").click());
        assert.equal(exported, D06_BASE);
        assert.equal(await d06Theme(first), '{"version":1,"background":"#bbccdd"}');
      }
    });
  }
});

test("D06 follow-up: a no-op review keeps bytes and a lossy repair needs informed review", async (t) => {
  const input = d06Json({ customNote: "preserve me" });
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    assert.match(await ui.review(), /No design fields changed/);
    assert.match(await ui.confirm(), /No file was written/);
    assert.equal(await d06Theme(first), input);
    await ui.background.fill("#abcdef");
    await ui.review();
    await expect(ui.design.locator("[data-site-design-repair]")).toContainText("customNote");
    await expect(ui.action("confirm-site-design-apply")).toBeDisabled();
    assert.equal(await d06Theme(first), input);
    await ui.design.locator("[data-site-design-repair-accept]").check();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    const written = JSON.parse(await d06Theme(first));
    assert.equal(written.background, "#abcdef");
    assert.equal(Object.hasOwn(written, "customNote"), false);
    assert.match(await ui.recover(), /Restored the previous theme\.json/);
    assert.equal(await d06Theme(first), input);
  }, { theme: input });
});

test("D06 follow-up: repeated saves supersede one draft and Apply retires it", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    let ui = await open(first);
    assert.equal(await ui.state(), "No changes");
    await ui.background.fill("#ccddee");
    assert.equal(await ui.state(), "Unsaved draft");
    assert.match(await ui.save(), /Saved a private design draft/);
    assert.equal(await ui.state(), "Saved in this browser");
    await ui.background.fill("#abcdef");
    assert.match(await ui.save(), /Saved a private design draft/);
    await ui.design.locator("[data-site-design-back]").click();
    ui = await open(first);
    await expect(ui.background).toHaveValue("#abcdef");
    assert.equal(await ui.state(), "Saved in this browser");
    await expect(ui.design.locator("[data-site-design-drafts]")).toBeHidden();
    await ui.review();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    assert.equal(await ui.state(), "Applied design");
    assert.match(await ui.review(), /No design fields changed/);
    await ui.design.locator("[data-site-design-back]").click();
    ui = await open(first);
    await expect(ui.background).toHaveValue("#abcdef");
    assert.equal(await ui.state(), "No changes");
    await expect(ui.design.locator("[data-site-design-conflict]")).toBeHidden();
  });
});

test("D06 follow-up: an explicitly empty logo survives resume", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    let ui = await open(first);
    await expect(ui.design.locator("[data-site-design-logo]:checked")).toHaveValue(DESIGN_SAMPLE_HASH);
    await ui.design.locator("[data-site-design-logo]").first().check();
    await ui.save();
    await ui.design.locator("[data-site-design-back]").click();
    ui = await open(first);
    await expect(ui.design.locator("[data-site-design-logo]:checked")).toHaveValue("");
  }, { theme: d06Json({ logo: DESIGN_SAMPLE_HASH }) });
});

test("D06 follow-up: reload keeps the user's proposal for export", async (t) => {
  for (const saved of [true, false]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      const ui = await open(first);
      await ui.background.fill("#abcdef");
      if (saved) await ui.save();
      await ui.review();
      await d06Theme(first, d06Json({ background: "#ffeedd" }));
      assert.match(await ui.confirm(), /changed after/);
      await ui.action("reload-site-design").click();
      await expect(ui.background).toHaveValue("#ffeedd");
      const exported = await d06Download(first, () => ui.design.locator("[data-site-design-export]").click());
      assert.equal(JSON.parse(exported).background, "#abcdef");
      await ui.action("reconcile-site-design").first().click();
      await expect(ui.background).toHaveValue("#abcdef");
      await expect(ui.design.locator("[data-site-design-changes]")).toContainText("#ffeedd → #abcdef");
      assert.match(await ui.confirm(), /Applied theme\.json/);
      assert.equal(JSON.parse(await d06Theme(first)).background, "#abcdef");
    });
  }
});

test("D06 follow-up: the Published page form keeps its opening baseline", async (t) => {
  await withD06Browser(t, chromium, async ({ first }) => {
    await first.locator('[data-action="articles"]:visible').click();
    await first.getByRole("button", { name: "Open center folder", exact: true }).click();
    if (!await first.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
      await first.locator('[data-action="articles"]:visible').click();
    }
    const field = first.locator("[data-center-theme-background]");
    await expect(field).toHaveValue("#f2ead3");
    await field.fill("#abcdef");
    const outside = d06Json({ layout: "sidebar" });
    await d06Theme(first, outside);
    await first.locator("[data-action='save-center-theme']").click();
    const design = first.locator("[data-site-design]");
    await expect(design).toBeVisible();
    await expect(design.locator("[data-site-design-conflict]")).toBeVisible();
    await expect(design.locator("[data-site-design-conflict-changes]")).toContainText("layout: stack → sidebar");
    await expect(design.locator("[data-action='confirm-site-design-apply']")).toBeHidden();
    assert.equal(await d06Theme(first), outside);
  });
});

test("D06 follow-up: a stale draft reopened in landscape shows its conflict controls", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const ui = await open(first);
    await ui.background.fill("#abcdef");
    await ui.save();
    await first.close();
    const next = await page();
    await d06Theme(next, d06Json({ layout: "sidebar" }));
    const toggle = next.locator("[data-action='toggle-mobile-header']");
    const panel = next.locator("[data-mobile-header-panel]");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await next.setViewportSize({ width: 568, height: 320 });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
    await next.getByRole("button", { name: "Menu: Minimus Folio navigation and status" }).click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(next.locator('[data-action="articles"]:visible')).toBeVisible();
    const again = await open(next);
    const conflict = again.design.locator("[data-site-design-conflict]");
    await expect(conflict).toBeVisible();
    for (const [width, height] of [[568, 320], [320, 568], [390, 844], [1280, 800], [568, 320]]) {
      await next.setViewportSize({ width, height });
      await expect(conflict).toBeVisible();
      for (const name of ["reload-site-design", "keep-site-design-draft"]) {
        const control = conflict.locator(`[data-action="${name}"]`);
        await control.scrollIntoViewIfNeeded();
        await control.click({ trial: true });
        assert.ok((await control.boundingBox()).height >= 44);
      }
      const overflow = await again.design.locator(".site-design__inspector").evaluate((node) => node.scrollWidth - node.clientWidth);
      assert.equal(overflow, 0);
    }
    await conflict.locator("[data-action='return-site-design-fields']").tap();
    await expect(conflict).toBeHidden();
    await expect(again.background).toBeVisible();
    await expect(again.action("save-site-design-draft")).toBeVisible();
  });
});

const d06MemoryStorage = (hook) => {
  const map = new Map();
  return {
    map,
    get length() { return map.size; },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      hook?.(key, value);
      map.set(key, String(value));
    },
    removeItem: (key) => map.delete(key),
  };
};

test("D06 follow-up: interleaved draft writes and retirements keep independent revisions", async () => {
  const { createDesignStore, draftRecord, baselineFromRead } = await import("./ui/design-session.js");
  const baseline = await baselineFromRead({ bytes: new TextEncoder().encode(D06_BASE) });
  const record = (background, extra = {}) => draftRecord({ centerId: "c1", baseline, design: { ...D06_THEME, background }, ...extra });
  let interleave = null;
  const storage = d06MemoryStorage(() => {
    const run = interleave;
    interleave = null;
    run?.();
  });
  const left = createDesignStore(storage);
  const right = createDesignStore(storage);
  const a = await record("#abcdef");
  const b = await record("#ffeedd");
  interleave = () => right.writeDraft("c1", b);
  left.writeDraft("c1", a);
  assert.deepEqual(left.listDrafts("c1").map((row) => row.design.background).sort(), ["#abcdef", "#ffeedd"]);

  const a2 = await record("#111111", { draftId: a.draftId, parent: a.revision });
  const a3 = await record("#222222", { draftId: a.draftId, parent: a.revision });
  interleave = () => right.writeDraft("c1", a3);
  left.writeDraft("c1", a2);
  assert.deepEqual(left.listDrafts("c1").map((row) => row.design.background).sort(), ["#111111", "#222222", "#ffeedd"]);

  const a4 = await record("#333333", { draftId: a.draftId, parent: a2.revision });
  interleave = () => right.writeDraft("c1", a4);
  left.retireDraft("c1", a.draftId, a2.revision);
  assert.deepEqual(left.listDrafts("c1").map((row) => row.design.background).sort(), ["#222222", "#333333", "#ffeedd"]);
  left.retireDraft("c1", a.draftId, a4.revision);
  assert.deepEqual(left.listDrafts("c1").map((row) => row.design.background).sort(), ["#222222", "#ffeedd"]);
  assert.deepEqual(left.listDrafts("c2"), []);
});

for (const engineName of ["chromium", "firefox"]) {
  test(`D06 follow-up: simultaneous saves in ${engineName} keep both drafts across ten trials`, async (t) => {
    const engine = (await import("@playwright/test"))[engineName];
    await withD06Browser(t, engine, async ({ context, first, page, open }) => {
      await first.close();
      for (let trial = 0; trial < 10; trial += 1) {
        const left = await page();
        await left.evaluate(() => localStorage.clear());
        const right = await page();
        const [a, b] = trial % 2
          ? await Promise.all([open(left), open(right)])
          : [await open(left), await open(right)];
        await a.background.fill("#abcdef");
        await b.background.fill("#ffeedd");
        const messages = await Promise.all([a.save(), b.save()]);
        for (const message of messages) assert.match(message, /Saved a private design draft/);
        await left.close();
        await right.close();
        const fresh = await page();
        const rows = (await d06Records(fresh, "folio.design.draft.v1.")).map((row) => row.value);
        assert.equal(rows.length, 2, `trial ${trial}`);
        assert.equal(new Set(rows.map((row) => row.centerId)).size, 1);
        assert.equal(new Set(rows.map((row) => row.draftId)).size, 2);
        assert.deepEqual(rows.map((row) => row.design.background).sort(), ["#abcdef", "#ffeedd"]);
        for (const row of rows) {
          assert.equal(row.version, 1);
          assert.equal(Buffer.from(row.baseline.bytes, "base64").toString(), D06_BASE);
          assert.equal(row.baseline.digest, createHash("sha256").update(D06_BASE).digest("hex"));
          const { version: _version, ...fields } = D06_THEME;
          assert.deepEqual({ ...row.design, background: D06_THEME.background, showName: true, darkLogo: "", icon: "", version: 1 }, { ...fields, showName: true, darkLogo: "", icon: "", version: 1 });
        }
        const ui = await open(fresh);
        const shown = await ui.background.inputValue();
        const other = shown === "#abcdef" ? "#ffeedd" : "#abcdef";
        const list = ui.design.locator("[data-site-design-drafts]");
        await expect(list).toContainText(other);
        const exported = await d06Download(fresh, () => list.getByRole("button", { name: "Export this draft" }).click());
        assert.equal(JSON.parse(exported).background, other);
        await list.getByRole("button", { name: "Open this draft" }).click();
        await expect(ui.background).toHaveValue(other);
        await expect(list).toContainText(shown);
        assert.equal(await d06Theme(fresh), D06_BASE);
        await fresh.close();
      }
      assert.equal(context.pages().length, 0);
    });
  });
}

test("D06 follow-up: racing Apply in two tabs writes once and the loser keeps its draft", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const second = await page();
    const a = await open(first);
    const b = await open(second);
    await a.background.fill("#abcdef");
    await b.background.fill("#ffeedd");
    await Promise.all([a.review(), b.review()]);
    const messages = await Promise.all([a.confirm(), b.confirm()]);
    assert.equal(messages.filter((message) => message.includes("Applied theme.json")).length, 1);
    const loserIndex = messages.findIndex((message) => message.includes("changed after"));
    assert.notEqual(loserIndex, -1);
    const [loser, loserPage, color] = loserIndex === 0 ? [a, first, "#abcdef"] : [b, second, "#ffeedd"];
    const winner = await d06Theme(first);
    await loser.action("keep-site-design-draft").click();
    await expect(loser.status).toContainText("Kept this private draft");
    assert.equal(await loser.state(), "Conflict");
    await loser.action("review-site-design").first().click();
    await expect(loser.design.locator("[data-site-design-conflict]")).toBeVisible();
    await loserPage.close();
    const fresh = await page();
    const ui = await open(fresh);
    await expect(ui.background).toHaveValue(color);
    await expect(ui.design.locator("[data-site-design-conflict]")).toBeVisible();
    assert.equal(await d06Theme(fresh), winner);
  });
});

test("D06 follow-up: storage quota and backup failures keep the edits and the folder", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await first.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function full(key, value) {
        if (key.startsWith("folio.design.")) throw new DOMException("full", "QuotaExceededError");
        return set.call(this, key, value);
      };
    });
    await ui.background.fill("#abcdef");
    assert.match(await ui.save(), /could not be saved/);
    assert.equal(await ui.state(), "Unsaved draft");
    const exported = await d06Download(first, () => ui.design.locator("[data-site-design-export]").click());
    assert.equal(JSON.parse(exported).background, "#abcdef");
    await ui.review();
    assert.match(await ui.confirm(), /could not be backed up/);
    assert.equal(await d06Theme(first), D06_BASE);
    await expect(ui.background).toHaveValue("#abcdef");
  });
});

test("D06 follow-up: an unsupported original still exports the user's draft", async (t) => {
  const future = '{"version":2,"brand":{"name":"Future"}}';
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await ui.background.fill("#abcdef");
    await ui.save();
    const exported = await d06Download(first, () => ui.design.locator("[data-site-design-export]").click());
    assert.equal(JSON.parse(exported).background, "#abcdef");
    assert.equal(await d06Download(first, () => ui.action("download-site-design").click()), future);
    await ui.review();
    await expect(ui.action("confirm-site-design-apply")).toBeHidden();
    assert.equal(await d06Theme(first), future);
  }, { theme: future });
});

test("D06 follow-up: a delayed save or Apply does not reach another folder with the same name", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await first.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const other = await (await root.getDirectoryHandle("other", { create: true })).getDirectoryHandle("Sample center", { create: true });
      const copy = async (from, to) => {
        for await (const [name, handle] of from.entries()) {
          if (handle.kind === "directory") {
            await copy(handle, await to.getDirectoryHandle(name, { create: true }));
            continue;
          }
          const writable = await (await to.getFileHandle(name, { create: true })).createWritable();
          await writable.write(await handle.getFile());
          await writable.close();
        }
      };
      await copy(await root.getDirectoryHandle("Sample center"), other);
      window.useOtherFolder = () => { window.showDirectoryPicker = async () => other; };
      window.readFolder = async (which) => {
        const folder = which === "other" ? other : await root.getDirectoryHandle("Sample center");
        return (await (await folder.getFileHandle("theme.json")).getFile()).text();
      };
    });
    const ui = await open(first);
    await ui.background.fill("#abcdef");
    await ui.review();
    await first.evaluate(async () => {
      let release;
      const held = new Promise((done) => { release = done; });
      window.releaseLock = release;
      await new Promise((started) => {
        navigator.locks.request("minimus-folio:center-write", () => { started(); return held; });
      });
    });
    await ui.action("confirm-site-design-apply").click();
    await first.evaluate(() => {
      window.useOtherFolder();
      document.querySelector("[data-action='open-center-folder']").click();
    });
    await expect(ui.design).toBeHidden();
    await first.evaluate(() => window.releaseLock());
    await first.waitForTimeout(300);
    assert.equal(await first.evaluate(() => window.readFolder("first")), D06_BASE);
    assert.equal(await first.evaluate(() => window.readFolder("other")), D06_BASE);
    const next = await open(first);
    await expect(next.background).toHaveValue("#f2ead3");
    await expect(next.status).toBeHidden();
    await next.apply("#ffeedd");
    assert.equal(await first.evaluate(() => window.readFolder("first")), D06_BASE);
    assert.equal(JSON.parse(await first.evaluate(() => window.readFolder("other"))).background, "#ffeedd");
  });
});

test("D06 follow-up: closing during a delayed open leaves Site Design closed", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await ui.background.fill("#abcdef");
    await ui.review();
    await d06Theme(first, d06Json({ layout: "sidebar" }));
    await ui.confirm();
    await first.evaluate(() => {
      const get = FileSystemFileHandle.prototype.getFile;
      let release;
      const held = new Promise((done) => { release = done; });
      window.releaseRead = release;
      FileSystemFileHandle.prototype.getFile = async function delayed(...args) {
        if (this.name === "theme.json") {
          FileSystemFileHandle.prototype.getFile = get;
          await held;
        }
        return get.apply(this, args);
      };
    });
    await ui.action("reload-site-design").click();
    await ui.design.locator("[data-site-design-back]").click();
    await first.evaluate(() => window.releaseRead());
    await first.waitForTimeout(200);
    await expect(ui.design).toBeHidden();
    await expect(ui.status).toBeHidden();
    const again = await open(first);
    await expect(again.status).toBeHidden();
    await expect(again.design.locator("[data-site-design-layout]")).toHaveValue("sidebar");
  });
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D06 follow-up: a picked folder in ${engineName} saves a local draft and rebinds only on request`, async (t) => {
    const engine = (await import("@playwright/test"))[engineName];
    await withD06Browser(t, engine, async ({ first, page }) => {
      const pick = async (target) => {
        await revealWriterArticles(target);
        await target.locator('[data-action="articles"]:visible').click();
        await target.locator("input[webkitdirectory]").first().setInputFiles(resolve("demo/sample-center"));
        await expect(target.locator("[data-writer-title]")).toBeVisible();
        if (!await target.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
          await revealWriterArticles(target);
          await target.locator('[data-action="articles"]:visible').click();
        }
        await target.getByRole("button", { name: "Site Design", exact: true }).click();
        const design = target.locator("[data-site-design]");
        await expect(design).toBeVisible();
        return d06Ui(design);
      };
      const ui = await pick(first);
      const initial = await ui.background.inputValue();
      await ui.background.fill("#abcdef");
      assert.match(await ui.save(), /Saved a private design draft/);
      await ui.review();
      await expect(ui.action("confirm-site-design-apply")).toBeHidden();
      await ui.design.locator("[data-site-design-return-fields]").click();
      await expect(ui.action("recover-site-design")).toBeHidden();
      assert.equal(JSON.parse(await d06Download(first, () => ui.action("download-site-design").click())).background, "#abcdef");
      await first.close();
      const next = await page();
      const again = await pick(next);
      await expect(again.background).toHaveValue(initial);
      await again.design.getByRole("button", { name: "Use this draft here" }).click();
      await expect(again.background).toHaveValue("#abcdef");
      const exported = await d06Download(next, () => again.design.locator("[data-site-design-export]").click());
      assert.equal(JSON.parse(exported).background, "#abcdef");
    }, { picked: true });
  });
}

test("D06 follow-up: review stays usable through rotation, keyboard and touch", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await ui.background.fill("#abcdef");
    await ui.design.locator("[data-site-design-logo]").last().check();
    await ui.action("review-site-design").first().focus();
    await first.keyboard.press("Enter");
    const review = ui.design.locator("[data-site-design-review]");
    await expect(review).toBeVisible();
    await expect(review.locator("h2")).toBeFocused();
    for (const [width, height] of [[390, 844], [568, 320], [320, 568]]) {
      await first.setViewportSize({ width, height });
      await expect(review).toBeVisible();
      await expect(review.locator("[data-site-design-warning]")).toContainText("Pause it before applying");
      const confirm = ui.action("confirm-site-design-apply");
      await confirm.focus();
      await expect(confirm).toBeInViewport();
      await confirm.click({ trial: true });
      const overflow = await ui.design.locator(".site-design__inspector").evaluate((node) => node.scrollWidth - node.clientWidth);
      assert.equal(overflow, 0);
    }
    await review.locator("[data-site-design-return-fields]").tap();
    await expect(review).toBeHidden();
    await expect(ui.background).toBeVisible();
    assert.equal(await d06Theme(first), D06_BASE);
  });
});

const d06FakePort = (initial, mode = "ok") => {
  const state = { disk: initial == null ? null : Buffer.from(initial), opens: 0, permission: "granted" };
  const handle = {
    queryPermission: async () => state.permission,
    getDirectoryHandle: async () => ({
      async *entries() {},
      getFileHandle: async () => { throw new DOMException("missing", "NotFoundError"); },
    }),
    getFileHandle: async (name, { create } = {}) => {
      if (name !== "theme.json") throw new Error(name);
      if (!state.disk) {
        if (!create) throw new DOMException("missing", "NotFoundError");
        state.disk = Buffer.alloc(0);
      }
      return {
        getFile: async () => ({ arrayBuffer: async () => Buffer.from(state.disk) }),
        createWritable: async () => {
          state.opens += 1;
          if (mode === "denied") throw new DOMException("denied", "NotAllowedError");
          let staged;
          return {
            write: async (bytes) => { staged = Buffer.from(bytes); },
            close: async () => {
              if (mode === "closeBefore") throw new Error("close");
              state.disk = mode === "mismatch" ? Buffer.from("other bytes") : staged;
              if (mode === "closeAfter") throw new Error("close");
            },
            abort: async () => {},
          };
        },
      };
    },
  };
  return { state, filesystem: centerFolderApi.createFileSystemAccessPort(handle) };
};

const d06Writer = async (filesystem, store, centerId = "c1") => {
  const { backupRecord, recoveryPointFor, validateBackupRecord } = await import("./ui/design-session.js");
  return {
    filesystem, centerId, destinationVerified: true, requireBackup: true, requireProposal: true,
    guard: async () => "",
    saveBackup: async (operation) => store.writeBackup(centerId, await backupRecord({
      centerId, operationId: operation.operationId, kind: operation.kind, baseline: operation,
      proposedBytes: operation.proposedBytes, proposedDigest: operation.proposedDigest,
      sourceOperationId: operation.sourceOperationId, order: (store.listOperations(centerId)[0]?.order || 0) + 1,
    })),
    finishBackup: (operation, receipt) => store.finishBackup(centerId, operation.operationId, receipt),
    abortBackup: (operation) => store.abortBackup(centerId, operation.operationId),
    readOperation: (id) => store.readOperation(centerId, id),
    validateOperation: (record) => validateBackupRecord(record, centerId),
    currentOperation: (live) => recoveryPointFor(store.listOperations(centerId), live),
  };
};

const d06Proposal = async (filesystem, patch) => {
  const { baseline } = await centerFolderApi.readCenterThemeSnapshot(filesystem);
  const { version: _version, ...fields } = { ...D06_THEME, ...patch };
  const compiled = compileCenterTheme({ ...fields, imageHashes: [] });
  return { ...fields, expected: baseline, reviewedBytes: compiled.bytes, reviewedDigest: createHash("sha256").update(compiled.bytes).digest("hex") };
};

test("D06 follow-up: the browser port refuses incomplete, unpermitted and stale proposals", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const store = createDesignStore(d06MemoryStorage());
  const { state, filesystem } = d06FakePort(D06_BASE);
  const writer = await d06Writer(filesystem, store);
  const proposal = await d06Proposal(filesystem, { background: "#abcdef" });
  const apply = (extra) => centerFolderApi.applyCenterDesign({ ...proposal, ...writer, ...extra });
  for (const missing of [{ reviewedBytes: null }, { reviewedDigest: null }, { centerId: null }, { guard: null }, { expected: null }]) {
    const result = await apply(missing);
    assert.equal(result.ok, false);
    assert.equal(result.wrote, false);
  }
  assert.match((await apply({ reviewedDigest: "0".repeat(64) })).error, /changed after review/);
  state.permission = "denied";
  assert.match((await apply({})).error, /permission/);
  state.permission = "granted";
  let calls = 0;
  assert.match((await apply({ guard: async () => (calls += 1) > 1 ? "session ended" : "" })).error, /session ended/);
  assert.equal(state.opens, 0);
  assert.equal(state.disk.toString(), D06_BASE);
  const ok = await apply({});
  assert.equal(ok.ok, true);
  assert.equal(state.opens, 1);
  const record = store.readOperation("c1", ok.operationId);
  assert.equal(Buffer.from(record.bytes, "base64").toString(), D06_BASE);
  assert.equal(Buffer.from(record.proposedBytes, "base64").toString(), state.disk.toString());
  assert.equal(record.receipt.appliedDigest, ok.digest);
});

test("D06 follow-up: the browser port classifies failed writes and keeps the operation record", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  for (const [mode, initial, outcome] of [
    ["denied", D06_BASE, "verified-original"],
    ["closeBefore", D06_BASE, "verified-original"],
    ["closeAfter", D06_BASE, "verified-proposed"],
    ["mismatch", D06_BASE, "different"],
    ["denied", null, "empty"],
  ]) {
    const store = createDesignStore(d06MemoryStorage());
    const { filesystem } = d06FakePort(initial, mode);
    const result = await centerFolderApi.applyCenterDesign({
      ...await d06Proposal(filesystem, { background: "#abcdef" }), ...await d06Writer(filesystem, store),
    });
    assert.equal(result.ok, false, mode);
    assert.equal(result.outcome, outcome, mode);
    const [record] = store.listOperations("c1");
    assert.equal(record.state, initial == null ? "absent" : "present");
    assert.equal(record.aborted, outcome === "verified-original", mode);
    if (outcome === "verified-proposed") assert.equal(record.receipt.outcome, "closed-with-error");
    if (initial != null) assert.equal(Buffer.from(record.bytes, "base64").toString(), initial);
  }
});

test("D06 follow-up: recovery checks the chosen operation and preserves absence", async () => {
  const { createDesignStore, recoveryPointFor } = await import("./ui/design-session.js");
  const storage = d06MemoryStorage();
  const store = createDesignStore(storage);
  const { state, filesystem } = d06FakePort(D06_BASE);
  const writer = await d06Writer(filesystem, store);
  const first = await centerFolderApi.applyCenterDesign({ ...await d06Proposal(filesystem, { background: "#abcdef" }), ...writer });
  const second = await centerFolderApi.applyCenterDesign({ ...await d06Proposal(filesystem, { background: "#eeffcc" }), ...writer });
  const green = state.disk.toString();
  const opens = state.opens;
  assert.equal((await centerFolderApi.recoverCenterDesign({ ...writer, operationId: first.operationId })).ok, false);
  assert.equal((await centerFolderApi.recoverCenterDesign({ ...writer, operationId: "" })).ok, false);
  const key = `folio.design.backup.v1.c1/${second.operationId}`;
  const good = storage.getItem(key);
  for (const patch of [{ bytes: Buffer.from("damaged").toString("base64") }, { bytes: "%%%" }, { centerId: "c2" }, { proposedBytes: Buffer.from("{}").toString("base64") }]) {
    storage.setItem(key, JSON.stringify({ ...JSON.parse(good), ...patch }));
    assert.equal((await centerFolderApi.recoverCenterDesign({ ...writer, operationId: second.operationId })).ok, false);
  }
  storage.setItem(key, good);
  assert.equal(state.opens, opens);
  assert.equal(state.disk.toString(), green);
  const restored = await centerFolderApi.recoverCenterDesign({ ...writer, operationId: second.operationId });
  assert.equal(restored.ok, true);
  assert.equal(JSON.parse(state.disk.toString()).background, "#abcdef");
  assert.equal(storage.getItem(key), good);
  const recovery = store.readOperation("c1", restored.operationId);
  assert.equal(recovery.kind, "recover");
  assert.equal(recovery.sourceOperationId, second.operationId);
  assert.equal(Buffer.from(recovery.bytes, "base64").toString(), green);

  const empty = d06FakePort(null);
  const absentStore = createDesignStore(d06MemoryStorage());
  const absentWriter = await d06Writer(empty.filesystem, absentStore);
  const created = await centerFolderApi.applyCenterDesign({ ...await d06Proposal(empty.filesystem, { background: "#abcdef" }), ...absentWriter });
  assert.equal(created.ok, true);
  const { baseline } = await centerFolderApi.readCenterThemeSnapshot(empty.filesystem);
  assert.equal(recoveryPointFor(absentStore.listOperations("c1"), baseline).state, "absent");
  const before = empty.state.disk.toString();
  assert.match((await centerFolderApi.recoverCenterDesign({ ...absentWriter, operationId: created.operationId })).error, /absent/);
  assert.equal(empty.state.disk.toString(), before);
});

test("D06 follow-up: the fallback port without Web Locks serializes two Apply attempts", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const filesystem = createNodeCenterFilesystem(folder);
    const writer = await d06Writer(filesystem, createDesignStore(d06MemoryStorage()));
    const [a, b] = await Promise.all([d06Proposal(filesystem, { background: "#abcdef" }), d06Proposal(filesystem, { background: "#ffeedd" })]);
    const results = await Promise.all([a, b].map((proposal) => centerFolderApi.applyCenterDesign({ ...proposal, ...writer })));
    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.equal(results.filter((result) => result.stale).length, 1);
  });
});

test("D06 follow-up: draft work leaves an active watcher idle and Apply publishes only the design", async (t) => {
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    await writeFile(join(center, "theme.json"), D06_BASE);
    const inbox = join(dirname(out), "inbox");
    await mkdir(inbox);
    await approveCenterArticle({ center, id: SITE_DESIGN_SAMPLE_IDS[0] });
    const strict = await publishCenter({ center, out, requireApproval: true, check: true });
    assert.ok(strict.blockers.length > 0);
    for (const id of SITE_DESIGN_SAMPLE_IDS.slice(1, 5)) await approveCenterArticle({ center, id });
    const before = await designFileDigests(center);
    assert.ok(before.files.some((file) => file.startsWith(".folio-approved/")));
    const writes = [];
    const runs = [];
    const controller = new AbortController();
    const watching = watchLocalWorkflow({
      config: { center, inbox }, state: join(dirname(out), "state.json"), signal: controller.signal, intervalMs: 30, settleMs: 100,
      run: async () => {
        const result = await publishCenter({ center, out, requireApproval: true });
        runs.push(result);
        return { status: "complete" };
      },
    });
    const waitFor = async (count) => {
      for (let index = 0; index < 200 && runs.length < count; index += 1) await delay(50);
      assert.equal(runs.length, count);
    };
    try {
      await waitFor(1);
      assert.deepEqual(runs[0].blockers, []);
      await withD06Browser(t, chromium, async ({ context, first, page, open }) => {
        await first.close();
        await context.exposeFunction("mirrorCommit", async (name, data) => {
          writes.push(name);
          if (name === "theme.json") await writeFile(join(center, "theme.json"), Buffer.from(data));
        });
        await context.addInitScript(() => {
          if (!window.FileSystemFileHandle) return;
          const create = FileSystemFileHandle.prototype.createWritable;
          FileSystemFileHandle.prototype.createWritable = async function mirrored(...args) {
            const writable = await create.apply(this, args);
            const close = writable.close.bind(writable);
            writable.close = async () => {
              await close();
              await window.mirrorCommit(this.name, [...new Uint8Array(await (await this.getFile()).arrayBuffer())]);
            };
            return writable;
          };
        });
        let tab = await page();
        let ui = await open(tab);
        await ui.background.fill("#abcdef");
        await ui.save();
        await tab.close();
        tab = await page();
        ui = await open(tab);
        await expect(ui.background).toHaveValue("#abcdef");
        await ui.review();
        await ui.action("cancel-site-design-review").click();
        await delay(600);
        assert.equal(runs.length, 1);
        assert.deepEqual(writes, []);
        assert.deepEqual(await designFileDigests(center), before);
        await ui.review();
        assert.match(await ui.confirm(), /Applied theme\.json/);
        await waitFor(2);
        await delay(400);
        assert.equal(runs.length, 2);
        assert.deepEqual(writes, ["theme.json"]);
        const after = await designFileDigests(center);
        assert.deepEqual(after.files, before.files);
        assert.deepEqual(after.files.filter((file) => after.hashes[file] !== before.hashes[file]), ["theme.json"]);
        assert.match(await readFile(join(out, "index.html"), "utf8"), /--folio-background: #abcdef/);
      });
    } finally {
      controller.abort();
      await watching;
    }
  });
});

test("D06 follow-up: source and extracted publishers refuse a damaged theme and keep both builds", async () => {
  for (const publisher of [resolve("scripts/publish-center.mjs"), join(root, "publish-center.mjs")]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      publishDesignCenter(center, out, [], publisher);
      await writeFile(join(center, "theme.json"), d06Json({ background: "#abcdef" }));
      publishDesignCenter(center, out, [], publisher);
      const { retained } = (await import("./scripts/publish-center.mjs")).publishSitePaths(await realpath(out));
      const live = await designFileDigests(out);
      const prior = await designFileDigests(retained);
      for (const damaged of ["", "{", "[]", '{"version":9}', '{"version":1,"brand":{}}', `${D06_BASE}${" ".repeat(65536)}`]) {
        await writeFile(join(center, "theme.json"), damaged);
        const run = (extra) => spawnSync(process.execPath, [publisher, "--center", center, "--out", out, ...extra], { encoding: "utf8" });
        const checked = run(["--check"]);
        assert.equal(checked.status, 0);
        assert.equal(JSON.parse(checked.stdout).blockers.length, 1);
        const installed = run([]);
        assert.equal(installed.status, 1);
        const report = JSON.parse(installed.stdout);
        assert.equal(report.blockers[0].reason, report.theme.blocked);
        assert.deepEqual(report.published, []);
        assert.deepEqual(await designFileDigests(out), live);
        assert.deepEqual(await designFileDigests(retained), prior);
      }
      const rolled = spawnSync(process.execPath, [publisher, "--rollback", "--out", out], { encoding: "utf8" });
      assert.equal(rolled.status, 0, rolled.stderr);
      assert.match(await readFile(join(out, "index.html"), "utf8"), /--folio-background: #f2ead3/);
    });
  }
});

test("D06 follow-up: the GitHub Action refuses a damaged theme and keeps the published site", async () => {
  await withHelpCenterRepository(async ({ mine, init, push, act, line, site, git, remote }) => {
    init();
    push("Start");
    const first = await act();
    assert.equal((await act({ FOLIO_APPROVE: line(first, "inbox-getting-started") })).status, 0);
    git("pull", "--quiet", "--rebase", "origin", "main");
    await writeFile(join(mine, "center/theme.json"), d06Json({ background: "#abcdef" }));
    push("Theme");
    const themed = await act();
    assert.equal(themed.status, 0, themed.stdout);
    assert.match(site("index.html"), /--folio-background: #abcdef/);
    const published = remote("rev-parse", "folio-site");
    git("pull", "--quiet", "--rebase", "origin", "main");
    await writeFile(join(mine, "center/theme.json"), '{"version":9}');
    push("Future theme");
    const refused = await act();
    assert.equal(refused.status, 1);
    assert.match(refused.stdout, /newer format/);
    assert.equal(remote("rev-parse", "folio-site"), published);
  });
});

test("D06 follow-up: two tabs opening a new center without Web Locks share one identity", async (t) => {
  await withD06Browser(t, chromium, async ({ context, first, page, open }) => {
    await first.close();
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "locks", { configurable: true, get: () => undefined });
    });
    for (let trial = 0; trial < 3; trial += 1) {
      const left = await page();
      await left.evaluate(() => new Promise((done) => {
        localStorage.clear();
        const request = indexedDB.deleteDatabase("folio-design");
        request.onsuccess = request.onerror = request.onblocked = () => done();
      }));
      const right = await page();
      const [a, b] = await Promise.all([open(left), open(right)]);
      await a.background.fill("#abcdef");
      await b.background.fill("#ffeedd");
      await Promise.all([a.save(), b.save()]);
      const rows = await d06Records(left, "folio.design.draft.v1.");
      assert.equal(rows.length, 2);
      assert.equal(new Set(rows.map((row) => row.value.centerId)).size, 1);
      await left.close();
      await right.close();
    }
  });
});

// Pauses the latest validation step between storing an operation and opening the writable.
// A calibration pass records which steps the current code runs, so the pause follows them if they move.
const d06Barrier = (page, { early = false, at = "validation" } = {}) => page.evaluate(({ early, at }) => {
  const operations = () => Object.keys(localStorage).filter((key) => key.startsWith("folio.design.backup.") && key.split("/").length === 2).length;
  const start = operations();
  let release;
  const held = new Promise((done) => { release = done; });
  const barrier = window.d06Barrier = { paused: false, opens: 0, events: [], steps: [], release: () => release() };
  const stored = () => operations() > start;
  const hold = async (label) => {
    barrier.events.push(`pause ${label}`);
    barrier.paused = true;
    await held;
    barrier.events.push(`resume ${label}`);
  };
  const target = window.d06Target || null;
  const step = async (label) => {
    if (barrier.opens) return;
    if (early && label === "images" && !barrier.paused && at === "validation") return hold(label);
    if (!stored()) return;
    barrier.steps.push(label);
    if (at !== "validation" || early || barrier.paused) return;
    const index = barrier.steps.length - 1;
    if (!target || (index === target.index && label === target.label)) await hold(label);
  };
  if (!window.d06Hooked) {
    window.d06Hooked = true;
    const directory = FileSystemDirectoryHandle.prototype;
    const getDirectory = directory.getDirectoryHandle;
    directory.getDirectoryHandle = async function gatedDirectory(name, ...args) {
      if (name === "images") await window.d06Hook.step("images");
      return getDirectory.call(this, name, ...args);
    };
    const handle = FileSystemHandle.prototype;
    const permission = handle.queryPermission;
    if (permission) {
      handle.queryPermission = async function gatedPermission(...args) {
        await window.d06Hook.step("permission");
        return permission.apply(this, args);
      };
    }
    const file = FileSystemFileHandle.prototype;
    const getFile = file.getFile;
    file.getFile = async function gatedRead(...args) {
      if (this.name === "theme.json") await window.d06Hook.read();
      return getFile.apply(this, args);
    };
    const create = file.createWritable;
    file.createWritable = async function gatedWrite(...args) {
      if (this.name === "theme.json") await window.d06Hook.write();
      return create.apply(this, args);
    };
  }
  window.d06Hook = {
    step,
    read: async () => {
      if (early && at === "validation" && !barrier.paused) await hold("theme");
      if (!early && at === "validation" && !target && !barrier.paused && !barrier.opens && stored()) await hold("theme");
      if (at === "refresh" && !barrier.paused && barrier.opens > 0 && Object.keys(localStorage).some((key) => key.endsWith("/receipt"))) await hold("refresh");
      barrier.events.push("read");
    },
    write: async () => {
      barrier.opens += 1;
      barrier.events.push("open");
      if (at === "commit" && !barrier.paused) await hold("commit");
    },
  };
}, { early, at });

// Runs one ordinary write and remembers the latest validation step it made after storing the operation.
const d06Calibrate = async (page, write) => {
  await d06Barrier(page, { at: "observe" });
  await write();
  return page.evaluate(() => {
    const steps = window.d06Barrier.steps;
    const index = steps.length - 1;
    window.d06Target = index >= 0 ? { index, label: steps[index] } : null;
    return window.d06Target;
  });
};

const d06Paused = (page) => page.waitForFunction(() => window.d06Barrier?.paused === true);
const d06Release = (page) => page.evaluate(() => window.d06Barrier.release());
const d06Seen = (page) => page.evaluate(() => ({ opens: window.d06Barrier.opens, events: window.d06Barrier.events }));
const d06LockState = (page) => page.evaluate(async () => {
  const state = await navigator.locks.query();
  const ours = (lock) => lock.name === "minimus-folio:center-write";
  return { held: state.held.filter(ours).length, pending: state.pending.filter(ours).length };
});
// Queues behind any holder of the center lock, so it resolves only after that holder has finished.
const d06LockIdle = async (page) => {
  await page.evaluate(() => navigator.locks.request("minimus-folio:center-write", () => true));
  await expect.poll(async () => {
    const { held, pending } = await d06LockState(page);
    return held === 0 && pending === 0;
  }).toBe(true);
};
const d06Operations = async (page) => {
  const rows = await d06Records(page, "folio.design.backup.v1.");
  return rows.filter((row) => row.key.split("/").length === 2).map((row) => ({
    ...row.value,
    receipt: rows.find((other) => other.key === `${row.key}/receipt`)?.value || null,
    aborted: rows.some((other) => other.key === `${row.key}/aborted`),
  })).sort((a, b) => a.order - b.order);
};

const withD06Engine = async (t, engineName, run, options = {}) => {
  const engine = (await import("@playwright/test"))[engineName];
  if (engineName !== "webkit") return withD06Browser(t, engine, run, options);
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => closeListeningServer(server));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = await mkdtemp(join(tmpdir(), "folio-webkit-"));
  let context = null;
  t.after(async () => {
    if (context) await context.close().catch(() => {});
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  context = await engine.launchPersistentContext(profile, {
    headless: true, viewport: { width: 1280, height: 800 }, acceptDownloads: true, hasTouch: true,
    env: { ...process.env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" },
  }).catch((error) => {
    if (process.env.CI || !error.message.includes("Executable doesn't exist")) throw error;
    return null;
  });
  if (!context) return t.skip("run: pnpm exec playwright install webkit");
  const problems = [];
  context.on("page", (page) => page.on("pageerror", (error) => problems.push(error.message)));
  context.on("request", (request) => {
    if (/^https?:/u.test(request.url()) && !request.url().startsWith(origin)) problems.push(request.url());
  });
  await context.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
  });
  if (options.noLocks) await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "locks", { configurable: true, get: () => undefined }));
  const page = async () => {
    const next = await context.newPage();
    next.setDefaultTimeout(10000);
    await next.goto(origin);
    return next;
  };
  const first = await page();
  const available = await first.evaluate(async () => {
    try {
      await (await navigator.storage.getDirectory()).getDirectoryHandle("probe", { create: true });
      return true;
    } catch {
      return false;
    }
  });
  if (!available) return t.skip("WebKit private storage is unavailable in this environment");
  await seedSiteDesignCenter(first);
  await d06Theme(first, options.theme ?? D06_BASE);
  await run({ context, first, page, origin, open: async (target) => d06Ui(await openSiteDesignFromWriter(target)) });
  assert.deepEqual(problems, []);
};

const d06NoLocks = async (context, first, page) => {
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, "locks", { configurable: true, get: () => undefined }));
  await first.close();
  return page();
};

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D06 write safety: an outside change during late validation survives in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, page, open }) => {
      const ui = await open(first);
      const other = await page();
      const target = await d06Calibrate(first, () => ui.apply("#112233"));
      assert.ok(target, "a validation step follows the stored operation");
      const [prior] = await d06Operations(first);
      const applied = await d06Theme(other);
      const outside = [
        '{"version":2,"brand":{"title":"Newer"}}',
        d06Json({ background: "#ffeedd" }),
        `${applied} `,
        null,
      ];
      for (const value of outside) {
        await d06Theme(other, applied);
        await ui.background.fill("#abcdef");
        await ui.review();
        await d06Barrier(first);
        await ui.action("confirm-site-design-apply").click();
        await d06Paused(first);
        if (value === null) await other.evaluate(async () => (await window.showDirectoryPicker()).removeEntry("theme.json"));
        else await d06Theme(other, value);
        await d06Release(first);
        await expect(ui.status).toContainText("changed after");
        await expect(ui.design.locator("[data-site-design-conflict]")).toBeVisible();
        assert.equal((await d06Seen(first)).opens, 0);
        const live = await other.evaluate(async () => {
          try {
            return await (await (await (await window.showDirectoryPicker()).getFileHandle("theme.json")).getFile()).text();
          } catch {
            return null;
          }
        });
        assert.equal(live, value);
        const operations = await d06Operations(first);
        assert.equal(operations.at(-1).aborted, true);
        assert.equal(operations.at(-1).receipt, null);
        assert.deepEqual(operations[0], prior);
        await d06Theme(other, applied);
        await ui.action("reload-site-design").click();
        await expect(ui.background).toHaveValue("#112233");
      }
      assert.match(await ui.recover(), /Restored the previous theme\.json/);
      assert.equal(await d06Theme(other), D06_BASE);
    });
  });

  test(`D06 write safety: controls stay locked and edits are not lost during Apply in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, page, open }) => {
      const ui = await open(first);
      const other = await page();
      await ui.background.fill("#abcdef");
      await ui.review();
      await d06Barrier(first);
      await ui.action("confirm-site-design-apply").click();
      await d06Paused(first);
      await expect(ui.background).toBeDisabled();
      await expect(ui.action("confirm-site-design-apply")).toBeDisabled();
      await expect(ui.action("cancel-site-design-review")).toBeDisabled();
      await expect(ui.design.locator("[data-site-design-progress]")).toContainText("Applying");
      await ui.action("confirm-site-design-apply").evaluate((node) => node.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      await ui.action("save-site-design-draft").evaluate((node) => node.dispatchEvent(new MouseEvent("click", { bubbles: true })));
      await d06Release(first);
      await expect(ui.status).toContainText("Applied theme.json");
      await expect(ui.background).toBeEnabled();
      await expect(ui.background).toHaveValue("#abcdef");
      await expect(ui.design.locator("[data-site-design-progress]")).toBeHidden();
      assert.equal((await d06Seen(first)).opens, 1);
      assert.equal(JSON.parse(await d06Theme(other)).background, "#abcdef");
      assert.deepEqual(await d06Records(first, "folio.design.draft.v1."), []);
    });
  });

  test(`D06 write safety: without Web Locks two tabs cannot both write in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ context, first, page, open }) => {
      const left = engineName === "webkit" ? first : await d06NoLocks(context, first, page);
      const right = await page();
      assert.equal(await left.evaluate(() => Boolean(navigator.locks)), false);
      const a = await open(left);
      const b = await open(right);
      await a.background.fill("#abcdef");
      await b.background.fill("#ffeedd");
      for (const ui of [a, b]) {
        await ui.review();
        await expect(ui.action("confirm-site-design-apply")).toBeHidden();
        await expect(ui.design.locator("[data-site-design-destination]")).toContainText("cannot coordinate");
        await ui.action("confirm-site-design-apply").evaluate((node) => node.dispatchEvent(new MouseEvent("click", { bubbles: true })));
        await expect(ui.status).toContainText("cannot coordinate");
        await ui.design.locator("[data-site-design-return-fields]").click();
        assert.match(await ui.save(), /Saved a private design draft/);
      }
      assert.equal(JSON.parse(await d06Download(left, () => a.action("download-site-design").click())).background, "#abcdef");
      assert.equal(JSON.parse(await d06Download(right, () => b.design.locator("[data-site-design-export]").click())).background, "#ffeedd");
      assert.equal(await d06Theme(left), D06_BASE);
      assert.deepEqual(await d06Operations(left), []);
    }, { noLocks: true });
  });
}

test("D06 write safety: an outside change before validation or during recovery is refused", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const ui = await open(first);
    const other = await page();
    const future = '{"version":2,"brand":{"title":"Newer"}}';
    await ui.background.fill("#abcdef");
    await ui.review();
    await d06Barrier(first, { early: true });
    await ui.action("confirm-site-design-apply").click();
    await d06Paused(first);
    await d06Theme(other, future);
    await d06Release(first);
    await expect(ui.status).toContainText("changed after");
    assert.equal((await d06Seen(first)).opens, 0);
    assert.equal(await d06Theme(other), future);

    await d06Theme(other, D06_BASE);
    await ui.action("reload-site-design").click();
    await expect(ui.background).toHaveValue("#f2ead3");
    await ui.apply("#112233");
    await ui.apply("#223344");
    const target = await d06Calibrate(first, () => ui.recover());
    assert.ok(target);
    const applied = await d06Theme(other);
    const before = await d06Operations(first);
    await d06Barrier(first);
    await ui.action("recover-site-design").click();
    await d06Paused(first);
    await expect(ui.background).toBeDisabled();
    await expect(ui.design.locator("[data-site-design-progress]")).toContainText("Restoring");
    await d06Theme(other, future);
    await d06Release(first);
    await expect(ui.status).toContainText("left unchanged");
    assert.equal((await d06Seen(first)).opens, 0);
    assert.equal(await d06Theme(other), future);
    const after = await d06Operations(first);
    assert.deepEqual(after.slice(0, before.length), before);
    assert.equal(after.at(-1).kind, "recover");
    assert.equal(after.at(-1).aborted, true);
    await expect(ui.background).toBeEnabled();
    await d06Theme(other, applied);
  });
});

test("D06 write safety: closing or switching centers before the writer opens cancels the write", async (t) => {
  for (const mode of ["close", "escape", "switch"]) {
    await withD06Browser(t, chromium, async ({ first, page, open }) => {
      const ui = await open(first);
      const other = await page();
      await ui.background.fill("#abcdef");
      await ui.review();
      await d06Barrier(first);
      await ui.action("confirm-site-design-apply").click();
      await d06Paused(first);
      assert.deepEqual(await d06LockState(other), { held: 1, pending: 0 }, mode);
      const [attempt] = await d06Operations(first);
      assert.equal(attempt.aborted, false, mode);
      if (mode === "close") await ui.design.locator("[data-site-design-back]").click();
      if (mode === "escape") await first.keyboard.press("Escape");
      if (mode === "switch") {
        await first.evaluate(async () => {
          const root = await navigator.storage.getDirectory();
          const source = await root.getDirectoryHandle("Sample center");
          const copy = await (await root.getDirectoryHandle("other", { create: true })).getDirectoryHandle("Sample center", { create: true });
          const clone = async (from, to) => {
            for await (const [name, handle] of from.entries()) {
              if (handle.kind === "directory") {
                await clone(handle, await to.getDirectoryHandle(name, { create: true }));
                continue;
              }
              const writable = await (await to.getFileHandle(name, { create: true })).createWritable();
              await writable.write(await handle.getFile());
              await writable.close();
            }
          };
          window.d06Barrier.opens = 0;
          await clone(source, copy);
          window.d06Barrier.opens = 0;
          window.showDirectoryPicker = async () => copy;
          document.querySelector("[data-action='open-center-folder']").click();
        });
      }
      await expect(ui.design).toBeHidden();
      assert.equal((await d06LockState(other)).held, 1, mode);
      await d06Release(first);
      await d06LockIdle(other);
      assert.equal((await d06Seen(first)).opens, 0, mode);
      assert.equal(await d06Theme(other), D06_BASE, mode);
      const operations = await d06Operations(first);
      assert.equal(operations.length, 1, mode);
      const [operation] = operations;
      assert.equal(operation.operationId, attempt.operationId, mode);
      assert.equal(operation.aborted, true, mode);
      assert.equal(operation.receipt, null, mode);
      const again = await open(first);
      await expect(again.background).toBeEnabled();
      await expect(again.background).toHaveValue("#f2ead3");
    });
  }
});

test("D06 write safety: a write that has started keeps Site Design open until its result is shown", async (t) => {
  for (const at of ["commit", "refresh"]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      const ui = await open(first);
      await ui.background.fill("#abcdef");
      await ui.review();
      await d06Barrier(first, { at });
      await ui.action("confirm-site-design-apply").click();
      await d06Paused(first);
      await expect(ui.design.locator("[data-site-design-back]")).toBeDisabled();
      await first.keyboard.press("Escape");
      await expect(ui.design).toBeVisible();
      await expect(ui.background).toBeDisabled();
      await expect(ui.design.locator("[data-site-design-progress]")).toBeVisible();
      await d06Release(first);
      await expect(ui.status).toContainText("Applied theme.json");
      await expect(ui.design.locator("[data-site-design-back]")).toBeEnabled();
      await expect(ui.action("review-site-design").first()).toBeFocused();
    });
  }
});

test("D06 write safety: a center switch during a started write still reports the result", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const ui = await open(first);
    const other = await page();
    await ui.background.fill("#abcdef");
    await ui.review();
    await d06Barrier(first, { at: "commit" });
    await ui.action("confirm-site-design-apply").click();
    await d06Paused(first);
    await first.evaluate(() => {
      const toast = document.querySelector("[data-toast]");
      new MutationObserver(() => {
        if (toast.textContent.includes("previous center")) window.d06Reported = true;
      }).observe(toast, { childList: true, characterData: true, subtree: true });
      document.querySelector("[data-action='open-center-folder']").click();
    });
    await expect(ui.design).toBeHidden();
    await d06Release(first);
    await first.waitForFunction(() => window.d06Reported === true);
    assert.equal(JSON.parse(await d06Theme(other)).background, "#abcdef");
    assert.equal((await d06Operations(first))[0].receipt.outcome, "verified");
    const again = await open(first);
    await expect(again.status).toContainText("Applied theme.json to the previous center.");
  });
});

test("D06 write safety: an edit that arrives during Apply stays an unsaved draft and needs its own review", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const ui = await open(first);
    const other = await page();
    await ui.background.fill("#abcdef");
    await ui.review();
    await d06Barrier(first, { at: "refresh" });
    await ui.action("confirm-site-design-apply").click();
    await d06Paused(first);
    await ui.background.evaluate((node) => {
      node.value = "#ffeedd";
      node.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await d06Release(first);
    await expect(ui.status).toContainText("Applied theme.json");
    assert.equal(JSON.parse(await d06Theme(other)).background, "#abcdef");
    await expect(ui.background).toHaveValue("#ffeedd");
    assert.equal(await ui.state(), "Unsaved draft");
    assert.match(await ui.review(), /#abcdef → #ffeedd/);
  });
});

test("D06 write safety: a failed Apply restores the controls and the unsaved values", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await ui.background.fill("#abcdef");
    await ui.review();
    await d06DenyNextStream(first);
    await d06Barrier(first);
    await ui.action("confirm-site-design-apply").click();
    await d06Paused(first);
    await expect(ui.background).toBeDisabled();
    await d06Release(first);
    await expect(ui.status).toContainText("unchanged");
    await expect(ui.background).toBeEnabled();
    await expect(ui.background).toHaveValue("#abcdef");
    await expect(ui.action("save-site-design-draft")).toBeEnabled();
    await expect(ui.action("review-site-design").first()).toBeFocused();
    assert.equal(await ui.state(), "Unsaved draft");
    await ui.review();
    assert.match(await ui.confirm(), /Applied theme\.json/);
  });
});

test("D06 write safety: with Web Locks a second tab waits and then sees a conflict", async (t) => {
  for (const mode of ["apply", "recover"]) {
    await withD06Browser(t, chromium, async ({ first, page, open }) => {
      const a = await open(first);
      if (mode === "recover") await a.apply("#112233");
      const second = await page();
      const b = await open(second);
      await a.background.fill("#abcdef");
      await a.review();
      await d06Barrier(first);
      await a.action("confirm-site-design-apply").click();
      await d06Paused(first);
      assert.deepEqual(await d06LockState(second), { held: 1, pending: 0 }, mode);
      if (mode === "apply") {
        await b.background.fill("#ffeedd");
        await b.review();
        await b.action("confirm-site-design-apply").click();
      } else {
        await b.action("recover-site-design").click();
      }
      await expect.poll(async () => (await d06LockState(second)).pending === 1).toBe(true);
      assert.deepEqual(await d06LockState(first), { held: 1, pending: 1 }, mode);
      await expect(b.design.locator("[data-site-design-progress]")).toBeVisible();
      await d06Release(first);
      await expect(a.status).toContainText("Applied theme.json");
      await expect(b.status).toContainText("left unchanged");
      assert.equal(JSON.parse(await d06Theme(first)).background, "#abcdef");
      if (mode === "apply") await expect(b.background).toHaveValue("#ffeedd");
      else await expect(b.design.locator("[data-site-design-backup-export]")).toBeVisible();
    });
  }
});

test("D06 write safety: without Web Locks recovery is withheld and the backup can be exported", async (t) => {
  await withD06Browser(t, chromium, async ({ context, first, page, open }) => {
    const ui = await open(first);
    await ui.apply("#abcdef");
    const applied = await d06Theme(first);
    const next = await d06NoLocks(context, first, page);
    const again = await open(next);
    await expect(again.action("recover-site-design")).toBeHidden();
    await again.action("recover-site-design").evaluate((node) => node.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    assert.equal(await d06Download(next, () => again.action("export-site-design-backup").click()), D06_BASE);
    assert.equal(await d06Theme(next), applied);
    assert.equal((await d06Operations(next)).length, 1);
  });
});

test("D06 write safety: the browser port refuses theme writes without a cross-tab lock", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const store = createDesignStore(d06MemoryStorage());
  const { state, filesystem } = d06FakePort(D06_BASE);
  const writer = await d06Writer(filesystem, store);
  const done = await centerFolderApi.applyCenterDesign({ ...await d06Proposal(filesystem, { background: "#abcdef" }), ...writer });
  assert.equal(done.ok, true);
  const unlocked = { ...filesystem, withWriteLock: undefined };
  const opens = state.opens;
  const apply = await centerFolderApi.applyCenterDesign({ ...await d06Proposal(unlocked, { background: "#ffeedd" }), ...writer, filesystem: unlocked });
  const recover = await centerFolderApi.recoverCenterDesign({ ...writer, filesystem: unlocked, operationId: done.operationId });
  for (const result of [apply, recover]) {
    assert.equal(result.ok, false);
    assert.match(result.error, /cannot coordinate/);
  }
  assert.equal(state.opens, opens);
});

test("D06 write safety: a session that ends at the commit gate writes nothing", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  for (const initial of [D06_BASE, null]) {
    const store = createDesignStore(d06MemoryStorage());
    const { state, filesystem } = d06FakePort(initial);
    const writer = await d06Writer(filesystem, store);
    const result = await centerFolderApi.applyCenterDesign({
      ...await d06Proposal(filesystem, { background: "#abcdef" }), ...writer, beginCommit: () => "closed",
    });
    assert.equal(result.error, "closed");
    assert.equal(state.opens, 0);
    assert.equal(state.disk?.toString() ?? null, initial);
    assert.equal(store.listOperations("c1")[0].aborted, true);
  }
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const filesystem = createNodeCenterFilesystem(folder);
    const writer = await d06Writer(filesystem, createDesignStore(d06MemoryStorage()));
    const result = await centerFolderApi.applyCenterDesign({
      ...await d06Proposal(filesystem, { background: "#abcdef" }), ...writer, beginCommit: () => "closed",
    });
    assert.equal(result.error, "closed");
    assert.equal(await readFile(join(folder, "theme.json"), "utf8"), D06_BASE);
  });
});

test("D06 write safety: concurrent WebKit drafts resume from the UI in a persistent context", async (t) => {
  await withD06Engine(t, "webkit", async ({ first, page, open }) => {
    const second = await page();
    const a = await open(first);
    const b = await open(second);
    await a.background.fill("#abcdef");
    await b.background.fill("#ffeedd");
    for (const message of await Promise.all([a.save(), b.save()])) assert.match(message, /Saved a private design draft/);
    await first.close();
    await second.close();
    const fresh = await page();
    const ui = await open(fresh);
    const shown = await ui.background.inputValue();
    const other = shown === "#abcdef" ? "#ffeedd" : "#abcdef";
    await ui.design.getByRole("button", { name: "Open this draft" }).click();
    await expect(ui.background).toHaveValue(other);
    assert.equal(await d06Theme(fresh), D06_BASE);
  });
});

const d07Crc = (bytes) => {
  let crc = 0xffffffff;
  for (const value of bytes) {
    crc ^= value;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
};
const d07Chunk = (type, data = Buffer.alloc(0)) => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(d07Crc(body));
  return Buffer.concat([length, body, crc]);
};
const d07Png = async (width, height, { color = [200, 40, 40, 255], extra = [] } = {}) => {
  const { deflateSync } = await import("node:zlib");
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * (width * 4 + 1) + 1 + x * 4;
      const inside = x >= width / 4 && x < (width * 3) / 4 && y >= height / 4 && y < (height * 3) / 4;
      if (inside) rows.set(color, at);
    }
  }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    d07Chunk("IHDR", header),
    ...extra,
    d07Chunk("IDAT", deflateSync(rows)),
    d07Chunk("IEND"),
  ]);
};
const d07Hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const D07_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

test("D07: the publisher leaves out a logo that is not a usable image", async () => {
  for (const publisher of [resolve("scripts/publish-center.mjs"), join(root, "publish-center.mjs")]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      const cases = {
        text: Buffer.from("Synthetic example text, not an image.\n"),
        signature: Buffer.from("89504e470d0a1a0a", "hex"),
        truncated: (await d07Png(16, 16)).subarray(0, 40),
        svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      };
      for (const [name, bytes] of Object.entries(cases)) {
        const hash = d07Hash(bytes);
        await writeFile(join(center, "images", hash), bytes);
        await writeFile(join(center, "theme.json"), JSON.stringify({ version: 1, logo: hash }));
        const checked = publishDesignCenter(center, out, ["--check", "--base", "/help/"], publisher);
        assert.equal(checked.theme.logo, false, name);
        assert.match(checked.theme.logoWarning, /logo/i, name);
        const report = publishDesignCenter(center, out, ["--base", "/help/"], publisher);
        assert.equal(report.theme.logo, false, name);
        const home = await readFile(join(out, "index.html"), "utf8");
        assert.doesNotMatch(home, /class="site-logo"/, name);
        assert.match(home, /class="site-name"/);
        assert.equal((await publicFiles(out)).some((file) => file.includes(hash)), false, name);
      }
      await writeFile(join(center, "theme.json"), JSON.stringify({ version: 1, logo: "a".repeat(64) }));
      const missing = publishDesignCenter(center, out, [], publisher);
      assert.equal(missing.theme.logo, false);
      assert.match(missing.theme.logoWarning, /missing/i);
      const gif = d07Hash(D07_GIF);
      await writeFile(join(center, "images", gif), D07_GIF);
      await writeFile(join(center, "theme.json"), JSON.stringify({ version: 1, logo: gif }));
      const legacy = publishDesignCenter(center, out, [], publisher);
      assert.equal(legacy.theme.logo, true);
      assert.equal(legacy.theme.logoWarning, undefined);
    });
  }
});

const d07Choose = (ui, bytes, name = "private-holiday-photo.png", mimeType = "image/png") =>
  ui.design.locator("[data-site-design-logo-file]").setInputFiles({ name, mimeType, buffer: Buffer.from(bytes) });
const d07Selected = (ui) => ui.design.locator("[data-site-design-logo]:checked").inputValue();
const d07Pick = async (ui, bytes, name) => {
  const before = await d07Selected(ui);
  await d07Choose(ui, bytes, name);
  await expect.poll(() => d07Selected(ui)).not.toBe(before);
  return d07Selected(ui);
};
const d07Images = (page) => page.evaluate(async () => {
  const folder = await window.showDirectoryPicker();
  const images = await folder.getDirectoryHandle("images");
  const names = [];
  for await (const name of images.keys()) names.push(name);
  return names.sort();
});
const d07Read = async (page, path) => Buffer.from(await page.evaluate(async (target) => {
  const parts = target.split("/");
  const name = parts.pop();
  let folder = await window.showDirectoryPicker();
  for (const part of parts) folder = await folder.getDirectoryHandle(part);
  return [...new Uint8Array(await (await (await folder.getFileHandle(name)).getFile()).arrayBuffer())];
}, path));
const d07Write = (page, path, bytes) => page.evaluate(async ([target, data]) => {
  const parts = target.split("/");
  const name = parts.pop();
  let folder = await window.showDirectoryPicker();
  for (const part of parts) folder = await folder.getDirectoryHandle(part, { create: true });
  const writable = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await writable.write(Uint8Array.from(data));
  await writable.close();
}, [path, [...Buffer.from(bytes)]]);
const d07Archive = async (page, trigger) => {
  const [download] = await Promise.all([page.waitForEvent("download"), trigger()]);
  const path = await download.path();
  execFileSync("unzip", ["-t", path]);
  const names = execFileSync("unzip", ["-Z1", path]).toString().trim().split("\n");
  const files = Object.fromEntries(names.map((name) => [name, execFileSync("unzip", ["-p", path, name])]));
  Object.defineProperty(files, "filename", { value: download.suggestedFilename() });
  return files;
};
const d07Encode = async (page, type, width = 40, height = 20) => {
  const data = await page.evaluate(async ([mime, w, h]) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d");
    context.fillStyle = "#336699";
    context.fillRect(0, 0, w / 2, h);
    context.fillStyle = "#cc6633";
    context.fillRect(w / 2, 0, w / 2, h);
    const blob = await new Promise((done) => canvas.toBlob(done, mime, 0.9));
    return blob?.type === mime ? [...new Uint8Array(await blob.arrayBuffer())] : null;
  }, [type, width, height]);
  return data ? Buffer.from(data) : null;
};
// A 1×1 lossless WebP.
const D07_WEBP = Buffer.from("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==", "base64");

test("D07: logo checks accept still PNG, JPEG and WebP and reject unsafe or excessive files", async () => {
  const { inspectLogoImage, cleanPng, isCleanPng } = await import("./scripts/logo-image.js");
  const source = await readFile("scripts/logo-image.js", "utf8");
  assert.doesNotMatch(source, /from ["']node:/);
  assert.equal(await readFile(join(root, "logo-image.js"), "utf8"), source);
  const png = await d07Png(32, 16);
  const info = inspectLogoImage(png, { strict: true });
  assert.deepEqual([info.ok, info.format, info.width, info.height], [true, "png", 32, 16]);
  assert.equal(inspectLogoImage(D07_WEBP, { strict: true }).format, "webp");
  assert.equal(inspectLogoImage(await readFile(join("demo/sample-center/images", DESIGN_SAMPLE_HASH)), { strict: true }).ok, true);
  const tagged = await d07Png(8, 8, { extra: [d07Chunk("tEXt", Buffer.from("Comment\0secret-location"))] });
  assert.equal(isCleanPng(tagged), false);
  assert.equal(Buffer.from(cleanPng(tagged)).includes("secret-location"), false);
  const apng = await d07Png(8, 8, { extra: [d07Chunk("acTL", Buffer.from([0, 0, 0, 2, 0, 0, 0, 0]))] });
  const webpChunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, "latin1");
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(data.length & 1)]);
  };
  const vp8x = Buffer.from([0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from("WEBP"), webpChunk("VP8X", vp8x), webpChunk("ANIM", Buffer.alloc(6)), webpChunk("ANMF", Buffer.alloc(16))]);
  const riff = Buffer.alloc(8);
  riff.write("RIFF", 0, "latin1");
  riff.writeUInt32LE(body.length, 4);
  const corrupt = Buffer.from(png);
  corrupt[corrupt.length - 20] ^= 0xff;
  const cases = [
    [Buffer.alloc(0), /empty/],
    [Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), /PNG, JPEG, or still WebP/],
    [Buffer.from("<html><script>x()</script></html>"), /PNG, JPEG, or still WebP/],
    [D07_GIF, /GIF/],
    [apng, /Animated/],
    [Buffer.concat([riff, body]), /Animated/],
    [png.subarray(0, png.length - 6), /damaged or incomplete/],
    [corrupt, /damaged or incomplete/],
    [Buffer.concat([png, Buffer.from("<script>")]), /extra data/],
    [Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0]), /damaged or incomplete/],
    [D07_WEBP.subarray(0, 20), /damaged or incomplete/],
    [await d07Png(2049, 1), /2048/],
    [await d07Png(2048, 2000), /4,000,000/],
    [Buffer.alloc(1024 * 1024 + 1, 1), /1 MiB/],
  ];
  for (const [bytes, reason] of cases) {
    const result = inspectLogoImage(bytes, { strict: true });
    assert.equal(result.ok, false, String(reason));
    assert.match(result.reason, reason);
  }
  assert.equal(inspectLogoImage(D07_GIF).ok, true);
  assert.equal(inspectLogoImage(await d07Png(2049, 1)).ok, true);
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07: a device logo is normalized, kept private, applied and restored in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, page, open }) => {
      let ui = await open(first);
      const original = await d07Images(first);
      const tagged = await d07Png(48, 24, { extra: [d07Chunk("tEXt", Buffer.from("GPS\0secret-location"))] });
      const hash = await d07Pick(ui, tagged);
      assert.notEqual(hash, d07Hash(tagged));
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("PNG, 48 × 24 pixels");
      await expect(ui.design.locator("[data-site-design-logo-thumb]")).toBeVisible();
      await expect(ui.design.locator("[data-site-design-logo-choose]")).toHaveText("Replace logo from device");
      const frame = ui.design.frameLocator("[data-site-design-frame]");
      for (const view of ["home", "category", "article"]) {
        await ui.design.locator(`[data-site-design-view='${view}']`).click();
        await expect(frame.locator(".site-logo")).toBeVisible();
        await expect.poll(() => frame.locator(".site-logo").evaluate((node) => node.naturalWidth)).toBe(48);
        await expect(frame.locator(".site-logo")).toHaveAttribute("alt", "");
      }
      assert.match(await ui.save(), /Saved a private design draft/);
      const [draft] = await d06Records(first, "folio.design.draft.v1.");
      assert.equal(draft.value.logoAsset, hash);
      assert.ok(JSON.stringify(draft.value).length < 4000);
      assert.equal(JSON.stringify(draft.value).includes("private-holiday"), false);
      assert.deepEqual(await d07Images(first), original);
      await first.close();

      const next = await page();
      ui = await open(next);
      assert.equal(await d07Selected(ui), hash);
      assert.equal(await ui.state(), "Saved in this browser");
      await ui.review();
      await expect(ui.design.locator("[data-site-design-logo-review]")).toContainText(`images/${hash.slice(0, 12)}`);
      await ui.action("cancel-site-design-review").click();
      assert.deepEqual(await d07Images(next), original);
      await ui.review();
      assert.match(await ui.confirm(), /Applied theme\.json/);
      const stored = await d07Read(next, `images/${hash}`);
      assert.equal(d07Hash(stored), hash);
      assert.equal(stored.includes("secret-location"), false);
      assert.equal(JSON.parse(await d06Theme(next)).logo, hash);
      const alpha = await next.evaluate(async (data) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(data)], { type: "image/png" }));
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext("2d");
        context.drawImage(bitmap, 0, 0);
        return [context.getImageData(0, 0, 1, 1).data[3], context.getImageData(24, 12, 1, 1).data[3]];
      }, [...stored]);
      assert.deepEqual(alpha, [0, 255]);

      const article = `articles/${SITE_DESIGN_SAMPLE_IDS[0]}.json`;
      const edited = Buffer.concat([await d07Read(next, article), Buffer.from("\n")]);
      await d07Write(next, article, edited);
      assert.match(await ui.recover(), /Restored the previous theme\.json/);
      assert.equal(await d06Theme(next), D06_BASE);
      assert.deepEqual(await d07Read(next, article), edited);
      assert.deepEqual(await d07Read(next, `images/${hash}`), stored);

      const jpeg = await d07Encode(next, "image/jpeg");
      assert.ok(jpeg);
      await d07Pick(ui, jpeg, "photo.jpg");
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("PNG, 40 × 20 pixels");
      await d07Pick(ui, D07_WEBP, "mark.webp");
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("PNG, 1 × 1 pixels");
      await ui.action("remove-site-design-logo").click();
      assert.equal(await d07Selected(ui), "");
      await d07Choose(ui, D07_GIF, "moving.gif", "image/gif");
      await expect(ui.status).toContainText("GIF");
      assert.equal(await d07Selected(ui), "");
    });
  });
}

test("D07: JPEG orientation is applied and EXIF is dropped", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    const jpeg = await d07Encode(first, "image/jpeg", 40, 20);
    const tiff = Buffer.from("4d4d002a00000008000101120003000000010006000000000000", "hex");
    const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff, Buffer.from("secret-gps")]);
    const head = Buffer.from([0xff, 0xe1, 0, 0]);
    head.writeUInt16BE(payload.length + 2, 2);
    const rotated = Buffer.concat([jpeg.subarray(0, 2), head, payload, jpeg.subarray(2)]);
    const hash = await d07Pick(ui, rotated, "rotated.jpg");
    await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("20 × 40 pixels");
    const archive = await d07Archive(first, () => ui.action("download-site-design").click());
    assert.equal(archive[`images/${hash}`].includes("secret-gps"), false);
    assert.equal(archive[`images/${hash}`].includes("Exif"), false);
  });
});

test("D07: a slow logo choice does not replace a later one", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await first.evaluate(() => {
      const read = Blob.prototype.arrayBuffer;
      let release;
      const held = new Promise((done) => { release = done; });
      window.d07Release = release;
      Blob.prototype.arrayBuffer = async function slow() {
        if (this instanceof File && this.name === "slow.png") {
          window.d07Held = true;
          await held;
          const bytes = await read.call(this);
          window.d07Done = true;
          return bytes;
        }
        return read.call(this);
      };
    });
    await d07Choose(ui, await d07Png(10, 10), "slow.png");
    await first.waitForFunction(() => window.d07Held === true);
    await expect(ui.action("review-site-design").first()).toBeDisabled();
    await ui.action("review-site-design").first().dispatchEvent("click");
    await expect(ui.status).toContainText("Wait for the logo");
    const later = await d07Pick(ui, await d07Png(20, 20), "later.png");
    await first.evaluate(() => window.d07Release());
    await first.waitForFunction(() => window.d07Done === true);
    await first.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await d07Selected(ui), later);
    await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("20 × 20");
  });
});

test("D07: logo drafts stay separate across tabs, revisions and folders", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const second = await page();
    const a = await open(first);
    const b = await open(second);
    const one = await d07Pick(a, await d07Png(12, 12));
    const two = await d07Pick(b, await d07Png(14, 14));
    await Promise.all([a.save(), b.save()]);
    const three = await d07Pick(a, await d07Png(16, 16));
    await a.save();
    await first.close();
    await second.close();
    const fresh = await page();
    const ui = await open(fresh);
    assert.equal(await d07Selected(ui), three);
    await expect(ui.design.locator(`[data-site-design-logo][value="${one}"]`)).toHaveCount(0);
    await expect(ui.design.locator(`[data-site-design-logo][value="${two}"]`)).toHaveCount(0);
    await ui.design.getByRole("button", { name: "Open this draft" }).click();
    assert.equal(await d07Selected(ui), two);
    await ui.action("remove-site-design-logo").click();
    await ui.save();
    await ui.design.locator("[data-site-design-back]").click();
    const again = await open(fresh);
    assert.equal(await d07Selected(again), "");
    await again.design.locator("[data-site-design-back]").click();
    await fresh.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const copy = await (await root.getDirectoryHandle("other", { create: true })).getDirectoryHandle("Sample center", { create: true });
      const clone = async (from, to) => {
        for await (const [name, handle] of from.entries()) {
          if (handle.kind === "directory") { await clone(handle, await to.getDirectoryHandle(name, { create: true })); continue; }
          const writable = await (await to.getFileHandle(name, { create: true })).createWritable();
          await writable.write(await handle.getFile());
          await writable.close();
        }
      };
      await clone(await root.getDirectoryHandle("Sample center"), copy);
      window.showDirectoryPicker = async () => copy;
    });
    const elsewhere = await open(fresh);
    assert.equal(await d07Selected(elsewhere), "");
    await expect(elsewhere.design.locator(`[data-site-design-logo][value="${three}"]`)).toHaveCount(0);
  });
});

test("D07: a failed logo or draft save keeps the earlier draft and the new choice", async (t) => {
  for (const mode of ["blob", "revision"]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      const ui = await open(first);
      const kept = await d07Pick(ui, await d07Png(12, 12));
      await ui.save();
      await first.evaluate((kind) => {
        if (kind === "blob") {
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function full(...args) {
            if (this.name === "logos") throw new DOMException("full", "QuotaExceededError");
            return put.apply(this, args);
          };
        } else {
          const set = Storage.prototype.setItem;
          Storage.prototype.setItem = function full(key, value) {
            if (key.startsWith("folio.design.draft.")) throw new DOMException("full", "QuotaExceededError");
            return set.call(this, key, value);
          };
        }
      }, mode);
      const next = await d07Pick(ui, await d07Png(18, 18));
      assert.match(await ui.save(), /Export/);
      assert.equal(await d07Selected(ui), next);
      const rows = await d06Records(first, "folio.design.draft.v1.");
      assert.deepEqual(rows.map((row) => row.value.logoAsset), [kept]);
      const archive = await d07Archive(first, () => ui.design.locator("[data-site-design-export]").click());
      assert.equal(archive.filename, "folio-design-draft.zip");
      assert.equal(d07Hash(archive[`draft/logo-${next}.png`]), next);
      await ui.design.locator("[data-site-design-back]").click();
      const again = await open(first);
      assert.equal(await d07Selected(again), kept);
    });
  }
});

test("D07: a logo draft survives a conflict reload and a damaged stored logo is shown as missing", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    const hash = await d07Pick(ui, await d07Png(12, 12));
    await ui.save();
    await ui.review();
    await d06Theme(first, d06Json({ background: "#ffeedd" }));
    assert.match(await ui.confirm(), /changed after/);
    assert.deepEqual(await d07Images(first), [DESIGN_SAMPLE_HASH]);
    await ui.action("reload-site-design").click();
    await expect(ui.background).toHaveValue("#ffeedd");
    const archive = await d07Archive(first, () => ui.design.locator("[data-site-design-export]").click());
    assert.equal(archive.filename, "folio-design-draft.zip");
    assert.ok(archive[`draft/logo-${hash}.png`]);
    assert.match(archive["RECOVERY.txt"].toString(), /not an installation archive/);
    assert.equal(archive["TRANSFER.txt"], undefined);
    await ui.action("reconcile-site-design").first().click();
    await expect(ui.design.locator("[data-site-design-review]")).toBeVisible();
    assert.equal(await d07Selected(ui), hash);
    await ui.design.locator("[data-site-design-back]").click();
    await first.evaluate(() => new Promise((done) => {
      const request = indexedDB.open("folio-design-assets", 1);
      request.onsuccess = () => {
        const db = request.result;
        const store = db.transaction("logos", "readwrite").objectStore("logos");
        const all = store.getAll();
        all.onsuccess = () => { for (const row of all.result) store.put({ ...row, bytes: new Uint8Array([1, 2, 3]).buffer }); };
        store.transaction.oncomplete = () => { db.close(); done(); };
      };
    }));
    const damaged = await first.evaluate(() => new Promise((done) => {
      const request = indexedDB.open("folio-design-assets", 1);
      request.onsuccess = () => {
        const db = request.result;
        const all = db.transaction("logos").objectStore("logos").getAll();
        all.onsuccess = () => { db.close(); done(all.result.map((row) => row.bytes.byteLength)); };
      };
    }));
    assert.deepEqual(damaged, [3]);
    const again = await open(first);
    await expect(again.design.locator("[data-site-design-draft-state]")).not.toHaveText("No center");
    await expect(again.design.locator("[data-site-design-logo-details]")).toContainText("missing");
  });
});

test("D07: legacy GIF logos keep working and cannot be newly chosen", async (t) => {
  const gif = d07Hash(D07_GIF);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${gif}`, D07_GIF);
    let ui = await open(first);
    await expect(ui.design.locator(`[data-site-design-logo][value="${gif}"]`)).toBeDisabled();
    await ui.design.locator("[data-site-design-back]").click();
    await d06Theme(first, d06Json({ logo: gif }));
    ui = await open(first);
    assert.equal(await d07Selected(ui), gif);
    await ui.apply("#abcdef");
    assert.equal(JSON.parse(await d06Theme(first)).logo, gif);
  });
});

test("D07: an invalid article image is never used as the published logo", async () => {
  await withPublishDirs(async (center, out) => {
    const bytes = Buffer.from("not really a picture");
    const hash = d07Hash(bytes);
    await writeFile(join(center, "images", hash), bytes);
    await writePublishableResetArticle(center, { includeImage: true, imageHash: hash });
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([centerRow("reset-password", "/help/reset-password", "Account")]));
    await writeFile(join(center, "theme.json"), JSON.stringify({ version: 1, logo: hash }));
    const report = runPublishCenter(center, out);
    assert.equal(report.theme.logo, false);
    assert.match(report.theme.logoWarning, /logo/);
    assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /class="site-logo"/);
    assert.ok((await publicFiles(out)).includes(`images/${hash}.bin`));
  });
});

const d07Apply = async (filesystem, store, bytes, extra = {}) => {
  const hash = d07Hash(bytes);
  const { baseline } = await centerFolderApi.readCenterThemeSnapshot(filesystem);
  const { version: _version, ...fields } = { ...D06_THEME, logo: hash };
  const compiled = compileCenterTheme({ ...fields, imageHashes: [hash] });
  return centerFolderApi.applyCenterDesign({
    ...fields, expected: baseline, reviewedBytes: compiled.bytes, reviewedDigest: d07Hash(compiled.bytes),
    ...await d06Writer(filesystem, store), logoAsset: { hash, bytes }, logoApproved: hash, ...extra,
  });
};

test("D07: Apply writes a missing logo once, reuses a matching one and refuses a conflicting file", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const bytes = await d07Png(8, 8);
  const hash = d07Hash(bytes);
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const writes = [];
    const base = createNodeCenterFilesystem(folder);
    const filesystem = { ...base, writeFile: async (path, data) => { writes.push(path); return base.writeFile(path, data); } };
    const store = createDesignStore(d06MemoryStorage());
    assert.match((await d07Apply(filesystem, store, bytes, { logoApproved: "" })).error, /Review the new logo/);
    assert.match((await d07Apply(filesystem, store, bytes, { logoAsset: { hash, bytes: await d07Png(9, 9) } })).error, /does not match/);
    assert.match((await d07Apply(filesystem, store, bytes, { logoAsset: { hash: "b".repeat(64), bytes } })).error, /does not match/);
    const tagged = await d07Png(8, 8, { extra: [d07Chunk("tEXt", Buffer.from("a\0b"))] });
    assert.match((await d07Apply(filesystem, store, tagged)).error, /cleaned PNG/);
    assert.deepEqual(writes, []);
    const result = await d07Apply(filesystem, store, bytes);
    assert.equal(result.ok, true);
    assert.equal(result.assetWritten, hash);
    assert.deepEqual(writes, [`images/${hash}`, "theme.json.tmp"]);
    await writeFile(join(folder, "theme.json"), D06_BASE);
    writes.length = 0;
    const reused = await d07Apply(filesystem, store, bytes);
    assert.equal(reused.ok, true);
    assert.equal(reused.assetWritten, undefined);
    assert.deepEqual(writes, ["theme.json.tmp"]);
    for (const bad of [Buffer.alloc(0), Buffer.from("other")]) {
      await writeFile(join(folder, "theme.json"), D06_BASE);
      await writeFile(join(folder, "images", hash), bad);
      writes.length = 0;
      const refused = await d07Apply(filesystem, store, bytes);
      assert.equal(refused.ok, false);
      assert.match(refused.error, /different or empty/);
      assert.deepEqual(writes, []);
      assert.deepEqual(await readFile(join(folder, "images", hash)), bad);
    }
  });
});

test("D07: each failure while applying a logo leaves theme.json and reports any new file", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const bytes = await d07Png(8, 8);
  const hash = d07Hash(bytes);
  const path = `images/${hash}`;
  const cases = {
    backup: { extra: { saveBackup: async () => { throw new Error("quota"); } }, asset: false, match: /backed up/ },
    stale: { during: async (base) => base.writeFile("theme.json", `${D06_BASE} `), asset: false, match: /changed after/, theme: `${D06_BASE} ` },
    closed: { extra: { beginCommit: () => "closed" }, asset: false, match: /closed/ },
    quota: { fail: (target) => target === path && Object.assign(new Error("full"), { name: "QuotaExceededError" }), asset: false, match: /storage space/ },
    denied: { fail: (target) => target === path && Object.assign(new Error("no"), { name: "NotAllowedError" }), asset: false, match: /permission/ },
    corrupt: { after: async (base, target) => { if (target === path) await base.writeFile(path, "broken"); }, asset: true, match: /does not match the reviewed image/ },
    raced: { after: async (base, target) => { if (target === path) await base.writeFile("theme.json", '{"version":2}'); }, asset: true, match: /changed after/, theme: '{"version":2}' },
    theme: { fail: (target) => target === "theme.json.tmp" && new Error("no"), asset: true, match: /unchanged/ },
  };
  for (const [name, spec] of Object.entries(cases)) {
    await withCenterFixture(async (folder) => {
      await writeFile(join(folder, "theme.json"), D06_BASE);
      const base = createNodeCenterFilesystem(folder);
      const store = createDesignStore(d06MemoryStorage());
      const prior = await centerFolderApi.applyCenterDesign({ ...await d06Proposal(base, { background: "#112233" }), ...await d06Writer(base, store) });
      await writeFile(join(folder, "theme.json"), D06_BASE);
      const filesystem = {
        ...base,
        writeFile: async (target, data) => {
          const error = spec.fail?.(target);
          if (error) throw error;
          await base.writeFile(target, data);
          await spec.after?.(base, target);
        },
      };
      const writer = await d06Writer(filesystem, store);
      const extra = { ...spec.extra };
      if (spec.during) extra.saveBackup = async (operation) => { const saved = await writer.saveBackup(operation); await spec.during(base); return saved; };
      const result = await d07Apply(filesystem, store, bytes, extra);
      assert.equal(result.ok, false, name);
      assert.match(result.error, spec.match, name);
      assert.equal(await readFile(join(folder, "theme.json"), "utf8"), spec.theme || D06_BASE, name);
      assert.equal((await base.readFile(path)) != null, spec.asset, name);
      if (spec.asset) {
        assert.equal(result.assetWritten, hash, name);
        assert.match(result.error, new RegExp(path), name);
      }
      assert.equal(store.readOperation("c1", prior.operationId).aborted, false, name);
      if (name === "theme") {
        const retry = await d07Apply(base, store, bytes);
        assert.equal(retry.ok, true);
        assert.equal(retry.assetWritten, undefined);
      }
    });
  }
});

test("D07: a failed theme write after a new logo is reported in Site Design", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    const hash = await d07Pick(ui, await d07Png(12, 12));
    await d06DenyNextStream(first);
    await ui.review();
    const message = await ui.confirm();
    assert.match(message, new RegExp(`images/${hash}`));
    assert.equal(await d06Theme(first), D06_BASE);
    assert.equal(await d07Selected(ui), hash);
    await ui.review();
    await expect(ui.design.locator("[data-site-design-logo-review]")).toContainText("already in this center");
    assert.match(await ui.confirm(), /Applied theme\.json/);
    assert.equal(JSON.parse(await d06Theme(first)).logo, hash);
  });
});

test("D07: closing before the logo is written adds no file", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const ui = await open(first);
    const other = await page();
    await d07Pick(ui, await d07Png(12, 12));
    await ui.review();
    await d06Barrier(first);
    await ui.action("confirm-site-design-apply").click();
    await d06Paused(first);
    await ui.design.locator("[data-site-design-back]").click();
    await d06Release(first);
    await d06LockIdle(other);
    assert.deepEqual(await d07Images(other), [DESIGN_SAMPLE_HASH]);
    assert.equal(await d06Theme(other), D06_BASE);
  });
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07: a read-only folder downloads a design archive that publishes in ${engineName}`, async (t) => {
    const engine = (await import("@playwright/test"))[engineName];
    await withD06Browser(t, engine, async ({ first, page }) => {
      const pick = async (target) => {
        await revealWriterArticles(target);
        await target.locator('[data-action="articles"]:visible').click();
        await target.locator("input[webkitdirectory]").first().setInputFiles(resolve("demo/sample-center"));
        await expect(target.locator("[data-writer-title]")).toBeVisible();
        if (!await target.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
          await revealWriterArticles(target);
          await target.locator('[data-action="articles"]:visible').click();
        }
        await target.getByRole("button", { name: "Site Design", exact: true }).click();
        const design = target.locator("[data-site-design]");
        await expect(design).toBeVisible();
        return d06Ui(design);
      };
      const ui = await pick(first);
      await d07Pick(ui, await d07Png(10, 10), "unselected.png");
      const hash = await d07Pick(ui, await d07Png(24, 12));
      await expect(ui.action("download-site-design")).toHaveText("Download design files");
      const archive = await d07Archive(first, () => ui.action("download-site-design").click());
      assert.equal(archive.filename, "folio-design.zip");
      assert.deepEqual(Object.keys(archive), [`images/${hash}`, "theme.json", "SHA256SUMS", "TRANSFER.txt"]);
      assert.equal(d07Hash(archive[`images/${hash}`]), hash);
      assert.equal(JSON.parse(archive["theme.json"]).logo, hash);
      assert.equal(archive.SHA256SUMS.toString(), `${hash}  images/${hash}\n${d07Hash(archive["theme.json"])}  theme.json\n`);
      assert.match(archive["TRANSFER.txt"].toString(), /Copy images\/[\s\S]*Then copy theme\.json/);
      assert.equal(Object.values(archive).some((bytes) => bytes.includes("private-holiday") || bytes.includes("unselected")), false);
      await withPublishDirs(async (center, out) => {
        await copyDesignSample(center);
        await writeFile(join(center, "images", hash), archive[`images/${hash}`]);
        await writeFile(join(center, "theme.json"), archive["theme.json"]);
        const report = publishDesignCenter(center, out, ["--base", "/help/"]);
        assert.equal(report.theme.logo, true);
        assert.equal(d07Hash(await readFile(join(out, "images", `${hash}.png`))), hash);
      });
      await ui.save();
      await first.close();
      const again = await pick(await page());
      assert.equal(await d07Selected(again), "");
      await again.design.getByRole("button", { name: "Use this draft here" }).click();
      assert.equal(await d07Selected(again), hash);
      await expect(again.design.locator("[data-site-design-logo-details]")).toContainText("24 × 12");
    }, { picked: true });
  });
}

test("D07: without Web Locks a new logo can be drafted and exported but not applied", async (t) => {
  await withD06Browser(t, chromium, async ({ context, first, page, open }) => {
    const tab = await d06NoLocks(context, first, page);
    const ui = await open(tab);
    const hash = await d07Pick(ui, await d07Png(12, 12));
    assert.match(await ui.save(), /Saved a private design draft/);
    await ui.review();
    await expect(ui.action("confirm-site-design-apply")).toBeHidden();
    await ui.design.locator("[data-site-design-return-fields]").click();
    const archive = await d07Archive(tab, () => ui.action("download-site-design").click());
    assert.ok(archive[`images/${hash}`]);
    assert.deepEqual(await d07Images(tab), [DESIGN_SAMPLE_HASH]);
  });
});

test("D07: the published logo is verified on every page and survives approval, republish and rollback", async () => {
  const bytes = await d07Png(120, 30);
  const hash = d07Hash(bytes);
  const unused = await d07Png(10, 10);
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      for (const id of SITE_DESIGN_SAMPLE_IDS.slice(0, 5)) await approveCenterArticle({ center, id });
      const plain = await publishCenter({ center, out, base, requireApproval: true, verifyStaged: verifyStagedSite });
      assert.equal(plain.verification.status, "passed", JSON.stringify(plain.verification));
      const approvals = await designFileDigests(join(center, ".folio-approved"));
      await writeFile(join(center, "images", hash), bytes);
      await writeFile(join(center, "images", d07Hash(unused)), unused);
      await writeFile(join(center, "theme.json"), d06Json({ logo: hash }));
      const report = await publishCenter({ center, out, base, requireApproval: true, verifyStaged: verifyStagedSite });
      assert.equal(report.verification.status, "passed", JSON.stringify(report.verification));
      assert.equal(report.verification.logos, report.verification.pages);
      const files = await publicFiles(out);
      assert.ok(files.includes(`images/${hash}.png`));
      assert.equal(files.some((file) => file.includes(d07Hash(unused))), false);
      for (const file of ["index.html", "404.html", "categories/writing/index.html", "save-a-draft/index.html"]) {
        assert.match(await readFile(join(out, file), "utf8"), new RegExp(`class="site-logo" src="${base}images/${hash}\\.png" alt=""`), file);
      }
      assert.deepEqual(await designFileDigests(join(center, ".folio-approved")), approvals);
      const again = await publishCenter({ center, out, base, requireApproval: true });
      assert.deepEqual(again.changes.files, { added: [], updated: [], removed: [] });
      const broken = await verifyStagedSite({
        directory: out, base, files, pages: [{ href: base, title: JSON.parse(await readFile(join(center, "catalog.json"), "utf8")).title }],
        header: { siteTitle: JSON.parse(await readFile(join(center, "catalog.json"), "utf8")).title, home: base, logo: `${base}images/other.png` },
      });
      assert.ok(broken.failures.some((failure) => failure.check === "logo"));
      await (await import("./scripts/publish-center.mjs")).rollbackCenter({ out });
      assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /class="site-logo"/);
    });
  }
});

test("D07: the watcher and the GitHub Action publish a new logo and leave out a bad one", async () => {
  const bytes = await d07Png(16, 16);
  const hash = d07Hash(bytes);
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    const inbox = join(dirname(out), "inbox");
    await mkdir(inbox);
    const runs = [];
    const controller = new AbortController();
    const watching = watchLocalWorkflow({
      config: { center, inbox }, state: join(dirname(out), "state.json"), signal: controller.signal, intervalMs: 30, settleMs: 100,
      run: async () => { runs.push(await publishCenter({ center, out })); return { status: "complete" }; },
    });
    try {
      await expect.poll(() => runs.length, { timeout: 10000 }).toBe(1);
      await writeFile(join(center, "images", hash), bytes);
      await expect.poll(() => runs.length, { timeout: 10000 }).toBe(2);
      assert.equal(runs[1].theme.logo, false);
      await writeFile(join(center, "theme.json"), d06Json({ logo: hash }));
      await expect.poll(() => runs.length, { timeout: 10000 }).toBe(3);
      assert.equal(runs[2].theme.logo, true);
    } finally {
      controller.abort();
      await watching;
    }
  });
  await withHelpCenterRepository(async ({ mine, init, push, act, site, git }) => {
    init();
    await mkdir(join(mine, "center/images"), { recursive: true });
    await writeFile(join(mine, "center/images", hash), bytes);
    await writeFile(join(mine, "center/theme.json"), d06Json({ logo: hash }));
    push("Logo");
    assert.equal((await act()).status, 0);
    assert.match(site("index.html"), new RegExp(`images/${hash}\\.png`));
    git("pull", "--quiet", "--rebase", "origin", "main");
    const bad = Buffer.from("plain text");
    await writeFile(join(mine, "center/images", d07Hash(bad)), bad);
    await writeFile(join(mine, "center/theme.json"), d06Json({ logo: d07Hash(bad) }));
    push("Bad logo");
    const result = await act();
    assert.equal(result.status, 0, result.stdout);
    assert.match(result.stdout, /logoWarning/);
    assert.doesNotMatch(site("index.html"), /class="site-logo"/);
  });
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07: logo controls and the header fit small screens in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, open }) => {
      const ui = await open(first);
      const choose = ui.design.locator("[data-site-design-logo-choose]");
      await choose.focus();
      const [chooser] = await Promise.all([first.waitForEvent("filechooser"), first.keyboard.press("Enter")]);
      await chooser.setFiles({ name: "wide.png", mimeType: "image/png", buffer: await d07Png(1600, 100) });
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("1600 × 100");
      const frame = ui.design.frameLocator("[data-site-design-frame]");
      for (const width of [390, 768, 1280]) {
        await ui.design.locator(`[data-site-design-width='${width}']`).click();
        await expect.poll(() => frame.locator(".site-logo").evaluate((node) => node.naturalWidth)).toBe(1600);
        const box = await frame.locator("header").evaluate((header) => {
          const logo = header.querySelector(".site-logo").getBoundingClientRect();
          const title = header.querySelector(".site-name span").getBoundingClientRect();
          const view = header.ownerDocument.defaultView;
          return { logo: logo.width, right: title.right, width: view.innerWidth, overflow: header.ownerDocument.documentElement.scrollWidth - view.innerWidth };
        });
        assert.equal(box.width, width);
        assert.ok(box.logo > 0 && box.logo <= 192, JSON.stringify(box));
        assert.ok(box.right <= width, JSON.stringify(box));
        assert.ok(box.overflow <= 0, JSON.stringify(box));
      }
      for (const [width, height] of [[320, 568], [568, 320], [390, 844]]) {
        await first.setViewportSize({ width, height });
        const settings = ui.design.locator("button[data-site-design-pane='settings']");
        await settings.click();
        for (const control of [choose, ui.design.locator("[data-site-design-logo-remove]")]) {
          await control.scrollIntoViewIfNeeded();
          await control.click({ trial: true });
          assert.ok((await control.boundingBox()).height >= 44);
        }
        assert.equal(await ui.design.locator(".site-design__inspector").evaluate((node) => node.scrollWidth - node.clientWidth), 0);
        await ui.review();
        await expect(ui.design.locator("[data-site-design-logo-review]")).toBeVisible();
        assert.equal(await ui.design.locator(".site-design__inspector").evaluate((node) => node.scrollWidth - node.clientWidth), 0);
        await ui.action("cancel-site-design-review").tap();
      }
      await first.evaluate(() => { document.documentElement.style.zoom = "1.5"; });
      await choose.scrollIntoViewIfNeeded();
      await choose.click({ trial: true });
      await first.evaluate(() => { document.documentElement.style.zoom = ""; });
      await ui.design.locator("[data-site-design-logo-remove]").tap();
      assert.equal(await d07Selected(ui), "");
      await expect(choose).toBeFocused();
    });
  });
}

test("D07: the preview header matches the published header", async (t) => {
  await withD06Browser(t, chromium, async ({ context, first, open }) => {
    const ui = await open(first);
    const hash = await d07Pick(ui, await d07Png(30, 120));
    const frame = ui.design.frameLocator("[data-site-design-frame]");
    const measure = (node) => {
      const logo = node.querySelector(".site-logo").getBoundingClientRect();
      const title = node.querySelector(".site-name span").getBoundingClientRect();
      return [logo.x, logo.y, logo.width, logo.height, title.x, title.y].map(Math.round);
    };
    const previewed = {};
    for (const width of [390, 768, 1280]) {
      await ui.design.locator(`[data-site-design-width='${width}']`).click();
      await expect.poll(() => frame.locator(".site-logo").evaluate((node) => node.naturalHeight)).toBe(120);
      previewed[width] = await frame.locator("header").evaluate(measure);
    }
    await ui.review();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "images", hash), await d07Read(first, `images/${hash}`));
      await writeFile(join(center, "theme.json"), await d06Theme(first));
      publishDesignCenter(center, out);
      const server = createStagedSiteServer({ directory: out, base: "/", files: await publicFiles(out) });
      await new Promise((done) => server.listen(0, "127.0.0.1", done));
      try {
        const reader = await context.browser().newPage();
        for (const width of [390, 768, 1280]) {
          await reader.setViewportSize({ width, height: 800 });
          await reader.goto(`http://127.0.0.1:${server.address().port}/`);
          assert.deepEqual(await reader.locator("header").evaluate(measure), previewed[width], String(width));
        }
        await reader.close();
      } finally {
        await closeListeningServer(server);
      }
    });
  });
});

const d07RawPng = async ({ width = 8, height = 8, depth = 8, color = 6, interlace = 0, data, palette } = {}) => {
  const { deflateSync } = await import("node:zlib");
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([depth, color, 0, 0, interlace], 8);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"), d07Chunk("IHDR", header),
    ...(palette ? [d07Chunk("PLTE", palette)] : []),
    d07Chunk("IDAT", deflateSync(data)), d07Chunk("IEND"),
  ]);
};
const d07PngCases = async () => {
  const filtered = (filter) => Buffer.from([filter, 12, 24, 36, 255]);
  return {
    valid: {
      rgba: await d07RawPng({ width: 1, height: 1, data: filtered(4) }),
      gray: await d07RawPng({ width: 8, height: 2, depth: 1, color: 0, data: Buffer.alloc(4) }),
      grayAlpha: await d07RawPng({ width: 2, height: 2, depth: 16, color: 4, data: Buffer.alloc(18) }),
      rgb: await d07RawPng({ width: 2, height: 2, color: 2, data: Buffer.alloc(14) }),
      indexed: await d07RawPng({ width: 4, height: 2, depth: 2, color: 3, palette: Buffer.alloc(12, 90), data: Buffer.alloc(4) }),
      adam7: await d07RawPng({ interlace: 1, data: Buffer.alloc(8 * 8 * 4 + 15) }),
      adam7Tiny: await d07RawPng({ width: 1, height: 1, interlace: 1, data: filtered(0) }),
    },
    invalid: {
      depth: await d07RawPng({ depth: 4, data: Buffer.alloc((8 * 2 + 1) * 8) }),
      filter: await d07RawPng({ width: 1, height: 1, data: filtered(5) }),
      adam7Filter: await d07RawPng({ width: 1, height: 1, interlace: 1, data: filtered(5) }),
      adam7Short: await d07RawPng({ interlace: 1, data: Buffer.alloc(5) }),
      long: await d07RawPng({ width: 1, height: 1, data: Buffer.alloc(6) }),
      indexed16: await d07RawPng({ width: 1, height: 1, depth: 16, color: 3, palette: Buffer.alloc(3), data: Buffer.alloc(3) }),
    },
  };
};

test("D07 corrections: malformed PNG data is left out of the published header", async () => {
  const { checkLogoPixels, inspectLogoImage } = await import("./scripts/logo-image.js");
  const { valid, invalid } = await d07PngCases();
  assert.equal(inspectLogoImage(invalid.depth).ok, false);
  for (const [name, bytes] of Object.entries(valid)) assert.equal((await checkLogoPixels(bytes)).ok, true, name);
  for (const [name, bytes] of Object.entries(invalid)) assert.equal((await checkLogoPixels(bytes)).ok, false, name);
  for (const publisher of [resolve("scripts/publish-center.mjs"), join(root, "publish-center.mjs")]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      for (const [name, bytes] of [...Object.entries(valid), ...Object.entries(invalid)]) {
        const hash = d07Hash(bytes);
        await writeFile(join(center, "images", hash), bytes);
        await writeFile(join(center, "theme.json"), JSON.stringify({ version: 1, logo: hash }));
        const checked = publishDesignCenter(center, out, ["--check", "--base", "/help/"], publisher);
        const report = publishDesignCenter(center, out, ["--base", "/help/"], publisher);
        const good = name in valid;
        assert.equal(checked.theme.logo, good, name);
        assert.equal(report.theme.logo, good, name);
        const home = await readFile(join(out, "index.html"), "utf8");
        assert.match(home, /class="site-name"/);
        assert.equal(home.includes('class="site-logo"'), good, name);
        assert.equal((await publicFiles(out)).includes(`images/${hash}.png`), good, name);
        if (!good) {
          assert.match(report.theme.logoWarning, /logo was left out/);
          assert.doesNotMatch(report.theme.logoWarning, /\.\./);
        }
      }
    });
  }
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    const hash = d07Hash(invalid.filter);
    await writeFile(join(center, "images", hash), invalid.filter);
    await writeFile(join(center, "theme.json"), JSON.stringify({ version: 1, logo: hash }));
    const staged = await publishCenter({ center, out, base: "/help/", verifyStaged: verifyStagedSite });
    assert.equal(staged.verification.status, "passed", JSON.stringify(staged.verification));
    assert.equal(staged.verification.logos, undefined);
    assert.equal(staged.theme.logo, false);
  });
  await withPublishDirs(async (center, out) => {
    const hash = d07Hash(invalid.filter);
    await writeFile(join(center, "images", hash), invalid.filter);
    await writePublishableResetArticle(center, { includeImage: true, imageHash: hash });
    await writeFile(join(center, "catalog.json"), centerCatalogJSON([centerRow("reset-password", "/help/reset-password", "Account")]));
    await writeFile(join(center, "theme.json"), JSON.stringify({ version: 1, logo: hash }));
    const report = runPublishCenter(center, out);
    assert.equal(report.theme.logo, false);
    assert.ok((await publicFiles(out)).includes(`images/${hash}.png`));
    assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /class="site-logo"/);
  });
});

test("D07 corrections: Apply refuses a PNG with malformed pixel data", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const { invalid } = await d07PngCases();
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const filesystem = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const pending = await d07Apply(filesystem, store, invalid.filter);
    assert.equal(pending.ok, false);
    const hash = d07Hash(invalid.filter);
    await writeFile(join(folder, "images", hash), invalid.filter);
    const existing = await guardedThemeSave({ filesystem, ...D06_THEME, logo: hash });
    assert.equal(existing.ok, false);
    assert.match(existing.error, /damaged or incomplete/);
    assert.equal(await readFile(join(folder, "theme.json"), "utf8"), D06_BASE);
  });
});

const d07Remove = (page, hash) => page.evaluate(async (name) => {
  await (await (await window.showDirectoryPicker()).getDirectoryHandle("images")).removeEntry(name);
}, hash);
const d07CountWrites = (page) => page.evaluate(() => {
  window.d07Writes = [];
  const create = FileSystemFileHandle.prototype.createWritable;
  FileSystemFileHandle.prototype.createWritable = function counted(...args) {
    window.d07Writes.push(this.name);
    return create.apply(this, args);
  };
});
const d07Writes = (page) => page.evaluate(() => [...window.d07Writes]);
const d07ChooseSame = async (ui, bytes, size) => {
  await d07Choose(ui, bytes);
  await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText(size);
  return d07Selected(ui);
};

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07 corrections: a missing logo file that theme.json names can be repaired in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, page, open }) => {
      const source = await d07Png(30, 12);
      let ui = await open(first);
      const hash = await d07Pick(ui, source);
      await ui.review();
      assert.match(await ui.confirm(), /Applied theme\.json/);
      const spelled = `${JSON.stringify({ ...D06_THEME, logo: hash })}  \n`;
      await d06Theme(first, spelled);
      await d07Remove(first, hash);
      await first.close();

      const next = await page();
      ui = await open(next);
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("missing");
      assert.equal(await d07ChooseSame(ui, source, "30 × 12"), hash);
      assert.match(await ui.save(), /Saved a private design draft/);
      await d07CountWrites(next);
      await ui.review();
      const review = ui.design.locator("[data-site-design-logo-review]");
      await expect(review).toContainText("Adds the missing logo file");
      await expect(review).toContainText("restore the public logo on the next publish");
      assert.match(await ui.confirm(), /Added the missing logo file/);
      assert.deepEqual(await d07Writes(next), [hash]);
      assert.equal(await d06Theme(next), spelled);
      assert.equal(d07Hash(await d07Read(next, `images/${hash}`)), hash);
      assert.equal((await d06Operations(next)).length, 1);
      await next.close();

      const last = await page();
      ui = await open(last);
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("30 × 12");
      await expect(ui.design.frameLocator("[data-site-design-frame]").locator(".site-logo")).toBeVisible();
      await d07CountWrites(last);
      await ui.review();
      assert.match(await ui.confirm(), /No file was written/);
      assert.deepEqual(await d07Writes(last), []);
      await withPublishDirs(async (center, out) => {
        await copyDesignSample(center);
        await writeFile(join(center, "images", hash), await d07Read(last, `images/${hash}`));
        await writeFile(join(center, "theme.json"), await d06Theme(last));
        assert.equal(publishDesignCenter(center, out).theme.logo, true);
      });
    });
  });
}

test("D07 corrections: a refused or failed logo repair keeps the draft and the earlier recovery point", async (t) => {
  for (const mode of ["stale", "close"]) {
    await withD06Browser(t, chromium, async ({ first, page, open }) => {
      const source = await d07Png(20, 10);
      let ui = await open(first);
      const hash = await d07Pick(ui, source);
      await ui.review();
      await ui.confirm();
      const applied = await d06Theme(first);
      const [prior] = await d06Operations(first);
      await d07Remove(first, hash);
      await first.close();
      const next = await page();
      ui = await open(next);
      await d07ChooseSame(ui, source, "20 × 10");
      await ui.save();
      await ui.review();
      if (mode === "stale") await d06Theme(next, `${applied} `);
      else {
        await next.evaluate((name) => {
          const create = FileSystemFileHandle.prototype.createWritable;
          FileSystemFileHandle.prototype.createWritable = async function failing(...args) {
            const writable = await create.apply(this, args);
            if (this.name === name) {
              FileSystemFileHandle.prototype.createWritable = create;
              writable.close = async () => { throw new Error("close failed"); };
            }
            return writable;
          };
        }, hash);
      }
      const message = await ui.confirm();
      assert.match(message, mode === "stale" ? /changed after/ : /could not be saved/);
      assert.equal(await d06Theme(next), mode === "stale" ? `${applied} ` : applied);
      assert.deepEqual(await d06Records(next, "folio.design.retired.v1."), []);
      assert.deepEqual(await d06Operations(next), [prior]);
      assert.equal(await d07Selected(ui), hash);
      const exportButton = mode === "stale"
        ? ui.design.locator("[data-site-design-conflict] [data-action='export-site-design-draft']")
        : ui.design.locator("[data-site-design-export]");
      const archive = await d07Archive(next, () => exportButton.click());
      assert.equal(archive.filename, "folio-design-draft.zip");
      assert.equal(d07Hash(archive[`draft/logo-${hash}.png`]), hash);
      if (mode === "close") {
        assert.match(message, new RegExp(`images/${hash}`));
        await ui.review();
        await expect(ui.design.locator("[data-site-design-logo-review]")).toContainText("does not match its name");
        await expect(ui.action("confirm-site-design-apply")).toBeDisabled();
        await ui.action("cancel-site-design-review").click();
        assert.equal((await d07Read(next, `images/${hash}`)).length, 0);
        await d07Remove(next, hash);
        await ui.review();
        assert.match(await ui.confirm(), /Added the missing logo file/);
        assert.match(await ui.recover(), /Restored the previous theme\.json/);
        assert.equal(await d06Theme(next), D06_BASE);
      }
    });
  }
});

test("D07 corrections: logo repair handles races and matching files", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const bytes = await d07Png(8, 8);
  const hash = d07Hash(bytes);
  const path = `images/${hash}`;
  const theme = d06Json({ logo: hash });
  const run = async (setup) => withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), theme);
    const base = createNodeCenterFilesystem(folder);
    const writes = [];
    const filesystem = { ...base, writeFile: async (target, data) => { writes.push(target); await base.writeFile(target, data); } };
    const store = createDesignStore(d06MemoryStorage());
    const extra = await setup({ base, filesystem }) || {};
    const result = await d07Apply(filesystem, store, bytes, extra);
    return { result, writes, theme: await readFile(join(folder, "theme.json"), "utf8"), image: await base.readFile(path), operations: store.listOperations("c1") };
  });
  const fixed = await run(() => {});
  assert.equal(fixed.result.repaired, true);
  assert.deepEqual(fixed.writes, [path]);
  assert.equal(fixed.theme, theme);
  assert.deepEqual(fixed.operations, []);
  const matching = await run(async ({ base }) => { await base.writeFile(path, bytes); });
  assert.equal(matching.result.unchanged, true);
  assert.deepEqual(matching.writes, []);
  const empty = await run(async ({ base }) => { await base.writeFile(path, Buffer.alloc(0)); });
  assert.match(empty.result.error, /different or empty/);
  assert.deepEqual(empty.writes, []);
  const during = await run(({ base }) => {
    let calls = 0;
    return { guard: async () => { if ((calls += 1) === 2) await base.writeFile("theme.json", '{"version":2}'); return ""; } };
  });
  assert.equal(during.result.stale, true);
  assert.deepEqual(during.writes, []);
  assert.equal(during.theme, '{"version":2}');
  const closed = await run(() => ({ beginCommit: () => "closed" }));
  assert.equal(closed.result.error, "closed");
  assert.deepEqual(closed.writes, []);
  const appeared = await run(({ base, filesystem }) => {
    filesystem.createFile = async (target) => { await base.writeFile(target, "other"); return false; };
  });
  assert.match(appeared.result.error, /appeared/);
  assert.equal(appeared.image.toString(), "other");
  const after = await run(({ base, filesystem }) => {
    filesystem.createFile = async (target, data) => { await base.writeFile(target, data); await base.writeFile("theme.json", `${theme} `); return true; };
  });
  assert.equal(after.result.ok, false);
  assert.equal(after.result.assetWritten, hash);
  assert.match(after.result.error, new RegExp(path));
  assert.equal(after.theme, `${theme} `);
  const unlocked = await run(({ filesystem }) => { filesystem.kind = "file-system-access"; });
  assert.match(unlocked.result.error, /cannot coordinate/);
  assert.deepEqual(unlocked.writes, []);
});

test("D07 corrections: a repair draft without Web Locks can only be exported", async (t) => {
  await withD06Browser(t, chromium, async ({ context, first, page, open }) => {
    const source = await d07Png(20, 10);
    const ui = await open(first);
    const hash = await d07Pick(ui, source);
    await ui.review();
    await ui.confirm();
    await d07Remove(first, hash);
    const tab = await d06NoLocks(context, first, page);
    const again = await open(tab);
    await d07ChooseSame(again, source, "20 × 10");
    await again.review();
    await expect(again.action("confirm-site-design-apply")).toBeHidden();
    await again.design.locator("[data-site-design-return-fields]").click();
    const archive = await d07Archive(tab, () => again.action("download-site-design").click());
    assert.equal(d07Hash(archive[`images/${hash}`]), hash);
    assert.deepEqual(await d07Images(tab), [DESIGN_SAMPLE_HASH]);
  });
});

const d07Header = async (ui) => {
  const frame = ui.design.frameLocator("[data-site-design-frame]");
  await expect(frame.locator(".site-name")).toBeVisible();
  return frame.locator(".site-logo").count();
};
// Persistent WebKit does not always report a second download, so there the generated file is read as it is created.
const d07ThemeDownload = async (page, ui, engineName) => {
  if (engineName === "webkit") {
    await page.evaluate(() => {
      const create = URL.createObjectURL;
      window.d07Blob = null;
      URL.createObjectURL = (blob) => {
        if (blob instanceof Blob && blob.type === "application/json") window.d07Blob = blob.text();
        URL.createObjectURL = create;
        return create.call(URL, blob);
      };
    });
    await ui.action("download-site-design").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => Boolean(window.d07Blob));
    return page.evaluate(() => window.d07Blob);
  }
  const [download] = await Promise.all([page.waitForEvent("download"), ui.action("download-site-design").click()]);
  assert.equal(download.suggestedFilename(), "theme.json");
  return readFile(await download.path(), "utf8");
};

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07 corrections: reload, reuse and recovery read the live logo in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, page, open }) => {
      const source = await d07Png(28, 14);
      const a = await open(first);
      const second = await page();
      const b = await open(second);
      await b.background.fill("#ffeeee");
      await b.review();
      const hash = await d07Pick(a, source);
      await a.review();
      assert.match(await a.confirm(), /Applied theme\.json/);
      const applied = await d06Theme(first);
      assert.match(await b.confirm(), /changed after/);
      await b.action("reload-site-design").click();
      await expect(b.status).toContainText("Showing the theme");
      await expect(b.design.locator("[data-site-design-logo-details]")).toContainText("28 × 14");
      assert.equal(await d07Header(b), 1);
      const kept = await d06Download(second, () => b.design.locator("[data-site-design-export]").click());
      assert.equal(JSON.parse(kept).background, "#ffeeee");
      await b.background.fill("#abcdee");
      const third = await page();
      const fresh = await open(third);
      await fresh.background.fill("#abcdee");
      const reloaded = await d07ThemeDownload(second, b, engineName);
      assert.equal(reloaded, await d07ThemeDownload(third, fresh, engineName));
      assert.equal(JSON.parse(reloaded).logo, hash);
      assert.equal(await d06Theme(first), applied);
      await third.close();
      await b.review();
      assert.match(await b.confirm(), /Applied theme\.json/);
      assert.deepEqual([JSON.parse(await d06Theme(first)).background, JSON.parse(await d06Theme(first)).logo], ["#abcdee", hash]);

      await b.action("remove-site-design-logo").click();
      await b.review();
      assert.match(await b.confirm(), /Applied theme\.json/);
      await d07Remove(second, hash);
      assert.match(await b.recover(), /Restored the previous theme\.json/);
      assert.equal(JSON.parse(await d06Theme(first)).logo, hash);
      await expect(b.design.locator("[data-site-design-logo-details]")).toContainText("missing");
      assert.equal(await d07Header(b), 0);
      assert.deepEqual(await d07Images(first), [DESIGN_SAMPLE_HASH]);
      await b.action("download-site-design").click();
      await expect(b.status).toContainText("Nothing was downloaded");
      const fourth = await page();
      const check = await open(fourth);
      assert.equal(await d07Header(check), 0);
      await fourth.close();
    });
  });

  test(`D07 corrections: a logo another tab installed is reused in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, page, open }) => {
      const source = await d07Png(22, 11);
      const a = await open(first);
      const second = await page();
      const b = await open(second);
      const hash = await d07Pick(a, source);
      assert.equal(await d07Pick(b, source), hash);
      await a.review();
      await a.confirm();
      assert.match(await a.recover(), /Restored the previous theme\.json/);
      await d07CountWrites(second);
      await b.review();
      await expect(b.design.locator("[data-site-design-logo-review]")).toContainText("already in this center");
      assert.match(await b.confirm(), /Applied theme\.json/);
      assert.deepEqual(await d07Writes(second), ["theme.json"]);
      await expect(b.design.locator("[data-site-design-logo-details]")).not.toContainText("Kept in this browser");
      await b.background.fill("#cccccc");
      await b.review();
      await expect(b.design.locator("[data-site-design-logo-review]")).toBeHidden();
    });
  });
}

test("D07 corrections: a replaced logo file is reported and never shown as current", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    const hash = await d07Pick(ui, await d07Png(16, 8));
    await ui.save();
    await ui.review();
    await ui.confirm();
    await ui.background.fill("#abcdef");
    await ui.save();
    await d07Write(first, `images/${hash}`, await d07Png(4, 4));
    await ui.design.locator("[data-site-design-back]").click();
    await first.locator('[data-action="articles"]:visible').click();
    await first.getByRole("button", { name: "Site Design", exact: true }).click();
    const again = d06Ui(first.locator("[data-site-design]"));
    await expect(again.design.locator("[data-site-design-logo-details]")).toContainText("does not match its name");
    assert.equal(await d07Header(again), 0);
    await again.review();
    await expect(again.action("confirm-site-design-apply")).toBeDisabled();
  });
});

test("D07 corrections: conflict reconciliation keeps a private logo and reads the live one", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const a = await open(first);
    const second = await page();
    const b = await open(second);
    const mine = await d07Pick(b, await d07Png(12, 12));
    const theirs = await d07Pick(a, await d07Png(14, 14));
    await a.review();
    await a.confirm();
    await b.review();
    assert.match(await b.confirm(), /changed after/);
    await b.design.locator("[data-site-design-conflict] [data-action='reconcile-site-design']").click();
    await expect(b.design.locator("[data-site-design-review]")).toBeVisible();
    assert.equal(await d07Selected(b), mine);
    await expect(b.design.locator(`[data-site-design-logo][value="${theirs}"]`)).toHaveCount(1);
    await expect(b.design.locator("[data-site-design-logo-review]")).toContainText("Adds a new logo file");
  });
});

test("D07 corrections: a slow logo read does not reach a later session", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await ui.design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
    await first.evaluate((name) => {
      const get = FileSystemFileHandle.prototype.getFile;
      let release;
      const held = new Promise((done) => { release = done; });
      window.d07Release = release;
      FileSystemFileHandle.prototype.getFile = async function slow(...args) {
        if (this.name === name) {
          FileSystemFileHandle.prototype.getFile = get;
          window.d07Held = true;
          await held;
          window.d07Done = true;
          throw new DOMException("gone", "NotFoundError");
        }
        return get.apply(this, args);
      };
    }, DESIGN_SAMPLE_HASH);
    await ui.action("review-site-design").first().click();
    await first.waitForFunction(() => window.d07Held === true);
    await ui.design.locator("[data-site-design-back]").click();
    const again = await open(first);
    await again.design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
    await first.evaluate(() => window.d07Release());
    await first.waitForFunction(() => window.d07Done === true);
    await again.review();
    await expect(again.action("confirm-site-design-apply")).toBeEnabled();
    await expect(again.design.locator("[data-site-design-logo-details]")).toContainText("PNG");
  });
});

test("D07 corrections: Site Design rejects a PNG with malformed pixel data", async (t) => {
  const { invalid } = await d07PngCases();
  const hash = d07Hash(invalid.filter);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${hash}`, invalid.filter);
    const ui = await open(first);
    await d07Choose(ui, invalid.filter);
    await expect(ui.status).toContainText("damaged or incomplete");
    assert.equal(await d07Selected(ui), "");
    await ui.design.locator(`[data-site-design-logo][value="${hash}"]`).check();
    await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("damaged or incomplete");
    await expect.poll(() => d07Header(ui)).toBe(0);
    await ui.review();
    await expect(ui.action("confirm-site-design-apply")).toBeDisabled();
  });
});

const d07HoldLookup = (page, only = "") => page.evaluate((wanted) => {
  const proto = FileSystemDirectoryHandle.prototype;
  const get = proto.getFileHandle;
  let release;
  const held = new Promise((done) => { release = done; });
  const gate = window.d07Gate = { hash: "", done: false, release: () => release() };
  proto.getFileHandle = async function gated(name, ...args) {
    if (this.name === "images" && /^[a-f0-9]{64}$/u.test(name) && (!wanted || name === wanted) && !gate.hash) {
      gate.hash = name;
      await held;
      try {
        return await get.call(this, name, ...args);
      } finally {
        gate.done = true;
      }
    }
    return get.call(this, name, ...args);
  };
}, only);
const d07Held = async (page) => {
  await page.waitForFunction(() => Boolean(window.d07Gate?.hash));
  return page.evaluate(() => window.d07Gate.hash);
};
const d07ReleaseGate = (page) => page.evaluate(() => window.d07Gate.release());
const d07CaptureFiles = (page) => page.evaluate(() => {
  window.d07Files = [];
  if (window.d07CaptureInstalled) return;
  window.d07CaptureInstalled = true;
  const create = URL.createObjectURL;
  URL.createObjectURL = (blob) => {
    if (blob instanceof Blob && /^application\/(json|zip)/u.test(blob.type)) {
      window.d07Files.push({ type: blob.type, bytes: blob.arrayBuffer().then((buffer) => [...new Uint8Array(buffer)]) });
    }
    return create.call(URL, blob);
  };
});
const d07Files = async (page) => (await page.evaluate(() => Promise.all(window.d07Files.map(async (file) => ({ type: file.type, bytes: await file.bytes })))))
  .map((file) => ({ type: file.type, bytes: Buffer.from(file.bytes) }));
const d07Dispatch = (control) => control.evaluate((node) => node.dispatchEvent(new MouseEvent("click", { bubbles: true })));

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07 follow-up: nothing is saved, reviewed or downloaded while a chosen logo is pending in ${engineName}`, async (t) => {
    await withD06Engine(t, engineName, async ({ first, page, open }) => {
      const ui = await open(first);
      await ui.background.fill("#abcdef");
      await d07CaptureFiles(first);
      await d07CountWrites(first);
      await d07HoldLookup(first);
      await d07Choose(ui, await d07Png(36, 12));
      const hash = await d07Held(first);
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("Preparing the logo");
      for (const name of ["save-site-design-draft", "review-site-design", "download-site-design"]) {
        const control = ui.action(name).first();
        await expect(control).toBeDisabled();
        await ui.status.evaluate((node) => { node.textContent = ""; node.hidden = true; });
        await d07Dispatch(control);
        await expect(ui.status).toContainText("Wait for the logo");
      }
      await ui.status.evaluate((node) => { node.textContent = ""; node.hidden = true; });
      await d07Dispatch(ui.design.locator("[data-site-design-export]"));
      await expect(ui.status).toContainText("Wait for the logo");
      await expect(ui.design.locator("[data-site-design-review]")).toBeHidden();
      assert.deepEqual(await d06Records(first, "folio.design.draft.v1."), []);
      assert.deepEqual(await d07Files(first), []);
      assert.deepEqual(await d07Writes(first), []);

      await d07ReleaseGate(first);
      await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("36 × 12");
      assert.equal(await d07Selected(ui), hash);
      await expect(ui.status).toBeHidden();
      await expect(ui.action("save-site-design-draft")).toBeEnabled();
      assert.equal(await d07Header(ui), 1);
      assert.match(await ui.save(), /Saved a private design draft/);
      await first.close();

      const next = await page();
      const again = await open(next);
      await expect(again.background).toHaveValue("#abcdef");
      assert.equal(await d07Selected(again), hash);
      const changes = await again.review();
      assert.match(changes, /#abcdef/);
      assert.match(changes, /logo/);
      assert.match(await again.confirm(), /Applied theme\.json/);
      assert.equal(d07Hash(await d07Read(next, `images/${hash}`)), hash);
      const theme = JSON.parse(await d06Theme(next));
      assert.deepEqual([theme.background, theme.logo], ["#abcdef", hash]);
      assert.equal((await d06Records(next, "folio.design.retired.v1.")).length, 1);
      assert.match(await again.recover(), /Restored the previous theme\.json/);
      assert.equal(await d06Theme(next), D06_BASE);
    });
  });
}

test("D07 follow-up: a pending logo can be replaced, removed, cancelled or closed", async (t) => {
  for (const mode of ["replace", "remove", "cancel", "close"]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      const ui = await open(first);
      if (mode === "remove") await d07Pick(ui, await d07Png(10, 10));
      await d07HoldLookup(first);
      await d07Choose(ui, await d07Png(20, 10));
      const stale = await d07Held(first);
      let expected = "";
      let view = ui;
      if (mode === "replace") expected = await d07Pick(ui, await d07Png(24, 12));
      if (mode === "remove") await ui.action("remove-site-design-logo").click();
      if (mode === "cancel") await ui.action("cancel-site-design-logo").click();
      if (mode === "close") {
        await ui.design.locator("[data-site-design-back]").click();
        view = await open(first);
      }
      await d07ReleaseGate(first);
      await first.waitForFunction(() => window.d07Gate.done === true);
      await view.background.fill("#abcdef");
      await view.review();
      await expect(view.design.locator("[data-site-design-review]")).toBeVisible();
      assert.equal(await d07Selected(view), expected, mode);
      await expect(view.design.locator(`[data-site-design-logo][value="${stale}"]`)).toHaveCount(0);
      await expect(view.design.locator("[data-site-design-logo-details]")).not.toContainText("Preparing");
    });
  }
});

test("D07 follow-up: a review in progress is dropped when a new logo is chosen", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await ui.design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
    await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("PNG");
    await d07HoldLookup(first, DESIGN_SAMPLE_HASH);
    await ui.action("review-site-design").first().click();
    await d07Held(first);
    const hash = await d07Pick(ui, await d07Png(18, 9));
    await d07ReleaseGate(first);
    await first.waitForFunction(() => window.d07Gate.done === true);
    await ui.review();
    await expect(ui.design.locator("[data-site-design-logo-review]")).toContainText(hash.slice(0, 12));
  });
});

test("D07 follow-up: an earlier saved revision stays exportable while a logo is pending", async (t) => {
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const a = await open(first);
    const second = await page();
    const b = await open(second);
    await a.background.fill("#111111");
    await a.save();
    await b.background.fill("#222222");
    await b.save();
    await first.close();
    await second.close();
    const fresh = await page();
    const ui = await open(fresh);
    await d07HoldLookup(fresh);
    await d07Choose(ui, await d07Png(16, 8));
    await d07Held(fresh);
    const exported = await d06Download(fresh, () => ui.design.getByRole("button", { name: "Export this draft" }).click());
    assert.equal(JSON.parse(exported).background, "#111111");
    await d07ReleaseGate(fresh);
    await expect(ui.design.locator("[data-site-design-logo-details]")).toContainText("16 × 8");
  });
});

test("D07 follow-up: a read-only folder waits for the logo and then transfers it", async (t) => {
  await withD06Browser(t, chromium, async ({ context, first, page, open }) => {
    const tab = await d06NoLocks(context, first, page);
    const ui = await open(tab);
    await d07CaptureFiles(tab);
    await d07HoldLookup(tab);
    await d07Choose(ui, await d07Png(16, 8));
    const hash = await d07Held(tab);
    await d07Dispatch(ui.action("download-site-design"));
    await expect(ui.status).toContainText("Wait for the logo");
    assert.deepEqual(await d07Files(tab), []);
    await d07ReleaseGate(tab);
    await expect(ui.action("download-site-design")).toHaveText("Download design files");
    const archive = await d07Archive(tab, () => ui.action("download-site-design").click());
    assert.equal(d07Hash(archive[`images/${hash}`]), hash);
    assert.equal(JSON.parse(archive["theme.json"]).logo, hash);
  });
});

const d07DownloadNow = async (page, ui) => {
  await ui.status.evaluate((node) => { node.textContent = ""; node.hidden = true; });
  await page.evaluate(() => { window.d07Files.length = 0; });
  await ui.action("download-site-design").focus();
  await page.keyboard.press("Enter");
  await expect(ui.status).toBeVisible();
  return { message: await ui.status.textContent(), files: await d07Files(page) };
};

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07 follow-up: Download refuses a logo that review would reject in ${engineName}`, async (t) => {
    const { valid, invalid } = await d07PngCases();
    const bad = d07Hash(invalid.filter);
    const good = d07Hash(valid.rgba);
    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${bad}`, invalid.filter);
      await d07Write(first, `images/${good}`, valid.rgba);
      const ui = await open(first);
      await d07CaptureFiles(first);
      await d07CountWrites(first);
      await ui.design.locator(`[data-site-design-logo][value="${bad}"]`).check();
      for (const reviewed of [false, true]) {
        if (reviewed) {
          await ui.review();
          await expect(ui.action("confirm-site-design-apply")).toBeDisabled();
          await ui.action("cancel-site-design-review").click();
        }
        const { message, files } = await d07DownloadNow(first, ui);
        assert.match(message, /damaged or incomplete/);
        assert.match(message, /Choose another logo or remove it/);
        assert.deepEqual(files, []);
        assert.equal(await d07Selected(ui), bad);
      }
      await ui.design.locator(`[data-site-design-logo][value="${good}"]`).check();
      const accepted = await d07DownloadNow(first, ui);
      assert.equal(accepted.files.length, 1);
      assert.equal(accepted.files[0].type, "application/json");
      assert.equal(JSON.parse(accepted.files[0].bytes).logo, good);
      await withPublishDirs(async (center, out) => {
        await copyDesignSample(center);
        await writeFile(join(center, "images", good), valid.rgba);
        await writeFile(join(center, "theme.json"), accepted.files[0].bytes);
        assert.equal(publishDesignCenter(center, out).theme.logo, true);
      });
      await ui.action("remove-site-design-logo").click();
      const cleared = await d07DownloadNow(first, ui);
      assert.equal(JSON.parse(cleared.files[0].bytes).logo, "");
      await d07Pick(ui, await d07Png(12, 6));
      const transfer = await d07DownloadNow(first, ui);
      assert.deepEqual(transfer.files.map((file) => file.type), ["application/zip"]);
      assert.deepEqual(await d07Writes(first), []);
    });
  });
}

test("D07 follow-up: Download rechecks a logo that changed after selection", async (t) => {
  for (const mode of ["deleted", "replaced"]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      const ui = await open(first);
      await d07CaptureFiles(first);
      await ui.design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
      await ui.review();
      await ui.action("cancel-site-design-review").click();
      if (mode === "deleted") await d07Remove(first, DESIGN_SAMPLE_HASH);
      else await d07Write(first, `images/${DESIGN_SAMPLE_HASH}`, await d07Png(4, 4));
      const { message, files } = await d07DownloadNow(first, ui);
      assert.match(message, mode === "deleted" ? /missing/ : /does not match its name/);
      assert.deepEqual(files, []);
      assert.equal(await d07Selected(ui), DESIGN_SAMPLE_HASH);
    });
  }
});

test("D07 follow-up: a download check that is overtaken produces nothing", async (t) => {
  for (const mode of ["edit", "close"]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      const ui = await open(first);
      await d07CaptureFiles(first);
      await ui.design.locator(`[data-site-design-logo][value="${DESIGN_SAMPLE_HASH}"]`).check();
      await ui.review();
      await ui.action("cancel-site-design-review").click();
      await d07HoldLookup(first, DESIGN_SAMPLE_HASH);
      await ui.action("download-site-design").click();
      await d07Held(first);
      if (mode === "edit") await ui.background.fill("#abcdef");
      else await ui.design.locator("[data-site-design-back]").click();
      await d07ReleaseGate(first);
      await first.waitForFunction(() => window.d07Gate.done === true);
      if (mode === "edit") {
        await expect(ui.status).toContainText("changed while the logo was checked");
      } else {
        const again = await open(first);
        await again.review();
      }
      assert.deepEqual(await d07Files(first), [], mode);
    });
  }
});

test("D07 follow-up: a repair logo and a legacy logo can still be downloaded", async (t) => {
  const gif = d07Hash(D07_GIF);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${gif}`, D07_GIF);
    const ui = await open(first);
    await d07CaptureFiles(first);
    await ui.background.fill("#abcdef");
    const legacy = await d07DownloadNow(first, ui);
    assert.equal(JSON.parse(legacy.files[0].bytes).logo, gif);
    const source = await d07Png(14, 7);
    const hash = await d07Pick(ui, source);
    await ui.review();
    await ui.confirm();
    await d07Remove(first, hash);
    await ui.design.locator("[data-site-design-back]").click();
    const again = await open(first);
    await d07ChooseSame(again, source, "14 × 7");
    const repair = await d07DownloadNow(first, again);
    assert.deepEqual(repair.files.map((file) => file.type), ["application/zip"]);
  }, { theme: d06Json({ logo: gif }) });
});

test("D07 follow-up: Download refusal is reachable on a small screen", async (t) => {
  const { invalid } = await d07PngCases();
  const bad = d07Hash(invalid.filter);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${bad}`, invalid.filter);
    const ui = await open(first);
    await d07CaptureFiles(first);
    await first.setViewportSize({ width: 320, height: 568 });
    await ui.design.locator("button[data-site-design-pane='settings']").tap();
    await ui.design.locator(`[data-site-design-logo][value="${bad}"]`).check();
    await ui.action("download-site-design").tap();
    await expect(ui.status).toContainText("Choose another logo or remove it");
    assert.deepEqual(await d07Files(first), []);
    await ui.action("remove-site-design-logo").tap();
    await ui.action("download-site-design").tap();
    await expect(ui.status).toContainText("Downloaded theme.json");
  });
});

const D07_BAD_JPEG = Buffer.from("ffd8ffc00008080001000100ffda000201ffd9", "hex");
const d07PickedTheme = (logo) => JSON.stringify({
  version: 1, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
});

const withPickedEngine = async (t, engineName, run) => {
  const engine = (await import("@playwright/test"))[engineName];
  const server = createDemoServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => closeListeningServer(server));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await engine.launch({ timeout: 20000, env: { ...process.env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" } }).catch((error) => {
    if (process.env.CI || !error.message.includes("Executable doesn't exist")) throw error;
    return null;
  });
  if (!browser) return t.skip(`run: pnpm exec playwright install ${engineName}`);
  t.after(() => closeBrowser(browser));
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  const problems = [];
  context.on("page", (page) => page.on("pageerror", (error) => problems.push(error.message)));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(origin);
  await run({ context, page, origin });
  assert.deepEqual(problems, []);
};

const d07OpenPicked = async (page, folder, logo = "") => {
  await revealWriterArticles(page);
  await page.locator('[data-action="articles"]:visible').click();
  await page.locator("input[webkitdirectory]").first().setInputFiles(folder);
  await expect(page.locator("[data-writer-title]")).toBeVisible();
  if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
    await revealWriterArticles(page);
    await page.locator('[data-action="articles"]:visible').click();
  }
  await expect(page.locator("[data-action='save-center-theme']")).toHaveText("Download theme.json");
  if (logo) await expect(page.locator("[data-center-theme-logo]")).toHaveValue(logo);
  let background = "#f2ead3";
  try {
    const theme = JSON.parse(await readFile(join(folder, "theme.json"), "utf8"));
    if (typeof theme.background === "string" && theme.background) background = theme.background;
  } catch {
    background = "#f2ead3";
  }
  await expect(page.locator("[data-center-theme-background]")).toHaveValue(background);
};

const d07PickedDownload = async (page) => {
  const button = page.locator("[data-action='save-center-theme']");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toBeEnabled();
  return {
    status: await page.locator("[data-center-theme-status]").textContent(),
    toast: await page.locator("[data-toast]").textContent(),
    files: await d07Files(page),
    background: await page.locator("[data-center-theme-background]").inputValue(),
    logo: await page.locator("[data-center-theme-logo]").inputValue(),
  };
};

const d07HoldPngCheck = (page) => page.evaluate(() => {
  const orig = window.d07NativeStream || Blob.prototype.stream;
  window.d07NativeStream = orig;
  Blob.prototype.stream = orig;
  const gate = new Promise((resolve) => { window.openPickedGate = resolve; });
  window.pickedHeld = false;
  window.pickedArmed = true;
  Blob.prototype.stream = function held() {
    const stream = orig.call(this);
    if (!window.pickedArmed || window.pickedHeld) return stream;
    window.pickedHeld = true;
    return stream.pipeThrough(new TransformStream({
      async transform(chunk, ctrl) { await gate; ctrl.enqueue(chunk); },
    }));
  };
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07 read-only: the Published page and Site Design agree on logos in ${engineName}`, async (t) => {
    const { valid, invalid } = await d07PngCases();
    const scratch = await mkdtemp(join(tmpdir(), "folio-picked-"));
    t.after(() => rm(scratch, { recursive: true, force: true }));
    await withPickedEngine(t, engineName, async ({ page }) => {
      for (const [label, bytes] of Object.entries({ valid: valid.rgba, invalid: invalid.filter, decode: D07_BAD_JPEG, legacy: D07_GIF })) {
        const folder = join(scratch, label);
        const hash = d07Hash(bytes);
        await cp(resolve("demo/sample-center"), folder, { recursive: true });
        await writeFile(join(folder, "images", hash), bytes);
        await writeFile(join(folder, "theme.json"), d07PickedTheme(hash));
        await d07OpenPicked(page, folder, hash);
        await d07CaptureFiles(page);
        await page.locator("[data-center-theme-background]").fill("#abcdef");
        await expect(page.locator("[data-center-theme-logo]")).toHaveValue(hash);
        const result = await d07PickedDownload(page);
        if (label === "valid" || label === "legacy") {
          assert.equal(result.files.length, 1, label);
          assert.equal(result.files[0].type, "application/json");
          assert.equal(JSON.parse(result.files[0].bytes).logo, hash);
          assert.equal(JSON.parse(result.files[0].bytes).background, "#abcdef");
          assert.match(result.status, /Downloaded theme\.json/);
        } else {
          assert.deepEqual(result.files, [], label);
          assert.match(result.status, /Nothing was downloaded/);
          assert.match(result.status, /Choose another logo or remove it/);
          assert.doesNotMatch(result.toast || "", /Downloaded theme\.json/);
          assert.equal(result.background, "#abcdef");
        }
        assert.equal(await readFile(join(folder, "theme.json"), "utf8"), d07PickedTheme(hash));
        await page.locator("[data-action='choose-center-theme-logo']").click();
        const design = page.locator("[data-site-design]");
        await expect(design).toBeVisible();
        await d07CaptureFiles(page);
        await design.getByRole("button", { name: "Download theme.json", exact: true }).click();
        await expect(design.locator("[data-site-design-status]")).toBeVisible();
        const designFiles = await d07Files(page);
        if (label === "valid" || label === "legacy") assert.equal(designFiles.length, 1, label);
        else {
          assert.deepEqual(designFiles, [], label);
          await design.locator("[data-action='remove-site-design-logo']").click();
          await design.getByRole("button", { name: "Download theme.json", exact: true }).click();
          await expect(design.locator("[data-site-design-status]")).toContainText("Downloaded theme.json");
          assert.equal(JSON.parse((await d07Files(page)).at(-1).bytes).logo, "");
        }
        await design.locator("[data-site-design-back]").click();
        await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.close());
      }
    });
  });

  test(`D07 read-only: a newer Published page edit is kept in ${engineName}`, async (t) => {
    const { valid } = await d07PngCases();
    const scratch = await mkdtemp(join(tmpdir(), "folio-picked-edit-"));
    t.after(() => rm(scratch, { recursive: true, force: true }));
    const hash = d07Hash(valid.rgba);
    const folder = join(scratch, "center");
    await cp(resolve("demo/sample-center"), folder, { recursive: true });
    await writeFile(join(folder, "images", hash), valid.rgba);
    await writeFile(join(folder, "theme.json"), d07PickedTheme(hash));
    await withPickedEngine(t, engineName, async ({ page }) => {
      await d07OpenPicked(page, folder, hash);
      await d07CaptureFiles(page);
      await page.locator("[data-center-theme-background]").fill("#abcdef");
      await d07HoldPngCheck(page);
      await page.locator("[data-action='save-center-theme']").click();
      await page.waitForFunction(() => window.pickedHeld === true);
      await page.locator("[data-center-theme-background]").fill("#123456");
      await page.evaluate(() => window.openPickedGate());
      await expect(page.locator("[data-action='save-center-theme']")).toBeEnabled();
      assert.equal(await page.locator("[data-center-theme-background]").inputValue(), "#123456");
      assert.deepEqual(await d07Files(page), []);
      await expect(page.locator("[data-center-theme-status]")).toContainText("Download again");
      assert.doesNotMatch(await page.locator("[data-toast]").textContent() || "", /Downloaded theme\.json/);
      const retry = await d07PickedDownload(page);
      assert.equal(retry.files.length, 1);
      assert.equal(JSON.parse(retry.files[0].bytes).background, "#123456");
      assert.equal(retry.background, "#123456");
      assert.equal(await readFile(join(folder, "theme.json"), "utf8"), d07PickedTheme(hash));
    });
  });
}

test("D07 read-only: a delayed Published page check stops on close or folder switch", async (t) => {
  const { valid } = await d07PngCases();
  const scratch = await mkdtemp(join(tmpdir(), "folio-picked-stop-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const hash = d07Hash(valid.rgba);
  const first = join(scratch, "first");
  const second = join(scratch, "second");
  for (const folder of [first, second]) {
    await cp(resolve("demo/sample-center"), folder, { recursive: true });
    await writeFile(join(folder, "images", hash), valid.rgba);
    await writeFile(join(folder, "theme.json"), d07PickedTheme(hash));
  }
  await writeFile(join(second, "theme.json"), d07PickedTheme(hash).replace("#f2ead3", "#ddeeff"));
  await withPickedEngine(t, "chromium", async ({ page }) => {
    await d07OpenPicked(page, first, hash);
    await d07CaptureFiles(page);
    await page.locator("[data-center-theme-background]").fill("#abcdef");
    await d07HoldPngCheck(page);
    await page.locator("[data-action='save-center-theme']").click();
    await page.waitForFunction(() => window.pickedHeld === true);
    await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.close());
    await page.evaluate(() => window.openPickedGate());
    await expect(page.locator("[data-action='save-center-theme']")).toBeEnabled();
    assert.deepEqual(await d07Files(page), []);
    await d07OpenPicked(page, first, hash);
    assert.equal(await page.locator("[data-center-theme-background]").inputValue(), "#f2ead3");
    await d07CaptureFiles(page);
    await page.locator("[data-center-theme-background]").fill("#abcdef");
    await d07HoldPngCheck(page);
    await page.locator("[data-action='save-center-theme']").click();
    await page.waitForFunction(() => window.pickedHeld === true);
    await page.locator("input[webkitdirectory]").first().setInputFiles(second);
    await expect(page.locator("[data-center-theme-background]")).toHaveValue("#ddeeff");
    await expect(page.locator("[data-center-theme-logo]")).toHaveValue(hash);
    await page.evaluate(() => window.openPickedGate());
    await expect(page.locator("[data-action='save-center-theme']")).toBeEnabled();
    assert.deepEqual(await d07Files(page), []);
    if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
      await revealWriterArticles(page);
      await page.locator('[data-action="articles"]:visible').click();
    }
    await expect(page.locator("[data-center-theme-background]")).toHaveValue("#ddeeff");
  });
});

test("D07 read-only: draft export and original-file rescue stay separate from install", async (t) => {
  const scratch = await mkdtemp(join(tmpdir(), "folio-picked-rescue-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const folder = join(scratch, "center");
  const hash = d07Hash(D07_BAD_JPEG);
  await cp(resolve("demo/sample-center"), folder, { recursive: true });
  await writeFile(join(folder, "images", hash), D07_BAD_JPEG);
  await writeFile(join(folder, "theme.json"), "{");
  await withPickedEngine(t, "chromium", async ({ page }) => {
    await d07OpenPicked(page, folder);
    await expect(page.locator("[data-center-theme-note]")).toContainText("cannot be replaced");
    await d07CaptureFiles(page);
    const rescued = await d07PickedDownload(page);
    assert.equal(rescued.files.length, 1);
    assert.equal(rescued.files[0].bytes.toString(), "{");
    assert.match(rescued.status, /not ready to install/);
    assert.doesNotMatch(rescued.status, /Place the file beside catalog\.json/);
  });
  const usable = join(scratch, "usable");
  await cp(resolve("demo/sample-center"), usable, { recursive: true });
  await writeFile(join(usable, "images", hash), D07_BAD_JPEG);
  await writeFile(join(usable, "theme.json"), d07PickedTheme(hash));
  await withPickedEngine(t, "chromium", async ({ page }) => {
    await d07OpenPicked(page, usable, hash);
    await page.locator("[data-action='open-site-design']").click();
    const design = page.locator("[data-site-design]");
    await expect(design).toBeVisible();
    await design.locator("[data-site-design-background]").fill("#abcdef");
    await design.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(design.locator("[data-site-design-status]")).toContainText(/draft/i);
    await d07CaptureFiles(page);
    await design.locator("[data-site-design-export]").click();
    await expect(design.locator("[data-site-design-status]")).toBeVisible();
    const exported = await d07Files(page);
    assert.equal(exported.length, 1);
    assert.match(await design.locator("[data-site-design-status]").textContent(), /draft|private|not.*install/i);
  });
});

test("K03 B1: publishers accept a closed v2 theme and refuse unknown v2 data", async () => {
  const { decodeTheme, resolveTheme } = await import("./scripts/site-theme.js");
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  const v2 = {
    version: 2, background: "#abcdef", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
    brand: { showName: false },
  };
  assert.equal(decodeTheme(JSON.stringify(v2)).status, "v2");
  assert.equal(resolveTheme(decodeTheme(JSON.stringify(v2))).canPublish, true);
  assert.equal(resolveTheme(decodeTheme(JSON.stringify(v2))).effective.showName, false);
  for (const bad of [
    { ...v2, brand: { name: "Unknown" } },
    { ...v2, version: 9 },
    { ...v2, brand: { showName: "no" } },
    { ...v2, appearance: {} },
  ]) {
    assert.equal(resolveTheme(decodeTheme(JSON.stringify(bad))).canPublish, false);
  }
  assert.equal(decodeTheme('{"version":2,"brand":{"showName":false},"brand":{"showName":true}}').status, "unsupported-v2");
  assert.equal(decodeTheme(JSON.stringify({ version: 1, brand: {} })).status, "unsupported-nested");
  for (const publisher of ["scripts/publish-center.mjs", "dist-demo/publish-center.mjs"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "images", logo), logoBytes);
      const bytes = `${JSON.stringify(v2, null, 2)}\n`;
      await writeFile(join(center, "theme.json"), bytes);
      const first = publishDesignCenter(center, out, ["--base", "/help/"], publisher);
      assert.equal(first.blockers.length, 0, JSON.stringify(first.blockers));
      const html = await readFile(join(out, "index.html"), "utf8");
      assert.match(html, /--folio-background: #abcdef/);
      assert.match(html, /data-site-name-optional="true"/);
      assert.match(html, /class="site-logo"/);
      assert.equal(await readFile(join(center, "theme.json"), "utf8"), bytes);
      await writeFile(join(center, "theme.json"), `${JSON.stringify({ ...v2, brand: { title: "Newer" } }, null, 2)}\n`);
      const refused = spawnSync(process.execPath, [publisher, "--center", center, "--out", out, "--base", "/help/"], { encoding: "utf8" });
      assert.equal(refused.status, 1);
      assert.equal(await readFile(join(out, "index.html"), "utf8"), html);
      const checked = spawnSync(process.execPath, [publisher, "--center", center, "--out", out, "--check"], { encoding: "utf8" });
      assert.equal(checked.status, 0);
      assert.ok(JSON.parse(checked.stdout).blockers.length > 0);
    });
  }
});

test("K03 B1: a v2 center keeps its version when a basic field is saved", async () => {
  await withCenterFixture(async (root) => {
    const filesystem = createNodeCenterFilesystem(root);
    const original = `${JSON.stringify({
      version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
      brand: { showName: false },
    }, null, 2)}\n`;
    await writeFile(join(root, "theme.json"), original);
    const baseline = await (await import("./center-folder.js")).readCenterThemeSnapshot(filesystem);
    assert.equal(baseline.theme.status, "v2");
    assert.equal(baseline.theme.values.showName, false);
    const saved = await guardedThemeSave({
      filesystem,
      background: "#abcdef",
      text: "#323631",
      link: "#2f6567",
      font: "serif",
      layout: "stack",
      logo: "",
    });
    assert.equal(saved.ok, true, saved.error);
    const written = JSON.parse(await readFile(join(root, "theme.json"), "utf8"));
    assert.equal(written.version, 2);
    assert.equal(written.background, "#abcdef");
    assert.equal(written.brand.showName, false);
  });
});

test("K03 B2: hiding the site name upgrades only after an explicit review", async (t) => {
  const logoBytes = await d07Png(20, 10);
  const logo = d07Hash(logoBytes);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    const ui = await open(first);
    await ui.design.locator(`[data-site-design-logo][value="${logo}"]`).check();
    await ui.background.fill("#abcdef");
    assert.doesNotMatch(await ui.review(), /format 2/);
    await expect(ui.design.locator("[data-site-design-upgrade]")).toBeHidden();
    await ui.action("cancel-site-design-review").click();
    assert.equal(JSON.parse(await d06Theme(first)).version, 1);

    await ui.design.locator("[data-site-design-show-name]").uncheck();
    await ui.save();
    assert.equal(JSON.parse(await d06Theme(first)).version, 1);
    const changes = await ui.review();
    assert.match(changes, /Site name: shown → hidden/);
    assert.match(changes, /theme format: 1 → 2/);
    await expect(ui.design.locator("[data-site-design-upgrade]")).toBeVisible();
    await expect(ui.action("confirm-site-design-apply")).toBeDisabled();
    await ui.action("cancel-site-design-review").click();
    assert.equal(await d06Theme(first), D06_BASE);

    await ui.review();
    await ui.design.locator("[data-site-design-upgrade-tools]").check();
    await ui.design.locator("[data-site-design-upgrade-copies]").check();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    const upgraded = JSON.parse(await d06Theme(first));
    assert.equal(upgraded.version, 2);
    assert.equal(upgraded.brand.showName, false);
    assert.equal(upgraded.logo, logo);
    assert.equal(upgraded.background, "#abcdef");

    await expect(ui.design.locator("[data-site-design-show-name]")).not.toBeChecked();
    await ui.background.fill("#112233");
    await ui.review();
    await expect(ui.design.locator("[data-site-design-upgrade]")).toBeHidden();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    const kept = JSON.parse(await d06Theme(first));
    assert.equal(kept.version, 2);
    assert.equal(kept.brand.showName, false);
    assert.equal(kept.background, "#112233");

    await d07CaptureFiles(first);
    await ui.action("export-site-design-v1").click();
    await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
    await ui.action("confirm-site-design-v1").click();
    await expect(ui.status).toContainText("Exported the applied theme");
    const exported = await d07Files(first);
    assert.equal(JSON.parse(exported[0].bytes).version, 1);
    assert.equal(Object.hasOwn(JSON.parse(exported[0].bytes), "brand"), false);
    assert.equal(JSON.parse(await d06Theme(first)).version, 2);

    assert.match(await ui.recover(), /Restored the previous theme\.json/);
    assert.equal(JSON.parse(await d06Theme(first)).background, "#abcdef");
    assert.equal(JSON.parse(await d06Theme(first)).version, 2);
  });
});

test("K03 B3: a hidden site name stays accessible and falls back without a logo", async () => {
  const logoBytes = await d07Png(18, 9);
  const logo = d07Hash(logoBytes);
  const theme = (showName, hash) => `${JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: hash,
    brand: { showName },
  }, null, 2)}\n`;
  for (const base of ["/", "/help/"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "images", logo), logoBytes);
      await writeFile(join(center, "theme.json"), theme(false, logo));
      publishDesignCenter(center, out, ["--base", base]);
      const html = await readFile(join(out, base === "/" ? "index.html" : "index.html"), "utf8");
      assert.match(html, /data-site-name-optional="true"/);
      assert.match(html, /site-logo/);
      assert.match(html, /Minimus Folio Help Center/);
      await writeFile(join(center, "theme.json"), theme(false, ""));
      publishDesignCenter(center, out, ["--base", base]);
      const fallback = await readFile(join(out, "index.html"), "utf8");
      assert.doesNotMatch(fallback, /site-name-text/);
      assert.match(fallback, /Minimus Folio Help Center|Help Center/);
    });
  }
});

test("K03 B3: the name control stays reachable on small screens", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 568, height: 320 }]) {
      await first.setViewportSize(size);
      const pane = ui.design.locator("button[data-site-design-pane='settings']");
      if (await pane.isVisible()) await pane.click();
      await expect(ui.design.locator("[data-site-design-show-name]")).toBeVisible();
      await ui.design.locator("[data-site-design-show-name]").focus();
      await first.keyboard.press("Space");
      await expect(ui.design.locator("[data-site-design-show-name]")).not.toBeChecked();
      await first.keyboard.press("Space");
      await expect(ui.design.locator("[data-site-design-show-name]")).toBeChecked();
    }
  });
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
test(`K03 corrections: hiding the site name alone writes format 2 in ${engineName}`, async (t) => {
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  await withD06Engine(t, engineName, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await d06Theme(first, d06Json({ logo }));
    const ui = await open(first);
    await ui.design.locator("[data-site-design-show-name]").uncheck();
    await ui.save();
    await ui.review();
    await ui.design.locator("[data-site-design-upgrade-tools]").check();
    await ui.design.locator("[data-site-design-upgrade-copies]").check();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    const written = JSON.parse(await d06Theme(first));
    assert.equal(written.version, 2);
    assert.equal(written.brand.showName, false);
    assert.equal(written.logo, logo);
  });
});
}

for (const engineName of ["chromium", "firefox", "webkit"]) {
test(`K03 corrections: a center without theme.json can complete the first upgrade in ${engineName}`, async (t) => {
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  await withD06Engine(t, engineName, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await first.evaluate(async () => {
      const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
      await folder.removeEntry("theme.json");
    });
    const ui = await open(first);
    await ui.design.locator(`[data-site-design-logo][value="${logo}"]`).check();
    await ui.design.locator("[data-site-design-show-name]").uncheck();
    await ui.review();
    await ui.design.locator("[data-site-design-upgrade-tools]").check();
    await ui.design.locator("[data-site-design-upgrade-copies]").check();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    const written = JSON.parse(await d06Theme(first));
    assert.equal(written.version, 2);
    assert.equal(written.brand.showName, false);
  });
});
}

for (const engineName of ["chromium", "firefox", "webkit"]) {
test(`K03 corrections: a Published page color edit keeps a hidden site name in ${engineName}`, async (t) => {
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  const theme = `${JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
    brand: { showName: false },
  }, null, 2)}\n`;
  await withD06Engine(t, engineName, async ({ first }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await d06Theme(first, theme);
    await first.locator('[data-action="articles"]:visible').click();
    await first.getByRole("button", { name: "Open center folder", exact: true }).click();
    await expect(first.locator("[data-writer-title]")).toBeVisible();
    if (!await first.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
      await first.locator('[data-action="articles"]:visible').click();
    }
    await expect(first.locator("[data-center-theme-logo]")).toHaveValue(logo);
    await first.locator("[data-center-theme-background]").fill("#abcdef");
    await first.locator("[data-action='save-center-theme']").click();
    const design = first.locator("[data-site-design]");
    await expect(design).toBeVisible();
    await expect(design.locator("[data-site-design-show-name]")).not.toBeChecked();
    await design.locator("[data-action='review-site-design']").first().click();
    await expect(design.locator("[data-site-design-review]")).toBeVisible();
    assert.doesNotMatch(await design.locator("[data-site-design-changes]").textContent(), /Site name/);
    await design.locator("[data-action='confirm-site-design-apply']").click();
    await expect(design.locator("[data-site-design-status]")).toContainText("Applied theme.json");
    const written = JSON.parse(await d06Theme(first));
    assert.equal(written.background, "#abcdef");
    assert.equal(written.version, 2);
    assert.equal(written.brand.showName, false);
  }, { theme });
});
}

test("K03 corrections: an incomplete JPEG logo leaves the site name visible", async () => {
  const { inspectLogoImage } = await import("./scripts/logo-image.js");
  const { decodeTheme } = await import("./scripts/site-theme.js");
  assert.equal(inspectLogoImage(D07_BAD_JPEG).ok, false);
  assert.equal(decodeTheme('{"version":2,"version":1,"background":"#abcdef"}').issues[0], "theme.json repeats a key.");
  assert.equal(decodeTheme('{"version":1,"version":2,"background":"#abcdef"}').issues[0], "theme.json repeats a key.");
  const hash = d07Hash(D07_BAD_JPEG);
  for (const publisher of ["scripts/publish-center.mjs", "dist-demo/publish-center.mjs"]) {
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "images", hash), D07_BAD_JPEG);
      await writeFile(join(center, "theme.json"), `${JSON.stringify({
        version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: hash,
        brand: { showName: false },
      }, null, 2)}\n`);
      const report = publishDesignCenter(center, out, ["--base", "/help/"], publisher);
      assert.equal(report.theme.logo, false);
      const html = await readFile(join(out, "index.html"), "utf8");
      assert.match(html, /<a class="site-name"[^>]*>\s*<span>Minimus Folio Help Center<\/span>/);
      assert.doesNotMatch(html, /site-name-text/);
    });
  }
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
test(`K03 corrections: a v2 download keeps the hidden name and refuses the incomplete logo in ${engineName}`, async (t) => {
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  const bad = d07Hash(D07_BAD_JPEG);
  const theme = `${JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
    brand: { showName: false },
  }, null, 2)}\n`;
  await withD06Engine(t, engineName, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await d07Write(first, `images/${bad}`, D07_BAD_JPEG);
    const ui = await open(first);
    await d07CaptureFiles(first);
    await ui.action("download-site-design").click();
    await expect(ui.status).toContainText("Downloaded theme.json");
    const downloaded = JSON.parse((await d07Files(first))[0].bytes);
    assert.equal(downloaded.version, 2);
    assert.equal(downloaded.brand.showName, false);
  }, { theme });
  await withD06Engine(t, engineName, async ({ first, open }) => {
    await d07Write(first, `images/${bad}`, D07_BAD_JPEG);
    const ui = await open(first);
    await d07CaptureFiles(first);
    await ui.action("download-site-design").click();
    await expect(ui.status).toContainText("Nothing was downloaded");
    assert.deepEqual(await d07Files(first), []);
  }, { theme: theme.replace(logo, bad) });
});
}

const K03_BAD_SCAN = Buffer.from("ffd8ffc0000b080001000101011100ffda0008010100003f0000ffd9", "hex");

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`K03 closeout: an undecodable logo keeps a visible home link in ${engineName}`, async (t) => {
    const hash = d07Hash(K03_BAD_SCAN);
    await withPublishDirs(async (center, out) => {
      await copyDesignSample(center);
      await writeFile(join(center, "images", hash), K03_BAD_SCAN);
      await writeFile(join(center, "theme.json"), `${JSON.stringify({
        version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: hash,
        brand: { showName: false },
      }, null, 2)}\n`);
      for (const publisher of ["scripts/publish-center.mjs", "dist-demo/publish-center.mjs"]) {
        publishDesignCenter(center, out, ["--base", "/"], publisher);
        const engine = (await import("@playwright/test"))[engineName];
        const server = createStagedSiteServer({ directory: out, base: "/", files: await publicFiles(out) });
        await new Promise((done) => server.listen(0, "127.0.0.1", done));
        t.after(() => closeListeningServer(server));
        const browser = await engine.launch({ env: { ...process.env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" } });
        t.after(() => closeBrowser(browser));
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}/save-a-draft/`);
        await expect(page.locator("header a.site-name")).toBeVisible();
        const shown = await page.evaluate(async () => {
          const link = document.querySelector("header a.site-name");
          const img = link?.querySelector("img.site-logo");
          let decoded = false;
          try { if (img) { await img.decode(); decoded = img.naturalWidth > 0; } } catch { decoded = false; }
          return { decoded, width: link?.getBoundingClientRect().width || 0, name: link?.textContent.trim() || "" };
        });
        assert.equal(shown.name, "Minimus Folio Help Center");
        if (!shown.decoded) assert.ok(shown.width > 8, `${engineName} ${publisher} width ${shown.width}`);
        else assert.ok(shown.width > 8);
        await browser.close();
        await closeListeningServer(server);
      }
    });
  });
}

test("K03 closeout: a private draft export keeps a hidden site name", async (t) => {
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await d06Theme(first, d06Json({ logo }));
    const ui = await open(first);
    await ui.design.locator("[data-site-design-show-name]").uncheck();
    await ui.save();
    await d07CaptureFiles(first);
    await ui.design.locator("[data-site-design-export]").click();
    await expect(ui.status).toContainText("private");
    const exported = JSON.parse((await d07Files(first))[0].bytes);
    assert.equal(exported.version, 2);
    assert.equal(exported.brand.showName, false);
    await d07CaptureFiles(first);
    await ui.action("download-site-design").click();
    await expect(ui.status).toContainText("Nothing was downloaded");
    assert.deepEqual(await d07Files(first), []);
    assert.equal(JSON.parse(await d06Theme(first)).version, 1);
  });
});

test("K03 closeout: Export v1 copy names the applied theme and checks the logo", async (t) => {
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  const theme = `${JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
    brand: { showName: false },
  }, null, 2)}\n`;
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    const ui = await open(first);
    await ui.background.fill("#aabbcc");
    await d07CaptureFiles(first);
    await ui.action("export-site-design-v1").click();
    await expect(ui.design.locator("[data-site-design-v1-review]")).toContainText("Unsaved edits are not included");
    assert.deepEqual(await d07Files(first), []);
    await ui.action("confirm-site-design-v1").click();
    await expect(ui.status).toContainText("Exported the applied theme");
    await expect(ui.status).toContainText("Unsaved edits are not included");
    const copied = JSON.parse((await d07Files(first))[0].bytes);
    assert.equal(copied.version, 1);
    assert.equal(copied.background, "#f2ead3");
    assert.equal(copied.logo, logo);
    assert.equal(JSON.parse(await d06Theme(first)).version, 2);
  }, { theme });
  const bad = d07Hash(K03_BAD_SCAN);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${bad}`, K03_BAD_SCAN);
    const ui = await open(first);
    await d07CaptureFiles(first);
    await ui.action("export-site-design-v1").click();
    await expect(ui.status).toContainText("not exported");
    assert.equal(await ui.design.locator("[data-site-design-v1-review]").isVisible(), false);
    assert.deepEqual(await d07Files(first), []);
  }, { theme: theme.replace(logo, bad) });
});

test("K03 closeout: first creation explains how to return to no theme.json", async (t) => {
  const logoBytes = await d07Png(16, 8);
  const logo = d07Hash(logoBytes);
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await first.evaluate(async () => {
      const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("Sample center");
      await folder.removeEntry("theme.json");
    });
    const ui = await open(first);
    await ui.design.locator(`[data-site-design-logo][value="${logo}"]`).check();
    await ui.design.locator("[data-site-design-show-name]").uncheck();
    await ui.review();
    await expect(ui.design.locator("[data-site-design-upgrade]")).toContainText("does not delete the new file");
    await ui.design.locator("[data-site-design-upgrade-tools]").check();
    await ui.design.locator("[data-site-design-upgrade-copies]").check();
    assert.match(await ui.confirm(), /Applied theme\.json/);
    await expect(ui.design.locator("[data-site-design-absent-recovery]")).toBeVisible();
    await ui.action("export-site-design-backup").click();
    await expect(ui.status).toContainText("does not delete the current file");
    assert.equal(JSON.parse(await d06Theme(first)).version, 2);
  });
});

test("K03 exports: a private draft ZIP is not an installation archive", async (t) => {
  for (const engineName of ["chromium", "firefox", "webkit"]) {
    await withD06Engine(t, engineName, async ({ first, open }) => {
      const ui = await open(first);
      const hash = await d07Pick(ui, await d07Png(16, 8));
      await ui.design.locator("[data-site-design-show-name]").uncheck();
      await ui.save();
      await d07CaptureFiles(first);
      await ui.action("download-site-design").click();
      await expect(ui.status).toContainText("Nothing was downloaded");
      assert.deepEqual(await d07Files(first), []);
      const archive = await d07Archive(first, () => ui.design.locator("[data-site-design-export]").click());
      assert.equal(archive.filename, "folio-design-draft.zip");
      assert.deepEqual(Object.keys(archive), [`draft/logo-${hash}.png`, "draft/theme-draft.json", "SHA256SUMS", "RECOVERY.txt"]);
      assert.equal(JSON.parse(archive["draft/theme-draft.json"]).brand.showName, false);
      assert.equal(d07Hash(archive[`draft/logo-${hash}.png`]), hash);
      assert.match(archive["RECOVERY.txt"].toString(), /not an installation archive/);
      assert.doesNotMatch(archive["RECOVERY.txt"].toString(), /Copy images|replacing the old theme\.json|Publish the help center/);
      await expect(ui.status).toContainText("not an installation archive");
      assert.equal(JSON.parse(await d06Theme(first)).version, 1);
      assert.deepEqual(await d07Images(first), [DESIGN_SAMPLE_HASH]);
    });
  }
});

test("K03 exports: Export v1 copy checks the folder logo and waits for a decision", async (t) => {
  const logoBytes = await d07Png(18, 10);
  const logo = d07Hash(logoBytes);
  const theme = `${JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
    brand: { showName: false },
  }, null, 2)}\n`;
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    const selected = await d07Pick(ui, logoBytes);
    await d07CaptureFiles(first);
    await ui.action("export-site-design-v1").click();
    await expect(ui.status).toContainText("not exported");
    assert.equal(await ui.design.locator("[data-site-design-v1-review]").isVisible(), false);
    assert.deepEqual(await d07Files(first), []);
    assert.equal(await d07Selected(ui), selected);
  }, { theme });
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    const ui = await open(first);
    await ui.background.fill("#123456");
    await d07CaptureFiles(first);
    await ui.action("export-site-design-v1").click();
    await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
    await expect(ui.design.locator("[data-site-design-v1-review]")).toContainText("Unsaved edits are not included");
    assert.deepEqual(await d07Files(first), []);
    await ui.action("cancel-site-design-v1").click();
    await expect(ui.status).toContainText("not exported");
    assert.deepEqual(await d07Files(first), []);
    await ui.action("export-site-design-v1").click();
    await ui.action("confirm-site-design-v1").click();
    await expect(ui.status).toContainText("Exported the applied theme");
    const copied = JSON.parse((await d07Files(first))[0].bytes);
    assert.equal(copied.background, "#f2ead3");
    assert.equal(copied.logo, logo);
    assert.equal(await ui.background.inputValue(), "#123456");
  }, { theme });
});

test("K03 preview: a hidden site name matches the live frame after the logo decodes", async (t) => {
  const logoBytes = await d07Png(93, 30);
  const logo = d07Hash(logoBytes);
  const theme = `${JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
    brand: { showName: false },
  }, null, 2)}\n`;
  for (const engineName of ["chromium", "firefox", "webkit"]) {
    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const ui = await open(first);
      const frame = first.frameLocator("iframe[data-site-design-frame]");
      const name = frame.locator("header a.site-name span");
      await expect(name).toHaveClass(/site-name-text/);
      await expect.poll(async () => name.evaluate((node) => node.getBoundingClientRect().width)).toBeLessThan(2);
      await expect.poll(async () => frame.locator("header img.site-logo").evaluate((img) => img.decode().then(() => img.naturalWidth))).toBe(93);
      await ui.design.locator("[data-site-design-view='article']").click();
      await expect(name).toHaveClass(/site-name-text/);
      await expect.poll(async () => name.evaluate((node) => node.getBoundingClientRect().width)).toBeLessThan(2);
      await ui.design.locator("[data-site-design-show-name]").check();
      await expect(name).not.toHaveClass(/site-name-text/);
      await expect.poll(async () => name.evaluate((node) => node.getBoundingClientRect().width)).toBeGreaterThan(20);
    }, { theme });
  }
});

const k03V1Theme = (logo) => `${JSON.stringify({
  version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
  brand: { showName: false },
}, null, 2)}\n`;

const k03HoldLogo = (page, hash) => page.evaluate((name) => {
  const proto = FileSystemFileHandle.prototype;
  const original = proto.getFile;
  const gate = new Promise((resolve) => { window.k03ReleaseRead = resolve; });
  window.k03Held = false;
  proto.getFile = async function held(...args) {
    if (this.name === name && !window.k03Held) {
      window.k03Held = true;
      await gate;
    }
    return original.apply(this, args);
  };
}, hash);

const k03Downloads = (page) => {
  const names = [];
  page.on("download", (item) => names.push(item.suggestedFilename()));
  return names;
};

test("K03 v1 review: cancel, folder changes, and pointer activation stay bound to one decision", async (t) => {
  const logoBytes = await d07Png(20, 10);
  const logo = d07Hash(logoBytes);
  const theme = k03V1Theme(logo);
  for (const engineName of ["chromium", "firefox", "webkit"]) {
    await withD06Engine(t, engineName, async ({ first, open, page }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      const panel = ui.design.locator("[data-site-design-v1-review]");
      await ui.action("export-site-design-v1").click();
      await expect(panel).toBeVisible();
      await k03HoldLogo(first, logo);
      await ui.action("confirm-site-design-v1").click();
      await first.waitForFunction(() => window.k03Held);
      await ui.action("cancel-site-design-v1").click();
      await expect(ui.status).toContainText("not exported");
      await first.evaluate(() => window.k03ReleaseRead());
      await expect(ui.status).toContainText("not exported");
      assert.deepEqual(downloads, []);
      assert.equal(await panel.isVisible(), false);
      assert.equal(JSON.parse(await d06Theme(first)).background, "#f2ead3");
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open, page }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      await ui.action("export-site-design-v1").click();
      await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
      const second = await page();
      await d06Theme(second, `${JSON.stringify({
        version: 2, background: "#222222", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
        brand: { showName: true },
      }, null, 2)}\n`);
      await first.bringToFront();
      await ui.background.fill("#123456");
      await ui.action("confirm-site-design-v1").click();
      await expect(ui.status).toContainText("Nothing was exported");
      assert.equal(await ui.design.locator("[data-site-design-v1-review]").isVisible(), false);
      assert.equal(await ui.background.inputValue(), "#123456");
      assert.deepEqual(downloads, []);
      assert.equal(JSON.parse(await d06Theme(first)).background, "#222222");
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      await k03HoldLogo(first, logo);
      await ui.action("export-site-design-v1").click();
      await first.waitForFunction(() => window.k03Held);
      await ui.background.fill("#123456");
      await first.evaluate(() => window.k03ReleaseRead());
      const panel = ui.design.locator("[data-site-design-v1-review]");
      await expect(panel).toContainText("Unsaved edits are not included");
      await expect(ui.action("confirm-site-design-v1")).toBeFocused();
      const [download] = await Promise.all([
        first.waitForEvent("download"),
        ui.action("confirm-site-design-v1").click(),
      ]);
      assert.equal(download.suggestedFilename(), "theme-v1.json");
      await expect(ui.status).toContainText("Exported the applied theme");
      assert.equal(JSON.parse(await readFile(await download.path(), "utf8")).background, "#f2ead3");
      assert.equal(await ui.background.inputValue(), "#123456");
      assert.deepEqual(downloads, ["theme-v1.json"]);
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      await ui.action("export-site-design-v1").click();
      await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
      await k03HoldLogo(first, logo);
      await ui.action("confirm-site-design-v1").click();
      await first.waitForFunction(() => window.k03Held);
      await expect(ui.action("confirm-site-design-v1")).toBeDisabled();
      const pending = first.waitForEvent("download");
      await first.evaluate(() => window.k03ReleaseRead());
      const download = await pending;
      assert.equal(download.suggestedFilename(), "theme-v1.json");
      await expect(ui.status).toContainText("Exported the applied theme");
      assert.deepEqual(downloads, ["theme-v1.json"]);
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      await ui.action("export-site-design-v1").click();
      const confirm = ui.action("confirm-site-design-v1");
      await expect(confirm).toBeFocused();
      const pending = first.waitForEvent("download");
      await first.keyboard.press("Enter");
      const download = await pending;
      assert.equal(download.suggestedFilename(), "theme-v1.json");
      await expect(ui.status).toContainText("Exported the applied theme");
      assert.deepEqual(downloads, ["theme-v1.json"]);
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const ui = await open(first);
      await ui.action("export-site-design-v1").click();
      await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
      await ui.background.fill("#123456");
      await expect(ui.design.locator("[data-site-design-v1-review]")).toContainText("Unsaved edits are not included");
      await first.evaluate(async (hash) => {
        const folder = await window.showDirectoryPicker();
        await (await folder.getDirectoryHandle("images")).removeEntry(hash);
      }, logo);
      await ui.action("confirm-site-design-v1").click();
      await expect(ui.status).toContainText("not exported");
      assert.equal(await ui.design.locator("[data-site-design-v1-review]").isVisible(), false);
      assert.equal(await ui.background.inputValue(), "#123456");
    }, { theme });
  }

  const scratch = await mkdtemp(join(tmpdir(), "folio-v1-switch-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  for (const engineName of ["chromium", "firefox", "webkit"]) {
    const firstFolder = join(scratch, `${engineName}-a`);
    const secondFolder = join(scratch, `${engineName}-b`);
    await cp(resolve("demo/sample-center"), firstFolder, { recursive: true });
    await cp(resolve("demo/sample-center"), secondFolder, { recursive: true });
    await writeFile(join(firstFolder, "images", logo), logoBytes);
    await writeFile(join(firstFolder, "theme.json"), theme);
    await writeFile(join(secondFolder, "theme.json"), `${JSON.stringify({
      version: 1, background: "#112233", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    }, null, 2)}\n`);
    await withPickedEngine(t, engineName, async ({ page }) => {
      const downloads = k03Downloads(page);
      await d07OpenPicked(page, firstFolder, logo);
      await page.locator("[data-action='open-site-design']").click();
      const design = page.locator("[data-site-design]");
      await expect(design).toBeVisible();
      await design.locator("[data-site-design-v1-export]").click();
      await expect(design.locator("[data-site-design-v1-review]")).toContainText("#f2ead3");
      await design.locator("[data-site-design-back]").click();
      await expect(design).toBeHidden();
      if (!await page.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
        await revealWriterArticles(page);
        await page.locator('[data-action="articles"]:visible').click();
      }
      await page.locator("input[webkitdirectory]").first().setInputFiles(secondFolder);
      await expect(page.locator("[data-center-theme-background]")).toHaveValue("#112233");
      await page.locator("[data-action='open-site-design']").click();
      await expect(design).toBeVisible();
      await expect(design.locator("[data-site-design-background]")).toHaveValue("#112233");
      assert.equal(await design.locator("[data-site-design-v1-review]").isVisible(), false);
      assert.equal(await design.locator("[data-site-design-v1-snapshot]").textContent(), "");
      assert.deepEqual(downloads, []);
      assert.equal(await readFile(join(firstFolder, "theme.json"), "utf8"), theme);
    });
  }

  for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 568, height: 320 }]) {
    await withD06Browser(t, chromium, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      await first.setViewportSize(size);
      const ui = await open(first);
      if (size.width < 768) await ui.design.locator("button[data-site-design-pane='settings']").click();
      await ui.action("export-site-design-v1").click();
      const confirm = ui.action("confirm-site-design-v1");
      const cancel = ui.action("cancel-site-design-v1");
      await expect(confirm).toBeVisible();
      await expect(cancel).toBeVisible();
      const box = await confirm.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44);
      await cancel.click();
      await expect(ui.status).toContainText("not exported");
    }, { theme, context: { viewport: size } });
  }
});

const k03HoldTheme = (page) => page.evaluate(() => {
  const proto = FileSystemFileHandle.prototype;
  const original = proto.getFile;
  const gate = new Promise((resolve) => { window.k03ReleaseTheme = resolve; });
  window.k03ThemeHeld = false;
  proto.getFile = async function held(...args) {
    if (this.name === "theme.json" && !window.k03ThemeHeld) {
      window.k03ThemeHeld = true;
      await gate;
    }
    return original.apply(this, args);
  };
});

test("K03 applied copy: confirmation and retry use the live applied theme", async (t) => {
  const logoBytes = await d07Png(20, 10);
  const logo = d07Hash(logoBytes);
  const theme = k03V1Theme(logo);
  for (const engineName of ["chromium", "firefox", "webkit"]) {
    await withD06Engine(t, engineName, async ({ first, open, page }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      const other = await open(await page());
      await other.background.fill("#222222");
      await other.design.locator("[data-site-design-show-name]").check();
      await other.review();
      await ui.background.fill("#123456");
      await ui.action("export-site-design-v1").click();
      await expect(ui.design.locator("[data-site-design-v1-review]")).toContainText("hidden site name");
      await k03HoldLogo(first, logo);
      await ui.action("confirm-site-design-v1").click();
      await first.waitForFunction(() => window.k03Held);
      assert.match(await other.confirm(), /Applied theme\.json/);
      const applied = JSON.parse(await d06Theme(first));
      assert.equal(applied.background, "#222222");
      assert.equal(applied.brand.showName, true);
      await first.bringToFront();
      await first.evaluate(() => window.k03ReleaseRead());
      await expect(ui.status).toContainText("Nothing was exported");
      await expect(ui.design.locator("[data-site-design-v1-review]")).toBeHidden();
      assert.deepEqual(downloads, []);
      assert.equal(await ui.background.inputValue(), "#123456");
      assert.equal(JSON.parse(await d06Theme(first)).background, "#222222");
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open, page }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      await ui.background.fill("#123456");
      await ui.action("export-site-design-v1").click();
      await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
      const other = await open(await page());
      await other.background.fill("#222222");
      await other.design.locator("[data-site-design-show-name]").check();
      await other.review();
      assert.match(await other.confirm(), /Applied theme\.json/);
      await first.bringToFront();
      await ui.action("confirm-site-design-v1").click();
      await expect(ui.status).toContainText("Nothing was exported");
      assert.deepEqual(downloads, []);
      await ui.action("export-site-design-v1").click();
      const panel = ui.design.locator("[data-site-design-v1-review]");
      await expect(panel).toContainText("#222222");
      await expect(panel).toContainText("Unsaved edits are not included");
      await expect(panel).not.toContainText("hidden site name");
      const [download] = await Promise.all([
        first.waitForEvent("download"),
        ui.action("confirm-site-design-v1").click(),
      ]);
      const copied = JSON.parse(await readFile(await download.path(), "utf8"));
      assert.equal(download.suggestedFilename(), "theme-v1.json");
      assert.equal(copied.version, 1);
      assert.equal(copied.background, "#222222");
      assert.equal(copied.logo, logo);
      assert.equal(Object.hasOwn(copied, "brand"), false);
      assert.equal(Object.hasOwn(copied, "showName"), false);
      assert.equal(await ui.background.inputValue(), "#123456");
      assert.deepEqual(downloads, ["theme-v1.json"]);
      await ui.review();
      assert.match(await ui.confirm(), /changed after this design was reviewed/);
      assert.equal(JSON.parse(await d06Theme(first)).background, "#222222");
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const ui = await open(first);
      await ui.action("export-site-design-v1").click();
      const panel = ui.design.locator("[data-site-design-v1-review]");
      await expect(panel).toBeVisible();
      await expect(panel).not.toContainText("Unsaved edits");
      await ui.action("remove-site-design-logo").click();
      await expect(panel).toContainText("Unsaved edits are not included");
      await ui.design.locator(`[data-site-design-logo][value="${logo}"]`).check();
      await expect(panel).not.toContainText("Unsaved edits");
      await d07Pick(ui, await d07Png(12, 6));
      await expect(panel).toContainText("Unsaved edits are not included");
      await first.evaluate(async (hash) => {
        const folder = await window.showDirectoryPicker();
        await (await folder.getDirectoryHandle("images")).removeEntry(hash);
      }, logo);
      const downloads = k03Downloads(first);
      await ui.action("confirm-site-design-v1").click();
      await expect(ui.status).toContainText("not exported");
      assert.equal(await panel.isVisible(), false);
      assert.deepEqual(downloads, []);
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      await ui.action("export-site-design-v1").click();
      await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
      await k03HoldTheme(first);
      await ui.action("confirm-site-design-v1").click();
      await first.waitForFunction(() => window.k03ThemeHeld);
      await ui.action("cancel-site-design-v1").click();
      await first.evaluate(() => window.k03ReleaseTheme());
      await expect(ui.status).toContainText("not exported");
      assert.deepEqual(downloads, []);
    }, { theme });

    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const downloads = k03Downloads(first);
      const ui = await open(first);
      await ui.action("export-site-design-v1").click();
      await expect(ui.design.locator("[data-site-design-v1-review]")).toBeVisible();
      await k03HoldTheme(first);
      await ui.action("confirm-site-design-v1").click();
      await first.waitForFunction(() => window.k03ThemeHeld);
      await ui.design.locator("[data-site-design-back]").click();
      await expect(ui.design).toBeHidden();
      await first.evaluate(() => window.k03ReleaseTheme());
      assert.deepEqual(downloads, []);
      const again = await open(first);
      await expect(again.design.locator("[data-site-design-v1-review]")).toBeHidden();
    }, { theme });
  }
});

const d07BrandTheme = ({ logo = "", darkLogo = "", icon = "", showName = true, background = "#f2ead3" } = {}) => `${JSON.stringify({
  version: 2, background, text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo,
  brand: { showName, ...(darkLogo ? { darkLogo } : {}), ...(icon ? { icon } : {}) },
}, null, 2)}\n`;

const d07BrandApply = async (filesystem, store, fields, assets = {}, extra = {}) => {
  const hashes = [...new Set([fields.logo, fields.darkLogo, fields.icon, assets.logo?.hash, assets.darkLogo?.hash, assets.icon?.hash].filter(Boolean))];
  const compiled = compileCenterTheme({ ...fields, imageHashes: hashes });
  const { baseline } = await centerFolderApi.readCenterThemeSnapshot(filesystem);
  return centerFolderApi.applyCenterDesign({
    ...fields, expected: baseline, reviewedBytes: compiled.bytes, reviewedDigest: d07Hash(compiled.bytes),
    ...await d06Writer(filesystem, store),
    logoAsset: assets.logo || null, logoApproved: assets.logo?.hash || "",
    darkLogoAsset: assets.darkLogo || null, darkLogoApproved: assets.darkLogo?.hash || "",
    iconAsset: assets.icon || null, iconApproved: assets.icon?.hash || "",
    upgradeAccepted: fields.version === 2, ...extra,
  });
};

test("D07 remaining: the v2 codec accepts optional darkLogo and icon and omits unused fields", async () => {
  const { decodeTheme, resolveTheme, encodeThemeV2 } = await import("./scripts/site-theme.js");
  const hash = "a".repeat(64);
  const v2 = {
    version: 2, background: "#abcdef", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: hash,
    brand: { showName: true, darkLogo: hash, icon: "" },
  };
  assert.equal(decodeTheme(JSON.stringify(v2)).status, "v2");
  assert.equal(decodeTheme(JSON.stringify({ ...v2, brand: { showName: true, darkLogo: "", icon: "" } })).status, "v2");
  assert.equal(resolveTheme(decodeTheme(JSON.stringify(v2))).effective.darkLogo, hash);
  assert.equal(resolveTheme(decodeTheme(JSON.stringify(v2))).effective.icon, "");
  const written = JSON.parse(new TextDecoder().decode(encodeThemeV2({ ...v2, showName: true, darkLogo: hash, icon: "", imageHashes: [hash] }).bytes));
  assert.equal(written.brand.darkLogo, hash);
  assert.equal(Object.hasOwn(written.brand, "icon"), false);
  for (const bad of [
    { ...v2, brand: { showName: true, darkLogo: "images/logo.png" } },
    { ...v2, brand: { showName: true, icon: "https://example.test/icon.png" } },
    { ...v2, brand: { showName: true, appearance: "dark" } },
    { ...v2, brand: { showName: true, darkLogo: "A".repeat(64) } },
  ]) {
    assert.equal(decodeTheme(JSON.stringify(bad)).status, "unsupported-v2");
  }
  assert.equal(decodeTheme(`{"version":2,"brand":{"darkLogo":"${hash}"},"brand":{"icon":"${hash}"}}`).status, "unsupported-v2");
  const shown = resolveTheme(decodeTheme(JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    brand: { showName: false },
  })));
  assert.equal(shown.effective.showName, false);
  assert.equal(shown.effective.darkLogo, "");
  assert.equal(shown.effective.icon, "");
});

test("D07 remaining: publishers emit a validated favicon and keep the public page light", async () => {
  const logoBytes = await d07Png(20, 10, { color: [20, 80, 160, 255] });
  const darkBytes = await d07Png(18, 9, { color: [240, 240, 240, 255] });
  const iconBytes = await d07Png(16, 16, { color: [40, 120, 80, 255] });
  const logo = d07Hash(logoBytes);
  const darkLogo = d07Hash(darkBytes);
  const icon = d07Hash(iconBytes);
  const unused = await d07Png(8, 8);
  for (const publisher of ["scripts/publish-center.mjs", "dist-demo/publish-center.mjs"]) {
    for (const base of ["/", "/help/"]) {
      await withPublishDirs(async (center, out) => {
        await copyDesignSample(center);
        await writeFile(join(center, "images", logo), logoBytes);
        await writeFile(join(center, "images", darkLogo), darkBytes);
        await writeFile(join(center, "images", icon), iconBytes);
        await writeFile(join(center, "images", d07Hash(unused)), unused);
        await writeFile(join(center, "theme.json"), d07BrandTheme({ logo, darkLogo, icon }));
        const report = publishDesignCenter(center, out, ["--base", base], publisher);
        assert.equal(report.theme.logo, true);
        assert.equal(report.theme.darkLogo, true);
        assert.equal(report.theme.icon, true);
        const files = await publicFiles(out);
        assert.ok(files.includes(`images/${icon}.png`));
        assert.equal(files.some((file) => file.includes(d07Hash(unused))), false);
        for (const file of ["index.html", "404.html", "categories/writing/index.html", "save-a-draft/index.html"]) {
          const html = await readFile(join(out, file), "utf8");
          assert.match(html, new RegExp(`<link rel="icon" href="${base}images/${icon}\\.png" type="image/png">`));
          assert.match(html, new RegExp(`class="site-logo" src="${base}images/${logo}\\.png"`));
          assert.doesNotMatch(html, new RegExp(`class="site-logo" src="${base}images/${darkLogo}\\.png"`));
          assert.match(html, /--folio-background: #f2ead3/);
        }
        const published = await readFile(join(out, "images", `${icon}.png`));
        assert.equal(d07Hash(published), icon);
        assert.equal(published.readUInt32BE(16), 16);
        assert.equal(published.readUInt32BE(20), 16);
        const catalog = JSON.parse(await readFile(join(center, "catalog.json"), "utf8"));
        const verified = await verifyStagedSite({
          directory: out, base, files,
          pages: [{ href: base, title: catalog.title }],
          header: {
            siteTitle: catalog.title,
            home: base,
            logo: `${base}images/${logo}.png`,
            icon: `${base}images/${icon}.png`,
          },
          searchArticle: { title: "Save a draft in Minimus Folio", href: `${base}save-a-draft` },
        });
        assert.equal(verified.status, "passed", JSON.stringify(verified.failures));
        assert.equal(verified.icons, 1);
      });
    }
  }
});

test("D07 remaining: a missing or broken icon is reported and omitted", async () => {
  const iconBytes = await d07Png(12, 8);
  const hash = d07Hash(iconBytes);
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    await writeFile(join(center, "images", hash), iconBytes);
    await writeFile(join(center, "theme.json"), d07BrandTheme({ icon: hash }));
    const checked = publishDesignCenter(center, out, ["--check"]);
    assert.equal(checked.theme.icon, false);
    assert.match(checked.theme.iconWarning, /icon|square|favicon/i);
    const report = publishDesignCenter(center, out);
    assert.equal(report.theme.icon, false);
    assert.doesNotMatch(await readFile(join(out, "index.html"), "utf8"), /rel="icon"/);
    await writeFile(join(center, "theme.json"), d07BrandTheme({ icon: "b".repeat(64) }));
    const missing = publishDesignCenter(center, out);
    assert.equal(missing.theme.icon, false);
    assert.match(missing.theme.iconWarning, /missing/i);
  });
});

test("D07 remaining: the shared renderer chooses the alternate only for a resolved dark surface", async () => {
  const { renderReaderFrame, readerLogoSrc } = await import("./scripts/reader-frame.js");
  assert.equal(readerLogoSrc({ logoSrc: "/logo.png", darkLogoSrc: "/dark.png", surface: "light" }), "/logo.png");
  assert.equal(readerLogoSrc({ logoSrc: "/logo.png", darkLogoSrc: "/dark.png", surface: "dark" }), "/dark.png");
  assert.equal(readerLogoSrc({ logoSrc: "/logo.png", darkLogoSrc: "", surface: "dark" }), "/logo.png");
  const light = renderReaderFrame({
    title: "Help", siteTitle: "Help", main: "<h1>Help</h1>", searchSrc: "", homeHref: "/", categoryLinks: "",
    theme: { background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", surface: "light" },
    logoSrc: "/images/logo.png", darkLogoSrc: "/images/dark.png", iconHref: "/images/icon.png",
  });
  assert.match(light, /src="\/images\/logo.png"/);
  assert.doesNotMatch(light, /src="\/images\/dark.png"/);
  assert.match(light, /rel="icon" href="\/images\/icon.png"/);
  assert.doesNotMatch(light, /prefers-color-scheme/);
  const dark = renderReaderFrame({
    title: "Help", siteTitle: "Help", main: "<h1>Help</h1>", searchSrc: "", homeHref: "/", categoryLinks: "",
    theme: { background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", surface: "dark" },
    logoSrc: "/images/logo.png", darkLogoSrc: "/images/dark.png",
  });
  assert.match(dark, /src="\/images\/dark.png"/);
  const fallback = renderReaderFrame({
    title: "Help", siteTitle: "Help", main: "<h1>Help</h1>", searchSrc: "", homeHref: "/", categoryLinks: "",
    theme: { background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", surface: "dark" },
    logoSrc: "/images/logo.png",
  });
  assert.match(fallback, /src="\/images\/logo.png"/);
  const named = renderReaderFrame({
    title: "Help", siteTitle: "Catalog Name", main: "<h1>Help</h1>", searchSrc: "", homeHref: "/", categoryLinks: "",
    theme: { background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", showName: false },
  });
  assert.match(named, /Catalog Name/);
  assert.doesNotMatch(named, /site-name-text/);
});

test("D07 remaining: dark-only and icon-only upgrades write format 2 after review", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const darkBytes = await d07Png(14, 7);
  const iconBytes = await d07Png(16, 16);
  const darkLogo = d07Hash(darkBytes);
  const icon = d07Hash(iconBytes);
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const filesystem = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const refused = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 1, darkLogo }, { darkLogo: { hash: darkLogo, bytes: darkBytes } }, { upgradeAccepted: false });
    assert.equal(refused.ok, true);
    assert.equal(JSON.parse(await readFile(join(folder, "theme.json"), "utf8")).version, 1);
    const upgraded = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, showName: true, darkLogo, icon: "" }, { darkLogo: { hash: darkLogo, bytes: darkBytes } });
    assert.equal(upgraded.ok, true, upgraded.error);
    const written = JSON.parse(await readFile(join(folder, "theme.json"), "utf8"));
    assert.equal(written.version, 2);
    assert.equal(written.brand.darkLogo, darkLogo);
    assert.equal(Object.hasOwn(written.brand, "icon"), false);
    const iconOnly = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, showName: true, darkLogo, icon }, { icon: { hash: icon, bytes: iconBytes } });
    assert.equal(iconOnly.ok, true, iconOnly.error);
    const both = JSON.parse(await readFile(join(folder, "theme.json"), "utf8"));
    assert.equal(both.brand.darkLogo, darkLogo);
    assert.equal(both.brand.icon, icon);
    const cleared = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, showName: true, darkLogo: "", icon: "" });
    assert.equal(cleared.ok, true, cleared.error);
    const kept = JSON.parse(await readFile(join(folder, "theme.json"), "utf8"));
    assert.equal(kept.version, 2);
    assert.equal(Object.hasOwn(kept.brand, "darkLogo"), false);
    assert.equal(Object.hasOwn(kept.brand, "icon"), false);
  });
});

test("D07 remaining: a shared hash is stored once and a missing file can be repaired without rewriting theme.json", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const bytes = await d07Png(16, 16);
  const hash = d07Hash(bytes);
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const filesystem = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const applied = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, logo: hash, darkLogo: hash, icon: hash }, {
      logo: { hash, bytes }, darkLogo: { hash, bytes }, icon: { hash, bytes },
    });
    assert.equal(applied.ok, true, applied.error);
    assert.deepEqual((await readdir(join(folder, "images"))).filter((name) => name === hash), [hash]);
    const theme = await readFile(join(folder, "theme.json"));
    await rm(join(folder, "images", hash));
    const repaired = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, logo: hash, darkLogo: hash, icon: hash }, {
      logo: { hash, bytes }, darkLogo: { hash, bytes }, icon: { hash, bytes },
    });
    assert.equal(repaired.ok, true, repaired.error);
    assert.equal(repaired.repaired, true);
    assert.deepEqual(await readFile(join(folder, "theme.json")), theme);
    const again = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, logo: hash, darkLogo: hash, icon: hash });
    assert.equal(again.ok, true, again.error);
    assert.equal(again.wrote, false);
  });
});

test("D07 remaining: apply refuses corrupt, renamed, animated and non-square icon bytes", async () => {
  const { inspectIconImage, inspectLogoImage } = await import("./scripts/logo-image.js");
  const square = await d07Png(16, 16);
  const wide = await d07Png(16, 8);
  const transparent = await d07Png(16, 16, { color: [40, 120, 80, 0] });
  const huge = await d07Png(2049, 1);
  const apng = await d07Png(16, 16, { extra: [d07Chunk("acTL", Buffer.from([0, 0, 0, 2, 0, 0, 0, 0]))] });
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"></svg>');
  const corrupt = Buffer.from(square);
  corrupt[corrupt.length - 20] ^= 0xff;
  assert.equal(inspectIconImage(square, { strict: true }).ok, true);
  assert.equal(inspectIconImage(transparent, { strict: true }).ok, true);
  assert.match(inspectIconImage(wide, { strict: true }).reason, /square/);
  assert.equal(inspectIconImage(svg, { strict: true }).ok, false);
  assert.match(inspectIconImage(apng, { strict: true }).reason, /Animated/);
  assert.equal(inspectIconImage(corrupt, { strict: true }).ok, false);
  assert.match(inspectLogoImage(huge, { strict: true }).reason, /2048|4,000,000/);
  const { createDesignStore } = await import("./ui/design-session.js");
  await withCenterFixture(async (folder) => {
    const catalog = '{"title":"Help","articles":[]}\n';
    await writeFile(join(folder, "catalog.json"), catalog);
    await writeFile(join(folder, "theme.json"), d07BrandTheme({ icon: d07Hash(square) }));
    await writeFile(join(folder, "images", d07Hash(square)), wide);
    const filesystem = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const refused = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, icon: d07Hash(square) });
    assert.equal(refused.ok, false);
    assert.equal(JSON.parse(await readFile(join(folder, "theme.json"), "utf8")).brand.icon, d07Hash(square));
    assert.equal(await readFile(join(folder, "catalog.json"), "utf8"), catalog);
    await writeFile(join(folder, "images", d07Hash(square)), svg);
    const renamed = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, icon: d07Hash(square) });
    assert.equal(renamed.ok, false);
    await writeFile(join(folder, "images", "icon.png"), square);
    const mismatch = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, icon: d07Hash(square) });
    assert.equal(mismatch.ok, false);
    await writeFile(join(folder, "images", d07Hash(transparent)), transparent);
    const clear = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, icon: d07Hash(transparent) });
    assert.equal(clear.ok, true, clear.error);
  });
});

test("D07 remaining: each image write failure leaves theme.json and names leftover files", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const darkBytes = await d07Png(12, 6);
  const iconBytes = await d07Png(16, 16);
  const darkLogo = d07Hash(darkBytes);
  const icon = d07Hash(iconBytes);
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const base = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const filesystem = {
      ...base,
      writeFile: async (path, data) => {
        if (path === `images/${icon}`) throw Object.assign(new Error("no"), { name: "NotAllowedError" });
        return base.writeFile(path, data);
      },
    };
    const result = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, darkLogo, icon }, {
      darkLogo: { hash: darkLogo, bytes: darkBytes }, icon: { hash: icon, bytes: iconBytes },
    });
    assert.equal(result.ok, false);
    assert.match(result.error, /permission|images\//);
    assert.equal(await readFile(join(folder, "theme.json"), "utf8"), D06_BASE);
    assert.equal((await base.readFile(`images/${darkLogo}`)) != null, true);
    assert.equal((await base.readFile(`images/${icon}`)) != null, false);
    assert.match(result.error, new RegExp(`images/${darkLogo}`));
  });
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const base = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const filesystem = {
      ...base,
      writeFile: async (path, data) => {
        if (path === `images/${darkLogo}`) throw Object.assign(new Error("no"), { name: "NotAllowedError" });
        return base.writeFile(path, data);
      },
    };
    const result = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, darkLogo, icon }, {
      darkLogo: { hash: darkLogo, bytes: darkBytes }, icon: { hash: icon, bytes: iconBytes },
    });
    assert.equal(result.ok, false);
    assert.equal(await readFile(join(folder, "theme.json"), "utf8"), D06_BASE);
    assert.equal((await base.readFile(`images/${darkLogo}`)) != null, false);
    assert.equal((await base.readFile(`images/${icon}`)) != null, false);
  });
  await withCenterFixture(async (folder) => {
    await writeFile(join(folder, "theme.json"), D06_BASE);
    const base = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const filesystem = {
      ...base,
      writeFile: async (path, data) => {
        if (path === "theme.json.tmp") throw new Error("no");
        return base.writeFile(path, data);
      },
    };
    const result = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, darkLogo, icon }, {
      darkLogo: { hash: darkLogo, bytes: darkBytes }, icon: { hash: icon, bytes: iconBytes },
    });
    assert.equal(result.ok, false);
    assert.match(result.error, /unchanged|images\//);
    assert.equal(await readFile(join(folder, "theme.json"), "utf8"), D06_BASE);
    assert.equal((await base.readFile(`images/${darkLogo}`)) != null, true);
    assert.equal((await base.readFile(`images/${icon}`)) != null, true);
    const retry = await d07BrandApply(base, store, { ...D06_THEME, version: 2, darkLogo, icon }, {
      darkLogo: { hash: darkLogo, bytes: darkBytes }, icon: { hash: icon, bytes: iconBytes },
    });
    assert.equal(retry.ok, true, retry.error);
  });
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
  test(`D07 remaining: Site Design chooses a dark logo and favicon in ${engineName}`, async (t) => {
    const logoBytes = await d07Png(20, 10);
    const darkBytes = await d07Png(18, 9, { color: [230, 230, 230, 255] });
    const iconBytes = await d07Png(16, 16, { color: [30, 90, 70, 255] });
    const logo = d07Hash(logoBytes);
    await withD06Engine(t, engineName, async ({ first, open }) => {
      await d07Write(first, `images/${logo}`, logoBytes);
      const ui = await open(first);
      await ui.design.locator(`[data-site-design-logo][value="${logo}"]`).check();
      await ui.design.locator("[data-site-design-dark-logo-file]").setInputFiles({ name: "dark.png", mimeType: "image/png", buffer: darkBytes });
      await expect(ui.design.locator("[data-site-design-dark-logo-details]")).toContainText("18 × 9");
      await ui.design.locator("[data-site-design-icon-file]").setInputFiles({ name: "icon.png", mimeType: "image/png", buffer: iconBytes });
      await expect(ui.design.locator("[data-site-design-icon-details]")).toContainText("16 × 16");
      await ui.design.locator("[data-site-design-icon-file]").setInputFiles({ name: "wide.png", mimeType: "image/png", buffer: await d07Png(16, 8) });
      await expect(ui.status).toContainText(/square/i);
      await ui.save();
      const changes = await ui.review();
      assert.match(changes, /dark logo/);
      assert.match(changes, /favicon/);
      assert.match(changes, /theme format: 1 → 2/);
      await expect(ui.design.locator("[data-site-design-upgrade]")).toBeVisible();
      await ui.design.locator("[data-site-design-upgrade-tools]").check();
      await ui.design.locator("[data-site-design-upgrade-copies]").check();
      assert.match(await ui.confirm(), /Applied theme\.json/);
      const written = JSON.parse(await d06Theme(first));
      assert.equal(written.version, 2);
      assert.equal(written.logo, logo);
      assert.equal(written.brand.darkLogo, d07Hash(await d07Read(first, `images/${written.brand.darkLogo}`)));
      assert.equal(written.brand.icon, d07Hash(await d07Read(first, `images/${written.brand.icon}`)));
      await ui.design.locator("[data-site-design-surface='dark']").click();
      await expect(ui.design.locator("[data-site-design-surface='dark']")).toHaveAttribute("aria-pressed", "true");
      const frame = ui.design.frameLocator("[data-site-design-frame]");
      await expect(frame.locator("img.site-logo")).toHaveAttribute("src", /data:image\/png/);
      await first.setViewportSize({ width: 320, height: 568 });
      const pane = ui.design.locator("button[data-site-design-pane='settings']");
      if (await pane.isVisible()) await pane.click();
      await ui.design.locator("[data-site-design-dark-logo-choose]").focus();
      await first.keyboard.press("Tab");
      await expect(ui.design.locator("[data-site-design-icon-choose]")).toBeVisible();
    });
  });
}

test("D07 remaining: a Published page color edit keeps the dark logo and favicon", async (t) => {
  const darkBytes = await d07Png(14, 7);
  const iconBytes = await d07Png(16, 16);
  const darkLogo = d07Hash(darkBytes);
  const icon = d07Hash(iconBytes);
  const theme = d07BrandTheme({ darkLogo, icon, showName: false });
  await withD06Engine(t, "chromium", async ({ first }) => {
    await d07Write(first, `images/${darkLogo}`, darkBytes);
    await d07Write(first, `images/${icon}`, iconBytes);
    await d06Theme(first, theme);
    await first.locator('[data-action="articles"]:visible').click();
    await first.getByRole("button", { name: "Open center folder", exact: true }).click();
    await expect(first.locator("[data-writer-title]")).toBeVisible();
    if (!await first.locator("[data-articles-dialog]").evaluate((dialog) => dialog.open)) {
      await first.locator('[data-action="articles"]:visible').click();
    }
    await first.locator("[data-center-theme-background]").fill("#abcdef");
    await first.locator("[data-action='save-center-theme']").click();
    const design = first.locator("[data-site-design]");
    await expect(design).toBeVisible();
    await design.locator("[data-action='review-site-design']").first().click();
    await design.locator("[data-action='confirm-site-design-apply']").click();
    await expect(design.locator("[data-site-design-status]")).toContainText("Applied theme.json");
    const written = JSON.parse(await d06Theme(first));
    assert.equal(written.background, "#abcdef");
    assert.equal(written.brand.darkLogo, darkLogo);
    assert.equal(written.brand.icon, icon);
    assert.equal(written.brand.showName, false);
  }, { theme });
});

test("D07 remaining: Export v1 copy lists the dark logo and favicon losses", async (t) => {
  const logoBytes = await d07Png(16, 8);
  const darkBytes = await d07Png(14, 7);
  const iconBytes = await d07Png(16, 16);
  const logo = d07Hash(logoBytes);
  const darkLogo = d07Hash(darkBytes);
  const icon = d07Hash(iconBytes);
  const theme = d07BrandTheme({ logo, darkLogo, icon, showName: false });
  await withD06Engine(t, "chromium", async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await d07Write(first, `images/${darkLogo}`, darkBytes);
    await d07Write(first, `images/${icon}`, iconBytes);
    const ui = await open(first);
    await d07CaptureFiles(first);
    await ui.action("export-site-design-v1").click();
    const panel = ui.design.locator("[data-site-design-v1-review]");
    await expect(panel).toContainText("theme format 2");
    await expect(panel).toContainText("hidden site name");
    await expect(panel).toContainText("dark logo");
    await expect(panel).toContainText("favicon");
    const [download] = await Promise.all([
      first.waitForEvent("download"),
      ui.action("confirm-site-design-v1").click(),
    ]);
    const copied = JSON.parse(await readFile(await download.path(), "utf8"));
    assert.equal(copied.version, 1);
    assert.equal(copied.logo, logo);
    assert.equal(Object.hasOwn(copied, "brand"), false);
    assert.equal(JSON.parse(await d06Theme(first)).brand.icon, icon);
  }, { theme });
});

for (const engineName of ["chromium", "firefox", "webkit"]) {
test(`D07 remaining: a concurrent role change refuses the stale v1 copy in ${engineName}`, async (t) => {
  const logoBytes = await d07Png(20, 10);
  const iconBytes = await d07Png(16, 16);
  const logo = d07Hash(logoBytes);
  const icon = d07Hash(iconBytes);
  const theme = k03V1Theme(logo);
  await withD06Engine(t, engineName, async ({ first, open, page }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await d07Write(first, `images/${icon}`, iconBytes);
    const downloads = k03Downloads(first);
    const ui = await open(first);
    const other = await open(await page());
    await other.design.locator(`[data-site-design-icon][value="${icon}"]`).check();
    await other.review();
    await ui.background.fill("#123456");
    await ui.action("export-site-design-v1").click();
    await expect(ui.design.locator("[data-site-design-v1-review]")).toContainText("hidden site name");
    await k03HoldLogo(first, logo);
    await ui.action("confirm-site-design-v1").click();
    await first.waitForFunction(() => window.k03Held);
    assert.match(await other.confirm(), /Applied theme\.json/);
    await first.bringToFront();
    await first.evaluate(() => window.k03ReleaseRead());
    await expect(ui.status).toContainText("Nothing was exported");
    assert.deepEqual(downloads, []);
    assert.equal(await ui.background.inputValue(), "#123456");
    await ui.action("export-site-design-v1").click();
    const panel = ui.design.locator("[data-site-design-v1-review]");
    await expect(panel).toContainText("favicon");
    const [download] = await Promise.all([
      first.waitForEvent("download"),
      ui.action("confirm-site-design-v1").click(),
    ]);
    assert.equal(download.suggestedFilename(), "theme-v1.json");
    await ui.review();
    assert.match(await ui.confirm(), /changed after this design was reviewed/);
  }, { theme });
});
}

test("D07 remaining: the watcher publishes a favicon and leaves out a bad one", async () => {
  const iconBytes = await d07Png(16, 16);
  const icon = d07Hash(iconBytes);
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    const inbox = join(dirname(out), "inbox");
    await mkdir(inbox);
    const runs = [];
    const controller = new AbortController();
    const watching = watchLocalWorkflow({
      config: { center, inbox }, state: join(dirname(out), "state.json"), signal: controller.signal, intervalMs: 30, settleMs: 100,
      run: async () => { runs.push(await publishCenter({ center, out })); return { status: "complete" }; },
    });
    try {
      await expect.poll(() => runs.length, { timeout: 10000 }).toBe(1);
      await writeFile(join(center, "images", icon), iconBytes);
      await writeFile(join(center, "theme.json"), d07BrandTheme({ icon }));
      await expect.poll(() => runs.length, { timeout: 10000 }).toBe(2);
      assert.equal(runs[1].theme.icon, true);
      const bad = Buffer.from("plain text");
      await writeFile(join(center, "images", d07Hash(bad)), bad);
      await writeFile(join(center, "theme.json"), d07BrandTheme({ icon: d07Hash(bad) }));
      await expect.poll(() => runs.length, { timeout: 10000 }).toBe(3);
      assert.equal(runs[2].theme.icon, false);
      assert.match(runs[2].theme.iconWarning, /icon/i);
    } finally {
      controller.abort();
      await watching;
    }
  });
  await withHelpCenterRepository(async ({ mine, init, push, act, site, git }) => {
    init();
    await mkdir(join(mine, "center/images"), { recursive: true });
    await writeFile(join(mine, "center/images", icon), iconBytes);
    await writeFile(join(mine, "center/theme.json"), d07BrandTheme({ icon }));
    push("Favicon");
    assert.equal((await act()).status, 0);
    assert.match(site("index.html"), new RegExp(`rel="icon" href="[^"]*images/${icon}\\.png"`));
    git("pull", "--quiet", "--rebase", "origin", "main");
    const bad = Buffer.from("plain text");
    await writeFile(join(mine, "center/images", d07Hash(bad)), bad);
    await writeFile(join(mine, "center/theme.json"), d07BrandTheme({ icon: d07Hash(bad) }));
    push("Bad favicon");
    const result = await act();
    assert.equal(result.status, 0, result.stdout);
    assert.match(result.stdout, /iconWarning/);
    assert.doesNotMatch(site("index.html"), /rel="icon"/);
  });
});

test("D07 remaining: a missing primary keeps the catalog name and a missing dark logo is reported", async () => {
  const darkBytes = await d07Png(18, 9, { color: [240, 240, 240, 255] });
  const iconBytes = await d07Png(16, 16);
  const darkLogo = d07Hash(darkBytes);
  const icon = d07Hash(iconBytes);
  await withPublishDirs(async (center, out) => {
    await copyDesignSample(center);
    await writeFile(join(center, "images", darkLogo), darkBytes);
    await writeFile(join(center, "images", icon), iconBytes);
    await writeFile(join(center, "theme.json"), d07BrandTheme({ logo: "c".repeat(64), darkLogo, icon }));
    const report = publishDesignCenter(center, out, ["--base", "/help/"]);
    assert.equal(report.theme.logo, false);
    assert.equal(report.theme.darkLogo, true);
    assert.match(report.theme.logoWarning, /missing/i);
    const home = await readFile(join(out, "index.html"), "utf8");
    assert.match(home, /Minimus Folio Help Center/);
    assert.doesNotMatch(home, /class="site-logo"/);
    assert.match(home, /rel="icon"/);
    await writeFile(join(center, "theme.json"), d07BrandTheme({ darkLogo: "d".repeat(64), icon }));
    const missingDark = publishDesignCenter(center, out);
    assert.equal(missingDark.theme.darkLogo, false);
    assert.match(missingDark.theme.darkLogoWarning, /missing/i);
    const files = await publicFiles(out);
    assert.equal(files.includes(`images/${darkLogo}.png`), false);
  });
});

test("D07 remaining: both roles together, a missing primary apply, and an absent theme upgrade", async () => {
  const { createDesignStore } = await import("./ui/design-session.js");
  const darkBytes = await d07Png(14, 7);
  const iconBytes = await d07Png(16, 16);
  const darkLogo = d07Hash(darkBytes);
  const icon = d07Hash(iconBytes);
  await withCenterFixture(async (folder) => {
    const catalog = '{"title":"Help","articles":[]}\n';
    const article = '{"id":"keep"}\n';
    await writeFile(join(folder, "catalog.json"), catalog);
    await writeFile(join(folder, "articles", "keep.json"), article);
    const filesystem = createNodeCenterFilesystem(folder);
    const store = createDesignStore(d06MemoryStorage());
    const upgraded = await d07BrandApply(filesystem, store, { ...D06_THEME, version: 2, showName: true, darkLogo, icon }, {
      darkLogo: { hash: darkLogo, bytes: darkBytes }, icon: { hash: icon, bytes: iconBytes },
    });
    assert.equal(upgraded.ok, true, upgraded.error);
    const written = JSON.parse(await readFile(join(folder, "theme.json"), "utf8"));
    assert.equal(written.version, 2);
    assert.equal(written.logo, "");
    assert.equal(written.brand.darkLogo, darkLogo);
    assert.equal(written.brand.icon, icon);
    assert.equal(await readFile(join(folder, "catalog.json"), "utf8"), catalog);
    assert.equal(await readFile(join(folder, "articles", "keep.json"), "utf8"), article);
  });
});

test("D07 remaining: a fresh dark-logo draft reopens in another tab and a canceled review writes nothing", async (t) => {
  const darkBytes = await d07Png(18, 9);
  const iconBytes = await d07Png(16, 16);
  const theme = `${JSON.stringify({
    version: 2, background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack", logo: "",
    brand: { showName: true },
  }, null, 2)}\n`;
  await withD06Browser(t, chromium, async ({ first, page, open }) => {
    const ui = await open(first);
    await ui.design.locator("[data-site-design-dark-logo-file]").setInputFiles({ name: "dark.png", mimeType: "image/png", buffer: darkBytes });
    await expect(ui.design.locator("[data-site-design-dark-logo-details]")).toContainText("18 × 9");
    await ui.design.locator("[data-site-design-icon-file]").setInputFiles({ name: "icon.png", mimeType: "image/png", buffer: iconBytes });
    await expect(ui.design.locator("[data-site-design-icon-details]")).toContainText("16 × 16");
    assert.match(await ui.save(), /Saved a private design draft/);
    const before = await d06Theme(first);
    const images = await d07Images(first);
    await ui.review();
    await ui.action("cancel-site-design-review").click();
    assert.equal(await d06Theme(first), before);
    assert.deepEqual(await d07Images(first), images);
    const archive = await d07Archive(first, () => ui.action("download-site-design").click());
    const written = JSON.parse(archive["theme.json"]);
    assert.equal(written.version, 2);
    assert.ok(archive[`images/${written.brand.darkLogo}`]);
    assert.ok(archive[`images/${written.brand.icon}`]);
    assert.equal(Object.keys(archive).filter((name) => name.startsWith("images/")).length, 2);
    assert.match(archive["TRANSFER.txt"].toString(), /Copy images\/[\s\S]*Then copy theme\.json/);
    const draft = await d07Archive(first, () => ui.design.locator("[data-site-design-export]").click());
    assert.equal(draft.filename, "folio-design-draft.zip");
    assert.ok(draft[`draft/logo-${written.brand.darkLogo}.png`]);
    assert.ok(draft[`draft/logo-${written.brand.icon}.png`]);
    assert.equal(draft["TRANSFER.txt"], undefined);
    const other = await open(await page());
    await expect(other.design.locator("[data-site-design-dark-logo]:checked")).toHaveValue(written.brand.darkLogo);
    await expect(other.design.locator("[data-site-design-icon]:checked")).toHaveValue(written.brand.icon);
  }, { theme });
});

test("D07 remaining: a delayed dark logo does not replace a later favicon, and roles stay independent", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    await first.evaluate(() => {
      const read = Blob.prototype.arrayBuffer;
      let release;
      const held = new Promise((done) => { release = done; });
      window.d07Release = release;
      Blob.prototype.arrayBuffer = async function slow() {
        if (this instanceof File && this.name === "slow-dark.png") {
          window.d07Held = true;
          await held;
          const bytes = await read.call(this);
          window.d07Done = true;
          return bytes;
        }
        return read.call(this);
      };
    });
    await ui.design.locator("[data-site-design-dark-logo-file]").setInputFiles({ name: "slow-dark.png", mimeType: "image/png", buffer: await d07Png(10, 5) });
    await first.waitForFunction(() => window.d07Held === true);
    await ui.design.locator("[data-site-design-icon-file]").setInputFiles({ name: "icon.png", mimeType: "image/png", buffer: await d07Png(16, 16) });
    await expect(ui.design.locator("[data-site-design-icon-details]")).toContainText("16 × 16");
    const icon = await ui.design.locator("[data-site-design-icon]:checked").inputValue();
    await first.evaluate(() => window.d07Release());
    await first.waitForFunction(() => window.d07Done === true);
    await first.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await ui.design.locator("[data-site-design-icon]:checked").inputValue(), icon);
    await expect(ui.design.locator("[data-site-design-dark-logo-details]")).toContainText("10 × 5");
    await ui.design.locator("[data-site-design-dark-logo-remove]").click();
    assert.equal(await ui.design.locator("[data-site-design-icon]:checked").inputValue(), icon);
    assert.equal(await ui.design.locator("[data-site-design-dark-logo]:checked").inputValue(), "");
  });
});

test("D07 remaining: a private file does not mask a missing applied favicon", async (t) => {
  const logoBytes = await d07Png(16, 8);
  const iconBytes = await d07Png(16, 16);
  const logo = d07Hash(logoBytes);
  const icon = d07Hash(iconBytes);
  const theme = d07BrandTheme({ logo, icon });
  await withD06Browser(t, chromium, async ({ first, open }) => {
    await d07Write(first, `images/${logo}`, logoBytes);
    await d07Write(first, `images/${icon}`, iconBytes);
    let ui = await open(first);
    await first.evaluate(async (hash) => {
      const folder = await window.showDirectoryPicker();
      await (await folder.getDirectoryHandle("images")).removeEntry(hash);
    }, icon);
    await ui.design.locator("[data-site-design-back]").click();
    ui = await open(first);
    await expect(ui.design.locator("[data-site-design-icon-details]")).toContainText(/missing|cannot be used|restore/i);
    await d07CaptureFiles(first);
    await ui.action("download-site-design").click();
    await expect(ui.status).toContainText(/missing|Nothing was downloaded|restore|could not be prepared/i);
    assert.equal((await d07Files(first)).length, 0);
    assert.equal(JSON.parse(await d06Theme(first)).brand.icon, icon);
    await ui.design.locator("[data-site-design-icon-file]").setInputFiles({ name: "icon.png", mimeType: "image/png", buffer: iconBytes });
    await expect(ui.design.locator("[data-site-design-icon-details]")).toContainText("16 × 16");
    const chosen = await ui.design.locator("[data-site-design-icon]:checked").inputValue();
    const archive = await d07Archive(first, () => ui.action("download-site-design").click());
    assert.ok(archive[`images/${logo}`]);
    assert.ok(archive[`images/${chosen}`]);
    assert.equal(Object.keys(archive).filter((name) => name.startsWith("images/")).length, 2);
    await first.evaluate(async (hash) => {
      const folder = await window.showDirectoryPicker();
      await (await folder.getDirectoryHandle("images")).removeEntry(hash);
    }, logo);
    await d07CaptureFiles(first);
    await ui.action("export-site-design-v1").click();
    await expect(ui.status).toContainText(/missing|not exported/i);
    assert.deepEqual(await d07Files(first), []);
  }, { theme });
});

test("D07 remaining: without Web Locks a favicon can be drafted and exported but not applied", async (t) => {
  await withD06Browser(t, chromium, async ({ context, first, page, open }) => {
    const tab = await d06NoLocks(context, first, page);
    const ui = await open(tab);
    await ui.design.locator("[data-site-design-icon-file]").setInputFiles({ name: "icon.png", mimeType: "image/png", buffer: await d07Png(16, 16) });
    await expect(ui.design.locator("[data-site-design-icon-details]")).toContainText("16 × 16");
    assert.match(await ui.save(), /Saved a private design draft/);
    await ui.review();
    await expect(ui.action("confirm-site-design-apply")).toBeHidden();
    await ui.design.locator("[data-site-design-return-fields]").click();
    await d07CaptureFiles(tab);
    await ui.action("download-site-design").click();
    await expect(ui.status).toContainText(/format 2|reviewed apply|Nothing was downloaded/i);
    const archive = await d07Archive(tab, () => ui.design.locator("[data-site-design-export]").click());
    assert.equal(archive.filename, "folio-design-draft.zip");
    const icon = JSON.parse(archive["draft/theme-draft.json"]).brand.icon;
    assert.ok(archive[`draft/logo-${icon}.png`]);
    assert.equal(await d06Theme(tab), D06_BASE);
  });
});

test("D07 remaining: Site Design branding controls stay reachable on small screens", async (t) => {
  await withD06Browser(t, chromium, async ({ first, open }) => {
    const ui = await open(first);
    for (const [width, height] of [[320, 568], [390, 844], [568, 320]]) {
      await first.setViewportSize({ width, height });
      const pane = ui.design.locator("button[data-site-design-pane='settings']");
      if (await pane.isVisible()) await pane.click();
      for (const control of [
        ui.design.locator("[data-site-design-dark-logo-choose]"),
        ui.design.locator("[data-site-design-icon-choose]"),
        ui.design.locator("[data-site-design-surface='dark']"),
      ]) {
        await control.scrollIntoViewIfNeeded();
        await control.click({ trial: true });
        assert.ok((await control.boundingBox()).height >= 44);
      }
      assert.equal(await ui.design.locator(".site-design__inspector").evaluate((node) => node.scrollWidth - node.clientWidth), 0);
    }
    await first.setViewportSize({ width: 1280, height: 800 });
    const preview = ui.design.locator("button[data-site-design-pane='preview']");
    if (await preview.isVisible()) await preview.click();
    for (const width of [390, 768, 1280]) {
      await ui.design.locator(`[data-site-design-width='${width}']`).click();
      await expect(ui.design.locator("[data-site-design-frame]")).toBeVisible();
    }
  });
});
