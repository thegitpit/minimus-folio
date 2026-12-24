---
question: "Which local help-center, documentation, and static-site tools would a non-coder actually use instead of Folio, and which jobs do those tools finish that Folio does not?"
date: 2026-12-24
actors: [Grok 4.7]
decision: pending
next_action: "Chris reviews this note. Keep Folio's local boundary. Decide whether the intended writer must finish publish, rollback, and two-tab draft safety without a terminal. Do not merge unless asked."
---

# Folio alternatives a non-coder would actually use

This note asks which public tools a non-coder would pick instead of Minimus Folio, and which jobs those tools finish that Folio does not. Product code was not changed. Nobody was contacted. No account was created. Walks used invented article text only.

Claim labels: **observed**, **inferred**, **assumed**, **unverified**.

## Pins and method

Checked 24 Dec 2026, afternoon Pacific.

| Surface | What was used |
| --- | --- |
| Folio `main` | `c1a0da0276f3dd323aa63a672ee870d5caf8fe2b` |
| Live demo | https://thegitpit.github.io/minimus-folio/ — `Last-Modified: Thu, 24 Dec 2026 21:37:08 GMT` (1:37 PM PT) |
| Site page | https://minimus.digital/folio/ |
| Live help | https://thegitpit.github.io/minimus-folio/help/ |
| Independent audit | `docs/audits/2026-12-independent/`. Verdict No. Product pin of that audit was `8880e9f`. Later `main` commits through `c1a0da0` added docs and changed the sample **Get help** link. Writer storage and the CLI publisher were not rewritten in that range. |
| Open pull request 66 | Research note only. Not merged. Not used as evidence of product change. |

Folio was walked in Chromium on the live demo. Alternatives were judged from public product pages and public help pages. Hosted editors were not signed into. HelpNDoc, Obsidian, TiddlyWiki, Google Docs, GitHub Pages, Netlify Drop, Help Scout, GitBook, and Zendesk were not run as installed or logged-in products.

**assumed.** A non-coder can use a browser, a file picker, and ordinary desktop menus, and will not open a terminal.

## Folio first look

The live demo opened **Create and save your first draft**. The four-step banner started at **Step 1 of 4 · Fix the mistake**. [observed]

A **New blank draft** accepted this invented article:

- Title: **Reset the lobby badge printer**
- Body: The lobby badge printer jams when a visitor card is thicker than 0.8 mm. Clear the tray, load a thinner card, and print one test badge before the next visitor arrives.

After **Saved in this browser**, reload kept the title and body. **My drafts** listed the article. [observed]

Review showed **Ready for review**, **Download review file**, and **Download Markdown**. After the title and headings were present, Article Health showed **4 suggestions** and the review download was enabled. Review also said: **When Article Health is clear, open the center folder, mark the article publishable, and save it.** **Publishable for the public site** was described as available only after the article is open from the center folder. Review had no **Publish** button and no **Roll back** button. [observed]

**Add to center** on that My drafts card said: **Open the center folder before adding a draft to it.** [observed]

The live help center listed the sample Writing and Publishing guides. It did not list **Reset the lobby badge printer**. [observed]

Two tabs on the same invented draft: Tab A saved `LANTERN-TAB-A-ONLY`. Tab B still showed the earlier body and still said **Saved in this browser**. Tab B then saved `LANTERN-TAB-B-ONLY`. Tab A still showed the Tab A sentence and still said **Saved in this browser**. No conflict warning appeared. Reload of Tab A showed only the Tab B sentence. [observed]

`/folio/` says a local command writes the help center and can restore the previous build. README publish is `node scripts/publish-center.mjs`. README rollback is `node scripts/publish-center.mjs --rollback`. [observed from those public pages]

The independent audit packet records the same split: a non-coder can draft, check, review, export, and keep a My drafts article in one tab; that person cannot publish their own article, cannot roll a site back, and cannot keep a draft safe in two tabs. P0 is F-01. [observed in the packet; two-tab loss re-observed on the live demo in this note]

An untitled blank draft in the first walk saved, reloaded, and then showed Review **1 blocker** with **Download review file** disabled. [observed] That path was not the titled article used for the rest of the walk.

