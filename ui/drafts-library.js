const formatDraftTimestamp = (iso) => {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "Saved in this browser";
  return `Updated ${new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(parsed))}`;
};

export const renderCustomDraftsSection = ({
  container,
  drafts,
  currentDocumentId,
  onOpen,
  onDuplicate,
  onDelete,
  onAddToCenter,
}) => {
  if (!container) return;
  if (!drafts.length) {
    const empty = document.createElement("p");
    empty.className = "drawer-note my-drafts__empty";
    empty.dataset.customDraftsEmpty = "";
    empty.textContent = "Create a new draft, duplicate your current article, or import a .json / .md file to keep multiple drafts in this browser.";
    container.replaceChildren(empty);
    return;
  }

  const grid = document.createElement("div");
  grid.className = "entry-grid my-drafts__grid";
  drafts.forEach((draft) => {
    const isCurrent = draft.id === currentDocumentId;
    const card = document.createElement("article");
    card.className = `entry-card my-draft-card${isCurrent ? " my-draft-card--current" : ""}`;
    card.dataset.customDraftCard = draft.id;

    const eyebrow = document.createElement("span");
    eyebrow.className = "entry-card__eyebrow";
    eyebrow.textContent = draft.unsaved ? "Edits not saved" : isCurrent ? "Open draft" : "Saved draft";

    const heading = document.createElement("h4");
    heading.textContent = draft.title || "Untitled article";

    const meta = document.createElement("div");
    meta.className = "entry-card__meta";
    const time = document.createElement("span");
    time.textContent = draft.unsaved ? "Kept in this tab only" : formatDraftTimestamp(draft.updatedAt);
    meta.append(time);

    const actions = document.createElement("div");
    actions.className = "my-draft-card__actions";

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = isCurrent ? "quiet-button" : "primary-soft";
    openBtn.dataset.openCustomDraft = draft.id;
    openBtn.textContent = isCurrent ? "Continue" : "Open";
    openBtn.addEventListener("click", () => onOpen(draft.id));

    const dupBtn = document.createElement("button");
    dupBtn.type = "button";
    dupBtn.className = "quiet-button";
    dupBtn.dataset.duplicateCustomDraft = draft.id;
    dupBtn.textContent = "Duplicate";
    dupBtn.addEventListener("click", () => onDuplicate(draft.id));

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "quiet-button";
    addBtn.dataset.addToCenter = draft.id;
    addBtn.textContent = "Add to center";
    addBtn.setAttribute("aria-label", `Add ${draft.title || "Untitled article"} to the center`);
    addBtn.addEventListener("click", () => onAddToCenter?.(draft.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "quiet-button my-draft-card__delete";
    delBtn.dataset.deleteCustomDraft = draft.id;
    delBtn.textContent = "Delete";
    delBtn.setAttribute("aria-label", `Delete draft ${draft.title || "Untitled article"}`);
    delBtn.addEventListener("click", () => onDelete(draft.id));

    actions.append(openBtn, dupBtn, ...(draft.canAddToCenter === false ? [] : [addBtn]), delBtn);
    card.append(eyebrow, heading, meta, actions);
    grid.append(card);
  });

  container.replaceChildren(grid);
};
