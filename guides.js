// These strings are trusted, bundled editorial copy. Never interpolate draft text here.
export const guides = [
  {
    id: "existing",
    path: "/first-draft",
    title: "Create and save your first draft",
    lead: "Make a change in the opening paragraph to try Minimus Folio. Your edits save in this browser. You can practice on this guide or start with an empty page.",
    sections: [
      [
        "Where should I start?",
        "Select Choose an article. Under My drafts, New blank draft, New support draft, Duplicate current, and Import draft keep extra copies in this browser. A new draft asks once who is starting it. That answer is a decision note titled Started by. New support draft starts with Issue, Environment, Resolution, and Cause. The library keeps the 50 newest and names any older draft it removes. The open draft stays. Import accepts JSON, Markdown, and Storyblok JSON up to 2 MB. A Minimus Folio JSON file can replace the draft it was saved from after you confirm. Other files open as a new draft in My drafts. Under Templates and starters, select Start writing for a blank page or Use template for a how-to outline. Article goals open a shaped outline. Lay out the details is a reference article: Article Health asks for a heading with facts under it, and it does not ask for a procedure. Each starter reopens its own draft. Type a title at the top. If you chose the template, replace its prompts with your instructions. On this starter guide, choose Rename to edit the title.",
      ],
      [
        "How do I know it saved?",
        "Type a sentence, pause and check the save indicator at the top. Once it says Saved in this browser, reload this page. Your sentence should still be here. Return in the same browser profile at the same address and port.",
      ],
      [
        "How do I start over?",
        "Copy any text you want to keep before resetting. An HTML review report summarizes changes and cannot restore a draft. Review JSON and Markdown can be imported again from Choose an article. Importing review JSON also restores comments and decision notes. Markdown does not include them. Open Choose an article, select Reset current draft and confirm. This discards your changes to the open draft. Clearing browser storage can erase all your drafts.",
      ],
    ],
  },
  {
    id: "sections",
    path: "/sections",
    title: "Use reusable sections and Preview",
    lead: "Use a section when several articles need the same structure. Each insertion gives you a copy you can edit in this draft.",
    sections: [
      [
        "How do I add a warning?",
        "In Write, place the cursor after the step that needs a caution. Choose Section in the toolbar and select Warning. Type in the new warning. Explain the consequence and what the reader should do first. For example, before resetting a draft, copy any text you want to keep.",
      ],
      [
        "What will readers see?",
        "Choose Preview. Check that the warning sits beside the instruction it explains. Switch between Desktop and Narrow to check line breaks and image placement. Follow the reading links at the end of this guide in Preview. A published page uses the catalog language, a short description, and a canonical link. The site includes a sitemap and robots.txt, and it still does not load analytics or chat. When the article names related articles, the published page links to them. A missing or unpublished target stays a warning on the publish report.",
      ],
      [
        "What if the preview is stale?",
        "Return to Write to change the wording. Open Preview again after editing. Use Refresh preview if needed. Preview stays in this browser. For a public site, save the article to a center folder and run the local publisher. The portable demo includes a sample-center folder and publishing instructions in README.txt. The published site has categories, breadcrumbs, and search by keyword or question. Open Choose an article, open the center folder, and use Published page to save theme.json. It sets hex colors, a serif or sans font, a stack, sidebar, or preview layout, and a logo from the center images. Sidebar places the category links beside the article. Preview shows the article, the related-articles section, and a figure labeled Screenshot. A slot in images/slots.json can point that figure at an image hash in images/. The slot names the article and the step or screenshot field, plus the alt text. A missing image leaves the figure empty. When the center folder is open, the image gallery lists the images in that folder, with the alt text stored on an article. Review lists each publishable article whose approval is missing or stale. The row says words, picture, or both. Review also lists an approved article whose picture the capture command has not checked for more than a year. Not relevant hides that row until the picture is captured again. A missing image says picture missing. Choosing a row opens that article and compares it with the last approved revision. A picture-only change does not read as a rewritten paragraph. The sample guide keeps its own comparison. Not relevant hides that row until the inbox file or release sentence changes, or the row is restored. Publish keeps the previous page until that revision is approved. A file you choose is written into the folder by its hash. New or changed image bytes do not approve the revision. From a source checkout, a local command can write a PNG of a page on this machine into that slot. When the page looks the same, the slot keeps its picture. The approved revision stays as it was. The section lists the related articles that article names, and stays in place when the list is empty. Save that layout, then open Preview to see it here. Republish to see the public page. Without that file, the page stays a cream stack with Georgia type.",
      ],
    ],
  },
  {
    id: "review",
    path: "/review",
    title: "Check Article Health and export a review bundle",
    lead: "Before sharing a draft, refresh Preview and open Review. Check the findings, compare changes and download a copy you can read offline.",
    sections: [
      [
        "What needs attention?",
        "Select Article health. Read the six writing standards first: Answer first, Key takeaways, Question headings, Fewer richer blocks, Media earns space, and Clean handoff. Each one says Met, Suggestion, or Did not run. Media earns space does not run when the draft has no image. Clean handoff does not run when the draft has no link. A check that did not run is not labeled Needs a person. Then start with blockers, and consider warnings and suggestions. Return to Write to fix the draft, refresh Preview and check again.",
      ],
      [
        "What changed?",
        "In Review, select Revision compare. The first comparison is empty until you change the draft or save a checkpoint. Create and save your first draft also shows sample comparison data, labeled as a sample, so you can see how a change is displayed. That sample keeps its own origin and is not stamped with the time you opened the page. Show changes offers Change list, Edits in place, Only the new words, Current beside updated, and Changes hidden. That choice stays in this browser. Choose Save checkpoint to compare later edits with the current draft. Comparing leaves the draft alone.",
      ],
      [
        "How do I share the result?",
        "In Review, choose Download review file. The HTML review file, the ZIP with images, and the JSON download stay off until Article Health is clear. The disabled button says why. Open the downloaded HTML and check the findings, the revision summary, and any comments or decision notes. The HTML report and the review JSON include those notes. Importing that JSON restores them on the draft the file belongs to. Markdown stays the article and does not include the notes. Check image availability before sharing. For a ZIP with article data, the report and available images, expand Review data (JSON), choose Open export options and then select Download review file with images (.zip). Export options can also copy or download Markdown. Importing that Markdown restores the section patterns along with the text. Storyblok export writes Richtext v2 or Blok JSON. Import those files later from Choose an article. You decide who receives the file.",
      ],
      [
        "How do I prepare an article to publish?",
        "Ready for review records editorial readiness. When Article Health is clear, Review names Open center folder, Publishable for the public site, and Save center article, in that order. An article that came from the inbox is labeled Inbox in Choose an article. A support article stays off the public site while its confidence is work in progress. If the publish base repeats the start of an article path, the report warns and does not rewrite that path. Use the publisher to check the proposed changes. If your workflow requires approval, review and approve the saved revision before publishing. See Share a draft between two people in the portable sample center.",
      ],
    ],
  },
];

