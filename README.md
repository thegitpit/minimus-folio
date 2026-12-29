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

**[Browse the Minimus Folio Help Center →](https://thegitpit.github.io/minimus-folio/help/)**

- **Browser-local & offline-first**: Zero backend, zero accounts, zero external network requests (`connect-src 'none'`). Drafts, comments, checkpoints, and the Storyblok mapping stay in this browser.
- **Article Health**: Checks headings, links, images, alt text, and preview freshness. Review also shows six writing standards: Answer first, Key takeaways, Question headings, Fewer richer blocks, Media earns space, and Clean handoff. Each one reads Met, Suggestion, or Did not run. Media earns space does not run when the draft has no image, and Clean handoff does not run when the draft has no link. A check that did not run is not labeled Needs a person. Suggestions stay advisory. The HTML review file, the ZIP image handoff, and the JSON download wait until Article Health is clear. A disabled download says why.
- **Revision Compare & checkpoints**: Inspect text, structure, and image changes against an earlier baseline, or save your own local checkpoint. **Show changes** offers five views and remembers the choice in this browser: Change list, Edits in place, Only the new words, Current beside updated, and Changes hidden.
- **Files you can carry**: Copy or download Markdown, download an HTML review report, or export JSON and a ZIP that includes available images. The HTML report and review JSON include comments and decision notes. From **Choose an article**, import Minimus Folio JSON, Tiptap JSON, Markdown, or Storyblok JSON. Importing review JSON restores those notes on the draft the file belongs to. Markdown does not include them. Files larger than 2 MB are refused. Review can also export Storyblok Richtext v2, or Blok JSON from a component mapping stored in this browser.
- **Shared help center**: Save articles to a center folder and publish a static site with categories, breadcrumbs, and ranked search. Preview the changes, approve revisions, and roll back to the previous build. [Publish a public directory](#publish-a-public-directory)
- **Publish from GitHub**: Push Markdown to a repository, read what changed in the run summary, and approve it in the browser. GitHub Actions checks the site and publishes it. [Publish from GitHub](#publish-from-github)
- **Local publishing workflow**: Stage Markdown and images from an inbox, review diffs, and let a watcher publish approved revisions after optional browser verification. Generate release-note drafts from JSON, check a local list of steps, defaults, and limits, or try automatic approval for the generated section pattern reference. [Run the workflow locally](#run-the-workflow-locally)

## Try the portable demo

1. Download the `minimus-folio-demo-*.tar.gz` archive from [**Releases**](https://github.com/thegitpit/minimus-folio/releases) on GitHub and extract it.
2. Use Node.js 24+ to start the demo from a terminal in the extracted folder.

   ```sh
   node serve.mjs
   ```

3. Open [Minimus Folio](http://127.0.0.1:4173/) and keep the terminal running. Pass `--port <number>` (for example, `node serve.mjs --port 8080`) if port `4173` is already in use.

The portable demo runs offline with Node.js 24+. The four-step path is tested in Chromium, Firefox, and WebKit. You can also [build the demo from source](#build-from-source).

## Try it with a sample draft

The editor opens **Create and save your first draft**. On your own computer, or with a center folder open, a new draft asks once who is starting it and saves that as a decision note titled **Started by**. The hosted demo does not ask. The steps at the top take about two minutes: correct the first sentence, see what changed, preview the article, and open a finished help center. Close them at any time. They stay closed until you reset that guide. Wait for **Saved in this browser** and reload to see your edit persist. If your own draft was the last thing you saved, Folio opens that draft next time. In **Review**, **Revision compare** stays empty until you change the draft or save a checkpoint. The starter guide also shows labeled sample comparison data, with its own origin rather than the time you opened the page. Download a review file after Article Health is clear.

![Revision compare in Edits in place shows the original and edited opening paragraph](docs/revision-compare.png)

**Choose an article** opens **My drafts** first. **New blank draft**, **New support draft**, and **Duplicate current** keep extra copies in this browser. A support draft starts with Issue, Environment, Resolution, and Cause. It can be marked publishable only when its confidence is Validated. **Lay out the details** starts a reference article. Article Health asks for a heading with facts under it, and it does not apply the task-article checks. An OpenAPI file in the inbox becomes reference drafts. The library keeps the 50 newest and names any older draft it removes. The open draft stays. **Import draft (.json, .md)** reads Minimus Folio JSON, Tiptap JSON, Markdown (`.md` or `.markdown`), or Storyblok JSON. Files larger than 2 MB are refused. A Minimus Folio JSON file can replace the starter or My drafts entry it was saved from, after you confirm. Comments and decision notes in that JSON come back with the draft. Markdown, Storyblok JSON, Tiptap JSON, and any other file open as a new draft in My drafts.

**Templates and starters** keeps a separate draft for each of these. Some are under **More starting points**. Once you edit a template, an article goal, or **Blank article**, it is also listed in **My drafts**:

- The guide you are reading, **Create and save your first draft**
- **How-to article**, plus five article goals: **Fix a problem**, **Explain an idea**, **Lay out the details**, **Get someone started**, and **Announce a change**
- **Blank article**
- **Use reusable sections and Preview**, which walks through adding a warning and checking the layout
- **Check Article Health and export a review bundle**, which explains findings, checkpoints, and downloads

Open the reusable sections guide, insert a **Warning** in Write, and switch to **Preview** to see the warning below the **Jump to** navigation.

![Desktop Preview shows a reusable warning and the Jump to navigation](docs/preview-surface.png)

In the Article Health guide, refresh Preview and choose **Review → Article health** to see the six writing standards and any editorial suggestions.

![Article Health shows all six writing standards and a suggestion to add key takeaways](docs/article-health.png)

Follow guide links in Preview. In Write, clicking a link edits it. Drafts are saved per browser profile, address, and port. If the same draft is edited in two tabs, both versions are kept: the later one becomes a separate draft in **My drafts**, with "(edited in another tab)" in the title. **Reset current draft** discards the open draft's edits and checkpoint, so copy any text you want to keep before resetting or clearing browser data. If browser storage is full, Folio says so and keeps the unsaved edits in the open tab, also after a reload. Closing the tab loses them, so download a copy first. An HTML review report cannot restore a draft. Review JSON and Markdown can be imported again from **Choose an article**.

The HTML review report summarizes changes, names each section kind, including sections that did not change, and shows comments and decision notes. The ZIP also includes draft data as JSON and available images. Export options can copy or download Markdown. Importing that Markdown restores the section patterns along with the text, and leaves the notes out. **Storyblok export** writes Richtext v2, or Blok JSON from the mapping stored in this browser. Importing the review JSON restores comments and decision notes on the draft the file belongs to. A download is how a draft leaves the browser.

## Publish a public directory

### Try the Minimus Folio Help Center

The sample center has five guides on drafting, publishing, approving, automating, and rolling back, plus a Writer toolbar screenshot and an unpublished draft for practicing editorial review. The download and builds from this checkout include all five guides. [Sample center catalog](demo/sample-center/catalog.json)

1. From the portable demo folder, copy `sample-center` to `my-center`. From a source checkout, use `demo/sample-center` as the folder to copy.
2. Open the copy through **Choose an article → Open center folder**. Open **Publish a help center from Minimus Folio**, edit the opening paragraph, then choose **Save center article**. For read-only folders, follow the download prompt to place the replacement files.
3. Publish the copy. From the portable demo, run the command below. From a source checkout, use `node scripts/publish-center.mjs` with the same arguments.

   ```sh
   node publish-center.mjs --center my-center --out folio-help-site
   ```

4. Serve `folio-help-site` with a static web server. If Python 3 is installed, the command below serves it at `http://127.0.0.1:4174/`. Search for **How do I check for broken links?** With the expanded sample from this checkout, also try **How do I roll back a publish?**

   ```sh
   python3 -m http.server 4174 --bind 127.0.0.1 --directory folio-help-site
   ```

### Publish your own center

Start with a copy of the sample or a folder containing a `catalog.json` with `{"version":1,"articles":[]}`. The catalog records each article's ID, path, category, and update time. Article review files live in `articles/<id>.json`, and image bytes live in `images/<sha256>`.

Open the folder from **Choose an article**. For a draft in **My drafts**, use **Add to center** with a writable folder and provide a unique ID, public path, and category. Use **Save center article** to write an existing article back. Choosing an article again reads its file from the folder, and asks first if this browser has edits that are not in the folder. Tabs in the same browser profile and site take turns saving. Separate profiles and devices write independently. If Folio detects a changed folder copy, keep the browser copy to replace it or load the folder copy to discard unsaved browser edits.

If write access is unavailable, use **Open center folder read-only**, or **Open center folder** when the browser only offers a read-only chooser. Use **Check review file** to compare the latest review file before downloading, and **Check catalog file** if you also want an updated catalog download. Choose **Save center article** and place the files where the prompt specifies. Check for intervening edits before replacing files by hand.

For each article you want to publish, select **Publishable for the public site** in **Review**, then save it to the center. **Ready for review** records editorial readiness. The publishable mark controls eligibility for the public site. A support article is still left out while its confidence is work in progress. Pass the center folder as `--center` and a separate directory as `--out`.

```sh
node scripts/publish-center.mjs --center center --out help-site
```

`--base` defaults to `/` and prefixes published links. Use `--base /minimus-folio/` when the site is hosted on a subpath. If that base repeats the start of an article path, such as `--base /help/` with a path of `/help/save-and-export`, the page stays at `/help/save-and-export` and its file is `save-and-export/index.html` in the public directory. Serve the public directory at the base, so that its `index.html` opens at `/help/`. Folio does not publish when an article would take the address of the home page or of another article. The public directory contains `index.html`, category pages, one folder per article, a page for each [old address](#move-an-article), `404.html`, copied images, `search-index.js`, `articles.json`, `sitemap.xml`, and `robots.txt`. `articles.json` lists the published articles with title, HTML body, public URL, updated time, and `draft: false`. Drafts stay out of it. `sitemap.xml` lists the home page, each category, and each published article. An article row uses that article's published updated time as `lastmod`. A category row uses the latest updated time among the published articles in that category. The home row uses the latest updated time among all published articles. When that time is missing or is not a date, the row has no `lastmod`. Set `locale` on `catalog.json`, such as `"en"`, when the list and the HTML language should name a language. An optional `description` is the home page summary. Each article page uses its opening paragraph, and a category page uses its category description. Pages also get a canonical link and local `og:title` and `og:description` tags. Folio does not know the public host, so those links are the publish path. Page links, images, the logo, and the search script all start with the base, so they work whether or not the host adds a slash to the end of page addresses. Published pages use `connect-src 'none'` and `script-src 'self'`. There is no Open Graph image and no analytics or chat script.

Readers can enter keywords or a question. Search ranks published articles by how many query words they match and gives titles and headings more weight than body text. When no article matches every search term, partial matches can still appear. Results show the article title, category, and a short excerpt. Search runs in the browser using the index generated at publish time.

Set an optional `title` in `catalog.json` to name the published center. The default title is **Help Center**.

Use optional `categoryDescriptions` to give readers a short description of each category on the home page and category pages. Use `helpUrl` to show a **Get help** link in the site header. It accepts an HTTP, HTTPS, mailto, or root-relative URL. Use `siteLinks` to add other links beside it, such as your main site. It is a list of `{ "label": "...", "url": "..." }` entries and accepts the same kinds of URL. Folio prefixes root-relative links with the configured publishing base. Published articles and category pages include breadcrumbs.

An optional `theme.json` beside `catalog.json` sets the page frame. `background`, `text`, and `link` are six-digit hex colors. `font` is `serif` or `sans`. `layout` is `stack`, `sidebar`, or `preview`. Stack is the single column. Sidebar places the category links beside the article on a wide screen, and stacks them above the article on a narrow one. Preview shows the article, the related-articles section, and a figure labeled Screenshot. When a center folder is open, the image gallery lists the images in that folder, with the alt text stored on an article. Review lists each publishable article whose approval is missing or stale. The row says words, picture, or both. Review also lists an approved article whose picture the capture command has not checked for more than a year. Not relevant hides that row until the picture is captured again. A missing image says picture missing. Choosing a row opens that article and compares it with the last approved revision. A picture-only change does not read as a rewritten paragraph. The sample guide keeps its own comparison. Not relevant hides that row until the inbox file or release sentence changes, or the row is restored. It also returns when a release adds another change to the article. Publish keeps the previous page until that revision is approved. A file you choose is written into `images/` by its hash. A screenshot slot in `images/slots.json` can point that figure at an image already stored by hash in `images/`. The slot names the article and the step or screenshot field, plus the alt text. A missing image leaves the figure empty. Writing or replacing those image bytes does not approve the revision. From a source checkout, `node scripts/capture-screenshot.mjs --center center --recipe screenshot.json` can fill one slot from a local page. The recipe names the article, either a step or the screenshot field, the alt text, and `page`. `page` is an HTML file in the recipe's folder or the center folder, or an `http://127.0.0.1` or `http://localhost` address. A recipe can also list `slots`, each with those same fields, and the command captures each one. A slot that fails is named in the report, and the other slots are still written. A password on the file, or on any slot, stops the command before it writes. The command opens each page in Chromium at 1440×960 and scale 1, with en-US, UTC, light colors, reduced motion, no caret, and animations stopped, and writes a PNG under `images/` by hash. When no pixel moved by more than 32 in any color channel from the slot's current picture, the slot keeps that picture and the approval stays current. The report says `new`, `changed`, or `unchanged` and counts the changed pixels. Each capture records the date in the slot as `checked`. That date is not part of the approved revision. The slot keeps the same article and step or field. The approved revision stays as it was, so publish keeps the previous picture until someone approves. The recipe cannot carry an account or a password, and the editor does not gain a capture button. `demo/sample-center/screenshots.json` is a two-slot example. That section lists the related articles the article names. When none are named, the heading is still there and the list is empty. `logo` is empty, or the hash of a PNG, JPEG, GIF, or WebP file already in `images/`. Theme format 2 can also set `brand.showName`, `brand.darkLogo`, and `brand.icon`. The public page stays light and uses the primary logo. A valid favicon is published as a local PNG icon on every generated reader page. A missing or broken icon is left out and reported. A missing theme file keeps the cream page, Georgia type, and the stack. A color that is not hex, a font or layout that is not one of those words, or any other key is left out. Raw CSS is left out. The article HTML does not change.

From **Choose an article**, open the center folder and use **Published page** to edit that file, including the layout. **Save theme** writes `theme.json`. A read-only folder downloads the file instead. Choose **Preview** in that layout menu and save, then open **Preview** to see the preview layout in Writer. Republish to see it on the public page.

**Site Design** opens from **Published page** after a center folder is open. Choose a verified image already in the center, change the v1 colors and layout, and preview the home, category, and article pages at desktop, tablet, and phone widths. The preview uses that page width. On a narrow screen, switch between **Settings** and **Preview** to reach the colors, logo, and design actions. Preview links and search stay visible and do not navigate. **Save draft** keeps the design in this browser only. Drafts saved in different tabs stay separate and can each be opened or exported. **Review design** lists the changed fields and the destination. **Apply to this center** writes the reviewed `theme.json` only after the current file still matches the bytes that were shown, and it keeps a recoverable copy of the previous file. A review with no changes writes nothing. If a save would leave out other settings, review lists them and asks you to accept that. **Save theme** on Published page opens that same review. If the file changed, Folio leaves the current file in place and keeps the draft available to export or to review against the current file. **Recover previous design** restores the backup shown in that tab only when the current file is still the result of that change. While a change is being written, the design controls are unavailable. Leaving Site Design before the write starts cancels it. Once the write starts, Site Design stays open until it shows the result. Pause a watcher or any other writer before applying, because Folio cannot stop another program from writing to the same folder. If the browser cannot coordinate writes across tabs, Site Design keeps private drafts and downloads and does not write to the folder. Drafts and backups saved by earlier review builds of Site Design stay in browser storage but are not shown. Folio keeps every draft revision and backup record until the browser's site data is cleared. **Download theme.json** saves a compatible file. A newer or damaged `theme.json` downloads as the original file. Publish stays blocked while that file is unsupported, damaged, or unreadable, and the previous site stays in place.

**Choose logo from device** in Site Design takes a PNG, JPEG, or still WebP image up to 1 MiB, 2048 pixels on a side, and 4,000,000 pixels. The same limits apply to a dark logo. A favicon must be a square PNG. Folio checks the file structure, decodes the image in the browser, and saves a new PNG without the original file name or metadata. Each image stays in this browser while you preview and save drafts. **Dark sample** in the preview shows the dark logo when that image can be used, and otherwise the primary logo. The public page stays light. **Apply to this center** adds each missing PNG to `images/` under its hash and then writes `theme.json`. Choosing a dark logo or favicon on a format 1 center is an advanced edit and uses the same format 2 review as hiding the site name. If `theme.json` cannot be written afterward, the new images stay in `images/` and Site Design names them. If `theme.json` already names an image whose file is missing, choose the same image again and apply to add only that file. Adding the image alone can bring it back on the next publish. Site Design rereads each selected file from the folder when it opens, reloads, reviews, applies, or recovers. Restoring an earlier design changes only `theme.json`. A watcher may run as soon as an image appears, and the GitHub Action can commit files in the center folder, so pause both while you apply. A multi-file change is not atomic. While a chosen image is being prepared, saving, reviewing, and downloading wait. Downloading checks each selected image first and stops if one cannot be used. **Download design files** saves a ZIP with `theme.json`, each selected image once, a list of digests, and steps to copy the images first. **Choose logo in Site Design** on Published page opens the same controls. A Published page color edit keeps the dark logo and favicon already in `theme.json`.

The publisher checks that a logo is a readable PNG, JPEG, WebP, or GIF. It inflates PNG pixel data and checks its rows, and checks the structure of the other formats. A favicon must also be a square PNG. Only a browser decodes the pixels, in Site Design and in staged site verification. A missing or unusable logo is left out, the site name is shown alone, and the publish report includes `theme.logoWarning`. A missing or unusable dark logo or icon is left out and reported as `theme.darkLogoWarning` or `theme.iconWarning`. A dark logo uses the same new-image limits as a primary logo. A favicon must be a square PNG within those limits. Staged verification checks the published icon and the alternate file even though the public page stays light. An existing GIF logo keeps working, but GIF cannot be chosen as a new logo.

Use a fresh output directory when upgrading from Folio 1.0. Folio builds and verifies the site beside the output before installing it. Keep the generated `.folio-publish-manifest` so later publishes can verify and replace the site. Folio refuses to replace an output with local edits or extra files, and names the first one it finds. It keeps `CNAME`, `.nojekyll`, and `.git` in place, so the output can be a GitHub Pages checkout. It ignores `.DS_Store`.

A publish stops when it would remove three or more articles and more than half of the site, which usually means a folder is missing. Add `--allow-removals` when you mean it.

The report lists published articles, skipped rows, omitted images, and link warnings. Rows with missing review files, mismatched IDs, or duplicate paths may be skipped. A missing image sidecar leaves that image out. The source review files and Storyblok exports remain outside the public directory.

Check `linkWarnings` for missing or unpublished pages and missing headings. Each warning identifies the source, link text, and destination. Folio preserves Writer's heading anchors and checks links within the published site.

### Move an article

When an article gets a new address, its old address leads to the new one. That works for a renamed inbox file and for a changed `path` in `catalog.json`. Folio finds the old addresses in the approvals it keeps, so they also work in a new output directory. An article published without an approval keeps them in the published site.

- Every old address goes straight to the page, and a link to a heading still reaches it. The old address is left out of search, the sitemap, and `articles.json`.
- Links to the old address in other articles keep working, and are not link warnings.
- When another article takes an old address, readers get that article.
- When an article is taken down, its old addresses go with it.

These are small pages, because a static host cannot answer with a redirect. A search engine can take longer to follow them.

To choose the addresses yourself, list them as `movedFrom` on the article's row in `catalog.json`. That list replaces what Folio found. Use it to keep links from another help center working, or set it to `[]` to drop them all.

```json
{ "id": "share", "path": "/guides/share", "category": "Guides", "movedFrom": ["/hc/en-us/articles/42-share"] }
```

`404.html` has the search and the categories. GitHub Pages and most static hosts show it for an address that does not exist, when it is at the top of the site.

### Roll back a publish

After replacing a published site, Folio keeps one intact prior build beside the output in `.<output-name>.folio-previous`. Serve the public output directory so the retained build stays outside the served site. First publishes and unchanged runs leave the retained build as it was. Each approval can go out as its own publish, so rollback takes back only the latest one.

```sh
node scripts/publish-center.mjs --rollback --out help-site
```

From the portable demo, use `node publish-center.mjs --rollback --out help-site`. For a configured local workflow, use `node scripts/folio-local.mjs rollback folio-local.json`.

Folio checks both sites against their publish manifests, then swaps them. The report lists changed articles and files. Run rollback again to switch back. The restored build keeps its original links and publishing base. Center articles and approvals stay as they were, so a later publish can install the currently approved revisions again. A watcher with an unchanged input checkpoint leaves the restored site in place.

If an interrupted replacement leaves the output missing, stop the publisher and look for `previous` inside the sibling `.<output-name>.folio-publish-lock`. Move it back to the output path. If that lock also holds `retired` and `.<output-name>.folio-previous` is missing, move `retired` to that path to restore the earlier retained build. Remove the lock directory once it is empty. If any destination already exists, keep the builds and inspect their manifests before moving anything.

### Check and approve a publish

Run the same publish plan in read-only mode with `--check`.

```sh
node scripts/publish-center.mjs --center center --out help-site --check
```

`changes` lists added, updated, and removed articles and files. An output built before article summaries were added reports a `files-only` baseline until the next publish. `blockers` lists conditions that prevent installing the plan. A check returns the report for inspection. A blocked publish prints the report and exits with status 1.

Approve the saved center article, or supply `--revision <revision-id>` to require the exact revision you reviewed. The first 12 characters of the ID are enough.

```sh
node scripts/publish-center.mjs --center center --approve inbox-getting-started
```

Approval covers the public article's title, document, image references, path, category, and the related articles it names. Editing that revision makes approval stale. Review notes and save times are outside the public revision fingerprint.

An article that needs a person holds back only its own page. Readers keep the last approved copy, and the other articles are published. `held` lists each one with a `reason`. `page` is `kept` when readers still have the approved copy, or `left out` when the article is new.

Use `--require-approval` to also hold articles that have only an older **Publishable for the public site** mark.

The whole site still stops, and `blockers` says why, when Folio has no approved copy to show in place of a public page. That happens when the approval was saved before Folio kept copies in `.folio-approved/`, or when a page was published without an approval and `--require-approval` was added later. Approve the article to continue. With `--require-approval`, a new article also stops the first publish to an empty output, because Folio cannot tell a new article from a missing page.

### Publish from GitHub

Keep the articles in a GitHub repository and let GitHub Actions publish them. No computer has to stay on, and no one needs a terminal. This uses your GitHub account and GitHub's servers. The editor and the local workflow still need neither.

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**. On a free plan, Pages needs a public repository.
2. Add the workflow file below as `.github/workflows/help-center.yml`. Change `main` under `branches` if your default branch has another name.
3. Add Markdown files to an `inbox` folder and push. The first run creates `folio-local.json` and the center when they are missing.
4. Open the run in **Actions**. Its summary shows every article waiting for approval, with an approval line under each one.
5. Read the change, choose **Run workflow** on the **Help center** page, and paste the lines you approve.

```yaml
name: Help center

on:
  push:
    branches: ["main"]
    paths:
      - "inbox/**"
      - "center/**"
      - "folio-local.json"
      - "app-workflow.json"
      - ".github/workflows/help-center.yml"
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
      url: ${{ steps.deploy.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.ref_name }}
      - id: folio
        uses: thegitpit/minimus-folio@main
        with:
          config: "folio-local.json"
          pages: true
          approve: ${{ inputs.approve }}
          allow-removals: ${{ inputs.allow-removals }}
      - uses: actions/upload-pages-artifact@v5
        with:
          path: ${{ steps.folio.outputs.site }}
      - id: deploy
        uses: actions/deploy-pages@v5
```

From a source checkout, `node scripts/folio-local.mjs init my-help --title "Acme Help"` writes the config, an empty center, a first article, and the workflow file. It keeps any file that is already there. Inside another repository it puts the workflow file at the top and points it at your folder.

`minimus-folio@main` follows every change to Folio. To choose when an update arrives, use a commit ID or a release tag, starting with `v1.2.0`. `init` writes the commit ID of your copy. Update or pause an older writer before restarting it. A paused incompatible writer needs that upgrade before it resumes.

Each run does the same work as [`run`](#run-the-workflow-locally), with the same settings.

- Drafts and approvals are saved to your default branch, so anyone who can read the repository can read them. The commit for an approval names the person who ran the workflow. If the branch is protected, allow GitHub Actions to push to it.
- The published site is kept on a `folio-site` branch. Folio compares each run with it, and its history has every site you published.
- Anyone who can run workflows in the repository can approve. An approval line names one revision. If the article changes after you read it, the line is refused.
- While articles are waiting or a problem needs a person, Folio keeps one issue open in the repository. GitHub can email the people who watch it. Folio adds a comment only for something new, and closes the issue when nothing is waiting. If you close it yourself, it stays closed until something new is waiting. Set `open-issue: false` under `with` to turn this off.
- Each run also reports [facts and pictures that went out of date](#what-each-run-checks), in the summary and in that issue. The workflow runs once a week for this, because a picture gets old when nobody pushes. In a public repository, GitHub turns that timer off after 60 days without activity. Turn it on again on the **Help center** page in **Actions**. A push still runs the workflow.
- When a run is blocked or fails, the last site stays up. GitHub can email the person who started the run.
- When most of the articles would be removed, the run is blocked. Choose **Run workflow** and select the removal option if that is what you want.
- `pages: true` uses the address in your Pages settings, and says what to change when Pages is off. A `base` in the config replaces the address.
- Set `"verifySite": true` to check the site in Chromium before it is published. The run then downloads the browser and takes longer.

To use another host, remove the `environment` block, the `upload-pages-artifact` and `deploy-pages` steps, and the `pages: true` line. Set `base` in the config if the site is not at the top of its address. Then deploy `${{ steps.folio.outputs.site }}` or the `folio-site` branch.

#### Let a merged pull request approve an article

Every change needs its own approval by default. If you already review changes in pull requests, set `"approveMergedChanges": true` in `folio-local.json`. Merging a pull request into the default branch then approves the articles it changed, and they are published by the same run. A new article is published too, so finish it before you merge.

Folio approves only what the pull request showed. The article waits, and the run summary says why, in these cases.

- Any change to its text since the last approval was pushed directly, or another change to it is still waiting.
- It shows a picture that was last changed outside a merged pull request.
- Its file was moved or renamed, because GitHub shows that without the text. A published article is the exception: when its own file is renamed, the rest of its text is already approved, so merging approves the new address too.
- The file is a Word document or a ZIP.
- The article was edited in the center.
- Its text changed more than 30 times since the last approval.

Folio checks that the pull request was merged, not that someone else reviewed it. To require a review, protect the default branch in GitHub. Only the GitHub Action uses this setting. `run` and `watch` on a computer still wait for an approval. The approval is saved with the pull request number and the person who merged it.

This needs `v1.3.0` or later of the action. Earlier versions ignore the setting. The workflow also needs the `pull-requests: read` permission, which the file above has.

### Run the workflow locally

Run the workflow commands from the source checkout with Node.js 24+ and [the dependencies installed](#build-from-source). The portable archive includes the standalone publisher. The intake, review queue, watcher, and generators run from the source checkout.

Use a folder with a Folio `catalog.json`, such as a copy of the sample center or a new catalog with `{"version":1,"articles":[]}`. Create an inbox beside it and put Markdown in that folder, including subfolders, such as `getting-started.md` or `setup/index.md`. A saved Zendesk article (`.html` with an article body), a Word file (`.docx`), a solved ticket (`.txt` with Issue and Resolution headings), a Confluence HTML export (`.zip`), an OpenAPI file named `openapi.yaml` or `openapi.json`, a Zendesk article backup named `articles.json`, or a `CHANGELOG.md` can sit in that inbox too. A changelog splits into one draft per `##` heading. OpenAPI becomes one reference draft per operation. A Zendesk backup skips articles marked draft. A title in YAML front matter is kept, along with `profile`, `category`, `job`, and `related`. `category` is the catalog category for that file, so one config category is not applied to every draft. `profile` may be `product`, `how-to`, `reference`, `support`, `lesson`, `faq`, `limits`, `troubleshooting`, or `explanation`. `explanation` is stored as the reference profile, which keeps the task checks off. `tutorial` is kept as the lesson job. An unknown profile stays a product article and does not add a job. The catalog row records the job when the file names one: lesson, how-to, reference, explanation, faq, limits, or troubleshooting. A solved ticket stays a support article with the troubleshooting job. `related` names other articles in this center, one catalog path or center id per line. The published page links to those articles, using each target's title. A missing target and an unpublished target stay in `linkWarnings`. `index.md` and `README.md` inside a folder take that folder's path. Hidden folders and `node_modules` are skipped. Use standalone Markdown image lines for PNG, JPEG, GIF, or WebP files. The image path is relative to the file and must stay inside the inbox. A picture addressed with http or https is left out. Intake lists each one in `skippedImages`, with the filename to drop. Save a PNG, JPEG, GIF, or WebP copy under that name in the inbox and run intake again. Folio stores the file by hash and puts it on the article. Folio does not download the remote picture. `review --short` lists the same pictures.

```yaml
---
title: "Cash and accrual"
related:
  - /help/forecast/modes/cash-mode
  - inbox-forecast-modes-which-mode-to-open
---
```

Intake stores that list on the center article. One name on the `related` line is enough when there is only one. Publish adds a Related articles list. Each link uses the target article's title and public path. The same list can be set on the center article JSON as `related`.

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

Paths are relative to the config file. Keep the inbox, center, output, and report separate from each other and from Folio's retained and recovery directories. The center and inbox must exist before the first run.

| Setting | Default when omitted | What it controls |
| --- | --- | --- |
| `center`, `inbox`, `out` | Required | Source center, Markdown inputs, and public output directory |
| `report` | `folio-run-report.json` | JSON report written by `intake`, `run`, and the watcher |
| `category`, `pathPrefix` | `Guides`, `/guides` | Placement for imported drafts that do not name a category |
| `base` | `/` | Published URL prefix |
| `requireApproval` | `true` | Holds each eligible article until it is approved, including guides in a sample-center copy |
| `blockOnWarnings` | `false` | Holds a changed article that has a link warning or a missing image. Stops the publish when the page did not change, such as when another article it links to was removed |
| `verifySite` | `false` | Runs Chromium checks before installing a changed site |
| `approveMergedChanges` | `false` | Lets a merged pull request approve the articles it changed. Only the [GitHub Action](#let-a-merged-pull-request-approve-an-article) uses it |
| `facts` | `app-workflow.json` beside the config, when it is there | The [list of facts](#check-the-app-workflow) each run compares with the public pages. Use `false` to leave it out |
| `patternReference` | Disabled | Use `report` to inspect the rule or `approve` to enable it and require browser verification |

Stage the inbox and open the review queue.

```sh
node scripts/folio-local.mjs intake folio-local.json
node scripts/folio-local.mjs review folio-local.json --short
node scripts/folio-local.mjs review folio-local.json inbox-getting-started --short
```

`--short` prints plain text to read before you approve. For an article that was approved before, it lists only what changed. A new article is named in the list, and opening it by ID shows all of its text.

```text
Getting started
inbox-getting-started
Changed since it was approved.

- A share link stops working after 6 hours.
+ A share link stops working after 4 hours.

Approve: node scripts/folio-local.mjs approve folio-local.json inbox-getting-started --revision 7e890bdf43e3
```

A line that starts with `-` leaves the article and a line that starts with `+` is new. `~` marks text that stays the same while its layout or settings change. The short review covers everything the approval covers: title, address, category, related articles, pictures, tables, code, link destinations, and block settings. The approval command appears under the text it approves.

Leave out `--short` for the full JSON report. The read-only queue lists drafts, missing or stale approvals, inbox conflicts, held articles, and publish blockers. Select an article by ID to see its diff, its complete proposed revision, and the revision ID in `selected.revision`. Folio stores the approved article snapshot in the center's `.folio-approved/` directory. For older approvals without a snapshot, the queue shows the current article and reports that the earlier diff is unavailable.

Pass the revision ID you reviewed, or at least its first 12 characters, then run the workflow. If the article changed in the meantime, Folio refuses the approval. Review the new revision first.

```sh
node scripts/folio-local.mjs approve folio-local.json inbox-getting-started --revision "REVISION_ID_FROM_DIFF"
node scripts/folio-local.mjs run folio-local.json
```

Intake gives each Markdown file a stable center ID from its path inside the inbox and stores referenced images by hash. A section marker and a local image stay on that center article. Open the center folder in Writer and choose the article labeled Inbox. A file at the top of the inbox keeps an ID from its filename, such as `inbox-getting-started`. A renamed or moved file keeps the article it made, when at least 70% of its text is the same. The article keeps its ID and its approval history, and the new address needs an approval. Until then readers have the old page. A file with a different text becomes a new article, and the page of the old file stays public. The report lists it in `intake.missing`. To take that page down, remove its row from `catalog.json`. Repeated inputs reuse the existing draft and image files. A changed inbox file that would overwrite a separate center edit is reported as a conflict. The center article stays as it is, and the other articles are still written and published. When both copies say the same thing, the conflict clears itself.

To settle a conflict, compare the two copies, then keep one.

```sh
node scripts/folio-local.mjs reconcile folio-local.json inbox-getting-started
node scripts/folio-local.mjs reconcile folio-local.json inbox-getting-started --use inbox
```

`--use inbox` replaces the center copy, and the result needs approval. `--use center` leaves the center copy as it is. The next change to that inbox file is a conflict again, so the center edit is not lost.

`run` stages the inbox, checks the resulting plan, and installs it. New imports start as drafts. The JSON report records intake outcomes and the publish plan.

| Status | Meaning | Exit status |
| --- | --- | --- |
| `complete` | The site matches the approved articles | 0 |
| `needs-attention` | The site is up to date except for articles in `publish.held` or files in `intake.issues` | 0 |
| `blocked` | Nothing was installed. `publish.blockers` says why | 1 |
| `failed` | The run stopped. `error` says why | 1 |

`intake` uses `blocked` when a file could not be read in or is in conflict.

`.folio-local-lock` in the center names the process that is using it. If that process is gone, the next command clears the lock. Folio does not clear a lock made on another computer or by version 1.1.0 or earlier. Remove it after confirming that no Folio command is running.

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

The watcher waits for changes to settle, then runs the same configured workflow. It watches every file that intake reads, including subfolders, and every center file that publish reads, including `theme.json` and `images/slots.json`. Approving a revision triggers another run so the verified site can publish. Each run emits one JSON line and updates the configured run report.

The watcher saves its last processed fingerprint in `folio-local.watch-state.json` beside the config. An unchanged restart stays quiet. Use Ctrl+C to stop after the current run. Restart to load config edits.

A blocked or failed run is tried again after one minute, then less often, up to every 30 minutes. It is also tried when the watcher restarts. A retry that ends the same way does not print another report. The watcher writes a message to standard error when it clears a lock from a process that is gone, waits more than five seconds for a lock, or cannot reach a folder.

To restore a previous build, use `node scripts/folio-local.mjs rollback folio-local.json`. A later input change can trigger a publish of the approved center again. [Roll back a publish](#roll-back-a-publish)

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
  ],
  "updates": [
    {
      "id": "folio-publish-a-help-center",
      "change": "Publish now keeps the previous site when a check fails."
    }
  ],
  "articles": [
    {
      "title": "Check a link before publish",
      "profile": "reference",
      "summary": "A link check runs before the site is replaced."
    }
  ],
  "facts": [
    {
      "id": "revenue-rule",
      "change": "Subscription revenue is recognized when the invoice is recorded.",
      "articles": ["inbox-files-save-and-export", "inbox-forecast-add-subscription-revenue"]
    }
  ]
}
```

```sh
node scripts/folio-local.mjs generate-release folio-local.json release-notes.json
```

The command writes `release-notes-1.2.3.md` into the configured inbox and reports its center article ID. The article title is "Release notes for 1.2.3". A `folio-release-1.2.3.md` file from an earlier version of Folio keeps its name, so its public address stays the same. When the release did not create a note and did not only name facts, the watcher stages that file as a draft, or you can use `intake` to stage it on demand. If `articles` already created the note, intake leaves the generated Markdown in the inbox and does not add another center article. A facts-only release still writes the Markdown. Intake does not add that file as a center article, including the Markdown written before a refused follow-up. Review and approve the revision through the existing queue. `updates` adds a "What changed in 1.2.3" section to an article already in the center, and leaves the rest of that article in place. The new section stays off the public site until that revision is approved. `articles` creates an unpublished draft. `profile` may be `product`, `how-to`, `reference`, or `support`. `facts` names one change that belongs on every listed article. The list needs at least two articles. A later release of the same fact has to name every article that already carries it, so one page cannot be updated while another stays on the old text. A later run with the same JSON leaves those files untouched. An edit to the generated section or the new draft has to be reconciled before the command will write it again.

After editing the JSON, rerun `generate-release` to update the same Markdown draft. The watcher picks up changes to the generated Markdown in the inbox. Repeating the same input leaves the file untouched. Folio protects direct edits to the generated Markdown and reports competing center edits through the intake conflict check.

A release can name the same article more than once when each change has its own fact id, either in `facts` or as `fact` on an update. The article then gets one "What changed" section with a paragraph for each change.

### What each run checks

`run`, the watcher, and the GitHub Action look for two things that go wrong while nobody edits an article. Neither one stops the site from being published.

- **A fact that changed.** When there is an [`app-workflow.json`](#check-the-app-workflow) beside the config, each public page is compared with it. A page that states something else is a problem. A page whose fix is waiting for approval is listed with the approvals instead.
- **A picture that got old.** An approved picture from a [screenshot recipe](#publish-your-own-center) that no capture has checked for more than a year is a problem. Capture it again, or choose **Not relevant** in Writer. Other pictures have no date, so they are not checked.

The report has the results under `checks`, and its `status` is `needs-attention` while there is something to fix. `review --short` lists the same problems. The watcher runs again on the day a picture gets old. A fact list that cannot be read is reported too.

This needs `v1.3.0` or later. In earlier versions, only the commands below make these checks.

### Check the app workflow

Save `app-workflow.json` as the list of what the app does. Folio reads that file and the center. Each entry is a step, a default, or a limit, plus the article ids that state it. The statement is one sentence of at least 20 characters, ending in `.`, `?`, or `!`.

```json
{
  "version": 1,
  "entries": [
    {
      "id": "horizon",
      "kind": "limit",
      "statement": "A forecast horizon is at most 120 months.",
      "articles": ["inbox-limits-what-money-leaves-out", "inbox-forecast-question-limits"]
    }
  ]
}
```

`id` uses the same shape as a release fact id. `kind` is `step`, `default`, or `limit`. `articles` names one or more center article ids. The same article id can appear on more than one entry. A statement is unique in the file. Screenshots, analytics, and host setup stay out of the file, and any other key is refused.

```sh
node scripts/folio-local.mjs check-workflow folio-local.json app-workflow.json
```

The check is read-only. It reads the saved articles, including drafts, so it can pass before readers see a change. Use [`status`](#check-what-readers-see) for the public site. The complete statement must appear in the title or within a single passage. Spacing and inline formatting can differ. A title and a paragraph, or two separate paragraphs, cannot supply halves of one statement. When that sentence changes, the report names each listed article that does not contain the new sentence, and any listed id the catalog does not have. The JSON report uses `status: "complete"` when every listed article states the current fact. A stale article sets `status` to `stale` and the command exits with status 1.

An article is also stale while an earlier version of the sentence remains, even when it states the current one. The report quotes that sentence. `earlier` is a sentence Folio knows it should replace. `similar` is a sentence that repeats at least 80% of the words in the same order, so it may be out of date. When both sentences are true, list the other one as its own entry. A sentence that was fully reworded is not found this way, so name it in `replaces`.

```sh
node scripts/folio-local.mjs draft-workflow folio-local.json app-workflow.json --version 1.6.0
```

`draft-workflow` writes an unapproved release draft for each stale sentence. The new sentence takes the place of the earlier one, and bold text and links around the changed words stay. If the statement appears only across separate passages, Folio stops before writing the batch. In Writer, put the complete sentence in a single passage, then run the check again.

The first time a sentence changes, add the earlier one to the entry:

```json
{
  "id": "horizon",
  "kind": "limit",
  "statement": "A forecast horizon is at most 60 months.",
  "replaces": ["A forecast horizon is at most 120 months."],
  "articles": ["inbox-limits-what-money-leaves-out", "inbox-forecast-question-limits"]
}
```

Folio records each sentence it drafts in the article's review file, so later changes to that fact do not need `replaces`. If an article has a similar sentence that `replaces` does not name, the command quotes it and stops before it writes. A sentence inside a section pattern or alt text is quoted too, and a person edits it in Writer. An article with no earlier sentence gets a new "What changed" section.

One release can change several facts on the same article. Each one is replaced in place where the article has the earlier sentence. The rest share one "What changed" section, with a paragraph for each fact. A fact that changes later in the same release moves only its own paragraph. A change marked Not relevant stays out of later releases too, until its sentence changes or the row is restored.

A fact with two or more articles uses a shared release fact. A fact with one article uses `updates`. The change stays off the public site until that revision is approved. A missing catalog id stops the command and names the article. An edited release section still has to be reconciled before the command will write it again. Review shows the fact id on the queue row.

### Check what readers see

```sh
node scripts/folio-local.mjs status folio-local.json app-workflow.json
```

`status` compares each fact with the pages in the published site and says what is left to do. It is read-only, and it exits with status 1 until every fact is `current`.

| Status | Meaning | Next step |
| --- | --- | --- |
| `current` | The public page states the fact, with no earlier version of it | Nothing |
| `needs-publish` | The saved article is ready and the public page is behind | `run` |
| `needs-approval` | The saved article states the fact and is waiting for approval | `review`, then `approve` |
| `outdated` | The saved article does not state the fact, or cannot be published | `draft-workflow`, or edit the article |

Each article a fact names has its own status. The status of a fact, and of the whole report, is the one furthest from done. `earlier` or `similar` quotes the sentence readers still see.

`publishBlockers` lists what would stop the next `run`. `held` and `inboxIssues` list what it would leave as it is. An article waiting for approval holds back only its own page. After a rollback, a fact goes back to `needs-publish`.

A site published by Folio 1.1.0 or earlier has no page list to read. Publish it again first. `status` also stops when files in the published site were changed by hand. It reads the output folder on this computer. It cannot tell whether that folder was uploaded to a web host.

### Check a dropped list of searches

Save the phrases customers typed as `searches.json`. Folio reads that file and the center. It does not load an analytics script, and it does not cluster tickets.

```json
{
  "version": 1,
  "queries": ["export a spreadsheet", "reset a password"]
}
```

```sh
node scripts/folio-local.mjs check-searches folio-local.json searches.json
```

The check is read-only. A search is answered when an article title or heading contains that phrase. Spacing and capitals can differ. The body does not count. The report uses `status: "complete"` when every phrase is answered. A missing phrase sets `status` to `gaps` and the command exits with status 1. Analytics, a host, and any other key are refused.

```sh
node scripts/folio-local.mjs draft-searches folio-local.json searches.json
```

`draft-searches` writes an unpublished article for each missing phrase. The title is the phrase. The body says the page does not have an answer yet. It does not invent that answer, and it does not approve the article. A later run leaves an edited draft in place. Review lists that draft and names the phrase. Publish leaves the page off the site while the body is still that sentence.

### Draft from a saved issue export

Save a GitHub or Linear issue export on this machine. Folio does not call GitHub or Linear. A closed or completed issue becomes an unapproved release draft. Name `articles` when the issue should update those center ids. Leave `articles` out and the issue title is matched to one article title or heading. Spacing and capitals can differ. No match, or more than one match, is skipped. An open issue and a pull request are skipped. A token or a password in the file stops the command before it writes.

```json
[
  {
    "number": 12,
    "title": "Save writes a file.",
    "state": "CLOSED",
    "articles": ["save-and-export"]
  }
]
```

A Linear export uses `issues`, an `identifier` such as `ENG-14`, and `state.type` of `completed`. Two or more articles become one shared fact. One article becomes an update.

```sh
node scripts/folio-local.mjs draft-issues folio-local.json issues.json --version 1.7.0
```

Name the release version. The new section stays off the public site until that revision is approved. Two shipped issues cannot name the same article in one release, because an issue title does not say which sentence it changes. List those changes as facts in `app-workflow.json` and use `draft-workflow` instead. If `CHANGELOG.md` is already the notice, intake already makes one draft per heading, and this command is not needed.

### Write a file for Zendesk

```sh
node scripts/folio-local.mjs export-desk folio-local.json desk-export
```

The command writes `zendesk-articles.json` for articles that are the approved revision. Each entry has the title, `draft: false`, a locale, and an HTML body. Headings, paragraphs, lists, links, and a figure with alt text are included. The file does not contain a script. Folio does not log in and does not push the file. A person uploads it. An article that is not the approved revision is named in `omitted` and left out.

HubSpot's HTML allowlist is not published. The command does not write a HubSpot file. Images larger than 200 KB are copied beside the JSON instead of being placed in the HTML, because Zendesk does not keep a relative image address.

A shared release fact still updates the named articles. Use the entry `id`, put the same sentence in `change`, and name the same articles. A later release of that fact still has to name every article that already carries it. A step that only one article states can use `updates` with that sentence as `change`. Add `fact` with the entry `id` to that update, so Folio records the sentence. Either form can name earlier sentences in `replaces`. When Folio has no earlier sentence to go by, `generate-release` adds a section and leaves the article text as it was. Run the check again after `generate-release`. It reports a recorded, named, or similar older sentence that remains.

### Pilot automatic approval for the section pattern reference

Set `"patternReference": "report"` in the local workflow config and run `node scripts/folio-local.mjs run folio-local.json`. Folio stages a reference from the checked-in Writer gallery definitions. Read `patternReference.decision`, the source fingerprint, and the exact revision. A decision of `would-approve` means the reference is eligible for the rule. This mode leaves approval of the reference to you, and the rest of the publish run still follows your normal policy. Writer keeps the entries as an editable list and the published page displays them as a table.

When you are ready to enable the pilot, set `"patternReference": "approve"`. Runs and the watcher approve only the exact generated reference at its configured path and category. Folio records the rule, source fingerprint, and revision in the center review file and its approval snapshot, and requires staged Chromium verification before installation. Edits in the inbox or Writer that differ from the generated revision appear in the review queue. An unpublished reference needs explicit approval before it can return to the site. The watcher picks up edits to the local pattern definitions.

## Build from source

Use Node.js 24+ and Corepack. Run these commands from the source folder.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build:demo
node dist-demo/serve.mjs
```

Open [Minimus Folio](http://127.0.0.1:4173/). Installing dependencies can require internet access.

### Development sample workspace

Build the separate sample and serve it locally.

```sh
node build.mjs --sample-workspace
node dist-sample/serve.mjs --port 4399
```

Open the [five-guide sample](http://127.0.0.1:4399/?workspace=sample). Choose **Quick start** and open **Restore a project**. The draft already says 30 days. Readers still see 14 days. Choose **Review changes** and **Approve and finish**. Check that the reader copy still says 14 days until you choose **Review publication** and **Publish sample**. Use **Compare previous** to see the change, then **Reset sample** to start over.

**Skip to workspace** bypasses the header. Escape closes dialogs without accepting changes. On smaller screens, **Back to articles** returns to the selected guide in the list. In Writer, **Health** opens the article checks and **Return to draft** restores editing focus.

In **Documentation Health**, **Review outdated guides** lists published guides that still show earlier wording. The fresh sample has three. **Share a project** and **Account limits** need edits. **Restore a project** already has a corrected draft awaiting approval. Select **Outdated** under **Draft accuracy** to work on just the two drafts.

The reader list pairs reader accuracy with the Writer revision’s status. **Ready to publish** means readers still see the earlier copy. Approval leaves the outdated reader count unchanged until publication. Suggested revisions show what a tracked fact calls for. **Reader copy → draft** shows the actual changes in Writer.

Open **Tracked facts** to add, edit, relink or stop tracking a statement. Changing the share link expiration rechecks both linked guides without rewriting either one. **Not yet tracked** shows guides with no linked statements. Wording that needs human judgment appears under **Needs checking**.

In **Writer**, open **Health** to inspect a highlighted sentence, apply a known correction or jump to another guide that tracks the same fact. **Undo** reverses the correction. Repeated or uncertain wording needs manual review. **Writing & links** lists local checks for the current draft.

Select one complete sentence (20–400 characters) in a paragraph and choose **Track this fact**. Review the wording and linked guides before saving. For example, in **Export a report** select “Reports download as CSV files.” to try tracking a new fact.

Start **Review outdated guides**, open **Share a project** in Writer and apply the correction. **Review changes** shows the revision before **Approve and review next** opens **Account limits**. Approve its correction to continue to **Restore a project** in Health. Use **Save for later** to skip a guide and resume it from **Saved for later**. Editing the draft or changing its linked facts clears that deferral. The summary and **Ready to publish** list show approved sample drafts. Reader copies remain unchanged.

In **Invite a teammate**, choose **Check equivalent wording**, select the passage about one week and confirm its meaning. Only complete body sentences with a matching subject and a recognized equivalent duration appear as choices. If a passage conflicts with a tracked limit, review it in Writer. For wording the sample cannot compare, use the exact tracked sentence.

**Matches tracked facts** covers linked statements only. The sample checks for exact sentences and confirmed duration wording. For a lifetime such as invitation expiry, it flags competing durations, deadlines and wording such as “They remain valid forever.” A separate fact about resending an invitation can coexist with its expiry. These English wording checks can miss contradictions or flag unrelated limits. Check the whole guide before approving. The English conflict rules and wording confirmations apply only to this sample.

**History** records decisions and times. You can withdraw approval. A draft edit (including undo) or a change to its linked fact requirements clears its approval and wording confirmations.

**Review publication** compares all ready revisions with their current reader copies. **Publish sample** updates those guides together in this tab. Open **View help center** for the current text. **Compare draft** shows the Writer version alongside it. **Compare previous** appears on guides changed in the last publication. **Undo last publication** restores that reader set once, keeping drafts and still-valid approvals. The next publication replaces the rollback point.

**Download reader copies (.zip)** exports all five current reader copies with a catalog for Folio’s local publisher. Extract the ZIP into a fresh directory. From the source checkout, use the extracted folder and a new output directory.

```sh
node scripts/publish-center.mjs --center sample-readers --out sample-site --check
node scripts/publish-center.mjs --center sample-readers --out sample-site
```

The exported sample articles are marked publishable. The ZIP excludes unpublished edits, decision history and approval credentials. Centers using `--require-approval` still require their own approvals. The browser does not open a real center folder, upload files, change GitHub or deploy a site.

The sample uses a limited Writer toolbar. **Exit sample and open Folio** returns to the ordinary Writer. Existing browser drafts and center folders stay separate from the sample. In-memory changes disappear when you reset, reload or leave. A ZIP you download remains on disk. A normal build excludes the workspace, even with the query parameter.

### Checks and packaging

Verification uses `tar` to extract the portable archive. The full browser test also uses Chromium and a POSIX `unzip` command.

```sh
corepack pnpm exec playwright install chromium
corepack pnpm verify
corepack pnpm verify:preview
```

The preview check verifies the static package, including publishing and rollback from a symlinked extraction path. The full check also follows guide links, inspects review downloads, checks that the walkthrough makes zero external requests, and exercises editing, publishing, searching, approval, and rollback. Set `DEMO_ROOT` to the extracted demo directory when running `node --test verify.test.mjs demo-path.test.mjs` to check that copy.

From a clean Git commit, run `corepack pnpm package:demo` to create the archive, provenance, and checksums in `.artifacts/demo-package/`. Extract the archive in that directory and verify the checksums (`shasum -a 256 -c SHA256SUMS` on macOS, or `sha256sum -c SHA256SUMS` on Linux).

## Project structure

- `index.html`, `styles.css`, `brand-tokens.css`, `app.js` — Editor shell, Minimus Folio paper-and-teal styles, and application state.
- `ui/` — Drawers for sections, review, images, related links, comments, export, Storyblok, and My drafts.
- `writer-engine.js` — Tiptap/ProseMirror editor and document conversion.
- `shared-sections.js` — Shared section records as plain JSON, without the editor.
- `guides.js` — Bundled sample guides, related-link catalog, asset metadata, and the baseline revision.
- `article-health.js`, `asset-health.js`, `article-health-link-authority.js` — Headings, links, images, preview freshness, and the six writing standards.
- `revision-compare.js`, `article-package.js`, `review-bundle.js`, `image-handoff.js`, `draft-portability.js` — Diffs, JSON packaging, HTML review reports, ZIP exports, Markdown, and import of JSON, Markdown, and Storyblok.
- `storyblok-plugin.js`, `draft-library.js`, `draft-summary.js`, `local-image-drop.js` — Storyblok conversion, the 50-draft library, save summaries, and local images.
- `related-link-finder.js`, `runtime-boundary.js`, `version.js` — Bundled link suggestions, the demo storage prefix, and the version read from `package.json`.
- `section-editor/` — Reusable section pattern definitions and validation. Patterns include Warning, Summary card, How-to section, Expandable steps, Expandable detail, Quick answer / key takeaways, FAQ group, and Navigation procedure.
- `center-library.js`, `center-folder.js` — Center article registry, folder open and save, and the publishable mark.
- `scripts/publish-center.mjs` — Plans publication, approves article revisions, and installs or rolls back verified public builds.
- `scripts/folio-local.mjs`, `scripts/inbox-files.mjs`, `scripts/watch-local.mjs`, `scripts/verify-staged-site.mjs` — Markdown intake, review queue, local watcher, and Chromium verification.
- `action.yml`, `scripts/folio-action.mjs`, `scripts/action-summary.mjs`, `scripts/github-help-center.mjs`, `scripts/merged-approval.mjs`, `scripts/init-center.mjs` — The GitHub Action that runs the workflow in a repository, its run summary, its Pages address and issue, its check of merged pull requests, and the `init` command that sets one up.
- `scripts/generate-release-notes.mjs`, `scripts/app-workflow.mjs`, `scripts/search-gaps.mjs`, `scripts/issue-export.mjs`, `scripts/desk-export.mjs`, `scripts/pattern-reference.mjs` — Generators for release-note drafts, the app workflow check, the search-gap check, a saved issue export, a Zendesk article file, and the section pattern reference.
- `build.mjs`, `demo/`, `scripts/package-demo.mjs`, `verify.test.mjs`, `demo-path.test.mjs` — Offline bundling, local demo server, sample center, allowlist checks, archive packaging, and end-to-end Playwright verification. `build.mjs` bundles `app.js`, so imported modules ship with that file. `publish-center.mjs` is copied beside the demo and is not part of that bundle. Static files copied into `dist-demo/` still have to match `demo/package-allowlist.json`.

## Contributing

Bug reports, ideas, and small fixes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, verification checks, and repository conventions, or join [GitHub Discussions](https://github.com/thegitpit/minimus-folio/discussions) for questions and larger ideas.

- [CHANGELOG.md](CHANGELOG.md) — release history
- [SECURITY.md](SECURITY.md) — reporting security issues privately
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — community guidelines

## License and branding

The Minimus Folio code is available under the [MIT License](LICENSE). The bundled dependencies and the Archivo and Atkinson Hyperlegible Next fonts keep their respective terms. See [third-party notices](NOTICES.txt), the [Archivo font license](assets/archivo-OFL.txt), and the [Atkinson Hyperlegible Next font license](assets/atkinson-hyperlegible-next-OFL.txt). Review the notices when dependencies change.

You may redistribute the Minimus Folio name, logo, and wordmark as bundled with an unmodified copy of the portable demo. Use your own branding when you distribute a modified version or present a fork as a separate project.

See the [brand guide](docs/branding.md) for the wordmark, palette, product description, and screenshot recipe.
