// Browser-safe reader frame. The publisher and Writer preview share this HTML.
// Keep Node imports out of this file.

export const PAGE_CSP = "default-src 'self'; base-uri 'none'; connect-src 'none'; form-action 'none'; img-src 'self' data: blob:; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'";
export const NO_MATCH_MESSAGE = "No articles match that search.";

const THEME_LAYOUTS = new Set(["stack", "sidebar", "preview"]);

export const escapeHTML = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

export const themeLayout = (value) => (THEME_LAYOUTS.has(value) ? value : "stack");

export const themeFont = (font) => (
  font === "sans" ? "system-ui, sans-serif" : 'Georgia, "Times New Roman", serif'
);

export const renderBreadcrumbs = (crumbs) => crumbs.length
  ? `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${crumbs.map(({ title, href }) => href
    ? `<li><a href="${escapeHTML(href)}">${escapeHTML(title)}</a></li>`
    : `<li aria-current="page">${escapeHTML(title)}</li>`).join("")}</ol></nav>`
  : "";

// The icon a center chose is always a PNG. Another address can be any kind of image, so its tag names no type.
export const iconLink = (href, type = "") => (
  href ? `<link rel="icon" href="${escapeHTML(href)}"${type ? ` type="${escapeHTML(type)}"` : ""}>\n` : ""
);

export const readerLogoSrc = ({ logoSrc = "", darkLogoSrc = "", surface = "light" } = {}) => (
  surface === "dark" ? (darkLogoSrc || logoSrc) : logoSrc
);

