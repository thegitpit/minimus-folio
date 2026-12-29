// Browser-safe Site Design preview. It uses the same page content and frame as the publisher.
import {
  articleLead,
  categoryHref,
  categorySlug,
  clipDescription,
  joinBase,
  publicArticleBlocks,
  publishedLink,
  renderArticleMain,
  renderBlocks,
  renderCategoryMain,
  renderHomeMain,
  renderRelatedArticles,
  siteFileHref,
  updatedStamp,
} from "../scripts/reader-content.js";
import { escapeHTML, renderReaderFrame } from "../scripts/reader-frame.js";
import { resolveTheme, decodeTheme } from "../scripts/site-theme.js";
import { slotsForArticle } from "../scripts/screenshot-slot.js";
import { documentPlainText, SEARCH_DRAFT_STUB } from "../scripts/publication-revision.js";
import { profileAllowsPublish } from "../article-profile.js";

const articleCanPublish = (article) => {
  if (article?.publishable !== true || !article.path || !article.id) return false;
  const profile = article.profile || article.metadata?.profile;
  const confidence = article.confidence || article.metadata?.confidence;
  if (!profileAllowsPublish(profile, confidence)) return false;
  return documentPlainText(article.document) !== SEARCH_DRAFT_STUB;
};

const publishedArticles = (articles = []) => articles
  .filter(articleCanPublish)
  .map((article) => ({
    id: article.id,
    title: article.title || article.id,
    path: article.path,
    category: String(article.category || "").trim(),
    updated: updatedStamp(article.updated),
    document: article.document || { type: "doc", content: [] },
    related: article.related || article.metadata?.related || [],
    screenshotSlots: article.screenshotSlots || [],
    movedFrom: Array.isArray(article.movedFrom) ? article.movedFrom : [],
  }));

const categoryMap = (articles) => {
  const slugFor = new Map();
  for (const article of articles) {
    const name = article.category;
    if (!name || slugFor.has(name)) continue;
    const slug = categorySlug(name);
    if (slug) slugFor.set(name, slug);
  }
  return slugFor;
};

const descriptionMap = (categoryDescriptions) => {
  if (categoryDescriptions instanceof Map) return categoryDescriptions;
  return new Map(Object.entries(categoryDescriptions || {}).map(([name, value]) => [
    String(name).replace(/\s+/gu, " ").trim(),
    String(value || "").trim(),
  ]));
};

export const effectiveDesignTheme = (fields = {}, imageHashes = []) => {
  const decoded = decodeTheme(JSON.stringify({
    version: fields.version === 2 ? 2 : 1,
    background: fields.background,
    text: fields.text,
    link: fields.link,
    font: fields.font,
    layout: fields.layout,
    logo: fields.logo,
    ...(fields.version === 2 ? {
      brand: {
        showName: fields.showName !== false,
        ...(fields.darkLogo ? { darkLogo: fields.darkLogo } : {}),
        ...(fields.icon ? { icon: fields.icon } : {}),
      },
    } : {}),
  }));
  return resolveTheme(decoded, { imageHashes }).effective;
};

