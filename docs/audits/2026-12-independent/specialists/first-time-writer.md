# First-time writer memo — Minimus Folio

Role: FIRST-TIME WRITER specialist, roadmap-independent usefulness audit. Isolated. Product code was not changed. No commit, push, merge, PR, contact, post, or signup. Invented Northwind Desk content only.

Pin SHA: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`
Checkout: `/agent/repos/minimus-folio` on `cursor/2026-12-independent-audit-8c3f`
Live demo: https://thegitpit.github.io/minimus-folio/
Live help: https://thegitpit.github.io/minimus-folio/help/
Local pin: `node build.mjs` with Node v24.24.0, then `dist-demo` served at `http://127.0.0.1:4188/`

Browser: Google Chrome 157.0.8103.50 (`/usr/local/bin/google-chrome`)
Window: 1440×900. Inner viewport: 1408×771. Device pixel ratio 1.
Profiles: fresh Chrome user-data dirs with cleared storage for the live demo-path walk, the live dismiss walk, and the local pin walk.

Live `app.js` and `index.html` SHA-256 hashes matched the pin `dist-demo` build at check time:
- `app.js` `2272a2be6ac794a151656768fa49c5eb92404b560184ddc4310068a8771bda97`
- `index.html` `af2ebffc9b89e9e48a1bae139bfbc03965f829b739d392285b444c4d140ee120`
Live `Last-Modified` was `Thu, 24 Dec 2026 20:30:50 GMT`. The first live screenshots started at 20:28 UTC, before that timestamp. Every finding below was reproduced on the local pin after that.

## What was not run

Firefox, WebKit, mobile viewport, private window, cleared-storage recovery after a finished walk, import, Duplicate current, New support draft, center-folder publish, screen reader pass, What’s new, offline after first load, and the 50-draft library cap. Help pages other than the save-a-draft page opened by the demo path. Forbidden audit folders, changelog, GitHub issues/PRs, and other specialists’ files.

The first local pin walk (`60`–`74`) mixed title and body text because of automation focus. Those files stay in the evidence folder. Own-article title claims use the clean pin walk (`80` onward).

## Claim labels

- observed: seen in the browser on the live demo or the local pin, with a screenshot or text dump
- inferred: concluded from observed UI plus product source
- assumed: taken as given for the walk setup
- unverified: not walked

Assumed: a first-time writer uses one Chrome profile, one address, and the buttons the first screen shows.

## Answer

Yes, on the path the help text and the finished demo path name. A person can open the demo, finish or dismiss the two-minute steps, start **New blank draft**, type a title and a sentence, wait for **Saved in this browser**, reload, and see the draft again. A second draft can be started. **Choose an article → My drafts** finds the first draft. An untitled draft with a sentence stays listed as **Untitled article**. Closing the tab and opening the same draft URL brings that draft back. Opening the bare demo URL brings back the last saved own draft.

The same person can also start **Blank article** under **More starting points**. That draft saves and reloads. It does not appear in **My drafts**. After save, its starter card still says **Empty document**. That is the weak path.

## Findings

### W-1 — Saved Blank article is missing from My drafts and still labeled Empty document

Severity: P1
Status: confirmed on pin
Claim: observed

A first-time writer who expands **More starting points**, chooses **Blank article**, and writes a titled article can reload `?draft=blank` and get the text back. **Choose an article → My drafts** does not list that article. While the Blank article is open, **My drafts** shows the other drafts as **SAVED DRAFT** and shows no **OPEN DRAFT** card for the article on screen. After the writer switches away, the Blank article card under **More starting points** says **Saved in this browser** and **Empty document**. **Start writing** restores the titled article. A bare URL visit also restores it, with the toast `Reopened "Northwind Desk spare key pickup". The guide is under Choose an article.`

This is a materially wrong label and a hidden draft on the list the product tells people to use. The text is still in the browser. Reload and **Start writing** recover it. Help’s start path is **New blank draft**, which does appear in **My drafts**.

