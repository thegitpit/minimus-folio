import { documentPlainText } from "../scripts/publication-revision.js";
import { publicationLabel } from "./sample-review.js";
import { DOMSerializer } from "@tiptap/pm/model";
import { action, element, showChanges } from "./sample-dashboard.js";
import { readerFiles } from "./sample-publication.js";
import { storeOnlyZip } from "./export-drawer.js";

const renderCopy = (target, doc, schema) => {
  if (schema) {
    const fragment = DOMSerializer.fromSchema(schema).serializeFragment(schema.nodeFromJSON(doc).content);
    // Keep the sample comparison local even when a draft contains a URL.
    for (const link of fragment.querySelectorAll("a")) link.removeAttribute("href");
    target.append(fragment);
  } else {
    // Guides never opened in Writer contain only the fixture's headings and paragraphs.
    for (const block of doc.content ?? []) {
      target.append(element(block.type === "heading" ? "h3" : "p", documentPlainText(block)));
    }
  }
};

export const createReader = ({ articles, publication, review, draftFor, navigate }) => {
  const find = (selector) => document.querySelector(selector);
  const dialog = find("[data-publication-dialog]");
  const tools = find("[data-reader-tools]");
  const rollback = find("[data-rollback]");
  const notice = find("[data-reader-notice]");

  const confirm = (title, description, changes, label, headingText, commit) => {
    const heading = element("h2", title);
    heading.id = "publication-title";
    dialog.replaceChildren(heading, element("p", description));
    for (const { guide, before, draft } of changes) {
      const card = element("div", "");
      card.className = "publication-change";
      card.append(element("small", guide.title));
      showChanges(card, before, draft, headingText);
      dialog.append(card);
    }
    const buttons = element("div", "");
    buttons.className = "sample-tools";
    const cancel = action("Cancel", () => dialog.close());
    const submit = action(label, () => {
      if (!commit()) {
        buttons.replaceChildren(element("p", "The review changed. Close and review the latest revisions."), cancel);
        return;
      }
      const titles = changes.map(({ guide }) => guide.title).join(", ");
      const message = (label === "Publish sample" ? "Published" : "Restored") + " in this sample";
      for (const { guide } of changes) review.record(guide, message);
      dialog.close();
      navigate(changes[0].guide);
      notice.textContent = message + " · " + titles;
      notice.focus();
    });
    submit.className = "sample-primary";
    buttons.append(cancel, submit);
    dialog.append(buttons);
    dialog.showModal();
    dialog.scrollTop = 0;
  };

  find("[data-publish]").onclick = () => {
    const proposal = publication.plan();
    const count = proposal.changes.length;
    if (!count) return;
    confirm(count + (count === 1 ? " revision ready to publish" : " revisions ready to publish"),
      "Only these approved guides will change in the sample. Other reader copies stay as they are. Nothing is uploaded.",
      proposal.changes, "Publish sample", "Reader copy → approved revision", () => publication.publish(proposal));
  };
  rollback.onclick = () => {
    const version = publication.version();
    const changes = publication.changed().map((guide) => ({
      guide, before: publication.readerFor(guide), draft: publication.previousFor(guide),
    }));
    if (!changes.length) return;
    confirm("Restore the previous publication?",
      "This restores the last set of reader copies. Draft edits and valid approvals stay in place.",
      changes, "Restore reader copies", "Reader copy → previous version", () => publication.rollback(version));
  };
  find("[data-download]").onclick = () => {
    const archive = storeOnlyZip(readerFiles(articles, publication.readerFor));
    const url = URL.createObjectURL(new Blob([archive], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "folio-sample-readers.zip";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const update = (reading) => {
    tools.hidden = !reading;
    rollback.hidden = !publication.changed().length;
    notice.textContent = "";
  };

  const render = (target, guide, state, schema) => {
    const reader = publication.readerFor(guide);
    const previous = publication.previousFor(guide);
    const changed = previous && previous !== reader;
    const draft = draftFor(guide);
    const choices = element("div", "");
    choices.className = "sample-tools";
    const changes = element("div", "");
    const copies = element("div", "");
    const column = (title, doc) => {
      const node = element("article", "");
      node.append(element("small", title));
      renderCopy(node, doc, schema);
      return node;
    };
    const show = (mode) => {
      for (const button of choices.children) button.setAttribute("aria-pressed", String(button.dataset.copy === mode));
      changes.replaceChildren();
      if (mode === "draft") {
        if (state.publication === "published") changes.append(element("p", "Writer matches this reader copy."));
        else showChanges(changes, reader, draft);
      }
      if (mode === "previous") showChanges(changes, previous, reader, "Changes in the latest publication");
      copies.replaceChildren();
      if (mode === "previous") copies.append(column("Previous publication", previous));
      copies.append(column("Reader copy", reader));
      if (mode === "draft") copies.append(column("Writer draft", draft));
      copies.className = mode === "reader" ? "reader-single" : "reader-pair";
    };
    for (const [mode, name] of [["reader", "Read"], ["draft", "Compare draft"], ["previous", "Compare previous"]]) {
      if (mode === "previous" && !changed) continue;
      const button = action(name, () => show(mode));
      button.dataset.copy = mode;
      choices.append(button);
    }
    if (state.publication !== "published") {
      target.append(element("p", "Writer · " + publicationLabel[state.publication] + ". Readers still see the previous version."));
    }
    target.append(choices, changes, copies);
    show("reader");
  };
  return { update, render };
};
