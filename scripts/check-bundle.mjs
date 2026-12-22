// Post-build gate: the bundled main.js must parse and stay within a sane size.
// The PlantUML engine (TeaVM output) relies on labeled statements that
// esbuild's syntax minifier breaks, so a syntax check here catches any
// regression in the build flags before a release is published.
import { readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";

const bundle = "main.js";
const info = statSync(bundle);
const sizeMb = info.size / (1024 * 1024);

try {
  execFileSync(process.execPath, ["--check", bundle], { stdio: "pipe" });
} catch (error) {
  console.error(`Bundle check failed: ${bundle} does not parse.`);
  console.error(String(error.stderr ?? error.message).slice(0, 2000));
  process.exit(1);
}

// Obsidian Sync Standard plan cannot sync files larger than 5 MB; keep the
// bundle below that limit so the plugin stays sync-compatible.
const MAX_BYTES = 5 * 1024 * 1024;
if (info.size > MAX_BYTES) {
  console.error(
    `Bundle check failed: ${bundle} is ${info.size} bytes (limit ${MAX_BYTES} bytes / 5 MB).`,
  );
  process.exit(1);
}

console.log(
  `Bundle check passed: ${bundle} parses, ${sizeMb.toFixed(2)} MB (${info.size} bytes).`,
);
