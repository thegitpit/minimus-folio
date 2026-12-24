# Help-center publisher memo

Role: HELP-CENTER PUBLISHER specialist  
Pin SHA: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`  
Live demo: https://thegitpit.github.io/minimus-folio/  
Live help: https://thegitpit.github.io/minimus-folio/help/  
Browser: Google Chrome 157.0.8103.50, headed  
Viewport: 1440×960  
Node used for the publish path: v24.24.0 from `$HOME/.nvm/versions/node/v24.24.0/bin`  
Host default Node, recorded and not used for the main publish: v22.24.0  
Python used to serve published output: 3.12.3  
Date: 2026-12-24  

What was not run: Firefox, WebKit, a downloaded GitHub Releases tarball, `--require-approval`, `folio-local` intake/watch/approve, screenshot capture, `npm run verify`, a successful writable-folder save, Add to center with write access, a real public host upload, and a mobile viewport. The portable demo was built from a disposable copy of the pin with `node build.mjs`, then served locally.

Claim labels used below: observed / inferred / assumed / unverified.

## Answer

A non-coder can finish a draft in the browser and download Markdown, JSON, or a ZIP. That visitor cannot turn the draft into a published page or roll a site back from the live demo. [observed]

On the pin, a person who can use a terminal can copy `demo/sample-center`, publish with Node, serve the output, republish, and roll back. Readers then see the previous public page. The center article itself stays on the newer text. [observed]

The path requires Node and a terminal for publish, republish, and rollback. It requires a second static server to open the published pages. Python’s `http.server` is the README example. It does not require Python if some other static server is used. [observed]

The browser path that README and the sample articles describe is broken for the sample center: Review hides **Publishable for the public site** because Article Health reports a blocker the publisher cannot clear. [observed]

## Findings

### P-1 — P1 — Review hides the publishable mark on sample center articles

Label: observed

The sample articles tell the publisher to use **Publishable for the public site**. README says the same. On the pin-built local demo at `http://127.0.0.1:4183/`, and on the live demo, opening `Publish a help center from Minimus Folio` or the unpublished practice article `Review a draft before sharing` from a center folder shows Article Health **1 blocker**. The blocker text is **Protected source baseline unavailable**. The finding says it has no editable content target. Review then hides the whole **Share the draft** block, including the publishable checkbox.

Saving a checkpoint does not clear the blocker. After **Save checkpoint**, Review still showed `1 blocker · 3 suggestions`, and the publishable checkbox stayed hidden. [observed]

The unpublished practice article still contains the sentence “use Publishable for the public site when the article is eligible to publish.” The control that sentence names is not on the Review screen. [observed]

A publisher can still use **Save center article** in the Choose an article footer. That saves the current publishable flag. It does not give a visible way to change that flag. [observed]

Repro on the pin:
1. Build or serve the pin demo.
2. Choose an article → Open center folder read-only → pick a copy of `demo/sample-center`.
3. Open **Review a draft before sharing**.
4. Open Review, then Article health.
5. See the protected-source blocker. Scroll Review. The publishable checkbox is absent.

Evidence: `screenshots/43-local-center-review.png`, `screenshots/44-local-health.png`, `screenshots/47-unpublished-review.png`, `screenshots/48-unpublished-health.png`, `screenshots/54-after-checkpoint-review.png`, `logs/local-pin.json`, `logs/checkpoint-and-rollback.json`.

Action: give center articles a real immutable baseline, or stop treating a missing baseline as a blocker that hides publish controls. Until then, show **Publishable for the public site** even when that health check fails, and say why health is blocked.

### P-2 — P1 — A finished browser draft cannot enter the center without a writable folder

Label: observed

The invented article **Reset a shared mailbox password** saved in the live demo, previewed, and exported. **Add to center** failed with “Open the center folder before adding a draft to it.” **Save center article** failed with “Open this article from the center folder before saving it.” **Ready for review** recorded a local mark and stated that it publishes nothing. [observed]

Chrome exposed `showDirectoryPicker`. **Open center folder** opened the OS dialog **Select where this site can save changes**. This environment did not complete a write grant. The walk then used **Open center folder read-only** and the download path. [observed]

