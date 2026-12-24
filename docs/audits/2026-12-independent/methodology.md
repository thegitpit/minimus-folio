# Methodology

This audit asks one question of Minimus Folio at a pinned commit: can a non-coder draft, check, review, export, and publish a help article, and keep the draft, without a server or an account?

The hard boundary is tested, not relaxed: no backend, no accounts, no telemetry, `connect-src 'none'`.

## Pin

- Repository: `thegitpit/minimus-folio`
- Pin SHA: `8880e9f703948a04236e7fb26e0c0bda9a3eba57` (`origin/main` at audit start, after pull request 61 merged)
- Product-code parent of that merge: `43c792f992102bf7e7429fea2ced36a240a0e2d6`
- Later `origin/main` SHA, recorded after first pass: `4505b1d314f18f91ee4124ebabe00a0249914b66` (pull request 62, merged 1:02 PM PT on 24 Dec 2026)
- Newest `origin/main` SHA at pull-request open: `ec334b303e660a27ae1012708f49ea7028d22ba1` (pull request 63, merged 1:10 PM PT). Docs only. Not first-pass evidence.
- Live demo: https://thegitpit.github.io/minimus-folio/
- Live help center: https://thegitpit.github.io/minimus-folio/help/

Pull request 61 added only `docs/audits/roadmap-independent/`. Product files at this pin match `43c792f`. Pull request 62 later changed only that earlier audit folder. This audit keeps judging product pin `8880e9f`. It does not restart first pass. The live demo `Last-Modified` observed at start was `Thu, 24 Dec 2026 08:05:50 GMT` (00:05 PT).

## Two-pass rules

### First pass

Seven specialists work from the product, the live demo, a local checkout of the pin, and invented data. Until every first-pass memo is filed, they must not read:

- `reports/research-debt/README.md`
- pull request 61, including `docs/audits/roadmap-independent/`
- `CHANGELOG.md` claims of completion
- any prior review, audit, or research note

First-pass specialists also do not read this methodology file's recent-reviews register, `prior-reviews.md`, or each other's memos.

Each first-pass memo records: pin SHA, live URL if used, browser, viewport, what was not run, claim labels, findings with reproduction steps, the strongest case that Folio is not useful enough to recommend, and the evidence that would change that verdict.

### Second pass

After first-pass memos are filed, the coordinator and second-pass readers may open the recent-reviews register. Those documents are claims to disprove, not facts.

Second pass must re-walk, on this pin, the three high findings named for pull request 61:

1. The default loop does not publish the visitor's article.
2. Publish remains a CLI step.
3. Read-only sample center articles can be blocked from review download.

A known finding still needs a fresh reproduction on this pin. A claim without that reproduction is a hypothesis, not a finding.

This audit writes `docs/audits/2026-12-independent/`. It does not overwrite `docs/audits/roadmap-independent/`.

## Specialist briefs

1. **First-time writer.** Can a person open the demo, edit or start an article, and find the draft again?
2. **Help-center publisher.** Can that person get from a finished draft to a published page and a rollback, and where does the path require Node and a terminal?
3. **Data-loss and browser critic.** Storage eviction, two tabs, import limits, read-only folders, and recovery.
4. **Security-boundary critic.** Try to break offline guarantees, path writes, imports, and published-page isolation. Proof steps only. No exploit writeups beyond what is needed to reproduce a boundary failure on a local disposable copy.
5. **Accessibility and phone critic.** Keyboard, names, focus, and a narrow viewport on Writer and a published page.
6. **Published-help reader.** Can a reader of the published center find an answer, including search, and does the site match the approved article?
7. **Verification and maintainability critic.** Can `npm run verify` miss a broken user path, and can a newcomer use the README and CLI without drowning?

## Reproduction standard

- Use invented data only. Do not contact anyone, post, or sign up.
- Record commit SHA, live URL, browser, viewport, and what was not run.
- A finding without a reproduction on the pinned SHA is a hypothesis, not a finding.
- Prefer the live demo for visitor paths. Prefer a local checkout of the pin for CLI, folder, and security proofs.
- Do not change product code. Do not merge anything.

## Claim labels

- **observed** — seen or measured on the pin during this audit
- **inferred** — follows from observed evidence, with the inference named
- **assumed** — taken as given without a check
- **unverified** — not run, or run without a recorded result

## Severity

- **P0** — data loss, security hole, crash on a common path, or a public claim that is false in a way that harms a visitor
- **P1** — materially wrong or unlabeled result, or blocked primary task
- **P2** — narrower defect or missing explanation
- **U** — usefulness gap that is not a defect

## Synthesis rules

Re-reproduce every P0 and P1. Merge duplicates. Rank by the wrong decision a user could make. Say what held up. Ask founder questions only where a real choice is open.

## Recent-reviews register

Written before specialists started. Withheld from first-pass specialists until every first-pass memo was filed. Second pass only.

| ID | When | What it claimed to be | Where it lives | First-pass access |
| --- | --- | --- | --- | --- |
| PR 45 | merged 18 Dec 2026 | Research and review debt list | `reports/research-debt/README.md` | forbidden |
| PR 50 | merged 23 Dec 2026 | Two-minute demo for new visitors | merge on `main` | forbidden as a review; product behavior may be observed |
| PR 57 | merged 23 Dec 2026 | A review short enough to read before approving | merge on `main` | forbidden as a review; product behavior may be observed |
| PR 59 | merged 24 Dec 2026 | Visitors can finish and find their own drafts | merge on `main` | forbidden as a review; product behavior may be observed |
| PR 60 | merged 24 Dec 2026 | Ready line kept clear of the save time on phones | merge on `main` | forbidden as a review; product behavior may be observed |
| PR 61 | merged 24 Dec 2026 at 20:26:24Z; merge commit `8880e9f703948a04236e7fb26e0c0bda9a3eba57`; earlier product pin `43c792f` | Four-specialist usefulness audit | https://github.com/thegitpit/minimus-folio/pull/61 and `docs/audits/roadmap-independent/` | forbidden |
| PR 62 | merged 24 Dec 2026 at 21:02:07Z (1:02 PM PT); merge commit `4505b1d314f18f91ee4124ebabe00a0249914b66` | Headed Chromium write-folder walk added to the earlier audit | https://github.com/thegitpit/minimus-folio/pull/62 and `docs/audits/roadmap-independent/` | second pass only; first pass already filed |
| PR 63 | merged 24 Dec 2026 at 1:10 PM PT; merge commit `ec334b303e660a27ae1012708f49ea7028d22ba1` | Cross-product claims note | https://github.com/thegitpit/minimus-folio/pull/63 | not first-pass evidence; this audit did not merge it |

PR 61 is a recent review, not this audit. This audit does not merge it and does not overwrite its folder. PR 62 is later second-pass evidence only. PR 63 is a separate claims note and is not this audit's first-pass evidence.

Named high findings from the task brief, to re-walk on this pin after first pass:

1. Default loop does not publish the visitor's article.
2. Publish remains a CLI step.
3. Read-only sample center articles can be blocked from review download.

Research-debt questions are drawn only after first pass, and are run fresh.
