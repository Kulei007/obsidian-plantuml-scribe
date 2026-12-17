// Converts an official PlantUML stdlib script bundle (<lib>.min.js, a pure
// data-assignment IIFE such as c4.min.js) into a plain JSON payload that the
// plugin downloads as data (no remote code execution):
//   { lib, info, json, files, source }
// Usage: node scripts/build-stdlib.mjs [--lib=c4] [--input=path/to/<lib>.min.js]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { runInNewContext } from "node:vm";

const arg = (name, fallback) => {
  const hit = process.argv.find((value) => value.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const lib = arg("lib", "c4").toLowerCase();
const sourceUrl = `https://plantuml.github.io/plantuml/js-plantuml/${lib}.min.js`;
const input = arg("input", "");

let code;
if (input) {
  code = readFileSync(input, "utf8");
} else {
  const response = await fetch(sourceUrl);
  if (!response.ok) {
    throw new Error(`Failed to download ${sourceUrl}: HTTP ${response.status}`);
  }
  code = await response.text();
}

const sandbox = { window: {} };
sandbox.self = sandbox.window;
sandbox.globalThis = sandbox.window;
runInNewContext(code, sandbox, { timeout: 10000 });

const w = sandbox.window;
const files = w.PLANTUML_STDLIB?.[lib];
const info = w.PLANTUML_STDLIB_INFO?.[lib] ?? {};
const json = w.PLANTUML_STDLIB_JSON?.[lib] ?? {};

if (!files || typeof files !== "object" || Array.isArray(files)) {
  throw new Error(`Bundle ${input || sourceUrl} did not register PLANTUML_STDLIB.${lib}`);
}
for (const [name, content] of Object.entries(files)) {
  const isLines = Array.isArray(content) && content.every((line) => typeof line === "string");
  const isText = typeof content === "string";
  if (!isLines && !isText) {
    throw new Error(`Unexpected entry ${name} in ${lib} stdlib bundle`);
  }
}

const payload = { lib, info, json, files, source: sourceUrl };
const outFile = resolve("stdlib", `${lib}.json`);
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(payload));

console.log(
  `Wrote ${outFile} (${Buffer.byteLength(JSON.stringify(payload))} bytes, ` +
    `${Object.keys(files).length} files, version ${info.version ?? "?"}, license ${info.license ?? "?"})`,
);