Reproduction on the pin:
1. Open `http://127.0.0.1:4188/` in a fresh Chrome profile.
2. Dismiss the demo steps with ×, or finish them.
3. Open **Choose an article**. Expand **More starting points**. Choose **Blank article** / **Start writing**.
4. Title the draft `Northwind Desk spare key pickup`. Type `Collect the Northwind Desk spare key from the lobby cabinet before 6 pm.` Wait for **Saved in this browser**.
5. Reload. Confirm the title and sentence return.
6. Open **Choose an article**. Confirm **My drafts** has no card for **Northwind Desk spare key pickup**, and no **OPEN DRAFT** card while that article is open.
7. Switch to another draft. Open **Choose an article**, expand **More starting points**. Confirm the Blank article card still says **Empty document**.
8. Choose **Start writing**. Confirm the titled Blank article returns.

Evidence:
- `/tmp/folio-audit-first-pass/writer/98-pin2-blank-article-empty.png`
- `/tmp/folio-audit-first-pass/writer/99-pin2-blank-article-saved.png`
- `/tmp/folio-audit-first-pass/writer/100-pin2-blank-article-after-reload.png`
- `/tmp/folio-audit-first-pass/writer/101-pin2-my-drafts-while-blank-open.png`
- `/tmp/folio-audit-first-pass/writer/101-pin2-my-drafts-while-blank-open.txt`
- `/tmp/folio-audit-first-pass/writer/103-pin2-my-drafts-after-blank-saved.png`
- `/tmp/folio-audit-first-pass/writer/104-pin2-blank-card.txt`
- `/tmp/folio-audit-first-pass/writer/105-pin2-start-writing-restores-blank.png`
- `/tmp/folio-audit-first-pass/writer/106-pin2-bare-reopen-after-blank.png`
- `/tmp/folio-audit-first-pass/writer/118-pin2-blank-card-visible.png`
- `/tmp/folio-audit-first-pass/writer/118-pin2-blank-card.txt`
- Live corroboration: `46`–`55`, `51-dismiss-blank-article-card.json`, `51-dismiss-more-starters-after-blank-saved.png`

Inferred: `index.html` hard-codes the span `Empty document` on the Blank article card. Custom drafts use a separate **My drafts** library. Blank article uses the `scratch` slot and `?draft=blank`.

Advice: Put the saved Blank article on **My drafts** with its real title, mark it **OPEN DRAFT** while it is open, and replace **Empty document** with the saved title or a first-sentence snippet.

### W-2 — Bare demo URL reopens the last saved draft, including after the writer only opened another draft

Severity: P2
Status: confirmed on pin
Claim: observed

Reload of a draft URL keeps the open draft. A later visit to the bare address restores the last saved own draft. Opening another draft without typing does not change that restore target. The toast says `Reopened your last draft` or names the restored title, and adds `The guide is under Choose an article.` The other drafts remain in **My drafts**. This is a missing explanation of last-saved versus last-opened. It is not data loss.

Reproduction on the pin:
1. Save `Northwind Desk visitor badge hours` with the sentence `Visitor badges are issued at the Northwind Desk lobby until 6 pm on weekdays. Bring a photo ID.`
2. Open the untitled draft whose sentence is `Northwind Desk reception asked whether visitors can collect a loaner badge after 6 pm.` Do not type.
3. Reload. Confirm the untitled draft stays open.
4. Open `http://127.0.0.1:4188/` with no query. Confirm Folio opens **Northwind Desk visitor badge hours**.
5. Open **Choose an article**. Confirm the untitled draft is still listed.

Evidence:
- `/tmp/folio-audit-first-pass/writer/107-pin2-visitor-badge-edited-last.png`
- `/tmp/folio-audit-first-pass/writer/108-pin2-open-untitled-after-visitor-edit.png`
- `/tmp/folio-audit-first-pass/writer/109-pin2-reload-untitled.png`
- `/tmp/folio-audit-first-pass/writer/110-pin2-bare-reopen-after-untitled-reload.png`
- `/tmp/folio-audit-first-pass/writer/110-pin2-bare-reopen-after-untitled-reload.txt`
- `/tmp/folio-audit-first-pass/writer/111-pin2-my-drafts-after-bare-reopen.png`
- Earlier pin check: `95-pin2-opened-mailbox-no-edit.png`, `96-pin2-bare-reopen-after-open-without-edit.png`

