# Prior reviews

Every review named for second pass is listed. Status is one of: confirmed on the pin, repaired since that review, still open, rejected, or unverified.

Pin: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`

These documents were claims to disprove. First-pass specialists did not read them.

## PR 45 — research and review debt list

Merged 18 Dec 2026. File: `reports/research-debt/README.md`

| Claim | Status | Pin evidence |
| --- | --- | --- |
| Folio still owes demand, buyer, Node-wall, local-only, README, security, and data-loss runs | still open | `reports/research-debt/runs/` was not present. This audit ran four of those questions fresh under `research/`. Most of the list remains unrun. |
| Hard boundary is not up for debate in those runs | confirmed on the pin | Browser walks kept `connect-src 'none'`. This audit did not relax the boundary. |

## PR 50 — two-minute demo for new visitors

Merged 23 Dec 2026.

| Claim | Status | Pin evidence |
| --- | --- | --- |
| Four steps: correct the sentence, see the change, preview, open the sample help center | confirmed on the pin | Coordinator finished the live path. Step 4 opened `/minimus-folio/help/save-a-draft/`. `evidence/rerepro/shots/demo-end.png` |
| The visitor's own edit is not published, and the step says so | confirmed on the pin | Banner: **Your own edit stays in this browser.** The usefulness gap remains. F-02. |
| Four-step path is tested in Chromium, Firefox, and WebKit | unverified | This machine's `npm run verify` skipped Firefox and WebKit. CI claim was not re-read from Actions logs. |

## PR 57 — a review short enough to read before approving

Merged 23 Dec 2026.

| Claim | Status | Pin evidence |
| --- | --- | --- |
| `review --short` prints the change as plain text with the approve command | confirmed on the pin | Inbox draft `inbox-getting-started` printed title, address, category, body line, and `Approve: ... --revision 032e7a1658c2`. |
| A new article shows its approval command with its full text | confirmed on the pin | Same short review. |
| Short review replaces the need for a 674-line JSON read | confirmed on the pin | Short output for one new article was a few lines. JSON review was not re-timed. |

This CLI path still requires Node and a terminal. That does not undo the short-review repair.

## PR 59 — visitors can finish and find their own drafts

Merged 24 Dec 2026.

| Claim | Status | Pin evidence |
| --- | --- | --- |
| My drafts articles can be marked ready and downloaded | confirmed on the pin | Invented own draft: Article Health **No findings**, **Download review file** enabled. `evidence/rerepro/shots/own-review.png` |
| Folio reopens the last saved own draft | confirmed on the pin | First-pass writer. Bare URL restore worked. Toast still calls the draft a guide. |
| Empty draft is not reopened | unverified | Coordinator did not re-walk an empty draft restore. |
| Hosted demo does not ask who is starting a draft | confirmed on the pin | First-pass writer. Local pin still asks. |
| CHANGELOG: before this, Article Health blocked My drafts with protected-source baseline unavailable | repaired since that review | Own-draft download worked on this pin. Center articles opened read-only are still blocked. F-04. |

PR 59 repaired the My drafts finish path. It did not repair **Blank article**, two-tab loss, or publish.

## PR 60 — ready line kept clear of the save time on phones

Merged 24 Dec 2026. Merge commit `43c792f`.

| Claim | Status | Pin evidence |
| --- | --- |
| On a phone, the ready line no longer covers the save time | confirmed on the pin | First-pass accessibility: ready line boxes did not overlap Write, Preview, Review, Saved, or Menu at 390×844. |
| Numbered list spoken name starts with the words on it | unverified | No screen reader was run. |

PR 60 did not keep the Preview receipt or Menu from covering the article title. F-10, F-11.

## PR 61 — four-specialist usefulness audit

Merged 24 Dec 2026 at 20:26:24Z. Merge commit `8880e9f`. Earlier product pin `43c792f`. Packet: `docs/audits/roadmap-independent/`. URL: https://github.com/thegitpit/minimus-folio/pull/61

This audit did not merge PR 61. It was already on `main` when this pin was taken. This folder sits beside that packet and does not overwrite it.

PR 61 did not open the live GitHub Pages demo. This audit did. Live assets matched the pin build.

| PR 61 finding | Status | Fresh repro on this pin |
| --- | --- | --- |
| High: default loop does not publish the visitor's article | confirmed on the pin | F-02. Live four-step path. Sample help article opened. Visitor edit stayed in the browser. |
| High: publish remains a CLI step | confirmed on the pin | F-03. Coordinator ran `publish-center.mjs` on a disposable sample copy. Browser walk never wrote a public directory. |
| High: read-only sample center articles can be blocked from review download | confirmed on the pin | F-04. **Protected source baseline unavailable**. Download disabled. |
| Medium: Add to center says open the folder even after a read-only open | still open | Coordinator re-walked only the no-folder case. First-pass publisher saw the read-only case. F-12 is narrowed to the missing writable-folder prerequisite. It does not claim the hosted demo cannot open a folder. |
| Medium: Choose an article is taller than the first viewport | still open | First-pass publisher: Share the draft sits below the fold. Coordinator did not remeasure fold height. |
| Medium: Firefox has no `showDirectoryPicker` | unverified | Firefox was not run in this audit. |
| Medium: headed write-capable folder save unverified | repaired since that review | PR 62 recorded a headed Chrome write save. This audit re-walked it on pin `8880e9f`: disk hashes changed, invented sentence landed in the article JSON. See PR 62 below. |
| Medium: README is too long for a first publish | confirmed on the pin | F-19. README still 497 lines. |
| Low: ZIP name can stay untitled after rename | still open | First-pass publisher. Coordinator did not re-download that ZIP. |
| Low: health copy disagrees about unchecked items | still open | Coordinator health drawer: `0 check types could not be checked` while suggestions remained. |
| Low: How-to template keeps Prompt text | unverified | Not re-walked. |
| Low: first screen says Not saved on the sample | confirmed on the pin | First-pass writer. Phone first load also showed **Not saved**. |
| Low: catalog has seven articles; README says five guides plus an unpublished draft | still open | Publish skipped two drafts. README sample sentence still under-counts. |
| Low: Review can sit on Preparing review file | unverified | Coordinator waited for health to settle. |

PR 61 verdict that a non-coder cannot finish publishing from the default path: **confirmed on the pin**.

PR 61 claim that drafting, review, health, and export work in a running Writer: **confirmed on the pin** for My drafts articles. **Rejected** as a general center-article claim, because F-04 still blocks read-only sample articles.

## PR 62 — headed Chromium write-folder walk

Merged 24 Dec 2026 at 1:02 PM PT. Merge commit `4505b1d314f18f91ee4124ebabe00a0249914b66`. URL: https://github.com/thegitpit/minimus-folio/pull/62

This is second-pass evidence only. First pass was not restarted. Product code at `4505b1d` matches pin `8880e9f`. This audit did not overwrite `docs/audits/roadmap-independent/`.

| PR 62 claim | Status | Fresh repro on product pin `8880e9f` |
| --- | --- | --- |
| Headed Google Chrome can open a disposable center with write permission and **Save center article** writes the edited article to disk | confirmed on the pin | Toast: `Saved Publish a help center from Minimus Folio to the my-center folder.` Article hash changed. Invented sentence present once on disk. Other six articles unchanged. `evidence/headed-write/` |
| Playwright headed Chromium still does not present a native picker | unverified | This audit did not re-run the Playwright picker probe. Earlier Playwright walks in this audit also did not complete a write picker. |
| Same-session reopen shows the paragraph from before the save | confirmed on the pin | F-23. Reopen toast said the article opened from the folder. Editor lacked `Independent audit write check.` |
| Writable Review still shows 1 blocker | confirmed on the pin | Review badge 1. Article health `1 blocker · 3 suggestions`. |
| Finding 7 closed | confirmed on the pin | Write save observed. That does not close F-23 or F-04. |

## PR 63 — cross-product claims note

Merged 24 Dec 2026 at 1:10 PM PT. Merge commit `ec334b303e660a27ae1012708f49ea7028d22ba1`. URL: https://github.com/thegitpit/minimus-folio/pull/63

Not first-pass evidence. Not used as a finding source. This audit did not merge it. Status: unverified as a review of this product pin. Product code did not change.

## CHANGELOG Unreleased claims checked on the pin

| CHANGELOG claim | Status |
| --- | --- |
| My drafts can be marked ready and downloaded; protected-source block lifted for those drafts | confirmed on the pin for a new custom draft |
| Folio reopens the last saved own draft | confirmed on the pin |
| Hosted demo does not ask who is starting a draft | confirmed on the pin |
| Four-step path | confirmed on the pin |
| Phone ready line | confirmed on the pin for that line only |
| `review --short` | confirmed on the pin |
