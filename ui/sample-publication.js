import { publicationCanonicalJSON } from "../scripts/publication-revision.js";
import { sampleDocument } from "./sample-center.js";

const article = ({ id, title }, document) => ({
  id, title, path: "/" + id, category: "Getting started", document,
});

// Each publication replaces one map atomically. No editor, review record or
// center folder is written. The previous map is retained for a single rollback.
export const createSamplePublication = ({ articles, draftFor, health }) => {
  const original = new Map(articles.map((guide) => [guide, sampleDocument(guide)]));
  let readers = original;
  let previous = null;
  let generation = 0;
  const readerFor = (guide) => readers.get(guide);

  const plan = () => {
    const changes = [];
    for (const guide of articles) {
      const state = health(guide);
      if (state.publication !== "ready-to-publish" || state.draft.accuracy !== "current" || state.later) continue;
      const draft = structuredClone(draftFor(guide));
      changes.push({ guide, draft, revision: state.revision, before: readerFor(guide) });
    }
    return { generation, changes };
  };
  const publish = (proposal) => {
    const fresh = plan();
    if (!fresh.changes.length || fresh.generation !== proposal.generation ||
        fresh.changes.length !== proposal.changes.length) return false;
    // Validate the entire batch again, including the exact text and marks.
    for (const [index, { guide, draft, revision }] of fresh.changes.entries()) {
      const reviewed = proposal.changes[index];
      if (reviewed.guide !== guide || reviewed.revision !== revision ||
          publicationCanonicalJSON(article(guide, draft)) !== publicationCanonicalJSON(article(guide, reviewed.draft))) return false;
    }
    const next = new Map(readers);
    for (const { guide, draft } of fresh.changes) next.set(guide, draft);
    previous = readers;
    readers = next;
    generation++;
    return true;
  };
  const changed = () => previous ? articles.filter((guide) => readerFor(guide) !== previous.get(guide)) : [];
  const rollback = (version) => {
    if (!previous || version !== generation) return false;
    readers = previous;
    previous = null;
    generation++;
    return true;
  };
  return {
    plan, publish, rollback, changed, readerFor,
    previousFor: (guide) => previous?.get(guide),
    version: () => generation,
    reset() { readers = original; previous = null; generation++; },
  };
};

// Export the reader set only. The regular CLI can build this sample without
// giving a simulated decision the authority of a real approved_revision.
export const readerFiles = (articles, readerFor) => {
  const catalog = { version: 1, title: "Sample help center", articles: [] };
  const files = articles.map((guide) => {
    const { id, title, path, category, document } = article(guide, readerFor(guide));
    catalog.articles.push({ id, path, category });
    const review = {
      schema_version: "minimus-folio-local-review.v1",
      article: { local_document_id: id, entry_mode: "scratch", title },
      document: { format: "tiptap-json", value: document },
      publishable: true,
    };
    return { name: "sample-readers/articles/" + id + ".json", bytes: JSON.stringify(review) };
  });
  files.push({ name: "sample-readers/catalog.json", bytes: JSON.stringify(catalog) });
  return files;
};
