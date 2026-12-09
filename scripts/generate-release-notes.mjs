import { createHash } from "node:crypto";
import { lstat, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { safeLinkDestination } from "../article-package.js";
import { compileArticleMarkdown, IMPORTED_DRAFT_MAX_BYTES } from "../draft-portability.js";
import { replaceCenterInput } from "./publish-center.mjs";

const VERSION = /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/u;
const RECEIPT = /^<!-- minimus-folio-release-notes\.v1 version=([0-9A-Za-z.+-]+) sha256=([a-f0-9]{64}) -->\n/u;
const digest = (text) => createHash("sha256").update(text).digest("hex");

const plainText = (value, field) => {
  const text = typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "";
  if (!text || /[\u0000-\u001f\u007f]/u.test(text)) throw new Error(`Supply plain text for ${field}.`);
  return text;
};

const readSource = async (path) => {
  const info = await stat(path);
  if (!info.isFile() || info.size > IMPORTED_DRAFT_MAX_BYTES) {
    throw new Error("Use a release notes JSON file smaller than 2 MB.");
  }
  const raw = await readFile(path, "utf8");
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error("The release notes source is not valid JSON.", { cause: error });
  }
};

const readExisting = async (path) => {
  try {
    if (!(await lstat(path)).isFile()) throw new Error(`Expected a regular Markdown file at ${path}.`);
    return await readFile(path, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return null;
  }
};

const paragraph = (text, marks) => ({
  type: "paragraph",
  content: [{ type: "text", text, ...(marks ? { marks } : {}) }],
});
const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const list = (paragraphs) => ({
  type: "bulletList",
  content: paragraphs.map((item) => ({ type: "listItem", content: [item] })),
});

const releaseMarkdown = (source) => {
  const inputVersion = plainText(source?.version, "version");
  const match = VERSION.exec(inputVersion);
  if (!match || inputVersion.length > 200 || match[2]?.split(".").some((part) => /^0\d+$/u.test(part))) {
    throw new Error("Use a semantic version such as 1.2.3 or 1.2.3-rc.1.");
  }
  const version = inputVersion.replace(/^v/u, "");
  const summary = plainText(source.summary, "summary");
  if (!Array.isArray(source.changes) || !source.changes.length) {
    throw new Error("Supply at least one change in the changes array.");
  }
  const changes = source.changes.map((change, index) => paragraph(plainText(change, `changes[${index}]`)));
  const guides = source.relatedLinks ?? [];
  if (!Array.isArray(guides)) throw new Error("Supply relatedLinks as an array of title and href pairs.");
  const links = guides.map((guide, index) => {
    const title = plainText(guide?.title, `relatedLinks[${index}].title`);
    const href = typeof guide?.href === "string" ? guide.href.trim() : "";
    if (!safeLinkDestination(href) || /[<>"\\]/u.test(href)) {
      throw new Error(`Use a valid link for relatedLinks[${index}].href.`);
    }
    return paragraph(title, [{ type: "link", attrs: { href } }]);
  });
  const content = [paragraph(summary), heading("What changed"), list(changes)];
  if (links.length) content.push(heading("Related guides"), list(links));
  const title = `Minimus Folio ${version} release notes`;
  const body = compileArticleMarkdown({ title, document: { type: "doc", content } });
  const filenameVersion = match[2] || match[3] ? `${match[1]}-${digest(version).slice(0, 16)}` : match[1];
  return { version, file: `folio-release-${filenameVersion}.md`, body };
};

export const generateReleaseNotes = async ({ inbox, source }) => {
  const { version, file, body } = releaseMarkdown(await readSource(source));
  const path = join(inbox, file);
  const contents = `<!-- minimus-folio-release-notes.v1 version=${version} sha256=${digest(body)} -->\n${body}`;
  if (Buffer.byteLength(contents) > IMPORTED_DRAFT_MAX_BYTES) {
    throw new Error("The generated Markdown exceeds Folio's 2 MB import limit.");
  }
  const previous = await readExisting(path);
  if (previous === contents) return { version, file, path, action: "unchanged" };
  if (previous !== null) {
    const receipt = RECEIPT.exec(previous);
    if (!receipt || receipt[1] !== version || receipt[2] !== digest(previous.slice(receipt[0].length))) {
      throw new Error(`The inbox file ${file} contains authored edits or has a different owner. Keep a copy and reconcile it before regenerating.`);
    }
  }
  await replaceCenterInput(path, contents, previous);
  return { version, file, path, action: previous === null ? "created" : "updated" };
};
