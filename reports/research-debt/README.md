---
question: "Which research, validation, and review runs does Minimus Folio still owe before more features are built?"
date: 2026-12-14
actors: [Claude Opus 5.5]
decision: pending
next_action: "Chris picks 5–10 items to run first; each run writes its own folder under reports/research-debt/runs/"
---

# Research and review debt

This list holds questions Folio has not yet answered. Each item is a prompt you can paste into a fresh agent session, either as-is or after you edit it. Most items should end in **reject**. The goal is to find out quickly whether an idea is worth more work.

## What the screenshot review left open

The automated screenshot review compared how other tools capture and refresh screenshots. That covers one feature and the competitors' side of it. It does not cover:

1. **Demand.** No evidence yet that a docs or support writer *wants* a browser-local tool, will run Node commands, or will pay.
2. **Who buys.** No buyer, budget owner, or reason to buy has been named (support lead, docs lead, solo founder, agency).
3. **Distribution.** No plan for how someone finds Folio: marketplaces, Storyblok/Zendesk ecosystems, GitHub, or content.
4. **The local-only position.** `connect-src 'none'` is treated as a value but not tested as a selling point, for example with security reviews, regulated industries, or air-gapped teams.
5. **Answer engines.** Help centers are now read by LLMs and AI support bots as often as by people. Nothing yet covers `articles.json`, `llms.txt`, or what those bots need.
6. **Feature-cycle look-backs.** PRs #25–#38 shipped about 14 workflow commands in a week. None has been checked for whether a real user would chain them together.
7. **Our own debt.** `app.js` is 237 KB and `verify.test.mjs` is 392 KB. Maintainability, onboarding time, and the README's length have not been reviewed.
8. **Rules for stopping.** Ideas get no stated condition under which they would be dropped.

## How to run an item

Paste the **shared preamble** below, then the item's prompt. Each run writes to `reports/research-debt/runs/<ID>-<slug>/handoff.md`, starting with the 6-line YAML header.

```text
SHARED PREAMBLE — Minimus Folio research run
Context: Minimus Folio is an MIT-licensed, browser-local editor and local CLI workflow for drafting,
reviewing, and publishing static help centers (repo: this checkout; read README.md and CHANGELOG.md first).
Hard constraints that are not up for debate in this run: zero backend, zero accounts, no telemetry,
connect-src 'none', 2 MB import limit. If an idea needs to break one of these, say so and rate it "reject
unless the boundary changes". Do not propose changing it.
Rules:
- Keep observed facts (with source URL and access date) apart from inference. Label each claim FACT, INFERENCE, or GUESS.
- Do not contact anyone, post, sign up, or download binaries. Draft outreach text only.
- Do not quote more than one sentence of any source. Summarize.
- End with: verdict (keep | revise | defer | reject), confidence (low/med/high), the cheapest next test, and
  the single fact that would most change the verdict.
- Write output to reports/research-debt/runs/<ID>-<slug>/handoff.md with the 6-line YAML header
  (question, date, actors, decision, next_action).
```

**Kinds of run:** `WEB` is desk research, `CODE` is a repo audit, `HANDS` means running Folio or a competitor locally, `SYNTH` reads other runs, and `HUMAN` needs Chris (interviews or decisions).

---

## A. Market and demand

**A1 · Who has this problem today** `WEB`
> List 10 real job titles for people who keep a help center current at companies with 5–200 employees. For each title, find public evidence of the pain from job posts, forum threads, or conference talks: stale screenshots, release notes that drift from the docs, or review bottlenecks. Rank the titles by how often the evidence appears, and say which ones Folio's CLI-plus-browser workflow actually fits.

**A2 · Will anyone run Node** `WEB` `SYNTH`
> Folio's workflow requires Node 24 and terminal commands. Estimate what share of the A1 roles can or will run CLI tools, using job-post skill requirements, docs-as-code survey data, and Write the Docs community polls. Verdict: is the CLI a wedge into docs-as-code teams, or a wall in front of support teams?

**A3 · Willingness to pay** `WEB`
> Find pricing for 12 tools near Folio: help-center platforms, docs-as-code hosts, screenshot automation, and content QA. Build a table of price, unit (seat, article, site), and free tier. Then say where a local-only MIT tool could charge, if anywhere: support, a hosted verifier, templates, paid connectors, or nothing. Rejecting monetization is an allowed answer.

