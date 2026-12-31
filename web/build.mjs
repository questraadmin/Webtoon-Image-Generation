// Packs the real app and its real server code into files that run inside one web page.
// Run `npm ci` in the main folder and `npm install` here first.
import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, ".."), out = join(here, "dist"), shim = n => join(here, "shims", n);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const guides = {};
for (const set of readdirSync(join(root, "instructions"), { withFileTypes: true })) if (set.isDirectory())
  for (const f of readdirSync(join(root, "instructions", set.name))) guides[`/app/instructions/${set.name}/${f}`] = readFileSync(join(root, "instructions", set.name, f), "utf8");

await build({
  entryPoints: { app: join(here, "main.tsx") }, outdir: out, bundle: true, format: "iife", target: "es2022", jsx: "automatic", legalComments: "eof",
  nodePaths: [join(root, "node_modules"), join(here, "node_modules")], assetNames: "files/[name]", loader: { ".woff2": "file", ".woff": "empty", ".ttf": "empty" }, external: ["*.jpg"],
  define: { "process.env.NODE_ENV": '"production"', fetch: "studioFetch", __GUIDES__: JSON.stringify(guides) }, inject: [shim("globals.js")],
  plugins: [{ name: "browser-parts", setup(b) { b.onResolve({ filter: /\/(raster|where)\.ts$/ }, a => ({ path: shim(a.path.match(/(raster|where)\.ts$/)[1] + ".js") })); } }],
  alias: { "node:sqlite": shim("sqlite.js"), "node:fs": shim("fs.js"), "node:fs/promises": shim("fs.js"), "node:path": shim("path.js"), "node:crypto": shim("crypto.js"), "node:timers/promises": shim("timers.js"), "next/link": shim("link.jsx"), "next/navigation": shim("navigation.js") },
});
const css = join(out, "app.css");
let sheet = readFileSync(css, "utf8");
// Keep only the icons this app names, and only the icon files that hold them.
const code = readdirSync(join(root, "src"), { recursive: true }).filter(f => /\.tsx?$/.test(f)).map(f => readFileSync(join(root, "src", f), "utf8")).join("\n"), words = new Set([...code.matchAll(/"([a-z0-9-]+)"/g)].map(m => m[1])), points = [];
sheet = sheet.replace(/^\.ti-([a-z0-9-]+):before \{\s*content: "(\\[0-9a-f]+|.)";\s*\}\n/gm, (all, name, value) => { if (!words.has(name)) return ""; points.push(value.startsWith("\\") ? parseInt(value.slice(1), 16) : value.codePointAt(0)); return all; });
sheet = sheet.replace(/@font-face \{[^}]*\}\n/g, block => {
  if (!block.includes("tabler-icons")) return block;
  const ranges = [...block.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)].map(m => [parseInt(m[1], 16), parseInt(m[2] ?? m[1], 16)]);
  if (points.some(p => ranges.some(([a, b]) => p >= a && p <= b))) return block.replace(/\?h[0-9a-f]+/, "");
  const file = join(out, block.match(/files\/[^?"]+/)[0]); if (existsSync(file)) rmSync(file);
  return "";
});
writeFileSync(css, sheet);
copyFileSync(join(here, "node_modules/sql.js/dist/sql-wasm-inline.js"), join(out, "sql.js"));
copyFileSync(join(here, "index.html"), join(out, "index.html"));
