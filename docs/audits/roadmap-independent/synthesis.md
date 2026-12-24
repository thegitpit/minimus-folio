# Synthesis

Question: What has to happen for Minimus Folio to be more useful, judged without the roadmap?

## Verdict

Folio is already useful as a local Writer: a person can correct a guide, write a short article, preview it, read Article Health, and download a review file. That loop worked on a disposable Chromium session at `http://127.0.0.1:18080/`.

Folio is not yet useful as a complete help-article path for a non-coder. The default demo ends at a bundled help center. The visitor's edit stays in the browser. Publishing a center still needs a folder, Node, and a terminal. A sample center article opened read-only cannot download a review file, because Article Health reports **Protected source baseline unavailable**. A later headed Chrome walk wrote a center article to disk, then same-session reopen showed the paragraph from before the save.

On the current pin, the writable Article Health drawer showed the same blocker. **Add to center** wrote a new article to the writable folder, then left the Help center list at seven articles until the folder was opened again.

What has to happen is product work on that last mile, plus clearer folder states. The browser-local boundary can stay.

## Ranked findings

| # | Severity | Status | Evidence | Recommended action |
| --- | --- | --- | --- | --- |
| 1 | High | Open | Four-step path ends with **Open the help center** at `/help/save-a-draft/` and the sentence **Your own edit stays in this browser.** `screenshots/04-preview.png`, `screenshots/06-demo-done.png`, `evidence/walk-log.json` | Make the default loop either publish the visitor's article or say plainly that publish is a later local step. Do not let **That is Folio** stand for a finished help article. |
| 2 | High | Open | README publish path is copy folder, open folder, save article, run `publish-center.mjs`, serve the output. CLI publish of a disposable sample copy succeeded. Browser walk never produced a public page from the visitor draft. `evidence/publish-report.json` | Give a non-coder a publish path they can finish, or document Folio as a tool for people who can run Node. Keep the static, local publisher. |
| 3 | High | Open | Unedited sample center article **Publish a help center from Minimus Folio**, opened from a read-only folder, showed **Protected source baseline unavailable**. Review download stayed off. **Go to content** had no editable target. `screenshots/93-center-health-unedited.png`, `screenshots/91-center-review.png`. On the writable current-pin open, the Article Health drawer showed the same blocker, **1 blocker · 0 warnings · 3 suggestions**, and Review download stayed off with **1 blocker must be fixed before this download.** `screenshots/119-c1a0da0-health-header.png`, `screenshots/120-c1a0da0-health-blocker.png`, `screenshots/122-c1a0da0-review-download-blocked.png`, `evidence/health-writable-c1a0da0.txt` | Let a center article that Folio itself stored be health-checked and exported. A blocker with no place to go leaves the person stuck. |
| 4 | Medium | Open | **Add to center** with no folder, and again after a read-only folder was open, both said **Open the center folder before adding a draft to it.** The second time the folder was already listed. `screenshots/74-center-opened.png`, `evidence/walk4-log.json`. On the writable current-pin folder, **Add to center** asked for Center id, Path, and Category, wrote `articles/writable-add-check.json`, and toasted `Added "Writable add to center check" to the center. The earlier draft is still in My drafts.` `screenshots/123-c1a0da0-add-toast.png`, `evidence/c1a0da0-added-article.json` | Say whether the folder is missing, read-only, or ready. Offer the read-only download path when write access is absent. Keep the writable add path that already works. |
| 5 | Medium | Open | **Choose an article** is taller than the first viewport. Center buttons and the Add to center message sit below the fold. `screenshots/08-choose-article.png`, `screenshots/72-add-no-folder.png`, `screenshots/73-choose-footer.png` | Put the next publish action and its error where the person is looking. |
| 6 | Medium | Open | Firefox has no `showDirectoryPicker`. Footer showed **Open center folder**, **Check review file**, and **Check catalog file**. **Open center folder read-only** was hidden. Clicking Open center folder opened a file chooser. `screenshots/83-firefox-footer.png`, `evidence/walk4-log.json` | Keep Firefox on the read-only plus download path, and label it that way. Do not hide the only honest read-only control. |
| 7 | Medium | Closed | Headed Google Chrome opened a disposable `my-center` copy, asked **Allow this site to edit files?**, listed seven articles, and **Save center article** changed the article and catalog hashes on disk. The other six articles stayed identical to `demo/sample-center`. Playwright headed Chromium still did not present a native picker. The current-pin save toast read `Saved Publish a help center from Minimus Folio to the my-center folder.` `screenshots/96-gtk-folder-picker.png`, `screenshots/113-c1a0da0-picker.png`, `evidence/save-toast-recapture.json`, `evidence/hashes-c1a0da0-after.txt` | Treat headed Chrome write-folder save as observed. Keep Playwright and headless picker failure as automation evidence, not as the first-time Chrome path. |
| 8 | Medium | Open | README is 48,765 bytes. Portable `README.txt` is 10,898 bytes. Publish, inbox, approval, rollback, and generators share one README. | Split the first-run path from the local workflow reference so a new user can finish one article without reading the generator catalog. |
| 9 | Low | Open | After Preview, an own draft reached **No findings** and downloaded HTML. The ZIP filename stayed `minimus-folio-draft-untitled-my205jfr-review-bundle-….zip` while inner files used `reset-a-shared-mailbox-password`. `evidence/downloads/` | Name the ZIP from the article title, as the HTML download already does. |
| 10 | Low | Open | Article Health said **0 check types could not be checked** and also **Could not be checked (4 items)**. The four items were support and reference checks that did not apply. The writable current-pin drawer repeated both sentences. `screenshots/52-unchecked-expanded.png`, `screenshots/121-c1a0da0-health-unchecked.png` | Use one phrase for checks that do not apply, and keep **could not be checked** for checks that failed to run. |
| 11 | Low | Open | How-to template kept **Prompt.** placeholder text. Health reported 10 suggestions and 0 blockers. Download stayed enabled. `screenshots/80-howto.png`, `screenshots/81-howto-health.png` | Treat leftover template prompts as blockers, or keep them from looking like finished article text. |
| 12 | Low | Open | Fresh starter Review showed **Not saved** while the guide was already on screen. `screenshots/01-first-screen.png`, `screenshots/30-fresh-starter-review.png` | Say **Saved in this browser** or **Unchanged sample** so the first save line is not read as data loss. |
| 13 | Low | Open | Catalog has seven articles and two unpublished drafts. README says five guides plus an unpublished draft. Publish skipped both unpublished files. | Align the sample-center sentence with the catalog. |
| 14 | Low | Open | Review download can sit on **Preparing review file…** if opened immediately. After health settled, starter and own-draft downloads enabled. First walk preserved the unsettled state. `screenshots/09-review-starter.png`, `screenshots/15-review-own.png` | Keep the waiting label, and make sure a stuck prepare cannot look like a permanent block. |
| 15 | Medium | Open | After the headed write save, same-session reopen of **Publish a help center from Minimus Folio** showed the paragraph without **Headed Chromium write check.** Disk still held that sentence. Reload kept the browser copy without the sentence. Reopening the folder listed **(folder differs)** and loading the folder copy restored the saved sentence. `screenshots/104-same-session-reopen-old-text.png`, `screenshots/105-reload-browser-copy-old-text.png`, `screenshots/106-folder-differs-list.png`, `screenshots/108-loaded-folder-copy.png` | After **Save center article**, opening that article again from the same folder should show the saved text, or say that the browser copy is older than the folder. |
| 16 | Medium | Open | After **Add to center** wrote `writable-add-check` to disk, **Choose an article** still listed the original seven Help center articles. Opening the same folder again listed eight, including **Writable add to center check**. `screenshots/124-c1a0da0-list-stale-after-add.png`, `screenshots/125-c1a0da0-list-after-reopen.png`, `evidence/c1a0da0-catalog-last-entry.json` | After a successful add, refresh the Help center list so the new article is there without opening the folder again. |
| 17 | Low | Open | After **Save center article**, the toast sat behind the **Choose an article** overlay. Full-window screenshots left the words dimmed. The live toast text was still `Saved Publish a help center from Minimus Folio to the my-center folder.` `screenshots/117-c1a0da0-save-toast-behind-overlay.png`, `evidence/save-toast-recapture.json` | Show the save toast where the person can read it while the dialog is still open, or close the dialog after a successful save. |

## Non-coder scorecard

| Job | Can a non-coder finish it on the default path? | Label |
| --- | --- | --- |
| Draft | Yes, after Folio is running in the browser | observed |
| Review | Yes, in Review and Revision compare | observed |
| Health-check | Yes for starter and own drafts. No for the sample center article opened read-only or writable. The writable drawer showed **Protected source baseline unavailable** | observed |
| Export | Yes for starter and own drafts after health settles. ZIP name can still say untitled. Writable center-article review download stayed off | observed |
| Add a draft to a writable center folder | Yes on headed Chrome after write permission. The Help center list stayed stale until the folder was opened again | observed |
| Publish | No, not from the default UI loop. Headed Chrome can save one article into a writable center folder | observed for the UI stop and the folder save; inferred that Node and a terminal remain required to publish |

## What this audit did not do

- It did not change product code, roadmap status, or serving hosts.
- It did not open the live GitHub Pages demo.
- It did not interview a non-coder. The non-coder judgment is inferred from the walked UI, the README, and the CLI publish step.
- Human acceptance stays separate from merge.
