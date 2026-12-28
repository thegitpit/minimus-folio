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
  const record = (guide, decision) => {
    const at = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
    history.unshift({ at, title: guide.title, decision });
    return at;
  };
  const invalidate = (guide, reason) => {
    const previous = records.get(guide);
    if (previous?.approved || previous?.confirmed.size) record(guide, "Review cleared · " + reason);
    const next = { revision: (previous?.revision ?? 0) + 1, confirmed: new Map(), later: previous?.later };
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
    const item = get(guide);
    const state = documentationHealth({
      id: guide.id, entries, draft: { document }, published: { document: reader },
      draftRevision: unchanged ? "sample" : item.revision, publishedRevision: "sample",
      approvedRevision: item.approved,
    });
    // A human decision applies to the reader copy only if it is this exact text.
    for (const copy of unchanged ? [state.draft, state.readers] : [state.draft]) {
      for (const finding of copy.findings) {
        const confirmation = item.confirmed.get(finding.factId);
        if (!confirmation || finding.earlier) continue;
        finding.status = "current";
        finding.confirmation = confirmation;
        delete finding.similar;
      }
      if (copy.findings.length && copy.findings.every((finding) => finding.status === "current")) copy.accuracy = "current";
    }
    if (state.publication === "needs-approval" && state.draft.accuracy !== "current") state.publication = "draft";
    const reviewable = state.publication === "needs-approval";
    if (state.publication === "published" && state.draft.accuracy === "current") item.later = false;
    return { ...state, reviewable, revision: item.revision, approvedAt: unchanged ? undefined : item.approvedAt, reader, later: item.later };
  };

  const decide = (guide, state, decision, evidence) => {
    const item = get(guide);
    if (item.revision !== state.revision) return false;
    if (decision === "approve") {
      if (!state.reviewable || item.approved) return false;
      item.approved = state.revision;
      item.approvedAt = record(guide, "Approved revision " + item.revision);
    } else if (decision === "withdraw") {
      if (!item.approved) return false;
      delete item.approved;
      delete item.approvedAt;
      record(guide, "Approval withdrawn");
    } else if (decision === "confirm") {
      const finding = state.draft.findings.find((row) => row.factId === evidence.id);
      if (!finding || finding.earlier || finding.status === "current" || !evidence.text) return false;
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
