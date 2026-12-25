// Runs the local workflow inside GitHub Actions. The repository holds the inbox and the center. The published site is
// kept on a branch of its own, so each run can compare with what readers have.

import { execFile } from "node:child_process";
import { appendFile, lstat, mkdir, readFile, readdir, realpath } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { describeReferences, readConfig, readWaitingArticles, runLocalWorkflow } from "./folio-local.mjs";
import { CONFIG_FILE, initHelpCenter } from "./init-center.mjs";
import { approveCenterArticle, readCenterRevisions } from "./publish-center.mjs";
import { visible } from "./short-review.mjs";

const run = promisify(execFile);
const BOT = "github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>";
const APPROVAL = /^([a-z0-9-]+)@([a-f0-9]{12,64})$/u;
// GitHub drops a run summary over 1 MiB, so long articles are left to the file they came from.
const SUMMARY_LIMIT = 700_000;

const exists = (path) => lstat(path).then(() => true, (error) => {
  if (error?.code !== "ENOENT") throw error;
  return false;
});

const createGit = (root) => async (args, { folder = root, allow = [] } = {}) => {
  try {
    const { stdout } = await run("git", ["-C", folder, "-c", "commit.gpgsign=false", ...args], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_COMMITTER_NAME: BOT.split(" <")[0], GIT_COMMITTER_EMAIL: BOT.split("<")[1].slice(0, -1) },
      maxBuffer: 64 * 1024 * 1024,
    });
    return { code: 0, text: stdout.trim() };
  } catch (error) {
    if (allow.includes(error.code)) return { code: error.code, text: String(error.stdout || "").trim() };
    throw Object.assign(new Error(`git ${args[0]} failed. ${String(error.stderr || error.message).trim()}`), { git: args[0] });
  }
};

// The site branch is checked out in the output folder, with the files readers have now.
const openSiteBranch = async ({ git, out, siteBranch }) => {
  if (await exists(out) && (await readdir(out)).length) {
    throw new Error(`${out} already has files. Set "out" in the config to a folder this repository does not use. Folio builds the site there and keeps it on the ${siteBranch} branch.`);
  }
  await git(["worktree", "prune"]);
  const found = await git(["ls-remote", "--exit-code", "--heads", "origin", `refs/heads/${siteBranch}`], { allow: [2] });
  if (found.code) {
    await git(["worktree", "add", "--orphan", "-b", siteBranch, out]);
    return;
  }
  await git(["fetch", "--depth=1", "origin", `refs/heads/${siteBranch}`]);
  await git(["worktree", "add", "-B", siteBranch, out, "FETCH_HEAD"]);
};

const hasStagedChanges = async (git, folder) => (
  (await git(["diff", "--cached", "--quiet"], { folder, allow: [1] })).code === 1
);

// Saves drafts and approvals next to the articles. Someone may have pushed while this run was working.
const saveCenter = async ({ git, branch, paths, message, author }) => {
  const present = [];
  for (const path of paths) if (await exists(path)) present.push(path);
  await git(["add", "--", ...present]);
  if (!await hasStagedChanges(git)) return false;
  await git(["commit", "--quiet", `--author=${author}`, "-m", message]);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await git(["push", "--quiet", "origin", `HEAD:refs/heads/${branch}`]);
      return true;
    } catch (error) {
      if (/protected branch|GH006|GH013|rule violations|Permission to .* denied|403/iu.test(error.message)) {
        throw new Error(`Folio could not save drafts and approvals to ${branch}. Allow GitHub Actions to push to it, and give this workflow the contents: write permission.\n${error.message}`);
      }
      if (attempt === 3) throw error;
      await git(["fetch", "--quiet", "origin", `refs/heads/${branch}`]);
      try {
        await git(["rebase", "--quiet", "FETCH_HEAD"]);
      } catch {
        await git(["rebase", "--abort"], { allow: [128] });
        throw new Error(`${branch} changed the same articles while Folio was working. Nothing was published. Run the workflow again.`);
      }
    }
  }
};