const capturedAt = "2026-12-05T00:00:00Z";
export const SAMPLE_COMPARISON_ORIGIN = capturedAt;
export const SAMPLE_COMPARISON_TEXT = "Start typing in Writer. Minimus Folio saves your changes.";
export const related = {
  schemaVersion: "minimus-folio-guides.v1",
  capturedAt,
  sourceLabel: "Minimus Folio Help Center",
  sourceCount: guides.length,
  bundledCount: guides.length,
  redirects: {},
  articles: guides.map(({ id, path, title }) => ({
    id,
    path,
    title,
    category: "guides",
    updatedAt: capturedAt,
  })),
};
export const catalog = {
  mode: "local",
  capturedAt,
  sourceLabel: "Minimus Folio Help Center",
  sourceCount: 1,
  bundledCount: 1,
  assets: [
    {
      id: "toolbar",
      filename: "toolbar.png",
      src: "assets/toolbar.png",
      originalUrl: "assets/toolbar.png",
      contentType: "image/png",
      bytes: 13364,
      width: 196,
      height: 344,
      alt: "The Writer toolbar includes Image, Section and Links.",
      title: "Writer toolbar",
      tags: ["section", "image", "links"],
      updatedAt: capturedAt,
      articleUse: guides[1].title,
    },
  ],
};
export const sectionExamples = {
  warning: "Copy your text before you reset. Reset discards your edits.",
  "summary-with-steps":
    "Check a draft. Open Review, select Article health and inspect each blocker.",
  "quick-answer": "Use Preview to check the layout before sharing.",
  "faq-group": "Where is my draft? It stays in this browser profile.",
  "navigation-procedure":
    "From Review, open Revision compare to see what changed.",
};
export function earlierRevision(doc) {
  const earlier = structuredClone(doc);
  earlier.content[0].content = [
    {
      type: "text",
      text: SAMPLE_COMPARISON_TEXT,
    },
  ];
  return earlier;
}
export function guideHTML(guide) {
  const links = guides
    .filter((g) => g !== guide)
    .map(
      (g) =>
        '<p class="editable-copy"><a href="' +
        g.path +
        '">' +
        g.title +
        "</a></p>",
    )
    .join("");
  const image = catalog.assets[0];
  const figure =
    '<figure class="article-image" data-image-block data-asset-id="toolbar" data-image-width="25" data-crop="original" data-focal="center"><img data-asset-image src="' +
    image.src +
    '" alt="' +
    image.alt +
    '"><figcaption>' +
    image.alt +
    "</figcaption></figure>";
  const sections = guide.sections.map(([heading, text], i) => [
    heading,
    '<p class="editable-copy">' +
      text +
      "</p>" +
      (guide.id === "sections" && !i ? figure : ""),
  ]);
  sections.push(["Read next in Preview", links]);
  return (
    '<p class="editable-copy lead-copy">' +
    guide.lead +
    "</p>" +
    sections
      .map(
        ([heading, body], i) =>
          `<section class="article-section" data-section-id="guide-${i}"><header class="section-heading-row"><h2 class="editable-heading" id="guide-${i}" data-stable-anchor="guide-${i}">${heading}</h2></header><div class="section-content">${body}</div></section>`,
      )
      .join("")
  );
}
