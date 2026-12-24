---
question: "How a published Folio center is read by a person searching for an answer"
date: 2026-12-24
actors: [Grok 4.7 independent usefulness audit]
decision: revise
next_action: "Fix ranking, excerpts, false partial hits, and the help 404 page before treating the sample center as a reader product."
---

# How a person searching a published Folio center finds an answer

Drawn from research-debt C1 and C4 after first pass. Run fresh on the live help center and a pin publish.

## Observed

- Live `/help/` byte-matched a pin publish with `--base /minimus-folio/help/`. [first-pass reader; coordinator hash-matched Writer assets]
- Home lists five articles and two categories. Search runs in the browser. [observed]
- `How do I check for broken links?` returned the check article. [first-pass reader]
- `Saved in this browser` ranked the approval article first. The save article, which contains the phrase, ranked second. [observed, coordinator]
- `Where do drafts save?` put the save article first with excerpt `Start a draft`. [first-pass reader]
- `Does Folio work offline?` returned a publish article. No article contains `offline`. [first-pass reader]
- Review and share sample drafts stay unpublished, so those reader questions have no public article. [observed]
- `/help/does-not-exist/` loads a broken Writer 404. [observed]
- JavaScript-off search does nothing and the page does not say so. [first-pass reader]
- Public help-center search guidance from Zendesk and Intercom ranks title matches high and shows a snippet from the matching passage. [observed from public help pages]
- Folio publishes `articles.json` and `sitemap.xml`. This audit did not test bot readers. [observed for the files; bot ingest unverified]

## Inferred

A person searching this sample center can sometimes land on the right title and still miss the answer in the excerpt. They can also open the wrong article, or leave the help center through a 404. The sample is an operator manual more than a reader help center.

## Verdict

**revise**

Keep static publish, categories, and client search. Revise ranking, excerpts, empty-state honesty, unpublished-task coverage, and the help 404.

Confidence: high for the walked queries.

Cheapest next test: ten invented customer questions, first-hit title and excerpt scored by a reader who has not seen Folio.

Fact that would change the verdict: those ten questions either open an article whose first excerpt contains the answer, or show an honest empty state, and a mistyped help URL stays inside the help center.
