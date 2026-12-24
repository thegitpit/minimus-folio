# Security-boundary critic

Role: security-boundary critic, isolated first pass.
Pin: 8880e9f703948a04236e7fb26e0c0bda9a3eba57
Repo: /agent/repos/minimus-folio
Live demo: https://thegitpit.github.io/minimus-folio/
Live help: https://thegitpit.github.io/minimus-folio/help/
Date: 2026-12-24
Node: v24.24.0
Browser: Playwright Chromium, 1280×800 unless noted
Data: invented payloads only

Question under test: can an attacker or a hostile file break the offline guarantee, write or read outside the intended folder, turn an import into script, or escape published-page isolation?

Proof steps only. No product code was changed.

## What was not run

- Firefox and Safari
- A full clickjacking exploit that opens a center folder through a framed live demo
- DNS rebinding against the screenshot command
- Inspection of a downloaded portable `.tar.gz` for symlink members
- Windows path forms
- Isolated paths named in the assignment: `reports/research-debt/`, `docs/audits/`, `CHANGELOG.md`, GitHub PRs/issues, other specialists' files

## Claim labels

- FINDING: observed in this run, with a log or artifact
- HYPOTHESIS: plausible, not observed here
- HELD: a boundary that survived the proof
- NOT RUN: listed above

Severity used here: P0 data loss or a hole that harms a visitor on a common path. P1 a security hole or a blocked primary guarantee. P2 a narrower hole or missing header.

## Walk

The product claims zero backend, zero accounts, zero external network requests, and `connect-src 'none'`. SECURITY.md names XSS, Storyblok mapping, path handling in `demo/serve.mjs`, and the offline boundary as the issues that matter.

This pass tried those boundaries with invented files and local servers. It did not treat passing unit tests as proof.

## Findings

### S-1. `serve.mjs` follows a symlink out of the demo folder

Severity: P1
Label: FINDING

Repro:

1. Copy `dist-demo` to a temp folder.
2. Write an invented marker file outside that folder.
3. Create `leak.txt` in the copy as a symlink to the marker.
4. Serve the copy with `createDemoServer`.
5. `GET /leak.txt`.

Result: HTTP 200 and body `INVENTED_SECRET_FOLIO_AUDIT_SYMLINK`. Log: `logs/02-cli-proofs.txt`.

`safePackagePath` rejects `..` in the URL. `readFile` still follows a symlink whose path sits inside the package root. The server binds to `127.0.0.1`, so a remote host cannot fetch the file unless the operator has already exposed the port. A local page, another local user, or a later bind change can. SECURITY.md names unsafe file handling in `demo/serve.mjs`.

Action: after `stat`, `realpath` the file and refuse any target outside the package root. Add a test that plants a symlink and expects 404.

### S-2. The screenshot command reads any local file and writes a PNG of it into the center

Severity: P1
Label: FINDING

Repro:

1. Copy `demo/sample-center/catalog.json` and `articles/folio-save-a-draft.json` into an invented center.
2. Write a recipe whose `page` is `/etc/passwd`.
3. Run `node scripts/capture-screenshot.mjs --center <center> --recipe recipe.json`.

Result: exit 0. The command wrote `images/f0b6b70f85463439dc33b2b128d993317ca882af313bcce77812c2b5ebc9a1e5` and updated `slots.json`. The PNG is 1440×960 and shows the local account file as page text. Artifact: `capture-passwd.png`. Log: `logs/08-capture-passwd.txt`.

`readCaptureRecipe` accepts any non-URL string as a file path. `pageUrl` reads those bytes and serves them as HTML on loopback. The recipe is not limited to HTML, and it is not limited to the center or the recipe folder. An outside HTML file also captured: `logs/09-capture-outside-html.txt`.

The operator runs this command, so this is not a remote unauthenticated read. It is still a boundary break: a hostile recipe, or a mistaken path, copies local file contents into the center image store. A later publish can copy that image into the public site if the article slot uses it.

Action: accept only `.html` files, resolve them, and refuse paths outside an allowed folder. Refuse non-HTML bytes before Chromium opens them. Add a test that `/etc/passwd` writes nothing.

