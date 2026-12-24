---
question: "Who would use a browser-local help editor, and whether requiring Node is a wall"
date: 2026-12-24
actors: [Grok 4.7 independent usefulness audit]
decision: revise
next_action: "Name the intended publisher on the live demo. If that person cannot run Node, the CLI publish path is a wall."
---

# Who would use a browser-local help editor, and is Node a wall?

Drawn from research-debt A1 and A2 after first pass. Run fresh on pin `8880e9f`. No interviews. No outreach.

## Observed

- The live demo lets a visitor draft with no account and no Node. [observed]
- Publish, rollback, `review --short`, and the portable `serve.mjs` path need Node and a terminal. [observed]
- README asks for Node 24+. This host's default Node was 22.24.0. Build, serve, and sample publish still ran on Node 22. [observed]
- Public docs-as-code tools in a 24 Dec 2026 search assume a repository, a generator, and a command line: `@doc-kit/cli`, clidoc, Helpbase. [observed from public pages]
- Folio's sample help center is written for an operator: catalog, publish command, approval, rollback. [observed]

## Inferred

Likely users who can live with Node: a docs-as-code writer, a solo founder who already clones repos, an engineer who owns a small help center.

Likely users for whom Node is a wall: a support lead, a support writer, a contractor who was sent a GitHub Pages demo link and asked to "publish the help center."

The live demo recruits the second group. The publish path serves the first.

## Verdict

**revise**

Keep the local CLI publisher. Stop presenting the hosted demo as if that publisher were optional for the visitor. Node is a wedge for docs-as-code teams and a wall for support teams. Folio currently invites both and finishes only one.

Confidence: medium. The wall is observed. The job-title demand is inferred from public docs-as-code practice, not from interviews.

Cheapest next test: watch one support writer and one docs-as-code writer try the live demo, then the README publish path, without help.

Fact that would change the verdict: a support writer finishes publish and rollback from the README without a terminal, or the product copy names Node as required before the demo starts.
