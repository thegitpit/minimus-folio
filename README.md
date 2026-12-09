![Minimus Folio Writer workspace with the Outline, draft, and Editing tools](docs/social-preview.png)

[![CI](https://github.com/thegitpit/minimus-folio/actions/workflows/ci.yml/badge.svg)](https://github.com/thegitpit/minimus-folio/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/demo-live%20on%20GitHub%20Pages-2f6567)](https://thegitpit.github.io/minimus-folio/)
[![Release](https://img.shields.io/github/v/release/thegitpit/minimus-folio?color=2f6567)](https://github.com/thegitpit/minimus-folio/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-323631)](LICENSE)

# Minimus Folio

**A browser-local editor for drafting, reviewing, and publishing structured help-center content.**

**Chris Iacofano** · [minimus.digital/folio/](https://minimus.digital/folio/)

Open a sample guide, draft with reusable sections, and preview the page. Export a review bundle or publish a local help center directory. Drafts save in your browser.

**[Try the live demo →](https://thegitpit.github.io/minimus-folio/)** *(runs entirely in your browser; nothing is uploaded)*

- **Browser-local & offline-first**: Zero backend, zero accounts, zero external network requests (`connect-src 'none'`). Drafts, comments, checkpoints, and the Storyblok mapping stay in this browser.
- **Article Health**: Checks headings, links, images, alt text, and preview freshness. Review also shows six writing standards: Answer first, Key takeaways, Question headings, Fewer richer blocks, Media earns space, and Clean handoff. Each one reads Met, Suggestion, or Needs a person. Suggestions stay advisory. The review download waits until Article Health reports no blockers.
- **Revision Compare & checkpoints**: Inspect text, structure, and image changes against an earlier baseline, or save your own local checkpoint. **Show changes** offers five views and remembers the choice in this browser: Change list, Edits in place, Only the new words, Current beside updated, and Changes hidden.
- **Files you can carry**: Copy or download Markdown, download an HTML review report, or export JSON and a ZIP that includes available images. The HTML report and review JSON include comments and decision notes. From **Choose an article**, import Minimus Folio JSON, Tiptap JSON, Markdown, or Storyblok JSON. Importing review JSON restores those notes on the draft the file belongs to. Markdown does not include them. Files larger than 2 MB are refused. Review can also export Storyblok Richtext v2, or Blok JSON from a component mapping stored in this browser.
- **Shared help center**: Keep articles in a shared folder. `catalog.json` records path, category, and updated time. `articles/<id>.json` is the review file, and `images/<sha256>` holds image bytes. A local publish step writes a separate public directory with a home, category pages, and search. Search loads `search-index.js` with a script tag and makes no network request. Storyblok stays an export beside that site.

## Try the portable demo

1. Download the `minimus-folio-demo-*.tar.gz` archive from [**Releases**](https://github.com/thegitpit/minimus-folio/releases) on GitHub and extract it.
2. Use Node.js 24+ to start the demo from a terminal in the extracted folder.

   ```sh
   node serve.mjs
   ```

3. Open [Minimus Folio](http://127.0.0.1:4173/) and keep the terminal running. Pass `--port <number>` (for example, `node serve.mjs --port 8080`) if port `4173` is already in use.

The portable demo runs offline with Node.js 24+. The walkthrough is tested in Chromium. You can also [build the demo from source](#build-from-source).

## Try it with a sample draft

The editor opens **Create and save your first draft**. Change the opening paragraph, wait for **Saved in this browser**, and reload to see it persist. Open **Preview** to read the draft. In **Review**, try **Revision compare** against the earlier sample and download a review file.

![Revision compare in Edits in place shows the original and edited opening paragraph](docs/revision-compare.png)

**Choose an article** opens **My drafts** first. **New blank draft** and **Duplicate current** keep extra copies in this browser. The library keeps the 50 newest and names any older draft it removes. The open draft stays. **Import draft (.json, .md)** reads Minimus Folio JSON, Tiptap JSON, Markdown (`.md` or `.markdown`), or Storyblok JSON. Files larger than 2 MB are refused. A Minimus Folio JSON file can replace the starter or My drafts entry it was saved from, after you confirm. Comments and decision notes in that JSON come back with the draft. Markdown, Storyblok JSON, Tiptap JSON, and any other file open as a new draft in My drafts.

**Templates and starters** keeps a separate draft for each of these:

- The guide you are reading, **Create and save your first draft**
- **How-to article**, plus five article goals: **Fix a problem**, **Explain an idea**, **Lay out the details**, **Get someone started**, and **Announce a change**
- **Blank article**
- **Use reusable sections and Preview**, which walks through adding a warning and checking the layout
- **Check Article Health and export a review bundle**, which explains findings, checkpoints, and downloads

Open the reusable sections guide, insert a **Warning** in Write, and switch to **Preview** to see the warning below the **Jump to** navigation.

![Desktop Preview shows a reusable warning and the Jump to navigation](docs/preview-surface.png)

In the Article Health guide, refresh Preview and choose **Review → Article health** to see the six writing standards and any editorial suggestions.

![Article Health shows all six writing standards and a suggestion to add key takeaways](docs/article-health.png)

Follow guide links in Preview. In Write, clicking a link edits it. Drafts are saved per browser profile, address, and port. **Reset current draft** discards the open draft's edits and checkpoint, so copy any text you want to keep before resetting or clearing browser data. An HTML review report cannot restore a draft. Review JSON and Markdown can be imported again from **Choose an article**.

The HTML review report summarizes changes, names each section kind, including sections that did not change, and shows comments and decision notes. The ZIP also includes draft data as JSON and available images. Export options can copy or download Markdown. Importing that Markdown restores the section patterns along with the text, and leaves the notes out. **Storyblok export** writes Richtext v2, or Blok JSON from the mapping stored in this browser. Importing the review JSON restores comments and decision notes on the draft the file belongs to. A download is how a draft leaves the browser.

## Publish a public directory

### Try the Minimus Folio Help Center

The [sample center](demo/sample-center/catalog.json) contains guides to saving a Folio draft, publishing a help center, and checking and approving an update. It also includes a Writer toolbar screenshot and an unpublished draft about reviewing an article. The portable demo includes the same `sample-center` folder.

1. Copy the sample folder if you want to edit it. Open the copy through **Choose an article → Open center folder**.
2. Open **Publish a help center from Minimus Folio**, change its opening paragraph, then choose **Save center article**. If you opened the folder read-only, put the downloaded review file in the copy's `articles/` folder.
3. Publish from the source checkout using the command below. To publish your edits, use the path to your copy for `--center`. From the portable demo, use `node publish-center.mjs --center sample-center --out folio-help-site`.

   ```sh
   node scripts/publish-center.mjs --center demo/sample-center --out folio-help-site
   ```

4. Serve `folio-help-site` with a static web server. Open the Minimus Folio Help Center, follow the **Writing** category to **Save a draft in Minimus Folio**, and search for **How do I check for broken links?**

### Publish your own center

Open a center folder from **Choose an article**. **Save center article** writes back to the folder when the browser grants write access. Tabs in the same browser profile and site take turns saving. Separate profiles and devices write independently.

If the browser cannot open a writable folder, open it read-only and use **Save center article** to download replacement files. Follow the download prompt to put the files in the center folder.

Pass the center folder as `--center` and a separate directory as `--out`. Publish includes an article only when its review file sets `publishable` to true.

```sh
node scripts/publish-center.mjs --center center --out help-site
```

`--base` defaults to `/` and prefixes published links. Use `--base /minimus-folio/` when the site is hosted on a subpath. The public directory contains `index.html`, category pages, one folder per catalog path, copied images, and `search-index.js`. Published pages use `connect-src 'none'` and `script-src 'self'`.

Readers can enter keywords or a question. Search ranks published articles by how many query words they match and gives titles and headings more weight than body text. When no article matches every search term, partial matches can still appear. Results show the article title, category, and a short excerpt. Search runs in the browser using the index generated at publish time.

Set an optional `title` in `catalog.json` to name the published center. The default title is **Help Center**.

Use optional `categoryDescriptions` to give readers a short description of each category on the home page and category pages. Use `helpUrl` to show a **Get help** link in the site header. It accepts an HTTP, HTTPS, mailto, or root-relative URL. Folio prefixes root-relative links with the configured publishing base. Published articles and category pages include breadcrumbs.

Choose a new or empty output directory for the first publish with this version. Folio builds and verifies the site beside that directory before installing it. Keep the generated `.folio-publish-manifest` in the local output so later publishes can verify and replace it. A previous release's unmarked output, local edits, or extra files require a different output directory.

### Roll back a publish

After replacing a published site, Folio keeps one intact prior build beside the output in `.<output-name>.folio-previous`. Serve the public output directory so the retained build stays outside the served site. First publishes and unchanged runs leave the retained build as it was.

```sh
node scripts/publish-center.mjs --rollback --out help-site
```

From the portable demo, use `node publish-center.mjs --rollback --out help-site`. For a configured local workflow, use `node scripts/folio-local.mjs rollback folio-local.json`.

Folio checks both sites against their publish manifests, then swaps them. The report lists changed articles and files. Run rollback again to switch back. The restored build keeps its original links and publishing base. Center articles and approvals stay as they were, so a later publish can install the currently approved revisions again. A watcher with an unchanged input checkpoint leaves the restored site in place.

If an interrupted replacement leaves the output missing, stop the publisher and look for `previous` inside the sibling `.<output-name>.folio-publish-lock`. Move it back to the output path. If that lock also holds `retired` and `.<output-name>.folio-previous` is missing, move `retired` to that path to restore the earlier retained build. Remove the lock directory once it is empty. If any destination already exists, keep the builds and inspect their manifests before moving anything.

A row that is not publishable is skipped. A catalog id that does not match the review file, a missing review file, or two rows that share a path are skipped and do not get a new id. A missing image sidecar still publishes the article and leaves that image out. Storyblok JSON and the source review files stay out of the public directory. From the portable demo folder, run `node publish-center.mjs --center <folder> --out <directory>`.

Check `linkWarnings` in the publish report for links from published articles to missing pages, unpublished articles, or missing headings. Each warning includes the source article, link text, and destination. These warnings are advisory. Folio checks links within the generated site and keeps Writer's saved heading anchors in the published pages.

### Check and approve a publish

Run the same publish plan in read-only mode with `--check`.

```sh
node scripts/publish-center.mjs --center center --out help-site --check
```

`changes` lists added, updated, and removed articles and files. An output built before article summaries were added reports a `files-only` baseline until the next publish. `blockers` lists conditions that prevent installing the plan. A check returns the report for inspection. A blocked publish prints the report and exits with status 1.

Approve the saved center article, or supply `--revision <revision-id>` to require the exact revision you reviewed.

```sh
node scripts/publish-center.mjs --center center --approve inbox-getting-started
```

Approval covers the public article's title, document, image references, path, and category. Editing that revision makes approval stale and blocks replacement of the last published site. Use `--require-approval` to also block articles with only an older **Publishable for the public site** mark. Review notes and save times are outside the public revision fingerprint.

### Run the workflow locally

Use a folder with a Folio `catalog.json`, such as a copy of the sample center or a new catalog with `{"version":1,"articles":[]}`. Create an inbox beside it and put a Markdown file such as `getting-started.md` in the inbox. Use standalone Markdown image lines with relative paths for PNG, JPEG, GIF, or WebP files stored inside that inbox.

Save a `folio-local.json` file beside the folders.

```json
{
  "center": "center",
  "inbox": "inbox",
  "out": "help-site",
  "report": "folio-run-report.json",
  "category": "Guides",
  "pathPrefix": "/guides",
  "requireApproval": true,
  "blockOnWarnings": true
}
```

Paths are relative to the config file. With Node.js and the source checkout dependencies installed, stage the inbox and open the review queue.

```sh
node scripts/folio-local.mjs intake folio-local.json
node scripts/folio-local.mjs review folio-local.json
node scripts/folio-local.mjs review folio-local.json inbox-getting-started
```

The read-only queue lists drafts, missing or stale approvals, inbox conflicts, and publish blockers. Select an article by ID to see its diff, its complete proposed revision, and the revision ID in `selected.revision`. Folio stores the approved article snapshot in the center's `.folio-approved/` directory. Earlier approvals may lack a snapshot. In that case, Folio shows the current article and explains that it cannot reconstruct the older diff.

Pass the revision ID you reviewed, then run the workflow. If the article changed in the meantime, reopen its diff to review the new revision.

```sh
node scripts/folio-local.mjs approve folio-local.json inbox-getting-started --revision "REVISION_ID_FROM_DIFF"
node scripts/folio-local.mjs run folio-local.json
```

Intake gives each Markdown filename a stable center ID and stores referenced images by hash. Repeated inputs reuse the existing draft and image files. A changed inbox file that would overwrite a separate center edit is reported as a conflict. `run` stages the inbox, checks the resulting plan, and installs it when the policy allows. New imports start as drafts. The JSON report records intake outcomes and the publish plan, with a nonzero exit status on a block or error. If an interrupted local operation leaves `.folio-local-lock` in the center, remove the empty directory after confirming that operation has stopped.

### Verify the staged site in Chromium

Set `"verifySite": true` in the local workflow config. Install Chromium once from the source checkout.

```sh
corepack pnpm exec playwright install chromium
node scripts/folio-local.mjs run folio-local.json
```

Folio serves the staged files on loopback under the configured `base`. Chromium checks the home, category, and article pages, image loading, saved headings and links to them, and a search result. The JSON run report records the outcome under `publish.verification`. A failed check blocks installation and preserves the previous site. Blocked and unchanged plans skip the browser run.

### Watch the inbox and center

```sh
node scripts/folio-local.mjs watch folio-local.json
```

The watcher waits for Markdown, image, and center changes to settle, then runs the same configured workflow. Approving a revision triggers another run so the verified site can publish. Each run emits one JSON line and updates the configured run report.

The watcher saves its last processed fingerprint in `folio-local.watch-state.json` beside the config. An unchanged restart stays quiet. Use Ctrl+C to stop after the current run. Restart to load config edits. To retry a blocked or failed run with the same inputs, invoke `run` directly.

### Generate a release notes draft

Save the source as `release-notes.json`. Use a semantic version, a plain-text summary, and at least one change. Related links are optional.

```json
{
  "version": "1.2.3",
  "summary": "This release adds local publish checks.",
  "changes": [
    "Check article links before publishing.",
    "Keep the previous site when a browser check fails."
  ],
  "relatedLinks": [
    {
      "title": "Publish a help center from Minimus Folio",
      "href": "/publish-a-help-center"
    }
  ]
}
```

```sh
node scripts/folio-local.mjs generate-release folio-local.json release-notes.json
```

The command writes `folio-release-1.2.3.md` into the configured inbox and reports its center article ID. The watcher stages it as a draft, or you can use `intake` to stage it on demand. Review and approve the revision through the existing queue.

Change the JSON to regenerate the same draft. Repeating the same input leaves the file untouched. Folio protects direct edits to the generated Markdown and reports competing center edits through the intake conflict check.

### Pilot automatic approval for the section pattern reference

Set `"patternReference": "report"` in the local workflow config and run `node scripts/folio-local.mjs run folio-local.json`. Folio stages a reference from the checked-in Writer gallery definitions. The `patternReference` report shows the source fingerprint and the exact revision the rule would approve. Writer keeps the entries as an editable list and the published page displays them as a table.

When you are ready to enable the pilot, set `"patternReference": "approve"`. Runs and the watcher approve only the exact generated reference at its configured path and category. Folio records the rule, source fingerprint, and revision in the center review file and its approval snapshot, and requires staged Chromium verification before installation. Edits in the inbox or Writer that differ from the generated revision appear in the review queue. An unpublished reference needs explicit approval before it can return to the site. The watcher picks up edits to the local pattern definitions.

## Build from source

Use Node.js 24+ and Corepack. Run these commands from the source folder.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build:demo
node dist-demo/serve.mjs
```

Open [Minimus Folio](http://127.0.0.1:4173/). Installing dependencies can require internet access.

### Checks and packaging

Verification uses `tar` to extract the portable archive. The full browser test also uses Chromium and a POSIX `unzip` command.

```sh
corepack pnpm exec playwright install chromium
corepack pnpm verify
corepack pnpm verify:preview
```

The preview check verifies the static package. The full check also follows every guide link, inspects review downloads, checks that the walkthrough makes zero external requests, and exercises editing, publishing, and searching the sample center. Set `DEMO_ROOT` to a path to the extracted demo when running `node --test verify.test.mjs` to check that copy.

From a clean Git commit, run `corepack pnpm package:demo` to create the archive, provenance, and checksums in `.artifacts/demo-package/`. Extract the archive in that directory and verify the checksums (`shasum -a 256 -c SHA256SUMS` on macOS, or `sha256sum -c SHA256SUMS` on Linux).

## Project structure

- `index.html`, `styles.css`, `brand-tokens.css`, `app.js` — Editor shell, Minimus Folio paper-and-teal styles, and application state.
- `ui/` — Drawers for sections, review, images, related links, comments, export, Storyblok, and My drafts.
- `writer-engine.js` — Tiptap/ProseMirror editor and document conversion.
- `guides.js` — Bundled sample guides, related-link catalog, asset metadata, and the baseline revision.
- `article-health.js`, `asset-health.js`, `article-health-link-authority.js` — Headings, links, images, preview freshness, and the six writing standards.
- `revision-compare.js`, `article-package.js`, `review-bundle.js`, `image-handoff.js`, `draft-portability.js` — Diffs, JSON packaging, HTML review reports, ZIP exports, Markdown, and import of JSON, Markdown, and Storyblok.
- `storyblok-plugin.js`, `draft-library.js`, `draft-summary.js`, `local-image-drop.js` — Storyblok conversion, the 50-draft library, save summaries, and local images.
- `related-link-finder.js`, `runtime-boundary.js`, `version.js` — Bundled link suggestions, the demo storage prefix, and the version read from `package.json`.
- `section-editor/` — Reusable section pattern definitions and validation. Patterns include Warning, Summary card, How-to section, Expandable steps, Expandable detail, Quick answer / key takeaways, FAQ group, and Navigation procedure.
- `center-library.js`, `center-folder.js` — Center article registry, folder open and save, and the publishable mark.
- `scripts/publish-center.mjs` — Writes the public directory from publishable center articles.
- `build.mjs`, `demo/`, `scripts/package-demo.mjs`, `verify.test.mjs` — Offline bundling, local demo server, sample center, allowlist checks, archive packaging, and end-to-end Playwright verification. `build.mjs` bundles `app.js`, so imported modules ship with that file. `publish-center.mjs` is copied beside the demo and is not part of that bundle. Static files copied into `dist-demo/` still have to match `demo/package-allowlist.json`.

## Contributing

Bug reports, ideas, and small fixes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, verification checks, and repository conventions, or join [GitHub Discussions](https://github.com/thegitpit/minimus-folio/discussions) for questions and larger ideas.

- [CHANGELOG.md](CHANGELOG.md) — release history
- [SECURITY.md](SECURITY.md) — reporting security issues privately
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — community guidelines

## License and branding

The Minimus Folio code is available under the [MIT License](LICENSE). The bundled dependencies and Atkinson Hyperlegible Next font keep their respective terms. See [third-party notices](NOTICES.txt) and the [Atkinson Hyperlegible Next font license](assets/atkinson-hyperlegible-next-OFL.txt). Review the notices when dependencies change.

You may redistribute the Minimus Folio name, logo, and wordmark as bundled with an unmodified copy of the portable demo. Use your own branding when you distribute a modified version or present a fork as a separate project.

See the [brand guide](docs/branding.md) for the wordmark, palette, product description, and screenshot recipe.
