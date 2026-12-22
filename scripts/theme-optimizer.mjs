import { readFile } from "node:fs/promises";
import vm from "node:vm";

const REF_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const REF_RADIX = 64;
const MAX_REFERENCE = REF_RADIX * REF_RADIX;

function jsonLiteral(value) {
  return JSON.stringify(value)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Rebuilds `@plantuml/core/themes.js` with a smaller footprint while keeping
 * the exact same runtime theme strings semantics:
 * - blank lines / trailing whitespace are removed;
 * - frontmatter keeps only name / display_name / description (the plugin's
 *   theme picker and the engine only use these);
 * - themes are stored as a shared line dictionary plus compact per-theme
 *   two-character line references and expanded synchronously at load time.
 */
export function optimizeThemesSource(source) {
  const sandbox = {};
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { timeout: 2000 });
  const themes = sandbox.PLANTUML_THEMES;
  if (!themes || typeof themes !== "object") {
    throw new Error("theme-optimizer: PLANTUML_THEMES was not registered");
  }

  const trimTheme = (theme) => {
    const lines = theme
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const open = lines.indexOf("---");
    const close = lines.indexOf("---", 1);
    if (open === 0 && close > 0) {
      const meta = lines
        .slice(1, close)
        .filter((line) => /^(name|display_name|description):/.test(line));
      lines.splice(1, close - 1, ...meta);
    }
    return lines.join("\n");
  };

  const dictionary = [];
  const lineIndex = new Map();
  const references = {};

  for (const [name, body] of Object.entries(themes)) {
    let encoded = "";
    for (const line of trimTheme(body).split("\n")) {
      let index = lineIndex.get(line);
      if (index === undefined) {
        index = dictionary.length;
        if (index >= MAX_REFERENCE) {
          throw new Error(
            `theme-optimizer: too many unique theme lines (${index + 1}); max ${MAX_REFERENCE}`,
          );
        }
        lineIndex.set(line, index);
        dictionary.push(line);
      }
      encoded +=
        REF_ALPHABET[Math.floor(index / REF_RADIX)] +
        REF_ALPHABET[index % REF_RADIX];
    }
    references[name] = encoded;
  }

  return [
    "(function(){",
    "var g=typeof globalThis!=='undefined'?globalThis:(typeof self!=='undefined'?self:this);",
    `var d=${jsonLiteral(dictionary)};`,
    `var r=${jsonLiteral(references)};`,
    `var a=${JSON.stringify(REF_ALPHABET)};`,
    "function e(s){var o=[];for(var i=0;i<s.length;i+=2)o.push(d[a.indexOf(s[i])*64+a.indexOf(s[i+1])]);return o.join('\\n');}",
    "var m=g.PLANTUML_THEMES=g.PLANTUML_THEMES||{};",
    "for(var k in r)m[k]=e(r[k]);",
    "})();",
    "",
  ].join("\n");
}

export async function loadOptimizedThemes(themeFilePath) {
  const source = await readFile(themeFilePath, "utf8");
  return optimizeThemesSource(source);
}
