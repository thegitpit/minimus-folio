MINIMUS FOLIO PORTABLE DEMO
Chris Iacofano · minimus.digital/folio/
https://github.com/thegitpit/minimus-folio

Open a terminal in this folder and run the following with Node.js 24+.

  node serve.mjs

Open http://127.0.0.1:4173/ and keep the terminal running. Pass --port <number>
(for example, "node serve.mjs --port 8080") if port 4173 is already in use.
The demo runs offline. The walkthrough is tested in Chromium.

Change a line in the opening guide, wait for "Saved in this browser", and reload
to see it persist. Select Preview to read your draft, or Review to compare
revisions, read the six writing standards, and download a review file.

"Choose an article" opens My drafts first: New blank draft, Duplicate current,
and Import draft (.json, .md). The library keeps the 50 newest drafts and names
any older draft it removes. The open draft stays. Importing Markdown exported
from Minimus Folio restores its section patterns. Import accepts Minimus Folio
JSON, Tiptap JSON, Markdown, and Storyblok JSON, up to 2 MB. A Minimus Folio
JSON file can replace the draft it was saved from after you confirm. Other files
open as a new draft in My drafts. Templates and starters also include the other
guides, five article goals, a blank draft, and a how-to template.

Your drafts belong to this browser profile, address, and port. Copy important
text before clearing browser data or using "Reset current draft". An HTML
review report cannot restore a draft. It does show comments and decision notes.
Review JSON and Markdown can be imported again from Choose an article.
Importing review JSON restores those notes on the draft the file belongs to.
Markdown does not include them. Review downloads are for reading and sharing.
Storyblok export writes Richtext v2 or Blok JSON. The Blok mapping stays in
this browser.

Open center folder reads a shared catalog, review files, and images. Save
center article writes that folder back. Add to center gives a scratch draft a
center id, path, and category.

Try the bundled sample-center folder. It contains the Minimus Folio Help
Center with three published guides and one unpublished review draft. Open a copy
of the folder to edit it. Save your changes before publishing your copy.

Publish the sample using this command.

  node publish-center.mjs --center sample-center --out folio-help-site

Choose a new or empty output directory. Publish builds and verifies the site
before installing it. Keep .folio-publish-manifest in the output so Folio can
verify and replace it on later runs. Use a different directory for old output
without a manifest or for output that contains local edits or extra files.
Serve the output with a static web server to use its category links and
search. Storyblok stays an export beside that site.
Check linkWarnings in the publish report for links to missing pages,
unpublished articles, or missing headings. The report identifies the source
article, link text, and destination. Warnings are advisory.

Add --check to inspect the publish plan and its changes in read-only mode.
Use node publish-center.mjs --center sample-center --approve <article-id>
to approve the saved revision. Add --revision <revision-id> to require the
exact reviewed revision. Use --require-approval when publishing to
require a matching revision approval for every publishable article.

After replacing a published site, Folio keeps one prior build beside the
output. Restore it with this command.

  node publish-center.mjs --rollback --out folio-help-site

Folio checks both builds against their manifests and swaps them. Run the
command again to switch back. Center articles and approvals stay as they were.

The Minimus Folio code is available under the MIT License in LICENSE.
Third-party terms are in NOTICES.txt and assets/atkinson-hyperlegible-next-OFL.txt.

You may redistribute the Minimus Folio name, logo, and wordmark as bundled with
an unmodified copy of the portable demo. Use your own branding when you
distribute a modified version or present a fork as a separate project.
