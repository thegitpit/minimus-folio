import { projectReviewTruth, reviewFindingsLabel } from "../review-bundle.js";

const formatActivityTime = (value) => {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || timestamp === 0) return "This browser";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
};

const commentCard = (comment) => {
  const card = document.createElement("article");
  card.className = "comment-card";
  card.dataset.status = comment.status;
  const header = document.createElement("div");
  header.className = "comment-card__header";
  const title = document.createElement("strong");
  title.textContent = comment.location;
  const status = document.createElement("span");
  status.textContent = comment.status === "resolved" ? "Resolved" : "Open";
  header.append(title, status);
  const quote = document.createElement("p");
  quote.className = "comment-quote";
  quote.textContent = `“${comment.quote}”`;
  const body = document.createElement("p");
  body.textContent = comment.body;
  card.append(header, quote, body);
  const statusAction = document.createElement("button");
  statusAction.type = "button";
  if (comment.status === "open") statusAction.dataset.commentResolve = comment.id;
  else statusAction.dataset.commentReopen = comment.id;
  statusAction.textContent = comment.status === "open" ? "Resolve" : "Reopen";
  card.append(statusAction);
  return card;
};

const activityCard = (entry) => {
  const card = document.createElement("article");
  card.className = "activity-card";
  card.dataset.kind = entry.kind;
  const header = document.createElement("div");
  header.className = "activity-card__header";
  const kind = document.createElement("span");
  kind.className = "activity-kind";
  kind.textContent = entry.kind === "change" ? "Change" : entry.kind === "status" ? "Status" : "Decision";
  const meta = document.createElement("span");
  meta.className = "activity-meta";
  meta.textContent = `You · ${formatActivityTime(entry.createdAt)}`;
  header.append(kind, meta);
  const title = document.createElement("h3");
  title.textContent = entry.title;
  card.append(header, title);
  if (entry.body) {
    const body = document.createElement("p");
    body.textContent = entry.body;
    card.append(body);
  }
  const actions = document.createElement("div");
  actions.className = "activity-actions";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.dataset.activityCopy = entry.id;
  copy.textContent = "Copy note";
  actions.append(copy);
  card.append(actions);
  return card;
};

