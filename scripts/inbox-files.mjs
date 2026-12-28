import { readdir } from "node:fs/promises";
import { join } from "node:path";

// Intake reads these files and the watcher waits for them. Both use this list, so a file type added here reaches both.
const SOURCE = /\.(?:md|markdown|html|docx|txt|zip)$/iu;
const NAMED_SOURCE = /^(?:openapi\.(?:json|ya?ml)|articles\.json|zendesk-articles\.json|intercom-articles\.json|helpscout-articles\.json)$/iu;
const IMAGE = /\.(?:png|jpe?g|gif|webp)$/iu;
const SKIPPED_FOLDERS = new Set(["node_modules", ".git"]);

// Every article source and picture in the inbox. An article can point at a picture in a hidden folder or through a
// link, so pictures are listed there too. Sources are not read from either.
export const listInboxFiles = async (inbox) => {
  const files = [];
  const walk = async (directory, folder, hidden) => {
    const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
      // A subfolder can be removed while the inbox is being read. A missing inbox is an error.
      if (folder && error?.code === "ENOENT") return [];
      throw error;
    });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      const concealed = hidden || entry.name.startsWith(".");
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name)) await walk(join(directory, entry.name), path, concealed);
      } else if (IMAGE.test(entry.name) && (entry.isFile() || entry.isSymbolicLink())) {
        files.push({ path, kind: "image" });
      } else if (!concealed && entry.isFile() && (SOURCE.test(entry.name) || NAMED_SOURCE.test(entry.name))) {
        files.push({ path, kind: "source" });
      }
    }
  };
  await walk(inbox, "", false);
  return files;
};
