# Changelog

All notable changes to Minimus Folio are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- **Site Design** can choose a dark logo and a square PNG favicon, preview the dark logo on a dark sample, and publish a local PNG icon. Theme format 2 stores those hashes in `brand.darkLogo` and `brand.icon`. The public page stays light and keeps the primary logo. Choosing either new image on a format 1 center uses the format 2 review. A missing or broken icon is left out of the public site and reported.
- **Site Design** can use a PNG, JPEG, or still WebP logo from your device. Folio prepares a clean PNG, keeps it in this browser while you preview and save drafts, and adds it to `images/` only when you apply the design. A read-only folder can download the design and logo together. Publish leaves out a logo that is missing or not a usable image and reports `theme.logoWarning`. Before, any file with a matching hash was published as the logo. A missing logo file that `theme.json` already names can be restored on its own. Saving, reviewing, and downloading wait while a logo is prepared, and a download stops when the selected logo cannot be used.
- **Site Design** can save private drafts in this browser, review the changed fields, and apply only the reviewed `theme.json` when the current file is unchanged. Drafts saved in separate tabs are kept apart. A stale write, a failed backup, or a recovery from an older tab leaves the current file in place, and a review with no changes writes nothing. Site Design checks `theme.json` again just before writing, keeps its controls unavailable while a write finishes, and does not write when the browser cannot coordinate tabs. Publish refuses an unsupported, damaged, or unreadable `theme.json` and leaves the previous site in place.
- **Site Design** opens from Published page after a center folder is open. You can choose a verified center image, change the v1 colors and layout, preview the home, category, and article pages at desktop, tablet, and phone widths, and download `theme.json`. The preview width is the page layout width. On a narrow screen, Settings and Preview switch so the design controls and Download stay reachable. The center folder stays unchanged until you place that file beside `catalog.json` and publish. Preview links and search stay visible and do not navigate. A newer or damaged `theme.json` downloads as the original file.
- Related-article lists link only to pages readers can open, including a category page, an old address, or an address that already includes the publish base. A related name that points to an unpublished or missing article stays in the publish report as a private warning, and its title is left out of the public page and `articles.json`. Before, that generated list could show a draft title and a link to a page that was not published.
- Folio's own help center, on GitHub Pages and in the portable demo, shows the Folio mark in the browser tab. Before, those pages named no icon, so the browser asked the domain for one and logged a 404. A help center you publish does not change.
- `sitemap.xml` includes `lastmod` when a published article has an updated time. A category uses the latest time of its published articles, and the home page uses the latest time of all published articles. A missing or invalid time is left out.
- A saved **Blank article**, and an edited **How-to article** or article goal, is listed in **My drafts** under its title, and can be opened, duplicated, or deleted there. Its card under **Templates and starters** shows the title and says **Continue writing**. Before, these drafts were saved but not listed.
- Intake lists each remote picture it left out, with the filename to drop in the inbox. Save a local PNG, JPEG, GIF, or WebP copy under that name and run intake again. Folio stores the file by hash and puts it on the article. Folio does not download the picture. `review --short` and the GitHub run summary list the same pictures. A Markdown file with a remote picture is imported; before, intake refused the file.

## [1.3.1]

Minimus Folio 1.3.1 fixes two ways a draft could be lost or damaged, and a false message about a locked center. Published help centers do not change.

- When this browser's storage is full, edits that could not be saved come back after a reload, and Folio saves them once there is room. It asks before you leave the page. Before, a reload brought back the older text and said it was saved.
- A command that starts just as another one finishes no longer stops with a message to remove a lock that is already gone. The watcher no longer shows that message either.
- Importing an HTML review report, or a file that is not text such as a ZIP, is refused with a reason. Before, it became a draft full of code.

## [1.3.0]

Minimus Folio 1.3 keeps old links working when an article moves, fixes a bug that could discard edits to a help center article, checks facts and pictures in every run, and can treat a merged pull request as the approval.

### Before you upgrade