### S-3. The live demo and the README Python serve path can be framed

Severity: P2
Label: FINDING

Repro:

1. `curl -sSI https://thegitpit.github.io/minimus-folio/` and the live help URL.
2. Open a page with iframes pointing at the live demo, the live help center, and a published site served with `python3 -m http.server`.
3. Compare with `dist-demo/serve.mjs`.

Result:

- Live demo, live help, and live article responses send HSTS and `access-control-allow-origin: *`. They send no `Content-Security-Policy` header and no `X-Frame-Options`. Log: `logs/01-live-headers.txt`.
- The live demo iframe loaded Writer, including the four-step banner. `iframe-probe.png`. `iframe_live_editor_count=1`.
- A published site served with Python sent no CSP header and no `X-Frame-Options`. The body still has the meta CSP. Log: `logs/07-python-publish-headers.txt`. Both the Python-served help home and the live help home loaded inside iframes. `iframe-published.png`.
- Local `serve.mjs` sends CSP with `frame-ancestors 'none'` and `X-Frame-Options: DENY`. The local iframe did not load the editor.

Meta CSP cannot set `frame-ancestors`. README tells a publisher to serve the public directory with Python. That path drops the frame headers the portable demo server sets. The hosted demo has the same gap.

HYPOTHESIS: a framed live demo could be used for clickjacking against Open center folder. That click path was not completed.

Action: document that GitHub Pages cannot send `frame-ancestors`. For a self-hosted publish, give a serve command that sets CSP and `X-Frame-Options`, or ship a tiny static server with those headers. Do not tell publishers that Python `http.server` is equivalent to `serve.mjs`.

### S-4. JSON import stores a `javascript:` link in browser storage

Severity: P2
Label: FINDING

Repro: import a Minimus Folio JSON draft whose paragraph link href is `javascript:alert(1)`.

Result:

- `parseImportedDraftJSON` returned ok and kept `href: "javascript:alert(1)"`. Log: `logs/02-cli-proofs.txt`.
- After browser import, `localStorage` key `folio.demo.guides.xss-json.tiptap-v1` still contained that href. Log: `logs/06-followup-proofs.txt`.
- Writer rendered the link as `href=""`. Clicking it opened no dialog.
- Publish of a similar invented article omitted `javascript:` from the public HTML. `work/xss2-article.html`.

The editor and the publisher currently neutralize the URL. Import does not. Any later code path that trusts stored marks can revive it.

Action: strip unsafe link marks at import, the same way Markdown import already dropped `[bad](javascript:alert(1))`. Add a test that stored JSON cannot keep `javascript:`.

### S-5. Published isolation on the advertised hosts depends on a meta tag

Severity: P2
Label: FINDING

Local `serve.mjs` sends the CSP as a response header. GitHub Pages and Python `http.server` do not. The published HTML and the live demo HTML include a meta CSP with `connect-src 'none'`. A `fetch('https://example.com/')` from both the local demo and the live demo failed with `TypeError: Failed to fetch`. Logs: `logs/06-followup-proofs.txt`.

The offline claim held in Chromium for those two pages. The claim is weaker than the portable server: no header, no `frame-ancestors`, and GitHub also sends `access-control-allow-origin: *`.

Action: keep the meta tag. Stop describing the live host as if it had the same headers as `serve.mjs`.

## Proofs that held

These attacks failed. They are not findings.

