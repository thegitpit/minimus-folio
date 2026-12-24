# Verification and maintainability critic

Role: verification and maintainability critic, isolated first pass.
Pin: 8880e9f703948a04236e7fb26e0c0bda9a3eba57
Repo: /agent/repos/minimus-folio
Live demo: https://thegitpit.github.io/minimus-folio/
Date: 2026-12-24

## Environment

- Host default Node: v22.24.0 (`/exec-daemon/node`). PATH also had nvm Node v22.23.4.
- Required by package.json: `"node": ">=24"`. No `.nvmrc` or `.node-version`.
- Node 24 used for the required verify run: v24.24.0 at `$HOME/.nvm/versions/node/v24.24.0/bin`.
- npm on Node 24: 11.21.3. pnpm: 11.13.1. `engine-strict=false`.
- Playwright on this machine: Chromium only. Firefox and WebKit were not installed.
- Working tree at pin, plus untracked `docs/audits/2026-12-independent/` that this critic did not open.

## What was not run

- Firefox and WebKit Playwright installs. Local `verify` therefore skipped those demo-path engines.
- Download of the GitHub Releases portable `.tar.gz`. Portable commands were judged from README, `demo/README.txt`, and `dist-demo/`.
- Native OS directory picker completion. Headless Chromium reported `showDirectoryPicker` as a function; the picker itself was not finished.
- Safari and Firefox against the live demo.
- GitHub Actions logs.
- Isolated paths named in the assignment: `reports/research-debt/`, `docs/audits/`, `CHANGELOG.md`, GitHub PRs/issues/prior reviews, other specialists' files.

Node 22 `npm run verify` was attempted once and failed only because `npm` was missing from a stripped PATH. The same verify body was then run on Node 22: `node build.mjs && node --test verify.test.mjs demo-path.test.mjs`. That is the `package.json` `verify` script.

## Claim labels

- FINDING: observed in this run, with a log or source citation.
- HYPOTHESIS: plausible, not observed here.
- HELD: a product or factory claim that survived this pass.
- NOT RUN: left undone, listed above.

## Walk notes

### README as a newcomer who wants to draft and publish

README.md is 497 lines and about 48,700 characters. It contains 21 `sh` fences and 29 shell command lines. After the sample-center publish steps, the file becomes a second manual for rollback, approval, inbox intake, watchers, release notes, workflow checks, search gaps, issue exports, Zendesk files, and a pattern-reference pilot.

Shortest README path to a first published page, starting from a source checkout:

1. Obtain Node.js 24+. README states this. The repo does not pin it with `.nvmrc`.
2. `corepack pnpm install --frozen-lockfile`
3. `corepack pnpm build:demo`
4. `node dist-demo/serve.mjs` if the newcomer also wants the editor. Publishing itself does not need the server.
5. Copy `demo/sample-center`. README says to copy it and does not give the copy command.
6. Browser: Choose an article, Open center folder, edit, Save center article.
7. `node scripts/publish-center.mjs --center my-center --out folio-help-site` from source. The nearby sample block shows `node publish-center.mjs --center my-center --out folio-help-site`.
8. `python3 -m http.server 4174 --bind 127.0.0.1 --directory folio-help-site`

That is five explicit shell commands after Node and Corepack exist, plus an unstated clone, an unstated copy, and a pile of browser decisions: live demo vs portable vs source; portable command vs `scripts/` command; writable folder vs read-only download; Publishable vs Ready for review; `--base` if the host uses a subpath; Python vs another static server.

A typical machine can easily be on Node 22. This host was. Node 22 is still a current maintenance line in many installs. README and `package.json` demand 24+.

The live demo link sits at the top. A newcomer who clicks it can draft. That click does not produce a published directory of their own center.

### Node 22 versus Node 24

FINDING. `build.mjs`, `demo/serve.mjs`, `scripts/publish-center.mjs`, and `scripts/folio-local.mjs` do not check `engines`. Grep of product `.mjs`/`.js` files found no Node 24 guard. The only `engines` field in product metadata is `package.json`.

Observed on Node 22.24.0:

- `node build.mjs` succeeded and wrote `dist-demo/`.
- `node dist-demo/serve.mjs` served `/` and `/help/` with HTTP 200.
- `corepack pnpm install --frozen-lockfile` printed `Unsupported engine: wanted: {"node":">=24"} (current: {"node":"v22.24.0"})` and exited 0.
- `node scripts/publish-center.mjs` published the five sample guides.
- The verify script body passed: 151 tests, 147 pass, 0 fail, 4 skipped, about 121 s.

Node 24.24.0 `npm run verify` also passed: 151 tests, 147 pass, 0 fail, 4 skipped, 123 s. `npm run verify:preview` passed: 2 tests, about 2 s.

