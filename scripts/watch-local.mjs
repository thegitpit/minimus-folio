import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile, readdir, readlink } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalJSONString } from "./canonical-json.js";
import { replaceCenterInput, withLocalCenterLock } from "./publish-center.mjs";

const STATE_FORMAT = "minimus-folio-watch-state.v1";
const MARKDOWN = /\.(?:md|markdown)$/iu;
const IMAGE = /\.(?:png|jpe?g|gif|webp)$/iu;
const IMAGE_HASH = /^[a-f0-9]{64}$/u;
const REVIEW = /^[a-z0-9-]+\.json$/u;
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
  if (!file) return { text: null, fingerprint: null };
  if (!file.isFile()) throw new Error(`Expected a regular watcher state file at ${path}.`);
  const text = await ifPresent(() => readFile(path, "utf8"));
  if (text === null) return { text: null, fingerprint: null };
  try {
    const state = JSON.parse(text);
    if (state?.format === STATE_FORMAT && typeof state.fingerprint === "string" && IMAGE_HASH.test(state.fingerprint)) {
      return { text, fingerprint: state.fingerprint };
    }
  } catch {
    // Keep an unreadable or unrelated state file intact.
  }
  throw new Error(`Unrecognized Folio watcher state at ${path}.`);
};

const snapshotInputs = async (config, previousCache, watchedSource) => {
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
  const entries = async (folder) => await ifPresent(() => readdir(folder, { withFileTypes: true })) || [];
  const scanInbox = async (folder) => {
    for (const entry of await entries(folder)) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        await scanInbox(path);
      } else if (IMAGE.test(entry.name) || (folder === config.inbox && MARKDOWN.test(entry.name))) {
        await add(inboxKey(config.inbox, path), path, IMAGE.test(entry.name));
      }
    }
  };

  const catalog = join(config.center, "catalog.json");
  await add(centerKey(config.center, catalog), catalog);
  for (const [folder, pattern] of [["articles", REVIEW], ["images", IMAGE_HASH]]) {
    const directory = join(config.center, folder);
    if (!(await ifPresent(() => lstat(directory)))?.isDirectory()) continue;
    for (const entry of await entries(directory)) {
      if (!pattern.test(entry.name)) continue;
      const path = join(directory, entry.name);
      await add(centerKey(config.center, path), path);
    }
  }
  await scanInbox(config.inbox);
  if (watchedSource) await add("source/pattern-definitions", watchedSource);
  return { files, cache };
};

export const watchLocalWorkflow = async ({
  config, state, signal, run, onReport, watchedSource, intervalMs = 200, settleMs = 750,
}) => {
  const fingerprint = (files) => digest(canonicalJSONString([config, Object.fromEntries(files)]));
  let processed = (await readCheckpoint(state)).fingerprint;
  let cache = new Map();
  let pending;
  let since;
  const observe = async () => {
    const snapshot = await snapshotInputs(config, cache, watchedSource);
    cache = snapshot.cache;
    return { files: snapshot.files, fingerprint: fingerprint(snapshot.files) };
  };

  while (!signal?.aborted) {
    const current = await observe();
    if (current.fingerprint === processed) {
      pending = undefined;
    } else if (current.fingerprint !== pending) {
      pending = current.fingerprint;
      since = performance.now();
    } else if (performance.now() - since >= settleMs && !signal?.aborted) {
      let report;
      try {
        report = await withLocalCenterLock(config.center, async () => {
          const checkpoint = await readCheckpoint(state);
          processed = checkpoint.fingerprint;
          if (pending === processed) return null;

          const latest = await observe();
          if (latest.fingerprint !== pending || signal?.aborted) return null;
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
          }, null, 2) + "\n", checkpoint.text);
          return result;
        });
      } catch (error) {
        if (error?.code !== "FOLIO_CENTER_BUSY") throw error;
      }
      if (report) await onReport?.(report);
    }
    try {
      await delay(intervalMs, undefined, { signal });
    } catch (error) {
      if (error?.name !== "AbortError") throw error;
    }
  }
};
