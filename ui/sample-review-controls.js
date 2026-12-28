import { action, element, showChanges } from "./sample-dashboard.js";

export const createReviewControls = ({ articles, entries, health, review, draftFor, navigate }) => {
  const dialog = document.querySelector("[data-decision]");
  const summary = document.querySelector("[data-review-summary]");
  let queue = [];
  const clear = () => {
    queue = [];
    summary.replaceChildren();
  };
  const pending = (guide) => {
    const state = health(guide);
    return state.publication !== "ready-to-publish" &&
      (state.publication !== "published" || state.draft.accuracy !== "current");
  };
  const begin = (guides) => {
    clear();
    queue = guides.filter(pending);
  };
  const open = (title) => {
    const heading = element("h2", title);
    heading.id = "decision-heading";
    dialog.replaceChildren(heading);
    dialog.scrollTop = 0;
  };
  const show = (primary, accept) => {
    const buttons = element("div", "");
    buttons.className = "sample-tools";
    buttons.append(action(primary ? "Cancel" : "Close", () => dialog.close()));
    if (primary) {
      const button = action(primary, accept);
      button.className = "sample-primary";
      buttons.append(button);
    }
    dialog.append(buttons);
    dialog.showModal();
  };
  document.querySelector("[data-history]").onclick = () => {
    open("Review history");
    for (const { title, decision, at } of review.history) {
      dialog.append(element("strong", title), element("p", at + " · " + decision));
    }
    if (!review.history.length) dialog.append(element("p", "No decisions in this sample yet."));
    show();
  };

  const finish = (guide) => {
    const reviewed = queue.length ? queue : [guide];
    clear();
    navigate(guide, "health");
    summary.replaceChildren(element("h3", "Review summary"));
    for (const [label, group] of [
      ["Ready to publish", reviewed.filter((item) => health(item).approvedAt)],
      ["Saved for later", reviewed.filter((item) => health(item).later)],
      ["Verified without edits", reviewed.filter((item) => health(item).publication === "published" && !pending(item))],
      ["Still to review", reviewed.filter((item) => pending(item) && !health(item).later)],
    ]) {
      if (group.length) summary.append(element("p", label + " · " + group.map((item) => item.title).join(", ")));
    }
    summary.append(element("p", "Reader copies are unchanged."), action("Dismiss", () => {
      clear();
      document.querySelector("[data-dashboard] [aria-pressed=true]").focus();
    }));
    summary.focus();
  };

  const advanceTo = (guide) => navigate(guide, health(guide).reviewable ? "health" : "writer");

  const confirm = (guide, state, entry, candidates) => {
    open("Confirm equivalent wording");
    dialog.append(element("p", guide.title), element("small", "Tracked fact"), element("p", entry.statement),
      element("h3", "Which passage says the same thing?"));
    const list = document.createElement("fieldset");
    list.append(element("legend", "Choose one passage from the draft"));
    for (const passage of candidates) {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "passage";
      radio.value = passage;
      label.append(radio, " " + passage);
      list.append(label);
    }
    const error = element("p", "");
    error.setAttribute("role", "alert");
    dialog.append(list, error);
    show("Confirm same meaning", () => {
      const text = list.querySelector(":checked")?.value;
      if (!text) {
        error.textContent = "Select the equivalent wording or cancel to edit the guide.";
        return;
      }
      if (!review.decide(guide, state, "confirm", { id: entry.id, text })) {
        error.textContent = "This review changed. Cancel and check the draft again.";
        return;
      }
      dialog.close();
      if (!pending(guide) && queue.includes(guide)) {
        const next = queue.slice(queue.indexOf(guide) + 1).find(pending);
        if (next) advanceTo(next);
        else finish(guide);
      } else navigate(guide);
    });
  };

  const render = (target, guide, state) => {
    const position = queue.indexOf(guide);
    const related = entries.filter((entry) => entry.articles.includes(guide.id));
    const linked = articles.filter((item) => item !== guide &&
      related.some((entry) => entry.articles.includes(item.id)) && pending(item) && !health(item).later);
    const run = position < 0 ? [guide, ...linked] : queue;
    const index = run.indexOf(guide);
    const next = run.slice(index + 1).find(pending);
    const box = element("div", "");
    box.className = "review-actions";
    if (run.length > 1 && pending(guide)) {
      const label = position < 0 ? "Related guide " : "Guide ";
      box.append(element("small", label + (index + 1) + " of " + run.length));
      if (next) box.append(element("p", "Next · " + next.title));
    }
    const advance = (decision) => {
      if (!review.decide(guide, state, decision)) {
        dialog.close();
        navigate(guide);
        return;
      }
      dialog.close();
      queue = run;
      if (next) advanceTo(next);
      else finish(guide);
    };
    for (const finding of state.draft.findings) {
      const entry = related.find((item) => item.id === finding.factId);
      if (finding.confirmation) {
        box.append(element("p", "Confirmed " + finding.confirmation.at + " · " + finding.confirmation.text));
      } else if (finding.candidates?.length) {
        box.append(action("Check equivalent wording", () => confirm(guide, state, entry, finding.candidates)));
      }
    }
    if (state.approvedAt) {
      box.append(element("p", "Approved at " + state.approvedAt + ". Readers still see the previous copy."),
        action("Withdraw approval", () => {
          review.decide(guide, state, "withdraw");
          clear();
          navigate(guide, "health");
        }));
    } else if (state.reviewable) {
      const button = action("Review changes", () => {
        open(guide.title);
        dialog.append(element("small", "Sample revision " + state.revision));
        showChanges(dialog, state.reader, draftFor(guide));
        for (const finding of state.draft.findings) {
          if (finding.confirmation) dialog.append(element("p", "Confirmed equivalent · " + finding.confirmation.text));
        }
        dialog.append(element("p", "Check the whole guide before approving. Folio checks only tracked facts."),
          element("p", "Approval applies to this draft only. Reader copies stay unchanged."));
        if (next) dialog.append(element("p", "Next · " + next.title));
        show(next ? "Approve and review next →" : "Approve and finish", () => advance("approve"));
      });
      button.className = "sample-primary";
      box.append(button);
    } else if (state.publication === "draft") {
      box.append(element("p", "Resolve the outstanding fact checks before approval."));
    }
    if (pending(guide)) {
      if (state.later) box.append(element("p", "Saved for later in this tab."));
      box.append(action("Save for later", () => advance("later")));
    }
    if (box.childNodes.length) target.append(box);
  };
  const select = (guide) => {
    summary.replaceChildren();
    if (!queue.includes(guide)) queue = [];
  };
  return { render, begin, clear, select };
};