export const buildDesignPreviewPage = ({
  view = "home",
  siteTitle = "Help Center",
  articles = [],
  categoryDescriptions = new Map(),
  theme = {},
  imageHashes = [],
  imageSrc = () => "",
  logoSrc = "",
  darkLogoSrc = "",
  iconHref = "",
  surface = "light",
  base = "/",
  categoryName = "",
  articleId = "",
  screenshotSlots = [],
  helpUrl = "",
  siteLinks = [],
  locale = "",
  description = "",
} = {}) => {
  const published = publishedArticles(articles).map((article) => ({
    ...article,
    href: joinBase(base, article.path),
    screenshotSlots: article.screenshotSlots.length ? article.screenshotSlots : slotsForArticle(screenshotSlots, article.id),
  }));
  const unpublished = new Set(
    articles
      .filter((article) => !articleCanPublish(article))
      .flatMap((article) => [article.id, article.path].filter(Boolean)),
  );
  const moved = articles.flatMap((article) => (
    (Array.isArray(article.movedFrom) ? article.movedFrom : [])
      .map((from) => ({ from, id: article.id }))
      .filter((entry) => entry.from)
  ));
  const slugFor = categoryMap(published);
  const descriptions = descriptionMap(categoryDescriptions);
  const resolved = effectiveDesignTheme(theme, imageHashes);
  const homeHref = base;
  const lang = locale || "en";
  const helpHref = publishedLink(helpUrl, base);
  const headerLinks = (Array.isArray(siteLinks) ? siteLinks : [])
    .filter((link) => link?.label && link?.url)
    .map(({ label, url }) => ({ label: String(label).trim(), href: publishedLink(url, base) }))
    .filter((link) => link.label && link.href);
  const categoryLinks = [...slugFor.entries()].map(([name, slug]) => (
    `<a href="${escapeHTML(categoryHref(base, slug))}">${escapeHTML(name)}</a>`
  )).join("");
  const frame = (input) => renderReaderFrame({
    siteTitle,
    searchSrc: "",
    homeHref,
    categoryLinks,
    helpHref,
    siteLinks: headerLinks,
    theme: { ...resolved, logoConfirmed: theme.logoConfirmed === true, surface: surface === "dark" ? "dark" : "light" },
    logoSrc: resolved.logo ? logoSrc : "",
    darkLogoSrc: resolved.darkLogo ? darkLogoSrc : "",
    iconHref: resolved.icon ? iconHref : "",
    lang,
    preview: true,
    ...input,
  });

  if (view === "article") {
    const article = published.find((item) => item.id === articleId) || published[0];
    if (!article) {
      return frame({
        title: siteTitle,
        main: `<h1>${escapeHTML(siteTitle)}</h1>\n<p>This center has no publishable article to preview.</p>`,
      });
    }
    const context = {
      base,
      imageSrc,
      anchors: new Set(),
      links: [],
      unresolvedRelated: [],
    };
    const body = [
      renderBlocks(publicArticleBlocks(article), context),
      renderRelatedArticles(article, context, {
        published,
        addressable: published,
        moved,
        unpublished,
        slugFor,
        base,
      }),
    ].filter(Boolean).join("\n");
    const related = body.includes('class="related-articles"') ? body : "";
    return frame({
      title: `${article.title} · ${siteTitle}`,
      main: renderArticleMain({
        article,
        body,
        related,
        layout: resolved.layout,
        context,
      }),
      crumbs: [
        { title: "Home", href: homeHref },
        ...(article.category && slugFor.has(article.category)
          ? [{ title: article.category, href: categoryHref(base, slugFor.get(article.category)) }]
          : []),
        { title: article.title },
      ],
      description: articleLead(article.document),
      canonical: article.href,
    });
  }

  if (view === "category") {
    const name = categoryName && slugFor.has(categoryName) ? categoryName : [...slugFor.keys()][0];
    if (!name) {
      return frame({
        title: siteTitle,
        main: `<h1>${escapeHTML(siteTitle)}</h1>\n<p>This center has no category to preview.</p>`,
      });
    }
    const categoryDescription = descriptions.get(name) || "";
    return frame({
      title: `${name} · ${siteTitle}`,
      main: renderCategoryMain({
        name,
        description: categoryDescription,
        articles: published.filter((article) => article.category === name),
      }),
      crumbs: [{ title: "Home", href: homeHref }, { title: name }],
      description: clipDescription(categoryDescription),
      canonical: categoryHref(base, slugFor.get(name)),
    });
  }

  return frame({
    title: siteTitle,
    main: renderHomeMain({
      siteTitle,
      groups: [...slugFor].map(([name, slug]) => ({
        name,
        href: categoryHref(base, slug),
        description: descriptions.get(name) || "",
        articles: published.filter((article) => article.category === name),
      })),
      loose: published.filter((article) => !slugFor.has(article.category)),
    }),
    description: clipDescription(description),
    canonical: homeHref,
  });
};

export const designPreviewSummary = ({ view, theme, logoLabel, width }) => {
  const resolved = effectiveDesignTheme(theme);
  const dark = theme.surface === "dark";
  return [
    `Previewing the ${dark ? "dark sample of the " : ""}${view} page at ${width} pixels wide.`,
    `Background ${dark ? "#10152e" : resolved.background}, text ${dark ? "#e9decc" : resolved.text}, links ${dark ? "#91c0bc" : resolved.link}.`,
    `${resolved.font === "sans" ? "Sans" : "Serif"} type, ${resolved.layout} layout.`,
    logoLabel ? `Logo ${logoLabel}.` : "No logo.",
    "This preview does not change the center folder.",
  ].join(" ");
};

export { siteFileHref };
