// Zero-dependency Node HTTP server for fincore-edit (WASM 3.0 + JSPI).
// Serves index.html, edit.wasm, finc_host.mjs, and read-only /api/files + /api/file
// for browsing and editing the live FinCore `edit` codebase inside the browser.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const editRoot = path.resolve(__dirname, "..");
const fincHostPath = path.resolve(editRoot, "..", "finc", "runtime", "wasm", "finc_host.mjs");
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "127.0.0.1";

function listSourceFiles(dir, prefix = "", out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith(".") || ent.name === "web") continue;
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      listSourceFiles(full, rel, out);
    } else if (ent.name.endsWith(".fc") || ent.name === "finc.mod" || ent.name === "README.md") {
      out.push(rel);
    }
  }
  return out;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  // Enable SharedArrayBuffer + JSPI clean headers
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  res.setHeader("Cache-Control", "no-store");

  if (url.pathname === "/" || url.pathname === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(fs.readFileSync(path.join(__dirname, "index.html")));
    return;
  }
  if (url.pathname === "/edit.wasm") {
    res.writeHead(200, { "Content-Type": "application/wasm" });
    res.end(fs.readFileSync(path.join(__dirname, "edit.wasm")));
    return;
  }
  if (url.pathname === "/finc_lsp.wasm") {
    res.writeHead(200, { "Content-Type": "application/wasm" });
    res.end(fs.readFileSync(path.join(__dirname, "finc_lsp.wasm")));
    return;
  }
  if (url.pathname === "/lsp_worker.mjs") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    res.end(fs.readFileSync(path.join(__dirname, "lsp_worker.mjs")));
    return;
  }
  if (url.pathname === "/finc_host.mjs") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    res.end(fs.readFileSync(fincHostPath));
    return;
  }
  if (url.pathname === "/api/files") {
    const files = listSourceFiles(editRoot).sort();
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(files.join("\n") + "\n");
    return;
  }
  if (url.pathname === "/api/file") {
    const rel = url.searchParams.get("path") || "";
    const resolved = path.resolve(editRoot, rel);
    if (!resolved.startsWith(editRoot + path.sep) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(fs.readFileSync(resolved));
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found");
});

server.listen(PORT, HOST, () => {
  console.log(`fincore-edit (WASM 3.0 + JSPI) running at http://${HOST}:${PORT}/`);
});
