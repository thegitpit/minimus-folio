# Cross-exam

Each claim is labeled **observed**, **inferred**, **assumed**, or **unverified**. Challenges stay with the evidence.

## Writer loop specialist

**Claim.** The four-step path works.  
**Support.** Walk logs show correction, compare, Preview, and `/help/save-a-draft/`. **observed**  
**Challenge.** Step 1 selection was empty on the first walk.  
**Answer.** That walk typed immediately. The later walk waited and selected `when you close the page`. The path works when the click is allowed to finish. **observed**

**Claim.** The path teaches Folio.  
**Challenge.** Step 4 opens a bundled help article, not the visitor's edit. The banner says the edit stays in this browser.  
**Answer.** The path teaches Writer. It does not teach publish. **observed**

**Claim.** Reload persistence works.  
**Support.** Own drafts reopened after reload. Empty drafts did not. **observed**

## Review, health, and export specialist

**Claim.** Article Health blocked the starter after the demo edit.  
**Support.** First walk health drawer showed **Protected source drift**. **observed** at that moment  
**Challenge.** Later walks, including an immediate open after the same edit, showed 0 blockers and an enabled download.  
**Answer.** Treat the first-walk blocker as unsettled health, not a standing starter defect. Keep the screenshot as failed-timing evidence. **observed**

**Claim.** Own drafts can be exported.  
**Support.** After Preview, Review said **No findings** and downloaded HTML and ZIP. **observed**

**Claim.** Health copy is clear.  
**Challenge.** **0 check types could not be checked** sits above **Could not be checked (4 items)**.  
**Answer.** The four items are inapplicable profile checks. The two sentences still disagree. **observed**

**Claim.** Sample center articles can be reviewed like drafts.  
**Challenge.** Unedited **Publish a help center from Minimus Folio** was blocked by **Protected source baseline unavailable**.  
**Answer.** Center-article review download failed on the read-only open. On the later writable Chrome open, Review still showed **1 blocker · 3 suggestions**. The writable Article Health drawer contents remain **unverified**. **observed** for the Review badge

## Publish specialist

**Claim.** Folio can publish a help center.  
**Support.** `publish-center.mjs` built five articles from a disposable sample copy. Search worked on port `18081`. **observed**

**Claim.** A Writer user can publish.  
**Challenge.** The four-step path never calls the publisher. Review **Share the draft** asks for a center folder. Add to center needs a writable folder. Read-only save offered a download-and-replace prompt. The public site still needed a terminal publish.  
**Answer.** Publish works for a person who can run the CLI. It is not part of the default browser loop. **observed**

**Claim.** Read-only folder open is enough to add a draft.  
**Challenge.** After the folder listed seven articles, **Add to center** still said to open the center folder.  
**Answer.** Read-only open is not enough to add. The message does not say that. **observed**

**Claim.** Headed Chromium cannot save a center article.  
**Challenge.** Headed Google Chrome opened `my-center` with write permission and **Save center article** changed the article file on disk.  
**Answer.** Write-folder save is **observed** in headed Chrome. Playwright headed Chromium still did not present a native picker. Same-session reopen then showed the pre-save paragraph. **observed**

## Non-coder specialist

**Claim.** A non-coder cannot publish.  
**Support.** Publish instructions are terminal commands. The walked UI never emitted a public directory from the visitor draft. **observed** for those facts  
**Challenge.** No non-coder was interviewed. A hosted demo user was not watched.  
**Answer.** The scorecard is inferred from the product path, not from a human trial. **inferred**

**Claim.** Node 24 is required to try Folio.  
**Challenge.** Node 22 served the built demo.  
**Answer.** Serving worked on Node 22 in this environment. README and `package.json` still ask for Node 24+. Whether `verify` passes on Node 22 is **unverified**. **observed** for the serve probe

**Claim.** Firefox cannot open a center.  
**Challenge.** Firefox **Open center folder** opened a file chooser.  
**Answer.** Firefox can start a folder pick. Write access through File System Access is absent. Read-only labeling is weaker than Chromium. **observed**

**Claim.** A first-time Chrome user can save to a center folder and then reopen the saved article.  
**Challenge.** Headed Chrome wrote the edited paragraph to disk. Same-session reopen showed the paragraph from before the save.  
**Answer.** Folder save worked. Reopening the same article in that session did not show the saved sentence. **observed**

## Cross-exam result

The high findings survive:

1. Default loop does not publish the visitor's article.
2. Publish remains a CLI step.
3. Sample center articles can be blocked from review download. Writable Review still showed 1 blocker.

Finding 7 is closed: headed Chrome write-folder save was observed. Finding 15 stays open: same-session reopen hid the save.

The first-walk starter blocker does not survive as a standing defect. Timing evidence stays in the folder.