Read-only open worked. The sample articles appeared. **Save center article** downloaded `folio-publish-a-help-center.json`. After that file was placed in the center copy, the CLI published the edit. [observed]

Without write access, the visitor cannot add the invented draft to the center. The read-only path only edits articles already in the folder. [observed]

Repro on the pin:
1. Open the live demo or the pin demo.
2. Create a blank draft and write a finished article.
3. Choose an article → Add to center, with no folder open.
4. Open the sample center read-only and try Add to center again if write access is still missing.

Evidence: `screenshots/10-add-to-center-without-folder.png` was not kept; the toast is in the live walk logs and `screenshots/21-add-to-center-no-folder.png`, `screenshots/27-native-write-picker.png`, `screenshots/46-local-save.png`, `downloads/local-1798144496842-folio-publish-a-help-center.json`.

Action: make the read-only path able to add a new article by downloading a new review file and an updated catalog, or say in the Add to center error that a writable folder is required and that the live demo cannot publish.

### P-3 — U — Publish and rollback are terminal jobs

Label: observed

The live demo four-step path ends with **Open the help center**. That link opens the prebuilt sample article `/minimus-folio/help/save-a-draft/`. The banner says Folio publishes articles like this one, and that the visitor’s own edit stays in this browser. The visitor’s invented article is not on that site. [observed]

Publishing the disposable sample copy required:

```sh
node scripts/publish-center.mjs --center my-center --out folio-help-site
```

Rollback required:

```sh
node scripts/publish-center.mjs --rollback --out folio-help-site
```

A first rollback, before any replacement publish, exited 1 with `No retained build is available for rollback`. After a second publish, rollback restored the previous public HTML. Readers no longer saw `ROLLBACK MARKER: this sentence should disappear after rollback.` They saw the earlier sentence `Readers can search the published pages.` The center JSON still contained the rollback marker. [observed]

This is labeled in README. It is still a usefulness gap for a non-coder whose only tool is the browser.

Repro on the pin: follow README “Publish a public directory” on a disposable copy, then change one article, republish, and roll back.

Evidence: `logs/publish-1.json`, `logs/publish-2.json`, `logs/publish-3.json`, `logs/rollback-1.json`, `logs/rollback-too-early.err`, `screenshots/50-published-article-v2.png`, `screenshots/56-after-rollback.png`.

Action: keep the CLI, and stop the live demo from looking like the visitor published. Put the Node, terminal, and static-server requirement on the last demo step.

### P-4 — P2 — The center queue says publish keeps the previous page, then default publish does not

Label: observed

With the sample center open, Review listed five publishable articles as **Not approved**. The queue note says publish keeps the previous page until a revision is approved. The default publish command, without `--require-approval`, published those five articles anyway. [observed]

Repro on the pin: open the sample center, open Review, then run the README publish command.

Evidence: `screenshots/29-review-center-top.png`, `logs/publish-1.json`.

Action: say that approval is optional unless `--require-approval` is set, or make the default publish match the queue sentence.

### P-5 — P2 — Review ZIP keeps the untitled draft id after a rename

Label: observed

The live invented article was renamed to **Reset a shared mailbox password**. Markdown and review JSON used that title. The ZIP download was named `minimus-folio-draft-untitled-my20n93a-review-bundle-408bb2c7f5e05d7e.zip`. The files inside used the renamed title. [observed]

Repro on the live demo: rename a blank draft, clear Article Health enough to download, export the ZIP.

Evidence: `downloads/live-1798144240711-minimus-folio-draft-untitled-my20n93a-review-bundle-408bb2c7f5e05d7e.zip`.

Action: name the ZIP from the current title.

### P-6 — P2 — The health blocker offers Go to content and cannot be acted on

Label: observed

Article Health shows **Go to content** on **Protected source baseline unavailable**, and the same panel says the finding has no editable content target. **Could not be checked (4 items)** is also shown. [observed]

Repro: same as P-1.

Evidence: `screenshots/36-health-full.png`, `logs/blocker.json`.

Action: remove the dead Go to content control, and name the four unchecked items in the same panel.

### P-7 — P2 — Publish steps sit below the fold in Review

Label: observed

