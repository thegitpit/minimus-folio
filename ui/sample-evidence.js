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
  const match = normalize(text).match(/^(?:an? |the )?([\p{L} ]+?) (?:lasts?|expires? after|stops? working after) (\d{1,6}) (minute|hour|day|week)s?\.$/u);
  if (!match) return;
  const [, subject, amount, unit] = match;
  const minutes = Number(amount) * { minute: 1, hour: 60, day: 1440, week: 10080 }[unit];
  return subject.replace(/s$/u, "") + "/" + minutes;
};

const warning = /\d|\b(no|not|never|cannot|without|unlimited|permanent|indefinitely|forever|fortnight|minutes?|hours?|days?|weeks?|months?|years?)\b|n['’]t\b/u;
const topics = (text) => normalize(text).match(/\p{L}+/gu)?.map((word) => word.replace(/s$/u, ""))
  .filter((word) => !/^(a|an|the|for|in|at|to|of|are|i|can|be|after|day|hour|minute|week|last|expire|stop|working)$/u.test(word)) ?? [];

// A related limit or negation is a reason to ask for an edit, never a
// suggestion to rewrite the passage automatically.
export const checkEvidence = ({ sentences, body }, statement) => {
  const target = lifetime(statement);
  const subject = new Set(topics(statement));
  const candidates = new Set();
  for (const sentence of sentences) {
    if (sentence === statement) continue;
    if (target && lifetime(sentence) === target) {
      if (body.has(sentence)) candidates.add(sentence);
      continue;
    }
    const text = normalize(sentence);
    const refersBack = target && /^(it|they)\b/u.test(text) && /\b(expire|expires|last|lasts|working)\b/u.test(text);
    if (warning.test(text) && (refersBack || topics(text).some((word) => subject.has(word)))) {
      return { conflict: sentence, candidates: [] };
    }
  }
  return { candidates: [...candidates] };
};
