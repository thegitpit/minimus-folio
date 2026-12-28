import { statesSentence } from "../scripts/article-facts.mjs";
import { compileRevisionComparison } from "../revision-compare.js";
import { workflowEntries } from "../scripts/documentation-health.js";

export const accuracy = {
  outdated: "Outdated", "needs-checking": "Needs checking", untracked: "Not yet tracked", current: "Matches tracked facts",
};

export const element = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

export const action = (text, click) => {
  const button = element("button", text);
  button.addEventListener("click", click);
  return button;
};

// Highlight the changed span without interpreting either copy as markup.
export const comparison = (before = "", after = "") => {
  const line = document.createElement("p");
  const left = before.split(" "), right = after.split(" ");
  let start = 0, end = 0;
  const length = Math.min(left.length, right.length);
  while (start < length && left[start] === right[start]) start++;
  while (end < length - start && left.at(-end - 1) === right.at(-end - 1)) end++;
  const removed = left.slice(start, left.length - end).join(" ");
  const added = right.slice(start, right.length - end).join(" ");
  if (start) line.append(left.slice(0, start).join(" ") + " ");
  for (const [tag, label, text] of [["del", "Removed", removed], ["ins", "Added", added]]) {
    if (!text) continue;
    const cue = element("span", label + " ");
    cue.className = "sr-only";
    line.append(cue, element(tag, text), " ");
  }
  if (end) line.append(left.slice(-end).join(" "));
  return line;
};

export const showChanges = (detail, reader, draft, heading = "Reader copy → draft") => {
  const { changes } = compileRevisionComparison({
    baseline: { immutable: true, document: reader },
    current: { document: draft },
  });
  detail.append(element("h3", heading));
  for (const change of changes) {
    const { baseline, current } = change.excerpt || {};
    if (baseline !== current) detail.append(comparison(baseline ?? "", current ?? ""));
    else detail.append(element("p", change.position_only ? "Block moved" : change.label));
  }
  if (!changes.length) detail.append(element("p", "Check formatting in Writer."));
};

