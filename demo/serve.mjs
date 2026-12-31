import { guidePaths } from "./routes.mjs";
import { createServer } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const csp = "default-src 'self'; base-uri 'none'; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; img-src 'self' data: blob:; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'";
const mimeTypes = Object.freeze({
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
});

export const safePackagePath = (requestTarget, packageRoot = root) => {
  const rawPath = String(requestTarget || "/").split("?", 1)[0];
  let pathname;
  try {
    pathname = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (pathname.includes("\0") || pathname.split("/").includes("..")) return null;
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const candidate = resolve(packageRoot, relative);
  const boundary = `${resolve(packageRoot)}${sep}`;
  return candidate.startsWith(boundary) ? candidate : null;
};

export const createDemoServer = ({ packageRoot = root } = {}) => createServer(async (request, response) => {
  const headers = {
    "Content-Security-Policy": csp,
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };
  const target = request.url.split("?")[0];
  const path = safePackagePath(guidePaths.includes(target) ? "/" : request.url, packageRoot);
  if (!path || !["GET", "HEAD"].includes(request.method || "")) {
    response.writeHead(path ? 405 : 404, headers);
    response.end(path ? "Method not allowed" : "Not found");
    return;
  }
  try {
    // Published help center links name a folder, so serve the page inside it.
    const file = (await stat(path)).isDirectory() ? resolve(path, "index.html") : path;
    // A link inside the folder can point anywhere, so check where the file really is.
    const realFile = await realpath(file);
    const inside = relative(await realpath(packageRoot), realFile);
    if (!inside || inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) throw new Error("outside_package");
    if (!(await stat(realFile)).isFile()) throw new Error("not_file");
    const body = await readFile(realFile);
    response.writeHead(200, { ...headers, "Content-Type": mimeTypes[extname(file).toLowerCase()] || "application/octet-stream" });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    response.writeHead(404, headers);
    response.end("Not found");
  }
});

const parsePortArg = (argv) => {
  for (let i = 2; i < argv.length; i += 1) {
    let raw = null;
    if (argv[i] === "--port") raw = argv[i + 1];
    else if (argv[i].startsWith("--port=")) raw = argv[i].slice("--port=".length);
    if (raw === null) continue;
    const trimmed = String(raw ?? "").trim();
    if (!trimmed) return 4173;
    const requestedPort = Number(trimmed);
    return Number.isInteger(requestedPort) && requestedPort >= 0 && requestedPort <= 65535
      ? requestedPort
      : 4173;
  }
  return 4173;
};

const isMain = import.meta.main ?? (process.argv[1]
  && import.meta.url === pathToFileURL(await realpath(process.argv[1]).catch(() => resolve(process.argv[1]))).href);
if (isMain) {
  const port = parsePortArg(process.argv);
  const server = createDemoServer();
  server.listen(port, "127.0.0.1", () => {
    const address = server.address();
    const activePort = address && typeof address === "object" ? address.port : port;
    process.stdout.write(`Minimus Folio portable demo: http://127.0.0.1:${activePort}/\n`);
  });
}
