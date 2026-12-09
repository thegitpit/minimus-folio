import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { compileArticleMarkdown } from "../draft-portability.js";
import { canonicalJSONString } from "./canonical-json.js";

const definitions = new URL("../section-editor/pattern-definitions.js", import.meta.url);
export const patternReferenceSource = fileURLToPath(definitions);
export const patternReferenceFile = "section-pattern-reference.md";
export const patternReferenceRule = "folio-section-pattern-reference.v1";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const receipt = /^<!-- folio-section-pattern-reference\.v1 sha256=([a-f0-9]{64}) -->\n/u;

export const ownsPatternReference = (contents) => {
  const match = receipt.exec(contents);
  return Boolean(match && digest(contents.slice(match[0].length)) === match[1]);
};

export const renderPatternReference = async () => {
  const source = await readFile(definitions);
  const versioned = new URL(definitions);
  versioned.searchParams.set("revision", digest(source));
  const { WRITER_SECTION_GALLERY_DEFINITIONS } = await import(versioned.href);
  if (!(await readFile(definitions)).equals(source)) {
    throw new Error("Section pattern definitions changed during generation. Run Folio again.");
  }
  const patterns = WRITER_SECTION_GALLERY_DEFINITIONS.map(({ type, galleryLabel, label, description }) => ({
    type, name: galleryLabel || label, description,
  }));
  const content = [
    { type: "paragraph", content: [{ type: "text", text: "Use this reference to choose a reusable section in Minimus Folio." }] },
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Section patterns" }] },
    {
      type: "bulletList",
      content: patterns.map(({ name, description }) => ({
        type: "listItem",
        content: [{
          type: "paragraph",
          content: [
            { type: "text", text: name, marks: [{ type: "bold" }] },
            { type: "text", text: " — " + description },
          ],
        }],
      })),
    },
  ];
  const body = compileArticleMarkdown({ title: "Section pattern reference", document: { type: "doc", content } });
  return {
    sourceFingerprint: digest(canonicalJSONString(patterns)),
    contents: `<!-- ${patternReferenceRule} sha256=${digest(body)} -->\n${body}`,
  };
};