export const createDashboard = ({ controls: decisions, articles, entries, health, selectGuide, render, draftFor }) => {
  const find = (selector) => document.querySelector(selector);
  const controls = find("[data-dashboard]");
  const facts = find("[data-facts]");
  const dialog = find("[data-fact-dialog]");
  const form = dialog.querySelector("form");
  const names = new Map([["expiry", "Share link expiration"], ["recovery", "Recovery window"], ["invite", "Team invitations"]]);
  let filter = "all";
  let editing;
  let nextId = 1;
  let returnFilter = "all";
  let visible = [];

  const edit = (entry, guide, statement = "") => {
    editing = entry;
    form.reset();
    form.elements.title.value = entry ? names.get(entry.id) : "";
    form.elements.statement.value = entry?.statement ?? statement;
    form.elements.kind.value = entry?.kind ?? "limit";
    find("[data-fact-heading]").textContent = entry ? "Edit tracked fact" : "Track a fact";
    find("[data-error]").textContent = "";
    find("[data-links]").replaceChildren(...articles.map(({ id, title }) => {
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.name = "guide";
      check.value = id;
      check.checked = Boolean(entry?.articles.includes(id) || guide?.id === id);
      label.append(check, " " + title);
      return label;
    }));
    dialog.showModal();
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const title = data.get("title").trim();
    const statement = data.get("statement").trim().replace(/\s+/gu, " ");
    const id = editing?.id ?? "sample-" + nextId;
    const links = data.getAll("guide");
    const error = find("[data-error]");
    if (!title || entries.some((entry) => entry.id !== id && names.get(entry.id).toLowerCase() === title.toLowerCase())) {
      error.textContent = "Give this fact a unique name.";
      return;
    }
    if (!links.length) {
      error.textContent = "Choose at least one guide.";
      return;
    }
    const replaces = editing ? [...editing.replaces, editing.statement].filter((text) => text !== statement) : [];
    const next = { id, statement, kind: data.get("kind"), articles: links, replaces };
    const proposed = editing ? entries.map((entry) => entry === editing ? next : entry) : [...entries, next];
    try {
      const checked = workflowEntries({ version: 1, entries: proposed });
      entries.splice(0, entries.length, ...checked);
      decisions.clear();
    } catch (cause) {
      error.textContent = cause.message;
      return;
    }
    if (!editing) nextId++;
    names.set(id, title);
    dialog.close();
    if (filter !== "facts") filter = "all";
    render();
    const notice = find("[data-dashboard]").hidden ? "[data-writer-message]" : "[data-notice]";
    find(notice).textContent = title + " saved. Linked guides rechecked. Article text is unchanged.";
    find(notice).focus();
  });
  find("[data-cancel-fact]").onclick = () => dialog.close();

  const factCard = (entry) => {
    const card = document.createElement("div");
    card.className = "sample-fact";
    const head = document.createElement("div");
    head.append(element("small", names.get(entry.id)), action("Edit fact", () => edit(entry)));
    card.append(head, element("p", entry.statement));
    return card;
  };

  const review = (guide) => {
    returnFilter = "all";
    filter = "all";
    selectGuide(guide);
    render();
    find("[data-title]").focus();
  };

  const showFacts = () => {
    facts.replaceChildren();
    const add = action("+ Track a fact", () => edit());
    add.className = "sample-primary";
    facts.append(add);
    for (const entry of entries) {
      const card = factCard(entry);
      card.append(element("h3", "Linked guides"));
      for (const guide of articles.filter((item) => entry.articles.includes(item.id))) {
        const finding = health(guide).draft.findings.find((item) => item.factId === entry.id);
        const status = finding.earlier ? "Outdated" : finding.status === "current" ? accuracy.current : "Needs checking";
        card.append(action(guide.title + " · " + status + " →", () => review(guide)));
      }
      const stop = action("Stop tracking", () => {
        const confirmation = find("[data-stop-dialog]");
        find("[data-stop-message]").textContent = "Remove “" + names.get(entry.id)
          + "” from all linked guides? Their text stays unchanged.";
        confirmation.querySelector("[data-stop]").onclick = () => {
          entries.splice(entries.indexOf(entry), 1);
          names.delete(entry.id);
          decisions.clear();
          confirmation.close();
          render();
          find("[data-notice]").textContent = "Fact removed from tracking. Article text is unchanged.";
          find("[data-facts] button").focus();
        };
        confirmation.showModal();
      });
      card.append(stop);
      facts.append(card);
    }
  };

  const showImpact = (behind, states) => {
    const affected = behind.map((guide) => states.get(guide));
    const approval = affected.filter((state) => state.reviewable).length;
    const approved = affected.filter((state) => state.publication === "ready-to-publish").length;
    const edits = behind.length - approval - approved;
    const uncertain = [...states.values()].filter((state) => state.readers.accuracy === "needs-checking").length;
    const untracked = [...states.values()].filter((state) => state.readers.accuracy === "untracked").length;
    find("[data-impact]").textContent = !behind.length ? "No published guides flagged as outdated"
      : behind.length === 1 ? "1 published guide is out of date" : behind.length + " published guides are out of date";
    find("[data-breakdown]").textContent = behind.length ? [
      edits && edits + (edits === 1 ? " draft needs work" : " drafts need work"),
      approval && approval + (approval === 1 ? " needs approval" : " need approval"),
      approved && approved + " ready to publish",
    ].filter(Boolean).join(" · ") : [
      uncertain && uncertain + (uncertain === 1 ? " reader copy needs checking" : " reader copies need checking"),
      untracked && untracked + (untracked === 1 ? " guide without tracked facts" : " guides without tracked facts"),
    ].filter(Boolean).join(" · ") || "All published guides match their tracked facts.";
  };

  const update = (active, selected, rows) => {
    controls.hidden = !active;
    facts.hidden = !active || filter !== "facts";
    find(".sample-grid").hidden = !facts.hidden;
    find("[data-notice]").textContent = "";
    find("aside h2").textContent = "Articles";
    for (const row of rows.values()) row.hidden = false;
    if (!active) return;
    const states = new Map(articles.map((guide) => [guide, health(guide)]));
    const matching = (key) => articles.filter((guide) => {
      const state = states.get(guide);
      if (key === "readers") return state.readers.accuracy === "outdated";
      if (key === "approval") return state.reviewable;
      if (key === "ready") return state.publication === "ready-to-publish";
      if (key === "later") return state.later;
      return key === "all" || state.draft.accuracy === key;
    });
    const behind = matching("readers");
    showImpact(behind, states);
    const ready = matching("ready").length;
    const publish = find("[data-publish]");
    publish.hidden = !ready;
    publish.textContent = "Review publication (" + ready + ")";
    const start = find("[data-review]");
    start.hidden = !behind.length;
    start.classList.toggle("sample-primary", !ready);
    start.onclick = () => {
      const pending = behind.filter((guide) => states.get(guide).publication !== "ready-to-publish");
      const immediate = pending.filter((guide) => !states.get(guide).later);
      const run = immediate.length ? immediate : pending;
      decisions.begin(run);
      filter = "readers";
      selectGuide(run[0] ?? behind[0]);
      render();
      find("[data-title]").focus();
    };
    find("[data-coverage]").textContent = (articles.length - matching("untracked").length) + " of " + articles.length
      + " guides have tracked facts";
    if (returnFilter !== "all") {
      filter = matching(returnFilter).includes(selected) ? returnFilter : "all";
      returnFilter = "all";
    }
    if (filter !== "facts" && !matching(filter).length) filter = "all";
    start.setAttribute("aria-pressed", String(filter === "readers"));
    if (filter === "readers") find("aside h2").textContent = "Outdated reader copies";
    for (const button of controls.querySelectorAll("[data-filter]")) {
      const key = button.dataset.filter;
      const count = key === "facts" ? entries.length : matching(key).length;
      button.querySelector("strong").textContent = count;
      button.disabled = key !== "facts" && !count;
      button.setAttribute("aria-pressed", String(key === filter));
      button.onclick = () => {
        filter = key === filter ? "all" : key;
        decisions.clear();
        if (["outdated", "approval", "later", "needs-checking"].includes(filter)) decisions.begin(matching(filter));
        render();
      };
    }
    if (!facts.hidden) return showFacts();
    facts.replaceChildren();
    visible = matching(filter);
    for (const [guide, row] of rows) row.hidden = !visible.includes(guide);
    if (!visible.includes(selected)) selectGuide(visible[0]);
  };

  const details = (detail, guide, state) => {
    detail.append(element("p", "Draft · " + accuracy[state.draft.accuracy] + "  /  Reader copy · " + accuracy[state.readers.accuracy]));
    if (state.publication !== "published") showChanges(detail, state.reader, draftFor(guide));
    for (const finding of state.draft.findings) {
      const entry = entries.find((item) => item.id === finding.factId);
      const card = factCard(entry);
      if (finding.earlier) {
        const duplicate = statesSentence({ document: draftFor(guide) }, entry.statement);
        card.append(element("h3", duplicate ? "Remove earlier wording" : "Suggested revision"),
          comparison(finding.earlier, duplicate ? "" : entry.statement));
      } else if (finding.conflict) {
        card.append(element("h3", "Check this possible conflict in Writer"), element("p", finding.conflict));
      } else if (finding.similar) {
        card.append(element("h3", "Check this similar wording"), element("p", finding.similar));
      } else if (finding.status !== "current") {
        card.append(element("p", "Check the meaning in Writer. Use the tracked sentence if no equivalent wording is available."));
      }
      detail.append(card);
    }
    if (!state.draft.findings.length) {
      detail.append(element("p", "This guide has no tracked facts."), action("+ Track a fact", () => edit(null, guide)));
    }
    const open = element("button", "Open in Writer →");
    open.dataset.view = "writer";
    if (!state.reviewable && !state.approvedAt) open.className = "sample-primary";
    const reader = element("button", "View reader copy");
    reader.dataset.view = "reader";
    decisions.render(detail, guide, state);
    detail.append(open, reader);
    if (filter === "outdated" || filter === "readers") {
      const next = visible[visible.indexOf(guide) + 1];
      if (next) detail.append(action("Next outdated guide →", () => {
        selectGuide(next);
        render();
        find("[data-title]").focus();
      }));
    }
  };

  const initialNames = new Map(names);
  const reset = () => {
    filter = "all";
    names.clear();
    for (const [id, name] of initialNames) names.set(id, name);
    nextId = 1;
    returnFilter = "all";
    facts.replaceChildren();
  };
  const leave = () => {
    returnFilter = filter === "facts" ? "all" : filter;
    filter = "all";
  };
  return {
    update, details, reset, leave, edit, openGuide: review,
    reviewingReaders: () => filter === "readers", factName: (id) => names.get(id),
  };
};
