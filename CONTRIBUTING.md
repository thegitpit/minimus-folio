# Contributing to Minimus Folio

Thank you for your interest in contributing to Minimus Folio! Bug reports, documentation improvements, and focused fixes are very welcome.

Please note that this project follows our [Code of Conduct](CODE_OF_CONDUCT.md). For security issues, see [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Ways to contribute

- **Report a bug**: Open a [Bug report](https://github.com/thegitpit/minimus-folio/issues/new?template=bug_report.md) with your browser/OS version, reproduction steps, and what happened.
- **Suggest a feature or ask a question**: Start a thread in [GitHub Discussions](https://github.com/thegitpit/minimus-folio/discussions) or open a [Feature request](https://github.com/thegitpit/minimus-folio/issues/new?template=feature_request.md) before starting large work so we can align on scope.
- **Submit a pull request**: Fork the repository, create a focused branch, run the verification suite, and open a PR against `main`.

## Local development

Minimus Folio requires **Node.js 24+** and **Corepack** (pnpm 11).

```sh
corepack enable
corepack pnpm install --frozen-lockfile
corepack pnpm build:demo
node dist-demo/serve.mjs
```

Open http://127.0.0.1:4173/ (or pass `--port <number>`).

## Verification

Before opening a pull request, run the verification suite (requires Playwright browsers, `tar`, and a POSIX `unzip` binary):

```sh
corepack pnpm exec playwright install chromium firefox webkit
corepack pnpm verify
```

For quick static-only checks while iterating:

```sh
corepack pnpm verify:preview
```

`corepack pnpm verify` checks:
- Exact file allowlist match against `demo/package-allowlist.json`
- MIT license, `NOTICES.txt`, and Archivo and Atkinson Hyperlegible Next OFL license synchronization
- Zero banned network APIs (`fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`) and strict host allowlist in the built `app.js`
- End-to-end Chromium walkthrough with zero console/page errors and zero external network requests
- The four-step demo path in Chromium, Firefox, and WebKit at desktop and phone sizes. A browser that is not installed is skipped locally and required in CI
- Exported HTML review file, review JSON, checks JSON, and ZIP contents

## Key conventions

- **Offline-first boundary**: Never introduce external network requests, CDNs, remote fonts, or telemetry. The demo must continue passing the strict `connect-src 'none'` CSP and Playwright zero-external-requests check.
- **Keep bundled files in sync**: If you add, rename, or remove shipped files in `build.mjs`, update `demo/package-allowlist.json` to match.
- **Third-party notices**: Whenever runtime dependencies or bundled fonts change, run `corepack pnpm build:demo`, review the generated `dist-demo/NOTICES.txt` (or font OFL license), and update the checked-in file.
- **Sample guides & toolbar asset**: Edit `guides.js` to keep the bundled guides, comparison baseline, picker, routes, and related links aligned. `assets/toolbar.png` was captured from Chromium at a 1440 × 960 viewport; if you recapture it, update its dimensions and byte count in `guides.js` (note that `toolbar.png` is also referenced in `build.mjs`, `app.js`, and `review-bundle.js`).
- **User-facing copy**: Keep `README.md`, `demo/README.txt`, the in-app guides in `guides.js`, and related articles in `demo/sample-center/` aligned when a workflow changes. Add a release note under **Unreleased**. Keep the bundled editorial-review draft unpublished. If the sample-center files change, update the package allowlist as needed and verify the published links and searches. Update **What’s new** in `app.js` when `package.json` version changes.
- **Line endings**: This repository uses LF line endings (enforced via `.gitattributes`) so generated notice byte comparisons stay identical across macOS, Linux, and Windows.

## Releases (maintainers)

Releases are automated by `.github/workflows/release.yml`:
1. Update `version` in `package.json`, move the `Unreleased` notes in `CHANGELOG.md` into a matching version section, and add that entry to `changelogUpdates` in `app.js`.
2. Verify with `corepack pnpm verify`, commit, and merge to `main`.
3. Create and push an annotated tag matching `package.json` (for example, `git tag -a v1.0.0 -m "Minimus Folio v1.0.0" && git push origin v1.0.0`).
4. GitHub Actions builds the portable archive, checks `SHA256SUMS` and `git_dirty: false`, runs the full suite against the extracted archive, and publishes the GitHub Release automatically.
