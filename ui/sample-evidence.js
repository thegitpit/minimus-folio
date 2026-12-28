import { searchContent } from "../scripts/search-content.js";

// Keep each sentence inside its original block. Headings can raise a concern
// but cannot serve as the body evidence for an author's confirmation.
export const evidenceFor = (document) => {
  const { passages, headings } = searchContent(document);
  const sentences = passages.flatMap((passage) => passage.split(/(?<=[.!?])\s+/u));
  const body = new Set();
  const collect = (node) => {
    if (node.type === "paragraph") {
      for (const passage of searchContent(node).passages) {
        for (const sentence of passage.split(/(?<=[.!?])\s+/u)) body.add(sentence);
      }
    } else node.content?.forEach(collect);
  };
  collect(document);
  return { sentences, body, key: JSON.stringify([passages, headings, [...body]]) };
};

const numbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const numeral = new RegExp("\\b(" + numbers.join("|") + ")\\b", "gu");
const normalize = (text) => text.toLowerCase().replace(numeral, (word) => String(numbers.indexOf(word)));

// Only accept a complete, affirmative lifetime statement with the same
// subject and duration. Extra qualifiers, other verbs and ranges stay manual.
const lifetime = (text) => {
  const match = text.match(/^(?:an? |the )?([\p{L} ]+?) (?:lasts?|expires? after|stops? working after) (\d{1,6}) (minute|hour|day|week)s?\.$/u);
  if (!match) return;
  const [, subject, amount, unit] = match;
  const minutes = Number(amount) * { minute: 1, hour: 60, day: 1440, week: 10080 }[unit];
  return subject.replace(/s$/u, "") + "/" + minutes;
};

const duration = /\b(?:minutes?|hours?|days?|weeks?|fortnight|months?|years?)\b/u;
const openEnded = /\b(?:permanent(?:ly)?|indefinitely|forever|unlimited)\b/u;
const warning = /\d|\b(?:no|not|never|cannot|without)\b|n['’]t\b/u;
const validity = /\b(?:expires?|expiry|expiration|valid(?:ity)?|lasts?|working|ends?)\b/u;
const deadline = /\b(?:until|today|tomorrow|midnight|noon|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/u;
const pronoun = /^(?:it|they)\b/u;
const topics = (text) => text.match(/\p{L}+/gu)?.map((word) => word.replace(/s$/u, ""))
  .filter((word) => !/^(a|an|the|for|in|at|to|of|are|i|can|be|after|day|hour|minute|week|last|expire|stop|working)$/u.test(word)) ?? [];

// A number in a sentence about email length says nothing about when an
// invitation expires. Look for a competing duration or validity claim.
const lifetimeClaim = (text) => duration.test(text) || openEnded.test(text)
  || (validity.test(text) && (warning.test(text) || deadline.test(text)));

// A separate linked lifetime may explain a number in a different fact.
// Never exempt competing lifetimes just because both are tracked.
export const checkEvidence = ({ sentences, body }, statement, linkedLifetimes) => {
  const fact = normalize(statement);
  const target = lifetime(fact);
  const subject = new Set(topics(fact));
  const candidates = new Set();
  // A new explicit lifetime resets which subject "it" or "they" can refer to.
  // With no clear antecedent, keep a possible conflicting expiry for review.
  let otherLifetime = false;
  for (const sentence of sentences) {
    const text = normalize(sentence);
    const claim = lifetime(text);
    const related = topics(text).some((word) => subject.has(word));
    const refersBack = target && pronoun.test(text) && !otherLifetime;
    if (related) otherLifetime = false;
    else if (!pronoun.test(text) && claim) otherLifetime = true;
    if (sentence === statement) continue;
    if (target && claim === target) {
      if (body.has(sentence)) candidates.add(sentence);
      continue;
    }
    if (!related && !refersBack) continue;
    if (target) {
      if (!lifetimeClaim(text)) continue;
    } else {
      if (claim && linkedLifetimes.has(claim) && !lifetimeClaim(fact)) continue;
      if (!warning.test(text) && !lifetimeClaim(text)) continue;
    }
    return { conflict: sentence, candidates: [] };
  }
  return { candidates: [...candidates] };
};

export const linkedLifetimesFor = (entries) =>
  new Set(entries.map((entry) => lifetime(normalize(entry.statement))).filter(Boolean));
