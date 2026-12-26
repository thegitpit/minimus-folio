---
question: "What has to change for Folio to keep a help center correct and live without someone watching it?"
date: 2026-12-25
actors: [Claude Code]
decision: "Build steps 1 to 3, and let a merged pull request count as approval. Keep old links working (part of step 6). Check facts and pictures in every run (part of step 5). The rest of steps 4 to 7 is open."
next_action: "Chris decides when to release the version that has the GitHub Action."
---

# Can Folio be set up once and left alone?

The two earlier December audits ask whether a person can write and publish an article. This one asks what happens in the weeks after that. It was judged without the roadmap, at commit `01c6cb8`.

## Verdict

**Not yet.** Folio is a careful publisher for someone who is present for each change. Left alone, it stops at the first exception, holds back everything else, and does not tell anyone.

Four things cause that:

- One article that needs attention stops the whole site.
- The watcher misses changes, and can stop working without printing anything.
- Every change needs a terminal command. Writer shows what is waiting but cannot approve it.
- The site ends as a folder on one computer. Nothing puts it on a host or reports that it is out of date.

Folio already runs unattended in one place. `.github/workflows/pages.yml` builds, checks, and deploys Folio's own help center on every push to `main`. That path needs no laptop, no lock, and no watcher. It is not offered to users.

## Update, 25 December 2026

Steps 1 and 2 are built. They change the results of U-01 to U-08 and U-11. The table below still shows what happened at `01c6cb8`.

- U-02 is solved for people who publish from GitHub. An edit no longer blocks the other articles, and `approveMergedChanges` lets a merged pull request approve one. On a computer, every change still needs an approval.
- A broken link still stops the site when the page that has the link did not change, for example when another article was removed.
- Approvals now go out one at a time, and Folio keeps one earlier build. Rollback therefore takes back less than it did.

Step 3 is built. The action in `action.yml` is the package this note asked for, so nothing has to be installed. `init` writes the files, and the workflow file alone is enough to start.

- It removes the laptop, the lock, the restart, and the hosting problems for people who use it. A failed run can send an email.
- Approval no longer needs a terminal: a person pastes a line from the run summary. Every change needs its own approval unless `approveMergedChanges` is on.
- With `approveMergedChanges`, a merged pull request approves the articles it changed. It is off by default. The other parts of step 4, an Approve button in Writer and approving an import as one batch on a computer, are open.
- An article edited in both the inbox and the center still needs `reconcile` on a computer with Folio.
- A test help center in a separate repository was published to GitHub Pages this way. Setup, approval in the browser, holding an unapproved edit, and publishing it after approval all worked. Approving one of two waiting edits was not tried there.
- That test found two gaps. Nobody was told when an article was waiting, and the error with Pages off did not say what to do. The action now keeps an issue open while a person is needed, and names the setting to change. This is the part of step 5 that tells someone. The rest of step 5 is open.

Moved articles, from step 6, are done. This changes the results of U-09 and U-10.

- A renamed file keeps its article, and each old address leads to the page. A renamed file whose text changed a lot is still a new article, and the old page stays until a person removes it.
- The report lists a page whose file was deleted. It does not take the page down.
- The site has a `404.html` with search.
- Still open in step 6: full addresses in the sitemap, a next step when a search finds nothing, and the look of the default page.

Each run checks facts and pictures, from step 5. This changes the result of U-12.

- `run`, the watcher, and the GitHub Action compare the public pages with `app-workflow.json` and list approved pictures past the age limit. The findings are in the report, the short review, the run summary, and the GitHub issue.
- The GitHub workflow has a weekly timer, because time passes without a push. GitHub turns that timer off in a public repository after 60 days without activity, so a quiet public help center still depends on someone turning it on again.
- Only a picture from a screenshot recipe has a date. A picture in the inbox is never reported as old.
- Still open in step 5: the search list, a review date for articles, and opening Writer on a summary.

## What was tested

A three-article center was published from an inbox, then changed the way a real one would be. Each case ran the real commands in its own folder. Everything below was observed unless it says otherwise.

| ID | What was done | What happened |
| --- | --- | --- |
| U-01 | Edited two approved articles and approved one | The approved fix did not go live. The other article's stale approval blocked the site. Writer says "Publish keeps the previous page", which reads as one page, not all of them. |
| U-02 | Set `requireApproval` to `false` and edited an approved article | Still blocked as `approval is stale`. No setting lets a trusted source flow through. Only the generated section pattern reference can approve itself. |
| U-03 | With the watcher running, edited `inbox/setup/install.md` | No run and no message. `watch-local.mjs` reads Markdown only at the top of the inbox. Intake reads subfolders, so the edit waits until some other watched file changes. |
| U-04 | Dropped a ticket (`.txt`) and `openapi.json` into the inbox, then saved `theme.json` | No run for any of them. From the code, `.html`, `.docx`, `.zip`, `articles.json`, and `images/slots.json` are missed too. |
| U-05 | Killed the watcher during a run with `kill -9`, then restarted it | `.folio-local-lock` was left behind. The new watcher stayed alive, did nothing, and printed nothing. The approved change never went live. |
| U-06 | Ran the browser check while Chromium was missing, then fixed Chromium and restarted the watcher | No retry. The approved change stayed off the site until someone ran `run`. A Playwright update causes this on its own when the new browser is not installed. |
| U-07 | Edited one article in both the center and the inbox | The conflict stopped every article. Making both copies say the same thing did not clear it. |
| U-08 | Put `.DS_Store`, `CNAME`, or `.git` in the output folder, one at a time | Every publish failed. The message does not name the file. GitHub Pages uses `CNAME` for a custom domain. |
| U-09 | Deleted an inbox file | Its page stayed public. No report mentions it. |
| U-10 | Changed an article's address | The old address is gone. There is no redirect, and the site has no `404.html`. |
| U-11 | Emptied the catalog and the inbox | Folio published an empty site and reported `complete`. One earlier build is kept for rollback. |
| U-12 | Stated a fact in `app-workflow.json` that the article contradicts, then ran `run` | `run` reported `complete`. `status` reported `outdated`. `run` and `watch` never read the fact list, the search list, or picture age. |
| U-13 | Imported 40 Markdown files | 40 separate approve commands, each with its own revision ID. |
| U-14 | Opened the published `sitemap.xml` | Addresses are relative, such as `/guides/share-links`. The sitemap format requires full URLs. |
| U-15 | Searched the published site for something it does not cover | "No articles match that search." There is no next step, although the center has a **Get help** address. |

