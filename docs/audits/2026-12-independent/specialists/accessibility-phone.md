# Accessibility and phone critic memo

## Role, pin, live URL, browser, viewports, what was not run

- Role: Accessibility and phone critic. Roadmap-independent usefulness audit. Isolated. Product code unchanged.
- Pin SHA: `8880e9f703948a04236e7fb26e0c0bda9a3eba57`
- Live Writer: https://thegitpit.github.io/minimus-folio/
- Live help: https://thegitpit.github.io/minimus-folio/help/
- Browser: Google Chrome 157.0.8103.50 at `/usr/local/bin/google-chrome`, Playwright, headless.
- Viewports: desktop 1280×800 and phone 390×844. Extra outline check at 1320×800.
- Date of walk: 2026-12-24.
- Invented edit text: “The north annex lamp stays on after 6 p.m. for the night clerk.” Later keyboard edit: “Night clerk lamp check.” Invented title: “Night clerk lamp title.” Invented no-match query: `zzzxxyyqq`.
- Live GitHub Pages HTML was fetched. This walk did not prove that the live build is byte-identical to the pin. Findings below are from the live pages plus product source used only to explain observed behavior.
- What was not run: NVDA, JAWS, VoiceOver, TalkBack; Firefox, Safari, WebKit; a real phone; axe or Lighthouse; 200% zoom; forced-colors / Windows High Contrast; switch access; speech input; every published article (sampled home, Writing category, Save a draft); Storyblok / center-folder Writer; local unpublished `dist-demo`; print CSS.

## Claim labels

- **FINDING**: observed in Chrome on the live pages, with a repro.
- **HYPOTHESIS**: plausible from source or one unreproduced pass. Not used as a defect.
- **HELD**: the asked check passed on this walk.
- **NOT RUN**: listed above.

Severity: **P0** blocks the job. **P1** makes keyboard or phone use unreliable for a core task. **P2** friction, WCAG gap, or comfort miss that still leaves a workaround. **U** unresolved.

## Hypothesis vs finding rule

A claim is a finding only if this walk saw it: tab stop, accessible name, focus ring, dialog containment, overlap rect, screenshot, or persistence after reload. Source comments and CSS are supporting notes. One skipped Underline stop on the first phone tab pass did not repeat on the confirm pass, so that skip stays a hypothesis.

## Findings

### A-1. Phone Preview receipt covers the article title. P1. FINDING.

On 390×844, open Preview with the keyboard. The “Preview updated” receipt sits on top of the article `h1`. Measured overlap: receipt y=82 height=137 bottom=219; title y=139. The title is unreadable until Dismiss.

Repro: phone viewport, Writer, Tab to Preview, Enter. See `phone-preview.png`.

Fix: place the receipt below the title, or collapse it to a one-line status that leaves the `h1` clear.

### A-2. Phone Menu covers the article title. P1. FINDING.

Open Menu. The disclosure panel overlaps the title. With the demo banner closed, panel y=59 height=243 bottom=302; title y=289. With the demo banner open, the screenshot shows the title hidden behind the panel.

Repro: phone Writer, Menu. See `phone-writer-menu-open.png`. Escape closes Menu and returns focus to Menu.

Fix: push the document down while Menu is open, or make Menu a full-width sheet that does not sit on the title.

### A-3. Add link is `role="dialog"` and does not keep focus. P1. FINDING.

Ctrl+K opens Add link, labels the field Destination, and focuses the destination input. Tab then leaves the dialog: Cancel, Apply, then “Show me the mistake” on the page behind. `aria-modal` is absent. Escape does restore focus to Article body.

Repro: desktop Writer, focus Article body, select text, Ctrl+K, Tab three times. See `desktop-link-editor.png` and `audit-results.json` → `linkEditor`.

Fix: trap Tab inside the dialog until Apply, Cancel, or Escape.

### A-4. Section drawer does not keep focus. P1. FINDING.

Section opens the focused editor. Focus moves in. After the last drawer control, Tab walks the page behind: demo steps, Write, Preview, Review, Choose an article. The drawer stays open. Escape closes it and returns focus to Section. The drawer is an `aside`, with no `aria-modal`.