- URL path traversal against `serve.mjs`, including encoded `..`, `%00`, and `/help/../../package.json`: all 404, `package.json` not leaked. POST returned 405.
- Markdown import of `<script>`, `<img onerror>`, and `javascript:`: stored as text. Preview HTML escaped the tags. No dialog. `import-md-preview.png`.
- Markdown file larger than 2 MB: refused.
- JSON `__proto__` / `constructor` keys: stripped. `Object.prototype` was not polluted.
- Storyblok import of script text in title and heading: kept as text in the parsed document.
- Review HTML export of a script title: escaped. No `<script>` tag. `work/review-xss.html`.
- Publish of script tags, `onerror` text, and a `javascript:` mark: public HTML escaped the text and dropped the unsafe href. Search index escaped `<` as `\u003c`.
- `theme.json` with a CSS breakout and an extra `css` key: ignored. Published page kept the default cream colors.
- `helpUrl: javascript:alert(1)`: publish refused the catalog.
- Catalog path `/../../escape`: skipped as missing path. Nothing written outside the output folder.
- `--out` inside the center, and `--out` equal to the center: refused. Catalog bytes unchanged.
- Image sidecar that is a symlink: omitted as not a regular file. Image not copied.
- Inbox image `../secret.png` and an inbox symlink to a file outside the inbox: refused.
- SVG drop inspect: rejected.
- Screenshot URLs `https://example.com`, `http://example.com`, `file:///etc/passwd`, credentialed loopback, and a password key: refused.
- Local demo walk, local help, live demo, and live help: no external HTTP requests in the Playwright log.

## Hypothesis versus finding

A finding needs a repro on this pin. "JSON import keeps javascript:" is a finding because storage still held the href. "Clicking that link executes script" is false in this run: the rendered href was empty and no dialog opened. "Python serve is missing CSP headers" is a finding. "Meta CSP failed to block fetch" is false: fetch was blocked. "Capture of /etc/passwd is remote code execution" is not claimed. The proof is local file bytes rendered into a center PNG.

## Strongest case Folio is not useful enough to recommend

The product's useful claim is a local editor that does not phone home and does not mishandle files. The browser walk kept `connect-src 'none'` on the local demo and the live demo. Publish escaped invented XSS. Those holds matter.

The same checkout still ships two local file-read holes. `serve.mjs` returns the target of a symlink planted in the demo folder. The screenshot command turned `/etc/passwd` into a PNG inside the center. The live demo and the README publish serve path can be framed, while the portable server cannot. JSON import keeps a `javascript:` href in `localStorage` after the UI hides it.

A factory that treats the offline sentence as done has not closed the file boundary SECURITY.md names. Folio is usable as a local drafter. It is not yet a product whose security boundary can be recommended without those repairs.

## Evidence that would change that verdict

- `serve.mjs` returns 404 for a symlink whose real path leaves the package root, with a test.
- `capture-screenshot.mjs` refuses `/etc/passwd` and any non-HTML file, with a test that the center `images/` folder stays empty.
- JSON import drops `javascript:` marks before storage.
- Published and live pages cannot be framed, or the README states that GitHub Pages and Python `http.server` cannot enforce framing and gives a header-setting serve path.
- A second browser confirms the live `connect-src` block and the iframe result.

## What held up

- Pin matched `8880e9f703948a04236e7fb26e0c0bda9a3eba57`.
- Local demo CSP header, `X-Frame-Options: DENY`, and `nosniff` were present.
- Path traversal strings against `serve.mjs` failed.
- Invented XSS in Markdown preview, review HTML, and published HTML was escaped or dropped.
- Publish refused overlapping output, `javascript:` help URLs, `..` catalog paths, and symlink image sidecars.
- Inbox refused `..` and symlink images.
- 2 MB Markdown import limit held.
- Chromium walks of the local demo, local help, live demo, and live help made no external requests.
- `fetch` to `https://example.com/` was blocked on the local demo and the live demo.

## Evidence list

Directory: `/tmp/folio-audit-first-pass/security/`

- `00-pin.txt`
- `logs/01-live-headers.txt`
- `logs/02-cli-proofs.txt`
- `logs/03-publish-proofs.txt`
- `logs/04-browser-proofs.txt`
- `logs/05-inbox-proofs.txt`
- `logs/06-followup-proofs.txt`
- `logs/07-python-publish-headers.txt`
- `logs/08-capture-passwd.txt`
- `logs/09-capture-outside-html.txt`
- `logs/10-iframe-published.txt`
- `capture-passwd.png`
- `capture-outside-html.png`
- `iframe-probe.png`
- `iframe-published.png`
- `import-md-preview.png`
- `work/review-xss.html`
- `work/xss2-article.html`
- `proof-cli.mjs`, `proof-publish.mjs`, `proof-browser.mjs`, `proof-inbox.mjs`, `proof-followup.mjs`
- `memo.md`