Inferred: bare `/` restore reads the last saved document id from the draft summary.

Advice: Restore the last opened draft on a bare visit, or change the toast to `Reopened the last draft you saved` and name that draft.

### W-3 — Untitled draft cards share one title and show no sentence snippet

Severity: P2
Status: confirmed on pin
Claim: observed

**New blank draft** with no title lists as **Untitled article**. Two or more untitled drafts can share that title. Cards show an updated time and no first sentence. On the pin, two untitled cards both read `Updated Dec 24, 8:42 PM`. On the live dismiss walk, two untitled cards both read `Updated Dec 24, 8:33 PM`. The writer has to open each card to see which note is which. The drafts themselves persist.

Reproduction on the pin:
1. Create one **New blank draft**, leave it untitled, type `Northwind Desk reception asked whether visitors can collect a loaner badge after 6 pm.`
2. Create another **New blank draft**, leave it untitled, type `Second untitled note: Northwind Desk after-hours drop box is behind the lobby.`
3. Create a third untitled draft in the same minute if needed.
4. Open **Choose an article**. Confirm more than one card titled **Untitled article**, with no body snippet.

Evidence:
- `/tmp/folio-audit-first-pass/writer/114-pin2-two-untitled-cards.png`
- `/tmp/folio-audit-first-pass/writer/119-pin2-untitled-cards-after-third.png`
- `/tmp/folio-audit-first-pass/writer/119-pin2-draft-cards.json`
- `/tmp/folio-audit-first-pass/writer/115b-pin2-add-to-center-message-visible.png`
- Live: `/tmp/folio-audit-first-pass/writer/44-dismiss-add-to-center-result.txt`, `50-dismiss-choose-after-blank-article-saved.txt`

Advice: Show the first sentence, or `Empty draft`, on each untitled card.

### W-4 — Review shows a bare number on the button

Severity: P2
Status: confirmed on pin
Claim: observed

An empty **New blank draft** shows **Review** with a visible `2`. A titled untitled draft with one sentence showed `1`. The button’s accessible name and tooltip become `Review article · 2 items need attention`. The visible control still shows the word Review and a number, with no visible word for blockers or suggestions. Opening **Review** explains `2 blockers · 2 suggestions`. A first-time writer looking at the top bar sees an unlabeled count.

Reproduction on the pin:
1. Open **Choose an article → New blank draft**. Skip the local name prompt if it appears.
2. Confirm the top bar shows **Review** and `2`.
3. Open **Review**. Confirm the dialog names blockers and suggestions.

Evidence:
- `/tmp/folio-audit-first-pass/writer/116-pin2-empty-draft-review-badge.png`
- `/tmp/folio-audit-first-pass/writer/116-pin2-empty-draft-review-badge.json`
- `/tmp/folio-audit-first-pass/writer/117-pin2-empty-draft-review-dialog.png`
- `/tmp/folio-audit-first-pass/writer/117-pin2-empty-draft-review-dialog.txt`
- Live: `40-dismiss-empty-blank-review-badge.png`, `41-dismiss-empty-blank-review-dialog.txt`

Advice: Put a visible label on the count, such as `2 to fix`, or hide the number until Review is open.

### W-5 — Dismissing the demo steps leaves the sample’s false save sentence and no next-step offer

Severity: P2
Status: confirmed on pin
Claim: observed

The first screen offers a four-step path. Step 1 says the first sentence is wrong because drafts save as you type. Closing the steps with × removes the banner and leaves the writer on **Create and save your first draft**. The first sentence still reads `Folio saves your draft when you close the page.` The save state still reads **Not saved**. The finished demo path later offers **Write my own article**. The dismiss path does not. **Choose an article** remains available, and the outline still says how to write an own article. The primary start task is still reachable. The dismiss path drops the next-step offer and leaves the planted false sentence on screen.