Repro: desktop Writer, Tab to Section, Enter, Tab through Add How-to / Warning / examples until focus leaves. See `desktop-section-drawer.png` and `sectionDrawer` in `audit-results.json`.

Fix: keep Tab inside the open drawer, or close the drawer when focus leaves.

### A-5. No skip link on Writer or the published help pages. P2. FINDING.

Writer first Tab lands on “Show me the mistake”. Published home, category, and article first Tab lands on “Minimus Folio Help Center”. There is no skip link. A keyboard reader tabs site name, Try Folio, minimus.digital, Get help, category links, and Search before the article.

Repro: load each URL, press Tab. `desktop-tab-order.json`, help tab dumps in `audit-results.json`.

Fix: add a visible-on-focus “Skip to article” link as the first tab stop, targeting `main` or the article `h1`.

### A-6. Outline is gone at 1280×800 and at 1320×800. P2. FINDING.

The asked desktop viewport hides `.writer-rail--outline` (`display: none`). Outline buttons are not in the tab order. 1320×800 still hides Outline. Jump links appear in Preview.

Repro: 1280×800 Writer. See `desktop-writer-first-load.png` and `desktop-1320-outline.png`.

Fix: keep Outline available at 1280, or give Write a keyboard path to headings that does not depend on a 1321px-wide window.

### A-7. What’s new does not keep focus. P2. FINDING.

What’s new opens a `role="dialog"` with `aria-modal="false"`. Focus starts on Close changelog. The next Tab lands on Article settings. Escape restores What’s new.

Repro: desktop, Tab to What’s new, Enter, Tab. `changelog` in `audit-results.json`.

Fix: either trap focus while the popover is open, or drop the dialog role and treat it as a disclosure.

### A-8. Published tap targets are short. P2. FINDING.

On 390×844, published links are often 16–19px tall. Search field and Search button are 31px tall. Header links are 25px tall. WCAG 2.2 target-size spacing looked sufficient on the measured centers, so this is a comfort miss against 44px, with some targets under 24px. Breadcrumb “Home” is 35×16.

Repro: phone help home, category, article. `confirm-results.json` undersized lists. Screenshots `phone-help-home.png`, `phone-published-article.png`, `phone-help-category.png`.

Fix: give published links and Search controls at least 44px height on a narrow viewport.

### A-9. Phone Writer primary switches are 40px tall; format keys are 34px wide. P2. FINDING.

Write is 38×40. Preview is 52×40. Bold, Italic, Underline, and Link are 34×44. Review and Menu are 44px tall. These pass a 24px floor and miss Folio’s own 44px touch token.

Repro: phone Writer first load. `phone-writer-first-load.png`, `phoneSmallTargets` in `audit-results.json`.

Fix: raise Write and Preview to 44px height and widen the format keys.

### A-10. Phone “Last saved” is about 9px. P2. FINDING.

At max-width 600px, `.save-clock__last` is `0.5625rem`. Measured height 10.8px. The short save word “Saved” is readable. The timestamp is not.

Repro: phone Writer after an edit. `phone-writer-ready-line.png`, `phone-keyboard-edit.png`.

Fix: keep the timestamp at least 12px, or drop it on a phone if it cannot be read.

### A-11. Published pages use the browser default 1px focus outline. P2. FINDING.

Published CSS has no `:focus` rule. Chrome draws `outline: auto 1px`. Focus is visible on this walk. Writer uses a 3px teal ring.

Repro: Tab the help home. `helpHomeDesktop.focusStyles` in `audit-results.json`.

Fix: add a 3px focus ring on published links, Search, and buttons, matching Writer.

### A-12. Phone toolbar starts with Image, Section, and Links off-screen. P2. FINDING.

On first phone paint the strip is scrolled to Paragraph / B / I / U / Link. Image sits at x=-266 until Tab or the scroll button. Tab to Image does scroll it into view, with a visible focus ring.

Repro: phone Writer first load vs `phone-image-focus.png`.

Fix: start the phone strip at Image, or keep a visible Insert control that does not require a horizontal hunt.

### A-13. Search results leave the home list in place. P2. FINDING.