export const createCollaborationDrawers = ({
  drawerBody,
  openDrawer,
  getDrawerMode,
  getWorkflow,
  getOpenCommentCount,
  getWriterEditor,
  getWriterCommentContext,
  nextCommentId,
  noteWorkflowEdit,
  recordActivity,
  pushHistory,
  updateReviewUI,
  flushIssues,
  getArticleDisplayTitle,
  clipboardWrite,
  showToast,
}) => {
  let composeComment = false;
  let pendingCommentContext = null;

  const cancelCommentComposer = () => {
    composeComment = false;
    pendingCommentContext = null;
  };

  const renderCommentsDrawer = () => {
    if (getDrawerMode() !== "comments") return;
    const workflow = getWorkflow();
    const openComments = getOpenCommentCount();
    const summary = document.createElement("div");
    summary.className = "review-summary";
    const commentSummary = document.createElement("div");
    const commentValue = document.createElement("strong");
    commentValue.textContent = String(openComments);
    const commentLabel = document.createElement("span");
    commentLabel.textContent = "open comments";
    commentSummary.append(commentValue, commentLabel);
    const suggestionSummary = document.createElement("div");
    suggestionSummary.textContent = "Example suggestion · outside feedback totals";
    summary.append(commentSummary, suggestionSummary);

    const content = [summary];
    if (composeComment && pendingCommentContext) {
      const composer = document.createElement("div");
      composer.className = "comment-composer";
      const quote = document.createElement("p");
      quote.className = "comment-quote";
      quote.textContent = `“${pendingCommentContext.quote}”`;
      const label = document.createElement("label");
      label.textContent = "Comment";
      const textarea = document.createElement("textarea");
      textarea.rows = 3;
      textarea.dataset.commentInput = "";
      textarea.placeholder = "What should the writer consider?";
      label.append(textarea);
      const actions = document.createElement("div");
      actions.className = "comment-composer__actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.dataset.commentCancel = "";
      cancel.textContent = "Cancel";
      const add = document.createElement("button");
      add.type = "button";
      add.dataset.commentAdd = "";
      add.textContent = "Add comment";
      actions.append(cancel, add);
      composer.append(quote, label, actions);
      content.push(composer);
    }

    const suggestion = document.createElement("article");
    suggestion.className = "suggestion-card";
    const suggestionHeader = document.createElement("div");
    suggestionHeader.className = "suggestion-card__header";
    const suggestionTitle = document.createElement("strong");
    suggestionTitle.textContent = "Example · sample editor suggestion";
    const suggestionStatus = document.createElement("span");
    suggestionStatus.textContent = workflow.suggestion.status;
    suggestionHeader.append(suggestionTitle, suggestionStatus);
    const suggestionNote = document.createElement("p");
    suggestionNote.textContent = "Use plainer wording in the opening answer.";
    const change = document.createElement("div");
    change.className = "suggestion-change";
    const before = document.createElement("del");
    before.textContent = "Make a change in the opening paragraph";
    const arrow = document.createElement("span");
    arrow.textContent = "→";
    const after = document.createElement("ins");
    after.textContent = "Edit the first paragraph";
    change.append(before, arrow, after);
    suggestion.append(suggestionHeader, suggestionNote, change);
    if (workflow.suggestion.status === "open") {
      const actions = document.createElement("div");
      actions.className = "suggestion-card__actions";
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.dataset.suggestionAction = "dismiss";
      dismiss.textContent = "Dismiss";
      const accept = document.createElement("button");
      accept.type = "button";
      accept.dataset.suggestionAction = "accept";
      accept.textContent = "Accept";
      actions.append(dismiss, accept);
      suggestion.append(actions);
    }
    content.push(suggestion);

    const list = document.createElement("div");
    list.className = "comment-list";
    workflow.comments.forEach((comment) => list.append(commentCard(comment)));
    if (workflow.comments.length) content.push(list);
    drawerBody.replaceChildren(...content);
    if (composeComment) window.setTimeout(() => drawerBody.querySelector("[data-comment-input]")?.focus(), 0);
    updateReviewUI();
  };

  const openCommentsDrawer = ({ compose = false } = {}) => {
    const writerContext = compose ? getWriterCommentContext() : null;
    pendingCommentContext = writerContext
      ? { quote: writerContext.quote, location: writerContext.location }
      : null;
    composeComment = Boolean(compose && pendingCommentContext);
    openDrawer("Article review", "Comments & suggestions", "comments", composeComment ? { initialFocus: "[data-comment-input]" } : {});
    renderCommentsDrawer();
    if (compose && !pendingCommentContext) showToast("Select words in the article before adding a comment.");
  };

  const addComment = () => {
    const input = drawerBody.querySelector("[data-comment-input]");
    const body = input?.value.trim();
    if (!body || !pendingCommentContext) {
      showToast("Add a comment before saving it locally.");
      input?.focus();
      return;
    }
    noteWorkflowEdit();
    getWorkflow().comments.push({
      id: nextCommentId(),
      quote: pendingCommentContext.quote,
      location: pendingCommentContext.location,
      body,
      status: "open",
    });
    composeComment = false;
    pendingCommentContext = null;
    pushHistory();
    renderCommentsDrawer();
    showToast("Comment added");
  };

  const setCommentStatus = (id, status) => {
    const comment = getWorkflow().comments.find((item) => item.id === id);
    if (!comment || !["open", "resolved"].includes(status) || comment.status === status) return;
    noteWorkflowEdit();
    comment.status = status;
    pushHistory();
    renderCommentsDrawer();
    showToast(status === "resolved" ? "Resolved the comment locally. Undo is available." : "Reopened the comment locally. Undo is available.");
  };

  const replaceFirstWriterText = (search, replacement) => {
    const editor = getWriterEditor();
    if (!editor) return false;
    let found = null;
    editor.state.doc.descendants((node, pos) => {
      if (found || !node.isText || !node.text) return;
      const offset = node.text.indexOf(search);
      if (offset >= 0) found = { from: pos + offset, to: pos + offset + search.length };
    });
    if (!found) return false;
    editor.view.dispatch(
      editor.state.tr.insertText(replacement, found.from, found.to),
    );
    return true;
  };

  const applySuggestion = (action) => {
    const workflow = getWorkflow();
    if (workflow.suggestion.status !== "open") return;
    if (action === "accept") {
      const changed = replaceFirstWriterText("Make a change in the opening paragraph", "Edit the first paragraph");
      if (!changed) {
        showToast("The suggested wording was already changed, so there is nothing to accept.");
        return;
      }
      noteWorkflowEdit();
      workflow.suggestion.status = "accepted";
      showToast("Accepted the sample suggestion locally. Undo is available.");
    } else {
      noteWorkflowEdit();
      workflow.suggestion.status = "dismissed";
      showToast("Dismissed the sample suggestion locally. Undo is available.");
    }
    pushHistory();
    renderCommentsDrawer();
  };

  const renderActivityDrawer = () => {
    if (getDrawerMode() !== "activity") return;
    const workflow = getWorkflow();
    const boundary = document.createElement("p");
    boundary.className = "drawer-note";
    boundary.textContent = "Saved in this browser. Copying a note sends nothing.";

    const composer = document.createElement("div");
    composer.className = "comment-composer activity-composer";
    const label = document.createElement("label");
    label.textContent = "Decision or context";
    const input = document.createElement("textarea");
    input.rows = 3;
    input.dataset.activityInput = "";
    input.placeholder = "Record what was decided and why.";
    label.append(input);
    const composerActions = document.createElement("div");
    composerActions.className = "comment-composer__actions";
    const add = document.createElement("button");
    add.type = "button";
    add.dataset.activityAdd = "";
    add.textContent = "Add decision";
    composerActions.append(add);
    composer.append(label, composerActions);

    const list = document.createElement("div");
    list.className = "activity-list";
    [...workflow.activity].reverse().forEach((entry) => list.append(activityCard(entry)));
    if (!workflow.activity.length) {
      const empty = document.createElement("p");
      empty.className = "asset-empty";
      empty.textContent = "No activity recorded for this draft yet.";
      list.append(empty);
    }

    drawerBody.replaceChildren(boundary, composer, list);
    updateReviewUI();
  };

  const openActivityDrawer = () => {
    openDrawer("Article review", "Activity & decisions", "activity");
    renderActivityDrawer();
  };

  const addActivityDecision = () => {
    const input = drawerBody.querySelector("[data-activity-input]");
    const body = input?.value.trim();
    if (!body) {
      showToast("Add the decision or context first.");
      input?.focus();
      return;
    }
    recordActivity({ kind: "decision", title: "Decision note", body });
    pushHistory({ preserveReview: true });
    renderActivityDrawer();
    showToast("Decision added to this draft");
  };

  const copyActivityContext = async (id) => {
    const workflow = getWorkflow();
    const entry = workflow.activity.find((item) => item.id === id);
    if (!entry) return;
    const reviewTruth = projectReviewTruth({ articleHealth: flushIssues(), openComments: getOpenCommentCount() });
    const context = [
      "Minimus Folio review context",
      `Article: ${getArticleDisplayTitle()}`,
      `Status: ${workflow.reviewStatus === "ready" ? "Ready for review" : "Draft"}`,
      `${entry.kind === "decision" ? "Decision" : entry.kind === "change" ? "Change" : "Status"}: ${entry.title}`,
      entry.body ? `Details: ${entry.body}` : "",
      `Needs attention: ${reviewTruth.attention_count} (${reviewTruth.blocking_issues} blocking issues, ${reviewTruth.open_comments} open comments)`,
      `Article Health: ${reviewFindingsLabel(reviewTruth)}`,
    ].filter(Boolean).join("\n");
    const copied = await clipboardWrite(context);
    showToast(copied ? "Context copied. Nothing was sent." : "Could not copy in this browser. Nothing was sent.");
  };

  return {
    cancelCommentComposer,
    renderCommentsDrawer,
    openCommentsDrawer,
    addComment,
    setCommentStatus,
    applySuggestion,
    renderActivityDrawer,
    openActivityDrawer,
    addActivityDecision,
    copyActivityContext,
  };
};
