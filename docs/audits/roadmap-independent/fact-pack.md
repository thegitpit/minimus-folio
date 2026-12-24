# Fact pack

Pin: `c1a0da0276f3dd323aa63a672ee870d5caf8fe2b`. Labels: **observed**, **inferred**, **assumed**, **unverified**.

## What Folio is

**Observed.** README and `docs/branding.md` describe Minimus Folio as a browser-local editor for drafting, reviewing, and publishing structured help-center content. Drafts stay in the browser. The Content-Security-Policy includes `connect-src 'none'`. There is no account and no backend.

**Observed.** The source checkout version in `package.json` is `1.1.0`. The portable demo is built with `node build.mjs` into `dist-demo/` and served with `node dist-demo/serve.mjs`. The first walks served that build on port `18080`. The headed write-folder walk served it on port `18090`. The current-pin gap walk served it on port `18110`.

**Observed.** Default Writer address opens **Create and save your first draft** with a four-step banner: fix the first sentence, see what changed, preview, open a finished help center. Screenshot: `screenshots/01-first-screen.png`.

## Default loop, as walked

| Step | Result | Label |
| --- | --- | --- |
| Open sample guide | Title and practice mistake `when you close the page` were present | observed |
| Show me the mistake | After a short wait, that phrase was selected | observed |
| Correct to `as you type` | Save state became **Saved in this browser** | observed |
| See what changed | Revision compare listed 1 change since the starting guide | observed |
| Preview | Corrected sentence appeared on the reader layout | observed |
| Open the help center | New tab opened `/help/save-a-draft/` on the same loopback origin | observed |
| Write my own article | Blank draft, **Who is starting this draft?** | observed |
| Reload own draft | **Reset a shared mailbox password** / **Change a billing email** reopened | observed |
| Article Health on own draft after Preview | **No findings**; review HTML download enabled | observed |
| ZIP export | ZIP contained HTML, JSON, and manifest; inner files used the article title; ZIP name still used `draft-untitled-…` | observed |
| Publish visitor article from the four-step path | Did not happen. Banner said the edit stays in this browser | observed |
| CLI publish of sample-center copy | Exit 0; five articles published; two skipped as not publishable | observed |
| Search published help | `How do I roll back a publish?` returned the rollback article | observed |

## Headed Chromium write-folder walk

| Step | Result | Label |
| --- | --- | --- |
| Playwright headed **Open center folder** | Native picker did not appear. Dialog stayed open | observed |
| System Chrome **Open center folder** | GTK dialog **Select where this site can save changes** | observed |
| Wrong folder | **The center folder has no catalog.json.** | observed |
| Write permission | Chrome asked to let `127.0.0.1:18090` edit files in `my-center` | observed |
| Help center list | Seven articles listed. Writable theme form visible | observed |
| Edit sample publish article | Opening paragraph included **Headed Chromium write check.** | observed |
| **Save center article** | Article and catalog hashes changed. Other six articles unchanged | observed |
| Save toast text | Later current-pin walk read `Saved Publish a help center from Minimus Folio to the my-center folder.` Earlier screenshots left the words unreadable | observed |
| Same-session reopen | Editor showed the paragraph without the saved sentence. Disk still had it | observed |
| Reload | Browser copy without the saved sentence. Folder session gone | observed |
| Reopen folder | **(folder differs)** on two articles. Confirm offered folder copy or browser copy | observed |
| Load folder copy | Saved sentence returned | observed |
| Review on writable article | **1 blocker · 3 suggestions** | observed |
| Article Health drawer on writable article | Current-pin drawer: **Protected source baseline unavailable**. No editable content target | observed |
| **Add to center** on writable folder | Wrote the new article. Toast named the title. Help center list stayed at seven until the folder was opened again | observed |

## Current-pin writable gap walk

| Step | Result | Label |
| --- | --- | --- |
| Pin and demo | `c1a0da0` at `http://127.0.0.1:18110/`. Disposable copy `/tmp/folio-audit-c1a0da0/center/my-center` | observed |
| Native picker | **Select where this site can save changes**. Chrome asked **Allow this site to edit files?** for `127.0.0.1:18110` | observed |
| Edit and save | First paragraph ended **Writable gap walk c1a0da0.** Disk hash of `articles/folio-publish-a-help-center.json` changed. Other six sample articles unchanged | observed |
| Save toast | `Saved Publish a help center from Minimus Folio to the my-center folder.` Toast sat behind the dialog overlay | observed |
| Article Health drawer | **Blocked: 1 blocker · 0 warnings · 3 suggestions**. Blocker **Protected source baseline unavailable**. **This finding has no editable content target.** | observed |
| Review download | Disabled. **1 blocker must be fixed before this download.** | observed |
| **Add to center** | Prompts for Center id `writable-add-check`, Path `/writable-add-check`, Category `Writing`. Disk wrote the article and catalog entry. Editor opened `?draft=writable-add-check` | observed |
| Add toast | `Added "Writable add to center check" to the center. The earlier draft is still in My drafts.` | observed |
| Help center list after add | Still seven articles. After folder reopen, eight articles, including **Writable add to center check** | observed |

## What a person must already have

**Observed from README and this run.** Building from source used Node 24.24.0, Corepack, and pnpm. Serving the demo used Node. Publishing the sample used `node dist-demo/publish-center.mjs`. Serving the public folder used Python `http.server` on loopback.

**Observed.** Node 22.24.0 also printed `Minimus Folio portable demo: http://127.0.0.1:18082/` and served the already-built files. See `evidence/node22-serve.txt`.

**Unverified.** Whether a non-coder can install Node 24, extract a release archive, and keep a terminal open.

**Assumed.** The hosted GitHub Pages demo can show Writer without a local Node install. This audit did not open that host.

## Surfaces that matter for usefulness

**Observed.** **Choose an article** shows My drafts, three starters, more starting points, two extra guides, Import, Reset, Open center folder, and Save center article. Center-folder buttons sit at the bottom of a long dialog (`screenshots/73-choose-footer.png`).

**Observed.** Review holds Article health, Revision compare, comments, activity, Download review file, Markdown, JSON, Storyblok, and, when health is clear, Share the draft.

**Observed.** The sample center catalog lists seven articles. Five are publishable. `folio-review-a-draft` and `folio-share-a-draft` are not. Publish skipped those two (`evidence/publish-report.json`). README says the sample has five guides plus an unpublished draft. Current-pin `helpUrl` is `mailto:hello@minimus.digital`.

**Observed.** Sample center `siteLinks` point at the GitHub Pages demo and minimus.digital. Those are links on the published page, not Writer fetches.

## Boundary checks on the walked path

**Observed.** Writer CSP on the demo included `connect-src 'none'`. The first walk recorded one console 404, matching the later request for unpublished `/review-a-draft/` on the published site, which returned 404.

**Observed.** Empty new draft plus reload returned the starter guide, matching README.

**Observed.** Reset asked `Discard edits and the checkpoint for this draft?` and restored the practice mistake.

**Observed.** The headed write save changed only `articles/folio-publish-a-help-center.json` among the seven article files. Catalog hash also changed. `evidence/hashes-headed-write.txt`.

**Observed.** The current-pin gap walk changed `articles/folio-publish-a-help-center.json` and `catalog.json`, and added `articles/writable-add-check.json`. The other six sample articles stayed identical to the before hashes. `evidence/hashes-c1a0da0-before.txt`, `evidence/hashes-c1a0da0-after.txt`.
