---
question: "Can a non-coder draft, check, review, export, and publish a help article, and keep the draft, without a server or an account?"
date: 2026-12-24
actors: [Grok 4.7 independent usefulness audit]
decision: pending
next_action: "Chris reviews the findings. This pull request adds audit notes only. Do not merge unless asked."
---

# Independent usefulness audit, December 2026

This folder answers one question about Minimus Folio at a pinned commit. It does not change product code. It does not overwrite `docs/audits/roadmap-independent/`.

## Question

Can a non-coder draft, check, review, export, and publish a help article, and keep the draft, without a server or an account?

The hard boundary under test is no backend, no accounts, no telemetry, and `connect-src 'none'`.

## Pin

| Field | Value |
| --- | --- |
| Repository | `thegitpit/minimus-folio` |
| Pin SHA | `8880e9f703948a04236e7fb26e0c0bda9a3eba57` |
| Why this SHA | `origin/main` had moved. Pull request 61 merged at 2026-12-24T20:26:24Z. The earlier product pin was `43c792f992102bf7e7429fea2ced36a240a0e2d6`. |
| Later main SHA | `4505b1d314f18f91ee4124ebabe00a0249914b66`. Pull request 62 merged at 1:02 PM PT on 24 Dec 2026. That commit records a headed write-folder walk in the earlier audit folder. Product code did not change. This audit keeps judging pin `8880e9f`. |
| Newest main SHA at pull-request open | `ec334b303e660a27ae1012708f49ea7028d22ba1`. Pull request 63 merged at 1:10 PM PT. That commit added `docs/research/2026-12-cross-product-claims.md` only. This audit did not merge it and did not use it as first-pass evidence. |
| Product code versus `43c792f` | Unchanged. The merge added only `docs/audits/roadmap-independent/`. |
| Live demo | https://thegitpit.github.io/minimus-folio/ |
| Live help | https://thegitpit.github.io/minimus-folio/help/ |
| Live asset match | Live `app.js` and `index.html` matched the pin `dist-demo` build. |
| Audit branch | `cursor/2026-12-independent-audit-8c3f` |

## Verdict

**No.** A person can draft in the browser, reload a My drafts article, run Article Health, and download a review file. That person cannot publish their own article, cannot roll a site back, and cannot keep a draft safe in two tabs. Publish still needs a center folder, Node, and a terminal. The live demo never asks for an account. It also never finishes the publish half of the question.

Drafting without a server or an account held. Keeping the draft held for one tab and failed for two. Publishing without a server held only in the sense that Folio has no hosted publisher. The visitor still cannot publish.

## How to read this folder

| File | Role |
| --- | --- |
| [methodology.md](methodology.md) | Two-pass rules, specialist briefs, labels, and the recent-reviews register |
| [findings.md](findings.md) | Ranked table of findings that survived re-repro |
| [prior-reviews.md](prior-reviews.md) | Every listed recent review, with a pin status |
| [advice.md](advice.md) | What has to happen, in order, and what not to do |
| [specialists/](specialists/) | First-pass memos, filed before prior reviews were opened |
| [evidence/](evidence/) | Pin record, coordinator re-repro logs and shots |
| [research/](research/) | Four research notes run after first pass |

Claim labels: **observed**, **inferred**, **assumed**, **unverified**.

## What this audit did not do

- It did not change product code, merge any pull request, or overwrite `docs/audits/roadmap-independent/`.
- It did not interview a non-coder. The non-coder judgment is inferred from walked screens, README, and CLI steps.
- Playwright still did not present a native folder picker. A later headed Google Chrome walk on the product pin did finish a write-capable folder save.
- It did not run Firefox, WebKit, Safari, a real phone, or a screen reader.
- It did not download the GitHub Releases portable archive.
- It did not simulate Chrome's own storage eviction. Quota loss was simulated by filling `localStorage`.
- It did not contact anyone, post, or sign up. Walks used invented data only.
- First-pass specialists did not read prior reviews, `CHANGELOG.md` completion claims, pull request 61, or `reports/research-debt/README.md`. Second pass treated those as claims to disprove.
- First pass was not restarted after pull request 62 landed. `docs/audits/roadmap-independent/` stayed second-pass evidence only.
- Pull request 63, a cross-product claims note, was not used as first-pass evidence. This audit did not merge it. It later landed on `main` as `ec334b3`.
