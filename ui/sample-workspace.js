import { createWriterHealth, installHighlights } from "./sample-writer-health.js";
import { createWriterEditor } from "../writer-engine.js";
import { createSampleReview, publicationLabel } from "./sample-review.js";
import { createReviewControls } from "./sample-review-controls.js";
import { createSamplePublication } from "./sample-publication.js";
import { createReader } from "./sample-reader.js";
import { sampleCenter, sampleDocument } from "./sample-center.js";
import { accuracy, createDashboard } from "./sample-dashboard.js";

// Entered before Writer opens any draft, folder or storage. Only fixture text goes into markup.
export const mountSampleWorkspace = () => {
  const { entries, articles } = sampleCenter();
  let selected = articles[0];
  let view = "health";
  const editors = new Map();
  const review = createSampleReview(entries);
  document.title = "Sample help center · Minimus Folio";
  document.body.className = "sample-workspace";
  document.body.innerHTML = `
    <a class="sample-skip" href="#workspace">Skip to workspace</a>
    <header><div><strong><img src="./assets/folio-mark-square.svg" width="32" height="32" alt="">Minimus Folio</strong>
      <nav aria-label="Sample workspace">
        <button data-view="writer">Writer</button>
        <button data-view="health">Documentation Health <span data-count></span></button>
        <button data-view="reader">View help center</button>
      </nav>
      <button data-reset>Reset sample</button>
    </div></header>
    <main id="workspace" tabindex="-1">
      <div class="sample-intro">
        <div><small>Sample help center</small> <span>Reloading clears changes.</span></div>
        <button data-start aria-haspopup="dialog">Quick start</button>
      </div>
      <h1 tabindex="-1"></h1>
      <p data-summary></p>
      <div data-dashboard>
        <div class="sample-priority">
          <div><h2 data-impact></h2><p data-breakdown></p></div>
          <button data-review>Review outdated guides →</button>
          <button class="sample-primary" data-publish hidden>Review publication</button>
        </div>
        <div class="sample-tabs" role="group" aria-label="Articles and review status">
          <button data-filter="all">Articles <strong></strong></button>
          <button data-filter="facts">Tracked facts <strong></strong></button>
          <button data-filter="approval">Needs approval <strong></strong></button>
          <button data-filter="ready">Ready to publish <strong></strong></button>
          <button data-filter="later">Saved for later <strong></strong></button>
          <button data-history>History</button>
        </div>
        <div class="sample-coverage"><strong>Draft accuracy</strong><span data-coverage></span></div>
        <div class="sample-filters" role="group" aria-label="Filter draft accuracy">
          ${Object.entries(accuracy).map(([key, text]) =>
            `<button data-filter="${key}"><span>${text}</span><strong></strong></button>`).join("")}
        </div>
        <div data-review-summary tabindex="-1"></div>
        <div role="status" tabindex="-1" data-notice></div>
      </div>
      <div data-reader-tools hidden>
        <div class="sample-tools">
          <button data-rollback hidden>Undo last publication</button>
          <button data-download>Download reader copies (.zip)</button>
          <span>Five sample guides for Folio’s local publisher. Drafts and review history stay here.</span>
        </div>
        <div role="status" data-reader-notice tabindex="-1"></div>
      </div>
      <div data-facts hidden></div>
      <div class="sample-grid">
        <aside aria-label="Sample guides"><h2>Articles</h2></aside>
        <section aria-label="Selected guide">
          <button data-back>← Back to articles</button>
          <h2 data-title tabindex="-1"></h2>
          <div data-detail></div>
          <div data-writing hidden>
            <div class="sample-tools">
              <button data-command="toggleBold">Bold</button>
              <button data-command="toggleItalic">Italic</button>
              <button data-command="undo">Undo</button>
              <button data-command="redo">Redo</button>
              <button data-track>Track this fact</button>
              <button data-panel-toggle aria-controls="writer-health" aria-expanded="true">Health</button>
            </div>
            <div role="status" tabindex="-1" data-writer-message></div>
            <div data-editors></div>
          </div>
        </section>
        <div class="sample-health-column" hidden>
          <div id="writer-health" tabindex="-1" data-writer-health role="region" aria-label="Article health">
            <h2>Article health</h2>
            <div data-results></div>
            <details data-checks><summary>Writing &amp; links</summary><div></div></details>
            <button data-resume>Return to draft</button>
            <button data-view="health">Review in Health →</button>
          </div>
        </div>
      </div>
      <a href="?">Exit sample and open Folio</a>
    </main>
    <dialog aria-labelledby="reset-title"><h2 id="reset-title">Reset all five guides?</h2>
      <p>This discards edits in the sample only.</p>
      <form method="dialog"><button value="cancel">Cancel</button> <button value="reset">Reset sample</button></form>
    </dialog>
    <dialog data-fact-dialog aria-labelledby="fact-heading">
      <form>
        <h2 id="fact-heading" data-fact-heading></h2>
        <p>Changing a fact rechecks linked guides. It leaves drafts and reader copies untouched.</p>
        <label>Fact name<input name="title" required maxlength="70"></label>
        <label>Kind<select name="kind"><option value="limit">Limit</option>
          <option value="step">Step</option><option value="default">Default</option></select></label>
        <label>Current wording<textarea name="statement" required minlength="20" maxlength="400" rows="3"
          aria-describedby="fact-help"></textarea></label>
        <p id="fact-help">Use a complete sentence of 20 to 400 characters ending in punctuation.</p>
        <fieldset><legend>Linked guides</legend><div data-links></div></fieldset>
        <p role="alert" data-error></p>
        <button type="button" data-cancel-fact>Cancel</button>
        <button type="submit" class="sample-primary">Save and recheck</button>
      </form>
    </dialog>
    <dialog data-stop-dialog aria-labelledby="stop-title">
      <h2 id="stop-title">Stop tracking this fact?</h2>
      <p data-stop-message></p>
      <form method="dialog"><button>Cancel</button><button type="button" data-stop>Stop tracking</button></form>
    </dialog>
    <dialog data-publication-dialog aria-labelledby="publication-title"></dialog>
    <dialog data-decision aria-labelledby="decision-heading"></dialog>
    <dialog data-intro aria-labelledby="intro-title">
      <h2 id="intro-title">Try your first review</h2>
      <p>In a fresh sample, readers have 14 days to restore a project. The new limit is 30 days.</p>
      <ol>
        <li><strong>Check the draft.</strong> Open Restore a project and compare the highlighted numbers.</li>
        <li><strong>Approve the change.</strong> Choose Review changes, then Approve and finish.</li>
        <li><strong>Check the reader copy.</strong> Choose Review publication, then Publish sample. Use Compare previous to see both versions.</li>
      </ol>
      <p>This stays in your tab. Reset sample starts over with all five original guides.</p>
      <form method="dialog"><button>Close</button>
        <button type="button" class="sample-primary" data-example>Open Restore a project</button>
      </form>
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

  const draftFor = (guide) => editors.get(guide)?.editor.getJSON() ?? sampleDocument(guide, guide.draftFact);
  const health = (guide) => {
    const active = editors.get(guide);
    const draft = draftFor(guide);
    const reader = publication.readerFor(guide);
    const unchanged = active ? active.editor.state.doc.eq(active.editor.schema.nodeFromJSON(reader))
      : JSON.stringify(draft) === JSON.stringify(reader);
    return review.inspect(guide, draft, unchanged, reader);
  };
  const publication = createSamplePublication({ articles, draftFor, health });
  const refresh = () => {
    const showReaders = view === "reader" || (view === "health" && dashboard.reviewingReaders());
    let attention = 0;
    for (const [guide, row] of rows) {
      const state = health(guide);
      if (state.draft.accuracy !== "current" || state.publication !== "published") attention++;
      row.setAttribute("aria-pressed", String(guide === selected));
      const stage = publicationLabel[state.publication];
      row.querySelector("span").textContent = (showReaders && state.publication !== "published"
        ? "Writer · " + stage : stage) + (state.later ? " · Later" : "");
      const tag = row.querySelector("small");
      const copy = showReaders ? state.readers : state.draft;
      tag.dataset.accuracy = copy.accuracy;
      tag.textContent = (showReaders ? "Reader · " : "") + accuracy[copy.accuracy];
    }
    find("[data-count]").textContent = String(attention);
    if (view === "writer") writerHealth.update();
  };

  // Retain one editor per opened guide so navigation preserves selections and undo history.
  const openEditor = () => {
    if (!editors.has(selected)) {
      const element = document.createElement("div");
      find("[data-editors]").append(element);
      const guide = selected;
      const editor = createWriterEditor({
        element, assetById: new Map(), content: sampleDocument(guide, guide.draftFact),
        onUpdate: () => {
          review.edited(guide);
          refresh();
        },
      });
      installHighlights(editor);
      editors.set(selected, { element, editor });
    }
    for (const [guide, item] of editors) item.element.hidden = guide !== selected;
  };

  const render = () => {
    dashboard.update(view === "health", selected, rows);
    const state = health(selected);
    const writing = view === "writer";
    const reading = view === "reader";
    reader.update(reading);
    find("h1").textContent = writing ? "Writer" : reading ? "Published help center" : "Is my documentation up to date?";
    find("[data-summary]").hidden = !writing && !reading;
    if (writing || reading) find("[data-summary]").textContent = writing ? "Edits stay in this sample. Switch guides without losing your draft."
      : "Published in this sample only. Compare a guide with its draft or the previous publication.";
    for (const button of document.querySelectorAll("nav button")) {
      button.setAttribute("aria-current", button.dataset.view === view ? "page" : "false");
    }
    find("[data-title]").textContent = selected.title;
    find("[data-writing]").hidden = !writing;
    find(".sample-health-column").hidden = !writing;
    const detail = find("[data-detail]");
    detail.replaceChildren();
    if (writing) openEditor();
    else if (reading) {
      reader.render(detail, selected, state, editors.get(selected)?.editor.schema);
    } else if (find("[data-facts]").hidden) {
      dashboard.details(detail, selected, state);
    }
    refresh();
  };
  const controls = createReviewControls({
    articles, entries, health, review, draftFor,
    navigate(guide, destination = view) {
      selected = guide;
      if (destination !== view && view === "health") dashboard.leave();
      view = destination;
      render();
      find("[data-title]").focus();
    },
  });
  const dashboard = createDashboard({
    controls,
    articles, entries, health, render, draftFor, selectGuide: (guide) => { selected = guide; },
  });

  const writerHealth = createWriterHealth({
    articles, entries, dashboard, health, controls,
    current: () => ({ guide: selected, editor: editors.get(selected).editor }),
  });

  const reader = createReader({
    articles, publication, review, draftFor,
    navigate(guide) {
      controls.clear();
      dashboard.leave();
      view = "reader";
      selected = guide;
      render();
    },
  });

  const intro = find("[data-intro]");
  find("[data-start]").onclick = () => intro.showModal();
  find("[data-example]").onclick = () => {
    intro.close();
    view = "health";
    controls.clear();
    dashboard.openGuide(articles.find((guide) => guide.id === "restore"));
  };
  find("[data-back]").onclick = () => rows.get(selected).focus();
  find("[data-resume]").onclick = () => editors.get(selected).editor.view.focus();

  document.body.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { view: next, command } = button.dataset;
    const guide = button.dataset.guide || button.dataset.related;
    if (command) {
      editors.get(selected).editor.chain().focus()[command]().run();
    } else if (button.hasAttribute("data-reset")) {
      find("dialog").showModal();
    } else if (guide || next) {
      if (guide) selected = articles.find((article) => article.id === guide);
      controls.select(selected);
      if (next) {
        if (view === "health" && next !== view) dashboard.leave();
        view = next;
      }
      render();
      const narrow = matchMedia("(max-width: 800px)").matches;
      if (guide || (narrow && next !== "health")) {
        find("[data-title]").focus({ preventScroll: true });
        find("[data-title]").scrollIntoView({ block: narrow ? "start" : "nearest" });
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
    publication.reset();
    review.reset();
    controls.clear();
    writerHealth.reset();
    dashboard.reset();
    entries.splice(0, entries.length, ...sampleCenter().entries);
    find("[data-editors]").replaceChildren();
    selected = articles[0];
    view = "health";
    render();
    find("h1").focus();
  });
  render();
};
