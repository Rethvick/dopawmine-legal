// Local preview that finds pages the way GitHub Pages does: /privacy serves privacy.html and /blog/ serves blog/index.html.
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.argv[2] ?? 8790);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".xml": "application/xml", ".txt": "text/plain", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".mp4": "video/mp4", ".glb": "model/gltf-binary" };
const isFile = path => statSync(path, { throwIfNoEntry: false })?.isFile();

createServer((request, response) => {
  const path = join(root, normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname)));
  const found = [path, `${path}.html`, join(path, "index.html")].find(isFile);
  if (!found) return response.writeHead(404).end("Not found");
  response.writeHead(200, { "Content-Type": types[extname(found)] ?? "application/octet-stream", "Cache-Control": "no-store" });
  createReadStream(found).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
