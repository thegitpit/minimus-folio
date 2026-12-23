import { EDITORIAL_HEALTH_CHECK_IDS } from "../article-health.js";
import { SAMPLE_COMPARISON_ORIGIN, SAMPLE_COMPARISON_TEXT } from "../guides.js";
import { isCustomDraftId } from "../draft-library.js";
import { REVISION_COMPARE_CATEGORY_IDS } from "../revision-compare.js";
import { WRITER_PATTERN_INSERTION_ORIGINS } from "../section-editor/pattern-definitions.js";
import { focusWriterTopLevel } from "../writer-engine.js";

const el = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};

const revisionUnavailableMessage = (reason, recordedVersion = "") => ({
  no_checkpoint: "No starting snapshot is available yet. Save a checkpoint to start comparing this draft.",
  protected_source_baseline_unavailable: "Protected content cannot be verified because the immutable raw-source baseline is unavailable.",
  storage_unavailable: "Browser-local storage is unavailable in this context.",
  corrupt_snapshot: "The browser-local comparison snapshot is corrupt. It was left in place.",
  unsupported_snapshot_version: `This snapshot uses ${recordedVersion || "an unsupported version"} and was left in place.`,
  not_available_in_production: "There is no server-side article persistence, so there is nothing to compare against.",
  editor_unavailable: "The Writer editor is unavailable, so this draft cannot be compared.",
})[reason] || "Revision Compare is unavailable in this context.";

const revisionSummarySentence = (result) => {
  const baselineLabel = (result.baseline.label || "checkpoint").toLowerCase();
  if (result.status === "identical") return `No changes since the ${baselineLabel}`;
  if (result.status === "unavailable") return revisionUnavailableMessage(result.unavailable_reason);
  const { added, changed, moved, removed, total } = result.changes
    .filter(({ position_only: positionOnly }) => !positionOnly)
    .reduce((summary, change) => ({
      ...summary,
      [change.kind]: summary[change.kind] + 1,
      total: summary.total + 1,
    }), { added: 0, changed: 0, moved: 0, removed: 0, total: 0 });
  if (total === 0) return `No content changes since the ${baselineLabel}`;
  return `${total} ${total === 1 ? "change" : "changes"} since the ${baselineLabel} — ${added} added, ${changed} changed, ${moved} moved, ${removed} removed.`;
};

const revisionValueLabel = (value) => {
  if (value === null || value === undefined || value === "") return "None";
  return String(value);
};

const revisionCategoryLabel = (category) => ({
  title_metadata: "Title and metadata",
  sections: "Sections and headings",
  prose: "Prose and lists",
  links: "Links",
  images_layout: "Images and layouts",
  section_patterns: "Section patterns",
  protected: "Protected content",
})[category] || category;

const REVISION_COMPARE_VIEW_KEY = "folio.demo.guides.revision-compare-view.v1";
const REVISION_COMPARE_VIEWS = [
  ["change-list", "Change list"],
  ["in-place", "Edits in place"],
  ["new-words", "Only the new words"],
  ["beside", "Current beside updated"],
  ["hidden", "Changes hidden"],
];

const readRevisionCompareView = () => {
  try {
    const value = window.localStorage?.getItem(REVISION_COMPARE_VIEW_KEY);
    return REVISION_COMPARE_VIEWS.some(([id]) => id === value) ? value : "change-list";
  } catch {
    return "change-list";
  }
};

const writeRevisionCompareView = (value) => {
  if (!REVISION_COMPARE_VIEWS.some(([id]) => id === value)) return;
  try { window.localStorage?.setItem(REVISION_COMPARE_VIEW_KEY, value); }
  catch { /* The choice still applies until this page closes. */ }
};

