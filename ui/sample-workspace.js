import { createWriterEditor } from "../writer-engine.js";
import { documentationHealth } from "../scripts/documentation-health.js";
import { sampleCenter, sampleDocument } from "./sample-center.js";

const accuracy = { current: "Current", outdated: "Outdated", "needs-checking": "Needs checking", untracked: "Untracked" };
const label = (state) => state.publication === "published" ? "Published" : "Needs approval";

// Entered before Writer opens any draft, folder or storage. Only fixture text goes into markup.
export const mountSampleWorkspace = () => {
  const { entries, articles } = sampleCenter();
  let selected = articles[0];
  let view = "health";
  const editors = new Map();
  document.title = "Sample help center · Minimus Folio";
  document.body.className = "sample-workspace";
  document.body.innerHTML = `
    <header><div><strong><img src="./assets/folio-mark-square.svg" width="32" height="32" alt="">Minimus Folio</strong>
      <nav aria-label="Sample workspace">
        <button data-view="writer">Writer</button>
        <button data-view="health">Documentation Health <span data-count></span></button>
        <button data-view="reader">View help center</button>
      </nav>
      <button data-reset>Reset sample</button>
    </div></header>
    <main>
      <small>Sample help center · Changes last until reload</small>
      <h1 tabindex="-1"></h1>
      <p data-summary></p>
      <div class="sample-grid">
        <aside aria-label="Sample guides"><h2>Articles</h2></aside>
        <section aria-label="Selected guide">
          <h2 data-title tabindex="-1"></h2>
          <div data-detail></div>
          <div data-writing hidden>
            <div class="sample-tools">
              <button data-command="toggleBold">Bold</button>
              <button data-command="toggleItalic">Italic</button>
              <button data-command="undo">Undo</button>
              <button data-command="redo">Redo</button>
              <button data-view="health">Review in Health →</button>
            </div>
            <div data-editors></div>
          </div>
        </section>
      </div>
      <a href="?">Exit sample and open Folio</a>
    </main>
    <dialog aria-labelledby="reset-title"><h2 id="reset-title">Reset all five guides?</h2>
      <p>This discards edits in the sample only.</p>
      <form method="dialog"><button value="cancel">Cancel</button> <button value="reset">Reset sample</button></form>
    </dialog>`;
  const find = (selector) => document.querySelector(selector);
  const queue = find("aside");
  const rows = new Map();
  for (const guide of articles) {
    const row = document.createElement("button");
    row.dataset.guide = guide.id;
    row.innerHTML = `<strong>${guide.title}</strong><span></span><small></small>`;
    queue.append(row);
    rows.set(guide, row);
  }

  const health = (guide) => {
    const active = editors.get(guide);
    const draft = active?.editor.getJSON() ?? sampleDocument(guide, guide.draftFact);
    // Compare against the editor's normalized initial document, including marks.
    const unchanged = active ? active.editor.state.doc.eq(active.readerDoc) : !guide.draftFact;
    return documentationHealth({
      id: guide.id, entries, draft: { document: draft }, published: { document: sampleDocument(guide) },
      draftRevision: unchanged ? "sample" : "edited", publishedRevision: "sample",
    });
  };
  const refresh = () => {
    let attention = 0;
    for (const [guide, row] of rows) {
      const state = health(guide);
      if (state.draft.accuracy !== "current" || state.publication !== "published") attention++;
      row.setAttribute("aria-pressed", String(guide === selected));
      row.querySelector("span").textContent = view === "reader" ? "Published" : label(state);
      const tag = row.querySelector("small");
      const copy = view === "reader" ? state.readers : state.draft;
      tag.dataset.accuracy = copy.accuracy;
      tag.textContent = accuracy[copy.accuracy];
    }
    find("[data-count]").textContent = String(attention);
  };

  // Retain one editor per opened guide so navigation preserves selections and undo history.
  const openEditor = () => {
    if (!editors.has(selected)) {
      const element = document.createElement("div");
      find("[data-editors]").append(element);
      const editor = createWriterEditor({
        element, assetById: new Map(), content: sampleDocument(selected, selected.draftFact), onUpdate: refresh,
      });
      editors.set(selected, { element, editor, readerDoc: editor.schema.nodeFromJSON(sampleDocument(selected)) });
    }
    for (const [guide, item] of editors) item.element.hidden = guide !== selected;
  };

  const render = () => {
    const state = health(selected);
    const writing = view === "writer";
    const reading = view === "reader";
    find("h1").textContent = writing ? "Writer" : reading ? "Published help center" : "Is my documentation up to date?";
    find("[data-summary]").textContent = writing ? "Edits stay in this sample. Switch guides without losing your draft."
      : reading ? "These are the original reader copies. Edits stay in Writer."
        : "Four of five guides have tracked facts. Select a guide to compare its draft with the reader copy.";
    for (const button of document.querySelectorAll("nav button")) {
      button.setAttribute("aria-current", button.dataset.view === view ? "page" : "false");
    }
    find("[data-title]").textContent = selected.title;
    find("[data-writing]").hidden = !writing;
    const detail = find("[data-detail]");
    detail.replaceChildren();
    if (writing) openEditor();
    else if (reading) {
      for (const block of sampleDocument(selected).content) {
        const node = document.createElement(block.type === "heading" ? "h3" : "p");
        node.textContent = block.content[0].text;
        detail.append(node);
      }
    } else {
      const fact = entries.find((entry) => entry.articles.includes(selected.id));
      detail.innerHTML = `<p>Draft · ${accuracy[state.draft.accuracy]} · ${label(state)}</p>
        <p>Reader copy · ${accuracy[state.readers.accuracy]}</p>
        <div class="sample-fact"><small>${fact ? "Tracked fact" : "Untracked"}</small>
          <p>${fact?.statement ?? "No facts are tracked for this guide."}</p></div>
        <h3>What readers see</h3><p>${selected.fact}</p>
        <button class="sample-primary" data-view="writer">Open in Writer →</button>`;
    }
    refresh();
  };

  document.body.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { guide, view: next, command } = button.dataset;
    if (command) {
      editors.get(selected).editor.chain().focus()[command]().run();
    } else if (button.hasAttribute("data-reset")) {
      find("dialog").showModal();
    } else if (guide || next) {
      if (guide) selected = articles.find((article) => article.id === guide);
      if (next) view = next;
      render();
      if (matchMedia("(max-width: 800px)").matches) {
        find("[data-title]").focus({ preventScroll: true });
        find("section").scrollIntoView();
      } else if (next) {
        find("h1").focus();
      }
    }
  });
  find("dialog").addEventListener("close", (event) => {
    if (event.target.returnValue !== "reset") return;
    event.target.returnValue = "";
    for (const { editor } of editors.values()) editor.destroy();
    editors.clear();
    find("[data-editors]").replaceChildren();
    selected = articles[0];
    view = "health";
    render();
  });
  render();
};