The factory advertises Node 24+ and then ships a suite that does not enforce it. A newcomer on Node 22 can follow README far enough to build, serve, publish, and even pass verify, while a later Node 24-only API would be an untested cliff. The warning from pnpm is easy to miss.

### Verify coverage versus user paths

FINDING. `npm run verify` is a real suite. It is also able to miss a broken user path.

Node 24 `npm run verify` log: `/tmp/folio-audit-first-pass/verify/07-npm-run-verify.txt`. Result: pass, 123 s.

What the tests actually exercise, from test names and bodies:

- Browser Chromium: `Fresh browser walkthrough and exported files`; `Editorial standards, compare display, article goals, and review file`; `Browser Storyblok export/import plugin and stability regressions`; `Browser multi-draft library and Markdown (.md) import`; several `Browser center ...` tests; `The portable Minimus Folio Help Center can be edited, published, browsed, and republished`; `demo-path.test.mjs` `Demo path` and `Your own article`.
- Publish/CLI in process: many `Publish ...` tests, `Local workflow ...`, watcher, rollback, screenshot capture.
- Source or built-file string checks: `Static package, routes, notices and exact allowlist` reads built `app.js` and asserts banned APIs and hostnames. `The practice mistake is in the opening sentence and nowhere else` asserts `guides.js`. `Review file badges, section kinds, and article goal summaries` reads `index.html` for picker labels.

`verify:preview` runs only tests whose names match `Static`: `Static package, routes, notices and exact allowlist` and `Static portable archive publishes from a symlinked extraction path`. A broken Write/Preview/Review UI can pass preview.

Four skips on this machine, both Node 22 and Node 24:

- `Demo path` firefox and webkit
- `Your own article` firefox and webkit

README says: "The four-step path is tested in Chromium, Firefox, and WebKit." CONTRIBUTING tells a contributor to install all three. Local `verify` treats a missing browser as skip, and skip does not fail the suite. CI sets `CI` and installs all three. A factory laptop can declare done after a Chromium-only run.

`Fresh browser walkthrough and exported files` opens `/?mode=production`. That is a real editor walkthrough. It is not the hosted demo URL.

### Three or more visitor paths verify does not appear to cover

These are absences in `verify.test.mjs` and `demo-path.test.mjs`, confirmed by grep.

1. CLI help and wrong-command recovery. Neither test file contains `--help`. `node scripts/publish-center.mjs --help` exits 1 with `Unknown argument: --help`. `node scripts/folio-local.mjs` with no args or `--help` dumps one long usage sentence and exits 1. `node dist-demo/serve.mjs --help` starts the server.

2. The README serve step for a published site. Neither test file contains `python3` or `http.server`. Publish tests use Folio's own servers (`createDemoServer`, `createStagedSiteServer`). A broken README `python3 -m http.server ... --directory folio-help-site` path can pass verify. This pass ran that Python command against an invented output folder and got HTTP 200 for `/` and an article. The gap is coverage, and the path currently worked.

3. The live GitHub Pages demo. Neither test file contains `github.io`. Tests serve `dist-demo` on loopback. A hosted-demo regression can pass verify. This pass opened the live demo in Chromium: HTTP 200, four-step banner visible, Started by hidden, Open center folder visible.

Additional uncovered or weakly covered visitor paths:

4. Firefox and WebKit four-step path on a machine without those browsers. `demo-path.test.mjs` skips. README still claims those browsers.

5. README Preview instruction "see the warning below the Jump to navigation." Neither test file contains `Jump to`. `Fresh browser walkthrough and exported files` inserts a Warning and checks preview text. This pass opened the reusable-sections guide, inserted an invented warning, and saw `Jump to`. Coverage gap, current behavior held.

6. Native folder picker. Center-folder browser tests stub `window.showDirectoryPicker` or set it to `undefined` and use a file chooser. The OS picker a Chromium visitor actually sees is not the path under test.

7. Node version of the newcomer machine. Verify does not assert Node 24.

Reset current draft is covered: `Fresh browser walkthrough and exported files` clicks `[data-action="reset"]`. Do not list reset as missing.

### CLI help

FINDING. A newcomer cannot recover from a wrong command through `--help`.

- `publish-center.mjs --help` / `-h` / `help`: `Unknown argument: ...`, exit 1. No usage.
- `publish-center.mjs` with no args: `Use --center <folder> and --out <directory>.` That one line is the only recovery text.
- `folio-local.mjs` with no args, `--help`, `-h`, `help`, or `intake` without a config: one 500-character usage sentence, exit 1. No examples, no pointer to README.
- `serve.mjs --help`: starts `http://127.0.0.1:4173/`.

From a source checkout, the portable README command `node publish-center.mjs --center my-center --out folio-help-site` fails with `Cannot find module '.../publish-center.mjs'`. README does say to use `scripts/publish-center.mjs` from source. The CLI does not say that.

