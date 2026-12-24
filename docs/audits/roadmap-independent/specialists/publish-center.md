# Specialist memo: center folder and publish

Label key: **observed**, **inferred**, **assumed**, **unverified**.

## Observed

- CLI publish of `/tmp/folio-audit-43c792f/center/my-center` to a disposable output succeeded. Five articles published. Two skipped as `not publishable`. `evidence/publish-report.json`
- Published home search for `How do I roll back a publish?` returned the rollback article. `screenshots/21-published-help-search.png`
- Bundled `/help/` search for `How do I check for broken links?` returned **Check and approve a help center update**. A nonsense query showed **No articles match that search.**
- Unpublished `/review-a-draft/` on the CLI output returned 404.
- Chromium **Choose an article** lists **Open center folder**, **Open center folder read-only**, and **Save center article** at the bottom of the dialog. `screenshots/73-choose-footer.png`
- Read-only open of the disposable sample copy listed seven center articles and a read-only theme form. `screenshots/74-center-opened.png`
- **Add to center** with no folder, and after that read-only open, toasted **Open the center folder before adding a draft to it.**
- Opening **Publish a help center from Minimus Folio** from the folder worked. Review then listed five **Not approved** rows. `screenshots/90-center-publish-article.png`, `screenshots/91-center-review.png`
- **Save center article** on the read-only folder asked to download replacement files into `my-center`. The confirm was dismissed. `screenshots/94-save-center-footer.png`
- Firefox footer omitted **Open center folder read-only** and showed **Check review file** and **Check catalog file**. **Open center folder** opened a file chooser. `screenshots/83-firefox-footer.png`
- Headless Chromium **Open center folder** did not complete a write picker.
- Playwright headed Chromium **Open center folder** did not present a native picker. `screenshots/95-playwright-headed-no-picker.png`
- Headed Google Chrome **Open center folder** opened **Select where this site can save changes**. After **Allow this site to edit files?**, Help center listed seven articles from the disposable `my-center` copy. `screenshots/96-gtk-folder-picker.png`, `screenshots/113-c1a0da0-picker.png`, `screenshots/114-c1a0da0-permission.png`
- **Save center article** then changed `articles/folio-publish-a-help-center.json` and `catalog.json` on disk. The other six articles stayed identical to `demo/sample-center`. `evidence/headed-write-saved-article.json`, `evidence/hashes-headed-write.txt`, `evidence/hashes-c1a0da0-after.txt`
- Current-pin save toast: `Saved Publish a help center from Minimus Folio to the my-center folder.` The toast sat behind the dialog overlay. `evidence/save-toast-recapture.json`, `screenshots/117-c1a0da0-save-toast-behind-overlay.png`
- Same-session reopen of that article showed the paragraph without the saved sentence. Disk still held **Headed Chromium write check.** `screenshots/104-same-session-reopen-old-text.png`
- After reload, reopening the folder listed **(folder differs)**. Loading the folder copy restored the saved sentence. `screenshots/106-folder-differs-list.png`, `screenshots/108-loaded-folder-copy.png`
- **Add to center** on the writable current-pin folder asked for Center id, Path, and Category. It wrote `articles/writable-add-check.json`, added the catalog entry, opened `?draft=writable-add-check`, and toasted `Added "Writable add to center check" to the center. The earlier draft is still in My drafts.` `screenshots/123-c1a0da0-add-toast.png`, `evidence/c1a0da0-added-article.json`
- Immediately after that add, Help center still listed seven articles. After the folder was opened again, the list showed eight, including **Writable add to center check**. `screenshots/124-c1a0da0-list-stale-after-add.png`, `screenshots/125-c1a0da0-list-after-reopen.png`

## Inferred

- A person who can run the README commands can publish the sample.
- A person who only uses the four-step demo never reaches those commands.
- Read-only open is an inspection path plus a manual file-replace path, not a one-click publish.
- The same-session reopen likely used an in-memory folder copy from the first open, because disk still had the saved sentence.
- The stale Help center list after add likely used the in-memory article list from the first folder open.

## Unverified

- `--require-approval` publish of this sample copy. The standalone publish used here did not pass that flag, and the five publishable articles installed.

## Failed evidence kept

- Save toast screenshots left the words dimmed. `screenshots/102-save-toast-unreadable.png`, `screenshots/117-c1a0da0-save-toast-behind-overlay.png`
- First gap-walk picker Enter after a trailing slash did nothing. `screenshots/126-ec334b3-picker-enter-nothing.png`
- Current-pin CDP and missed xdotool clicks did not open the picker. `evidence/walk7-failed.txt`

## Usefulness note

Publish exists. It is a local operator workflow. Headed Chrome can save one article into a writable center folder and can add a draft to that folder. The default Writer loop does not carry a non-coder through publish. Same-session reopen can hide a save that is already on disk. After add, the Help center list can hide an article that is already on disk.
