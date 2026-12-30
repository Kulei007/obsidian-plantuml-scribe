# PlantUML Scribe

[中文说明](README.zh-CN.md)

An Obsidian plugin that turns `.puml` / `.plantuml` / `.pu` files into a split
editor with live preview, and adds rendering, highlighting, completion and
diagnostics for `` ```plantuml `` / `` ```puml `` code blocks in Markdown
notes. Rendering uses the official [`@plantuml/core`](https://www.npmjs.com/package/@plantuml/core)
engine bundled into the plugin — fully local, offline, no Java or server.

## Features

- **Split editor for `.puml` / `.plantuml` / `.pu`** — CodeMirror 6 editor with
  line numbers, folding (chevron gutter after the line numbers, revealed on
  hover; covers `{ … }` blocks, keyword blocks, multi-line `note … end note`
  and `<style> … </style>`), undo history and a live preview (250 ms debounce
  by default).
- **Bundled PlantUML engine** — `@plantuml/core` (TeaVM build) + Graphviz
  layout (`viz-global.js`) + 43 built-in `!theme` themes. No network needed;
  the engine renders in the app process.
- **Diagram type toolbar** — 15 PlantUML templates (sequence, class, use case,
  activity, state, component, deployment, object, timing, mindmap, gantt, WBS,
  JSON, YAML, Salt). Switching the type replaces the whole document after a
  confirmation dialog; the current type is detected from the document.
- **Markdown code blocks** — `` ```plantuml `` and `` ```puml `` fences are
  rendered in reading view and Live Preview, highlighted inside the editor
  (comments, directives, keywords, arrows, dividers, strings, stereotypes,
  colors, Creole/HTML tags) and diagnosed inline. Pasting code with Windows
  (CRLF) line endings into a fence or the `.puml` editor converts them to LF,
  so externally copied code does not gain extra blank lines.
- **Code block editing UI** — while the cursor is inside a PlantUML fence in a
  Markdown editor, a `Code` / `Preview` segmented toggle floats at the block's
  top-right corner (the mode is shared across blocks). In preview mode the
  diagram renders into a floating panel on the right with the bundled engine
  and updates as you type (debounced), repositioning on scroll and hiding when
  the block leaves the viewport. The panel offers the same download (SVG / PNG
  through the export dialog) and zoom / pan controls as the `.puml` preview.
- **Fullscreen viewer** — hover a rendered PlantUML block in a Markdown note
  or an `![[diagram.puml]]` embed to reveal a fullscreen button at the
  top-right corner. Clicking it opens a dark lightbox with
  grab-to-pan dragging, pointer-anchored wheel zoom (50%–400%) rendered as a
  lossless vector SVG at the actual zoomed size (light-palette diagrams get a
  white background), a download button (SVG / PNG through the export dialog),
  a reset-view button (also double-click or `0`) and keyboard shortcuts (`+`,
  `-`, `Esc`).
- **Release notes** — after the plugin updates and a new version loads, a
  one-time notice offers to show what changed. Clicking **View what's new**
  fetches public release notes from GitHub only at that moment. The
  **About** section in Settings offers the same view at any time,
  with up to the 5 most recent stable releases shown in Chinese or English.
  Fresh installs do not show an automatic update notice.
- **Completion and hover** — diagram templates, keywords, arrows, preprocessor
  directives, `skinparam` keys/values (including `skinparam xxx { BorderColor
  … FontSize … }` block properties and values such as `sequenceMessageAlign
  center`, `sequenceDividerFontStyle bold`, `shadowing false`), `<style>`
  blocks (selectors, style properties and values highlighted and completed),
  `!theme` names (43 themes) and symbols
  parsed from the current diagram (participants, actors, classes, states,
  nodes, components, use-cases, objects, macros …). Keyword candidates are
  filtered by the current diagram type (e.g. `participant`/`alt` only in
  sequence diagrams, `start`/`fork` only in activity diagrams; the full list
  is offered while the type is not yet known). Typing arrow characters
  (`-`, `->`, `-->`, `<--`, `..>`, `o->`, …) filters to matching arrows
  instead of closing the popup. Sequence diagrams also offer
  the `== text ==` divider snippet, and pressing Enter after a block opener
  (`group`, `alt`, `{`, activity `if … then`, …) indents the next line while
  closing lines (`end`, `endif`, `}` …) outdent. Hover a symbol to see where
  it is defined. Press `Tab`, `Enter`, `Space` or `:` inside PlantUML code
  (notes or `.puml`) to open completion. Every completion window uses the same
  single-row popup: inserted text on the left, friendly name right-aligned,
  item type at the far right.
- **Chained completion** — `note` → left of / right of / over / top of /
  bottom of, each available as single-line (`: text`) or multi-line
  (`end note`); `skinparam` → key → enumerated values or the color picker;
  `!theme` → theme list; `!include` → common standard-library paths;
  `!pragma` → pragma values. Snippets (`alt/else/end`, `if/then/endif`,
  `participant … as …`, `!define` …) carry `${n:text}` placeholders that Tab
  walks through in Markdown notes.
- **Colors** — type `#` inside PlantUML code to open the swatch menu (quick
  styles, full picker with HEX/rgba fields and opacity, or "Type # manually").
  Inline swatches appear before `#RGB` / `#RRGGBB` / `#RRGGBBAA` literals and
  replace them in place. The `Insert PlantUML color` command is also available.
- **Diagnostics** — PlantUML reports syntax errors by rendering an error image;
  the plugin extracts the offending line and message, underlining it in `.puml`
  and Markdown fences. Static checks add: unknown `!theme`, missing `!include`
  files, `@start`/`@end` pairing and empty diagrams.
- **Export** — save the current diagram as SVG or 1x/2x/3x PNG through the
  native "Save as" dialog (falls back to the vault). Exports use an opaque
  background by default; enable Transparent background in the dialog when
  needed.
- **Embeds** — `![[diagram.puml]]` renders in Live Preview and reading view and
  refreshes when the diagram file changes.
- **Local `!include`** — `!include ./common.puml` and
  `!theme mytheme from ./themes` resolve files inside the vault (relative to
  the diagram). Files outside the vault are never read.
- **C4 standard library** — `!include <C4/C4_Context>` (and the other C4
  includes) works out of the box: the first use downloads the C4 data as pure
  JSON (no code is executed) and caches it at
  `<plugin folder>/lib/c4.json`; later renders work offline. Settings show the
  load status, offer a manual Download/update button, and let you change the
  data source URL.
- **Localized settings** — the settings UI follows Obsidian's language
  (English and Simplified Chinese).
- **Commands**
  - `Insert PlantUML diagram` — pick a type and insert a template block.
  - `New PlantUML file` — create an `.puml` file next to the active note.
  - `Change PlantUML diagram type at cursor`.
  - `Insert PlantUML color` — pick a color and insert its hex value.

## Notes on PlantUML features

- **`!theme`** works offline with the 43 bundled themes.
- **Local `!include`** works offline, inside the vault only (toggle in
  settings). Nested includes are resolved relative to the including file.
- **C4 standard library** — `!include <C4/C4_Context>`, `<C4/C4_Container>`,
  `<C4/C4_Component>`, `<C4/C4_Dynamic>` and `<C4/C4_Deployment>` are supported.
  The data is fetched on first use from the hosted `stdlib/c4.json` in this
  repository (falling back to the jsDelivr mirror) and cached in the plugin
  folder under `lib/c4.json`, so it works offline afterwards. Only pure JSON
  data is downloaded — remote code is never executed. Other standard libraries
  (`<archimate/...>`, `<kubernetes/...>`, …) are not available yet and show an
  info hint.
- **Diagram theme source** — `Follow Obsidian` passes a dark flag matching the
  app appearance; `Diagram theme only` keeps the light palette so `!theme` /
  `skinparam` decide all colors.
- **Default font** — diagrams mix Obsidian's fonts by script by default: Latin
  characters use the `Monospace font` appearance setting, while Chinese / CJK
  characters use the `Text font` setting (through a CSS font fallback list).
  Monospace fonts that themselves contain CJK glyphs (e.g. `霞鹜文楷等宽`) are
  only used as a last resort so Chinese keeps the text font. If the diagram
  sets `skinparam defaultFontName` — or a `!theme` / `<style>` supplies a
  font — that font is used instead.

## Installation

### Community plugins

1. Open Obsidian **Settings → Community plugins**.
2. Turn off Restricted mode (if it is still on), then select **Browse**.
3. Search for **PlantUML Scribe** and select **Install**.
4. Select **Enable** once the installation finishes.

> If the plugin is not yet listed in the directory, use BRAT or a manual install below; once listed, it can be installed and updated directly from the marketplace.

### BRAT

Add `Kulei007/obsidian-plantuml-scribe` in [BRAT](https://github.com/TfTHacker/obsidian42-brat).

### Manual

1. Download or build `main.js`, `manifest.json` and `styles.css`.
2. Copy them into `<vault>/.obsidian/plugins/plantuml-scribe/`.
3. Enable **PlantUML Scribe** in **Settings → Community plugins**.

## Settings

| Setting | Default | Description |
|---|---|---|
| Take over `.puml`, `.plantuml` and `.pu` files | On | Open these files in the split editor. Turn off if another plugin should own them. |
| Preview debounce | 250 ms | Delay before the preview re-renders after typing. |
| Default diagram type | Sequence | Used for new files and to preselect the insert dialog. |
| Diagram theme source | Follow Obsidian | `Follow Obsidian` uses app dark/light; `Diagram theme only` renders without the dark flag. |
| Diagram alignment | Left | Alignment of rendered diagrams inside Markdown code blocks and `![[x.puml]]` embeds (`Left` / `Center` / `Right`); the `.puml` split preview always fits and centers. Applies immediately. |
| Highlight PlantUML blocks in Markdown | On | Toggles fence highlighting in notes. |
| Complete PlantUML blocks in Markdown | On | Toggles fence completion in notes. |
| Resolve local `!include` files from the vault | On | Lets `!include ./file.puml` read vault files relative to the diagram. |
| C4 standard library | status + button | Shows whether C4 data is loaded; the button downloads or updates `lib/c4.json`. |
| Standard library data source URL | this repo's `stdlib/c4.json` | Pure JSON source for the C4 data; the default falls back to the jsDelivr mirror automatically. |
| What's new | — | A button under **About**; on click, fetches notes for up to the 5 most recent stable releases from GitHub |

The settings UI follows Obsidian's interface language (English or Simplified
Chinese) and switches automatically with the app language.
**What's new** is read-only: it never checks for or installs plugin updates and
only goes online when the button is clicked.

## Coexistence with other PlantUML plugins

Only one plugin should own the `.puml` / `.plantuml` / `.pu` extensions at a
time. To hand them back, turn off **Take over .puml, .plantuml and .pu files**
and reload the plugin. Embeds (`![[diagram.puml]]`) keep working regardless of
the takeover setting.

## Compatibility

- Rendering uses the bundled `@plantuml/core` engine and Graphviz layout —
  offline, no Java, no server.
- The bundled engine adds about 4.9 MB to `main.js`; the plugin is desktop only
  (`isDesktopOnly`).
- Apart from the on-demand release-notes request described under **Network &
  privacy**, no data leaves your vault. Local includes read only files inside
  the vault.

## Network & privacy

- The plugin does not poll in the background or check versions automatically.
  Only when the user clicks **View what's new** does it use Obsidian's
  `requestUrl` to fetch the public
  `api.github.com/repos/Kulei007/obsidian-plantuml-scribe/releases` endpoint.
- The request only reads this plugin's public release titles, bodies and
  links. It does not send notes, vault contents, settings or user identifiers,
  and does not need a GitHub token.
- Fetched notes are used only to render the dialog. Successful responses are
  cached briefly in memory (about 5 minutes); notes are never written to
  `data.json` or the vault. Only a last-seen version marker for the one-time
  update notice is stored in the plugin data file, which also holds the
  plugin's settings.
- Failed, timed-out or malformed responses show a fallback message with a link
  to GitHub.
- The plugin's own updates remain managed by Obsidian or BRAT. This feature
  only displays release notes.
- The copy-diagram feature writes the diagram (PNG or SVG) to the system
  clipboard only when the user clicks copy or selects a format. It does not
  read or upload other clipboard contents.

## Development

```bash
npm install
npm run dev        # watch build
npm run build      # typecheck + production build (main.js) + bundle check
npm run typecheck
npm run review     # eslint (community rules) + preflight gates
```

Notes on the build: the engine is TeaVM-compiled code using labeled statements
that esbuild's syntax/identifier minifiers break, so the production build only
minifies whitespace (`minifySyntax` / `minifyIdentifiers` stay off).
CodeMirror 6 packages remain runtime externals provided by Obsidian.

## Acknowledgements

- [PlantUML](https://plantuml.com/) and [`@plantuml/core`](https://www.npmjs.com/package/@plantuml/core)
  (MIT, © Arnaud Roques) — the diagram engine bundled into `main.js`.
- [Viz.js](https://github.com/mdaines/viz-js) (MIT, © Michael Daines) —
  Graphviz layout, bundled into `main.js` (contains Graphviz and Expat in
  object code form).
- [C4-PlantUML](https://github.com/plantuml-stdlib/C4-PlantUML) (MIT,
  © Ricardo Niepel, kirchsth and contributors) — C4 standard library data
  (`stdlib/c4.json`, v2.14.0), downloaded on demand as plain JSON data; it is
  not bundled into `main.js`.
- [TeaVM](https://github.com/konsoletyper/teavm) (Apache-2.0) — the
  Java-to-JavaScript compiler used for the engine.
- [CodeMirror 6](https://codemirror.net/) (MIT) — editor framework, provided by
  Obsidian at runtime (not bundled).
- [Obsidian Sample Plugin](https://github.com/obsidianmd/obsidian-sample-plugin)
  (ISC, © Dynalist Inc.) — build scaffold this project started from.

Full license texts are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE)