Reproduction on the pin:
1. Open `http://127.0.0.1:4188/` in a fresh profile.
2. Click × on the demo banner.
3. Confirm the sample still shows the close-the-page sentence, **Not saved**, and no **Write my own article** button.
4. Open **Choose an article → New blank draft** and confirm a writer can still start.

Evidence:
- `/tmp/folio-audit-first-pass/writer/80-pin2-first-screen.png`
- `/tmp/folio-audit-first-pass/writer/81-pin2-after-dismiss.png`
- `/tmp/folio-audit-first-pass/writer/81-pin2-after-dismiss.txt`
- `/tmp/folio-audit-first-pass/writer/82-pin2-choose-empty.txt`
- Live: `27-dismiss-first-screen.png`, `28-dismiss-after-close-steps.png`, `29-dismiss-choose-an-article.txt`

Advice: After dismiss, offer **Write my own article** or **New blank draft**, and stop presenting the uncorrected sample sentence as the current article.

### W-6 — Add to center is offered with no folder open, and the explanation appears only after the click

Severity: P2
Status: confirmed on pin
Claim: observed

Each **My drafts** card shows **Add to center**. On the pin and on the hosted demo, with no center folder open, the click shows `Open the center folder before adding a draft to it.` The message appears in the dialog and as a toast. The card itself does not say a folder is required. Finding a draft still works. Adding it to a center from the hosted demo does not.

Reproduction on the pin:
1. Save any **My drafts** card.
2. Open **Choose an article**.
3. Click **Add to center** on a card.
4. Confirm the message `Open the center folder before adding a draft to it.`

Evidence:
- `/tmp/folio-audit-first-pass/writer/115-pin2-add-to-center-no-folder.json`
- `/tmp/folio-audit-first-pass/writer/115-pin2-add-to-center-dialog.txt`
- `/tmp/folio-audit-first-pass/writer/115c-pin2-add-to-center-dialog-feedback.png`
- Live: `/tmp/folio-audit-first-pass/writer/44-dismiss-add-to-center-result.txt`

Advice: Disable **Add to center** until a folder is open, and say that on the card.

### W-7 — First screen says Not saved on a fully written sample

Severity: P2
Status: confirmed on pin
Claim: observed

The opening sample already contains a title and several sections. The top bar says **Not saved**. After a real edit, the same control says **Saved in this browser**. A first-time writer can read **Not saved** as “this article is not stored.” The outline later explains save-as-you-type. The first screen does not explain the **Not saved** label.

Reproduction on the pin:
1. Open `http://127.0.0.1:4188/` in a fresh profile.
2. Confirm the sample article is fully written and the top bar says **Not saved**.

Evidence:
- `/tmp/folio-audit-first-pass/writer/80-pin2-first-screen.png`
- `/tmp/folio-audit-first-pass/writer/80-pin2-first-screen.txt`
- Live: `01-live-first-screen.png`, `01-live-first-screen.txt`

Advice: Label the untouched sample **Sample, not edited yet**, and reserve **Not saved** for an edit that has not landed.

### W-8 — Reopen toast calls an own draft a guide

Severity: P2
Status: confirmed on pin
Claim: observed

After a bare URL restore, Folio toasts `Reopened "Northwind Desk visitor badge hours". The guide is under Choose an article.` or `Reopened your last draft. The guide is under Choose an article.` The open item is a **My drafts** article. Calling it a guide points the writer at the sample guides.

Reproduction on the pin:
1. Save an own draft.
2. Open the bare pin URL.
3. Read the toast.

Evidence:
- `/tmp/folio-audit-first-pass/writer/94-pin2-bare-reopen.txt`
- `/tmp/folio-audit-first-pass/writer/106-pin2-bare-reopen-after-blank.txt`
- `/tmp/folio-audit-first-pass/writer/110-pin2-bare-reopen-after-untitled-reload.png`

