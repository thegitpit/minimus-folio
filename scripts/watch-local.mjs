import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile, readdir, readlink } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalJSONString } from "./canonical-json.js";
import { listInboxFiles } from "./inbox-files.mjs";
import { agedPictureDate } from "./publication-revision.js";
import { replaceCenterInput, withLocalCenterLock } from "./publish-center.mjs";
import { localDate, parseScreenshotSlots, slotIdentity } from "./screenshot-slot.js";

const STATE_FORMAT = "minimus-folio-watch-state.v1";
const IMAGE_HASH = /^[a-f0-9]{64}$/u;
// Everything in the center that a publish reads.
const CENTER_FILES = ["catalog.json", "theme.json", join("images", "slots.json")];
const CENTER_FOLDERS = [["articles", /^[a-z0-9-]+\.json$/u], ["images", IMAGE_HASH], [".folio-approved", /^[a-f0-9]{64}\.json$/u]];
const digest = (value) => createHash("sha256").update(value).digest("hex");

const digestFile = async (path) => {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
};

const ifPresent = async (read) => {
  try {
    return await read();
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    return null;
  }
};

const centerKey = (center, path) => "center/" + relative(center, path).split(sep).join("/");
const inboxKey = (inbox, path) => "inbox/" + relative(inbox, path).split(sep).join("/");

const readCheckpoint = async (path) => {
  const file = await ifPresent(() => lstat(path));
  if (!file) return { text: null, fingerprint: null, status: null };
  if (!file.isFile()) throw new Error(`Expected a regular watcher state file at ${path}.`);
  const text = await ifPresent(() => readFile(path, "utf8"));
  if (text === null) return { text: null, fingerprint: null, status: null };
  try {
    const state = JSON.parse(text);
    if (state?.format === STATE_FORMAT && typeof state.fingerprint === "string" && IMAGE_HASH.test(state.fingerprint)) {
      return { text, fingerprint: state.fingerprint, status: state.status };
    }
  } catch {
    // Keep an unreadable or unrelated state file intact.
  }
  throw new Error(`Unrecognized Folio watcher state at ${path}.`);
};

const snapshotInputs = async (config, previousCache, watchedSource, today) => {
  const files = new Map();
  const cache = new Map();
  const add = async (key, path, allowLink = false) => {
    const info = await ifPresent(() => lstat(path, { bigint: true }));
    if (!info || (!info.isFile() && !(allowLink && info.isSymbolicLink()))) return;
    const signature = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(" ");
    const previous = previousCache.get(path);
    let hash = previous?.signature === signature ? previous.hash : null;
    if (hash === null) {
      hash = await ifPresent(async () => info.isSymbolicLink()
        ? "link:" + digest(await readlink(path))
        : digestFile(path));
      if (hash === null) return;
    }
    files.set(key, hash);
    cache.set(path, { signature, hash });
  };
  for (const name of CENTER_FILES) {
    const path = join(config.center, name);
    await add(centerKey(config.center, path), path);
  }
  for (const [folder, pattern] of CENTER_FOLDERS) {
    const directory = join(config.center, folder);
    if (!(await ifPresent(() => lstat(directory)))?.isDirectory()) continue;
    for (const name of await ifPresent(() => readdir(directory)) || []) {
      if (!pattern.test(name)) continue;
      const path = join(directory, name);
      await add(centerKey(config.center, path), path);
    }
  }
  for (const { path: file, kind } of await ifPresent(() => listInboxFiles(config.inbox)) || []) {
    const path = join(config.inbox, file);
    await add(inboxKey(config.inbox, path), path, kind === "image");
  }
  if (watchedSource) await add("source/pattern-definitions", watchedSource);
  if (config.facts) await add("facts", config.facts);
  // A picture gets old without a file change. The day it does counts as one.
  const slots = files.get("center/images/slots.json");
  if (slots) {
    const signature = `${slots} ${today}`;
    let { hash } = previousCache.get("aged pictures") || {};
    if (previousCache.get("aged pictures")?.signature !== signature) {
      const text = await ifPresent(() => readFile(join(config.center, "images", "slots.json"), "utf8"));
      const aged = parseScreenshotSlots(text).slots.filter((slot) => agedPictureDate([slot], today)).map(slotIdentity);
      hash = aged.length ? digest(aged.join("\n")) : null;
    }
    cache.set("aged pictures", { signature, hash });
    if (hash) files.set("aged pictures", hash);
  }
  return { files, cache };
};

