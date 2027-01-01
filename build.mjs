import {
  appendFile,
  readFile,
  writeFile,
  copyFile,
  cp,
  mkdir,
  rm,
  readdir,
  realpath,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { guides } from "./guides.js";
import { createArticleHealthLinkAuthority } from "./article-health-link-authority.js";
import { validateDemoAllowlist } from "./scripts/package-demo.mjs";
import { publishCenter } from "./scripts/publish-center.mjs";
const sampleWorkspace = process.argv.includes("--sample-workspace");
const out = sampleWorkspace ? "dist-sample" : "dist-demo";
await rm(out, { recursive: true, force: true });
await mkdir(out + "/assets", { recursive: true });
const paths = guides.map((g) => g.path);
await writeFile(
  out + "/routes.mjs",
  "export const guidePaths = " + JSON.stringify(paths) + ";\n",
);
const assets = [
  "folio-mark-square.svg",
  "folio-mark.svg",
  "folio-mark-128.png",
  "folio-lockup-320.png",
  "folio-wordmark-320.png",
  "toolbar.png",
  "archivo-OFL.txt",
  "archivo-latin-500-normal.woff2",
  "archivo-latin-700-normal.woff2",
];
for (const f of [
  "LICENSE",
  "index.html",
  "styles.css",
  "brand-tokens.css",
  "robots.txt",
  ...assets.map((a) => "assets/" + a),
])
  await copyFile(f, out + "/" + f);
if (sampleWorkspace) await appendFile(out + "/styles.css", await readFile("ui/sample-workspace.css"));
for (const f of ["serve.mjs", "README.txt"])
  await copyFile("demo/" + f, out + "/" + f);
await copyFile("scripts/publish-center.mjs", out + "/publish-center.mjs");
await copyFile("scripts/search-content.js", out + "/search-content.js");
await copyFile("scripts/publication-revision.js", out + "/publication-revision.js");
await copyFile("scripts/canonical-json.js", out + "/canonical-json.js");
await copyFile("scripts/screenshot-slot.js", out + "/screenshot-slot.js");
await copyFile("scripts/site-theme.js", out + "/site-theme.js");
await copyFile("scripts/logo-image.js", out + "/logo-image.js");
await copyFile("scripts/reader-frame.js", out + "/reader-frame.js");
await copyFile("scripts/reader-content.js", out + "/reader-content.js");
// The capture pages serve the screenshot command, which the portable demo does not include.
await cp("demo/sample-center", out + "/sample-center", {
  recursive: true,
  filter: (source) => !/[\\/]sample-center[\\/]pages(?:[\\/]|$)/u.test(source),
});
// The last step of the demo path opens this finished help center.
const help = await publishCenter({ center: "demo/sample-center", out: out + "/help", base: "/help/", blockOnWarnings: true, iconHref: "/assets/folio-mark-square.svg" });
if (help.blockers?.length || !help.published.length) throw Error("The sample help center did not publish.");
await rm(out + "/help/.folio-publish-manifest");
const font = "node_modules/@fontsource-variable/atkinson-hyperlegible-next/";
await copyFile(font + "LICENSE", out + "/assets/atkinson-hyperlegible-next-OFL.txt");
await copyFile(
  font + "files/atkinson-hyperlegible-next-latin-wght-normal.woff2",
  out + "/assets/atkinson-hyperlegible-next-latin-wght-normal.woff2",
);
await copyFile(
  font + "files/atkinson-hyperlegible-next-latin-wght-italic.woff2",
  out + "/assets/atkinson-hyperlegible-next-latin-wght-italic.woff2",
);
const authority = createArticleHealthLinkAuthority({
  rewrites: ["/", ...paths].map((source) => ({ source })),
  assetPaths: assets.map((a) => "assets/" + a),
  coveredNamespaces: ["/"],
});
const png = await readFile("assets/toolbar.png");
const { version: packageVersion } = JSON.parse(await readFile("package.json", "utf8"));
let revision = "unversioned";
try {
  revision = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
} catch {
  // Source archives can build without Git metadata.
}
const digest = createHash("sha256")
  .update(await readFile("guides.js"))
  .update(png)
  .digest("hex");
const result = await build({
  entryPoints: ["app.js"],
  bundle: true,
  outfile: out + "/app.js",
  metafile: true,
  minify: true,
  legalComments: "inline",
  target: ["chrome120", "safari17"],
  define: {
    __SAMPLE_WORKSPACE__: JSON.stringify(sampleWorkspace),
    __PACKAGE_VERSION__: JSON.stringify(packageVersion),
    __SOURCE_REVISION__: JSON.stringify(revision),
    __CATALOG_DIGEST__: JSON.stringify(digest),
    __TOOLBAR_PNG__: JSON.stringify(png.toString("base64")),
    __ARTICLE_HEALTH_LINK_AUTHORITY__: JSON.stringify(authority),
  },
});
// Follow the actual browser bundle, including transitive packages and nested pnpm links.
const roots = new Set();
for (const input of Object.keys(result.metafile.inputs)) {
  if (!input.replaceAll("\\", "/").includes("node_modules/")) continue;
  const file = (await realpath(input)).replaceAll("\\", "/");
  const marker = "/node_modules/";
  const markerIndex = file.lastIndexOf(marker);
  if (markerIndex === -1) continue;
  const parts = file.slice(markerIndex + marker.length).split("/");
  roots.add(
    file.slice(0, markerIndex + marker.length) +
      parts.slice(0, parts[0].startsWith("@") ? 2 : 1).join("/"),
  );
}
const notices = [];
for (const root of roots) {
  const pkg = JSON.parse(await readFile(root + "/package.json"));
  const files = (await readdir(root))
    .filter((f) => /^(licen[cs]e|notice|copying)(\.|$)/i.test(f))
    .sort();
  if (!files.length) throw Error("Missing license: " + pkg.name);
  notices.push(
    pkg.name +
      " " +
      pkg.version +
      "\n" +
      (
        await Promise.all(files.map((f) => readFile(root + "/" + f, "utf8")))
      ).join("\n"),
  );
}
await writeFile(out + "/NOTICES.txt", notices.sort().join("\n\n"));
await validateDemoAllowlist(
  out,
  JSON.parse(await readFile("demo/package-allowlist.json")),
);

// Keep the notices in source distributions synchronized with shipped dependencies.
for (const file of [
  "NOTICES.txt",
  "assets/atkinson-hyperlegible-next-OFL.txt",
  "assets/archivo-OFL.txt",
]) {
  if (!(await readFile(file)).equals(await readFile(out + "/" + file))) {
    throw Error("Review the generated notices and update " + file);
  }
}
