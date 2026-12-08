import { compileRelatedLinkFinder } from "../related-link-finder.js";

const el = (tagName, text, className) => {
  const element = document.createElement(tagName);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};

const formatRelatedLinkDate = (value) => {
  const parsed = new Date(String(value || ""));
  if (!Number.isFinite(parsed.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
};

const relatedLinkMatchesQuery = (suggestion, query) => {
  if (!query) return true;
  const searchable = [
    suggestion.title,
    suggestion.href,
    suggestion.path,
    suggestion.category,
    ...suggestion.matchedTopics,
    ...suggestion.evidenceReasons.map(({ value }) => value),
  ].join(" ").toLowerCase();
  return searchable.includes(query);
};

export const createRelatedLinksDrawer = ({
  drawerBody,
  openDrawer,
  getDrawerMode,
  getWriterEditor,
  getDocument,
  getCurrentArticle,
  getCurrentDocumentId,
  getGuides,
  getBridge,
  appRoute,
  showToast,
}) => {
  let searchQuery = "";

  const compileCurrentRelatedLinks = () => {
    const bridge = getBridge();
    return compileRelatedLinkFinder({
      bridge,
      currentArticle: getCurrentArticle(),
      document: getDocument(),
      redirects: bridge?.redirects || {},
      limit: null,
      now: new Date().toISOString(),
    });
  };

  const renderRelatedLinkFinder = ({ announcement = "" } = {}) => {
    const report = compileCurrentRelatedLinks();
    const currentId = getCurrentDocumentId();
    const sourceGuides = getGuides().filter((guide) => guide.id !== currentId);
    const source = el("section", undefined, "related-link-finder__source");
    source.dataset.relatedLinkProvenance = "";
    source.dataset.sourceCount = String(report.coverage.sourceCount);
    source.dataset.bundledCount = String(report.coverage.bundledCount);
    source.append(el("strong", "Minimus Folio Help Center"));
    for (const guide of sourceGuides) {
      const link = el("a", guide.title);
      link.href = appRoute(guide.path);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const row = document.createElement("p");
      row.append(link);
      source.append(row);
    }
    const searchLabel = el("label", undefined, "related-link-finder__search");
    const searchText = el("span", "Search eligible articles");
    const search = el("input");
    search.type = "search";
    search.dataset.relatedLinkSearch = "";
    search.placeholder = "Draft, section, review…";
    search.value = searchQuery;
    search.disabled = report.availableCount === 0;
    searchLabel.append(searchText, search);
    const resultCount = el("p", undefined, "related-link-finder__result-count");
    resultCount.dataset.relatedLinkResultCount = "";
    const ordering = el(
      "p",
      "Best evidence first; equally relevant articles are ordered by most recently updated.",
      "related-link-finder__ordering",
    );
    const live = el("p", announcement, "related-link-finder__announcement");
    live.dataset.relatedLinkAnnouncement = "";
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");
    live.hidden = !announcement;
    const list = el("ol", undefined, "related-link-finder__list");
    list.dataset.relatedLinkSuggestions = "";
    const empty = el("p", undefined, "drawer-note");
    empty.dataset.relatedLinkEmpty = "";

    const renderSuggestions = () => {
      const query = searchQuery.trim().toLowerCase();
      const matches = report.suggestions.filter((suggestion) => relatedLinkMatchesQuery(suggestion, query));
      const visibleSuggestions = query ? matches : matches.slice(0, 6);
      resultCount.dataset.visibleCount = String(visibleSuggestions.length);
      resultCount.dataset.eligibleCount = String(report.eligibleCount);
      resultCount.dataset.availableCount = String(report.availableCount);
      resultCount.textContent = query
        ? `${matches.length} of ${report.availableCount} unused suggestions match “${searchQuery.trim()}” (${report.eligibleCount} eligible articles before excluding links already in this draft).`
        : report.availableCount > 0
          ? `Showing ${visibleSuggestions.length} of ${report.availableCount} unused suggestions from ${report.eligibleCount} eligible articles. Search to reach all ${report.availableCount} unused suggestions.`
          : report.eligibleCount > 0
            ? `0 unused suggestions from ${report.eligibleCount} eligible articles; every match is already linked in this draft.`
            : "0 eligible articles.";
      list.replaceChildren();
      visibleSuggestions.forEach((suggestion) => {
        const item = el("li", undefined, "related-link-finder__suggestion");
        item.dataset.relatedLinkSuggestion = suggestion.id;
        item.dataset.relatedLinkUpdatedAt = suggestion.updatedAt;
        const heading = el("h3", suggestion.title);
        const path = el("code", suggestion.href, "related-link-finder__path");
        const date = el("p", undefined, "related-link-finder__date");
        const dateLabel = el("span", "Updated ");
        const dateTime = el("time", formatRelatedLinkDate(suggestion.updatedAt));
        dateTime.dateTime = suggestion.updatedAt;
        date.append(dateLabel, dateTime);
        const relevance = el("span", suggestion.relevanceStatement, "related-link-finder__relevance");
        relevance.dataset.relatedLinkScore = String(suggestion.score);
        const reasons = el("ul", undefined, "related-link-finder__reasons");
        suggestion.evidenceReasons.forEach((reason) => {
          const row = el("li", reason.label);
          row.dataset.relatedLinkReason = reason.component;
          row.dataset.relatedLinkReasonSource = reason.source;
          row.dataset.relatedLinkTopic = reason.value;
          row.dataset.titleFrequency = String(reason.titleFrequency);
          row.dataset.candidateCount = String(reason.candidateCount);
          reasons.append(row);
        });
        const insert = el("button", "Insert link", "review-button");
        insert.type = "button";
        insert.dataset.relatedLinkInsert = suggestion.id;
        insert.setAttribute("aria-label", `Insert link to ${suggestion.title}`);
        item.append(heading, path, date, relevance);
        if (suggestion.evidenceReasons.length > 0) item.append(reasons);
        item.append(insert);
        list.append(item);
      });
      empty.textContent = !getCurrentArticle().category
        ? "Open a guide above or copy its local link into your draft."
        : query
          ? `No eligible articles match “${searchQuery.trim()}”.`
          : sourceGuides.length
            ? "No additional matches. You can open the guides above."
            : "No additional matches.";
      empty.hidden = visibleSuggestions.length > 0;
    };
    search.addEventListener("input", () => {
      searchQuery = search.value;
      renderSuggestions();
    });

    drawerBody.replaceChildren(source, searchLabel, resultCount, ordering, live, list, empty);
    renderSuggestions();
  };

  const showRelatedLinkFinder = () => {
    searchQuery = "";
    openDrawer("Discover", "Related links", "related-link-finder", { initialFocus: "[data-related-link-search]" });
    renderRelatedLinkFinder();
  };

  const insertRelatedLink = (suggestionId) => {
    const editor = getWriterEditor();
    if (!editor || getDrawerMode() !== "related-link-finder") return;
    const suggestion = compileCurrentRelatedLinks().suggestions.find(({ id }) => id === suggestionId);
    if (!suggestion) {
      renderRelatedLinkFinder({ announcement: "That suggestion is no longer available in this draft." });
      return;
    }
    const inserted = editor.chain().focus().insertContent({
      type: "paragraph",
      content: [{
        type: "text",
        text: suggestion.title,
        marks: [{ type: "link", attrs: { href: suggestion.href, target: "_blank", rel: "noopener noreferrer", class: null } }],
      }],
    }).run();
    if (!inserted) return;
    renderRelatedLinkFinder({ announcement: `${suggestion.title} inserted. Undo removes this one link.` });
    showToast("Related link inserted. Undo is available.");
  };

  return {
    showRelatedLinkFinder,
    insertRelatedLink,
  };
};
