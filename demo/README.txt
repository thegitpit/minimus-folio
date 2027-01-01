MINIMUS FOLIO PORTABLE DEMO
Chris Iacofano · minimus.digital/folio/
https://github.com/thegitpit/minimus-folio

Open a terminal in this folder and run the following with Node.js 24+.

  node serve.mjs

Open http://127.0.0.1:4173/ and keep the terminal running. Pass --port <number>
(for example, "node serve.mjs --port 8080") if port 4173 is already in use.
The demo runs offline. The four steps are tested in Chromium, Firefox, and WebKit.

Follow the four steps at the top: correct the first sentence, see what changed,
preview the article, and open the finished help center at /help/. Wait for
"Saved in this browser" and reload to see your edit persist. If your own draft
was the last thing you saved, it opens next time. A new draft asks once who is
starting it and saves that name as a decision note titled "Started by". Select Preview to read your draft, or Review to compare
revisions, read the six writing standards, and download a review file.
Revision compare stays empty until you change the draft or save a checkpoint.
The starter guide includes labeled sample comparison data. Media earns space
does not run without an image, and Clean handoff does not run without a link.
The HTML review file and the ZIP stay off until Article Health is clear.

"Choose an article" opens My drafts first: New blank draft, New support draft, Duplicate current,
and Import draft (.json, .md). The library keeps the 50 newest drafts and names
any older draft it removes. The open draft stays. Importing Markdown exported
from Minimus Folio restores its section patterns. Import accepts Minimus Folio
JSON, Tiptap JSON, Markdown, and Storyblok JSON, up to 2 MB. A Minimus Folio
JSON file can replace the draft it was saved from after you confirm. Other files
open as a new draft in My drafts. Templates and starters also include the other
guides, five article goals, a blank draft, and a how-to template.
Lay out the details is a reference article. Article Health asks for a heading
with facts under it, and the task-article checks stay quiet. A How-to in
Preview shows the steps that were typed.

Your drafts belong to this browser profile, address, and port. If the same
draft is edited in two tabs, both versions are kept, and the later one becomes
a separate draft in My drafts. Copy important text before clearing browser data
or using "Reset current draft". If browser storage is full, unsaved edits stay
only in the open tab, so download a copy before closing it. An HTML review
report cannot restore a draft. It does show comments and decision notes. Review
JSON and Markdown can be imported again from Choose an article. Importing
review JSON restores those notes on the draft the file belongs to. Markdown
does not include them. Review downloads are for reading and sharing. Storyblok
export writes Richtext v2 or Blok JSON. The Blok mapping stays in this browser.

Open center folder reads a shared catalog, review files, and images. Review
lists each publishable article whose approval is missing or stale. The row
says words, picture, or both. A missing image says picture missing. Choosing
a row opens that article and compares it with the last approved revision.
A picture-only change does not read as a rewritten paragraph. The sample
guide keeps its own comparison. Not relevant hides that row until the inbox file
or release sentence changes, or the row is restored. It also returns when a
release adds another change to the article. Publish keeps the previous page
until that revision is approved. With
write access, Save center article writes back to the folder. Add to center
gives a My drafts article an ID, path, and category. If write access is
unavailable, open the folder read-only and use Save center article to
download replacement files. Follow the prompt to place the files. Use Check
review file to compare the latest review file before downloading.

Try the bundled sample-center folder. It contains five publishable guides
and one unpublished review draft. Open a copy to edit it and pass the copy's
path as --center. In Review, choose Publishable for the public site for an
eligible article, then save it to the center.

Publish the sample using this command.

  node publish-center.mjs --center sample-center --out folio-help-site

Choose a new or empty output directory. Publish builds and verifies the site
before installing it. Keep .folio-publish-manifest in the output so Folio can
verify and replace it on later runs. Use a different directory for old output
without a manifest or for output that contains local edits or extra files.
Serve the output folder with a static web server. If Python 3 is installed,
the following serves it at http://127.0.0.1:4174/.

  python3 -m http.server 4174 --bind 127.0.0.1 --directory folio-help-site