The findings from the earlier audits are still open. Since the commit they judged, product code changed only for the **Get help** address and the maker link. Two of those findings matter more here: two tabs overwrite each other (F-01), and a saved center article reopens with its old text (F-23).

## What has to happen, in order

### 1. Hold back one article, not the site

When an approval is stale, publish the last approved copy of that article and list it as waiting. `.folio-approved/` already stores the title, address, category, body, and related articles.

This was tried in a throwaway copy with a change of under 15 lines to `publish-center.mjs`. The approved fix went live, the unapproved page kept its old text, and the new text did not appear anywhere in the site. Eight existing tests assert the current rule and would need to change. The trial did not cover older approvals without a stored copy. Those should keep blocking.

Treat inbox conflicts and link warnings the same way. Clear a conflict when both copies match, and add a way to choose one side.

### 2. Make the watcher safe to leave

- Watch every file that intake and publish read, using one shared list so they cannot drift apart.
- Record the process ID in the lock. Clear a lock whose process is gone, and print a message while waiting on a live one.
- Retry a failed browser check on a timer.
- Name the unexpected file when the output folder is refused. Ignore `.DS_Store`, and keep `CNAME` and `.git`.
- Refuse to remove most of the site in one run unless a person confirms it.

### 3. Offer the setup Folio already uses for itself

Give users a GitHub Actions workflow: push Markdown, check, build, deploy. A failed run leaves the last good site up, and GitHub can email the owner. It removes the lock, restart, hosting, and alert problems together, and adds no Folio server or account.

This needs a package. The workflow commands currently run only from a source checkout. Add an `init` command that writes the config, the catalog, and the workflow file. Keep the watcher for people who need everything on one computer.

### 4. Approve where people read

- Add **Approve** to the center list in Writer. It shows "Not approved" today, and its only button is **Not relevant**.
- Approve a first import as one batch.
- Add an opt-in rule that treats a merged change in a named source as approved. The pull request is already a review. Leave it off by default.

Without that rule, Folio always needs a second approval per change. This is the setting that makes "forget it" possible.

### 5. Say one thing when a person is needed

Run the fact, search, and picture checks inside `run`, and end with one summary:

```text
Live: 42 articles, published today at 9:14
Waiting for you: 2
Out of date: 1
```

Open Writer on that summary when a center folder is connected. Today Writer opens on one article, and the center appears as a row of titles with no status. Give articles a review date too. Only pictures have one.

### 6. Protect readers as the center changes

- Write a redirect page when an address changes, and a `404.html` with search.
- Report a page whose source file was deleted, and ask whether to remove it.
- Accept the public site address in config, and use it for the sitemap and canonical links.
- When a search finds nothing, offer **Get help** with the phrase already in the email. Those emails can feed `check-searches`, with no tracking.
- Improve the default page. It uses browser-default type and form controls, and search is a small unstyled field at the top.

### 7. Stop adding commands

`folio-local.mjs` has 14 commands. A person who sets this up once should need three: `init`, `run`, and `approve`. Fold the checks into `run`, and leave the draft generators as extras. Pause new generators until steps 1 to 5 are done.

## What to keep

- No Folio server, no accounts, no tracking, and `connect-src 'none'`. None of these steps needs to change that.
- Approval tied to an exact revision, and the short text review.
- Building and checking beside the live site before replacing it, with rollback.
- Replacing an outdated sentence in place. Few tools track facts across articles, and this is the best reason to choose Folio. It only pays off once it runs by itself.

## How to tell it is done

Publish a center and leave it for 30 days with no terminal open. During that time, edit a file in a subfolder, leave one change unapproved, kill the process once, and rename one article. It passes if:

1. Every approved change is live within ten minutes.
2. The unapproved change held back only its own page.
3. The old address still leads to the renamed article.
4. The owner heard from Folio only when something needed them.

## What this review did not do

- The review itself did not change product code, and its trial patch was not kept. See the update above for the work that followed.
- It did not test macOS, Windows, a cloud-synced folder, or a run of several days. Long-run behavior is inferred from restarts and file changes.
- It did not run a GitHub Actions workflow for a user's center.
- It did not open a writable center folder in Writer. That part uses the code and the screenshots in `docs/audits/roadmap-independent/`.
- It did not ask any user. Whether people want this from a local tool is still the open question in `reports/research-debt/`.
- It ran on Node 22, and the project asks for Node 24.
