---
question: "Whether local-only is a buying reason or only a preference"
date: 2026-12-24
actors: [Grok 4.7 independent usefulness audit]
decision: defer
next_action: "Keep the boundary. Do not sell local-only as a proven buying reason until a buyer with a written offline rule is named."
---

# Is local-only a buying reason or only a preference?

Drawn from research-debt A5 after first pass. Run fresh. No customer contact.

## Observed

- Writer and published help keep `connect-src 'none'`. Chromium `fetch` to an outside host failed in first-pass security. [observed]
- GitHub Pages sends no CSP header. The meta tag still blocked connect in Chromium. [observed]
- Public products already sell offline or air-gapped help: Document360 WebHelp export, Docsie offline packages, self-hosted help centers. [observed from public pages]
- Those products sell a hosted or self-hosted reader site. Folio sells a browser-local editor plus a static folder. [observed]
- This audit found no procurement letter, no named buyer, and no interview. [observed]

## Inferred

Local-only is a real requirement in defense, health, finance, and on-prem shops. Public vendor pages treat it as a rule, not a taste. That does not prove those buyers want Folio. They may already have a self-hosted help center with accounts, search, and roles.

For a solo writer, local-only is more likely a preference: drafts stay on the laptop, no signup. The live demo already delivers that for drafting.

## Verdict

**defer**

Keep `connect-src 'none'`. Do not treat local-only as a proven buying reason. It is a preference for the demo visitor and a possible requirement for a buyer this audit did not meet.

Confidence: low on buying, high on the technical boundary holding in Chromium.

Cheapest next test: collect three public procurement or policy sentences that forbid third-party help-center SaaS, then ask whether Folio's missing accounts and roles would fail that same review.

Fact that would change the verdict: a named buyer whose written rule requires local-only drafting and who accepts a static publish folder with no accounts.
