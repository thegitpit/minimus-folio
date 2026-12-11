# Kaggle Learn and the folio

Job: someone drafting a help article should feel they are reading excellent documentation and, on that same page, applying the lesson. They leave with the article.

Person: a writer in Minimus Folio. The article is theirs. It leaves as Markdown, review JSON, an HTML review file, a ZIP, or a file in a center folder.

Looked at: Kaggle Learn, and how this repo teaches today. A Kaggle course is a short run of lessons. Each lesson is a clear tutorial, then an exercise that is a copy of a notebook with a few gaps. A check on the page says whether the gap is filled, still the starter, or wrong, and explains why. A hint, then a model answer, appear only if the learner asks. The courses are free because they bring people onto the platform. Accounts, completion records, certificates, and telemetry are how that platform keeps the learner. They are out of scope here.

## How this repo teaches today

Three surfaces, and they do different jobs.

The README and the sample help center are reference. The README is a careful manual: numbered steps, commands, and the rules for publishing, approval, and rollback. You apply it by producing a site or a file beside the page you read. The sample center (`demo/sample-center/`) is five finished guides plus `folio-review-a-draft`, which stays unpublished so someone can practice editorial review. You learn publishing by running it on those articles.

The bundled guides in `guides.js` open as drafts. **Create and save your first draft** asks you to change the opening paragraph and wait for **Saved in this browser**. **Use reusable sections and Preview** asks you to insert a warning and look at it. **Check Article Health and export a review bundle** tells you to read the six writing standards, compare a revision, and download a file. Headings are the reader's questions. Each section is one dense paragraph that names a whole workflow. The guide is already complete, so editing it practices the product.

The how-to template and the five article goals are the apply step. Each is a shaped outline in `index.html`. Paragraphs marked as template guidance say what belongs in that slot ("Name the problem the reader has, who it affects, and the outcome after the fix."). The first edit retires the mark. Article Health reports **Template guidance still in the draft** as a suggestion: "Replace this template guidance. It stays out of the export until the wording is yours." `sectionExamples` in `guides.js` are one-line models for a warning, a summary, a quick answer, an FAQ, and a procedure.

Article Health is the check on the draft. The six writing standards — Answer first, Key takeaways, Question headings, Fewer richer blocks, Media earns space, and Clean handoff — each read Met, Suggestion, or Did not run. A standard that did not run (no image, no link) stays unlabeled as a person's failure. Suggestions never block a download. Structural blockers do, and a disabled download says why.

## What fits a folio

**The explanation and the attempt share the draft.** A lesson is a short piece of finished writing in the shape you want, then a gap in that same shape. The worked lines stay labeled as the example. The gap becomes their paragraph. The guides already open as drafts, and the templates are already gaps. The missing pair is a model sentence beside the slot. The README stays the manual.

**One move, then stop.** A section teaches a single writing move: open with the answer, add a warning that names the consequence and the first action, or phrase the heading as the reader's question. Guide sections stay the reference for the product. A lesson section is one move long.

**The check talks about this draft, beside the section.** Unreplaced guidance already stays out of the export, and Article Health already says what to change. Put that reason next to the section they can still edit. "Still the starter" is the guidance mark. Writing standards stay suggestions. Structural problems stay the only reason a download waits. The result of a lesson is the draft, with no score beside it.

**A hint, then a model, only when they ask.** The hint names the move again in one line. The model is a local example, in the spirit of `sectionExamples`. They write a line into the draft themselves. The export already omits scaffold wording until it is theirs.

**The lesson ends as a file.** Done means the prompts are gone and Article Health will allow the download. They take Markdown, review JSON, the HTML review file, or a center article. The sample comparison on the first guide already keeps its own origin, so a sample is never stamped as their edit. The example stays the example. The file is theirs.

**A sequence is one article growing.** A few moves on the same draft: the opening, then a warning, then the headings, then the download. The five article goals stay shapes for a new article. Nothing locks the next shape until a previous one is "complete."

## What to leave alone

These keep a learner on the platform. They do not help someone finish an article they own.

- An account, a saved course record, a completion percentage, or a certificate.
- A copy of the exercise that lives in a hosted notebook list. Ownership here is the file leaving the browser.
- Hosted running of the lesson, and any check that needs a server.
- A hidden expected paragraph. A help article has no single correct wording. Structural checks and the six advisory standards are the check.
- Competitions, rankings, streaks, and a prompt to come back tomorrow.
- Telemetry of who opened a lesson, how long they stayed, or whether they finished.
- Prerequisite locks between lessons.
- The path from a free lesson to a signup.

## Already in the repo

Leave these as they are. The feeling comes from pairing a worked example with the gap, not from replacing them.

- Guides that open as editable drafts, including one that asks you to change the opening and reload.
- Template guidance that retires on edit, is flagged by Article Health, and is omitted from the export until the words are theirs.
- Advisory writing standards that never block, and structural checks that hold the review file until they are clear.
- A labeled sample comparison with its own origin.
- A download as the way a draft leaves the browser.
