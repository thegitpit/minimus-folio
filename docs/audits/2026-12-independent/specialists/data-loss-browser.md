# Data-loss and browser critic memo

Role: DATA-LOSS AND BROWSER CRITIC  
Pin SHA: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`  
Live URL: https://thegitpit.github.io/minimus-folio/  
Pin walk URL: http://127.0.0.1:4191/ (built from the pin; `app.js` SHA-256 `2272a2be6ac794a151656768fa49c5eb92404b560184ddc4310068a8771bda97`, identical to the live demo bundle)  
Browser: Google Chrome 157.0.8103.50, disposable profiles under `/tmp/folio-audit-first-pass/dataloss/profiles/`  
Viewport: 1440×960  
Date: 2026-12-24  

What was not run:
- Native `showDirectoryPicker` writable-folder flow. Chrome exposes the picker; Playwright cannot complete that native dialog. Writable save through File System Access is unverified.
- OS write denial through a writable directory handle. The read-only walk used **Open center folder read-only** against a chmod `a-w` copy.
- Chrome’s own storage eviction / LRU. Quota was simulated by filling `localStorage`.
- Private browsing, Firefox, WebKit, and a mobile viewport.
- Full live-demo import, library, quota, and center walks. Live demo received a persistence reload and a two-tab overwrite check only.
- ZIP re-import. Folio’s importer accepts `.json`, `.md`, and `.markdown`.

Invented data only. No product code was changed. No commit, push, or PR.

## Claim labels

- **observed**: seen in Chrome against the pin build or the live demo.
- **inferred**: concluded from source plus a matching browser result, or from source where the browser path could not be finished.
- **assumed**: used as a working premise and not independently proved.
- **unverified**: the walk asked for it and the run could not complete it.

## Hypothesis vs finding rule

A source reading is a hypothesis until Chrome shows the same behavior. Source said Folio writes drafts to `localStorage` and never listens for another tab. Chrome then showed the overwrite. Source said files over 2 MB are refused. Chrome then showed the refusal. Findings below are browser results unless marked otherwise.

## Findings

### D-1. Two tabs silently destroy one tab’s saved text. Severity P0. Observed.

Repro on the pin:
1. Fresh Chrome profile. Open http://127.0.0.1:4191/.
2. Choose an article → New blank draft. Title `Mailbox lantern reset for Pier 4`. Body contains `FOLIO-AUDIT-LANTERN-7Q. BASELINE-BOTH-TABS.` Wait for **Saved in this browser**.
3. Open a second tab on the same origin. Both tabs show the baseline.
4. Tab A replaces the body with `TAB-A-ONLY-PHRASE`. Wait for save. Tab B still shows the baseline. No toast, no banner, no dialog.
5. Tab B replaces the body with `TAB-B-ONLY-PHRASE`. Wait for save. Tab A still shows `TAB-A-ONLY-PHRASE`. No warning.
6. Reload Tab A. Tab A now shows `TAB-B-ONLY-PHRASE`. `TAB-A-ONLY-PHRASE` is gone.

The same overwrite happened on the live demo: Tab A’s `LIVE-TAB-A` text disappeared after Tab B saved `LIVE-TAB-B`, with empty toasts.

A visitor who keeps two Folio tabs open loses saved work. Folio still says **Saved in this browser** on both tabs while they disagree. README warns that center-folder tabs take turns saving. Ordinary drafts get no such warning.

Action: treat two-tab editing as unsafe until Folio locks the draft, merges, or blocks the stale tab with a visible conflict.

Evidence: `logs/walk-log.json` (`pin-twotabs`, `live-smoke`), `screenshots/pin-twotab-a-reload.png`.

### D-2. A full `localStorage` quota drops the latest edit after reload. Severity P1. Observed.

Repro on the pin:
1. Create a draft whose body is `Quota base FOLIO-AUDIT-LANTERN-7Q-QUOTA.`
2. Fill `localStorage` until `QuotaExceededError` (25 × 200 KiB keys, then 28 × 4 KiB keys).
3. Replace the body with a ~240,000-character overflow that includes `QUOTA-HUGE`.
4. Save state becomes **Unsaved · save unavailable**. Toast: `Browser-local save is unavailable in this context.`
5. Reload. The overflow text is gone. The earlier saved base is back. Save state returns to **Saved in this browser**.

Folio does warn at save time. After reload the warning is gone and the page looks saved. A visitor who misses the toast, or who reloads to “see if it stuck,” loses the overflow text.

A smaller edit after a partial fill still saved. The loss appears when the new draft payload cannot fit.

Action: keep the failed-save state visible after reload, and tell the visitor to download before closing the tab.

Evidence: `logs/remaining-log.json` (`storage-quota-tight`), `screenshots/quota3-after-huge.png`.

### D-3. Importing the HTML review file creates a fake restored draft. Severity P1. Observed.

README says an HTML review report cannot restore a draft. The importer still accepted `minimus-folio-mailbox-lantern-reset-for-pier-4-review-bundle-v1.html`. Toast: `Imported Markdown "minimus folio mailbox lantern reset for pier 4 review bundle v1.html" into My drafts.` The editor then showed the HTML source, including `<!doctype html>`.

A visitor who downloads the HTML review file and later imports it gets a new draft full of markup. That looks like a restore and is not one.

Action: refuse `.html` on import, with a sentence that the HTML report cannot restore a draft.

Evidence: `logs/followup-log.json` (`import-limits`), `screenshots/import2-minimus-folio-mailbox-lantern-reset-for-pier-4-review-bundle-v1-html.png`.

### D-4. Markdown backup drops comments and decision notes. Severity P1. Observed.

A comment `Invented reviewer note: confirm the brass key timing.` survived JSON export and JSON re-import. The same comment was absent from the Markdown file and from the Markdown re-import. Review copy already says Markdown leaves notes out. A visitor who downloads only Markdown as the keep-copy loses the notes.

JSON re-import asked: `Replace the saved draft in "Pier 4 comment lantern" with "Pier 4 comment lantern"?` Confirm restored the comment.

Action: if Markdown is offered as a recovery file, say on the download control that comments stay behind.

Evidence: `downloads/comments-minimus-folio-pier-4-comment-lantern-review-data-v1.json`, `downloads/comments-minimus-folio-pier-4-comment-lantern.md`, `screenshots/comments-json-reimport.png`, `screenshots/comments-md-reimport.png`.

### D-5. Local “Started by” skip toast covers the 50-draft eviction notice. Severity P2. Observed on the pin host.

Creating the 51st named draft produced: `Created a new blank draft. Removed "Lantern library 01" to keep the 50 newest drafts.` Skipping the local **Who is starting this draft?** prompt immediately replaced that toast with `Saved this draft as started in Writer.` Library count stayed 50. `Lantern library 01` and `FOLIO-AUDIT-LANTERN-7Q-LIB-1` were gone. Drafts 02 through 51 remained.

The hosted demo does not ask who started the draft, so this cover-up is a local/self-hosted problem. Live eviction-toast visibility is unverified.

Action: keep the removal notice on screen after the started-by prompt.

Evidence: `logs/followup-log.json` (`library-named-eviction`, `library-profile-probe`), `screenshots/library2-after-51.png`.

### D-6. Writable center-folder save through the native picker is unverified. Severity U.

Chrome reported `showDirectoryPicker`. **Open center folder** did not raise a Playwright file chooser. The native picker was not completed. Read-only open, edit, download, and recovery were observed (see held-up list).

### D-7. Reset and site-data wipe destroy the in-browser draft. Severity P2. Observed.

**Reset current draft** asked `Discard edits and the checkpoint for this draft?` After confirm, title and body were empty, save state **Not saved**, toast `Draft reset`. Clearing origin storage left only `folio.demo.guides.existing.revision-baseline` and reopened the starter guide. In both cases a previously downloaded Markdown file restored the invented recovery sentence.

This matches the README warning. The visitor can recover only if a file was downloaded first.

Evidence: `logs/remaining-log.json` (`recovery`), `screenshots/recovery3-after-reset-editor.png`, `screenshots/recovery3-after-wipe-import.png`.

## Import limits (observed)

| File | Size | Result |
| --- | --- | --- |
| `pier4-lantern.md` | 93 B | Imported. Title and body restored. |
| `pier4-lantern.json` | 229 B | Imported Tiptap JSON as a new draft. |
| `under-2mb.md` | 1,200,016 B | Imported. |
| `over-2mb.md` | 2,400,013 B | Refused: `This file is larger than 2 MB and cannot be imported.` Open draft unchanged. |
| `over-2mb.json` | 2,097,237 B | Same 2 MB refusal. |
| `malformed.json` | 18 B | `That file is not valid JSON.` |
| `empty.md` | 0 B | `The selected Markdown file is empty.` |
| `array.json` | 7 B | `Expected a JSON object exported from Minimus Folio, Tiptap, or Storyblok.` |
| HTML review file | 15,053 B | Accepted as Markdown. See D-3. |

The 2 MB refusal held for both Markdown and JSON.

## Export and re-import (observed)

After Preview refresh, Article Health was clear on the invented lantern draft. Folio downloaded:
- Markdown
- HTML review file
- JSON review data
- ZIP containing JSON, HTML, and `manifest.json`

JSON re-import restored title and body. With a real comment present, JSON also restored the comment and the **Started by** decision note. Markdown re-import restored title and body and dropped the comment.

## Read-only folder (observed, with picker limit)

Playwright opened the chmod `a-w` copy of `demo/sample-center` through **Open center folder read-only**. Folio listed the seven sample articles and said the folder is read-only for `theme.json`. After editing **Save a draft in Minimus Folio**, **Save center article** downloaded `folio-save-a-draft.json` and asked to place it back in the folder. The on-disk article file was unchanged. The downloaded JSON contained `Invented read-only save probe FOLIO-AUDIT-LANTERN-7Q-ROSAVE.` Reload kept that sentence in the browser. Markdown download also carried the earlier read-only edit.

The visitor can recover the article text from the browser copy, the downloaded review JSON, or Markdown. The folder itself stays untouched.

## Storage keys (observed)

After a saved custom draft, `localStorage` held:
- `folio.demo.guides.demo-path.v1`
- `folio.demo.guides.draft-library.v1`
- `folio.demo.guides.draft-summary.v1`
- `folio.demo.guides.<draft-id>.tiptap-v1`
- `folio.demo.guides.<draft-id>.title`
- `folio.demo.guides.<draft-id>.workflow`
- `folio.demo.guides.existing.revision-baseline`

No `sessionStorage` keys. No secrets. After a local image file was chosen, IndexedDB opened `folio.demo.guides-local-images-v1`. `navigator.storage.estimate()` reported a 10 GiB quota and usage 0, which does not describe `localStorage` fill.

## Strongest case Folio is not useful enough to recommend

A visitor can keep a draft across reload in one tab. That is the easy path. The keep-the-draft claim fails as soon as the same profile opens a second tab. Folio saves both tabs, shows **Saved in this browser** on both, and later reload keeps only the last writer. The lost tab’s saved sentence is gone, with no warning. Browser-local storage is the only copy unless the visitor already downloaded a file. Two-tab silent overwrite is enough to withhold a recommendation for anyone who drafts in more than one tab, which is ordinary browser use.

Quota overflow and HTML “restore” make the same product worse: the latest text can vanish after reload, and the HTML review file can be imported as a fake draft.

## Evidence that would change that verdict

- Two tabs on one draft either share one live document or stop the stale tab with a conflict the visitor must resolve. Reload after mixed edits keeps both tabs’ intended text, or names the discarded text.
- Import refuses `.html` and says the review report cannot restore a draft.
- A failed quota save stays visible after reload, and the overflow text is still recoverable from the open tab or a download prompt.
- Markdown download states that comments and decision notes stay out of that file.

## What held up

- Fresh profile, invented draft, reload: title and `FOLIO-AUDIT-LANTERN-7Q` stayed. Live demo reload did the same.
- Files under 2 MB imported. Files over 2 MB were refused. Malformed JSON, empty Markdown, and a JSON array were refused. The open draft stayed put.
- Article Health allowed Markdown, HTML, JSON, and ZIP on the invented draft after Preview refresh.
- JSON carried comments and decision notes back onto the draft. Markdown restored the article text.
- The library kept 50 drafts and removed the oldest named draft, with a removal sentence in the create toast.
- Read-only folder open, edit, download, and text recovery worked. The folder files did not change.
- Reset and site-data wipe removed the in-browser draft. A previously downloaded Markdown file restored it.
- Storage keys stayed under `folio.demo.*`. No secrets appeared.

## Evidence list

Logs:
- `/tmp/folio-audit-first-pass/dataloss/logs/walk-log.json`
- `/tmp/folio-audit-first-pass/dataloss/logs/followup-log.json`
- `/tmp/folio-audit-first-pass/dataloss/logs/remaining-log.json`

Scripts used for the walk:
- `/tmp/folio-audit-first-pass/dataloss/walk.mjs`
- `/tmp/folio-audit-first-pass/dataloss/followup.mjs`
- `/tmp/folio-audit-first-pass/dataloss/remaining.mjs`

Screenshots:
- `screenshots/pin-01-fresh.png`
- `screenshots/pin-02-created.png`
- `screenshots/pin-03-reload.png`
- `screenshots/live-reload.png`
- `screenshots/pin-twotab-a-open.png`
- `screenshots/pin-twotab-b-open.png`
- `screenshots/pin-twotab-a-after-b.png`
- `screenshots/pin-twotab-b-after-b.png`
- `screenshots/pin-twotab-a-reload.png`
- `screenshots/import2-pier4-lantern-md.png`
- `screenshots/import2-pier4-lantern-json.png`
- `screenshots/import2-under-2mb-md.png`
- `screenshots/import2-over-2mb-md.png`
- `screenshots/import2-over-2mb-json.png`
- `screenshots/import2-malformed-json.png`
- `screenshots/import2-empty-md.png`
- `screenshots/import2-array-json.png`
- `screenshots/import2-minimus-folio-mailbox-lantern-reset-for-pier-4-review-bundle-v1-html.png`
- `screenshots/export-review-dialog.png`
- `screenshots/export-package-drawer.png`
- `screenshots/reimport-json.png`
- `screenshots/reimport-md.png`
- `screenshots/comments-added.png`
- `screenshots/comments-json-reimport.png`
- `screenshots/comments-md-reimport.png`
- `screenshots/library-50.png`
- `screenshots/library-51.png`
- `screenshots/library-dialog-after-51.png`
- `screenshots/library2-after-51.png`
- `screenshots/center-articles-dialog.png`
- `screenshots/center-readonly-opened.png`
- `screenshots/center-readonly-edited.png`
- `screenshots/center-readonly-save.png`
- `screenshots/center2-save-readonly.png`
- `screenshots/recovery3-after-reset-editor.png`
- `screenshots/recovery3-after-md-import.png`
- `screenshots/recovery3-after-wipe.png`
- `screenshots/recovery3-after-wipe-import.png`
- `screenshots/quota-after-edit.png`
- `screenshots/quota3-after-huge.png`
- `screenshots/quota3-after-new.png`
- `screenshots/idb2-after-image.png`

Downloads:
- `downloads/minimus-folio-mailbox-lantern-reset-for-pier-4.md`
- `downloads/minimus-folio-mailbox-lantern-reset-for-pier-4-review-data-v1.json`
- `downloads/minimus-folio-mailbox-lantern-reset-for-pier-4-review-bundle-v1.html`
- `downloads/minimus-folio-draft-untitled-my2129xa-review-bundle-c77bc23e00467719.zip`
- `downloads/comments-minimus-folio-pier-4-comment-lantern.md`
- `downloads/comments-minimus-folio-pier-4-comment-lantern-review-data-v1.json`
- `downloads/center2-folio-save-a-draft.json`
- `downloads/center-recovery-minimus-folio-save-a-draft-in-minimus-folio.md`
- `downloads/recovery3-minimus-folio-lantern-recovery-draft.md`

Import fixtures:
- `imports/pier4-lantern.md`
- `imports/pier4-lantern.json`
- `imports/under-2mb.md`
- `imports/over-2mb.md`
- `imports/over-2mb.json`
- `imports/malformed.json`
- `imports/empty.md`
- `imports/array.json`
- `imports/pixel.png`