- A site published by 1.2 can be updated in place. The next publish adds `404.html`, and a page for each old address found in the approvals. Rollback takes them away again.
- A center with `app-workflow.json` beside its config is checked from the next run. A run that finds something ends as `needs-attention` instead of `complete`, still with exit status 0. The site is published either way. Set `facts` to `false` in the config to leave the list out.
- A GitHub workflow file you already have keeps working. The weekly run and merged pull request approval need additions to it, which the notes below list.
- The merged pull request setting is off until you turn it on. When it is on, merging a new article publishes it.

### What changed

- Choosing a help center article again shows the text that is in the folder now. Before, it brought back the text from when the folder was opened, over anything saved or edited since, without a warning. If the browser copy has edits that are not in the folder, Folio asks which one to keep.
- When an article gets a new address, its old address leads to it. Before, a changed address left a broken link, and a renamed inbox file became a second article while the old page stayed public. A renamed file now keeps its article, its ID, and its approval history. Add `movedFrom` to a row in `catalog.json` to list old addresses yourself, such as those of another help center.
- A deleted inbox file whose page is still public is listed in `intake.missing`, in the short review, and in the GitHub run summary.
- A published help center has a `404.html` with search. The next publish adds that file, and a page for each old address found in the approvals.
- A wrong address on the live demo shows a page with search. Before, it showed the editor without its styles.
- Each run compares the public pages with the facts in `app-workflow.json`, when that file is beside the config, and looks for approved pictures that no capture has checked for more than a year. Before, `run` could report `complete` while a page contradicted the list. What it finds is under `checks` in the report, in `review --short`, and in the GitHub run summary and issue. The site is still published. The `status` of such a run is `needs-attention`. Set `facts` in the config to use another file, or to `false` to leave the list out.
- The GitHub workflow runs once a week, because a picture gets old when nobody pushes. To add this to a workflow file you already have, copy the `schedule` block, the `app-workflow.json` path, and the `if` line from the README.
- `approveMergedChanges` lets a merged pull request approve the articles it changed, so they are published without a second approval. It is off by default. A change that the pull request did not show still waits, and the run summary says why. To use it with a workflow file from 1.2.0 or 1.2.1, add `pull-requests: read` under `permissions`.

## [1.2.1]

Minimus Folio 1.2.1 fixes two ways a file outside a Folio folder could be read. Update if you run the portable demo or the screenshot command.

If a screenshot recipe names an HTML file that is not in the recipe's folder or the center folder, move the file or serve the page before you update.

- `serve.mjs` no longer returns a file outside the demo folder when a link inside the folder points to it.
- `capture-screenshot.mjs` takes a picture only of an HTML page in the recipe's folder or the center folder. Before, a recipe could name any file on the computer, such as `/etc/passwd`, and its text was saved as a picture in the center. For a page kept anywhere else, serve it and use its `http://127.0.0.1` address.

## [1.2.0]

Minimus Folio 1.2 can publish a help center from a GitHub repository, holds back one article instead of the whole site when something needs a person, and keeps both versions when two tabs edit the same draft.

### Before you upgrade

- A site published by 1.1 can be updated in place. The first publish with 1.2 lists every page file as updated. Articles and approvals do not change.
- `run` now reports `needs-attention` with exit status 0 when an article is held. A script that looks in `blockers` for `approval is stale` should read `held`.
- Approvals can go out as separate publishes, and Folio keeps one earlier build. Rollback takes back only the latest publish.
- If a crash of 1.1 left `.folio-local-lock` in a center, remove it by hand after confirming that no Folio command is running.
- `status` needs a site published by 1.2. Publish once before you use it.

### Writer

