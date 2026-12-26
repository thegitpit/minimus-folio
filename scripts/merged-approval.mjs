// Decides whether a merged pull request already reviewed an inbox change. Anything it cannot show was in a merged pull
// request waits for a person, as it would without this.

import { setTimeout as delay } from "node:timers/promises";

export const MERGED_RULE = "merged-pull-request.v1";
// Files whose words a pull request shows. A Word file or a ZIP is one opaque change there.
const READABLE = /\.(?:md|markdown|txt|html|json|ya?ml)$/iu;
// More steps than this since the last approval are too many to call one review, and too many requests to make.
const MOST_STEPS = 30;
const COMMIT = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/u;

const wait = (reason) => ({ reason });

// `git` runs in the repository. `head` is the commit this run started from, before Folio adds its own.
// `inbox` is the inbox folder's path in the repository, with a slash at the end.
export const createMergedReview = ({ git, github, branch, repository, head, inbox }) => {
  const pulls = new Map();
  let complete;
  // The checkout holds one commit. The question is about the ones before it.
  const readHistory = () => {
    complete ||= (async () => {
      if ((await git(["rev-parse", "--is-shallow-repository"])).text === "true") {
        await git(["fetch", "--unshallow", "--quiet", "origin", `refs/heads/${branch}`]);
      }
    })();
    return complete;
  };

  // The merged pull request that brought a commit to this branch, or null for a direct push.
  const pullFor = (commit) => {
    if (!pulls.has(commit)) {
      pulls.set(commit, (async () => {
        for (let attempt = 1; ; attempt += 1) {
          const found = (await github(`/commits/${commit}/pulls`)).find((pull) => pull.merged_at && pull.base?.ref === branch
            && pull.base.repo?.full_name?.toLowerCase() === repository.toLowerCase());
          if (found) return found;
          // GitHub can take a moment to connect a new merge to its pull request.
          if (attempt === 2 || commit !== head) return null;
          await delay(3000);
        }
      })());
    }
    return pulls.get(commit);
  };

  // Each step of the branch itself. A merge counts as one change, which is what was merged.
  const steps = async (range, ...paths) => (await git(["--literal-pathspecs", "log", "--first-parent", "--format=%H", range, "--", ...paths])).text.split("\n").filter(Boolean);

  // Each rename as { from, to }. A pull request shows one by its names and its edits, without the rest of the text.
  const renames = async (...range) => {
    const entries = (await git(["log", "--first-parent", "--diff-merges=first-parent", "--find-renames", "--diff-filter=R", "--name-status", "-z", "--format=", ...range])).text.split("\0");
    const found = [];
    for (let index = 0; index < entries.length; index += 1) {
      if (!/^\s*R\d+$/u.test(entries[index])) continue;
      found.push({ from: entries[index + 1], to: entries[index + 2] });
      index += 2;
    }
    return found;
  };

  const lastPull = async (commits, path) => {
    let latest = null;
    if (commits.length > MOST_STEPS) return wait(`${path} changed more than ${MOST_STEPS} times since it was last approved.`);
    for (const commit of commits) {
      const pull = await pullFor(commit);
      if (!pull) return wait(`${path} was changed in ${commit.slice(0, 7)}, which is not from a merged pull request.`);
      latest ||= { pull, commit };
    }
    return latest;
  };

  // The commits that made an article's text what it is, starting from the one readers approved.
  // A renamed file has steps under both names.
  const textSteps = async (path, { since, sameWords, from }) => {
    if (since) {
      if (!COMMIT.test(since)) return wait("Folio does not know which commit was approved.");
      const branchSteps = (await git(["rev-list", "--first-parent", `${since}..${head}`], { allow: [128] })).text.split("\n").filter(Boolean);
      const before = branchSteps.length ? (await git(["rev-parse", "--quiet", "--verify", `${branchSteps.at(-1)}^1`], { allow: [1, 128] })).text : head;
      if (before !== since) return wait("The history of this branch changed after the last approval.");
      const names = from ? [path, inbox + from] : [path];
      // The text under the old name is approved. A file that comes from anywhere else brings text of its own.
      const foreign = (await renames(`${since}..${head}`)).find((move) => names.includes(move.to) && !(from && move.to === path && move.from === inbox + from));
      if (foreign) return wait(`${foreign.to} was moved from ${foreign.from}, so the pull request did not show all of its text.`);
      const commits = await steps(`${since}..${head}`, ...names);
      return commits.length || sameWords ? commits : wait(`${path} did not change, but an article or file it links to did.`);
    }
    // A new article: everything since the file was added. A later copy of the file starts again.
    const [added] = (await git(["--literal-pathspecs", "log", "--first-parent", "--diff-merges=first-parent", "--no-renames", "--diff-filter=A", "--format=%H", "-1", head, "--", path])).text.split("\n");
    if (!added) return wait(`Folio could not find when ${path} was added.`);
    if ((await renames("-1", added)).some(({ to }) => to === path)) {
      return wait(`${path} was moved or renamed, so the pull request did not show all of its text.`);
    }
    const later = await steps(`${added}..${head}`, path);
    return [...later, added];
  };

  // `change` is one article that intake just added or updated. `seen` has the hashes of pictures in approved articles.
  return async (change, seen) => {
    try {
      const path = inbox + change.file;
      if (!READABLE.test(change.file)) return wait(`A pull request does not show the text of ${path}.`);
      await readHistory();
      const commits = await textSteps(path, change);
      if (commits.reason) return commits;
      let latest = await lastPull(commits, path);
      if (latest?.reason) return latest;
      for (const { hash, path: image, linked } of change.pictures) {
        if (seen.has(hash)) continue;
        if (linked) return wait(`${inbox}${image} is reached through a link, so the pull request may not have shown it.`);
        // A picture is shown whole, so only the change that made it what it is now has to be reviewed.
        const [commit] = await steps(head, inbox + image);
        if (!commit) return wait(`Folio could not find when ${inbox}${image} was added.`);
        const picture = await lastPull([commit], inbox + image);
        if (picture.reason) return picture;
        latest ||= picture;
      }
      if (!latest) return wait(`Folio could not find which change to ${path} to approve.`);
      const { pull, commit } = latest;
      return { policy: { rule: MERGED_RULE, pull: pull.number, commit, ...(pull.merged_by?.login ? { mergedBy: pull.merged_by.login } : {}) } };
    } catch (error) {
      return wait(error.status === 403
        ? "Folio could not read the pull requests. Give this workflow the pull-requests: read permission."
        : `Folio could not check the pull request. ${error.message}`);
    }
  };
};