This research did not run the Node publisher, a writable center folder, Firefox, or a phone. [unverified here]

## What a non-coder would actually open

A support writer or small-team publisher who wants a help center, and who will not use a terminal, is more likely to open tools that already have a Publish control than to install MkDocs, Docusaurus, or Folio's Node publisher. [inferred from public getting-started pages and from Folio's own CLI publish path]

| Kind | Tools judged here | Why a non-coder would pick them |
| --- | --- | --- |
| Plain editor plus a static or hosted help site | Google Docs, then Google Sites, GitHub Pages browser upload, or Netlify Drop | Docs is the editor they already know. Sites has a Help Center template and a Publish button. Pages and Drop host a folder of files. |
| Hosted help center a person can try | Help Scout Docs | Free plan includes 1 Docs site. Public docs say the editor needs no coding. Publish is a button. |
| Hosted documentation site | GitBook | Free plan, visual editor, Publish, version history, rollback. Closer to a docs site than to a ticket-desk help center. |
| Hosted help center with a trial | Zendesk | 14-day trial. Publish and restore are documented. Revisions are plan-limited. |
| Local or offline documentation | TiddlyWiki; Obsidian; HelpNDoc | TiddlyWiki is one HTML file in a browser. Obsidian stores notes on the device. HelpNDoc is a Windows GUI that generates HTML help. |
| Docs-as-code static site | MkDocs | Public getting-started page starts with `pip install mkdocs` and `mkdocs serve`. A non-coder would not start here. |

## Job table

Draft, review, publish, and roll back are judged for a non-coder with no command line. "If the browser or a second tab fails" is the draft-safety question.