// The site matches the approved articles. Anything else is tried again, because its cause can clear without a file change.
const isSettled = (status) => status === "complete" || status === "needs-attention";

export const watchLocalWorkflow = async ({
  config, state, signal, run, onReport, onNotice, watchedSource, today = localDate,
  intervalMs = 200, settleMs = 750, busyNoticeMs = 5000, errorDelayMs = 5000, retryMs = 60_000, maxRetryMs = 1_800_000,
}) => {
  const fingerprint = (files) => digest(canonicalJSONString([config, Object.fromEntries(files)]));
  const checkpoint = await readCheckpoint(state);
  let processed = checkpoint.fingerprint;
  let retryAt = processed === null || isSettled(checkpoint.status) ? null : 0;
  let retryDelay = retryMs;
  let cache = new Map();
  let pending;
  let since;
  let busySince = null;
  let working = false;
  let lastReport = "";
  let lastNotice = "";
  const notice = (text) => {
    if (text === lastNotice) return;
    lastNotice = text;
    onNotice?.(text);
  };
  const observe = async () => {
    const snapshot = await snapshotInputs(config, cache, watchedSource, today());
    cache = snapshot.cache;
    return { files: snapshot.files, fingerprint: fingerprint(snapshot.files) };
  };
  const runOnce = (target, retrying) => withLocalCenterLock(config.center, async () => {
    const saved = await readCheckpoint(state);
    processed = saved.fingerprint;
    if (target === processed && (!retrying || isSettled(saved.status))) {
      retryAt = null;
      return null;
    }
    const latest = await observe();
    if (latest.fingerprint !== target || signal?.aborted) return null;
    // Account only for our own writes so edits made during a run trigger another run.
    const result = await run((path, contents) => {
      const key = path.startsWith(config.inbox + sep) ? inboxKey(config.inbox, path) : centerKey(config.center, path);
      latest.files.set(key, digest(contents));
    });
    processed = fingerprint(latest.files);
    await replaceCenterInput(state, JSON.stringify({
      format: STATE_FORMAT,
      fingerprint: processed,
      status: result.status,
    }, null, 2) + "\n", saved.text);
    return result;
  }, { onCleared: ({ pid }) => notice(`Cleared a lock left by process ${pid}, which is no longer running.`) });

  while (!signal?.aborted) {
    let wait = intervalMs;
    try {
      const current = await observe();
      const now = performance.now();
      const changed = current.fingerprint !== processed;
      const retrying = !changed && retryAt !== null && now >= retryAt;
      if (!changed && !retrying) {
        pending = undefined;
        working = true;
        lastNotice = "";
      } else if (!retrying && current.fingerprint !== pending) {
        pending = current.fingerprint;
        since = now;
      } else if ((retrying || now - since >= settleMs) && !signal?.aborted) {
        const report = await runOnce(current.fingerprint, retrying);
        busySince = null;
        working = true;
        if (report) {
          retryDelay = retrying ? Math.min(retryDelay * 2, maxRetryMs) : retryMs;
          retryAt = isSettled(report.status) ? null : performance.now() + retryDelay;
          const text = JSON.stringify(report);
          // A retry that ends the same way has nothing new to say.
          if (!retrying || text !== lastReport) await onReport?.(report);
          lastReport = text;
        }
      }
    } catch (error) {
      if (error?.code === "FOLIO_CENTER_BUSY") {
        busySince ??= performance.now();
        if (performance.now() - busySince >= busyNoticeMs) notice(`Waiting. ${error.message}`);
      } else {
        // A problem at the start is a setup mistake. Later on, a folder can go away for a while and come back.
        if (!working) throw error;
        notice(`Trying again. ${error.message}`);
        wait = errorDelayMs;
      }
    }
    try {
      await delay(wait, undefined, { signal });
    } catch (error) {
      if (error?.name !== "AbortError") throw error;
    }
  }
};
