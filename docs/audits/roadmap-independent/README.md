---
question: "What has to happen for Minimus Folio to be more useful, judged without the roadmap?"
date: 2026-12-24
actors: [Grok 4.7 usefulness audit]
decision: pending
next_action: "Chris reviews the findings. Human acceptance stays separate from merge. This pull request adds audit notes only."
---

# Roadmap-independent usefulness audit

This audit asks whether a non-coder can draft, review, health-check, export, and publish a help article in Minimus Folio as it exists on `origin/main`. Milestone checkmarks were ignored. No product code was changed.

## Pin

| Field | Value |
| --- | --- |
| pwd | `/agent/repos/minimus-folio` |
| remote | `https://github.com/thegitpit/minimus-folio` |
| branch at pin | `main` tracking `origin/main` |
| HEAD / pin SHA | `8880e9f703948a04236e7fb26e0c0bda9a3eba57` |
| dirty at pin | clean (`git status --porcelain` empty) |
| prior audit pin | `43c792f992102bf7e7429fea2ced36a240a0e2d6` |
| audit branch | `cursor/headed-chromium-write-folder-2ddc` |

The first walks ran at `http://127.0.0.1:18080/` and `http://127.0.0.1:18081/`. The headed Chromium write-folder walk ran at `http://127.0.0.1:18090/` against a disposable copy of `demo/sample-center`. Browser storage was a fresh Playwright context or a fresh Chrome user-data directory. No household drafts. No live credentials. GitHub Pages and other serving hosts were not opened.

## Verdict

**A non-coder can draft, review, health-check, and export in Writer after Folio is already running. A non-coder cannot finish publishing a help article from the default product path.**

The four-step demo teaches a correction, a comparison, Preview, and a bundled help center. It does not publish the visitor's article. Publishing still needs a center folder, a terminal, Node, and `publish-center.mjs`. Opening the sample center read-only lets a person inspect articles, but Article Health then blocks the review download with **Protected source baseline unavailable**.

Headed Google Chrome did open a disposable sample center with write access and write one edited article to disk. Reopening that article in the same session then showed the paragraph from before the save. Loading the folder copy after a reload restored the saved sentence. Review on the writable article still showed **1 blocker**.

Folio becomes more useful when those gaps close, without giving up the browser-local boundary:

1. Make the default loop say, and do, what happens after Preview: either publish the visitor's article or state that publish is a separate local step.
2. Let a person who can open a center folder also health-check and export that article.
3. Make folder, read-only, and Add to center messages match the folder that is actually open.
4. Keep a center-article save visible when the same article is opened again from that folder.
5. Keep publish possible without a hosted backend. If the intended user cannot run Node, the product is not yet useful for that person.

## How to read this folder

| File | Role |
| --- | --- |
| [fact-pack.md](fact-pack.md) | What the default product actually is |
| [synthesis.md](synthesis.md) | Ranked findings and recommended actions |
| [cross-exam.md](cross-exam.md) | Challenges to each specialist claim |
| [specialists/](specialists/) | Writer, review/export, publish, and non-coder memos |
| [screenshots/](screenshots/) | Walk screenshots |
| [evidence/](evidence/) | Pin, publish report, walk logs, failed steps, downloads |

Claim labels used throughout: **observed**, **inferred**, **assumed**, **unverified**.

## Method notes

- Product facts come from `AGENTS.md`, `README.md`, the running demo, and the walk logs.
- The first walks used Chromium and Firefox through Playwright on loopback. They clicked, typed, downloaded, searched, reloaded, and opened a disposable copy of `demo/sample-center`.
- Native Chromium folder-picker write access stayed **unverified** in the headless run and in a later Playwright headed probe. Read-only folder open through the directory file input was **observed**.
- The later write-folder walk used system Google Chrome 157 on a headed desktop, a disposable `my-center` copy, and unused loopback port `18090`.
- `npm run verify` is the docs-change check for this pull request. Static preview files were not changed.

## Failed evidence kept

- First walk: step 1 selection read empty because the script typed immediately; a later walk observed the selection `when you close the page`.
- First walk: Review still said `Preparing review file…` and briefly showed blockers; waiting for Article Health cleared that on the starter and on an own draft.
- `walk2` stopped on a hidden Rename button. Later walks typed the title in the title field.
- `walk3` stopped because the Add to center locator did not match. `walk4` clicked the button by visible text.
- Headless Chromium `Open center folder` did not complete a write-capable picker.
- Playwright headed Chromium `Open center folder` also did not present a native picker. `evidence/headed-playwright-probe.json`, `screenshots/95-playwright-headed-no-picker.png`.
- The first system-Chrome folder pick selected the wrong folder and showed **The center folder has no catalog.json.** `screenshots/97-wrong-folder-no-catalog.png`.
- After a successful write save, same-session reopen showed the pre-save paragraph. `screenshots/104-same-session-reopen-old-text.png`, `evidence/walk6-failed.txt`.
- The save toast after **Save center article** is present in the screenshot, but its text is not readable. `screenshots/102-save-toast-unreadable.png`.
- A click intended for Article Health on the writable article opened **Run the local publishing workflow**. `screenshots/112-health-click-opened-other-article.png`.
- Node 22.24.0 served the already-built demo (`evidence/node22-serve.txt`) even though `package.json` asks for Node 24+. Full `verify` on Node 22 was not run.
