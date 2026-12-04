// Serve the static app locally; production GitHub Pages does not run this Node process.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

// Keep this local preview server's port configurable without any extra packages.
const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4173);
const MIME_TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };

// Block local-only files and folders from being served by the preview server.
function isPrivateFile(file) {
  const name = path.basename(file);
  return name === ".env" || name.startsWith(".env.") || name === ".admin-auth.json" || file.split(path.sep).includes(".git");
}

// Serve a path only when it resolves inside this project folder.
function serveFile(requestUrl, response) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(requestUrl, "http://localhost").pathname); }
  catch { response.writeHead(400); return response.end("Invalid path"); }
  const target = path.resolve(ROOT, `.${pathname === "/" ? "/index.html" : pathname}`);
  if ((!target.startsWith(ROOT + path.sep) && target !== path.join(ROOT, "index.html")) || isPrivateFile(target)) {
    response.writeHead(404); return response.end("Not found");
  }
  fs.readFile(target, (error, content) => {
    if (error) { response.writeHead(404); return response.end("Not found"); }
    const noCache = ["index.html", "admin.html", "app.js", "admin.js", "supabase-config.js", "supabase-client.js", "service-worker.js"].includes(path.basename(target));
    response.writeHead(200, { "Content-Type": MIME_TYPES[path.extname(target)] || "application/octet-stream", "Cache-Control": noCache ? "no-cache" : "public, max-age=3600" });
    response.end(content);
  });
}

// Keep the Node server as a simple local static preview; Supabase calls run in the browser.
http.createServer((request, response) => serveFile(request.url, response))
  .listen(PORT, () => console.log(`Daily Moriah preview: http://localhost:${PORT}`));