**A4 · Signs that a market exists** `WEB`
> Look for evidence from 2025–2026 that teams are leaving or consolidating help-center platforms such as Zendesk Guide, Intercom Articles, HelpScout Docs, Document360, and GitBook. Useful evidence includes price changes, sunset notices, migration guides, and "alternatives to X" search pages. Does a migration-exit story ("bring your Zendesk backup, leave with static HTML") have real pull?

**A5 · Where privacy is a requirement** `WEB`
> Name industries where help-center content must not pass through a third-party SaaS before publication: defense, healthcare, finance, government, and on-prem software vendors. Find concrete policies or procurement language, and estimate how many teams are affected. Is "local-only" a deciding factor anywhere, or just a nice-to-have?

**A6 · Agencies and freelancers** `WEB`
> Do technical writing agencies or freelance docs writers manage several client help centers? Would a portable, folder-based center plus a review bundle fit how they hand work back and forth? Find 5 agencies and describe their stated stack.

**A7 · Draft an interview script (do not send)** `HUMAN`
> Write a 20-minute discovery interview script for a support lead who owns a help center. Ask about past behavior, not opinions about Folio. Add a screener and a list of 3 places to recruit. Do not contact anyone.

**A8 · Who keeps saying "docs drift"** `WEB`
> Collect 20 public complaints about help articles going out of date after a release, with source and date. Group them by cause: UI change, renamed setting, changed limit, deprecated flow. Map each cause to a Folio command, or record that no command covers it.

## B. Competitors and adjacent tools (beyond screenshots)

**B1 · Competitor map** `WEB`
> Map competitors on two axes: where content lives (SaaS or local/git) and where changes come from (manual, release-triggered, or AI-generated). Place 15+ tools: Document360, GitBook, Mintlify, ReadMe, Zendesk Guide, Intercom, HelpScout, Archbee, Docusaurus, Starlight, Scribe, Tango, Guidde, Dosu, Swimm, and others. Which quadrant is empty, and why: an opening, or no demand?

**B2 · AI that writes docs** `WEB`
> Look at tools that generate or update help articles from code, tickets, or product changes. What do they claim, and what can a user verify (for example, sample output or public changelogs)? Where do review and approval steps exist? Does Folio's "never approve automatically, keep the previous page" stance stand out, or does it only slow work down?

**B3 · Static-site docs frameworks** `WEB` `HANDS`
> Compare Folio's published site with Docusaurus, Starlight, MkDocs Material, and VitePress. Cover search quality, theming, i18n, versioning, and accessibility. Should Folio *publish into* one of these instead of owning a site generator?

**B4 · The Storyblok bet** `WEB`
> How big is the Storyblok ecosystem, does its plugin marketplace get traffic, and do Storyblok users run help centers on it? Compare the same for Contentful, Sanity, and Strapi. Keep, widen, or drop CMS export?

**B5 · Zendesk and help-desk import/export limits** `WEB`
> Check each major help desk's article API and import options, with rate limits, HTML allowlists, image handling, and locale rules. Which ones have a file-based import a person can do without an API token? This decides whether `export-desk` can extend past Zendesk.

**B6 · Teardowns of failed products** `WEB`
> Find 5 docs or help-center tools that shut down or pivoted between 2020 and 2026. Record the stated reasons. Which reason applies to Folio?

## C. Answer engines and AI readers

**C1 · How bots read help centers** `WEB`
> How do AI support bots (Intercom Fin, Zendesk AI agents, Decagon, and others) and public answer engines ingest help-center content: sitemaps, JSON feeds, `llms.txt`, or scraping? What structure helps them answer correctly? Compare that with what Folio publishes today (`articles.json`, `sitemap.xml`, headings, canonical).

**C2 · `llms.txt` and similar files** `WEB`
> What is the adoption status of `llms.txt` and `llms-full.txt` and of similar conventions, as of late 2026? Who reads them? Would emitting one fit the local-only boundary? It would be a static file, so likely yes. Is it worth one PR?