Advice: Say `The draft is under Choose an article → My drafts.`

## Usefulness gap

### W-9 — Local pin asks who is starting the draft; the hosted demo does not

Severity: U
Status: confirmed on pin
Claim: observed

On `127.0.0.1`, **New blank draft** shows `Who is starting this draft? The name is saved once as a decision note.` with **Save name** and **Skip**. The hosted demo did not show that prompt. README states this split. **Skip** lets writing continue. This is a usefulness difference between the public demo and a local pin copy.

Evidence:
- `/tmp/folio-audit-first-pass/writer/83-pin2-new-blank-started-by.png`
- `/tmp/folio-audit-first-pass/writer/83-pin2-new-blank-started-by.txt`
- Live new blank: `15-live-new-blank-untitled.png`, `30-dismiss-new-blank-draft.png`

## Strongest case that Folio is not useful enough to recommend

The factory ships two empty-page starts and only one of them behaves like a draft a writer can find. Help and the finished demo path send people to **New blank draft**, and that path works. **More starting points** still offers **Blank article**. After a titled save, **My drafts** hides that article, and the starter card says **Empty document**. A writer who trusts the list will think the work is gone.

The same product then restores a bare visit from the last save, including after the writer only opened another draft to check it. Untitled cards share one name and can share one timestamp. Dismissing the two-minute path leaves the planted false sentence on screen and removes **Write my own article**. **Review** shows a naked number. **Add to center** is offered on a hosted demo that has no folder.

A careful writer who follows help can still draft, reload, and find **New blank draft** work. That is a narrow success. The public demo also advertises **Blank article**, **My drafts**, and a reopen story. Those surfaces currently mislead. I would not recommend Folio to a first-time writer until W-1 is fixed and the find-draft list tells the truth.

## Evidence that would change that verdict

- Saved **Blank article** listed in **My drafts** under its real title, marked **OPEN DRAFT** while open.
- Blank article card showing the saved title or first sentence after save.
- Untitled cards showing a first-sentence snippet.
- Bare URL restore of the last opened draft, or a toast that says last saved and names the draft.
- Dismiss path offering **Write my own article** or **New blank draft**.
- Visible label on the Review count.
- **Add to center** disabled, with a folder-required note, until a folder is open.

If those land, the remaining P2 items would not block a recommendation for this question.

## What held up

- The two-minute demo path can be finished: fix the sentence, see the change, preview, open the help center save-a-draft page. The corrected sentence survives reload. Pin: `60`–`67`. Live: `01`–`10`.
- After the demo path, **Write my own article** creates a **My drafts** entry. Pin: `68` on the first pin walk created the draft; clean title/body save and reload are `84` and `85`.
- Dismiss path: **Choose an article → New blank draft**, title `How to reset a shared mailbox password for Northwind Desk`, save, reload. Pin: `81`–`85`. Live: `28`–`32`.
- Second titled draft, untitled draft, switch away, find the first draft in **My drafts**. Pin: `86`–`89`. Live dismiss: `33`–`36`.
- Untitled draft with a sentence survives reload. Pin: `87`, `90`. Live: `22`, `23`.
- Close tab, reopen the same draft URL: untitled text returns. Pin: `91`–`93`.
- Close tab, reopen the bare URL: last saved own draft returns, and **My drafts** still lists the others. Pin: `94`. Live dismiss: `38`.
- Live demo `app.js` and `index.html` matched the pin build hashes at check time. `hashes-live-vs-pin.txt`.
- Help save-a-draft page tells the writer to wait for **Saved in this browser** and to start with **New blank draft**. Pin: `65`. Live: `07b`.
- Revision compare labeled the real demo edit. Sample comparison data in the text dump is labeled as sample. Pin: `63`. Live: `05`.
- Browser-local copy is on the first screen outline: drafts stay in this browser; nothing is uploaded.

Walk log: `/tmp/folio-audit-first-pass/writer/walk-log.txt`
Browser records: `browser-info.json`, `pin-browser-info.json`