| Tool | Draft | Review | Publish | Roll back | Browser fail | Second tab |
| --- | --- | --- | --- | --- | --- | --- |
| Folio live demo | Yes, one tab. [observed] | Yes: Review, Article Health, comments, review download when health is clear. [observed] | No. Needs a center folder and a Node command. [observed] | No. README rollback is a Node command. [observed from README] | One-tab reload kept the saved draft. [observed] Quota loss after reload is recorded in the audit, not re-run here. [unverified here] | Later save wins. Earlier saved sentence is gone. Both tabs still say **Saved in this browser**. [observed] |
| Google Docs | Yes, with a Google account. [observed from public Docs help] | Yes: comments, suggesting, version history. [observed from public Docs help] | **Publish to web** makes one public document URL. That is not a help center with categories and search. [observed] | Restore an earlier document version. That restores the draft, not a separate help site. [observed] | Online, every change is saved automatically. [observed] Offline needs Chrome or Edge, an extension, and setup while online. [observed] | Online, up to 100 tabs or devices can edit one file. [observed] Offline, a second tab is refused. [observed from a community thread; official offline page does not name that error] |
| Google Docs + Google Sites | Draft in Docs or on the Sites page. [inferred] | Docs comments, or Sites version history. [observed] | Sites **Publish** is a browser button. [observed] | Restore a site or page version in the editor. [observed] Whether the live site changes before the next **Publish** is inferred: Sites keeps a draft until Publish. | Sites version history can restore an earlier site. [observed] Account and network are required. [inferred] | Sites version history names who edited. [observed from a university guide; official page says editors can browse history] Two-tab overwrite was not walked. [unverified] |
| Google Docs + GitHub Pages upload | Draft in Docs. [observed] | Docs review. Pages itself has no article review. [inferred] | Possible in the browser: upload files, set Pages source. The writer must already have HTML files. Free Pages needs a public repository. [observed] | Revert a merged pull request in the browser, then merge the revert. [observed] A direct upload to the default branch may not create that pull request. [inferred] | Docs draft lives in the Google account. Uploaded site files live in the repository. [inferred] | Two uploads of the same file are separate commits. Conflict handling was not walked. [unverified] |
| Google Docs + Netlify Drop | Draft in Docs. The writer still needs a folder of site files. [inferred] | Docs review. Drop has no article review. [inferred] | Drop publishes a folder or ZIP. Docs say no account is required for a first drop. [observed] | **Publish deploy** on an earlier successful deploy. [observed] Default deploy deletion is 30 days, with named exceptions. [observed] | Same as Docs for the draft. The live site is the last published deploy. [inferred] | Not applicable to Drop itself. [inferred] |
| Help Scout Docs | Yes, in the Docs editor, after an account. [observed from Help Scout help] | Preview in a new tab. Draft autosaves and does not change the live article until Publish or Update. [observed] | **Publish** or **Update** in the editor. Free plan: 1 Docs site, up to 10 articles. [observed] | History can restore a previously published version. Unpublish keeps history. Discarded unpublished draft cannot be restored. Deleted articles cannot be recovered in the product. [observed] | Autosave writes the draft in Help Scout. [observed] What a closed browser keeps was not walked. [unverified] | Public editor pages do not describe a two-tab lock. [unverified] |
| GitBook | Yes, visual editor, after an account. [observed] | Change requests, preview, request review, merge. [observed] | **Publish** in the site header. Free plan includes publishing and version history. [observed] | Version history **Rollback** on a section. [observed] | Changes in a change request save automatically. [observed] Browser-crash recovery was not walked. [unverified] | Live edits can show other members in real time when unlocked. Live edits cannot be unlocked on a public published section. Published work goes through a change request. [observed] Two tabs of one person were not walked. [unverified] |
| Zendesk help center | Yes, after a trial or paid Suite account. [observed from Zendesk help] | Preview or View, then Publish from Save. [observed] A 2024 commenter reported the control had moved. Current UI was not opened. [unverified] | Save dropdown **Publish**. [observed] | Restore a previous article version on Growth and higher, or Knowledge Professional. Restore then Save or Publish. [observed] | Each save stores a revision. [observed] Unsaved browser loss was not walked. [unverified] | A 2023 public comment describes a later save overwriting a colleague with no warning. Current product behavior was not walked. [unverified] |
| TiddlyWiki | Yes, in a downloaded HTML file, no account. [observed] | No Folio-style Article Health or review bundle on the public getting-started pages. [observed] | The wiki file can be copied or hosted. That is not a generated help center with Folio's catalog, categories, and ranked search. [inferred] | Keep an earlier downloaded HTML copy. [inferred from the download saver] | Unsaved changes stay in the open file until **Save changes**. Browser **File / Save** does not save the wiki. [observed] Closing before save loses unsaved edits. [inferred] | Opening the same file in two tabs can overwrite the other tab's save. Core warning is an open GitHub issue from 2015, still open in the public record. [observed as a public issue; not re-walked] |
| Obsidian | Yes, local Markdown files, after installing the app. [observed from obsidian.md] | No built-in help-article review like Folio Review. [inferred] | Obsidian Publish is a paid cloud host. Public price: $8 per site per month, billed annually. [observed] A local vault alone is not a public help site. [inferred] | File recovery snapshots, default every 5 minutes, kept 7 days, device-local. [observed] That restores a note, not a published site. Publish-site rollback was not documented on the pages fetched. [unverified] | File recovery is the documented crash path. It is not a full backup. [observed] | Two windows on one vault were not walked. [unverified] |
| HelpNDoc | Yes, Windows GUI topic editor. [observed from HelpNDoc pages] | Preview via generated output or the built-in web server. [observed from search snippets of HelpNDoc docs; built-in server page not fetched] | **Generate Help** writes HTML documentation with a built-in search engine to a local folder. Putting that folder on the public web is a later host step. [observed for generate; inferred for public hosting] Personal Edition is free for personal use and adds a banner. [observed] | **Backup Project**, then open the backup. No automatic version history was found. [observed for backup] Site rollback is keeping the previous output folder. [inferred] | Unsaved project loss was not walked. [unverified] | Two copies of one project were not walked. [unverified] |
| MkDocs | Markdown files. [observed] | None in the product itself. [inferred] | `mkdocs build`, then upload `site/`. [observed] | Host-dependent. [inferred] | Ordinary file save. [inferred] | Ordinary file editors. [unverified] |

## Plain document editor plus a static help site

### Google Docs

Public Docs help says a person can write in the browser, share with Viewer, Commenter, or Editor, comment, suggest edits, and restore an earlier version from **Last edit** or **Version history**. Up to 100 people can work in one file at the same time. [observed]

