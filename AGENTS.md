# Minimus Folio — Agent Instructions

Brand source of truth: `thegitpit/minimus-brand`. Follow that repository for names, tokens, and settled decisions. This product changes only in this repository.

## Start here
- Read [README.md](README.md) for the product boundary, browser-local guarantee, and local publishing workflow.
- Check the active branch and recent `git log` before editing.

## Non-negotiable guardrails
- **Browser-local & offline-first:** Zero backend, zero accounts, zero external network requests (`connect-src 'none'`). Never introduce telemetry, external font/CDN fetches, or server dependencies.
- **Data safety:** Keep drafts, comments, checkpoints, and Storyblok mappings browser-local. Enforce the 2 MB import limit and never allow center saves or publishes to drop other articles or write outside the target folder.
- **Copy & disclosure:** Keep user-facing copy plain, factual, and free of hype or unapproved AI-marketing wording.

## Verification (Definition of Done)
- Run `npm run verify` (`node build.mjs && node --test verify.test.mjs demo-path.test.mjs`) before declaring any change complete.
- For static/preview changes, also run `npm run verify:preview`.

## Research, audits & evaluation runs
- When writing an audit, UX review, or research note under `reports/`, `audits/`, or `out/`, include the standard 6-line YAML header (`question`, `date`, `actors`, `decision`, `next_action`) or a `run.json` file.
