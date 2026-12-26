// What went out of date while nobody was looking: facts the pages contradict, and pictures nobody has checked for long.

import { basename } from "node:path";
import { agedPictureDate, proposalDismissed } from "./publication-revision.js";
import { publicationRevision } from "./publish-center.mjs";

// Approved articles with a picture past the age limit. Writer lists the same ones. An article with a change waiting is
// left out, because a person looks at it anyway.
export const findAgedPictures = (articles, today) => articles.flatMap((article) => {
  if (!article.publishable || article.approvedRevision !== publicationRevision(article)) return [];
  const checked = agedPictureDate(article.screenshotSlots, today);
  return checked && !proposalDismissed(article.dismissed, { checked }) ? [{ id: article.id, checked }] : [];
});

// The facts readers do not see yet, one entry for each article. `status` is the one furthest from done.
export const summarizeFacts = ({ status, entries }, source) => ({
  source: basename(source),
  status,
  behind: entries.flatMap(({ id: fact, statement, articles }) => articles.filter((article) => article.status !== "current")
    .map(({ id, ...found }) => ({ id, fact, statement, ...found }))),
});

const describeFact = ({ id, statement, reason, earlier, similar }) => {
  if (earlier) return `${id}: Readers see "${earlier}" The fact list says "${statement}"`;
  if (similar) return `${id}: Readers see "${similar}" The fact list says "${statement}" If both are true, add the first one to the list.`;
  return `${id}: ${reason} The fact list says "${statement}"`;
};

// One line for each thing a person has to put right. A fix that only waits for approval is listed with the approvals.
export const describeChecks = ({ facts, pictures } = {}) => [
  ...(facts?.error ? [`${facts.source}: ${facts.error}`] : []),
  ...(facts?.behind || []).filter(({ status }) => status === "outdated").map(describeFact),
  ...(pictures || []).map(({ id, checked }) => (
    `${id}: A picture has not been checked since ${checked}. Capture it again, or choose Not relevant in Writer.`
  )),
];
