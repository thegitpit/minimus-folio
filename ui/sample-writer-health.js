import { publicationLabel } from "./sample-review.js";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { closeHistory } from "@tiptap/pm/history";
import { compileArticleHealth } from "../article-health.js";
import { compileArticlePackage } from "../article-package.js";
import { isFullSentence, replaceSentence, statesSentence } from "../scripts/article-facts.mjs";
import { accuracy, action, comparison, element } from "./sample-dashboard.js";

// Decorations belong to the view, never to the saved article or its undo history.
const highlights = new PluginKey("sample-fact-highlights");
export const installHighlights = (editor) => editor.registerPlugin(new Plugin({
  key: highlights,
  state: {
    init: () => DecorationSet.empty,
    apply(transaction, previous) {
      const ranges = transaction.getMeta(highlights);
      if (!ranges) return transaction.docChanged ? DecorationSet.empty : previous;
      return DecorationSet.create(transaction.doc, ranges.map(({ from, to }) =>
        Decoration.inline(from, to, { class: "sample-highlight" })));
    },
  },
  props: { decorations: (state) => highlights.getState(state) },
}));

// Text marks split a sentence across nodes. Restrict automatic edits to one
// unambiguous match in a plain text block, with no inline objects to cross.
const locations = (doc, sentence) => {
  const matches = [];
  const words = sentence.split(/\s+/u).map((word) => word.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
  const pattern = new RegExp(words.join("\\s+"), "gu");
  doc.descendants((node, pos) => {
    if (!node.isTextblock || node.textContent.length !== node.content.size) return;
    for (const match of node.textContent.matchAll(pattern)) {
      const from = pos + 1 + match.index;
      matches.push({ from, to: from + match[0].length, node, pos });
    }
  });
  return matches;
};

const correct = (editor, range, before, after) => {
  const { state, view } = editor;
  const updated = replaceSentence(range.node.toJSON(), before, after);
  const block = state.schema.nodeFromJSON(updated);
  const start = range.pos + 1;
  const tr = closeHistory(state.tr).replaceWith(start, start + range.node.content.size, block.content);
  view.dispatch(tr.scrollIntoView());
  view.dispatch(closeHistory(view.state.tr));
  view.focus();
};

const writingChecks = (guide, editorJSON) => {
  const articlePackage = compileArticlePackage({
    documentId: guide.id, title: guide.title, entryMode: "scratch", editorJSON,
  });
  const report = compileArticleHealth({ articlePackage });
  return report.findings.filter(({ group, check_id }) =>
    ["identity", "structure", "content", "links", "media", "editorial"].includes(group)
    && !(check_id === "link_authority_absent" && !report.link_authority.links_seen));
};

export const createWriterHealth = ({ entries, articles, dashboard, health, controls, current }) => {
  const panel = document.querySelector("[data-writer-health]");
  const toggle = document.querySelector("[data-panel-toggle]");
  const results = panel.querySelector("[data-results]");
  const checks = panel.querySelector("[data-checks]");
  const message = document.querySelector("[data-writer-message]");
  const track = document.querySelector("[data-track]");
  const announce = (text) => { message.textContent = text; };

  const compact = matchMedia("(max-width: 720px)");
  const setExpanded = (expanded) => {
    panel.hidden = !expanded;
    toggle.setAttribute("aria-expanded", String(expanded));
  };
  setExpanded(!compact.matches);
  toggle.onclick = () => {
    setExpanded(panel.hidden);
    if (!panel.hidden) {
      panel.focus();
      if (compact.matches) panel.scrollIntoView({ block: "start" });
    }
  };
  track.onclick = () => {
    const { editor, guide } = current();
    const { doc, selection } = editor.state;
    const text = doc.textBetween(selection.from, selection.to, "\n").trim();
    const prefix = selection.$from.parent.textBetween(0, selection.$from.parentOffset).trimEnd();
    if ((prefix && !/[.!?]$/u.test(prefix)) || !selection.$from.sameParent(selection.$to) || !isFullSentence(text) || /\n|[.!?]\s+\S/u.test(text)) {
      announce("Select one sentence in a single paragraph, including its punctuation (20–400 characters).");
      return;
    }
    const statement = text.replace(/\s+/gu, " ");
    const existing = entries.find((entry) => entry.statement === statement);
    if (existing?.articles.includes(guide.id)) {
      announce("This sentence is already tracked in this guide.");
      return;
    }
    announce("");
    dashboard.edit(existing, guide, statement);
  };

  const update = () => {
    const { editor, guide } = current();
    const state = health(guide);
    const { draft, publication } = state;
    const review = { document: editor.getJSON() };
    const doc = editor.state.doc;
    const ranges = [];
    announce("");
    toggle.textContent = "Health · " + accuracy[draft.accuracy];
    const stage = publicationLabel[publication];
    results.replaceChildren(element("p", accuracy[draft.accuracy] + " · " + stage));
    if (!draft.findings.length) results.append(element("p", "Select a sentence and choose Track this fact to start checking this guide."));
    for (const finding of draft.findings) {
      const entry = entries.find((item) => item.id === finding.factId);
      const card = element("div", "");
      card.className = "sample-fact";
      card.append(element("small", dashboard.factName(entry.id)));
      const before = finding.earlier || finding.conflict || finding.similar;
      const matches = before ? locations(doc, before) : [];
      const stated = statesSentence(review, entry.statement);
      if (finding.earlier && !stated) card.append(comparison(before, entry.statement));
      else card.append(element("p", entry.statement));
      ranges.push(...matches);
      if (matches.length) {
        const locate = action("Find in article", () => {
          if (editor.state.doc !== doc) return;
          const { from, to } = matches[0];
          editor.chain().focus().setTextSelection({ from, to }).scrollIntoView().run();
        });
        card.append(locate);
      }
      if (finding.earlier && !stated && matches.length === 1) {
        const apply = action("Apply correction", () => {
          if (editor.state.doc !== doc) return;
          correct(editor, matches[0], before, entry.statement);
          announce("Draft corrected. Undo restores the earlier wording.");
        });
        apply.className = "sample-primary";
        card.append(apply);
      } else if (finding.status !== "current") {
        const note = finding.conflict ? "Check the wording manually. Possible conflict · " + finding.conflict
          : matches.length > 1 ? "Multiple matches. Review each occurrence in Writer."
          : finding.earlier && stated ? "Both versions appear. Review the earlier wording."
            : "Check the wording manually. The meaning may already match.";
        card.append(element("p", note));
      }
      const linked = articles.filter((other) => other !== guide && entry.articles.includes(other.id));
      if (linked.length) card.append(element("h3", "Also tracked in"));
      for (const other of linked) {
        const link = element("button", other.title + " →");
        link.dataset.related = other.id;
        card.append(link);
      }
      results.append(card);
    }
    controls.render(results, guide, state);
    editor.view.dispatch(editor.state.tr.setMeta(highlights, ranges).setMeta("addToHistory", false));
    const findings = writingChecks(guide, review.document);
    checks.querySelector("summary").textContent = "Writing & links (" + findings.length + ")";
    const list = checks.querySelector("div");
    list.replaceChildren();
    for (const item of findings) list.append(element("h3", item.title), element("p", item.detail));
    if (!findings.length) list.append(element("p", "No writing or link issues found by local checks."));
  };

  const reset = () => {
    setExpanded(!compact.matches);
    checks.open = false;
    results.replaceChildren();
    checks.querySelector("div").replaceChildren();
    announce("");
  };
  return { update, reset };
};
