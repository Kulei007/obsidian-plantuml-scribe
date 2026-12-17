# Standard library data (`stdlib/`)

This folder hosts the standard-library data files that the plugin downloads on
demand. They are **not** bundled into `main.js`.

## `c4.json`

- Library: C4-PlantUML (`c4`), version 2.14.0
- License: MIT (© Ricardo Niepel, kirchsth and contributors)
- Source: <https://github.com/plantuml-stdlib/C4-PlantUML>, taken from the
  official js-plantuml bundle
  <https://plantuml.github.io/plantuml/js-plantuml/c4.min.js>
- Contents: `{ lib, info, json, files, source }`, where `files` maps C4 include
  names (`c4_context`, `c4_container`, …, 37 entries) to their line arrays.
  These are the values the official bundle assigns to
  `window.PLANTUML_STDLIB.c4`, `PLANTUML_STDLIB_INFO.c4` and
  `PLANTUML_STDLIB_JSON.c4`.

### Regenerating

```bash
node scripts/build-stdlib.mjs --lib=c4
# or from a local copy of the official bundle:
node scripts/build-stdlib.mjs --lib=c4 --input=path/to/c4.min.js
```

The script runs the official data-assignment bundle in a Node `vm` sandbox
(no network access inside the sandbox) and writes the plain JSON payload.

### How the plugin uses it

On the first diagram that references `<C4/...>`, the plugin downloads this
JSON over `requestUrl` (default: raw GitHub URL of this file, falling back to
the jsDelivr mirror), validates it, registers the data with the PlantUML
engine globals and caches the file at
`<vault config>/plugins/plantuml-scribe/lib/c4.json`. Later renders read the
cache and work offline. Only pure JSON data is fetched — no remote code is
executed. The data source URL can be changed in the plugin settings.