export const renderReaderFrame = ({
  title, siteTitle, main, searchSrc, homeHref, categoryLinks, helpHref, siteLinks = [], crumbs = [],
  theme = { background: "#f2ead3", text: "#323631", link: "#2f6567", font: "serif", layout: "stack" },
  logoSrc = "", darkLogoSrc = "", iconHref = "", iconType = "image/png", lang = "en", description = "", canonical = "", listed = true, preview = false,
}) => {
  const surface = theme.surface === "dark" ? "dark" : "light";
  const chosenLogo = readerLogoSrc({ logoSrc, darkLogoSrc, surface });
  const logo = chosenLogo
    ? `<img class="site-logo" src="${escapeHTML(chosenLogo)}" alt="">`
    : "";
  const optionalName = theme.showName === false && Boolean(chosenLogo);
  const hideName = optionalName && theme.logoConfirmed === true;
  const pageBackground = surface === "dark" ? "#10152e" : theme.background;
  const pageText = surface === "dark" ? "#e9decc" : theme.text;
  const pageLink = surface === "dark" ? "#91c0bc" : theme.link;
  const helpLink = helpHref ? `<a href="${escapeHTML(helpHref)}">Get help</a>` : "";
  // A center without siteLinks keeps the header it already publishes.
  const headerLinks = siteLinks.length
    ? `<nav aria-label="Site">${siteLinks
      .map(({ label, href }) => `<a href="${escapeHTML(href)}">${escapeHTML(label)}</a>`).join("")}${helpLink}</nav>`
    : helpLink;
  const layout = themeLayout(theme.layout);
  const descriptionTag = description ? `<meta name="description" content="${escapeHTML(description)}">\n` : "";
  const canonicalTag = canonical ? `<link rel="canonical" href="${escapeHTML(canonical)}">\n` : "";
  const robots = listed ? "" : `<meta name="robots" content="noindex">\n`;
  const openGraph = [
    `<meta property="og:title" content="${escapeHTML(title)}">`,
    description ? `<meta property="og:description" content="${escapeHTML(description)}">` : "",
  ].filter(Boolean).join("\n");
  const searchScript = preview || !searchSrc
    ? ""
    : `<script src="${escapeHTML(searchSrc)}"></script>\n`;
  return `<!doctype html>
<html lang="${escapeHTML(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">
<title>${escapeHTML(title)}</title>
${iconLink(iconHref, iconType)}${descriptionTag}${canonicalTag}${robots}${openGraph}
<style>
  :root { --folio-background: ${pageBackground}; --folio-text: ${pageText}; --folio-link: ${pageLink}; --folio-font: ${themeFont(theme.font)}; }
  body { margin: 0; background: var(--folio-background); color: var(--folio-text); font: 1.05rem/1.5 var(--folio-font); }
  header, .site-columns { max-width: 40rem; margin: 0 auto; padding: 0 1.5rem; }
  header { padding-top: 1.25rem; }
  .site-columns { padding-bottom: 1.25rem; }
  a { color: var(--folio-link); }
  nav { display: flex; flex-wrap: wrap; gap: 0.75rem; margin: 0.75rem 0; }
  form { display: flex; flex-wrap: wrap; align-items: baseline; gap: .35rem .5rem; margin: .75rem 0 0; }
  input, button { font: inherit; }
  input[type="search"] { max-width: 100%; min-width: 0; }
  form label { display: flex; align-items: baseline; gap: .5rem; min-width: 0; }
  ul, ol { padding-left: 1.25rem; }
  img { max-width: 100%; height: auto; }
  .site-heading { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: .5rem 1rem; }
  .site-name { font-weight: bold; display: inline-flex; align-items: center; gap: .5rem; }
  .site-logo { height: 1.5rem; width: auto; }
${chosenLogo ? "  .site-name { max-width: 100%; min-width: 0; }\n  .site-name span { min-width: 0; overflow-wrap: anywhere; }\n  .site-logo { flex: 0 1 auto; min-width: 0; max-width: min(12rem, 40vw); object-fit: contain; object-position: left center; }\n" : ""}${optionalName ? "  .site-name-text { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }\n" : ""}  .breadcrumbs { font-size: .9rem; }
  .breadcrumbs ol { display: flex; flex-wrap: wrap; gap: .25rem .75rem; list-style: none; margin: 0; padding: 0; }
  .breadcrumbs li + li { border-inline-start: 1px solid #867f70; padding-inline-start: .75rem; }
  [data-center-search-results] { list-style: none; padding: 0; margin: .75rem 0 0; }
  [data-center-search-results]:empty { margin: 0; }
  [data-center-search-results] li { border-top: 1px solid #b9ad93; padding: .65rem 0; overflow-wrap: anywhere; }
  [data-center-search-results] a { font-weight: bold; }
  [data-center-search-results] span { display: block; font-size: .85rem; }
  [data-center-search-results] p { margin: .2rem 0 0; font-size: .95rem; }
  [data-center-search-status] { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
${preview ? "  a { pointer-events: none; cursor: default; }\n  form, form * { pointer-events: none; }\n" : ""}  .related-articles { margin-top: 2rem; }
  .related-articles h2 { font-size: 1.15rem; }
  .preview-figure { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 8rem; margin: 1.5rem 0 0; padding: 1rem; border: 1px dashed #867f70; }
  .preview-figure figcaption { margin: 0; }
  .preview-figure img { max-width: 100%; height: auto; }
  body.layout-sidebar header, body.layout-sidebar .site-columns { max-width: 56rem; }
  body.layout-sidebar .site-columns { display: grid; grid-template-columns: 12rem minmax(0, 40rem); column-gap: 1.5rem; align-items: start; }
  body.layout-sidebar .site-columns > nav { flex-direction: column; align-items: flex-start; gap: .35rem; margin: .75rem 0 0; }
  @media (max-width: 720px) {
    body.layout-sidebar header, body.layout-sidebar .site-columns { max-width: 40rem; }
    body.layout-sidebar .site-columns { display: block; }
    body.layout-sidebar .site-columns > nav { flex-direction: row; }
  }
</style>
</head>
<body class="layout-${layout}">
<header>
  <div class="site-heading">
    <a class="site-name" href="${escapeHTML(homeHref)}">${logo}<span${hideName ? " class=\"site-name-text\"" : optionalName ? " data-site-name-optional=\"true\"" : ""}>${escapeHTML(siteTitle)}</span></a>
    ${headerLinks}
  </div>
</header>
<div class="site-columns">
  <nav aria-label="Categories">${categoryLinks}</nav>
  <main>
    <form role="search">
      <label>Search <input type="search" data-center-search${preview ? " disabled" : ""}></label>
      <button type="submit"${preview ? " disabled" : ""}>Search</button>
    </form>
    <div data-center-search-status role="status"></div>
    <p data-center-search-empty hidden>${NO_MATCH_MESSAGE}</p>
    <ul data-center-search-results aria-label="Search results" role="list"></ul>
${renderBreadcrumbs(crumbs)}
${main}
  </main>
</div>
${searchScript}</body>
</html>
`;
};

export const renderPage = renderReaderFrame;