**Publish to web** gives a view-only URL. The published document has no toolbar. That finishes a public page. It does not finish a help center with categories, breadcrumbs, and ranked search. [observed for the published document; inferred for the missing help-center shape]

If the browser closes after Docs has saved, the file remains in the Google account. [inferred from automatic save] Offline work is a separate setup. [observed]

Jobs this path finishes that Folio does not: comment-and-suggest review with other people, restore of an earlier draft from version history, and simultaneous editing without a silent overwrite. [inferred from the public Docs pages and from the Folio two-tab walk]

Jobs it does not finish: a Folio-style local help center, Article Health, or a review ZIP. [inferred]

### Google Sites

Google's Sites help documents Preview, **Publish**, Restricted or Public sharing, and search on a published site. Version history can restore a whole site or one page. [observed]

A Google Workspace post and a free Help Center template describe Sites as a way to build a help center without code. [observed from those public pages]

This is the static-or-hosted help site a non-coder is most likely to pair with Docs. [inferred]

Jobs it finishes that Folio does not: publish a multi-page help site from the browser, and restore an earlier site version from the editor. [inferred from the public Sites pages and from Folio's missing Publish button]

Sites needs a Google account and Google's servers. Folio's live demo does not. [observed]

Whether restore updates the live site before **Publish** was not walked. [unverified] Secondary guides say Publish is required after restore. [observed as secondary claims]

### GitHub Pages in the browser

GitHub Docs say a Pages site can be created from a repository, with `index.html` as an entry file, and Settings → Pages to publish. Files added in the browser are limited to 25 MiB each and 100 files at a time. On GitHub Free the repository must be public. The published site is public even if a paid plan allows a private repository. [observed]

A non-coder can upload a finished HTML folder without Git on the command line. [inferred from the upload and Pages docs] That person still has to produce the HTML folder. Docs **Publish to web** does not emit a Folio-like help center. [inferred]

Rollback of a merged pull request is a **Revert** button, then merge. [observed] Whether a first-time writer who only used **Upload files** finds that path is unverified.

If the browser fails after a Docs save, the draft is still in Google. If the browser fails after a Pages upload, the repository still has the commit. [inferred] Two browser uploads were not walked. [unverified]

### Netlify Drop

Netlify Drop publishes a folder, ZIP, or HTML file and returns a `netlify.app` URL. Docs say a first drop can happen without an account, then the project is claimed later. An update is another folder drop. Rollback is **Publish deploy** on an earlier successful deploy. [observed]

Drop finishes public hosting and a documented rollback without a terminal. [inferred] It does not draft or review the article. [inferred]

Deploy retention defaults to 30 days, with exceptions for the published deploy and the latest successful production deploy. A rollback target can disappear after that window. [observed]

This research did not drop a folder. [unverified]

## Hosted help center a non-coder can try

Help Scout Docs is the hosted help-center product used as the main comparison. Public pages were read. No trial was started. [observed]

Help Scout's editor help says the Docs editor needs no coding skills. Create article, write, **Preview**, then **Publish**. Drafts autosave. Autosave updates the draft only. The live article changes on **Publish** or **Update**. **Unpublish** keeps the article and its history. History can restore a previously published version. A discarded unpublished draft cannot be restored. A deleted article cannot be recovered in Help Scout. [observed]

The free plan includes 1 Docs site and up to 10 articles, with no payment method required for a free account. [observed]

Jobs Help Scout finishes that Folio does not: publish the writer's own article to a public help center from the editor, update that live article, unpublish it, and restore a previously published version, all without a command line. [inferred from Help Scout help and from the Folio live walk]

Jobs Folio finishes that Help Scout does not claim on those pages: no account, drafts that never leave the browser, `connect-src 'none'`, and a local review file. [observed for Folio; inferred for the Help Scout contrast]

Help Scout two-tab behavior, a crashed browser, and a real free-plan publish were not walked. [unverified]

### Nearby hosted tools

GitBook's public quickstart is account, **Create a site**, visual editor, **Preview**, **Publish**. Change requests hold edits until merge. Version history and rollback are on the Free plan. [observed] GitBook finishes publish, review-before-merge, and section rollback without a terminal. [inferred] It is a documentation site first. The Docs template includes a Help Center section. [observed] Account required. Live edits lock on a public published section. [observed] Two-tab behavior for one writer was not walked. [unverified]

Zendesk's public trial page offers 14 days, no credit card, including a help center. Article help documents Save, Preview, and Publish. Restore of a previous version is limited to named plans. [observed] Zendesk finishes hosted publish and, on those plans, article restore. [inferred] A public 2023 comment describes silent overwrite when two people edit one article. That comment is not a current walk. [unverified] Trial signup was not done. [unverified]

## Local or offline documentation tool

### TiddlyWiki

tiddlywiki.com says TiddlyWiki stores data and code in a single HTML file, needs no install, and can be used privately on the writer's own device. Getting started is download an empty wiki, open it, edit, and choose a save method. The default HTML5 saver downloads a new copy of the file. Browser **File / Save** does not save changes. [observed]

This is the closest local analog to Folio's "open it in a browser" start. [inferred]

Jobs it finishes that Folio's live demo also finishes: local drafting with no account. [inferred] Jobs it does not finish: Folio Article Health, review download, center folder, and a generated help-center site. [inferred]

If the browser closes before **Save changes**, unsaved tiddlers are not in the downloaded file. [inferred] Two tabs on one file are a documented overwrite risk in the public issue tracker. [observed as a public issue] This research did not open TiddlyWiki. [unverified as a walk]

TiddlyWiki does not finish the publish and rollback jobs Folio also leaves unfinished for a browser-only visitor. [inferred]

### Obsidian

obsidian.md says notes stay on the device, work offline, and are stored as Markdown files. File recovery keeps snapshots. Obsidian Publish is a separate paid host: select notes, press **Publish**. [observed]

A non-coder who wants local notes may already use Obsidian. [assumed] Publishing a help site then leaves the local-only boundary. [inferred]

Jobs Obsidian finishes that Folio does not: notes as ordinary files the writer can copy, and snapshot restore of a note. [inferred] Jobs it does not finish without Publish or another host: a public help center. [inferred] Two-window vault behavior was not walked. [unverified] The app was not installed. [unverified]

### HelpNDoc

HelpNDoc's public pages describe a Windows help-authoring GUI. **Generate Help** can write HTML documentation: web pages, styles, scripts, and a built-in search engine. Personal Edition is free for personal, non-profit use, with a banner in the output. It runs on Windows 10 or 11. [observed]

**Backup Project** writes a backup file the writer can open later. [observed]

HelpNDoc finishes a job Folio's browser path does not: generate a searchable HTML help folder from a GUI, with no terminal. [inferred from the generate docs] Public hosting of that folder is still a separate step. [inferred] macOS and Linux are out of scope for the product. [observed] The app was not installed. Crash, two-instance, and generated-site rollback were not walked. [unverified]

HelpNDoc is the local tool that comes closest to "write help, then produce a help site" without Node. [inferred]

## Jobs alternatives finish that Folio does not

For a non-coder with no command line, these jobs are finished by at least one judged alternative and not by Folio's live demo:

1. **Publish the writer's own article to a public help site from the editor.** Help Scout **Publish**, GitBook **Publish**, Zendesk **Publish**, Google Sites **Publish**. Folio Review has no Publish button. The live help center did not receive the invented article. [observed for Folio; observed from public help for the others]
2. **Roll back a published help site or published article from a browser control.** Help Scout history restore, GitBook Rollback, Zendesk Restore on named plans, Google Sites restore, Netlify **Publish deploy**, GitHub **Revert** of a merged pull request. Folio rollback is a Node command. [observed]
3. **Keep a draft when two tabs edit the same article, or warn before overwrite.** Google Docs documents simultaneous editing. GitBook documents live collaboration and change-request conflict handling. Folio two-tab save silently kept only the later sentence. [observed for Folio and for the public Docs and GitBook pages]
4. **Review with another person who is not sitting at the same browser profile.** Docs comments and suggesting, GitBook change-request review, Help Scout team users. Folio review files can be downloaded and sent by the writer. The live demo does not give the second person a shared editor. [observed for Folio download copy; inferred for the hosted review]
5. **Generate a searchable HTML help folder from a desktop GUI.** HelpNDoc **Generate Help**. Folio's generator is `publish-center.mjs`. [observed]
6. **Put a finished static folder on a public URL without Git or Node.** Netlify Drop, GitHub Pages browser upload. Folio's live demo does not upload. [observed for Folio's "nothing is uploaded" review copy; observed from Netlify and GitHub docs]