Typing `draft` on help home shows four result rows, then the original “Minimus Folio Help Center” `h1` and category lists. The same article link appears twice. Keyboard can reach the result links. A no-match query shows “No articles match that search.”

Repro: help home, Search `draft`. `desktop-help-search.png`, `phone-help-search.png`.

Fix: hide the home list while results are showing, or label the result list so the duplicate links are distinct.

### A-14. First phone tab pass skipped Underline. U. HYPOTHESIS.

The first 390×844 tab walk went Italic → Add link. A later confirm focused Italic and Tab landed on Underline, which was visible. Ctrl+U underlines in the editor. Do not treat the skip as a stable defect until it repeats.

### A-15. Live build vs pin. U. HYPOTHESIS.

The walk used the live GitHub Pages URLs. The pin is the repo SHA. This critic did not match a live asset hash to that SHA.

## Walk answers

### Desktop Writer tab order from first load (1280×800)

Observed order: Show me the mistake → Close the demo steps → Write → Preview → Review article → Minimus Folio Home → Choose an article → minimus.digital → What’s new → Article settings → Rename article title → Article body → Image → Section → Links → Writer text style → Bold → Italic → Underline → Add link → Clear formatting → Bullet list → numbered list.

**HELD:** Write, Preview, Review, Choose an article, demo steps, title (via Rename), and the editor are reachable without a mouse. Undo, Redo, and Comment were disabled on a clean starter, so they were skipped. After an edit, Undo entered the phone toolbar tab order.

**HELD:** Visible controls on first load had names. Review’s accessible name is “Review article”. Menu’s name is “Menu: Minimus Folio navigation and status”. Article body is a textbox named “Article body”.

**HELD:** Writer focus rings were a 3px teal outline on every recorded tab stop, including the editor. See `desktop-writer-tab-01.png` and `desktop-editor-focus.png`.

**HELD:** Review and Choose an article are native modal dialogs. Focus starts on Close. Tab stayed in the dialog until the browser chrome. Escape closed each dialog and restored Review or Choose an article. See `desktop-review-dialog-open.png`, `desktop-choose-article-open.png`.

Rename: Enter on Rename focuses the `h1`, typing works, Enter commits. See `desktop-rename-title.png`.

### Phone Writer (390×844)

**HELD:** Menu is visible, named, and keyboard-operable. Choose an article is inside Menu. Escape restores Menu.

**HELD:** Save state is visible. Desktop text “Not saved” / “Saved in this browser” becomes the short labels “Not saved” / “Saved” on the phone. After the invented edit, the bar read Saved. Reload kept the invented sentence. Choose an article showed the starter marked “Saved in this browser”. See `phone-writer-after-reload.png`, `phone-find-draft.png`.

**HELD:** After Ready for review, the ready line appeared under the top bar: “Marked ready at 8:30 PM — this clears when you edit again”. Bounding boxes of Writer, Write, Preview, Review, Saved, Menu, and the ready line did not overlap. See `phone-writer-ready-line.png`.

**FINDING:** Menu and the Preview receipt cover the title (A-1, A-2). Top-bar controls themselves did not overlap each other on first load.

**HELD:** The draft can be edited from the keyboard and found again after reload.

### Published help

**HELD:** `lang="en"` on Writer and on every fetched help page. Each published page has one `h1`. Search has a visible “Search” label. The sample article image alt is “The Writer toolbar includes Image, Section and Links.” No published sample image lacked alt. Home and category pages have no content images.

**HELD:** Search works from the keyboard. `draft` returned four articles. `rollback` on the phone returned “Roll back a help center publish.” Status text is in a visually hidden `role="status"`.

**HELD:** Category Writing is readable at 390×844, with no horizontal overflow on the article.

**FINDING:** no skip link (A-5). Focus is the browser default (A-11). Targets are short (A-8). Search leaves the home list in place (A-13).

Sampled contrast, computed from Chrome colors:

- Writer body `#575049` on `#fffdf7`: 7.79:1
- Writer save state: 6.13:1
- Demo path: 8.45:1
- Phone ready line: 6.33:1
- Published body `#323631` on `#f2ead3`: 10.24:1
- Published links `#2f6567` on `#f2ead3`: 5.50:1