- Two tabs on the same draft no longer overwrite each other. A tab without edits shows what the other tab saved. When both tabs have edits, the later one continues as its own draft in **My drafts**, with "(edited in another tab)" in the title. Before, the last save silently replaced the other tab's text.
- Drafts in **My drafts** can be marked ready and downloaded as a review file. Before, Article Health blocked every one of them with "Protected source baseline unavailable", including the draft behind **Write my own article**. A draft with protected content from another system is still blocked, because Folio has no original to check it against.
- Folio reopens your own draft when it was the last thing you saved. The starter guide stays under **Choose an article**. An empty draft is not reopened.
- The demo opens with a four-step path: fix a mistake in the starter guide, see what changed, preview the article, and open a finished help center. The steps can be closed or started over.
- The four steps remember where you left off, and stay closed once you close them. **Start over** or resetting the starter guide brings them back.
- The starter guide is shorter, and **Choose an article** shows three starters with the rest under **More starting points**.
- The hosted demo no longer asks who is starting a draft, unless a center folder is open. A copy on your own computer still asks.
- Writer links to minimus.digital from the header and from the end of the four steps, and says who made Folio in both places. The sample help center says so in its header.
- A click on **Review** or **Preview** just after an edit is no longer lost in browsers built on WebKit, such as Safari. Before, clicking **Preview** straight after changing the title did nothing.
- Pressing **Preview the article** with a keyboard moves on to the next step instead of losing your place, and the article title no longer carries a label that headings do not support.
- On a phone, the line that says a draft is marked ready no longer covers the time it was saved. The spoken name of the numbered list button now starts with the words on it.
- Revision compare lists your changes before the labeled sample.
- The first Revision compare stays empty until the draft changes or a checkpoint is saved. Sample comparison data on the starter guide keeps its own origin, and shortened excerpts are marked.
- Lay out the details, and an OpenAPI draft, use a reference profile. Article Health asks for a heading with facts under it, and the task-article checks stay quiet. A How-to in Preview shows the typed steps, and an empty How-to field can be opened from its blocker.
- The HTML review file and the ZIP image handoff wait for a clear Article Health gate, and the disabled button says why.
- Media earns space and Clean handoff say they did not run, and why, when the draft has no image or no link. A check that did not run is not labeled Needs a person.
- Navigation procedure’s Screenshot field opens the image gallery, with Choose file next to the drop note, and asks for alt text when a new figure is inserted.
- A new Writer draft asks once who is starting it, and a new inbox article records Inbox and the filename. Both are a decision note titled Started by.
- The portable demo includes the published sample help center at `/help/`.
- The live demo deploys only after the full verification suite passes.
- The app interface uses local Archivo 500 and 700, with Atkinson Hyperlegible Next as the fallback. The portable demo ships those font files and the Archivo license.
- Aligned the README, portable demo instructions, in-app guides, and sample help center with the v1.1 publishing workflow, including local automation and rollback.

### Publish from GitHub

- A help center can be published from a GitHub repository with GitHub Actions. Push Markdown, read what changed in the run summary, and approve it by pasting a line into **Run workflow**. The last site stays up when a run fails. The site is kept on a `folio-site` branch.
- While articles are waiting or a problem needs a person, the action keeps one issue open in the repository, so GitHub can email the people who watch it. The issue closes when nothing is waiting.
- When GitHub Pages is off, or is set to deploy from a branch, the run says which setting to change and links to it.
- `init` writes the config, an empty center, a first article, and the workflow file, and keeps files that are already there.
- The workflow commands run without installing any packages, except for the browser check and screenshots.

### The published site

