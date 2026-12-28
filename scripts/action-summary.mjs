// What a run says: the summary page, the annotations beside it, and the text other parts of the action share.

import { describeChecks } from "./center-checks.mjs";
import { describeReferences, describeSkippedImages } from "./folio-local.mjs";
import { visible } from "./short-review.mjs";

// GitHub drops a run summary over 1 MiB, so long articles are left to the file they came from.
const SUMMARY_LIMIT = 700_000;

const escapeHTML = (text) => visible(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// A fence longer than any run of backticks inside it, so article text cannot end the block.
export const fenced = (lines, language = "text") => {
  const text = lines.map(visible).join("\n");
  const fence = "`".repeat(Math.max(3, ...(text.match(/`+/gu) || []).map((run) => run.length + 1)));
  return `${fence}${language}\n${text}\n${fence}`;
};

export const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

export const OUTCOME = {
  complete: "The site is up to date.",
  "needs-attention": "The site is published. Some pages need a person.",
  blocked: "Nothing was published. Readers still have the last site.",
  failed: "The run stopped. Readers still have the last site.",
};

// What a person has to put right, apart from approving articles.
export const describeProblems = ({ report, skipped }) => [...new Set([
  ...(report.error ? [report.error] : []),
  ...(report.publish?.blockers || []).map(({ id, reason }) => (id ? `${id}: ${reason}` : reason)),
  ...(report.publish?.blockers.length ? describeReferences(report.publish) : []),
  ...(report.intake?.issues || []).map(({ file, reason }) => `${file}: ${reason}`),
  ...describeSkippedImages(report.intake?.articles),
  ...(report.publish?.held || []).flatMap(describeReferences),
  ...skipped.map(({ id, path, reason }) => `${id || path || "catalog.json"}: ${reason}`),
  ...describeChecks(report.checks),
  ...(report.publish?.verification?.failures || []).map(({ page, message }) => `${page || "/"}: ${message}`),
])];

export const describeRun = ({ report, waiting, skipped, approved, refused, setting, repository, workflowPage }) => {
  const parts = ["## Help center", OUTCOME[report.status] || report.status];
  if (report.publish && report.status !== "blocked") parts.push(`${plural(report.publish.published.length, "public article")}.`);
  if (approved.length) parts.push(`Approved: ${approved.map((id) => `\`${id}\``).join(", ")}`);
  if (report.merged?.approved.length) {
    parts.push(`Approved by merging: ${report.merged.approved.map(({ id, pull }) => `\`${id}\` in [#${pull}](${repository}/pull/${pull})`).join(", ")}`);
  }
  if (refused.length) {
    parts.push("### Not approved", ...refused.map(({ line, reason }) => fenced([`${line}: ${reason}`])));
  }
  const problems = describeProblems({ report, skipped });
  if (problems.length) parts.push("### Needs a person", fenced(problems));
  if (report.intake?.missing?.length) {
    parts.push(
      "### Still public without a file",
      "The file for each of these was deleted, but readers can still open the page. To take a page down, remove its row from `catalog.json` in the center.",
      fenced(report.intake.missing.map(({ file, id }) => `${id} (${file})`)),
    );
  }
  if (setting) parts.push(`[${setting.text}](${setting.link})`);
  if (waiting.length) {
    parts.push(
      `### Waiting for approval: ${waiting.length}`,
      `Read each change, then open [the workflow page](${workflowPage}), choose **Run workflow**, and paste the lines you approve. If an article changes after you read it, its line stops working.`,
    );
    const unmerged = new Map((report.merged?.waiting || []).map(({ id, reason }) => [id, reason]));
    let room = SUMMARY_LIMIT;
    for (const { id, title, summary, revision, isNew, lines } of waiting) {
      const text = fenced(lines, isNew ? "text" : "diff");
      const size = Buffer.byteLength(text);
      const shown = size <= room;
      if (shown) room -= size;
      parts.push([
        `<details><summary>${escapeHTML(title)}</summary>`,
        "",
        summary,
        "",
        ...(unmerged.has(id) ? ["Merging did not approve it:", "", fenced([unmerged.get(id)]), ""] : []),
        shown ? text : "This article is too long to show here. Read it in the inbox before you approve it.",
        "",
        fenced([`${id}@${revision}`]),
        "",
        "</details>",
      ].join("\n"));
    }
    if (waiting.length > 1) {
      parts.push(`To approve all ${waiting.length}:`, fenced(waiting.map(({ id, revision }) => `${id}@${revision}`)));
    }
  }
  return `${parts.join("\n\n")}\n`;
};

// Annotations are one line. GitHub reads these characters as part of the command.
export const annotation = (level, text) => `::${level} title=Help center::${text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}\n`;
