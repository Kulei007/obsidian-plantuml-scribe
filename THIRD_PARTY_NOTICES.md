# Third-Party Notices

PlantUML Scribe is licensed under the MIT License (see `LICENSE`). It uses the
following third-party software.

## Bundled into main.js

### @plantuml/core

- License: MIT (versions >= 1.2026.6; pinned here to 1.2026.10)
- Copyright (C) 2009-2024 by Arnaud Roques / PlantUML
- Source: https://github.com/plantuml/plantuml (npm: `@plantuml/core`)
- Notes: The JavaScript (TeaVM) build of the PlantUML engine. The generated
  code incorporates TeaVM (Apache-2.0, https://github.com/konsoletyper/teavm)
  runtime output. The bundled `themes.js` contains the official PlantUML theme
  definitions shipped with the package.

### Viz.js (`viz-global.js`)

- License: MIT
- Copyright (c) Michael Daines
- Source: https://github.com/mdaines/viz-js
- Notes: Graphviz layout engine compiled to JavaScript/WebAssembly. As noted in
  the file header, this distribution contains other software in object code
  form: Graphviz (https://graphviz.org) and Expat (https://libexpat.github.io);
  their respective license terms apply to those components.

## Downloaded on demand (not bundled into main.js)

### C4-PlantUML standard library data

- License: MIT
- Copyright (c) Ricardo Niepel, kirchsth and contributors
- Source: https://github.com/plantuml-stdlib/C4-PlantUML (v2.14.0, as shipped
  by the official js-plantuml bundle `c4.min.js`)
- Notes: Hosted in this repository as `stdlib/c4.json`, converted from the
  official `c4.min.js` data bundle into plain JSON by
  `scripts/build-stdlib.mjs` and downloaded on demand as data. It is not
  bundled into `main.js`, and no code from it is executed.

## Provided by Obsidian at runtime (not bundled)

### CodeMirror 6

- License: MIT
- Copyright (C) by Marijn Haverbeke and others
- Source: https://github.com/codemirror/dev

## Development scaffold

### Obsidian Sample Plugin

- License: ISC
- Copyright (C) 2020-2026 by Dynalist Inc.
- Source: https://github.com/obsidianmd/obsidian-sample-plugin
- Used as the basis for the build configuration (`esbuild.config.mjs`,
  `tsconfig.json`, manifest layout).

---

## MIT License

The copyright notices listed above apply to their respective software.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
