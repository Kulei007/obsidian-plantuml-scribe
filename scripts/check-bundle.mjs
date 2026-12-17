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

const MAX_MB = 8;
if (sizeMb > MAX_MB) {
  console.error(
    `Bundle check failed: ${bundle} is ${sizeMb.toFixed(2)} MB (limit ${MAX_MB} MB).`,
  );
  process.exit(1);
}

console.log(`Bundle check passed: ${bundle} parses, ${sizeMb.toFixed(2)} MB.`);