const revisionParagraphTreatment = (change, view) => {
  if (view === "change-list" || change.kind !== "changed" || change.unit !== "paragraph") return null;
  const baseline = revisionValueLabel(change.excerpt.baseline);
  const current = revisionValueLabel(change.excerpt.current);
  if (view === "in-place") {
    const line = document.createElement("p");
    const struck = document.createElement("s");
    struck.textContent = baseline;
    line.append(struck, document.createTextNode(` ${current}`));
    return line;
  }
  if (view === "new-words") {
    const line = document.createElement("p");
    line.textContent = current;
    return line;
  }
  if (view === "beside") {
    const stack = document.createElement("div");
    stack.className = "revision-change__beside";
    for (const [label, value] of [["Current", baseline], ["Updated", current]]) {
      const line = document.createElement("p");
      const name = document.createElement("span");
      name.className = "revision-change__role";
      name.textContent = label;
      line.append(name, document.createTextNode(value));
      stack.append(line);
    }
    return stack;
  }
  return null;
};

const renderRevisionChange = (change, categoryLabel, view = "change-list") => {
  const row = document.createElement("li");
  row.className = `revision-change revision-change--${change.kind}`;
  row.dataset.revisionChange = change.id;
  const kindWord = `${change.kind[0].toUpperCase()}${change.kind.slice(1)}`;
  const header = el("div", undefined, "revision-change__header");
  header.append(
    el("span", kindWord, `revision-change__chip revision-change__chip--${change.kind}`),
    el("strong", change.label),
  );
  row.append(header);

  const accessibleDetails = [];
  if (change.kind === "moved") {
    const sectionCount = change.detail.find(({ field }) => field === "section_block_count")?.to;
    const text = `Moved from position ${Number(change.baseline_position) + 1} to position ${Number(change.current_position) + 1}${sectionCount === undefined ? "" : ` with ${sectionCount} blocks in its section`}.`;
    accessibleDetails.push(text);
    row.append(el("p", text));
  }
  const paragraphView = change.kind === "changed" && change.unit === "paragraph" && view !== "change-list";
  if (change.detail.length) {
    const details = el("dl", undefined, "revision-change__details");
    change.detail
      .filter(({ field }) => field !== "section_block_count" && !(paragraphView && field === "text"))
      .forEach(({ field, from, to }) => {
        const wrapper = document.createElement("div");
        const term = el("dt", field.replace(/^definition_/u, "section_pattern_").replace(/^pattern_/u, "section_pattern_").replaceAll("_", " "));
        const description = el("dd", `${revisionValueLabel(from)} → ${revisionValueLabel(to)}`);
        accessibleDetails.push(`${term.textContent} ${description.textContent}`);
        wrapper.append(term, description);
        details.append(wrapper);
      });
    if (details.childElementCount) row.append(details);
  }
  const treated = revisionParagraphTreatment(change, view);
  if (treated) {
    accessibleDetails.push(treated.textContent);
    row.append(treated);
  } else if (change.kind === "changed" && change.unit === "paragraph") {
    const text = `Text edited: ${revisionValueLabel(change.excerpt.baseline)} → ${revisionValueLabel(change.excerpt.current)}`;
    accessibleDetails.push(text);
    row.append(el("p", text));
  } else if (change.kind === "added" && change.excerpt.current) {
    accessibleDetails.push(change.excerpt.current);
    row.append(el("p", change.excerpt.current));
  } else if (change.kind === "removed" && change.excerpt.baseline) {
    accessibleDetails.push(change.excerpt.baseline);
    row.append(el("p", change.excerpt.baseline));
  }
  row.setAttribute(
    "aria-label",
    `${kindWord}. ${categoryLabel}. ${change.label}.${accessibleDetails.length ? ` ${accessibleDetails.join(" ")}` : ""}`,
  );
  return row;
};

