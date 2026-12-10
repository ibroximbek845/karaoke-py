import { mkdir, readdir, copyFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const out = path.join(root, "www");
await mkdir(out, { recursive: true });

const allowed = new Set([".html", ".css", ".js", ".mjs", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".woff", ".woff2", ".ttf"]);
for (const entry of await readdir(root, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const ext = path.extname(entry.name).toLowerCase();
  if (allowed.has(ext)) {
    await copyFile(path.join(root, entry.name), path.join(out, entry.name));
  }
}
await copyFile(path.join(root, "offline.html"), path.join(out, "offline.html"));
console.log("Prepared LYRIQ web assets in www/");
