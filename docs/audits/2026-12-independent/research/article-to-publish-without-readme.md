---
question: "Whether a docs writer can finish one real article-to-publish loop without the README as a second product"
date: 2026-12-24
actors: [Grok 4.7 independent usefulness audit]
decision: reject
next_action: "Put a one-screen first-publish path in the product and the README. Until then, the loop needs the README and a terminal."
---

# Can a docs writer finish one article-to-publish loop without the README as a second product?

Drawn from research-debt E3 and D4 after first pass. Run fresh on the pin and the live demo.

## Observed

- Live demo: draft, preview, Review, download. No publish of the visitor article. [observed]
- **Add to center** with no folder: `Open the center folder before adding a draft to it.` [observed]
- Sample center article opened read-only: review download blocked, publishable mark hidden. [observed]
- Headed Chrome can save one center article to disk. Same-session reopen then showed the pre-save paragraph. Publish still needs the CLI. [observed]
- README publish path works for a person who copies `demo/sample-center`, runs `publish-center.mjs`, and serves the output. [observed]
- README is 497 lines. After the sample publish steps it becomes a catalog of workflow commands. [observed]
- `publish-center.mjs --help` is an unknown argument. [observed]
- Four-step demo never shows the publish command. [observed]

## Inferred

A docs writer who stays in the browser cannot finish article-to-publish. A docs writer who reads the whole README can finish the sample loop if they can run Node. The README is a second product: editor instructions, publish instructions, and a workflow manual in one file.

## Verdict

**reject**

The current loop cannot be finished without the README, a folder, Node, and a terminal. That fails the question.

Confidence: high.

Cheapest next test: give a cold reader only the live demo and one printed card with the three publish commands. Record whether they produce a page a second person can open.

Fact that would change the verdict: a writer finishes draft → center → published page → rollback using only on-screen copy, or using a README first screen that fits without scrolling past the workflow catalog.
