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

The shared folder is not this repository, and the public directory is not the shared folder. Publish includes an article only when its review file sets `publishable` to true.

```sh
node scripts/publish-center.mjs --center center --out help-site
```

`--base` defaults to `/` and prefixes published links. Use `--base /minimus-folio/` when the site is hosted on a subpath. The public directory contains `index.html`, category pages, one folder per catalog path, copied images, and `search-index.js`. Published pages use `connect-src 'none'` and `script-src 'self'`.

A row that is not publishable is skipped. A catalog id that does not match the review file, a missing review file, or two rows that share a path are skipped and do not get a new id. A missing image sidecar still publishes the article and leaves that image out. Storyblok JSON and the source review files stay out of the public directory. From the portable demo folder, run `node publish-center.mjs --center <folder> --out <directory>`.

## Build from source

Use Node.js 24+ and Corepack. Run these commands from the source folder.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build:demo
node dist-demo/serve.mjs
```

Open [Minimus Folio](http://127.0.0.1:4173/). Installing dependencies can require internet access.

### Checks and packaging

The full browser test uses Chromium and a POSIX `unzip` command (available by default on macOS and most Linux distributions).

```sh
corepack pnpm exec playwright install chromium
corepack pnpm verify
corepack pnpm verify:preview
```

The preview check verifies the static package. The full check also follows every guide link, inspects review downloads, and checks that the walkthrough makes zero external requests. Set `DEMO_ROOT` to a path to the extracted demo when running `node --test verify.test.mjs` to check that copy.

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
- `build.mjs`, `demo/`, `scripts/package-demo.mjs`, `verify.test.mjs` — Offline bundling, local demo server, allowlist checks, archive packaging, and end-to-end Playwright verification. `build.mjs` bundles `app.js`, so imported modules ship with that file. `publish-center.mjs` is copied beside the demo and is not part of that bundle. Static files copied into `dist-demo/` still have to match `demo/package-allowlist.json`.

## Contributing

Bug reports, ideas, and small fixes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, verification checks, and repository conventions, or join [GitHub Discussions](https://github.com/thegitpit/minimus-folio/discussions) for questions and larger ideas.

- [CHANGELOG.md](CHANGELOG.md) — release history
- [SECURITY.md](SECURITY.md) — reporting security issues privately
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — community guidelines

## License and branding

The Minimus Folio code is available under the [MIT License](LICENSE). The bundled dependencies and Atkinson Hyperlegible Next font keep their respective terms. See [third-party notices](NOTICES.txt) and the [Atkinson Hyperlegible Next font license](assets/atkinson-hyperlegible-next-OFL.txt). Review the notices when dependencies change.

You may redistribute the Minimus Folio name, logo, and wordmark as bundled with an unmodified copy of the portable demo. Use your own branding when you distribute a modified version or present a fork as a separate project.

See the [brand guide](docs/branding.md) for the wordmark, palette, product description, and screenshot recipe.
