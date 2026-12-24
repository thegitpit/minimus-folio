---
question: "Where do minimus.digital names, capabilities, and try-this claims disagree with the Folio live demo, Folio main, and Money, and can a stuck Money user recover from Money help?"
date: 2026-12-24
actors: [Grok 4.7 cross-product research]
decision: pending
next_action: "Money coordinator links this note. Site, Folio, and Money owners decide which claims to align. No product change is made here."
---

# Cross-product claims: site, Folio, and Money

This note records a walk of [minimus.digital](https://minimus.digital) to the Folio live demo and back, then compares those public claims with Folio and Money. Product code was not changed. Nobody was contacted. Sample dollar amounts below are the invented figures already printed on the site or stored in Money’s sample forecast.

Folio is a weak home for a cross-product note. The note is here because that was the requested place. The Money coordinator will link it.

Claim labels: **observed**, **inferred**, **assumed**, **unverified**.

## Pins and later moves

Checked 24 Dec 2026, afternoon Pacific.

| Surface | Pin given | Recheck |
| --- | --- | --- |
| Site `thegitpit/minimus-site` `main` | `47251e685a783098f604631d21abc2c36e11d16e` | Moved to `747cfb404f8e3230083a868579227aa50c66ee6b` (`Move to Astro 7`, 12:32 PM PT). Live pages were fetched again after that deploy. The Folio, Money, and “Not public yet” claims quoted here were still present. |
| Folio `main` | `43c792f992102bf7e7429fea2ced36a240a0e2d6` | Moved to `8880e9f703948a04236e7fb26e0c0bda9a3eba57` (`Add a roadmap-independent usefulness audit`, 12:26 PM PT). That commit adds docs and evidence only. Product files used for this comparison are the same as the pin. |
| Folio live demo | GitHub Pages | Last-Modified at recheck: 12:30 PM PT. Starter title and four-step path still matched the walk. |
| Money `main` | `a608cb045895c75aa71f13c49236aa7a45ba5661` | Unchanged. |

**observed.** Site source at the pin is `src/content/portfolio.json` in the private site repo. Live HTML matched that copy on the walk.

## Walk path

**observed.** Path taken:

1. `https://minimus.digital/`
2. Folio card → `https://minimus.digital/folio/`
3. Try the live demo → `https://thegitpit.github.io/minimus-folio/`
4. Demo step 4 → `https://thegitpit.github.io/minimus-folio/help/save-a-draft/`
5. Help Center home → `https://thegitpit.github.io/minimus-folio/help/`
6. Back through the demo `minimus.digital` link to `/folio/`, then `← All Minimus Suite projects` to `/#suite`
7. `https://minimus.digital/money/`
8. `https://minimus.digital/about/`
9. `https://thegitpit.github.io/minimus-money/` (404)

The named suite products are **Minimus Folio**, **Minimus Fieldwork**, and **Minimus Money**. Short names Folio, Fieldwork, and Money also appear. About lists Fieldwork, Folio, and Money. The homepage intro lists Folio, Fieldwork, and Money. That order difference is not treated as a product-name mismatch.

## What matches

**observed.** These claims lined up across the site and Folio:

- Folio is the public tool. The homepage says “You can try Folio now.” Folio’s card says “Personal project · public demo and source.”
- The live demo URL, Help Center URL, and GitHub source URL on `/folio/` resolve.
- Drafts stay in the browser. The demo status reads “Saved in this browser” after an edit.
- Write, Preview, Review, Article Health, Revision compare, reusable sections, Ready for review, and Publishable for the public site exist in the demo.
- Publishing and rollback are local commands. `/folio/` says that. The Help Center has “Publish a help center from Minimus Folio” and “Roll back a help center publish.”
- Money still says it is not public. See the Money section.

**observed.** Money README and export package describe browser storage, no account, three statements, Excel/XLSX, CSV, a forecast JSON file, and a shareable URL hash. Those capability names match the site’s “Where it lives” copy at the README level. The running Money UI was not opened. See unverified items.

## Mismatches: site vs Folio live demo and Folio main

### Sample article name

**observed.** Homepage Folio card and `/folio/` specimen title: **Resetting a team export token**, labeled “How-to guide · Draft v2.”

**observed.** Live demo and Folio main open **Create and save your first draft**. `/folio/` prose says “The live demo starts with a sample guide you can edit.” The Folio page screenshot is that starter guide. The interactive specimen is a different article.

A visitor who follows “Try the live demo” does not land on the token article shown on the site.

### Try-this path

**observed.** `/folio/` §4 says: open the demo, edit the sample guide or start your own, drop in a warning, quick answer, or how-to, use Narrow Preview, clear an Article Health blocker, use Revision compare, mark Ready for review, mark Publishable, then run the local publish command, which can restore the previous build.

**observed.** The live demo’s four steps are: fix the first sentence, see what changed, preview the article, open the help center. The last step opens `/help/save-a-draft/`. Folio main `app.js` sets that href.

**observed.** The demo Review panel can mark Ready for review and Publishable. It has no Publish or Roll back control. Homepage card copy says “approve a revision, and publish a help center you can roll back.” That publish-and-rollback work is not a demo click path.

**inferred.** The §4 story describes the full Folio product, including local commands. The demo path is a shorter loop. The homepage card compresses that full loop into one sentence next to “Try the live demo.”

### Article Health labels and checks

**observed.** `/folio/` specimen Article Health shows Heading hierarchy, Link & image hygiene, Answer first, and Preview, with Pass or Advisory, and “0 blockers · review.html export unlocked.”

**observed.** Live demo Article health shows Answer first, Key takeaways, Question headings, Fewer richer blocks, Media earns space, and Clean handoff, with Met, Suggestion, or Did not run, and “0 blockers · 0 warnings · 2 suggestions.” Folio main README and `guides.js` use those six standards and those three status words.

**observed.** `/folio/` body copy does say “six writing standards.” The specimen does not show those six names.

### Revision compare wording and screenshot age

**observed.** Live demo Revision compare says “Since the starting guide” and “1 change since the starting guide.” Folio main `app.js` uses that phrase for the starter.

**observed.** `/folio/` screenshot Fig. 10a shows “Since the earlier guide” and “Earlier guide · captured 12/7/2026, 12:56:05 PM.” The caption says the panel is open on a sample guide. The visible article title in that screenshot is Create and save your first draft.

**observed.** Folio main README says the starter’s sample comparison keeps its own origin, `2026-12-05T00:00:00Z` in `guides.js`, and is not stamped with the time the page opened. The walk screenshot of the live demo showed “Starting guide · captured 12/24/2026, 8:31:14 PM,” the visit time. That live stamp was not re-opened after the 12:30 PM PT Pages deploy.

### Preview names

**observed.** Site copy uses “Narrow Preview” and “Desktop or Narrow Preview.” The demo Preview surface uses Desktop and Narrow. Same feature, different public name.

### Approve a revision

**observed.** `/folio/` capability 03 is “Approve a revision.” It then says Ready for review and Publishable are separate marks.

**observed.** In the demo, Ready for review “sends, assigns and publishes nothing.” Folio main README says a revision approval belongs to the local publisher and covers a specific saved revision.

**inferred.** “Approve a revision” on the site can be read as a demo action. In Folio it is a later local-publisher step.

### Help Center as “that same flow”

**observed.** `/folio/` says “The Folio Help Center is that same flow, already published.”

**observed.** Live Help Center articles: Save a draft in Minimus Folio; Publish a help center from Minimus Folio; Check and approve a help center update; Roll back a help center publish; Run the local publishing workflow.

**observed.** Folio main sample-center catalog also lists Review a draft before sharing and Share a draft between two people. Both are `publishable: false`. Live URLs `/help/review-a-draft/` and `/help/share-a-draft/` return 404. Folio README still describes five published guides.

**inferred.** The published Help Center covers save, publish, check, rollback, and the local workflow. It does not publish the review or share guides, and it does not start with the demo’s four-step path.

### Starter “Read next” hrefs

**observed.** After the live demo loads, the starter article contains links **Use reusable sections and Preview** → `/sections` and **Check Article Health and export a review bundle** → `/review`. Folio main `guides.js` writes those root-relative hrefs.

**observed.** `https://thegitpit.github.io/sections` and `https://thegitpit.github.io/review` return 404. The same paths under `/minimus-folio/` return 200 and serve the Writer shell.

**observed.** Folio main Preview click handling rewrites a guide path to the app base before opening it. A Preview click was not repeated after the DOM dump.

**inferred.** A copied or opened `/sections` or `/review` URL leaves the Folio demo. Choose an article can still open those guides.

### Back link

**observed.** Demo header `minimus.digital` and the finished-path “Back to minimus.digital” both go to `https://minimus.digital/folio/`, not the homepage. From `/folio/`, `← All Minimus Suite projects` returns to `/#suite`. The walk back worked. The demo back link lands on the Folio page.

## Money: public status, sample figures, capabilities

### Still not public

**observed.** Homepage suite intro: “You can try Folio now. Fieldwork and Money aren’t public yet, but each page has a sample to click through.”

**observed.** Homepage Money card: “Not public yet.” `/money/` opens with “Not public yet. Folio is the one you can try today.” Site pin `docs/ROADMAP.md` says Money and Fieldwork stay “Not public yet” until they open.

**observed.** `https://thegitpit.github.io/minimus-money/` returns GitHub Pages 404. `/money/` has no Money app link. The “Folio is the one you can try today” sentence links to the Folio demo.

The site still says Money is not public. That matches the missing public demo.

### Site sample figures vs the sample Money ships

**observed.** Site sample, labeled “Sample figures only. No real business is on this page.” Cash cushion $4,000. Homepage card uses the Planned expense line: $6,200, $6,350, lowest point March $5,000.

Baseline cash: Jan $6,200, Feb $6,650, Mar $7,100, Apr $7,550, May $8,000, Jun $8,450. Monthly net +$450.

Lower costs cash: Jan $6,200, then +$800 each month, Jun $10,200.

Planned expense cash: Jan $6,200, Feb $6,650, Mar $5,000, Apr $5,450, May $5,900, Jun $6,350. Copy says a $2,100 repair in March “brings cash close to the cushion.” March cash is $1,000 above the $4,000 cushion.

Baseline ledger: January cash $6,200; February sales collected +$3,100; wages and bills −$2,010; loan payment −$640; February cash $6,650.

**observed.** Money main `apps/web/src/store/sampleForecast.ts` ships a different invented sample, **Northstar SaaS & Services**. Starting cash `40000`. Cash cushion `10000`. Start January 2026. Recurring price 99, 15 new subscribers, implementation hours, retainers, payroll, rent, a loan, and a line of credit. `createInitialWorkspace` loads that sample, plus an Optimistic copy when scenarios are on. Money help e2e expects the persisted forecast name `Northstar SaaS & Services`.

**observed.** None of the site sample cash balances, the $4,000 cushion, the +$450 monthly net, or the March $5,000 low appear in that Money sample source.

**inferred.** The site sample is a separate six-month illustration. It is not the sample the Money app ships. A later public Money build would not open on the site’s $6,200 / $4,000 picture unless the site or the app sample changes.

The site sample is internally consistent as arithmetic. It does not match Money’s shipped sample.

### Capability wording vs Money source

**observed.** `/money/` says statements are worked out “for one year to ten.” Money help source says Essentials Horizon stops at 36 months, Full can cover up to 120 months, and a new blank Essentials forecast covers 12 months. One year to ten matches Full’s 12 to 120 months. The site does not name Essentials or Full.

**observed.** `/money/` says “Show the math,” “cash cushion,” “Side by side,” Excel, CSV, forecast file, and a share link. Money README uses “Show the Math,” cash cushion, scenarios, `.xlsx`, CSV, `.forecast.json`, and a URL-hash snapshot. Close names. Running UI labels were not checked.

**unverified.** Whether the unpublished Money UI uses the site’s exact control names.

## Money help: can a stuck user recover?

Money help is served from the Money app at `/help/`. **observed** from Money `help/README.md` and `apps/web/e2e/help.spec.ts`.

A local git clone of `thegitpit/minimus-money` failed in this environment: `gh` as the `cursor` account returned repository not found, and unauthenticated `git ls-remote` also failed. GitHub API reads at pin `a608cb045895c75aa71f13c49236aa7a45ba5661` succeeded. No local Money build was run. Opening Help from a running Money app is **unverified**.

Help articles read from source and from the committed `help/help-site/` pages:

| Article | What it covers |
| --- | --- |
| Choose how far ahead to forecast | Horizon menu, Essentials 36 months, Full 120 months, blank Essentials 12 months |
| Forecast limits | Same horizon limits, plus 10 MiB import cap |
| Move a forecast to another browser | Download JSON, import JSON, 10 MiB, failed import leaves the workspace unchanged |
| Run a Monte Carlo simulation | Full only, uncertainty range, 500 default iterations, P10/P50/P90 |

**observed.** There is no getting-started article, no cash-cushion article, no Show the Math article, no export or share-link article, no cleared-storage article, and no article that names the Northstar sample.

**inferred.** A stuck user who can still open Money and download a file can follow “Move a forecast to another browser.” A user whose browser storage was cleared cannot download the lost forecast from that article. Horizon and import-size questions have a page. Cash looks wrong, a share link fails, Excel export fails, or the sample forecast is confusing: help does not give a recovery path.

**inferred.** A stuck Money user cannot recover from these four articles alone. In-app Help link placement, search, and whether Help opens beside a broken forecast remain **unverified** without a local build.

Money help pages use Folio’s Help Center chrome and the breadcrumb “Minimus Folio › Help Center.” **observed** in `help/help-site/index.html`. That is a Folio publisher default, not a site claim.

## Unverified

- Local Money build and in-app Help walk. Clone failed; marked unverified as instructed.
- Money UI labels for Show the Math, export, share, Essentials, and Full.
- Whether a Preview click on the live demo rewrites `/sections` and `/review` after the 12:30 PM PT Pages deploy. Source says it does. The 404s for the origin-root URLs were observed.
- Live demo Revision compare capture stamp after the Pages redeploy.
- Fieldwork claims, except the shared “Not public yet” line.
- Whether production site HTML after Astro 7 still matches every pin sentence. Key Folio and Money claims were rechecked and still present.

## Decision

**pending.** This run records mismatches. It does not change site, Folio, or Money copy.

Highest-visibility mismatches:

1. Site Folio specimen article is not the demo starter.
2. Site Article Health specimen does not use Folio’s six standards or status words.
3. Homepage Folio card offers publish and rollback beside Try the live demo; the demo cannot do those steps.
4. Site still says Money is not public. That part matches.
5. Site Money sample figures and $4,000 cushion do not match Money’s Northstar sample, $40,000 starting cash, and $10,000 cushion.
6. Money help is four specialist articles. A stuck user cannot recover from them alone. In-app help remains unverified without a local Money build.
