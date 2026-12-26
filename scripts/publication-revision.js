// The publication revision is the hash publish already checks. The page and
// the publisher must build the same JSON. Each side supplies the hash.

import { canonicalJSONString } from "./canonical-json.js";
import { checkedDate, daysBetween, localDate, previewFigureSlot, revisionScreenshots } from "./screenshot-slot.js";

const APPROVED = /^[a-f0-9]{64}$/u;

// An approved picture that no capture has looked at for longer than this is listed in Review.
export const PICTURE_AGE_DAYS = 365;

export const SEARCH_DRAFT_STUB = "This search does not have a page yet.";

export const documentPlainText = (node) => {
  const walk = (value) => {
    if (!value || typeof value !== "object") return "";
    if (value.type === "text") return String(value.text || "");
    const parts = (value.content || []).map(walk).filter(Boolean);
    return parts.join(value.type === "paragraph" ? "" : " ");
  };
  return walk(node).replace(/\s+/gu, " ").trim();
};

export const relatedNames = (value) => {
  const list = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const seen = new Set();
  const names = [];
  for (const entry of list) {
    let text = String(entry ?? "").trim();
    if (text.length >= 2 && ((text.startsWith("\"") && text.endsWith("\"")) || (text.startsWith("'") && text.endsWith("'")))) {
      text = text.slice(1, -1).trim();
    }
    text = text.replace(/[?#].*$/u, "").replace(/\/+$/u, "").trim();
    if (!text || text.length > 240 || /[\u0000-\u001f\u007f]/u.test(text) || seen.has(text)) continue;
    seen.add(text);
    names.push(text);
  }
  return names;
};

export const publicationContent = ({ id, path, title, category, document, related, screenshots }) => {
  const content = { id, path, title, category, document };
  const names = relatedNames(related);
  if (names.length) content.related = names;
  if (Array.isArray(screenshots) && screenshots.length) content.screenshots = screenshots;
  return content;
};

export const publicationCanonicalJSON = (article) => canonicalJSONString(publicationContent(article));

export const sha256Hex = async (text) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const verifiedSet = (verifiedHashes) => (
  verifiedHashes instanceof Set ? verifiedHashes : new Set(verifiedHashes || [])
);

export const verifiedScreenshotRecords = (slots, articleId, verifiedHashes) => {
  const verified = verifiedSet(verifiedHashes);
  return revisionScreenshots(slots, articleId).map((record) => (
    verified.has(record.hash) ? record : { ...record, hash: "" }
  ));
};

export const reviewQueueReason = ({ inboxFile, releaseNotice }) => {
  const facts = releaseNotice?.facts;
  if (facts && typeof facts === "object" && !Array.isArray(facts)) {
    const ids = Object.keys(facts).sort();
    if (ids.length) return ids.join(", ");
  }
  const file = String(inboxFile || "").trim();
  if (file) return file;
  const updates = releaseNotice?.updates;
  if (updates && typeof updates === "object" && !Array.isArray(updates)) {
    const version = Object.keys(updates)[0];
    if (version) return `Release ${version}`;
  }
  const articles = releaseNotice?.articles;
  if (articles && typeof articles === "object" && !Array.isArray(articles) && Object.keys(articles).length) return "Release note";
  return "";
};

const IMAGE_HASH = /^[a-f0-9]{64}$/u;

export const reviewChangeLabel = ({ wordsChanged, pictureChanged, pictureMissing }) => {
  if (wordsChanged && pictureMissing) return "Words and picture missing";
  if (wordsChanged && pictureChanged) return "Words and picture";
  if (pictureMissing) return "Picture missing";
  if (pictureChanged) return "Picture";
  if (wordsChanged) return "Words";
  return "";
};

const blocksPublish = (article) => article?.profile === "support" && article?.confidence !== "validated";

const copyMap = (value) => (
  value && typeof value === "object" && !Array.isArray(value) ? { ...value } : {}
);

const releaseProposal = (releaseNotice) => {
  const updates = releaseNotice?.updates;
  if (!updates || typeof updates !== "object" || Array.isArray(updates) || !Object.keys(updates).length) return null;
  const proposal = { updates: { ...updates } };
  const facts = releaseNotice?.facts;
  if (facts && typeof facts === "object" && !Array.isArray(facts)) {
    const recorded = {};
    for (const [id, fact] of Object.entries(facts)) {
      const digest = fact?.version && updates[fact.version];
      if (digest) recorded[id] = digest;
    }
    if (Object.keys(recorded).length) proposal.facts = recorded;
  }
  return proposal;
};

export const dismissalProposal = ({
  inboxFile,
  inboxInput,
  releaseNotice,
  pictureOnly,
  pictureMarked,
  everApproved,
  screenshotDigest,
  revision,
}) => {
  const picture = screenshotDigest ? { screenshots: screenshotDigest } : null;
  // Release changes in approved words are not waiting, so a picture row leaves them out.
  if (pictureOnly && picture && everApproved) return picture;
  const release = releaseProposal(releaseNotice);
  const inbox = inboxFile && inboxInput ? { inbox: { [inboxFile]: inboxInput } } : null;
  const source = pictureOnly && picture ? picture : inbox;
  // Marking a missing picture also marks the release changes, so the picture stays on the row for when it is captured.
  const captured = release && pictureMarked && !everApproved ? picture : null;
  if (source || release) return { ...captured, ...source, ...release };
  return revision ? { revision } : null;
};

export const withDismissal = (current, proposal, restore = false) => {
  if (!proposal) return current && typeof current === "object" ? current : null;
  const next = {
    inbox: copyMap(current?.inbox),
    updates: copyMap(current?.updates),
    facts: copyMap(current?.facts),
  };
  let screenshots = typeof current?.screenshots === "string" ? current.screenshots : "";
  let revision = typeof current?.revision === "string" ? current.revision : "";
  let checked = typeof current?.checked === "string" ? current.checked : "";
  const apply = (bucket, patch) => {
    if (!patch) return;
    for (const [key, value] of Object.entries(patch)) {
      if (restore) delete bucket[key];
      else bucket[key] = value;
    }
  };
  apply(next.inbox, proposal.inbox);
  apply(next.updates, proposal.updates);
  apply(next.facts, proposal.facts);
  if (proposal.screenshots) {
    if (restore) {
      if (screenshots === proposal.screenshots) screenshots = "";
    } else {
      screenshots = proposal.screenshots;
    }
  }
  if (proposal.revision) {
    if (restore) {
      if (revision === proposal.revision) revision = "";
    } else {
      revision = proposal.revision;
    }
  }
  if (proposal.checked) {
    if (restore) {
      if (checked === proposal.checked) checked = "";
    } else {
      checked = proposal.checked;
    }
  }
  const dismissed = {};
  if (Object.keys(next.inbox).length) dismissed.inbox = next.inbox;
  if (Object.keys(next.updates).length) dismissed.updates = next.updates;
  if (Object.keys(next.facts).length) dismissed.facts = next.facts;
  if (screenshots) dismissed.screenshots = screenshots;
  if (revision) dismissed.revision = revision;
  if (checked) dismissed.checked = checked;
  return Object.keys(dismissed).length ? dismissed : null;
};

// Every release change needs a match: the same sentence marked in that release, or marked as a shared fact.
const updatesDismissed = (dismissed, updates) => {
  const shared = Object.entries(dismissed.facts || {}).map(([id, receipt]) => {
    const entries = receiptEntries(receipt);
    return (entries.find((entry) => entry.factId === id) || entries.find((entry) => !entry.factId))?.digest;
  });
  return Object.entries(updates).every(([version, receipt]) => {
    const marked = [...shared, ...receiptEntries(dismissed.updates?.[version]).map((entry) => entry.digest)];
    return receiptEntries(receipt).every((entry) => marked.includes(entry.digest));
  });
};

// A row stays hidden only while everything it is waiting on was marked.
export const proposalDismissed = (dismissed, proposal) => {
  if (!dismissed || !proposal || typeof dismissed !== "object") return false;
  const waiting = ["revision", "screenshots", "checked", "inbox", "updates"].filter((key) => proposal[key]);
  return waiting.length > 0 && waiting.every((key) => {
    if (key === "updates") return updatesDismissed(dismissed, proposal.updates);
    if (key === "inbox") return Object.entries(proposal.inbox).every(([file, input]) => dismissed.inbox?.[file] === input);
    return dismissed[key] === proposal[key];
  });
};

// A release receipt lists the digest of each change Folio wrote in an article, after its fact id when it has one.
// One string holds the list, so Review can compare a dismissed receipt with the current one.
export const receiptEntry = (factId, digest) => (factId ? `${factId}:${digest}` : digest);
export const receiptEntries = (receipt) => (
  (typeof receipt === "string" ? receipt.split(" ").filter(Boolean) : []).map((entry) => {
    const [digest, factId = ""] = entry.split(":").reverse();
    return { digest, factId };
  })
);

export const releaseChangeDismissed = (dismissed, { version, factId, changeDigest }) => {
  if (!dismissed || !changeDigest) return false;
  const lists = (receipt) => receiptEntries(receipt).some((entry) => entry.digest === changeDigest);
  if (lists(dismissed.updates?.[version])) return true;
  if (!factId) return false;
  const entry = receiptEntry(factId, changeDigest);
  return lists(dismissed.facts?.[factId])
    || Object.values(dismissed.updates || {}).some((receipt) => String(receipt).split(" ").includes(entry));
};

export const articleForReviewQueue = (article) => ({
  id: article.id,
  path: article.catalogRow?.path || article.path || "",
  title: article.title || article.id,
  category: String(article.catalogRow?.category || article.category || "").replace(/\s+/gu, " ").trim(),
  document: article.document && typeof article.document === "object"
    ? article.document
    : { type: "doc", content: [] },
  related: article.metadata?.related ?? article.related,
  publishable: article.publishable === true,
  searchGap: article.metadata?.search_gap ?? article.searchGap ?? null,
  approvedRevision: article.metadata?.approved_revision ?? article.approvedRevision ?? "",
  inboxFile: article.metadata?.inbox_source?.file || article.inboxFile || "",
  inboxInput: article.metadata?.inbox_source?.input || article.inboxInput || "",
  releaseNotice: article.metadata?.release_notice ?? article.releaseNotice,
  dismissed: article.metadata?.dismissed ?? article.dismissed ?? null,
  profile: article.metadata?.profile ?? article.profile,
  confidence: article.metadata?.confidence ?? article.confidence,
});

// The oldest date a capture checked one of the article's pictures, when it is past the age limit.
export const agedPictureDate = (articleSlots, today) => {
  const dates = articleSlots.map((slot) => checkedDate(slot?.checked)).filter(Boolean).sort();
  if (!dates.length) return "";
  const age = daysBetween(dates[0], today);
  return age !== null && age > PICTURE_AGE_DAYS ? dates[0] : "";
};

export const centerReviewQueue = async ({
  articles,
  slots,
  verifiedHashes,
  snapshots,
  hashHex = sha256Hex,
  today = localDate(),
} = {}) => {
  const rows = [];
  for (const source of articles || []) {
    const article = articleForReviewQueue(source);
    const searchQuery = typeof article.searchGap?.query === "string" ? article.searchGap.query : "";
    if (!article.publishable) {
      if (!searchQuery || blocksPublish(article)) continue;
      rows.push({
        id: article.id,
        title: article.title,
        status: "draft",
        reason: searchQuery,
        picture: null,
        dismissed: false,
        proposal: null,
      });
      continue;
    }
    if (blocksPublish(article)) continue;
    const screenshots = verifiedScreenshotRecords(slots, article.id, verifiedHashes);
    const currentJSON = publicationCanonicalJSON({ ...article, screenshots });
    const wordsJSON = publicationCanonicalJSON({ ...article, screenshots: [] });
    const current = await hashHex(currentJSON);
    const wordsOnly = await hashHex(wordsJSON);
    const approved = String(article.approvedRevision || "").trim().toLowerCase();
    const verified = verifiedSet(verifiedHashes);
    const verifiedProvided = verifiedHashes instanceof Set || Array.isArray(verifiedHashes);
    const articleSlots = (slots || []).filter((slot) => slot?.article === article.id);
    const pictureMissing = screenshots.some((shot) => !shot.hash) || articleSlots.some((slot) => {
      const hash = String(slot?.hash || "");
      if (!IMAGE_HASH.test(hash)) return true;
      return verifiedProvided && !verified.has(hash);
    });
    if (approved === current) {
      const oldest = agedPictureDate(articleSlots, today);
      if (oldest) {
        const proposal = { checked: oldest };
        rows.push({
          id: article.id,
          title: article.title,
          status: "aged",
          reason: `Not checked since ${oldest}`,
          picture: null,
          dismissed: proposalDismissed(article.dismissed, proposal),
          proposal,
        });
      }
      continue;
    }
    const prior = snapshots?.[article.id];
    const priorShots = prior ? (Array.isArray(prior.screenshots) ? prior.screenshots : []) : null;
    const priorWords = prior ? await hashHex(publicationCanonicalJSON({
      id: prior.id || article.id,
      path: prior.path || article.path,
      title: prior.title ?? article.title,
      category: prior.category ?? article.category,
      document: prior.document || article.document,
      related: prior.related,
      screenshots: [],
    })) : "";
    const pictureOnly = APPROVED.test(approved) && approved === wordsOnly && wordsOnly !== current;
    const wordsChanged = prior
      ? priorWords !== wordsOnly
      : Boolean(APPROVED.test(approved) && !pictureOnly && approved !== wordsOnly);
    const pictureChanged = pictureMissing || (priorShots
      ? canonicalJSONString(priorShots) !== canonicalJSONString(screenshots)
      : pictureOnly);
    const change = reviewChangeLabel({ wordsChanged, pictureChanged, pictureMissing });
    const sourceReason = reviewQueueReason({
      inboxFile: article.inboxFile,
      releaseNotice: article.releaseNotice,
    });
    const reason = change && sourceReason && change.startsWith("Words") ? `${change} · ${sourceReason}` : (change || sourceReason);
    const beforeFigure = priorShots ? previewFigureSlot(priorShots.map((shot) => ({ ...shot, article: article.id })), article.id) : null;
    const afterFigure = previewFigureSlot(articleSlots, article.id);
    const screenshotDigest = screenshots.length ? await hashHex(canonicalJSONString(screenshots)) : "";
    const proposal = dismissalProposal({
      inboxFile: article.inboxFile,
      inboxInput: article.inboxInput,
      releaseNotice: article.releaseNotice,
      pictureOnly: pictureChanged && !wordsChanged,
      pictureMarked: Boolean(article.dismissed?.screenshots),
      everApproved: APPROVED.test(approved),
      screenshotDigest,
      revision: current,
    });
    rows.push({
      id: article.id,
      title: article.title,
      status: APPROVED.test(approved) ? "stale" : "missing",
      reason,
      picture: pictureChanged ? {
        beforeAlt: beforeFigure?.alt || "",
        afterAlt: afterFigure?.alt || "",
        missing: pictureMissing,
        hash: afterFigure?.hash || "",
      } : null,
      dismissed: proposalDismissed(article.dismissed, proposal),
      proposal,
    });
  }
  return rows;
};
