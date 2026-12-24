# Published-help reader memo

Role: PUBLISHED-HELP READER specialist  
Pin: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`  
Repo: `/agent/repos/minimus-folio`  
Live demo: https://thegitpit.github.io/minimus-folio/  
Live help: https://thegitpit.github.io/minimus-folio/help/  
Date: 2026-12-24  
Browser: Google Chrome 157.0.8103.50, headless, via Playwright  
Viewports: desktop 1280×800 and phone 390×844  
Node for local publish: v24.24.0  

Question: Can a reader of the published center find an answer, including search, and does the site match the approved article?

Short answer: A reader can open five published articles and can sometimes land on the right title. Search excerpts often hide the answer. Several ordinary questions return the wrong page, a false hit, or nothing. The live `/help/` files match a pin publish of the sample center. The five publishable sample articles match the live titles and bodies. Two sample drafts stay unpublished, so review and sharing have no public article. A missing help URL loads a broken Writer page.

## What was not run

- Product code was not changed. Nothing was committed, pushed, merged, or opened as a PR.
- Forbidden isolation paths were not opened: `reports/research-debt/`, `docs/audits/`, `CHANGELOG.md`, GitHub PRs/issues/prior reviews, other specialists' files.
- Firefox and WebKit were not used.
- A real phone was not used. Phone results are Chromium at 390×844 with a mobile user agent.
- Screen-reader output was not recorded. The search status node is visually hidden.
- Writer editing, center-folder save, rollback install, and `npm run verify` were not run. This walk is the published site.
- GitHub Pages was not redeployed by this specialist. Live `Last-Modified` moved from `08:05:50 GMT` to `20:30:52 GMT` during the walk. Rechecked bytes still matched the pin publish.

## Claim labels

- **FINDING**: observed on the live site, the pin publish, or both, with a repro.
- **HELD**: checked and the useful behavior was present.
- **HYPOTHESIS**: a possible cause that this walk did not prove.
- **NOT A LEAK**: unpublished sample drafts did not appear in home, categories, sitemap, `articles.json`, or search.

## Hypothesis vs finding rule

A statement is a finding only when a reader action, a fetched file, or a pin publish produced it. Source reading can explain a finding. Source reading alone is not a reader finding. If live bytes match the pin publish, the live defect is the shipped sample site, unless the defect appears only on GitHub Pages hosting.

Rejected hypothesis: the live help center drifted from the sample articles at this pin. Rechecked live files byte-match `publish-center.mjs` with `--base /minimus-folio/help/`.

Rejected hypothesis: unpublished drafts leaked onto the public site. Home, categories, sitemap, and `articles.json` list five articles, all `draft: false`. `/review-a-draft/` and `/share-a-draft/` return HTTP 404.

## Findings

### R-1. Search often finds a title and then shows an excerpt that does not answer the question
Severity: high  
Label: FINDING

Repro:
1. Open https://thegitpit.github.io/minimus-folio/help/
2. Type `Where do drafts save?`
3. Read the first result.

Observed:
- First hit is **Save a draft in Minimus Folio**. That title is the right article.
- The excerpt is `Start a draft`. That line does not say where a draft is stored.
- The article opening does answer in part: wait for **Saved in this browser**, then reopen the same browser profile at the same address.
- The excerpt picker chose a heading that matched `draft` and skipped the opening sentence, because that sentence says `Saved` and does not say `save` or `draft`.

Same pattern:
- `How do I roll back a publish?` ranks **Roll back a help center publish** first. The excerpt is the manifest-swap sentence. The rollback command is in the article and is absent from the excerpt.
- `How do I review a draft before sharing?` returns four articles. The first excerpt is the local-workflow opening. **Save a draft in Minimus Folio** again shows `Start a draft`.
- `undo a publish` ranks **Publish a help center from Minimus Folio** first, with excerpt `Choose what to publish`. Rollback is second. Its excerpt is the rollback command, which is useful only after the reader skips the first hit.

Action: Make the excerpt the passage that contains the query answer. Prefer the opening sentence when it matches. Do not show a bare heading as the excerpt.

Evidence: `screenshots/live-search-desktop-where-do-drafts-save.png`, `screenshots/live-search-phone-drafts-save.png`, `screenshots/live-search-desktop-how-do-i-roll-back-a-publish.png`, `screenshots/live-search-desktop-undo-a-publish.png`, `browser-walk.json`, `search-index-queries.json`

### R-2. Search ranking puts the wrong article first for an exact on-page phrase
Severity: high  
Label: FINDING

Repro:
1. Open the help home.
2. Search `Saved in this browser`.

Observed order:
1. **Check and approve a help center update**, excerpt `Approve the saved revision`
2. **Save a draft in Minimus Folio**, excerpt `Write in Folio and wait for Saved in this browser. Reopen the same browser profile at the same address to continue editing.`
3. **Run the local publishing workflow**

The only article that contains the typed phrase is second. A reader who trusts rank opens the approval article.

Action: Rank an exact phrase in the body above a partial heading match. Give the article that contains the full typed string the first slot.

Evidence: `screenshots/live-search-desktop-saved-in-this-browser.png`, `browser-walk.json`

### R-3. Partial matching returns confident false hits
Severity: high  
Label: FINDING

Repro A:
1. Search `Does Folio work offline?`
2. One result appears: **Publish a help center from Minimus Folio**
3. Excerpt: `Need an article to work on first? See Save a draft in Minimus Folio.`

The query words that survived stop-word removal are `folio`, `work`, and `offline`. No published article contains `offline`. The publish article matches `Folio` in the title and `work` in that leftover sentence. Search treats that as a match. The excerpt does not mention offline use. The product claim that Folio runs in the browser is absent from the published help.

Repro B:
1. Search `What is the 2 MB import limit?`
2. One result: **Run the local publishing workflow**
3. Excerpt: `Review the diff and copy selected.revision. A new import starts as a draft...`

The published center never states a 2 MB limit. Search still returns a workflow article because `import` appears there.

Repro C:
1. Search `How do I add alt text to an image?`
2. One result: **Publish a help center from Minimus Folio**
3. Excerpt starts with `Set title in catalog.json...`

The save article shows an image and never tells a writer how to set alt text. Search sends the reader to the theme paragraph that happens to mention alt text.

Action: If no article contains the distinctive query word (`offline`, `2 MB`, `password`), show the empty state. Do not fill the gap with a partial title-and-body collision. Publish a short article for offline use and import limits if those are reader questions.

Evidence: `screenshots/live-search-desktop-does-folio-work-offline.png`, `screenshots/live-search-desktop-what-is-the-2-mb-import-limit.png`, `screenshots/live-search-desktop-how-do-i-add-alt-text-to-an-image.png`, `search-index-queries.json`

### R-4. The sample center keeps review and sharing off the public site, so those reader questions have no article
Severity: high  
Label: FINDING

The sample center contains:
- `folio-review-a-draft.json`, title **Review a draft before sharing**, `publishable: false`
- `folio-share-a-draft.json`, title **Share a draft between two people**, `publishable: false`

Pin publish skipped both with reason `not publishable`. Live home Writing lists only **Save a draft in Minimus Folio**. The Writing category page lists that one article. Sitemap has no review or share URL.

Reader searches:
- `How do I review a draft before sharing?` returns workflow, publish, check, and save. None of those articles is a review procedure.
- `How do I share a draft with a colleague?` returns **Publish a help center from Minimus Folio**, excerpt `Save the articles you want to share in a center folder...`

A first-time reader who wants to review or hand a draft to another person cannot open the sample articles written for those jobs.

Action: Publish a review article and a share article, or stop treating this help center as the public answer for those tasks. Keep unpublished practice drafts out of the catalog readers see, and give readers a public page for the task.

Evidence: `local/publish-live-base.json`, `live-site/index.html`, `screenshots/live-category-writing-desktop.png`, `screenshots/live-search-desktop-how-do-i-review-a-draft-before-sharing.png`, `demo/sample-center/catalog.json` (read from the pin)

### R-5. A missing help URL loads a broken Writer page
Severity: high  
Label: FINDING

Repro:
1. Open https://thegitpit.github.io/minimus-folio/help/review-a-draft/
2. Or open https://thegitpit.github.io/minimus-folio/help/does-not-exist/

Observed:
- HTTP 404
- Document title `Writer · Minimus Folio`
- Heading `Create and save your first draft`
- No help search box
- CSS and script requests under `/minimus-folio/help/` return 404 (`styles.css`, `app.js`, `brand-tokens.css`)
- The page is unstyled. Images are broken. The reader is inside the editor shell.

GitHub Pages serves the demo `404.html`, which is a copy of Writer `index.html`. Relative asset paths then resolve under `/help/`. A reader who guesses the unpublished sample path, or mistypes an article URL, leaves the help center and lands in a broken editor.

A local `python3 -m http.server` of the pin publish returns a plain server 404 for the same missing path. This defect is the live host, and it hits help readers.

Action: Serve a help-center missing page under `/help/`. Keep the Writer 404 for demo routes only. Give the missing page a link back to the help home.

Evidence: `screenshots/live-unpublished-review-a-draft-desktop.png`, `screenshots/live-missing-url-desktop.png`, `live/404-review-a-draft.html`, `browser-walk.json`

### R-6. Search dies when JavaScript is off, and the page never says so
Severity: medium  
Label: FINDING

Repro:
1. Open the help home with JavaScript disabled.
2. Confirm the five article links and both categories are still present.
3. Type `How do I roll back a publish?` and press **Search**.

Observed:
- Home and articles still render. The save-article image still loads.
- Search input and **Search** button remain visible.
- No results appear. The empty-state sentence stays hidden.
- The form has no `action`. CSP includes `form-action 'none'`.
- There is no `<noscript>` note.
- After the click, the query stays in the box and the home catalog stays unchanged.

A reader with scripts blocked can still browse. Search looks available and does nothing.

Action: Add a noscript sentence that tells the reader to use the category lists. Hide or disable the search form when the script cannot run.

Evidence: `screenshots/live-home-desktop-nojs.png`, `screenshots/live-search-desktop-nojs-rollback.png`, `screenshots/live-article-save-nojs.png`, `browser-walk.json`

### R-7. Published articles read as operator notes, and the publish article dumps theme internals
Severity: medium  
Label: FINDING

Opened all five live articles. Titles match the sample source. Bodies match the sample source.

What a reader sees:
- **Publish a help center from Minimus Folio** starts with a usable save-and-publish path. Under **What readers can find**, one paragraph runs through `catalog.json`, `theme.json`, screenshot slots, approval rows, and capture commands. On desktop and phone this is a single dense block.
- Commands are bold paragraphs. There is no `<pre>` or `<code>` on any published page. The workflow article prints JSON with `<br>` tags. On a 390px phone the JSON and the bold command lines wrap into a hard-to-copy stack.
- **Check and approve a help center update** tells the reader to read `linkWarnings`, `omittedImages`, and `blockers`. That answers `How do I check for broken links?` only after the reader already knows those report keys.
- **Save a draft in Minimus Folio** says drafts stay in this browser profile at the same address. It does not say that a different port is a different store.
- The publish article says to add `--base /help/` when the host serves the site under `/help/`. This live center is served under `/minimus-folio/help/`.

Action: Split reader tasks from publisher internals. Put commands in code blocks. State the live base path if this center is the sample readers are told to copy. Add the port rule to the save article.

Evidence: `screenshots/live-article-publish-a-help-center-desktop.png`, `screenshots/live-article-publish-phone.png`, `screenshots/live-article-check-a-publish-desktop.png`, `screenshots/live-article-workflow-phone.png`, `screenshots/live-article-save-a-draft-desktop.png`, `live-site/*/index.html`

### R-8. Related articles never appear, and article pages have no heading list
Severity: medium  
Label: FINDING

Walked home, both categories, and all five articles on desktop and phone.

Observed:
- No page contains `<nav class="related-articles">`.
- Sample article JSON files do not set `related`.
- Stack layout omits the related block when the article names none.
- Headings have stable ids (`start-a-draft`, `build-the-public-site`, and the rest). Opening `#build-the-public-site` scrolls that heading to the top of the viewport.
- There is no **Jump to** list on the published article. The reader must scroll or already know the hash.
- In-article links work. From the save article, **Publish a help center from Minimus Folio** opens `/publish-a-help-center/#build-the-public-site`.

The publish article tells readers that related articles appear. This sample site never shows that list.

Action: Name related articles on the sample guides, or stop promising a related-articles section on this center. Add a heading list on long articles.

Evidence: `browser-walk.json` (`relatedPresent: false` on every live page), `screenshots/live-heading-anchor-build-the-public-site-viewport.png`, `screenshots/live-internal-link-publish-anchor.png`, `live-site/publish-a-help-center/index.html`

### R-9. The only published image loads, and its alt text names three controls on a taller toolbar crop
Severity: low  
Label: FINDING

Repro: open https://thegitpit.github.io/minimus-folio/help/save-a-draft/

Observed:
- Image URL returns PNG 196×344, bytes identical to `demo/sample-center/images/5d3436200e616a5045344d191cd8c362e1b0e98934407655954cbe3a9b1de1fa`
- `alt="The Writer toolbar includes Image, Section and Links."`
- The picture also shows Undo, Redo, Paragraph, Bold, Italic, Underline, Link, Clear formatting, Comment, and lists
- Displayed size stays 196×344 on desktop and phone. No horizontal overflow.

The image is usable. The alt text covers the insert row and leaves out the rest of the visible toolbar.

Action: Rewrite the alt text to match the visible toolbar, or crop the image to Image, Section, and Links.

Evidence: `live/toolbar.png`, `screenshots/live-article-save-a-draft-desktop.png`, `screenshots/live-article-save-a-draft-phone.png`, `browser-walk.json`

### R-10. Search has no typo recovery, and a stop-word-only query looks like a miss
Severity: low  
Label: FINDING

Observed empty state `No articles match that search.` for:
- `How do I reset my Folio password?` (honest miss: Folio has no password)
- `xyzzy plugh`
- `rolback`
- `how do I`
- `the`
- `offline` as a single word
- `2 MB`
- `Storyblok`, `checkpoint`, `phone`, `mobile`, `account`, `login`

`How do I check for broken links?` works. `rollback` works. `rolback` returns nothing.

Empty search clears results and shows no error. That empty state is fine.

Action: Add a one-edit typo path for titles such as rollback. Keep the honest empty state for questions the center does not cover.

Evidence: `screenshots/live-search-desktop-how-do-i-reset-my-folio-password.png`, `screenshots/live-search-phone-password-miss.png`, `screenshots/live-search-desktop-rolback.png`, `search-index-queries.json`

## Search log from the live home, JavaScript on

| Query | Result a reader sees | Answer quality |
| --- | --- | --- |
| How do I check for broken links? | 1 hit: Check and approve a help center update. Excerpt quotes the broken-links sentence. | Hit. Reader still has to open the article for the `--check` command. |
| How do I roll back a publish? | 2 hits. Rollback first. Excerpt is the manifest sentence. | Hit on title. Excerpt skips the command. |
| Where do drafts save? | 4 hits. Save article first. Excerpt `Start a draft`. | Title hit. Excerpt fails. Article answers after open. |
| How do I reset my Folio password? | Empty: No articles match that search. | Honest miss. |
| How do I review a draft before sharing? | 4 hits. Workflow first. | Miss. Review article is unpublished. |
| How do I share a draft with a colleague? | 1 hit: Publish article. | Miss. Share article is unpublished. |
| Does Folio work offline? | 1 false hit: Publish article. | False hit. |
| undo a publish | 5 hits. Publish article first. | Weak rank. |
| Saved in this browser | Check article first. Save article second. | Wrong first rank. |
| xyzzy plugh | Empty state. | Honest miss. |

Search runs as the reader types. **Search** repeats the same filter. Result rows show title, category, and excerpt. Clicking the broken-links result opens the check article, with breadcrumbs Home / Publishing / title.

Phone search at 390×844 returns the same hits and excerpts. The search field clips a long query. The **Search** button wraps under the field. No horizontal overflow on home, save, publish, or workflow pages.

## Live site vs pin publish vs sample source

HELD: pin publish with the task command

```sh
node scripts/publish-center.mjs --center demo/sample-center --out /tmp/folio-help-site
```

Node v24.24.0. Report listed five published articles and two skipped drafts. `linkWarnings` empty. `omittedImages` empty.

HELD: second publish with `--base /minimus-folio/help/` byte-matches every live public file:
`index.html`, both category pages, five article pages, `articles.json`, `search-index.js`, `sitemap.xml`, `robots.txt`, and the toolbar PNG.

The default-base publish differs from live only in URL prefixes (`/` versus `/minimus-folio/help/`). Titles, bodies, search behavior, and skipped drafts match.

The local output keeps `.folio-publish-manifest`. Live `/help/` does not serve that file. `pages.yml` deletes it before upload.

HELD: live titles and visible bodies match the five publishable sample articles. Source `meta: Draft` does not appear on the public pages. Public pages add the updated date, breadcrumbs, search chrome, and rewritten internal links.

NOT A LEAK: review and share drafts are absent from the live site.

## Strongest case Folio is not useful enough to recommend

Recommend Folio as a help-center publisher only if a stranger can open the public sample, type a normal question, and leave with the answer.

This sample fails that test in ordinary use:

1. The public catalog is five operator articles. Review and sharing, both present in the sample center, have no public page.
2. Search can put the right title first and still show an excerpt that does not answer. It can also rank the wrong article first for a phrase that appears verbatim on another page.
3. Search invents hits for offline use, the 2 MB limit, and alt text. Those hits send the reader to the wrong paragraph.
4. The publish article, which the home page presents as the main publishing guide, turns into a theme-and-approval dump.
5. A mistyped or unpublished help URL drops the reader into a broken Writer page.
6. Search requires JavaScript and gives no fallback sentence.

The live site matching the pin publish makes this worse. The defects are the shipped sample, plus the Pages 404 handler. A reader does not need a stale deploy to hit them.

A team that needs a static help center with categories and client search can get a site out of Folio. A reader of this published sample cannot reliably find the answer.

## Evidence that would change that verdict

- A live or pin-published center where `Where do drafts save?`, `How do I roll back a publish?`, and `Saved in this browser` each show a first excerpt that contains the answer.
- Public articles for review and for sharing a draft, reachable from Writing and from search.
- `Does Folio work offline?` either opens an article that states the offline rule or shows the empty state.
- `/help/does-not-exist/` and `/help/review-a-draft/` render a help missing page with a working stylesheet and a link home.
- JavaScript-off home still lists articles, and the page says search needs JavaScript.
- Publish, check, and rollback commands in code blocks, with the theme paragraph moved off the reader path.
- Related-article links on the sample guides, or removal of the public claim that readers will see them.
- Recheck after those changes: live `/help/` still matches the pin publish, unpublished drafts still stay off the site, and the same invented queries.

## What held up

- Live `/help/` files match the pin publish with `--base /minimus-folio/help/`, including after the later `Last-Modified` change.
- Five publishable sample articles keep their titles and bodies on the public pages.
- Unpublished sample drafts stay off home, categories, sitemap, `articles.json`, and search.
- Home lists both categories and all five public articles. Category pages and breadcrumbs work. Home breadcrumb returns to the help home.
- Heading ids from the sample survive publish. Hash links scroll to the heading.
- The toolbar image loads on desktop, phone, and JavaScript-off, with non-empty alt text.
- `How do I check for broken links?` returns the check article first, with a useful excerpt.
- `How do I roll back a publish?` returns the rollback article first.
- `How do I reset my Folio password?` shows `No articles match that search.`
- Phone layout at 390×844 does not overflow. Article text remains readable.
- JavaScript-off readers can still open categories and articles.
- Local default-base publish serves the same five articles and the same search ranking, with root-relative links.

## Evidence list

Directory: `/tmp/folio-audit-first-pass/reader/`

Core records:
- `memo.md` — this memo
- `browser-walk.json` — Playwright facts, searches, viewports, JavaScript-off, local publishes
- `search-index-queries.json` — invented queries against the live `search-index.js`
- `live-vs-pin-compare.txt` — byte compare notes
- `walk.mjs` — reader walk script
- `local/publish-default-base.json` — pin publish report, base `/`
- `local/publish-live-base.json` — pin publish report, base `/minimus-folio/help/`

Live fetches:
- `live-site/` — first full live `/help/` tree used for the byte compare
- `live-site-recheck/` — second fetch after `Last-Modified` changed
- `live/home.body`, `live/save-a-draft.body`, `live/publish-a-help-center.body`, `live/check-a-publish_.html`, `live/rollback-a-publish_.html`, `live/run-the-local-workflow_.html`
- `live/categories_writing_.html`, `live/categories_publishing_.html`
- `live/articles.json.body`, `live/search-index.js.body`, `live/sitemap.xml.body`, `live/robots.txt.body`
- `live/toolbar.png`, `sample-toolbar.bin`
- `live/404-review-a-draft.html`, `live/404-review-recheck.html`

Local publishes:
- `/tmp/folio-help-site` and `local/folio-help-site-default-base/`
- `/tmp/folio-help-site-based` and `local/folio-help-site-live-base/`

Screenshots:
- `screenshots/live-home-desktop.png`
- `screenshots/live-home-phone.png`
- `screenshots/live-home-desktop-nojs.png`
- `screenshots/live-search-desktop-how-do-i-check-for-broken-links.png`
- `screenshots/live-search-desktop-how-do-i-roll-back-a-publish.png`
- `screenshots/live-search-desktop-where-do-drafts-save.png`
- `screenshots/live-search-desktop-how-do-i-reset-my-folio-password.png`
- `screenshots/live-search-desktop-how-do-i-review-a-draft-before-sharing.png`
- `screenshots/live-search-desktop-how-do-i-share-a-draft-with-a-colleague.png`
- `screenshots/live-search-desktop-does-folio-work-offline.png`
- `screenshots/live-search-desktop-what-is-the-2-mb-import-limit.png`
- `screenshots/live-search-desktop-how-do-i-add-alt-text-to-an-image.png`
- `screenshots/live-search-desktop-undo-a-publish.png`
- `screenshots/live-search-desktop-saved-in-this-browser.png`
- `screenshots/live-search-desktop-rolback.png`
- `screenshots/live-search-desktop-xyzzy-plugh.png`
- `screenshots/live-search-desktop-how-do-i.png`
- `screenshots/live-search-desktop-empty.png`
- `screenshots/live-search-phone-broken-links.png`
- `screenshots/live-search-phone-drafts-save.png`
- `screenshots/live-search-phone-password-miss.png`
- `screenshots/live-search-desktop-nojs-rollback.png`
- `screenshots/live-after-search-broken-links.png`
- `screenshots/live-category-writing-desktop.png`
- `screenshots/live-category-publishing-desktop.png`
- `screenshots/live-article-save-a-draft-desktop.png`
- `screenshots/live-article-save-a-draft-phone.png`
- `screenshots/live-article-save-nojs.png`
- `screenshots/live-article-publish-a-help-center-desktop.png`
- `screenshots/live-article-publish-phone.png`
- `screenshots/live-article-check-a-publish-desktop.png`
- `screenshots/live-article-rollback-a-publish-desktop.png`
- `screenshots/live-article-run-the-local-workflow-desktop.png`
- `screenshots/live-article-workflow-phone.png`
- `screenshots/live-heading-anchor-build-the-public-site.png`
- `screenshots/live-heading-anchor-build-the-public-site-viewport.png`
- `screenshots/live-internal-link-publish-anchor.png`
- `screenshots/live-unpublished-review-a-draft-desktop.png`
- `screenshots/live-missing-url-desktop.png`
- `screenshots/local-default-home-desktop.png`
- `screenshots/local-based-home-desktop.png`