- An article that needs a person holds back only its own page. Readers keep the last approved copy, and the other approved articles are published. Before, one stale approval, inbox conflict, or broken link stopped the whole site. The report lists these articles in `held`, and `run` reports `needs-attention` with exit status 0. `blockers` is now only for problems that stop the whole publish. A script that looked there for `approval is stale` should read `held`.
- Publish stops before it removes three or more articles and more than half of the site. `--allow-removals` lets it continue.
- Publish keeps `CNAME`, `.nojekyll`, and `.git` in the output, ignores `.DS_Store`, and names a file it cannot replace.
- A help center can be published at the base its article paths already start with, such as `--base /help/` with an article at `/help/save`. The page keeps that address, and its file is now `save/index.html` in the public directory, where the link points. Before, the file was `help/save/index.html` and the link did not reach it. Article paths and approvals do not change. The next publish moves those files, and rollback brings the earlier ones back.
- Publish stops when an article would take the address of the home page or of another article, and names the articles.
- Search, pictures, and the logo load on every published page, including on hosts that do not add a slash to the end of page addresses. Before, those hosts showed them only on the home page. The first publish after this change lists every page file as updated. No article changes, and approvals stay current.
- An optional `siteLinks` list in `catalog.json` adds links to the header of a published help center. The sample center uses it for the live demo and minimus.digital. A center without it publishes the same pages as before.
- **Get help** in the sample help center opens an email to hello@minimus.digital. Before, it led to an empty list on GitHub, where asking a question needs an account.
- An article can name related articles by catalog path or center id. The published page links to them. A missing target and an unpublished target stay in `linkWarnings`.
- A published page uses the catalog `locale` as its language. It also gets a short description, a canonical link, and local `og:title` and `og:description` tags. The site includes `sitemap.xml` and `robots.txt`. Pages still use `connect-src 'none'`.
- The published site includes `articles.json`, a list of public articles with title, HTML body, URL, and updated time. Drafts and review notes stay out. `catalog.json` may set `locale`.
- A center folder can include `theme.json` with hex colors, a serif or sans font, and a logo that is already an image in the folder. The published page uses those values. The article HTML stays the same. A missing or unreadable theme file keeps the cream page.
- Choose an article can edit that theme. Open a center folder and use Published page to save hex colors, serif or sans, and an optional logo hash. A color that is not hex stays at the built-in color. A logo that is not an image in the folder is left empty. Republish to see the page.
- `theme.json` can set `layout` to `stack`, `sidebar`, or `preview`. Stack is the single column. Sidebar places the category links beside the article. Preview shows the article, the related-articles section, and an empty figure labeled Screenshot. The section lists the related articles that article names, and the heading stays when the list is empty. Writer Preview shows that layout after the theme is saved. Any other layout name stays stack. Unknown keys and raw CSS stay out. The article HTML does not change.

### Review and approve

- `review --short` prints what changed in each article as plain text, with the command that approves it. It covers everything an approval covers, including tables, code, link destinations, pictures, and block settings. The JSON report is unchanged.
- `approve --revision` accepts the first 12 or more characters of the revision ID. It still refuses an article that changed after the review.
- When a center folder is open, Review lists each publishable article whose approval is missing or stale. The row names the inbox file, the release, or Screenshot when the picture is what changed. Choosing the row opens that article. Publish keeps the previous page until that revision is approved.
- A review row says words, picture, or both. A missing image says picture missing. The row names the old alt text and the new alt text, and it does not print the image hash. Choosing the row still opens that article.
- Review can mark a waiting article not relevant. The same inbox file or release sentence stays out until it changes or the row is restored. Dismissing does not approve the article, and the public page stays as it was.
- Review lists an article again when a release adds a change to it after the row was marked Not relevant. Before, an earlier mark on a shared fact, an inbox file, or a picture hid the new change. An inbox or picture row marked by an earlier version can come back once when the article also has a release change.
- A fact marked Not relevant stays out of later releases when only one article states it. Before, only a fact shared by two or more articles did.
- Opening a center article compares it with the last approved revision when that snapshot is in the folder. A picture-only change does not read as a rewritten paragraph. The sample guide keeps its own comparison. An existing comparison snapshot is left in place.
- Review lists an unpublished search draft and names the phrase. The row has no Not relevant button. Publish leaves that page off the site while the body still says it does not have an answer yet.
- When Article Health is clear, Review names Open center folder, Publishable for the public site, and Save center article. An inbox article is labeled Inbox in Choose an article.

### Run the workflow locally

- `reconcile` shows both copies of an article that was edited in the inbox and in the center, and keeps the one you name. A conflict also clears itself when both copies say the same thing.
- One inbox file edited in the center after import is reported as a conflict and left unchanged. The other inbox files in that run are still written.
- The watcher notices every file that intake and publish read. Before, it missed Markdown in subfolders, every other inbox format, `theme.json`, and `images/slots.json`.
- The watcher tries a blocked or failed run again, and keeps running when a folder is out of reach for a while. Before, an approved change could wait until another file changed.
- `.folio-local-lock` records the process that made it. A lock left by a crash is cleared. Before, the watcher kept running, did nothing, and printed nothing.