Folio still finishes jobs several alternatives do not: draft with no account, keep the draft in this browser, run Article Health, and download a review file, with `connect-src 'none'` on the live demo. [observed]

## Draft safety compared with Folio P0

Folio's open P0 is two tabs silently overwriting one saved My drafts article. [observed]

- Google Docs, online, is built for more than one tab on one file. [observed]
- GitBook change requests save automatically and can show conflicts when main has moved. [observed] One writer's two tabs were not tested. [unverified]
- Help Scout autosaves the draft. Two-tab overwrite is undocumented on the pages read. [unverified]
- TiddlyWiki's default save writes a whole file. Two tabs are a known overwrite risk. [observed as public reports]
- Obsidian writes local files and keeps snapshots. Two windows were not tested. [unverified]
- A closed Folio tab after **Saved in this browser** kept the one-tab draft on reload. [observed] A closed Folio tab is a different failure from two tabs.

A non-coder who already keeps research in two Docs tabs is moving from a tool that expects that habit to a Folio demo that does not. [inferred]

## Verdict

A non-coder who wants a help center, and who will not use a terminal, would actually use a hosted editor with a Publish button, or a plain editor plus a GUI site host. Help Scout Docs is the hosted help center that public pages say a person can try on a free plan. GitBook is the hosted documentation site with the same shape. Google Docs plus Google Sites is the plain-editor path. TiddlyWiki, Obsidian, and HelpNDoc are the local tools; of those, HelpNDoc is the one that generates a searchable HTML help folder from a GUI.