**C3 · Writing for people and for bots** `WEB` `CODE`
> Do Folio's six writing standards (Answer first, Key takeaways, Question headings, and the others) match published guidance on content that retrieves well? Find evidence for each standard, or evidence against it. Propose at most one new standard and say how it could be wrong.

**C4 · Searches with no article, at scale** `CODE` `WEB`
> `check-searches` matches only titles and headings. Collect public data, or make a synthetic set, of 200 real-looking support queries. Measure how often the title/heading match misses an article that does answer the query. Is the false-gap rate tolerable?

## D. Feature-cycle and workflow research

**D1 · Look back at PRs #25–#38** `CODE` `SYNTH`
> Read the CHANGELOG Unreleased section and the PRs from #25 to #38. For each feature, record the user story it implies, whether a test covers the full path, whether the README explains it once, and whether a new user would find it. Flag features that only make sense chained together, and say whether the chain is documented.

**D2 · Run a full week as a user** `HANDS`
> Copy the sample center and run one simulated release week: an issue export arrives, then a stale workflow fact, a new screenshot, a search gap, review, approval, publish, and a rollback. Log every command, the time taken, and each point where you had to reread the README. Output a friction log ranked by severity.

**D3 · Command sprawl** `CODE`
> List every `folio-local.mjs` subcommand and flag. Group them by job. Propose a smaller shape, such as 5 verbs, and report what would break. The verdict can be that the current shape is fine.

**D4 · Time to first published page** `HANDS`
> Measure time from a fresh clone to a published center for: (a) the portable demo, (b) the source checkout, and (c) a person bringing a Zendesk backup. Give the steps, the minutes, and where each attempt failed.

**D5 · What stays manual** `SYNTH`
> Folio deliberately leaves login, push, approval, and analytics to people. List every handoff point. Rate each one: intended and good, intended but costly, or accidental. Which intended handoffs would a buyer read as missing features?

**D6 · Order of features against demand** `SYNTH`
> After A1–A8 are done, re-rank planned and shipped features by demonstrated pain. Name the features that would be cut if the project restarted today.

**D7 · Shared facts at scale** `CODE`
> Shared release facts and `app-workflow.json` assume small catalogs. Build a 500-article synthetic center with 50 shared facts. Time `check-workflow`, `draft-workflow`, and a publish, and report where they become slow or unreadable.

## E. Product and UX review

**E1 · Heuristic UX review of Writer** `HANDS`
> Run Nielsen's 10 heuristics against the Writer, Review, and Choose an article screens. Take screenshots at 1440 and 375 widths. Rank up to 20 findings by severity, citing each screen.

**E2 · Accessibility audit** `HANDS` `WEB`
> Audit the editor and a published site against WCAG 2.2 AA, covering keyboard-only use, screen reader names, contrast, and focus order. Note how the European Accessibility Act, in force since June 2025, applies to customers' published help centers. Could Folio's published output carry a compliance claim?

**E3 · Review the README as a first page** `HANDS`
> The README is about 38 KB. Have a cold reader (a fresh agent with no context) try three tasks using only the README. Record where they got lost and suggest a split, for example a short README plus a docs center written with Folio itself.

**E4 · Empty, error, and refusal states** `CODE` `HANDS`
> List every refusal message: 2 MB limit, token in file, symlink, read-only folder, stale approval, and the rest. Check each one for plain wording, a next step, and consistency. Output a table.

**E5 · Browser support** `HANDS` `WEB`
> File System Access API support differs across Chromium, Firefox, and Safari. Record which Folio flows degrade in each browser, and how. Is "Chromium only" acceptable for the A1 roles?

**E6 · Localization** `WEB` `CODE`
> How many target companies publish help in more than one language? What would locale-per-article cost in the catalog, search, and Article Health? Defer or reject is acceptable; the run should record the cost.

## F. Technical and code-health review

**F1 · Maintainability audit** `CODE`
> Audit `app.js` (237 KB) and `verify.test.mjs` (392 KB) for module boundaries, duplicated logic, dead code, and test run time. Propose up to 3 splits, each with a risk note. Make no edits.

