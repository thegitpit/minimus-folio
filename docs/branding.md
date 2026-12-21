# Minimus Folio brand guide

## Name and description

Use **Minimus Folio** as the product name. Use the same short description in GitHub About, the README, and page metadata.

> A browser-local editor for drafting, reviewing, and publishing structured help-center content.

Use the in-app names **Write**, **Preview**, **Article Health**, and **Revision Compare** when describing editorial workflows. Describe Article Health as structural checks and advisory writing standards. Review downloads require blockers to be cleared. Use **Ready for review** for editorial readiness and **Publishable for the public site** for publication eligibility. A revision approval belongs to the local publisher and covers a specific saved revision. [Product overview](https://minimus.digital/folio/) · [Live Writer demo](https://thegitpit.github.io/minimus-folio/)

## Visual identity

- Use Young Serif for the product name on share cards and Archivo for the app interface. Atkinson remains a fallback.
- Use the [ruled-sheet mark](../assets/folio-mark-square.svg) for the favicon and compact app branding. The share card header uses the product name in type.
- Take paper, ink, and teal from [brand-tokens.css](../brand-tokens.css). Use the dark teal token for small text and links. The share card uses a warm paper ground, an ink frame, and the seven-band Minimus strata strip.

## Refresh the share card

1. Build with `corepack pnpm build:demo` and serve with `node dist-demo/serve.mjs`. Open Chromium at 1440 × 900 with 2× device pixel ratio and a fresh browser context. Dismiss the demo notice.
2. Import a Markdown draft called **From draft to help center** through **Choose an article**. Use the outline **Reusable sections**, **Desktop and Narrow Preview**, **Article Health**, **Revision Compare**, and **Export and publish**. Open it in Write and wait for **Saved in this browser**.
3. Lead with “Draft with reusable sections and see the reader layout in Preview. Article Health checks links and alt text. Revision Compare shows what changed.” Insert a **Warning** directly below it with “Clear blockers before exporting a review file. Writing suggestions are advisory.”
4. Capture the real workspace with the app header, Outline, article, and Editing tools in frame. Crop just below the Warning. In the [current card](social-preview.png), the wordmark is 76px Young Serif and the framed Writer image is 1036px wide. Check the title and workspace at a 320px preview.
5. Save the finished PNG as `docs/social-preview.png` at 1280 × 640 and under 1 MB. The README and GitHub Pages build use that file. Update the separate **Settings → Social preview** upload on GitHub when the image changes.