### Bring content in and out

- Markdown intake walks subfolders. A docs tree keeps its path, front-matter title, and images relative to each file. Hidden folders and `node_modules` are skipped.
- Markdown front matter can set `profile`, `category`, and `job`. The catalog category follows that file instead of one config string. A reference stays a reference. `explanation` is stored as the reference profile, so task checks stay off. `tutorial` is kept as the lesson job. An unknown profile stays a product article. The catalog row records the job. A support article whose confidence is still work in progress is left out of the public site even when the file says publishable.
- Intake reads a Confluence HTML export, an OpenAPI file, a saved Zendesk article backup, and a changelog. Draft Zendesk articles stay out. A changelog becomes one draft per heading. OpenAPI becomes one draft per operation.
- Intake accepts a saved Zendesk article, a Word file, and a solved ticket. Remote images are left out. A support draft asks for Issue and Resolution, and only Validated can be marked publishable.
- `export-desk` writes `zendesk-articles.json` for approved articles. The file has a title, an HTML body, and `draft: false`. Folio does not log in and does not push. HubSpot is not written, because its HTML allowlist is not published.

### Keep facts current after a release

- An app workflow JSON file lists the steps, defaults, and limits an app uses, and the article ids that state each one. `check-workflow` reports the listed articles that do not contain the current sentence. The check is read-only. A shared release fact still updates the named articles. Screenshots, analytics, and host setup stay out of the file.
- `status` compares each app workflow fact with the published site. It reports `current`, `needs-publish`, `needs-approval`, or `outdated`, and quotes the sentence readers still see. `check-workflow` reads the saved articles, so it can pass before a change is approved and published.
- `check-workflow` reports an article that still states an earlier version of a fact, or a similar sentence that may be out of date. Before, an article with both sentences passed.
- `draft-workflow` turns a stale app-workflow sentence into an unapproved release draft. The check stays read-only. A missing article stops the command. Review names the fact id. Publish keeps the previous page until that revision is approved.
- A changed fact replaces the earlier sentence in an article instead of adding a second one that contradicts it. An app workflow entry or a release fact can name the earlier sentence in `replaces`, and Folio records each sentence it drafts so later changes do not need it. `draft-workflow` quotes a similar sentence it was not told about and stops before it writes.
- `draft-workflow` can draft several changed facts for the same article in one release. Each fact is replaced in place, or added as its own paragraph under one "What changed" section. Before, a second fact on the same article stopped the whole draft. A release JSON can do the same when each change has its own fact id. Two shipped issues still cannot name the same article.
- A release JSON can name one fact that updates every article that shares it. A later release of that fact has to name each of those articles. Intake does not create another center article from the generated release Markdown when the release command already created the note. A facts-only release still writes its Markdown and does not create that note. Intake does not add that file as a center article, including a file written before a refused follow-up.
- A release JSON can name an existing article to update and a new article to create. The update adds one section and leaves the rest of the article in place. New drafts stay unpublished, and a reference or how-to profile can be set on them.
- Generated release notes no longer carry Folio's name into another help center. The title is "Release notes for 1.2.3" and the inbox file is `release-notes-1.2.3.md`. A `folio-release-` file that is already in the inbox keeps its name and public address, and its title changes the next time it is generated.
- `draft-issues` reads a saved GitHub or Linear export and writes an unapproved release draft for each shipped issue that names center articles. The command does not call GitHub or Linear. A token or a password stops it before it writes. Open issues and pull requests are skipped.
- `draft-issues` can match a shipped issue title to one article title or heading when the export does not name articles. No match, or more than one match, is skipped. Naming `articles` still updates those ids. The command does not call GitHub or Linear.
- `check-searches` reads a dropped list of search phrases and names the ones no article title or heading contains. The check is read-only. It does not load an analytics script.
- `draft-searches` writes an unpublished article for each search phrase that no title or heading contains. The body says the page does not have an answer yet. An edited draft is left in place. The article is not approved.

### Screenshots