Logs: `05-cli-help-node22.txt`, `10-newcomer-publish-node24.txt`, `11-node22-publish-and-cli.txt`.

### README claims the live demo cannot finish

FINDING, from Chromium against the live demo and the live help center.

Held on the live demo:

- Editor loads. Four-step path is visible: "Step 1 of 4 · Fix the mistake..."
- Hosted demo does not show Started by. README discloses that.
- Choose an article shows My drafts, templates, Open center folder, Save center article.
- Live help center lists five published guides. Search for "How do I check for broken links?" returns "Check and approve a help center update". Search for "How do I roll back a publish?" returns "Roll back a help center publish".

Claims a newcomer can treat as complete when the live page cannot finish them:

- Opening blurb: "Export a review bundle or publish a local help center directory." On first live visit, Review showed Article Health "2 suggestions" and Download review file disabled, with "Preparing review file…". README does say downloads wait until Article Health is clear. Publishing a local directory still needs a folder on disk and the Node publisher. The live page has no publisher.
- "Try the live demo" sits beside "publish a local help center directory." The hosted editor can open a local folder in Chromium. It cannot run `publish-center.mjs`. A visitor who never leaves the browser never gets `folio-help-site`.
- "Run the workflow locally" and the inbox/watcher/generator commands are source-checkout work. The live demo does not run them.
- Portable demo instructions require Node 24+ and `node serve.mjs`. The live demo needs neither. A newcomer can think the hosted page is the whole product.

HYPOTHESIS. Firefox or Safari visitors may not get `showDirectoryPicker`. This pass only used Chromium.

## Findings

### V-1. `npm run verify` can pass while README browser claims are untested

Severity: high.
Repro: On this machine, Firefox and WebKit were absent. `npm run verify` on Node 24 exited 0 with 4 skipped tests. README still says the four-step path is tested in Chromium, Firefox, and WebKit.
Why it matters: the factory definition of done is this command. A Chromium-only pass is treated as done.
Action: make local verify fail when Firefox or WebKit is missing, or stop claiming those browsers in README unless CI is the only place that claim is true. Print skip counts in the verify summary that a human cannot miss.

### V-2. CLI tools have no `--help`, and `serve.mjs --help` starts a server

Severity: high for a newcomer, medium for a returning user who still has the README open.
Repro: `node scripts/publish-center.mjs --help`; `node scripts/folio-local.mjs`; `node scripts/folio-local.mjs --help`; `node dist-demo/serve.mjs --help`.
Action: add `--help` that prints required flags, one example, and the source-versus-portable script path. Make `serve.mjs --help` print usage and exit.

### V-3. Node 24 is required on paper and unenforced in the tools

Severity: medium.
Repro: run `node build.mjs`, `node dist-demo/serve.mjs`, `node scripts/publish-center.mjs --center ... --out ...`, and the verify script on Node 22.24.0. All succeeded here. pnpm warned and continued.
Action: either enforce Node 24 at the start of `build.mjs`, `serve.mjs`, and the publishers, or lower the documented floor to the versions the suite actually runs. Add `.nvmrc`.

### V-4. README drowns a newcomer before the first published page

Severity: high.
Repro: read README from the top as someone who wants to draft and publish. Count commands and decisions in the walk notes above. The local-workflow half of the file is a catalog of extra CLIs.
Action: put a one-screen "first published page" path at the top: Node version, copy sample, three commands, one browser save. Move inbox, watchers, and generators behind that path. Give the copy command. Give one publish command per layout, source and portable, and say which folder you must be in.

### V-5. The live demo cannot complete the publish promise next to its link

Severity: high for usefulness, because the first invitation is the hosted demo.
Repro: open https://thegitpit.github.io/minimus-folio/ and try to finish "publish a local help center directory" without leaving the browser. Drafting works. Publishing a directory does not.
Action: change the opening copy so the live demo is labeled as draft-and-preview only. Put the Node publish commands on that same first screen.

### V-6. `verify:preview` is a two-test static check

Severity: medium.
Repro: `npm run verify:preview` ran 2 tests in about 2 s. No editor click path ran.
Action: stop treating preview as evidence that a visitor path works. If preview stays static, say so in README and AGENTS.md.

### V-7. Several README visitor paths have no test name

Severity: medium.
Repro: grep `verify.test.mjs` and `demo-path.test.mjs` for `--help`, `python3`, `http.server`, `github.io`, and `Jump to`. All counts are 0.
Action: add one test each for CLI `--help`, README Python serving or an equivalent static serve of publish output, and the Jump to preview landmark. Keep hosted-demo checks separate and do not pretend loopback tests cover GitHub Pages.

### V-8. Source versus portable publish commands are easy to mix up

