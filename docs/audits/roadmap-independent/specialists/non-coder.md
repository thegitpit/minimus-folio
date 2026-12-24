# Specialist memo: non-coder usefulness

Label key: **observed**, **inferred**, **assumed**, **unverified**.

## Question

Can a non-coder draft, review, health-check, export, and publish a help article?

## Scorecard

| Job | Result | Label |
| --- | --- | --- |
| Start Folio | README asks for Node 24+ and a terminal, or a release archive. This audit built from source. | observed for the source path |
| Draft | Blank draft, title, body, save, reload | observed |
| Review | Review dialog, Revision compare, comments | observed |
| Health-check | Starter and own draft readable. Sample center article blocked on read-only and writable opens | observed |
| Export | HTML and ZIP after health settles. Writable center-article review download stayed off | observed |
| Save to a writable center folder | Headed Chrome wrote one sample article to disk. Toast named the article and folder | observed |
| Add a draft to a writable center folder | Headed Chrome wrote the new article. Help center list stayed stale until folder reopen | observed |
| Reopen that saved article in the same session | Editor showed the paragraph from before the save | observed |
| Publish | Not available as a browser finish. Needs folder plus CLI | observed for the missing UI finish; inferred that a non-coder stops there |

## Observed friction a non-coder would hit

- Four-step path ends at someone else's help article.
- **Write my own article** starts a blank page, then asks who is starting.
- Publish controls live at the bottom of **Choose an article**.
- **Add to center** error can sit below the fold.
- Read-only folder still says to open the folder.
- Center article health can block download with no editable target.
- A wrong folder pick says **The center folder has no catalog.json.**
- After a successful center save, opening the same article again can hide the saved sentence.
- After **Save center article**, the toast can sit behind the dialog overlay.
- After **Add to center**, the new article can be missing from the Help center list until the folder is opened again.
- README is long. Portable `README.txt` is shorter and still command-heavy.
- Phone Writer works for typing. Center and publish were not re-walked at phone width.

## Inferred

- Folio is more useful today as a private drafting tool than as a help-center publisher for a non-coder.
- The local-only boundary is compatible with a clearer publish path. The missing piece is the last mile, not a hosted account.
- A non-coder who saves a center article and then opens it again from **Choose an article** may think the save failed.
- A non-coder who adds a draft and then looks at Help center may think the add failed.

## Assumed

- The intended usefulness test is a help article a reader can open, not only a review file on disk.

## Unverified

- A real non-coder session.
- Hosted demo first run.
- Whether a portable-archive user can publish without reading the source README.
