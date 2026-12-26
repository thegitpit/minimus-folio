// Runs the local workflow inside GitHub Actions. The repository holds the inbox and the center. The published site is
// kept on a branch of its own, so each run can compare with what readers have.

import { execFile } from "node:child_process";
import { appendFile, lstat, mkdir, readFile, readdir, realpath } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { annotation, describeProblems, describeRun, OUTCOME, plural } from "./action-summary.mjs";
import { readConfig, readWaitingArticles, runLocalWorkflow } from "./folio-local.mjs";
import { createGitHub, readPagesBase, syncWaitingIssue } from "./github-help-center.mjs";
import { CONFIG_FILE, initHelpCenter } from "./init-center.mjs";
import { createMergedReview } from "./merged-approval.mjs";
import { approveCenterArticle, readCenterRevisions } from "./publish-center.mjs";

const run = promisify(execFile);
const BOT = "github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>";
const APPROVAL = /^([a-z0-9-]+)@([a-f0-9]{12,64})$/u;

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

// Saves drafts and approvals next to the articles.
const commitCenter = async ({ git, paths, message, author }) => {
  const present = [];
  for (const path of paths) if (await exists(path)) present.push(path);
  await git(["add", "--", ...present]);
  if (await hasStagedChanges(git)) await git(["commit", "--quiet", `--author=${author}`, "-m", message]);
};

// Someone may have pushed while this run was working.
const pushCenter = async ({ git, branch, head }) => {
  if ((await git(["rev-parse", "HEAD"])).text === head) return;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await git(["push", "--quiet", "origin", `HEAD:refs/heads/${branch}`]);
      return;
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

const approvalMessage = (approvals) => {
  const lines = approvals.map(({ id, pull, mergedBy }) => (
    pull ? `${id}, merged in #${pull}${mergedBy ? ` by ${mergedBy}` : ""}` : id
  ));
  if (approvals.length === 1 && !approvals[0].pull) return `Approve ${approvals[0].id}`;
  return `Approve ${approvals.length === 1 ? approvals[0].id : `${approvals.length} help center articles`}\n\n${lines.join("\n")}`;
};

const saveSite = async ({ git, out, siteBranch, message }) => {
  await git(["add", "--all", "--force", "."], { folder: out });
  if (!await hasStagedChanges(git, out)) return;
  await git(["commit", "--quiet", `--author=${BOT}`, "-m", message], { folder: out });
  // Pushed from the main checkout, which holds the credentials.
  await git(["push", "--quiet", "origin", `refs/heads/${siteBranch}`]);
};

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
  config: configInput = "", base = "", approve = "", allowRemovals = false, siteBranch = "folio-site",
  pages = false, openIssue = false, token = "", env = process.env, write = (text) => process.stdout.write(text),
} = {}) => {
  const github = createGitHub({ env, token });
  const approved = [];
  const refused = [];
  let report = { status: "failed" };
  let waiting = [];
  let skipped = [];
  let site = "";
  let setting;
  let reviewed = false;
  try {
    // Checked first. With Pages off there is nowhere to publish, and one setting puts it right.
    const servedFrom = pages ? await readPagesBase({ github, env }) : base;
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
    const head = (await git(["rev-parse", "HEAD"])).text;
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
    const paths = [config.center, config.inbox, configPath, join(folder, ".gitignore")];
    if (approved.length) {
      const actor = env.GITHUB_ACTOR && env.GITHUB_ACTOR_ID
        ? `${env.GITHUB_ACTOR} <${env.GITHUB_ACTOR_ID}+${env.GITHUB_ACTOR}@users.noreply.github.com>` : BOT;
      await commitCenter({ git, paths, message: approvalMessage(approved.map((id) => ({ id }))), author: actor });
    }
    report = await runLocalWorkflow(configPath, {
      base: servedFrom || undefined,
      allowRemovals,
      commit: head,
      reviewMerged: createMergedReview({
        git, github, branch, head, repository: env.GITHUB_REPOSITORY || "", inbox: `${relative(root, config.inbox).split(sep).join("/")}/`,
      }),
    });
    const merged = report.merged?.approved || [];
    await commitCenter({ git, paths, message: merged.length ? approvalMessage(merged) : "Update help center drafts", author: BOT });
    await pushCenter({ git, branch, head });
    if (["complete", "needs-attention"].includes(report.status)) {
      const { text: source } = await git(["rev-parse", "--short=12", "HEAD"]);
      await saveSite({ git, out: config.out, siteBranch, message: `Publish the help center\n\nFrom ${branch} at ${source}.` });
      site = config.out;
    }
    waiting = await readWaitingArticles(config);
    ({ skipped } = await readCenterRevisions(config.center));
    reviewed = true;
  } catch (error) {
    site = "";
    if (error.link) setting = { link: error.link, text: error.linkText };
    report = { ...report, status: "failed", error: error.message };
  }

  const repository = `${env.GITHUB_SERVER_URL || "https://github.com"}/${env.GITHUB_REPOSITORY || ""}`;
  const page = (env.GITHUB_WORKFLOW_REF || "").split("@")[0].split("/").at(-1);
  const summary = describeRun({
    report, waiting, skipped, approved, refused, setting, repository, workflowPage: `${repository}/actions/workflows/${page}`,
  });
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, summary);
  if (env.GITHUB_OUTPUT) await appendFile(env.GITHUB_OUTPUT, `site=${site}\nstatus=${report.status}\n`);
  write(`${JSON.stringify(report, null, 2)}\n`);
  if (refused.length) write(annotation("warning", `${plural(refused.length, "approval")} not accepted. The run summary says why.`));
  if (waiting.length) write(annotation("notice", `${plural(waiting.length, "article")} waiting for approval. Open the run summary to read and approve.`));
  // A run that stopped early does not know what is waiting, so it leaves the issue as it is.
  if (openIssue && reviewed) {
    try {
      await syncWaitingIssue({
        github,
        articles: waiting,
        // A browser check describes its failures in new words each time. The summary has them.
        problems: describeProblems({ report: { ...report, publish: report.publish && { ...report.publish, verification: undefined } }, skipped }),
        runPage: `${repository}/actions/runs/${env.GITHUB_RUN_ID || ""}`,
      });
    } catch (error) {
      const reason = [403, 404, 410].includes(error.status)
        ? "Give this workflow the issues: write permission, and turn on Issues in the repository settings." : error.message;
      write(annotation("notice", `Folio could not open an issue to say what is waiting. ${reason}`));
    }
  }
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
      pages: env.FOLIO_PAGES === "true",
      openIssue: env.FOLIO_OPEN_ISSUE === "true",
      token: env.FOLIO_TOKEN,
    });
    if (!site) process.exitCode = 1;
  }
}