Severity: medium.
Repro: from the source root, run `node publish-center.mjs --center demo/sample-center --out /tmp/folio-audit-first-pass/verify/newcomer-node24/oops`. Exit 1, module not found.
Action: make the missing-file error name `scripts/publish-center.mjs` when run from a source checkout. Keep both commands in README, with the working directory on the same line.

## Hypothesis versus finding

A statement is a finding only when this pass observed it in a command log, a test file, README, product source, or the live demo. "Verify might miss X" is a finding when the test files lack X and a visitor path needs X. "Firefox users cannot open a center folder" remains a hypothesis because Firefox was not run. "Jump to is broken" is false: the probe saw it. "Python serve is broken" is false: HTTP 200. Those two are coverage findings, and the current behavior held.

## Strongest case Folio is not useful enough to recommend

The factory treats `npm run verify` as the definition of done. On this pin that command passed on Node 24 in 123 seconds and the same script body passed on Node 22 in 121 seconds. It skipped the Firefox and WebKit paths README advertises. It never asked the publisher for help. It never opened the live demo. It never served the published folder with the Python command README gives a newcomer.

A newcomer who clicks the live demo can correct a sentence and preview a page. That visitor still cannot finish the publish sentence printed next to the demo link. A newcomer who clones the repo meets a 497-line README, two different publish command spellings, a Node 24 demand the tools ignore, and CLIs that answer `--help` with `Unknown argument` or by starting a server.

The suite is large. Size is the factory's defense. Size did not stop a Chromium-only skip from counting as a pass, and it did not teach a lost newcomer the next command. Folio can draft and can publish a sample center when an expert already knows the path. The first-run path is still a maze, and the gate that is supposed to protect that path can miss it.

## Evidence that would change that verdict

- Local `npm run verify` fails when Firefox or WebKit is missing, matching the README browser claim.
- `publish-center.mjs --help` and `folio-local.mjs --help` print flags, one example, and the correct script path for the current folder.
- README opens with a first-publish path a newcomer can finish without reading the workflow catalog.
- Live-demo copy states that publishing a directory needs Node and a local folder.
- Node 24 is either enforced by the scripts or no longer claimed.
- A verify test fails if `--help`, Jump to, or the README static-serve step breaks.
- A newcomer on a Node 22 machine is either stopped with a clear message or supported on purpose.

## What held up

- Pin matched `8880e9f703948a04236e7fb26e0c0bda9a3eba57`.
- Node 24 `corepack pnpm install --frozen-lockfile` succeeded.
- Node 24 `npm run verify`: pass, 147 passed, 4 skipped, 0 failed, 123 s.
- Node 24 `npm run verify:preview`: pass, 2 tests, about 2 s.
- Node 22 build, serve, pnpm install, sample publish, and the verify script body all ran.
- Sample-center publish on Node 24 wrote five public guides and skipped two unpublished drafts. Python serve returned 200.
- Live demo loaded in Chromium with the four-step path. Live help search answered the two README queries.
- Chromium demo-path tests passed at desktop and phone sizes.
- The Chromium walkthrough exported review files and recorded zero external requests.
- Inserting a Warning on the reusable-sections guide showed Jump to in Preview.
- Center-folder, publish, rollback, approval, and local-workflow tests exist and ran. The suite is not only string matching.

## Evidence list

Directory: `/tmp/folio-audit-first-pass/verify/`

- `00-environment.txt` — pin, Node versions, Playwright cache
- `01-node22-build.txt` — `node build.mjs` on Node 22
- `02-node22-serve.txt` — `node serve.mjs` on Node 22
- `03-node22-pnpm-install.txt` — pnpm engine warning on Node 22
- `04-live-demo-fetch.txt`, `live-demo.html`, `live-demo-headers.txt`
- `04b-live-help.txt`, `live-help.html`, `live-articles.json`
- `05-cli-help-node22.txt` — CLI help and wrong commands
- `06-node24-pnpm-install.txt`
- `07-verify-meta.txt`, `07-verify-time.txt`, `07-npm-run-verify.txt`
- `08-live-demo-probe.txt`, `live-demo-probe.mjs`, `live-demo-articles.png`, `live-demo-review.png`, `live-help.png`
- `08b-live-help-search.txt`, `live-search-index.js`
- `09-verify-preview-meta.txt`, `09-verify-preview-time.txt`, `09-npm-run-verify-preview.txt`
- `10-newcomer-publish-node24.txt`, `newcomer-node24/`
- `11-node22-publish-and-cli.txt`, `newcomer-node22/`
- `12-verify-node22-time.txt`, `12-npm-run-verify-node22.txt`
- `13-jump-to-probe.txt`, `jump-to-probe.mjs`
- `14-test-names.txt`
- `memo.md`