const saveSite = async ({ git, out, siteBranch, message }) => {
  await git(["add", "--all", "--force", "."], { folder: out });
  if (!await hasStagedChanges(git, out)) return;
  await git(["commit", "--quiet", `--author=${BOT}`, "-m", message], { folder: out });
  // Pushed from the main checkout, which holds the credentials.
  await git(["push", "--quiet", "origin", `refs/heads/${siteBranch}`]);
};

const escapeHTML = (text) => visible(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// A fence longer than any run of backticks inside it, so article text cannot end the block.
const fenced = (lines, language = "text") => {
  const text = lines.map(visible).join("\n");
  const fence = "`".repeat(Math.max(3, ...(text.match(/`+/gu) || []).map((run) => run.length + 1)));
  return `${fence}${language}\n${text}\n${fence}`;
};

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

const OUTCOME = {
  complete: "The site is up to date.",
  "needs-attention": "The site is published. Some pages need a person.",
  blocked: "Nothing was published. Readers still have the last site.",
  failed: "The run stopped. Readers still have the last site.",
};

const describeRun = ({ report, waiting, skipped, approved, refused, runPage }) => {
  const parts = ["## Help center", OUTCOME[report.status] || report.status];
  if (report.publish && report.status !== "blocked") parts.push(`${plural(report.publish.published.length, "public article")}.`);
  if (approved.length) parts.push(`Approved: ${approved.map((id) => `\`${id}\``).join(", ")}`);
  if (refused.length) {
    parts.push("### Not approved", ...refused.map(({ line, reason }) => fenced([`${line}: ${reason}`])));
  }
  const problems = [...new Set([
    ...(report.error ? [report.error] : []),
    ...(report.publish?.blockers || []).map(({ id, reason }) => (id ? `${id}: ${reason}` : reason)),
    ...(report.publish?.blockers.length ? describeReferences(report.publish) : []),
    ...(report.intake?.issues || []).map(({ file, reason }) => `${file}: ${reason}`),
    ...(report.publish?.held || []).flatMap(describeReferences),
    ...skipped.map(({ id, path, reason }) => `${id || path || "catalog.json"}: ${reason}`),
    ...(report.publish?.verification?.failures || []).map(({ page, message }) => `${page || "/"}: ${message}`),
  ])];
  if (problems.length) parts.push("### Needs a person", fenced(problems));
  if (waiting.length) {
    parts.push(
      `### Waiting for approval: ${waiting.length}`,
      `Read each change, then open [the workflow page](${runPage}), choose **Run workflow**, and paste the lines you approve. If an article changes after you read it, its line stops working.`,
    );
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
const annotation = (level, text) => `::${level} title=Help center::${text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}\n`;

// Git does not keep an empty folder, so an inbox with no articles is missing from the checkout.
const readCheckedOutConfig = async (path) => {
  const { inbox } = JSON.parse(await readFile(path, "utf8"));
  if (typeof inbox === "string" && inbox.trim()) await mkdir(resolve(dirname(path), inbox), { recursive: true });
  return readConfig(path);
};

const openConfig = async (configInput) => {
  const path = resolve(configInput || CONFIG_FILE);
  if (await exists(path)) return path;
  // The workflow file is enough to start. A path someone chose has to be there.
  if (configInput && configInput !== CONFIG_FILE) throw new Error(`There is no Folio config at ${configInput}.`);
  await initHelpCenter({ folder: dirname(path) });
  return path;
};

export const publishFromRepository = async ({
  config: configInput = "", base = "", approve = "", allowRemovals = false, siteBranch = "folio-site", env = process.env,
  write = (text) => process.stdout.write(text),
} = {}) => {
  const approved = [];
  const refused = [];
  let report = { status: "failed" };
  let waiting = [];
  let skipped = [];
  let site = "";
  try {
    const configPath = await openConfig(configInput);
    const folder = await realpath(dirname(configPath));
    const config = await readCheckedOutConfig(configPath);
    const root = await realpath((await createGit(folder)(["rev-parse", "--show-toplevel"])).text);
    const git = createGit(root);
    const branch = (await git(["symbolic-ref", "--short", "--quiet", "HEAD"], { allow: [1] })).text;
    if (!branch) throw new Error("Check out a branch, not a commit. Set ref on actions/checkout to github.ref_name.");
    if (branch === siteBranch) throw new Error(`The site branch ${siteBranch} needs a different name from the branch with the articles.`);
    for (const path of [config.center, config.inbox, config.out]) {
      if (path === root || !path.startsWith(root + sep)) throw new Error("Keep the center, the inbox, and the output inside this repository.");
    }
    await openSiteBranch({ git, out: config.out, siteBranch });

    for (const line of new Set(approve.split(/[\s,]+/u).filter(Boolean))) {
      const [, id, expectedRevision] = APPROVAL.exec(line) || [];
      try {
        if (!id) throw new Error("This is not an approval line. Copy the whole line from the summary.");
        await approveCenterArticle({ center: config.center, id, expectedRevision });
        approved.push(id);
      } catch (error) {
        refused.push({ line, reason: error.message });
      }
    }
    report = await runLocalWorkflow(configPath, { base: base || undefined, allowRemovals });
    const actor = env.GITHUB_ACTOR && env.GITHUB_ACTOR_ID
      ? `${env.GITHUB_ACTOR} <${env.GITHUB_ACTOR_ID}+${env.GITHUB_ACTOR}@users.noreply.github.com>` : BOT;
    await saveCenter({
      git,
      branch,
      paths: [config.center, config.inbox, configPath, join(folder, ".gitignore")],
      message: approved.length
        ? `Approve ${approved.length === 1 ? approved[0] : `${approved.length} help center articles\n\n${approved.join("\n")}`}`
        : "Update help center drafts",
      author: approved.length ? actor : BOT,
    });
    if (["complete", "needs-attention"].includes(report.status)) {
      const { text: source } = await git(["rev-parse", "--short=12", "HEAD"]);
      await saveSite({ git, out: config.out, siteBranch, message: `Publish the help center\n\nFrom ${branch} at ${source}.` });
      site = config.out;
    }
    waiting = await readWaitingArticles(config);
    ({ skipped } = await readCenterRevisions(config.center));
  } catch (error) {
    site = "";
    report = { ...report, status: "failed", error: error.message };
  }

  const page = (env.GITHUB_WORKFLOW_REF || "").split("@")[0].split("/").at(-1);
  const runPage = `${env.GITHUB_SERVER_URL || "https://github.com"}/${env.GITHUB_REPOSITORY || ""}/actions/workflows/${page}`;
  const summary = describeRun({ report, waiting, skipped, approved, refused, runPage });
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, summary);
  if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, `site=${site}\nstatus=${report.status}\n`);
  write(`${JSON.stringify(report, null, 2)}\n`);
  if (refused.length) write(annotation("warning", `${plural(refused.length, "approval")} not accepted. The run summary says why.`));
  if (waiting.length) write(annotation("notice", `${plural(waiting.length, "article")} waiting for approval. Open the run summary to read and approve.`));
  if (!site) write(annotation("error", `${OUTCOME[report.status]} ${report.error || report.publish?.blockers[0]?.reason || ""}`.trim()));
  return { report, summary, approved, refused, waiting, site };
};

// Only a config that asks for browser checks needs Chromium. The publish step reports a config that cannot be read.
const needsBrowser = async (configInput) => {
  const path = resolve(configInput || CONFIG_FILE);
  return await exists(path) && (await readCheckedOutConfig(path).catch(() => null))?.verifySite === true;
};

const isMain = import.meta.main ?? (process.argv[1]
  && import.meta.url === pathToFileURL(await realpath(process.argv[1]).catch(() => resolve(process.argv[1]))).href);
if (isMain) {
  const { env } = process;
  if (process.argv[2] === "needs-browser") {
    await appendFile(env.GITHUB_OUTPUT, `needed=${await needsBrowser(env.FOLIO_CONFIG)}\n`);
  } else {
    const { site } = await publishFromRepository({
      config: env.FOLIO_CONFIG,
      base: env.FOLIO_BASE,
      approve: env.FOLIO_APPROVE,
      allowRemovals: env.FOLIO_ALLOW_REMOVALS === "true",
      siteBranch: env.FOLIO_SITE_BRANCH || undefined,
    });
    if (!site) process.exitCode = 1;
  }
}