**F2 · Check the security boundary** `CODE`
> Try to break `connect-src 'none'` and the guarantee against writes outside the target folder. Cover imports (Markdown, docx, Confluence zip, OpenAPI), symlinks, path traversal in catalog paths, `theme.json`, and screenshot recipes. Write proof-of-concept repro steps only; do not ship exploits.

**F3 · Dependency and supply-chain review** `CODE`
> Review Tiptap, Playwright, esbuild, and the font package for licenses, update cadence, transitive count, and what the portable demo ships. Is the NOTICES file complete?

**F4 · Data-loss scenarios** `CODE` `HANDS`
> Model data-loss paths: browser storage eviction, clearing site data, two devices writing to one synced folder (Dropbox or iCloud), an interrupted publish, and the 50-draft cap. For each one, ask whether the user is warned and whether they can recover.

**F5 · Bus factor** `SYNTH`
> If Chris stops for 6 months, what breaks? Consider CI, the Node 24 requirement, Playwright browsers, and the GitHub Pages demo. List the knowledge that lives only in Chris's head.

**F6 · Performance budget** `HANDS`
> Measure editor load, typing latency on a 10k-word article, Article Health run time, and publish time at 10, 100, and 1000 articles. Set a budget.

## G. Distribution and positioning

**G1 · Where would someone discover Folio** `WEB`
> List channels: Write the Docs, r/technicalwriting, Storyblok marketplace, GitHub topics, Hacker News "Show HN", and docs-tool directories. For each one, give the expected audience fit and effort. Draft (do not post) one Show HN title and a 3-sentence body in plain, non-hype language.

**G2 · Positioning statements to test** `SYNTH`
> Write 5 one-line positioning options, for example "help center that never leaves your laptop", "release-to-docs checker", or "Zendesk exit kit". For each, name the assumption it bets on, and the A-item that would prove or kill it.

**G3 · Name and domain check** `WEB`
> Check "Minimus Folio" and "Folio" for trademark collisions in software and search crowding. Note any risk; do not file anything.

**G4 · Use Folio for its own help center** `HANDS`
> Does Folio's own help center run on Folio end to end with the local workflow? Record what had to be done by hand. Every manual step is a product finding.

## H. Unusual or speculative ideas (expect to reject most)

**H1 · Docs-drift CI check** `WEB` `CODE`
> Could `check-workflow` and `check-searches` run as a GitHub Action in a *product* repo, failing a PR that changes a limit without updating docs? Is there evidence teams want docs gates in CI? Does this fit the boundary? It runs locally in CI with no network, so it probably does.

**H2 · Signed approvals** `WEB` `CODE`
> Could approvals be cryptographically signed, giving an auditable record of who approved which revision, for regulated teams? Look for demand evidence in medical-device or fintech documentation rules.

**H3 · Offline field use** `WEB`
> Do field-service, kiosk, ship, or air-gapped sites need a static help center that ships on a USB stick or intranet? Look for real examples.

**H4 · A help center as a release artifact** `WEB`
> Would software vendors ship a versioned, static help center inside their on-prem product bundle? Look for vendors doing this today.

**H5 · Screenshot diffing as the main product** `SYNTH`
> If the screenshot slots plus capture plus review rows were spun out on their own, would that be a stronger product than the editor? Use the earlier screenshot review as input.

**H6 · Help articles from tests** `CODE` `WEB`
> Could Playwright end-to-end tests in a product repo produce both how-to steps and screenshots? Look for prior art and say why it failed or worked.

**H7 · Reversed review** `SYNTH`
> Instead of writers sending drafts to reviewers, engineers send a release fact and Folio shows which articles it breaks. Is this just D1 + H1, or a different product?

## I. Meta: how research is run

**I1 · Collect results** `SYNTH`
> Read every `runs/*/handoff.md` and build one table of ID, verdict, confidence, and next test. Mark contradictions between runs.

**I2 · Rerun on a different model** `SYNTH`
> Pick 3 finished runs. Rerun the same prompts on a different model or vendor. Record where verdicts disagree and why.

**I3 · Kill review** `HUMAN`
> Each month, Chris reads I1 and marks items reject, defer, or build. Record the reason on each line, even for keeps.

## J. Proposed by the 19 Dec 2026 research (not adopted)

