import { checkEvidence, evidenceFor, linkedLifetimesFor } from "./sample-evidence.js";
import { documentationHealth } from "../scripts/documentation-health.js";
import { sampleDocument } from "./sample-center.js";

export const publicationLabel = {
  published: "Published",
  draft: "Draft",
  "needs-approval": "Needs approval",
  "ready-to-publish": "Ready to publish",
};

// A new revision is issued on every edit (including undo) and every change to
// the facts checked for this guide. Opening an editor never counts as an edit.
export const createSampleReview = (entries) => {
  const records = new Map();
  const history = [];
  const decisions = new WeakMap();
  const record = (guide, decision) => {
    const at = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
    history.unshift({ at, title: guide.title, decision });
    return at;
  };
  const invalidate = (guide, reason) => {
    const previous = records.get(guide);
    if (previous?.approved || previous?.confirmed.size || previous?.later) record(guide, "Review cleared · " + reason);
    const next = { revision: (previous?.revision ?? 0) + 1, confirmed: new Map(), later: false };
    records.set(guide, next);
    return next;
  };
  const get = (guide) => {
    const facts = JSON.stringify(entries.filter((entry) => entry.articles.includes(guide.id))
      .map(({ id, kind, statement, replaces }) => [id, kind, statement, replaces]));
    let item = records.get(guide);
    if (!item || (item.facts !== undefined && item.facts !== facts)) item = invalidate(guide, "linked facts changed");
    item.facts = facts;
    return item;
  };

  const inspect = (guide, document, unchanged, reader = sampleDocument(guide)) => {
    const draft = evidenceFor(document);
    let item = get(guide);
    if (item.key !== undefined && item.key !== draft.key) {
      invalidate(guide, "draft changed");
      item = get(guide);
    }
    item.key = draft.key;
    const state = documentationHealth({
      id: guide.id, entries, draft: { document }, published: { document: reader },
      draftRevision: unchanged ? "sample" : item.revision, publishedRevision: "sample",
      approvedRevision: item.approved,
    });
    const readers = evidenceFor(reader);
    const linkedLifetimes = linkedLifetimesFor(entries.filter((entry) => entry.articles.includes(guide.id)));
    for (const [copy, source] of [[state.draft, draft], [state.readers, readers]]) {
      for (const finding of copy.findings) {
        if (finding.earlier) continue;
        const entry = entries.find((row) => row.id === finding.factId);
        const { candidates, conflict } = checkEvidence(source, entry.statement, linkedLifetimes);
        if (conflict || !source.body.has(entry.statement)) finding.status = "stale";
        if (conflict) finding.conflict = conflict;
        if (finding.status === "current") continue;
        // Confirming one sentence must never clear a different unresolved near match.
        finding.candidates = finding.similar && !candidates.includes(finding.similar) ? [] : candidates;
        const confirmation = item.confirmed.get(finding.factId);
        if (!confirmation || !finding.candidates.includes(confirmation.text)) continue;
        if (copy === state.readers && (!unchanged || readers.key !== draft.key)) continue;
        finding.status = "current";
        finding.confirmation = confirmation;
        delete finding.similar;
      }
      if (copy.findings.length && copy.accuracy !== "outdated") {
        copy.accuracy = copy.findings.every((finding) => finding.status === "current") ? "current" : "needs-checking";
      }
    }
    if (!unchanged && state.draft.accuracy !== "current") state.publication = "draft";
    const reviewable = state.publication === "needs-approval";
    if (state.publication === "published" && state.draft.accuracy === "current") item.later = false;
    const result = { ...state, reviewable, revision: item.revision, approvedAt: unchanged ? undefined : item.approvedAt, reader, later: item.later };
    // Keep eligibility private and bind it to this exact record, even across resets.
    const choices = new Map(state.draft.findings.map((finding) =>
      [finding.factId, new Set(finding.candidates)]));
    decisions.set(result, { item, choices, reviewable });
    return result;
  };

  const decide = (guide, state, decision, evidence) => {
    const item = get(guide);
    const snapshot = decisions.get(state);
    if (snapshot?.item !== item) return false;
    if (decision === "approve") {
      if (!snapshot.reviewable || item.approved) return false;
      item.approved = item.revision;
      item.approvedAt = record(guide, "Approved revision " + item.revision);
    } else if (decision === "withdraw") {
      if (!item.approved) return false;
      delete item.approved;
      delete item.approvedAt;
      record(guide, "Approval withdrawn");
    } else if (decision === "confirm") {
      if (!snapshot.choices.get(evidence?.id)?.has(evidence.text) || item.confirmed.has(evidence.id)) return false;
      const at = record(guide, "Confirmed equivalent wording · " + evidence.text);
      item.confirmed.set(evidence.id, { text: evidence.text, at });
    } else if (decision === "later") {
      if (!item.later) record(guide, "Saved for later");
    } else return false;
    item.later = decision === "later";
    return true;
  };

  return {
    inspect, decide, history, record,
    edited: (guide) => invalidate(guide, "draft changed"),
    reset() { records.clear(); history.length = 0; },
  };
};
