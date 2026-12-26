// Sets up a help center that GitHub Actions publishes: the config, an empty catalog, a first article, and the workflow.

import { execFile } from "node:child_process";
import { appendFile, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { FOLIO_PROTOTYPE_VERSION } from "../version.js";

const run = promisify(execFile);
const ACTION = "thegitpit/minimus-folio";
export const CONFIG_FILE = "folio-local.json";
export const WORKFLOW_FILE = ".github/workflows/help-center.yml";

const git = async (folder, ...args) => {
  try {
    return (await run("git", ["-C", folder, ...args])).stdout.trim();
  } catch {
    return "";
  }
};

// A path in a YAML list or an input. Quotes keep any folder name in one piece.
const quoted = (value) => JSON.stringify(value);

// `folder` is the help center's path inside the repository, with a slash at the end, or empty at the top.
export const helpCenterWorkflow = ({ ref, note = "", branch = "main", folder = "" }) => `name: Help center

on:
  push:
    branches: [${quoted(branch)}]
    paths:
      - ${quoted(`${folder}inbox/**`)}
      - ${quoted(`${folder}center/**`)}
      - ${quoted(`${folder}${CONFIG_FILE}`)}
      - ${quoted(`${folder}app-workflow.json`)}
      - ${quoted(WORKFLOW_FILE)}
  # Once a week, so a picture that gets old is reported when nobody pushes. The time is in UTC.
  schedule:
    - cron: "43 7 * * 1"
  workflow_dispatch:
    inputs:
      approve:
        description: Approval lines from the last run's summary
        required: false
      allow-removals:
        description: Publish even if this removes most of the articles
        type: boolean
        default: false

# Runs take turns. A waiting approval is not dropped when another change arrives.
concurrency:
  group: help-center
  queue: max

# contents saves drafts, approvals, and the site. issues says when something is waiting. pull-requests is read only when
# approveMergedChanges is on. The others deploy to Pages.
permissions:
  contents: write
  issues: write
  pull-requests: read
  pages: write
  id-token: write

jobs:
  publish:
    # A scheduled run is always on the default branch, and its event does not name one.
    if: github.event_name == 'schedule' || github.ref_name == github.event.repository.default_branch
    runs-on: ubuntu-latest
    timeout-minutes: 20
    environment:
      name: github-pages
      url: \${{ steps.deploy.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
        with:
          ref: \${{ github.ref_name }}
      - id: folio
        uses: ${ACTION}@${ref}${note ? ` # ${note}` : ""}
        with:
          config: ${quoted(`${folder}${CONFIG_FILE}`)}
          pages: true
          approve: \${{ inputs.approve }}
          allow-removals: \${{ inputs.allow-removals }}
      - uses: actions/upload-pages-artifact@v5
        with:
          path: \${{ steps.folio.outputs.site }}
      - id: deploy
        uses: actions/deploy-pages@v5
`;

const STARTER = `# Getting started

This is the first article in your help center. Edit it, or replace it with your own.

## Add an article

Add a Markdown file to the inbox folder. Its first heading is the title.
`;

const config = `${JSON.stringify({
  center: "center",
  inbox: "inbox",
  out: "site",
  category: "Guides",
  pathPrefix: "/guides",
  requireApproval: true,
  approveMergedChanges: false,
  blockOnWarnings: true,
}, null, 2)}\n`;

// The built site is kept on its own branch, and the report is rewritten on every run.
const IGNORED = ["/site/", "/.site.folio-*", "/folio-run-report.json", "/folio-local.watch-state.json"];

export const initHelpCenter = async ({ folder, title, workflow = false }) => {
  await mkdir(folder, { recursive: true });
  const home = await realpath(folder);
  const top = await git(home, "rev-parse", "--show-toplevel");
  const root = top ? await realpath(top) : home;
  const inside = relative(root, home).split(sep).filter(Boolean).map((part) => `${part}/`).join("");
  const created = [];
  const kept = [];
  const add = async (base, file, contents) => {
    const path = join(base, file);
    await mkdir(dirname(path), { recursive: true });
    try {
      await writeFile(path, contents, { flag: "wx" });
      created.push(relative(root, path).split(sep).join("/"));
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      kept.push(relative(root, path).split(sep).join("/"));
    }
  };

  const name = String(title ?? "").replace(/\s+/gu, " ").trim();
  await add(home, CONFIG_FILE, config);
  await add(home, join("center", "catalog.json"), `${JSON.stringify({ version: 1, ...(name ? { title: name } : {}), articles: [] }, null, 2)}\n`);
  // An inbox that is already there has its own articles.
  const hasInbox = await realpath(join(home, "inbox")).then(() => true, () => false);
  if (!hasInbox) await add(home, join("inbox", "getting-started.md"), STARTER);

  const ignorePath = join(home, ".gitignore");
  const ignore = await readFile(ignorePath, "utf8").catch((error) => {
    if (error?.code !== "ENOENT") throw error;
    return null;
  });
  const missing = IGNORED.filter((line) => !(ignore ?? "").split(/\r?\n/u).includes(line));
  if (ignore === null) await add(home, ".gitignore", `${IGNORED.join("\n")}\n`);
  else if (missing.length) await appendFile(ignorePath, `${ignore && !ignore.endsWith("\n") ? "\n" : ""}${missing.join("\n")}\n`);

  if (workflow) {
    const source = dirname(dirname(fileURLToPath(import.meta.url)));
    // The exact copy of Folio that wrote this file. An update arrives only when someone changes the line.
    const commit = await git(source, "rev-parse", "HEAD");
    await add(root, WORKFLOW_FILE, helpCenterWorkflow({
      ref: commit || `v${FOLIO_PROTOTYPE_VERSION}`,
      note: commit ? `Minimus Folio ${FOLIO_PROTOTYPE_VERSION}` : "",
      branch: await git(root, "symbolic-ref", "--short", "HEAD") || "main",
      folder: inside,
    }));
  }
  return {
    folder: home,
    root,
    created,
    kept,
    next: [
      "1. Put this folder in a GitHub repository.",
      "2. In the repository, open Settings, then Pages, and set Source to GitHub Actions.",
      "3. Push. In Actions, open the Help center run to read what is waiting and approve it.",
    ],
  };
};
