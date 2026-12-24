# Specialist memo: center folder and publish

Label key: **observed**, **inferred**, **assumed**, **unverified**.

## Observed

- CLI publish of `/tmp/folio-audit-43c792f/center/my-center` to a disposable output succeeded. Five articles published. Two skipped as `not publishable`. `evidence/publish-report.json`
- Published home search for `How do I roll back a publish?` returned the rollback article. `screenshots/21-published-help-search.png`
- Bundled `/help/` search for `How do I check for broken links?` returned **Check and approve a help center update**. A nonsense query showed **No articles match that search.**
- Unpublished `/review-a-draft/` on the CLI output returned 404.
- Chromium **Choose an article** lists **Open center folder**, **Open center folder read-only**, and **Save center article** at the bottom of the dialog. `screenshots/73-choose-footer.png`
- Read-only open of the disposable sample copy listed seven center articles and a read-only theme form. `screenshots/74-center-opened.png`
- **Add to center** with no folder, and after that read-only open, toasted **Open the center folder before adding a draft to it.**
- Opening **Publish a help center from Minimus Folio** from the folder worked. Review then listed five **Not approved** rows. `screenshots/90-center-publish-article.png`, `screenshots/91-center-review.png`
- **Save center article** on the read-only folder asked to download replacement files into `my-center`. The confirm was dismissed. `screenshots/94-save-center-footer.png`
- Firefox footer omitted **Open center folder read-only** and showed **Check review file** and **Check catalog file**. **Open center folder** opened a file chooser. `screenshots/83-firefox-footer.png`
- Headless Chromium **Open center folder** did not complete a write picker.

## Inferred

- A person who can run the README commands can publish the sample.
- A person who only uses the four-step demo never reaches those commands.
- Read-only open is an inspection path plus a manual file-replace path, not a one-click publish.

## Unverified

- Headed Chromium `showDirectoryPicker` write, Add to center, and Save center article back to disk.
- `--require-approval` publish of this sample copy. The standalone publish used here did not pass that flag, and the five publishable articles installed.

## Usefulness note

Publish exists. It is a local operator workflow. The default Writer loop does not carry a non-coder through it.