No sampled text pair failed AA. This is a sample, not a full contrast audit.

Writer `h1` is present. Outline `h2` is in the DOM and hidden with the rail at 1280. Closed native dialogs compute to `display: none`.

## Strongest case Folio is not useful enough to recommend

A person on a 390px phone who opens Preview cannot read the article title, because the success receipt sits on the `h1`. The same person who opens Menu loses the title under the panel. A keyboard writer who opens Add link or Section can Tab onto the page behind while the overlay stays open. At the asked 1280 desktop width, Outline is gone. Published pages give a keyboard reader no skip link and 16–19px article links. Those are the first screens a careful user hits. Folio can still draft, save, reload, preview, and search. The phone and keyboard path is unfinished, and that is enough to refuse a recommendation for keyboard-only or phone-first use.

## Evidence that would change that verdict

- Preview receipt and Menu leave the article title fully visible at 390×844.
- Add link, Section, Image, Links, and What’s new keep Tab inside until close, and Escape restores the opener.
- A skip link is the first tab stop on Writer and on published pages.
- Outline, or an equivalent heading list, is reachable at 1280×800.
- Published links and Search controls are 44px tall on a phone.
- A screen-reader pass on Writer, Review, Choose an article, and one published article finds names, dialogs, and search status usable.
- Proof that the live Pages build matches pin `8880e9f703948a04236e7fb26e0c0bda9a3eba57`.

## What held up

- Writer `lang="en"`, viewport meta, and a named Article body textbox.
- Keyboard reach to Write, Preview, Review, demo steps, Choose an article, Rename, and the editor on desktop and phone.
- Visible 3px Writer focus rings, including the editor.
- Review and Choose an article trap focus and restore it on Escape, on desktop and phone.
- Phone Menu opens from the keyboard, exposes Choose an article, and restores on Escape.
- Invented draft text saved, survived reload, and showed “Saved in this browser” on the starter card.
- Ready line appeared on the phone without colliding with Write / Preview / Review / Menu.
- Published pages: `lang="en"`, one `h1`, labeled Search, working ranked search, breadcrumb names, article image with alt, readable type, no horizontal overflow at 390px.
- Sampled text contrast passed AA.

## Evidence list

Directory: `/tmp/folio-audit-first-pass/a11y/`

Required screenshots:

- `phone-writer-first-load.png`
- `phone-published-article.png`
- `phone-published-page.png` (help home search on phone)

Memo and data:

- `memo.md`
- `audit-results.json`
- `desktop-tab-order.json`
- `phone-tab-order.json`
- `followup-results.json`
- `confirm-results.json`
- `live-help-home.html`
- `live-help-article.html`
- `live-help-category.html`

Writer screenshots:

- `desktop-writer-first-load.png`
- `desktop-writer-tab-01.png` … `desktop-writer-tab-12.png`
- `desktop-editor-focus.png`
- `desktop-review-dialog-open.png`
- `desktop-choose-article-open.png`
- `desktop-section-drawer.png`
- `desktop-link-editor.png`
- `desktop-preview.png`
- `desktop-rename-title.png`
- `desktop-1320-outline.png`
- `phone-writer-full.png`
- `phone-writer-menu-open.png`
- `phone-choose-article.png`
- `phone-review-dialog.png`
- `phone-writer-after-edit.png`
- `phone-writer-after-reload.png`
- `phone-find-draft.png`
- `phone-writer-ready-line.png`
- `phone-image-focus.png`
- `phone-underline-focus.png`
- `phone-keyboard-edit.png`
- `phone-preview.png`
- `phone-toolbar-after-tab.png`

Published screenshots:

- `desktop-help-home.png`
- `desktop-help-article.png`
- `desktop-help-category.png`
- `desktop-help-search.png`
- `phone-help-home.png`
- `phone-help-category.png`
- `phone-help-search.png`
- `phone-help-search-draft.png`
- `phone-help-search-nomatch.png`
- `phone-published-article-image.png`

Scripts used for the walk, left as evidence: `audit.mjs`, `followup.mjs`, `confirm.mjs`.

Stale shots taken after Escape closed the dialog: `desktop-review-dialog.png`, `desktop-choose-article.png`. Use the `-open` files.