An overnight research session on 19 Dec 2026 studied Folio demand, teams leaving hosted help centers, and what AI readers take from help centers. It ended with these verdicts: demand **revise**, leaving hosted help centers **revise**, AI readers **keep**. It covers parts of A1, A4, C1 and C2, but it did not use the shared preamble, and its write-ups are not in `runs/`.

Everything below is a **proposal**. Chris has not adopted any of it, and nothing here changes what Folio builds. Each item still needs its own run or a decision from Chris. Sources are named by publisher only. The full write-ups, with links, are kept outside this repo.

**J1 · Lead with the exit** `SYNTH` `HUMAN`
> The demand study found people asking to get articles out of hosted help centers, but no one asking for a browser-local editor. Zendesk's help article says it has no export tool, and a Zendesk product manager closed the export request as Not Planned in January 2025. Test a pitch like "Bring your Zendesk backup or GitBook Markdown, leave with a static help center that keeps your URLs", with the editor, Article Health and Revision Compare presented as what comes after the import. Feeds G2. Reject if one real Zendesk or GitBook leaver would not try the import.

**J2 · Keep old URLs with a redirect map** `CODE` `WEB`
> The exit study found that Zendesk's redirects stop the day Guide is cancelled, per one vendor's migration guide. The published site has no old-URL to new-URL map today. Propose a static redirect file written at publish time from the imported article URLs, and list the formats common static hosts read. It fits the boundary, since it is a static file. Reject if no common static host reads a file Folio could write.

**J3 · Keep every image when leaving** `CODE`
> Zendesk article HTML points at Zendesk-hosted images that break when the account closes. Folio's intake leaves remote images out. Downloading them would need network access, so a fetch is "reject unless the boundary changes". Inside the boundary: list every remote image an import left out, let the person drop the files in, and add a publish check that nothing still points at the old help-center domain. Reject if the list cannot tell an old-host image from any other remote image.

**J4 · Real `lastmod` in the sitemap** `CODE`
> Bing's webmaster guidance calls sitemaps a foundational signal for AI search and wants `lastmod` to match the real content change. Intercom Fin and the Zendesk crawler can start from a sitemap. Folio already publishes `sitemap.xml` and a canonical link on every page, but the sitemap has no `lastmod`. Add it from each article's approved revision date. Reject if approved revisions have no reliable date.

**J5 · A robots.txt with a separate training choice** `CODE` `WEB`
> OpenAI, Anthropic and Perplexity each document separate search and training bots, and blocking a search bot hides the site from that engine's answers. Folio's published `robots.txt` allows every bot. Propose keeping search bots allowed by default and giving the owner a training opt-out in `theme.json` or the catalog. Reject if the bots' own crawler pages no longer document the split.

**J6 · Check that articles read without JavaScript** `CODE`
> Fin's fast crawl mode runs no JavaScript, the Zendesk crawler reads only the initial page source, and a Microsoft post points to clear H2 and H3 structure. Folio's published pages are static, so this is likely true already. Add a publish or Article Health check that each article's text and real heading tags are in the HTML before any script runs. Reject if every published page already passes and nothing in Folio could change that.

**Deferred by that research:**
- `llms.txt` and Markdown copies of pages. No support bot or answer engine page that the study read says it reads them, and Google Search says it does not use them. Revisit with C2.
- JSON-LD. One Microsoft post recommends it, and Google says structured data is not required for its AI features.
- Intercom Articles, Help Scout Docs and Document360 importers. The evidence of teams leaving those platforms was weaker, and Intercom teams mostly keep their articles where Fin reads them.

---

## Suggested first batch

These are cheap, and each one informs several others:

- **D1** — PR #25–#38 look-back (code only, no web)
- **D2** — one simulated release week (friction log)
- **A1** — who has the problem
- **C1** — how bots read help centers
- **B1** — competitor map
- **F2** — boundary attack (protects the guarantee everything else depends on)

## Adding an item

Copy this block. Keep the prompt short enough to read in one breath. Give every item a reject condition in its prompt or verdict.

```markdown
**X9 · Short title** `WEB|CODE|HANDS|SYNTH|HUMAN`
> One-paragraph prompt. Name the evidence wanted, the output shape, and what would make it a reject.
```
