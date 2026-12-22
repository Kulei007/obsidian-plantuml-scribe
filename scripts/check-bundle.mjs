// Post-build gate: the bundled main.js must parse and stay under the 8 MiB
// hard limit. Exceeding the 5 MiB Obsidian Sync Standard single-file limit is
// reported as a warning so the build still succeeds while the risk stays visible.
// The PlantUML engine (TeaVM output) relies on labeled statements that
// esbuild's syntax minifier breaks, so a syntax check here catches any
// regression in the build flags before a release is published.
import { readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";

const bundle = "main.js";
const info = statSync(bundle);
const sizeMiB = info.size / (1024 * 1024);

try {
  execFileSync(process.execPath, ["--check", bundle], { stdio: "pipe" });
} catch (error) {
  console.error(`Bundle check failed: ${bundle} does not parse.`);
  console.error(String(error.stderr ?? error.message).slice(0, 2000));
  process.exit(1);
}

const MAX_BYTES = 8 * 1024 * 1024;
const SYNC_LIMIT_BYTES = 5 * 1024 * 1024;
if (info.size > MAX_BYTES) {
  console.error(
    `Bundle check failed: ${bundle} is ${info.size} bytes (${sizeMiB.toFixed(2)} MiB; limit 8 MiB / ${MAX_BYTES} bytes).`,
  );
  process.exit(1);
}

if (info.size > SYNC_LIMIT_BYTES) {
  console.warn(
    `Bundle warning: ${bundle} is ${info.size} bytes (${sizeMiB.toFixed(2)} MiB), exceeding the 5 MiB Obsidian Sync Standard limit (${SYNC_LIMIT_BYTES} bytes); sync may be unavailable.`,
  );
}

console.log(
  `Bundle check passed: ${bundle} parses, ${sizeMiB.toFixed(2)} MiB (${info.size} bytes).`,
);
