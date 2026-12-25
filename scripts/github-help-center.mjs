// What the action asks GitHub for: where Pages serves the site, and an issue that says when a person is needed.

import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { fenced, plural } from "./action-summary.mjs";

const LABEL = "help center";
const MARKER = /<!-- minimus-folio-waiting ?([a-f0-9@ ]*)-->/u;
const TITLES_SHOWN = 50;

export const createGitHub = ({ env, token }) => {
  const root = `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY}`;
  return async (path, { method = "GET", body } = {}) => {
    // Only a read is tried again. A second write could open a second issue.
    for (let attempt = method === "GET" ? 1 : 3; ; attempt += 1) {
      let status = 0;
      try {
        const response = await fetch(root + path, {
          method,
          headers: {
            accept: "application/vnd.github+json",
            authorization: `Bearer ${token}`,
            "user-agent": "minimus-folio",
            "x-github-api-version": "2022-11-28",
            ...(body ? { "content-type": "application/json" } : {}),
          },
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(15_000),
        });
        if (response.ok) return await response.json();
        status = response.status;
      } catch (error) {
        if (attempt >= 3) throw new Error(`GitHub did not answer. ${error.message}`, { cause: error });
      }
      if (status && (status < 500 || attempt >= 3)) throw Object.assign(new Error(`GitHub answered ${status}.`), { status });
      await delay(attempt * 1000);
    }
  };
};

// The path Pages serves the site from. A setting that stops the site from being published names the page to change it on.
export const readPagesBase = async ({ github, env }) => {
  const link = `${env.GITHUB_SERVER_URL || "https://github.com"}/${env.GITHUB_REPOSITORY}/settings/pages`;
  const stop = (message) => { throw Object.assign(new Error(message), { link, linkText: "Open the Pages settings" }); };
  let site;
  try {
    site = await github("/pages");
  } catch (error) {
    if (error.status === 404) {
      stop("GitHub Pages is off for this repository. In Settings, open Pages, set Source to GitHub Actions, and run this workflow again. If GitHub asks you to upgrade, Pages needs a public repository or a paid plan.");
    }
    if (error.status === 403) throw new Error("Folio could not read the Pages settings. Give this workflow the pages: write permission.", { cause: error });
    throw new Error(`Folio could not read the Pages settings. ${error.message}`, { cause: error });
  }
  if (site.build_type === "legacy") {
    stop("GitHub Pages is set to deploy from a branch. In Settings, open Pages, set Source to GitHub Actions, and run this workflow again.");
  }
  return new URL(site.html_url).pathname;
};

// Short names keep the hidden record small when a first import has hundreds of articles.
const nameOf = (text) => createHash("sha256").update(text).digest("hex").slice(0, 10);
const nameIn = (key) => key.split("@")[0];

const list = (lines) => fenced([
  ...lines.slice(0, TITLES_SHOWN),
  ...(lines.length > TITLES_SHOWN ? [`and ${lines.length - TITLES_SHOWN} more`] : []),
]);

const describeNeeds = ({ articles, problems }, heading = "") => [
  ...(articles.length ? [
    `${heading}${plural(articles.length, "article")} ${articles.length === 1 ? "is" : "are"} waiting for approval.`, list(articles.map(({ title }) => title)),
  ] : []),
  ...(problems.length ? [
    `${heading}${plural(problems.length, "problem")} ${problems.length === 1 ? "needs" : "need"} a person.`, list(problems),
  ] : []),
];

// Keeps one issue open while a person is needed, so GitHub can tell the people who watch the repository. It adds a
// comment only for something new. An issue that a person closed stays closed until then.
export const syncWaitingIssue = async ({ github, articles, problems, runPage }) => {
  const items = [
    ...articles.map((article) => ({ key: `${nameOf(article.id)}@${article.revision}`, article })),
    ...problems.map((problem) => ({ key: `${nameOf(problem)}@0`, problem })),
  ];
  const latest = (await github(`/issues?labels=${encodeURIComponent(LABEL)}&state=all&sort=created&direction=desc&per_page=30`))
    .find((issue) => !issue.pull_request && MARKER.test(issue.body || ""));
  const known = latest ? MARKER.exec(latest.body)[1].split(" ").filter(Boolean) : [];
  const open = latest?.state === "open" ? latest : null;
  const link = `[Read and approve in the run summary](${runPage})`;
  if (!items.length) {
    if (open) {
      await github(`/issues/${open.number}`, {
        method: "PATCH", body: { state: "closed", state_reason: "completed", body: "Nothing is waiting.\n\n<!-- minimus-folio-waiting -->" },
      });
    }
    return open ? "closed" : "none";
  }
  const title = articles.length
    ? `Help center: ${plural(articles.length, "article")} waiting for approval` : `Help center: ${plural(problems.length, "problem")} to fix`;
  const body = [
    ...describeNeeds({ articles, problems }),
    link,
    "This issue closes by itself when nothing is waiting. If you close it, Folio opens another one only for something new.",
    `<!-- minimus-folio-waiting ${items.map(({ key }) => key).join(" ")} -->`,
  ].join("\n\n");
  if (!open) {
    if (latest && items.every(({ key }) => known.includes(key))) return "dismissed";
    await github("/issues", { method: "POST", body: { title, body, labels: [LABEL] } });
    return "opened";
  }
  const names = new Set(known.map(nameIn));
  const fresh = items.filter(({ key }) => !names.has(nameIn(key)));
  if (fresh.length) {
    // Sent before the issue records these items as known. If it fails, the next run sends it.
    await github(`/issues/${open.number}/comments`, {
      method: "POST",
      body: {
        body: [
          ...describeNeeds({ articles: fresh.flatMap(({ article }) => article ?? []), problems: fresh.flatMap(({ problem }) => problem ?? []) }, "New: "),
          link,
        ].join("\n\n"),
      },
    });
  }
  if (open.title !== title || open.body !== body) await github(`/issues/${open.number}`, { method: "PATCH", body: { title, body } });
  return fresh.length ? "commented" : "updated";
};