For a site served at a subpath, add --base /help/ with your actual URL prefix.
If that prefix repeats the start of an article path, the page keeps that
address. With --base /help/, an article at /help/save is in the folder save.
The HTML language follows
locale in catalog.json. Each page has a short description and a canonical link.
The output also includes sitemap.xml and robots.txt. sitemap.xml lists lastmod
from each published article's updated time. A category uses the latest time of
its articles, and the home page uses the latest time of all published articles.
A missing or invalid time is left out. Pages still do not load analytics or
chat. A support article stays off the site while its confidence is work in
progress.
Use categories and breadcrumbs to browse, or search by keyword or question.
Results show a linked article title, category, and excerpt. Try searching
for "How do I roll back a publish?"
The site also writes articles.json, a list of the published articles with
title, HTML body, URL, and updated time. Drafts are not in that list.
An optional theme.json beside catalog.json sets hex colors, a serif or sans
font, a stack, sidebar, or preview layout, and a logo that is already an image
in the center. Sidebar places the category links beside the article. Preview
shows the article, the related-articles section, and a figure labeled
Screenshot. A slot in images/slots.json can point that figure at an image
hash in images/. The slot names the article and the step or screenshot
field, plus the alt text. A missing image leaves the figure empty. New or
changed image bytes do not approve the revision. The section lists the related articles that article
names, and the heading stays when the list is empty. Choose an article, open the center folder, and use
Published page to save that file. Set the layout to Preview and save, then
open Preview in Writer to see it. Republish to see the public page. Without
that file the page stays a cream stack with Georgia type. The article text
does not change. Raw CSS in theme.json is left out.
Site Design saves private drafts in this browser and writes theme.json only
after you review and apply. Publish stops when theme.json is damaged or uses
a newer format, and the previous site stays in place.
Site Design can also take a PNG, JPEG, or still WebP logo from your device.
It keeps that logo in the browser until you apply it. Download design files
gives a ZIP: copy its images file into the center's images folder first, then
theme.json beside catalog.json. A missing or unusable logo is left out of the
published pages and reported as theme.logoWarning.
Check linkWarnings in the publish report for links to missing pages,
unpublished articles, or missing headings. The report identifies the source
article, link text, and destination. Warnings are advisory.
Folio keeps CNAME, .nojekyll, and .git in the public folder. It stops before
it removes most of the site. Add --allow-removals when you mean it.
An article can name related articles with a related list of catalog paths or
center ids. The published page links to them. A missing target and an
unpublished target stay in linkWarnings.

Add --check to inspect the publish plan and its changes in read-only mode.
Use node publish-center.mjs --center sample-center --approve <article-id>
to approve the saved revision. Add --revision <revision-id> to require the
exact reviewed revision. Its first 12 characters are enough. Use --require-approval when publishing to
require a matching revision approval for every publishable article. An
approved article needs a new approval after a change to its public revision.
Until then readers keep the approved copy, and the other articles are
published. The report lists the waiting articles in held.

After replacing a published site, Folio keeps one prior build in the sibling
.<output-name>.folio-previous directory. Restore it with this command.

  node publish-center.mjs --rollback --out folio-help-site

Folio checks both builds against their manifests and swaps them. Run the
command again to switch back. Center articles and approvals stay as they were.

A help center can also be published from a GitHub repository, without a
terminal. See "Publish from GitHub" at
https://github.com/thegitpit/minimus-folio/blob/main/README.md#publish-from-github

The source checkout includes the local inbox, JSON review queue, watcher,
Chromium verification, release-note drafts, and section pattern reference.
Intake lists remote pictures it left out. Drop a local copy in the inbox
under the filename it names, then run intake again. Folio does not download
the picture.
A screenshot recipe can write PNGs of pages on this machine into center
slots. An HTML file has to be in the recipe's folder or the center folder.
A list names each slot. A password stops the command before it
writes. That command does not approve the revision, and it is not in
this portable demo. The sample list is screenshots.json. Every capture
uses the same browser settings. When the page looks the same, the slot
keeps its picture and the approval stays current. Review lists an
approved picture that has not been captured for more than a year.
A release JSON can add a change section to an existing article, create an
unpublished draft, or name one fact that updates every article that shares it.
A later release of that fact has to include each of those articles. Those
drafts stay off the public site until someone marks them. Intake does not
create a second center article from the generated Markdown when the release
command already created the note. A facts-only release does not create that
note, and intake does not add its generated Markdown as a center article.
An app workflow JSON file lists each step, default, or limit and the article
ids that state it. check-workflow names the articles that do not contain the
current sentence, or that still state an earlier one. The check is
read-only. draft-workflow replaces the earlier sentence in an unapproved
draft. Name that sentence in replaces the first time a fact changes, and
name the version, such as 1.6.0.
A missing article stops the command. Screenshots, analytics, and host
setup stay out of that file.
check-workflow reads the saved articles, so it can pass before readers see
a change. status reads the published site and reports each fact as current,
needs-publish, needs-approval, or outdated. It is read-only too.
Each run makes this comparison by itself when app-workflow.json is beside
the config. It also lists approved pictures that have not been captured for
more than a year. The site is still published.
A dropped searches.json lists phrases customers typed. check-searches names
the phrases no article title or heading contains. The check is read-only.
It does not load an analytics script. draft-searches writes an unpublished
article for each missing phrase and does not invent the answer. An edited
draft is left in place. Review lists that draft. Publish leaves it off
the site while the body still says the page does not have an answer.
A saved GitHub or Linear issue export can draft what shipped.
draft-issues writes an unapproved release section for each closed or
completed issue that names center articles. The command does not call
GitHub or Linear. A token in the file stops it before it writes.
export-desk writes zendesk-articles.json for approved articles. Folio does
not log in and does not push. HubSpot is not written.
See the "Run the local publishing workflow" guide in the sample center or
https://github.com/thegitpit/minimus-folio/blob/main/README.md#run-the-workflow-locally

The Minimus Folio code is available under the MIT License in LICENSE.
Third-party terms are in NOTICES.txt, assets/archivo-OFL.txt, and assets/atkinson-hyperlegible-next-OFL.txt.

You may redistribute the Minimus Folio name, logo, and wordmark as bundled with
an unmodified copy of the portable demo. Use your own branding when you
distribute a modified version or present a fork as a separate project.