On a My drafts article whose health was clear enough to show **Share the draft**, the first Review screen ended at Storyblok. The publisher had to scroll to see Open center folder, the publishable hint, and Save center article. [observed]

Repro on the live demo: create a short finished draft, open Review, do not scroll.

Evidence: `screenshots/06-review-invented.png`, `screenshots/18-review-scrolled-share.png`.

Action: put the publish steps above the download block, or pin them in the Review footer.

## Strongest case that Folio is not useful enough to recommend

A help-center publisher who is not a coder can draft in the live demo and download files. That is a writing tool. It is not a publishing tool.

The same visitor cannot add that draft to a center, cannot see the publishable checkbox on the sample articles that teach publishing, cannot run the publisher, and cannot roll back. The last demo step opens someone else’s finished help center. The sample article then tells the publisher to click a Review control that health has hidden.

The CLI path works for a person who already has Node 24, a terminal, and a static server. That person is not the visitor the live demo invites. Folio should not be recommended as a way for a non-coder to publish and roll back a help center.

## Evidence that would change that verdict

- A browser-only publish of the visitor’s own article to a page a reader can open, with no Node and no terminal.
- Review showing **Publishable for the public site** on the sample center articles, including the unpublished practice draft, with a control that actually changes the flag.
- Add to center working from the read-only or download path, so a finished My drafts article can join the center without a write grant.
- A rollback control a non-coder can run, or a live-demo last step that says publish and rollback need Node, a terminal, and a static server.
- The same walk on Firefox and WebKit, and a successful writable-folder save.

## What held up

- The live demo drafted, previewed, and saved the invented article in the browser. [observed]
- Markdown copy and download, review JSON, and the ZIP worked after Article Health allowed the review file. [observed]
- Live help opened, listed five published guides, and search for “How do I roll back a publish?” returned the rollback article. [observed]
- Read-only center open worked. Check review file and Check catalog file appeared. Save downloaded the replacement review file. After catalog check, it also downloaded `catalog.json`. [observed]
- Pin `node build.mjs` produced `dist-demo` with `serve.mjs`, `publish-center.mjs`, `sample-center`, and a prebuilt `/help/`. [observed]
- Portable `node serve.mjs --port 4183` served Writer and `/help/`. [observed]
- README publish of the sample copy wrote five articles and skipped the two unpublished drafts. Search for “How do I check for broken links?” found the check article. [observed]
- Republish updated the public article. Rollback restored the previous public page and left the center article unchanged. [observed]
- Portable `node publish-center.mjs --center … --out …` published the same five articles. [observed]
- Host Node v22.24.0 ran `publish-center.mjs --check` and `serve.mjs` on this pin, even though README and `package.json` say Node 24+. [observed] That does not make Node optional.

## Exact steps that required Node, a terminal, Python, or a second server

Node and a terminal:
1. Put Node 24 first on PATH.
2. Copy `demo/sample-center` to a disposable `my-center`. This copy can be done in a file manager; the rest of the publish path was done in a terminal.
3. `node scripts/publish-center.mjs --center my-center --out folio-help-site`
4. After the Writer download was placed in the center: the same publish command again.
5. After the second article change: the same publish command again.
6. `node scripts/publish-center.mjs --rollback --out folio-help-site`
7. `node build.mjs` in a disposable source copy, to get `dist-demo`.
8. `node serve.mjs --port 4183` in `dist-demo`, kept running.
9. From `dist-demo`: `node publish-center.mjs --center … --out …` and `--check`.

Python and a second server:
10. `python3 -m http.server 4184 --bind 127.0.0.1 --directory folio-help-site`, kept running, to open the published pages. README’s example uses port 4174. That port was already taken, so this walk used 4184.

Browser only, no Node:
- Live demo drafting, Review, export, read-only center open, and download save.
- Opening live help.
- Opening the already published local pages after the static server was up.

Not required:
- Python, if another static server is used.
- A second Node process, except to serve the portable demo itself.

## Notes on live demo versus pin

The live demo reports version 1.1.0. The pin findings above were repeated on the pin-built local demo, not only on GitHub Pages. [observed] Whether GitHub Pages was built from this exact SHA is unverified.
