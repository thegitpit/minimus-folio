# Findings

Pin: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`

Ranked by the wrong decision a visitor could make. Every P0 and P1 below was re-walked on this pin after first pass. A first-pass claim that the coordinator did not re-walk stays in the specialist memo and is not promoted here unless marked unverified.

Status values: open, confirmed on the pin. "Fixed" was added later and names the version. The evidence still describes the pin.

## Ranked table

| ID | Severity | Status | Evidence | Recommended action |
| --- | --- | --- | --- | --- |
| F-01 | P0 | fixed in 1.2.0 | Two tabs on one My drafts article. Tab A saved `TAB-A-ONLY-PHRASE`. Tab B saved `TAB-B-ONLY-PHRASE` with no warning. Reload of Tab A showed only Tab B. Save state still said **Saved in this browser**. `evidence/rerepro/shots/d1-tab-a-reload.png`, `evidence/rerepro/log.json` | Lock the draft, merge, or stop the stale tab with a conflict the writer must resolve. Warn on ordinary drafts the way README already warns for center folders. |
| F-02 | P1 | open | Default four-step path ends at **Open the help center** → `/minimus-folio/help/save-a-draft/`. Banner: **Your own edit stays in this browser.** The opened page is the sample save article, not the visitor draft. `evidence/rerepro/shots/demo-end.png`, `evidence/rerepro/followup-log.json` | Make the last step say that publish is a later local step, or publish the visitor article. Do not let the sample center stand for a finished visitor article. |
| F-03 | P1 | open | README publish path is copy folder, open folder, save, `node scripts/publish-center.mjs`, serve. Coordinator publish of a disposable sample copy wrote five articles. Browser walk never emitted a public directory from the visitor draft. `evidence/rerepro/cli/` | Give a non-coder a finish they can complete, or label Folio as a tool for people who can run Node. Keep the static local publisher. |
| F-04 | P1 | open | Read-only open of `demo/sample-center`, article **Publish a help center from Minimus Folio**. Article Health: **Protected source baseline unavailable**. **Download review file** disabled: `1 blocker must be fixed before this download.` **Share the draft** and **Publishable for the public site** absent. Markdown download stayed enabled. Headed writable open of the same article still showed Review **1 blocker · 3 suggestions**. `evidence/rerepro/shots/p1-health-drawer.png`, `evidence/rerepro/shots/p1-review-bottom.png`, `evidence/headed-write/shots/review.png` | Give Folio-stored center articles a real baseline, or stop treating a missing baseline as a blocker that hides review download and the publishable mark. |
| F-05 | P1 | fixed after 1.3.1 | **Blank article** under **More starting points**. Titled save survived reload. **My drafts** did not list it. Card still said **Empty document**. `evidence/rerepro/shots/w1-my-drafts-blank.png` | List the saved Blank article in **My drafts** under its title. Replace **Empty document** after save. |
| F-06 | P1 | fixed in 1.3.1 | Import of `fake-review.html` created a My drafts entry whose body was the HTML source. Toast: `Imported Markdown "fake review.html" into My drafts.` README says an HTML review report cannot restore a draft. `evidence/rerepro/shots/d3-html-import.png` | Refuse `.html` on import and say the review report cannot restore a draft. |
| F-07 | P1 | fixed in 1.3.1 | `localStorage` filled to quota. A 240,000-character edit showed **Unsaved · save unavailable**. Reload restored the earlier base and **Saved in this browser**. Overflow text gone. `evidence/rerepro/shots/quota-huge.png` | Keep the failed-save state after reload and tell the writer to download before closing. |
| F-08 | P1 | fixed in 1.3.0 | Live `/help/does-not-exist/` returns HTTP 404 and the Writer shell. Title `Writer · Minimus Folio`. Heading `Create and save your first draft`. CSS and script under `/help/` 404. Unstyled broken editor. `evidence/rerepro/shots/r5-missing.png`, `evidence/rerepro/cli/r5.txt` | Serve a help-center missing page under `/help/` with a working stylesheet and a link home. |
| F-09 | P1 | open | Live help search `Saved in this browser` ranked **Check and approve a help center update** first. The save article, which contains the phrase, ranked second. `evidence/rerepro/shots/r2-search-saved.png` | Rank an exact body phrase above a partial heading match. Put the answering excerpt on the first row. |
| F-10 | P1 | open | Phone 390×844 Preview. **Preview updated** receipt covers the article title. `evidence/rerepro/shots/a1-phone-preview.png` | Place the receipt below the title, or collapse it to a one-line status. |
| F-11 | P1 | open | Phone Menu panel covers the article title. Measured overlap on the pin live page. `evidence/rerepro/shots/a2-phone-menu.png` | Push the document down while Menu is open, or use a sheet that does not sit on the title. |
| F-12 | P1 | open | **Add to center** on a live My drafts card with no folder: `Open the center folder before adding a draft to it.` A finished browser draft cannot join the center from the hosted demo. `evidence/rerepro/shots/add-to-center-clicked.png` | Say that a writable folder is required and that the live demo cannot publish. Offer a download path that can add a new article. |
| F-13 | P1 | fixed in 1.2.1 | Disposable `dist-demo` copy. Symlink `leak.txt` to a file outside the package. `GET /leak.txt` returned HTTP 200 and the outside body. `..` traversal still 404. `evidence/rerepro/cli/s1.txt` | `realpath` after `stat` and refuse any target outside the package root. Add a test. |
| F-14 | P1 | fixed in 1.2.1 | `capture-screenshot.mjs` recipe `page: /etc/passwd` exited 0 and wrote a PNG of that file into the disposable center `images/`. `evidence/rerepro/cli/s2.txt`, `evidence/rerepro/capture-passwd.png` | Accept only HTML files inside an allowed folder. Refuse non-HTML bytes. Add a test that `/etc/passwd` writes nothing. |
| F-15 | P1 | open | Add link dialog: Tab left Cancel/Apply onto the page behind. Section drawer: after the last example control, Tab reached the demo banner and Write. `evidence/rerepro/log.json`, `evidence/rerepro/shots/section-tab.png` | Trap Tab in Add link and Section until close. Escape already restores the opener. |
| F-23 | P1 | fixed in 1.3.0 | Headed Chrome on the product pin opened a disposable writable `my-center`, saved **Publish a help center from Minimus Folio**, and wrote `Independent audit write check.` to disk. Same-session reopen of that article showed the paragraph without the saved sentence. No **folder differs** label appeared. After reload, reopening the folder listed **folder differs**. Loading the folder copy was required to see the disk text again. `evidence/headed-write/walk-log.txt`, `evidence/headed-write/shots/edited-article.png`, `evidence/headed-write/shots/same-session-reopen.png` | After **Save center article**, opening that article again in the same session should show the saved text, or say that the browser copy is older than the folder. |
| F-16 | P2 | open | Search `Does Folio work offline?` returned the publish article. No published article contains `offline`. First-pass reader walk; coordinator did not re-rank every invented query. | If no article contains the distinctive word, show the empty state. |
| F-17 | P2 | open | Two untitled My drafts cards can share **Untitled article** and one timestamp. First-pass writer. | Show the first sentence on untitled cards. |
| F-18 | P2 | open | `publish-center.mjs --help` exits 1 with `Unknown argument: --help`. `folio-local.mjs --help` prints one usage sentence and exits 1. `evidence/rerepro/cli/help.txt` | Add `--help` with flags, one example, and the source-versus-portable script path. |
| F-19 | P2 | open | README is 497 lines and mixes first publish with inbox, watchers, and generators. `npm run verify` on this machine passed with Firefox and WebKit skipped. | Put a one-screen first-publish path at the top. Make local verify fail when advertised browsers are missing, or stop claiming those browsers for a local run. |
| F-20 | P2 | open | Review queue says publish keeps the previous page until approval. Default publish without `--require-approval` installed the five sample articles. First-pass publisher. | Say that approval is optional unless `--require-approval` is set, or make default publish match the queue sentence. |
| F-21 | U | open | Live demo drafts with no account. Publish and rollback remain Node and a terminal. A non-coder who only has the browser stops there. | Decide whether the intended user can run Node. If not, the product is not yet useful for that person. |
| F-22 | U | open | Local pin asks **Who is starting this draft?** Hosted demo does not. README discloses the split. | Keep the disclosure. Do not treat the hosted demo as the same start as a local copy. |

## What held up

- New blank draft, title, body, **Saved in this browser**, reload, and **My drafts** find. Observed on the pin and the live demo.
- Own draft Review download enabled after health settled. Coordinator re-repro: **No findings**, download enabled. `evidence/rerepro/shots/own-review.png`
- 2 MB import refusal. First-pass data-loss walk.
- Read-only folder open listed seven sample articles. Download save left folder files unchanged. First-pass data-loss walk.
- Headed Google Chrome write-folder save wrote the edited sample article to disk. Other six articles stayed unchanged. `evidence/headed-write/`
- CLI publish of the sample copy, search, republish, and rollback. First-pass publisher; coordinator publish wrote five articles.
- `review --short` printed a readable approval command for an inbox draft. `evidence/rerepro/cli/review-short.txt`
- Live demo and pin hashes matched.
- Chromium walks of Writer and help made no external requests in first-pass security. `connect-src 'none'` held as a meta CSP on GitHub Pages.
- Unpublished sample drafts stayed off the live help site. First-pass reader.
- Phone ready line did not cover Write / Preview / Review / Menu. First-pass accessibility. That matches the PR 60 claim for that one line.
- Node 24 `npm run verify`: 147 pass, 4 skipped, 0 fail. First-pass verification.

## Hypotheses not promoted

- Firefox or Safari cannot open a center folder. Unverified. Firefox was not run.
- Clickjacking of **Open center folder** through a framed live demo. Framing was observed. The click path was not completed.
- Playwright native folder picker. Still unverified as a successful write path. Headed system Chrome write save was observed.

## Wrong decisions this ranking is built on

1. A writer with two tabs believes both saves landed.
2. A visitor finishes the demo and believes their article is published.
3. A publisher opens the sample center and believes Review can mark and download the article.
3b. A publisher saves a center article, reopens it, and believes the save vanished, then saves the older browser copy back over the folder.
4. A writer uses **Blank article** and believes **My drafts** is the find list.
5. A writer imports the HTML review file and believes the draft came back.
6. A reader mistypes a help URL and believes the help center is broken beyond repair.
7. A reader trusts the first search hit for a phrase that lives on another page.