Those tools finish jobs Folio does not finish for that person: publish their own article, roll back a published page or site, and, in Docs and GitBook, review with someone else without a silent two-tab loss. Folio still finishes no-account drafting, Article Health, and a local review download. The live demo does not publish the visitor article, does not roll a site back, and does not keep a two-tab draft safe.

Local-only is not, by itself, a reason to stay on Folio if the job is a public help center. The local tools that avoid an account also leave publish unfinished, or they finish a local HTML folder and still need a host. The tools that finish publish ask for an account or a host.

Confidence: high on Folio's live-demo gaps, because they were walked. Medium on alternative jobs, because those jobs were read from public pages and not clicked through in signed-in products. Low on two-tab behavior outside Folio, Docs, and GitBook's public collaboration pages.

## What stayed unverified

- Signed-in walks of Help Scout, GitBook, Zendesk, Google Docs, Google Sites, GitHub Pages, and Netlify Drop. No accounts were created.
- Help Scout, GitBook, Zendesk, Obsidian, HelpNDoc, and TiddlyWiki two-tab or crash recovery, except where a public page already described the behavior.
- Whether Google Sites restore changes the live site before the next **Publish**.
- Whether a first-time writer who only uploaded files to GitHub Pages can find and finish **Revert**.
- Netlify Drop of an invented help folder, and whether a no-account drop stays reachable after the claim step.
- HelpNDoc generate, backup restore, and public hosting. The research host is not Windows.
- Obsidian install, File recovery restore, and Publish rollback.
- TiddlyWiki download-saver save, two-tab overwrite, and any help-center template.
- Folio Node publish, rollback, writable center-folder save, Firefox, Safari, and a phone. The independent audit recorded CLI publish and rollback on its pin. This note did not re-run those commands.
- Quota exhaustion, storage eviction, and private browsing on Folio.
- Open pull request 66. It remains an open research note about writable-folder save toast, health drawer, and Add to center. It is not merged evidence.

## What this note did not do

- It did not change product code, merge any pull request, or treat pull request 66 as landed.
- It did not contact anyone, post, or sign up.
- It did not copy proprietary source. Alternative claims come from public pages.
- It did not use real customer article text. The Folio walk used the invented lobby-printer article above.