export const createReviewDrawers = ({
  drawerBody,
  reviewDialog,
  reviewButton,
  writerTitle,
  openDrawer,
  closeDrawer,
  getWriterEditor,
  getCurrentSurface,
  setSurface,
  getCurrentDocumentId,
  isTitleRenameActive,
  toggleTitleRename,
  getDrawerReviewAction,
  restoreReviewReturn,
  getDrawerReturnFocus,
  setDrawerReturnFocus,
  articleHealthReport,
  invalidateHealthReport,
  flushIssues,
  updateIssues,
  showPatternEditor,
  readRevisionSnapshot,
  revisionComparison,
  revisionReferenceLabel,
  getRevisionBaselineSelection,
  setRevisionBaselineSelection,
  showToast,
}) => {
  let keyTakeawaysInsertIndex = null;
  let keyTakeawaysAnchorLabel = "";
  let questionHeadingIndex = null;
  let questionHeadingLabel = "";

  const clearEditorialStandardTargets = () => {
    keyTakeawaysInsertIndex = null;
    keyTakeawaysAnchorLabel = "";
    questionHeadingIndex = null;
    questionHeadingLabel = "";
  };

  const getKeyTakeawaysTarget = () => ({
    index: keyTakeawaysInsertIndex,
    anchorLabel: keyTakeawaysAnchorLabel,
  });

  const clearKeyTakeawaysTarget = () => {
    keyTakeawaysInsertIndex = null;
    keyTakeawaysAnchorLabel = "";
  };

  const patternFieldTarget = (path, root) => {
    if (!(root instanceof Element)) return null;
    const step = /\.steps\[(\d+)\]\.instruction$/u.exec(String(path || ""));
    if (/\.summaryCards\[\d+\]\.heading$/u.test(path)) return root.querySelector('[data-pattern-inline-field="summary-heading"]');
    if (/\.summaryCards\[\d+\]\.body$/u.test(path)) return root.querySelector('[data-pattern-inline-field="summary-body"]');
    if (step) {
      return root.querySelectorAll("[data-pattern-step]")[Number(step[1])]?.querySelector('[data-pattern-inline-field="step-instruction"]') || null;
    }
    return null;
  };

  const focusWriterFinding = (finding) => {
    const writerEditor = getWriterEditor();
    const indices = [...String(finding.subject.path || "").matchAll(/\.content\[(\d+)\]/gu)]
      .map((match) => Number(match[1]));
    let node = writerEditor?.state.doc;
    let position = 0;
    for (let depth = 0; node && depth < indices.length; depth += 1) {
      const index = indices[depth];
      if (!Number.isInteger(index) || index < 0 || index >= node.childCount) return null;
      if (depth > 0) position += 1;
      for (let sibling = 0; sibling < index; sibling += 1) position += node.child(sibling).nodeSize;
      node = node.child(index);
    }
    if (!node || !indices.length) {
      return focusWriterTopLevel(writerEditor, finding.focus.position) ? { target: null } : null;
    }
    const selectsWholeNode = node.isAtom && !node.isText;
    const selectionPosition = selectsWholeNode ? position : Math.min(position + (node.isText ? 0 : 1), writerEditor.state.doc.content.size);
    // Focus synchronously below so a queued Writer focus cannot interrupt a form opened from this finding.
    const selected = (selectsWholeNode
      ? writerEditor.chain().setNodeSelection(position)
      : writerEditor.chain().setTextSelection(selectionPosition)).run();
    if (!selected) return null;
    writerEditor.view.focus();
    const targetNode = writerEditor.view.nodeDOM(position);
    const target = targetNode instanceof Element ? targetNode : targetNode?.parentElement || null;
    const field = patternFieldTarget(finding.subject.path, target);
    if (field instanceof HTMLElement) {
      field.focus();
      return { target: field };
    }
    return { target };
  };

  const writerContentInsertPosition = (index) => {
    const doc = getWriterEditor()?.state.doc;
    if (!doc) return 0;
    const bounded = Math.max(0, Math.min(index, doc.childCount));
    let position = 0;
    for (let sibling = 0; sibling < bounded; sibling += 1) position += doc.child(sibling).nodeSize;
    return position;
  };

  const replaceWriterHeading = (index, wording) => {
    const writerEditor = getWriterEditor();
    const doc = writerEditor?.state.doc;
    if (!doc || !Number.isInteger(index) || index < 0 || index >= doc.childCount) return false;
    const node = doc.child(index);
    if (node.type.name !== "heading" || !wording) return false;
    let position = 0;
    for (let sibling = 0; sibling < index; sibling += 1) position += doc.child(sibling).nodeSize;
    const next = node.type.create(node.attrs, writerEditor.state.schema.text(wording), node.marks);
    writerEditor.view.dispatch(writerEditor.state.tr.replaceWith(position, position + node.nodeSize, next));
    const heading = writerEditor.view.nodeDOM(position);
    (heading instanceof Element ? heading : null)?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    return true;
  };

  const renderArticleHealth = (report = articleHealthReport()) => {
    const counted = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;
    const eligible = report.coverage.filter((check) => report.eligible_check_ids?.includes(check.check_id));
    const unknown = report.coverage.filter(({ verdict }) => verdict === "unknown");
    const unknownCount = eligible.filter(({ verdict }) => verdict === "unknown").length;
    const unchecked = report.findings.filter((f) => f.confidence === "unverifiable" || f.check_id === "link_internal_route_unverifiable");
    const status = el(
      "p",
      report.status === "unavailable"
        ? "Article health could not run"
        : `${report.status === "clear" ? "Clear" : report.status === "blocked" ? "Blocked" : "Attention"}: ${counted(report.summary.blocker, "blocker")} · ${counted(report.summary.warning, "warning")} · ${counted(report.summary.suggestion, "suggestion")}${unchecked.length ? ` (including ${counted(unchecked.length, "finding")} not checked)` : ""}`,
      "article-health__verdict",
    );
    status.dataset.healthStatus = report.status;
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const readiness = el(
      "p",
      report.status === "unavailable"
        ? "Article health is unavailable. Check again before marking ready."
        : report.summary.review_readiness.gate === "clear"
          ? "No blockers. This draft can be marked ready; warnings and suggestions do not gate review."
          : "Fix the blockers before marking this draft ready.",
    );
    const coverage = el(
      "p",
      report.status === "unavailable"
        ? "Eligible check types could not be determined."
        : `${eligible.length - unknownCount} of ${counted(eligible.length, "eligible check type")} completed · ${counted(unknownCount, "check type")} could not be checked.`,
      "drawer-note",
    );
    coverage.dataset.healthCoverage = "";
    const announcement = el("p", "", "sr-only");
    announcement.dataset.healthFocusStatus = "";
    announcement.setAttribute("role", "status");
    announcement.setAttribute("aria-live", "polite");
    const notChecked = el("details", undefined, "article-health__unchecked");
    notChecked.append(el("summary", `Could not be checked (${counted(unchecked.length + unknown.length, "item")})`));
    const uncheckedList = el("ol");
    const renderFinding = (finding, label) => {
      const notVerified = unchecked.includes(finding);
      const severity = `${finding.severity[0].toUpperCase() + finding.severity.slice(1)}${notVerified ? " · Not checked" : ""}`;
      const row = el("li", undefined, "article-health__finding");
      row.dataset.healthCheck = finding.check_id;
      row.setAttribute("aria-label", `${severity}. ${label}. ${finding.title}. ${finding.detail}`);
      const chip = el("span", severity, `state-badge state-badge--${notVerified ? "beta article-health__not-checked" : finding.severity === "blocker" ? "paused" : finding.severity === "warning" ? "coming-soon" : "beta"}`);
      row.append(chip, el("strong", finding.title), el("p", finding.detail));
      if (finding.subject.excerpt) row.append(el("p", finding.subject.excerpt, "article-health__excerpt"));
      if (finding.stale_pattern) {
        const stale = el("section", undefined, "article-health__stale-pattern");
        stale.dataset.staleWarning = finding.stale_pattern.instance_id;
        const changes = el("dl", undefined, "article-health__stale-diff");
        finding.stale_pattern.changes.forEach((change) => {
          const changeRow = el("div");
          changeRow.append(el("dt", change.label), el("dd", `${change.from} → ${change.to}`));
          changes.append(changeRow);
        });
        const update = el("button", `Update this local copy to v${finding.stale_pattern.current_version}`, "review-button");
        update.type = "button";
        update.dataset.explicitUpdatePattern = finding.stale_pattern.instance_id;
        stale.append(el("p", "Nothing updates automatically. Compatible contributor values are preserved; conflicts stop the update."), changes, update);
        row.append(stale);
      }
      const focus = el("button", "Go to content", "quiet-button");
      focus.type = "button";
      focus.dataset.healthFocus = finding.id;
      focus.setAttribute("aria-label", `Go to ${finding.subject.excerpt || finding.subject.node_type || finding.title} (${finding.id})`);
      focus.disabled = !finding.focus.available;
      if (!finding.focus.available) {
        focus.title = finding.focus.reason;
        row.append(el("small", finding.focus.reason));
      }
      focus.addEventListener("click", () => {
        const changedSurface = getCurrentSurface() !== "write";
        if (changedSurface) setSurface("write", { preserveDrawer: true });
        let focused = true;
        let target = null;
        if (finding.subject.kind === "article_title") {
          if (getCurrentDocumentId() === "existing" && !isTitleRenameActive()) toggleTitleRename();
          else writerTitle.focus();
          target = writerTitle;
        } else {
          const result = focusWriterFinding(finding);
          focused = Boolean(result);
          target = result?.target;
        }
        announcement.textContent = focused
          ? `${changedSurface ? "Switched to Write. " : ""}Focused ${finding.subject.excerpt || finding.title}.`
          : "This finding no longer matches an editable Writer block. Run Article Health again.";
        target?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      });
      row.append(focus);
      return row;
    };
    const sections = report.groups.map((group) => {
      const section = el("section", undefined, "article-health__group");
      section.append(el("h3", group.label));
      const list = el("ol");
      const suggestions = el("details");
      const suggested = report.findings.filter((f) => f.group === group.id && f.severity === "suggestion" && !unchecked.includes(f));
      suggestions.append(el("summary", counted(suggested.length, "suggestion")));
      const suggestionList = el("ol");
      for (const severity of ["blocker", "warning", "suggestion"]) {
        for (const finding of report.findings.filter((f) => f.group === group.id && f.severity === severity)) {
          const row = renderFinding(finding, group.label);
          if (unchecked.includes(finding)) uncheckedList.append(row);
          else if (severity === "suggestion") suggestionList.append(row);
          else list.append(row);
        }
      }
      if (list.childElementCount) section.append(list);
      if (suggested.length) {
        suggestions.append(suggestionList);
        section.append(suggestions);
      }
      return list.childElementCount || suggested.length ? section : null;
    }).filter(Boolean);
    notChecked.append(uncheckedList);
    for (const item of unknown) {
      const row = el("li", `Check type ${item.check_id.replaceAll("_", " ")}: ${item.reason}`);
      row.dataset.healthUnknownCheck = item.check_id;
      uncheckedList.append(row);
    }
    const retry = el("button", "Check again", "quiet-button");
    retry.type = "button";
    retry.dataset.healthRetry = "";
    retry.addEventListener("click", () => {
      invalidateHealthReport();
      flushIssues();
      drawerBody.querySelector("[data-health-retry]")?.focus();
    });
    const standardTitles = {
      "answer-first": "Answer first",
      "key-takeaways": "Key takeaways",
      "question-headings": "Question headings",
      "richer-body-blocks": "Fewer richer blocks",
      "media-proof": "Media earns space",
      "relative-link-handoff": "Clean handoff",
    };
    const standards = el("ol", undefined, "article-health__standards");
    standards.dataset.healthStandards = "";
    if (report.status !== "unavailable") {
      for (const id of EDITORIAL_HEALTH_CHECK_IDS) {
        const row = report.coverage.find((check) => check.check_id === id);
        const ran = report.eligible_check_ids?.includes(id) && row?.verdict !== "unknown";
        const didNotRunDetail = row?.verdict === "unknown" && row.reason
          ? row.reason
          : id === "media-proof"
            ? "This check did not run because the draft has no image."
            : id === "relative-link-handoff"
              ? "This check did not run because the draft has no link."
              : "This check did not run.";
        const statusWord = !ran ? "Did not run" : row.verdict === "fail" ? "Suggestion" : "Met";
        const item = el("li");
        item.dataset.healthStandard = id;
        item.dataset.healthStandardStatus = !ran ? "did-not-run" : statusWord === "Suggestion" ? "suggestion" : "met";
        item.append(el("span", `${standardTitles[id]} — ${statusWord}`));
        if (!ran) item.append(el("p", didNotRunDetail, "article-health__standard-detail"));
        if (id === "key-takeaways" && statusWord === "Suggestion") {
          const finding = report.findings.find((candidate) => candidate.check_id === id);
          item.className = "article-health__standard";
          item.append(el("p", finding?.detail || "Add a short top summary before the first section.", "article-health__standard-detail"));
          const action = el("button", "Add key takeaways", "review-button");
          action.type = "button";
          action.dataset.healthStandardAction = "key-takeaways";
          action.setAttribute("aria-label", finding?.subject?.excerpt
            ? `Add key takeaways before ${finding.subject.excerpt}`
            : "Add key takeaways at the top of this draft");
          item.append(action);
        }
        if (id === "question-headings" && statusWord === "Suggestion") {
          const finding = report.findings.find((candidate) => candidate.check_id === id);
          item.className = "article-health__standard";
          item.append(el("p", finding?.detail || "Phrase major headings as the questions readers ask. This heading does not read as a question.", "article-health__standard-detail"));
          const action = el("button", "Phrase as a question", "review-button");
          action.type = "button";
          action.dataset.healthStandardAction = "question-headings";
          action.setAttribute("aria-label", finding?.subject?.excerpt
            ? `Phrase ${finding.subject.excerpt} as a question`
            : "Phrase this heading as a question");
          item.append(action);
        }
        standards.append(item);
      }
    }
    drawerBody.replaceChildren(status, readiness, coverage, standards, ...sections, notChecked, retry, announcement);
  };

  const showIssuesDrawer = () => {
    const report = flushIssues();
    openDrawer("Review check", "Article health", "issues");
    if (getDrawerReturnFocus()?.closest("[data-review-dialog], [data-drawer-body]")) setDrawerReturnFocus(reviewButton);
    renderArticleHealth(report);
  };

  const returnToWritingStandards = () => {
    const reviewAction = getDrawerReviewAction();
    clearEditorialStandardTargets();
    showIssuesDrawer();
    restoreReviewReturn(reviewAction);
  };

  const applyQuestionHeading = () => {
    const input = drawerBody.querySelector("[data-heading-question]");
    const wording = input?.value.replace(/\s+/g, " ").trim() || "";
    if (!wording) {
      showToast("Add the question this heading should ask.");
      input?.focus();
      return;
    }
    const writerEditor = getWriterEditor();
    const index = questionHeadingIndex;
    const node = Number.isInteger(index) ? writerEditor?.state.doc.child(index) : null;
    const current = node?.type.name === "heading" ? node.textContent.replace(/\s+/g, " ").trim() : "";
    if (!node || node.type.name !== "heading" || (questionHeadingLabel && current !== questionHeadingLabel)) {
      showToast("That heading is no longer in this draft.");
      returnToWritingStandards();
      return;
    }
    if (!replaceWriterHeading(index, wording)) {
      showToast("That heading could not be replaced.");
      return;
    }
    clearEditorialStandardTargets();
    closeDrawer();
    updateIssues();
    showToast("Heading updated");
  };

  const showQuestionHeadingForm = () => {
    openDrawer("Article health", "Phrase as a question", "question-heading", { initialFocus: "[data-heading-question]" });
    const form = el("form", undefined, "focused-form");
    form.dataset.questionHeadingForm = "";
    form.noValidate = true;
    const place = el(
      "p",
      questionHeadingLabel
        ? `Replace "${questionHeadingLabel}" with the question readers ask. The heading stays as it is until you confirm the new wording.`
        : "Confirm the question this heading should ask. The heading stays as it is until you confirm the new wording.",
      "drawer-note",
    );
    place.dataset.questionHeadingTarget = "";
    const label = el("label", "Question · required");
    const input = document.createElement("input");
    input.type = "text";
    input.dataset.headingQuestion = "";
    input.required = true;
    input.setAttribute("aria-required", "true");
    if (questionHeadingLabel) input.placeholder = questionHeadingLabel;
    label.append(input);
    const actions = el("div", undefined, "drawer-actions");
    const cancel = el("button", "Cancel", "quiet-button");
    cancel.type = "button";
    cancel.dataset.healthStandardCancel = "question-headings";
    const apply = el("button", "Replace heading", "review-button");
    apply.type = "button";
    apply.dataset.applyQuestionHeading = "";
    actions.append(cancel, apply);
    form.append(place, label, actions);
    drawerBody.replaceChildren(form);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      applyQuestionHeading();
    });
  };

  const offerQuestionHeading = () => {
    if (!getWriterEditor()) {
      showToast("The Writer editor is unavailable, so this heading cannot be changed.");
      return;
    }
    const finding = articleHealthReport().findings?.find((item) => item.check_id === "question-headings");
    if (!finding || !Number.isInteger(finding.focus?.position)) {
      showToast("Question headings is already covered in this draft.");
      return;
    }
    const reviewAction = getDrawerReviewAction();
    if (getCurrentSurface() !== "write") setSurface("write", { preserveDrawer: true });
    clearEditorialStandardTargets();
    questionHeadingIndex = finding.focus.position;
    questionHeadingLabel = finding.subject?.excerpt || "";
    const focused = focusWriterFinding(finding);
    focused?.target?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    showQuestionHeadingForm();
    restoreReviewReturn(reviewAction);
  };

  const offerKeyTakeaways = () => {
    if (!getWriterEditor()) {
      showToast("The Writer editor is unavailable, so this section cannot be added.");
      return;
    }
    const finding = articleHealthReport().findings?.find((item) => item.check_id === "key-takeaways");
    if (!finding) {
      showToast("Key takeaways is already covered in this draft.");
      return;
    }
    const reviewAction = getDrawerReviewAction();
    if (getCurrentSurface() !== "write") setSurface("write", { preserveDrawer: true });
    clearEditorialStandardTargets();
    keyTakeawaysInsertIndex = Number.isInteger(finding.focus?.position) ? finding.focus.position : 0;
    keyTakeawaysAnchorLabel = finding.subject?.excerpt || "";
    const focused = focusWriterFinding(finding);
    focused?.target?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    showPatternEditor(null, "quick-answer", null, WRITER_PATTERN_INSERTION_ORIGINS.editorialStandard);
    restoreReviewReturn(reviewAction);
  };

  const renderRevisionCompare = () => {
    const currentDocumentId = getCurrentDocumentId();
    const immutableRead = readRevisionSnapshot(currentDocumentId, "baseline");
    const checkpointRead = readRevisionSnapshot(currentDocumentId, "checkpoint");
    let selection = getRevisionBaselineSelection();
    if (currentDocumentId === "scratch" || isCustomDraftId(currentDocumentId)) selection = "checkpoint";
    if (selection === "checkpoint" && !checkpointRead.record && immutableRead.record) selection = "baseline";
    if (selection === "baseline" && !immutableRead.record && checkpointRead.record) selection = "checkpoint";
    setRevisionBaselineSelection(selection);

    const { result, baselineRead } = revisionComparison(selection);
    reviewDialog.querySelector("[data-review-revision-reference]").textContent = revisionReferenceLabel();
    const reference = el("p", revisionReferenceLabel(), "drawer-note");
    reference.dataset.revisionReference = "";
    const content = [reference];

    if (checkpointRead.record) {
      const selector = el("div", undefined, "revision-baseline-selector");
      selector.setAttribute("role", "group");
      selector.setAttribute("aria-label", "Comparison starting point");
      [
        ["baseline", immutableRead.record?.label],
        ["checkpoint", checkpointRead.record.label],
      ].filter(([, label]) => label).forEach(([optionId]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.revisionBaseline = optionId;
        button.textContent = revisionReferenceLabel(optionId);
        button.setAttribute("aria-pressed", String(selection === optionId));
        selector.append(button);
      });
      content.push(selector);
    }

    const status = el(
      "p",
      result.status === "unavailable"
        ? revisionUnavailableMessage(result.unavailable_reason, baselineRead.recordedVersion)
        : revisionSummarySentence(result),
      "revision-compare__status",
    );
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    content.push(status);

    const view = readRevisionCompareView();
    const viewControl = el("label", undefined, "revision-compare__view");
    const viewSelect = document.createElement("select");
    viewSelect.dataset.revisionView = "";
    viewSelect.setAttribute("aria-label", "Show changes");
    for (const [id, label] of REVISION_COMPARE_VIEWS) {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = label;
      option.selected = id === view;
      viewSelect.append(option);
    }
    viewSelect.addEventListener("change", () => {
      writeRevisionCompareView(viewSelect.value);
      renderRevisionCompare();
    });
    viewControl.append(el("span", "Show changes"), viewSelect);
    content.push(viewControl);

    if (result.baseline.source_drift) {
      content.push(el(
        "p",
        `This baseline was captured on build ${baselineRead.record?.prototype_version || "unknown"}. The starting article has changed since.`,
        "revision-compare__drift",
      ));
    }

    if (result.baseline.captured_at) {
      const time = new Date(result.baseline.captured_at);
      content.push(el(
        "p",
        `${result.baseline.label} · captured ${Number.isFinite(time.valueOf()) ? time.toLocaleString() : result.baseline.captured_at}`,
        "revision-compare__captured",
      ));
    }

    if (result.status === "changed" && view !== "hidden") {
      const protectedChanged = result.changes.some((change) => change.protected && !change.position_only);
      if (protectedChanged) {
        content.push(el(
          "p",
          "Protected content moved, appeared, or disappeared. This may reflect a source change rather than a writer edit.",
          "revision-compare__protected",
        ));
      }
      (result.position_shifts?.groups || []).forEach((group) => {
        const disclosure = el("details", undefined, "revision-category revision-position-shifts");
        disclosure.dataset.revisionPositionShifts = String(group.offset);
        const list = document.createElement("ol");
        result.changes
          .filter((change) => change.position_only && change.current_position - change.baseline_position === group.offset)
          .forEach((change) => list.append(renderRevisionChange(change, revisionCategoryLabel(change.category), view)));
        disclosure.append(el("summary", group.statement), list);
        content.push(disclosure);
      });
      const categories = [...result.categories].sort((left, right) => {
        if (protectedChanged && left.id === "protected") return -1;
        if (protectedChanged && right.id === "protected") return 1;
        return REVISION_COMPARE_CATEGORY_IDS.indexOf(left.id) - REVISION_COMPARE_CATEGORY_IDS.indexOf(right.id);
      });
      categories.forEach((category) => {
        const section = el("section", undefined, "revision-category");
        const list = document.createElement("ol");
        result.changes
          .filter(({ category: id, position_only: positionOnly }) => id === category.id && !positionOnly)
          .forEach((change) => list.append(renderRevisionChange(change, category.label, view)));
        section.append(el("h3", `${category.label} (${category.count})`), list);
        content.push(section);
      });
    }

    // The sample follows the real changes, so it does not push them out of view.
    if (currentDocumentId === "existing") {
      const sample = el("section", undefined, "revision-sample");
      sample.dataset.revisionSample = "";
      const sampleLead = getWriterEditor()?.state.doc.firstChild?.textContent?.replace(/\s+/gu, " ").trim() || "";
      sample.append(
        el("h3", "Sample comparison data"),
        el("p", "This sample shows how a change is displayed. It is not an edit you made, and it is not stamped with the time you opened this page."),
        el("p", `Sample origin: ${SAMPLE_COMPARISON_ORIGIN}`, "revision-sample__origin"),
        el("p", `Earlier sample: ${SAMPLE_COMPARISON_TEXT}`),
        el("p", sampleLead ? `Current opening: ${sampleLead}` : "Current opening: the draft has no opening paragraph."),
      );
      content.push(sample);
    }

    if (getWriterEditor()) {
      const actions = el("div", undefined, "drawer-actions revision-compare__actions");
      const checkpoint = el("button", checkpointRead.record ? "Replace checkpoint" : "Save checkpoint", "quiet-button");
      checkpoint.type = "button";
      checkpoint.dataset.revisionCheckpoint = "save";
      actions.append(checkpoint);
      content.push(actions);
    }

    drawerBody.replaceChildren(...content);
  };

  const showRevisionCompare = (returnFocus = null) => {
    openDrawer("Check", "Revision compare", "revision-compare");
    if (returnFocus) setDrawerReturnFocus(returnFocus);
    renderRevisionCompare();
  };

  return {
    clearEditorialStandardTargets,
    getKeyTakeawaysTarget,
    clearKeyTakeawaysTarget,
    writerContentInsertPosition,
    renderArticleHealth,
    showIssuesDrawer,
    returnToWritingStandards,
    applyQuestionHeading,
    offerQuestionHeading,
    offerKeyTakeaways,
    renderRevisionCompare,
    showRevisionCompare,
  };
};