- A screenshot slot in `images/slots.json` names the article and the step or screenshot field, the alt text, and an image hash under `images/`. The preview figure shows that image. A missing image stays an empty figure labeled Screenshot. New or changed image bytes do not approve the revision.
- `capture-screenshot.mjs` opens one local page in Chromium and writes a PNG into a screenshot slot. The recipe names the article, the step or screenshot field, the alt text, and a page on this machine. The approved revision stays as it was. The editor does not gain a capture button.
- A screenshot recipe can list slots. `capture-screenshot.mjs` writes a PNG for each one and leaves the approved revision as it was. A failed slot is reported and the other slots are still written. A password on the recipe stops the command before it writes.
- `capture-screenshot.mjs` opens every page with the same settings: en-US, UTC, light colors, reduced motion, 1440×960 at scale 1, no caret, and animations stopped. It compares each capture with the slot's current picture. When no pixel moved by more than 32 in any color channel, the slot keeps its old image and the approval stays current. The report says `new`, `changed`, or `unchanged` and counts the changed pixels. The first run after this change can report every slot as changed once.
- Each capture records a `checked` date on the slot. The date is not part of the approved revision. Review lists an approved article whose picture has not been checked for more than a year. Not relevant hides that row until the picture is captured again.
- When a center folder is open, the image gallery lists the images in that folder, with the alt text stored on an article. A file you choose is written into `images/` by its hash. The article’s approved revision stays as it was.

## [1.1.0]

Minimus Folio 1.1 adds a local workflow for reviewing and publishing help center updates. The portable demo includes a Folio Help Center you can edit and publish yourself.

- Made center-folder saves safer across browser tabs, with conflict checks and a download fallback for read-only folders.
- Added publish previews, revision-specific approvals, and publishing that preserves the previous site if staged verification fails.
- Keep one verified prior help center build and restore it with a single rollback command.
- Added a local Markdown intake and review queue, a filesystem watcher, release-note draft generation, and an optional automatic approval rule for the generated section pattern reference.
- Bundled a Folio Help Center with product guides, category descriptions, breadcrumbs, a configurable help link, and ranked search with article excerpts.
- Aligned the product description across the README and live demo, and updated the share card and product screenshots with live Writer captures.
- Fixed focus in editorial forms opened from Article Health and made the command-line tools work through symlinked paths.

If you published a help center with Folio 1.0, choose a new output directory for your first publish with 1.1. Folio uses the publish manifest to verify and replace the site on later publishes.

## [1.0.0]

Initial public release of **Minimus Folio** (*Publish governed documentation pipelines*), part of the [Minimus Suite](https://minimus.digital/folio/).

- **Browser-local editorial workspace**: Offline-first writing environment with zero external network requests (`connect-src 'none'`), structured section patterns, live Preview (Desktop and Narrow), and a 50-draft local library.
- **Article Health & writing standards**: Structural checks for headings, links, images, alt text, and preview freshness alongside six advisory writing standards (*Answer first*, *Key takeaways*, *Question headings*, *Fewer richer blocks*, *Media earns space*, and *Clean handoff*).
- **Revision Compare & checkpoints**: Five diff views (*Change list*, *Edits in place*, *Only the new words*, *Current beside updated*, and *Changes hidden*) plus browser-local checkpoints.
- **Portable exports & round-trip import**: Export HTML review reports, JSON review packages, ZIP bundles with staged images, Markdown with section markers, and Storyblok Richtext v2 or Blok JSON; re-import JSON, Markdown, and Storyblok files up to 2 MB.
- **Shared help center & static publish**: Open and write back a shared folder (`catalog.json`, `articles/<id>.json`, `images/<sha256>`) and run `publish-center.mjs` to generate a standalone static help site with client-side search (`search-index.js`).

[Unreleased]: https://github.com/thegitpit/minimus-folio/compare/v1.3.1...HEAD
[1.3.1]: https://github.com/thegitpit/minimus-folio/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/thegitpit/minimus-folio/compare/v1.2.1...v1.3.0
[1.2.1]: https://github.com/thegitpit/minimus-folio/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/thegitpit/minimus-folio/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/thegitpit/minimus-folio/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/thegitpit/minimus-folio/releases/tag/v1.0.0
