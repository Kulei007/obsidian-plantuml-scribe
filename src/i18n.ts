import { moment } from "obsidian";
import type { DiagramTemplate } from "./templates";
import {
  ARROW_INFO,
  DIRECTIVE_INFO,
  KEYWORD_INFO,
  PRAGMA_VALUES,
  skinparamKeyInfo,
  styleKeyInfo,
  type TermInfo,
} from "./analysis/plantuml-catalog";

const EN = {
  "command.insertDiagram": "Insert PlantUML diagram",
  "command.newFile": "New PlantUML file",
  "command.changeType": "Change PlantUML diagram type at cursor",
  "command.insertColor": "Insert PlantUML color",
  "ribbon.newFile": "New PlantUML diagram",
  "fileMenu.newPlantUml": "New PlantUML diagram",
  "blockEditor.mode": "Code block view",
  "blockEditor.codeOnly": "Code",
  "blockEditor.livePreview": "Preview",
  "blockEditor.loading": "Rendering…",
  "blockEditor.empty": "Diagram is empty.",
  "toolbar.viewMode": "View mode",
  "toolbar.modeCode": "Code",
  "toolbar.modeSplit": "Split",
  "toolbar.modePreview": "Preview",
  "split.resize": "Resize code and preview panes",
  "split.resetHint": "Drag to resize panes; double-click to reset to 1:1",
  "toolbar.download": "Download",
  "editor.wrapLines": "Wrap lines",
  "editor.noWrapLines": "No wrap",

  "notice.takeOverEnabled": "PlantUML Scribe now handles .puml, .plantuml and .pu files.",
  "notice.takeOverDisabled": "PlantUML Scribe released .puml, .plantuml and .pu files.",
  "notice.takeOverCannotRelease":
    "This Obsidian version cannot release extensions at runtime. Reload PlantUML Scribe to apply the setting.",
  "notice.takeOverReleaseFailed":
    "Could not release the extensions. Reload PlantUML Scribe to apply the setting.",
  "notice.reloadUnavailable":
    "Reload PlantUML Scribe from Settings → Community plugins, or restart Obsidian.",
  "notice.reloadFailed":
    "Could not reload automatically. Reload it from Settings → Community plugins.",
  "notice.colorOutsideFence": "Place the cursor inside a PlantUML code block.",
  "update.notice.description":
    "Updated successfully. View what's new in this version.",
  "update.notice.view": "View what's new",
  "update.notice.dismiss": "Dismiss",

  "updates.title": "What's new",
  "updates.subtitle.updated": "Updated to {version}",
  "updates.subtitle.recent":
    "Up to the 5 most recent stable releases from GitHub.",
  "updates.loading": "Fetching release notes…",
  "updates.unavailable":
    "Release notes are unavailable right now. Please view them on GitHub.",
  "updates.currentVersion": "Current version",
  "updates.openGithub": "View full release notes on GitHub",
  "updates.close": "Close",

  "modal.typePlaceholder": "Select a PlantUML diagram type...",
  "confirm.title": "Replace the whole diagram?",
  "confirm.body":
    "The current content will be replaced with the {type} template. You can undo this change afterward.",
  "confirm.replace": "Replace",
  "confirm.cancel": "Cancel",

  "export.title": "Export diagram",
  "export.preview": "Preview",
  "export.format": "Format",
  "export.size": "Size",
  "export.transparent": "Transparent background",
  "export.cancel": "Cancel",
  "export.button": "Export",
  "export.saveTitle": "Save diagram",
  "export.filterSvg": "SVG files",
  "export.filterPng": "PNG files",
  "export.empty": "Nothing to export.",
  "export.done": "Exported to {path}",
  "export.failed": "Export failed: {message}",
  "export.decodeFailed": "SVG image decode failed.",
  "export.pngEncodeFailed": "PNG encoding failed.",
  "export.canvasUnavailable": "Canvas 2D is unavailable.",

  "copy.button": "Copy diagram",
  "copy.buttonPng": "Copy as PNG (2×, white background)",
  "copy.buttonSvg": "Copy as SVG vector image",
  "copy.menuLabel": "Choose copy format",
  "copy.menuTitle": "Copy diagram",
  "copy.png": "PNG",
  "copy.pngDetail": "2× resolution · white background",
  "copy.svg": "SVG",
  "copy.svgDetail": "White background · vector · scales without blur",
  "copy.copying": "Copying…",
  "copy.copiedPng": "Copied PNG (2×, white background)",
  "copy.copiedSvg": "Copied SVG (white background, vector)",
  "copy.failed": "Copy failed: {message}",
  "copy.clipboardUnavailable": "Clipboard access is unavailable in this environment.",

  "preview.zoomIn": "Zoom in",
  "preview.zoomOut": "Zoom out",
  "preview.reset": "Reset view",
  "preview.loading": "Rendering…",
  "preview.errorLine": "Line {line}",
  "preview.renderError": "PlantUML render error: {message}",

  "fullscreen.open": "View fullscreen",
  "fullscreen.close": "Close fullscreen",
  "fullscreen.zoomHint": "Wheel: zoom · Drag: pan · Double-click: 1×/2×",
  "fullscreen.escHint": "ESC to exit",

  "color.title": "Pick a color",
  "color.cancel": "Cancel",
  "color.insert": "Insert",
  "color.invalid": "Enter a hex color, like #ff8800 or #ff880080.",
  "color.pickFromHash": "Pick a color…",
  "color.moreColors": "More colors…",
  "color.literalHash": "Type # manually",
  "color.quickStyles": "Quick styles",
  "color.standardColors": "Standard colors",
  "color.alpha": "Opacity",
  "color.editSwatch": "Change color",
  "completion.colorDetail": "PlantUML color",
  "completion.colorPickerItem": "Choose a color…",

  "completion.templateDetail": "Insert diagram template",
  "completion.keywordDetail": "PlantUML keyword",
  "completion.arrowDetail": "PlantUML arrow",
  "completion.activityArrow": "Activity arrow style",
  "completion.divider": "Sequence divider (== text ==)",
  "completion.directiveDetail": "Preprocessor directive",
  "completion.skinparamKey": "Skinparam key",
  "completion.skinparamValue": "Skinparam value",
  "completion.styleBlock": "Style block { }",
  "completion.styleClassDetail": "Custom style class",
  "completion.styleClassNew": "New style class",
  "completion.stereotypeTag": "Custom style tag",
  "completion.hideTarget": "hide/show target",
  "completion.hideTail": "hide/show option",
  "completion.themeDetail": "PlantUML theme",
  "completion.pragmaValue": "Pragma value",
  "completion.includeStdlib": "Standard library (not enabled)",
  "completion.includeC4": "C4 standard library (downloaded on demand)",
  "completion.localFileDetail": "Vault file",
  "completion.themeDirDetail": "Vault folder",
  "completion.notePosition": "Note position",
  "completion.noteMultiLine": "Multi-line (end note)",
  "completion.refPosition": "Reference position",
  "completion.refMultiLine": "Multi-line (end ref)",
  "completion.symbolDetail": "{kind} · line {line}",
  "hover.definition": "Defined as {kind} · line {line}",

  "embed.missing": "Could not find {path}.",
  "embed.empty": "Diagram is empty.",
  "block.empty": "PlantUML diagram is empty.",
  "block.errorTitle": "PlantUML error",

  "diagnostics.syntaxError": "PlantUML: {message}",
  "diagnostics.unknownTheme": 'Unknown theme "{name}".',
  "diagnostics.themeSourceInfo":
    'Theme "{name}" is applied; the app theme still controls the dark flag. Switch "Diagram theme source" to "Diagram theme only" to ignore it.',
  "diagnostics.startMissingEnd": "Missing @end tag for this @start block.",
  "diagnostics.endMismatch": "End tag does not match the opening tag ({detail}).",
  "diagnostics.endWithoutStart": "@end without a matching @start.",
  "diagnostics.multiStart": "Another @start appears before the previous diagram was closed.",
  "diagnostics.emptyDiagram": "This diagram is empty.",
  "diagnostics.includeMissing": 'Could not find included file "{path}".',
  "diagnostics.styleTagUnsupported":
    '"{element}" does not support the custom style tag "{tag}".',
  "diagnostics.stdlibDisabled":
    "Only the C4 standard library (downloaded on demand) is available; <{name}> is not supported in this version.",
  "diagnostics.engineFailed": "PlantUML engine error: {message}",

  "settings.takeOver.name": "Take over .puml, .plantuml and .pu files",
  "settings.takeOver.desc":
    "Open .puml, .plantuml and .pu files in PlantUML Scribe's split editor. Turn this off if another PlantUML plugin should handle these files.",
  "settings.group.preview": "Preview",
  "settings.group.markdownEditor": "Markdown editor",
  "settings.group.engine": "Includes and engine",
  "settings.group.diagnostics": "Diagnostics",
  "settings.group.maintenance": "Maintenance",
  "settings.group.updates": "About",
  "settings.version.name": "Current version",
  "settings.status.name": "Extension status",
  "settings.status.active": "PlantUML Scribe currently handles .puml, .plantuml and .pu files.",
  "settings.status.inactive":
    "PlantUML Scribe currently does not handle .puml, .plantuml or .pu files.",
  "settings.status.reloadHint": " Reload the plugin to apply the pending change.",
  "settings.debounce.name": "Preview debounce",
  "settings.debounce.desc":
    "Delay before re-rendering the preview after you stop typing, in milliseconds.",
  "settings.defaultType.name": "Default diagram type",
  "settings.defaultType.desc":
    "Used for new PlantUML files and preselected when inserting a diagram.",
  "settings.themeSource.name": "Diagram theme source",
  "settings.themeSource.desc":
    'Follow Obsidian: the preview uses the app light/dark appearance (dark mode colors in dark theme). Diagram theme only: renders with the light palette and lets !theme / skinparam inside the diagram decide the colors.',
  "settings.themeSource.obsidian": "Follow Obsidian (default)",
  "settings.themeSource.diagram": "Diagram theme only",
  "settings.alignment.name": "Diagram alignment",
  "settings.alignment.desc":
    "Alignment of rendered diagrams inside Markdown code blocks and ![[x.puml]] embeds. The .puml split-preview pane always fits and centers. Takes effect immediately.",
  "settings.alignment.left": "Left",
  "settings.alignment.center": "Center",
  "settings.alignment.right": "Right",
  "settings.mdHighlight.name": "Highlight PlantUML blocks in Markdown",
  "settings.mdHighlight.desc": "Applies to open notes after the next edit.",
  "settings.mdCompletion.name": "Complete PlantUML blocks in Markdown",
  "settings.mdCompletion.desc": "Applies to open notes after the next edit.",
  "settings.include.name": "Resolve local !include files from the vault",
  "settings.include.desc":
    "Lets !include ./file.puml and !theme name from ./themes read files inside this vault (relative to the diagram). Files outside the vault are never read.",
  "settings.engine.name": "PlantUML engine",
  "settings.engine.desc":
    "Bundled @plantuml/core (local rendering, offline) with Graphviz layout and 43 bundled themes. The C4 standard library is downloaded on demand as data.",
  "settings.stdlib.name": "C4 standard library",
  "settings.stdlib.statusLoaded": "Status: loaded and available.",
  "settings.stdlib.statusMissing":
    "Status: not downloaded yet (cache path: {path}). It downloads automatically the first time a diagram uses !include <C4/...>.",
  "settings.stdlib.statusError": "Status: last download failed: {message}",
  "settings.stdlib.download": "Download / update",
  "settings.stdlib.sourceName": "Standard library data source URL",
  "settings.stdlib.sourceDesc":
    "URL of the hosted c4.json data (pure JSON, no code is executed). The default points to this plugin's repository and falls back to the jsDelivr mirror automatically. Data is cached in the plugin folder under lib/c4.json.",
  "notice.stdlibDownloaded": "C4 standard library downloaded and cached.",
  "notice.stdlibDownloadFailed":
    "Could not download the C4 standard library: {message}",
  "settings.diagnostics.name": "Syntax diagnostics",
  "settings.diagnostics.desc":
    "Uses the bundled PlantUML engine error image plus static checks (tags, theme, includes).",
  "settings.reload.name": "Reload PlantUML Scribe",
  "settings.reload.desc":
    "Apply extension ownership changes, or hand the extensions back to another plugin.",
  "settings.reload.button": "Reload",
  "settings.updates.name": "What's new",
  "settings.updates.desc":
    "View release notes for up to the 5 most recent versions. Fetched from GitHub when you click, so an internet connection is required.",
  "settings.updates.button": "View what's new",
} as const;

export type MessageKey = keyof typeof EN;

const ZH_CN: Record<MessageKey, string> = {
  "command.insertDiagram": "插入 PlantUML 图",
  "command.newFile": "新建 PlantUML 文件",
  "command.changeType": "更改光标处的 PlantUML 图类型",
  "command.insertColor": "插入 PlantUML 颜色",
  "ribbon.newFile": "新建 PlantUML 图",
  "fileMenu.newPlantUml": "新建 PlantUML 图",
  "blockEditor.mode": "代码块视图",
  "blockEditor.codeOnly": "代码",
  "blockEditor.livePreview": "预览",
  "blockEditor.loading": "渲染中…",
  "blockEditor.empty": "图为空。",
  "toolbar.viewMode": "视图模式",
  "toolbar.modeCode": "代码",
  "toolbar.modeSplit": "分屏",
  "toolbar.modePreview": "预览",
  "split.resize": "调整代码与预览分屏大小",
  "split.resetHint": "拖动调整分屏大小；双击恢复 1:1",
  "toolbar.download": "下载",
  "editor.wrapLines": "换行显示",
  "editor.noWrapLines": "不换行",

  "notice.takeOverEnabled": "PlantUML Scribe 已接管 .puml、.plantuml 与 .pu 文件。",
  "notice.takeOverDisabled": "PlantUML Scribe 已释放 .puml、.plantuml 与 .pu 文件。",
  "notice.takeOverCannotRelease":
    "当前 Obsidian 版本不支持运行时释放扩展名，请重新加载 PlantUML Scribe 以应用设置。",
  "notice.takeOverReleaseFailed":
    "释放扩展名失败，请重新加载 PlantUML Scribe 以应用设置。",
  "notice.reloadUnavailable":
    "请在「设置 → 第三方插件」中重新加载 PlantUML Scribe，或重启 Obsidian。",
  "notice.reloadFailed":
    "自动重新加载失败，请在「设置 → 第三方插件」中手动重新加载。",
  "notice.colorOutsideFence": "请将光标放在 PlantUML 代码块内。",
  "update.notice.description": "已更新成功。查看本次版本的更新内容。",
  "update.notice.view": "查看更新内容",
  "update.notice.dismiss": "关闭",

  "updates.title": "更新内容",
  "updates.subtitle.updated": "已更新到 {version}",
  "updates.subtitle.recent": "最近最多 5 个正式版本（来自 GitHub）。",
  "updates.loading": "正在获取更新内容…",
  "updates.unavailable": "暂时无法获取更新内容，请前往 GitHub 查看",
  "updates.currentVersion": "当前版本",
  "updates.openGithub": "在 GitHub 查看完整发布说明",
  "updates.close": "关闭",

  "modal.typePlaceholder": "选择 PlantUML 图类型…",
  "confirm.title": "替换整个图？",
  "confirm.body": "当前内容将被替换为「{type}」模板，替换后仍可撤销。",
  "confirm.replace": "替换",
  "confirm.cancel": "取消",

  "export.title": "导出图表",
  "export.preview": "预览",
  "export.format": "格式",
  "export.size": "大小",
  "export.transparent": "透明背景",
  "export.cancel": "取消",
  "export.button": "导出",
  "export.saveTitle": "保存图表",
  "export.filterSvg": "SVG 文件",
  "export.filterPng": "PNG 文件",
  "export.empty": "没有可导出的内容。",
  "export.done": "已导出到 {path}",
  "export.failed": "导出失败：{message}",
  "export.decodeFailed": "SVG 图片解码失败。",
  "export.pngEncodeFailed": "PNG 编码失败。",
  "export.canvasUnavailable": "Canvas 2D 不可用。",

  "copy.button": "复制图表",
  "copy.buttonPng": "复制为 PNG（2×，白色背景）",
  "copy.buttonSvg": "复制为 SVG 矢量图",
  "copy.menuLabel": "选择复制格式",
  "copy.menuTitle": "复制图表",
  "copy.png": "PNG",
  "copy.pngDetail": "2× 高清 · 白色背景",
  "copy.svg": "SVG",
  "copy.svgDetail": "白底 · 矢量图 · 任意缩放不失真",
  "copy.copying": "正在复制…",
  "copy.copiedPng": "已复制 PNG（2×，白底）",
  "copy.copiedSvg": "已复制 SVG（白底矢量图）",
  "copy.failed": "复制失败：{message}",
  "copy.clipboardUnavailable": "当前环境无法访问剪贴板。",

  "preview.zoomIn": "放大",
  "preview.zoomOut": "缩小",
  "preview.reset": "重置视图",
  "preview.loading": "渲染中…",
  "preview.errorLine": "第 {line} 行",
  "preview.renderError": "PlantUML 渲染错误：{message}",

  "fullscreen.open": "全屏查看",
  "fullscreen.close": "关闭全屏",
  "fullscreen.zoomHint": "滚轮缩放 · 拖拽平移 · 双击 1×/2×",
  "fullscreen.escHint": "ESC 退出",

  "color.title": "选择颜色",
  "color.cancel": "取消",
  "color.insert": "插入",
  "color.invalid": "请输入十六进制颜色，如 #ff8800 或 #ff880080。",
  "color.pickFromHash": "选择颜色…",
  "color.moreColors": "更多颜色…",
  "color.literalHash": "手动输入 #",
  "color.quickStyles": "快速样式",
  "color.standardColors": "标准颜色",
  "color.alpha": "不透明度",
  "color.editSwatch": "点击修改颜色",
  "completion.colorDetail": "PlantUML 颜色",
  "completion.colorPickerItem": "选择颜色…",

  "completion.templateDetail": "插入图类型模板",
  "completion.keywordDetail": "PlantUML 关键字",
  "completion.arrowDetail": "PlantUML 箭头",
  "completion.activityArrow": "活动图箭头样式",
  "completion.divider": "时序分隔符（== 文本 ==）",
  "completion.directiveDetail": "预处理指令",
  "completion.skinparamKey": "skinparam 参数",
  "completion.skinparamValue": "skinparam 取值",
  "completion.styleBlock": "样式块 { }",
  "completion.styleClassDetail": "自定义样式类",
  "completion.styleClassNew": "新建样式类",
  "completion.stereotypeTag": "自定义样式标签",
  "completion.hideTarget": "隐藏/显示目标",
  "completion.hideTail": "隐藏/显示选项",
  "completion.themeDetail": "PlantUML 主题",
  "completion.pragmaValue": "pragma 取值",
  "completion.includeStdlib": "标准库（当前未启用）",
  "completion.includeC4": "C4 标准库（按需下载）",
  "completion.localFileDetail": "库内文件",
  "completion.themeDirDetail": "库内文件夹",
  "completion.notePosition": "Note 位置",
  "completion.noteMultiLine": "多行（end note）",
  "completion.refPosition": "引用块位置",
  "completion.refMultiLine": "多行（end ref）",
  "completion.symbolDetail": "{kind} · 第 {line} 行",
  "hover.definition": "定义：{kind} · 第 {line} 行",

  "embed.missing": "找不到 {path}。",
  "embed.empty": "图为空。",
  "block.empty": "PlantUML 图为空。",
  "block.errorTitle": "PlantUML 错误",

  "diagnostics.syntaxError": "PlantUML：{message}",
  "diagnostics.unknownTheme": "未知主题「{name}」。",
  "diagnostics.themeSourceInfo":
    "已应用主题「{name}」；当前主题来源为「跟随 Obsidian」，应用明暗仍会影响配色。如需完全按图内主题渲染，请切换为「仅图内主题」。",
  "diagnostics.startMissingEnd": "此 @start 块缺少对应的 @end 结束标签。",
  "diagnostics.endMismatch": "@end 标签与开头的 @start 不匹配（{detail}）。",
  "diagnostics.endWithoutStart": "@end 没有对应的 @start。",
  "diagnostics.multiStart": "上一个图尚未闭合又出现了 @start。",
  "diagnostics.emptyDiagram": "图为空。",
  "diagnostics.includeMissing": "找不到被包含的文件「{path}」。",
  "diagnostics.styleTagUnsupported":
    "「{element}」不支持自定义样式标签「{tag}」。",
  "diagnostics.stdlibDisabled":
    "当前版本仅支持按需下载 C4 标准库，未启用 <{name}>。",
  "diagnostics.engineFailed": "PlantUML 引擎错误：{message}",

  "settings.takeOver.name": "接管 .puml、.plantuml 与 .pu 文件",
  "settings.takeOver.desc":
    "使用分栏编辑器打开 .puml、.plantuml 与 .pu 文件；如需由其他 PlantUML 插件接管，请关闭此项。",
  "settings.group.preview": "预览",
  "settings.group.markdownEditor": "Markdown 编辑器",
  "settings.group.engine": "包含与引擎",
  "settings.group.diagnostics": "诊断",
  "settings.group.maintenance": "维护",
  "settings.group.updates": "关于",
  "settings.version.name": "当前版本",
  "settings.status.name": "扩展名状态",
  "settings.status.active": "PlantUML Scribe 当前接管 .puml、.plantuml 与 .pu 文件。",
  "settings.status.inactive": "PlantUML Scribe 当前未接管 .puml、.plantuml 或 .pu 文件。",
  "settings.status.reloadHint": " 重新加载插件后生效。",
  "settings.debounce.name": "预览防抖",
  "settings.debounce.desc": "停止输入后延迟多少毫秒重新渲染预览。",
  "settings.defaultType.name": "默认图类型",
  "settings.defaultType.desc": "用于新建 PlantUML 文件，并在插入图时作为默认选项。",
  "settings.themeSource.name": "图表主题来源",
  "settings.themeSource.desc":
    "跟随 Obsidian：预览跟随应用的明暗外观（暗色主题下使用深色配色）；仅图内主题：始终使用浅色基调，由图内 !theme / skinparam 决定颜色。",
  "settings.themeSource.obsidian": "跟随 Obsidian（默认）",
  "settings.themeSource.diagram": "仅图内主题",
  "settings.alignment.name": "渲染对齐",
  "settings.alignment.desc":
    "Markdown 代码块与 ![[x.puml]] 嵌入中渲染图的对齐方式；.puml 分栏预览始终自适应居中。修改后即时生效。",
  "settings.alignment.left": "左对齐",
  "settings.alignment.center": "居中",
  "settings.alignment.right": "右对齐",
  "settings.mdHighlight.name": "Markdown 内高亮",
  "settings.mdHighlight.desc": "对已打开的笔记在下一次编辑后生效。",
  "settings.mdCompletion.name": "Markdown 内补全",
  "settings.mdCompletion.desc": "对已打开的笔记在下一次编辑后生效。",
  "settings.include.name": "解析 vault 内的本地 !include 文件",
  "settings.include.desc":
    "允许 !include ./file.puml 与 !theme name from ./themes 读取当前 vault 内（相对图文件）的文件；不会读取 vault 之外的内容。",
  "settings.engine.name": "PlantUML 引擎",
  "settings.engine.desc":
    "内置 @plantuml/core（本地渲染、离线可用），含 Graphviz 布局与 43 个内置主题；C4 标准库按需下载数据。",
  "settings.stdlib.name": "C4 标准库",
  "settings.stdlib.statusLoaded": "状态：已加载，可用。",
  "settings.stdlib.statusMissing":
    "状态：尚未下载（缓存位置：{path}）。首次在图中使用 !include <C4/...> 时自动下载。",
  "settings.stdlib.statusError": "状态：上次下载失败：{message}",
  "settings.stdlib.download": "下载 / 更新",
  "settings.stdlib.sourceName": "标准库数据源 URL",
  "settings.stdlib.sourceDesc":
    "托管 c4.json 数据的地址（纯 JSON，不执行代码）。默认指向本插件仓库，使用默认地址时会自动回退到 jsDelivr 镜像。数据缓存到插件目录的 lib/c4.json。",
  "notice.stdlibDownloaded": "C4 标准库已下载并缓存。",
  "notice.stdlibDownloadFailed": "C4 标准库下载失败：{message}",
  "settings.diagnostics.name": "语法诊断",
  "settings.diagnostics.desc":
    "使用内置 PlantUML 引擎的错误图与静态检查（标签配对、主题、包含）。",
  "settings.reload.name": "重新加载 PlantUML Scribe",
  "settings.reload.desc": "应用扩展名归属变更，或将扩展名交还其他插件。",
  "settings.reload.button": "重新加载",
  "settings.updates.name": "更新内容",
  "settings.updates.desc":
    "查看最近最多 5 个版本的更新说明；点击后从 GitHub 获取，需要联网。",
  "settings.updates.button": "查看更新内容",
};

export type LocaleId = "en" | "zh-cn";

let cachedLocale: LocaleId | null = null;

export function getLocale(): LocaleId {
  if (cachedLocale) return cachedLocale;

  let locale = "en";
  try {
    locale = moment.locale() || "en";
  } catch {
    locale = "en";
  }

  cachedLocale = locale.toLowerCase().startsWith("zh") ? "zh-cn" : "en";
  return cachedLocale;
}

export function t(
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const dictionary = getLocale() === "zh-cn" ? ZH_CN : EN;
  let text: string = dictionary[key] ?? EN[key] ?? key;

  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }

  return text;
}

export function templateLabel(template: DiagramTemplate): string {
  return getLocale() === "zh-cn" ? template.zhLabel : template.label;
}

function localize(info: TermInfo | undefined, fallback: string): string {
  if (!info) return fallback;
  return getLocale() === "zh-cn" ? info.zh : info.en;
}

export function keywordDetail(keyword: string): string {
  return localize(KEYWORD_INFO[keyword], keyword);
}

export function arrowDetail(arrow: string): string {
  return localize(ARROW_INFO[arrow], arrow);
}

export function directiveDetail(directive: string): string {
  const term = directive.startsWith("!") ? directive : `!${directive}`;
  return localize(DIRECTIVE_INFO[term] ?? KEYWORD_INFO[term], term);
}

export function skinparamDetail(key: string): string {
  return localize(skinparamKeyInfo(key), key);
}

export function styleDetail(key: string): string {
  return localize(styleKeyInfo(key) ?? skinparamKeyInfo(key), key);
}

export function pragmaDetail(value: string): string {
  const info = PRAGMA_VALUES.find((item) => item.value === value);
  if (!info) return value;
  return getLocale() === "zh-cn" ? info.zh : info.en;
}

const SYMBOL_KIND_INFO: Record<string, TermInfo> = {
  participant: { zh: "参与者", en: "Participant" },
  actor: { zh: "角色", en: "Actor" },
  boundary: { zh: "边界对象", en: "Boundary" },
  control: { zh: "控制对象", en: "Control" },
  entity: { zh: "实体", en: "Entity" },
  database: { zh: "数据库", en: "Database" },
  collections: { zh: "集合对象", en: "Collections" },
  queue: { zh: "队列对象", en: "Queue" },
  class: { zh: "类", en: "Class" },
  abstract: { zh: "抽象类", en: "Abstract class" },
  interface: { zh: "接口", en: "Interface" },
  enum: { zh: "枚举", en: "Enum" },
  struct: { zh: "结构体", en: "Struct" },
  annotation: { zh: "注解", en: "Annotation" },
  exception: { zh: "异常", en: "Exception" },
  metaclass: { zh: "元类", en: "Metaclass" },
  stereotype: { zh: "构造型", en: "Stereotype" },
  usecase: { zh: "用例", en: "Use case" },
  component: { zh: "组件", en: "Component" },
  node: { zh: "节点", en: "Node" },
  artifact: { zh: "制品", en: "Artifact" },
  cloud: { zh: "云", en: "Cloud" },
  folder: { zh: "文件夹", en: "Folder" },
  frame: { zh: "框架", en: "Frame" },
  storage: { zh: "存储", en: "Storage" },
  card: { zh: "卡片", en: "Card" },
  agent: { zh: "代理", en: "Agent" },
  rectangle: { zh: "矩形", en: "Rectangle" },
  file: { zh: "文件", en: "File" },
  stack: { zh: "栈", en: "Stack" },
  package: { zh: "包", en: "Package" },
  namespace: { zh: "命名空间", en: "Namespace" },
  state: { zh: "状态", en: "State" },
  object: { zh: "对象", en: "Object" },
  map: { zh: "映射", en: "Map" },
  member: { zh: "成员", en: "Member" },
  define: { zh: "宏", en: "Define" },
  lane: { zh: "泳道", en: "Lane" },
};

export function symbolKindLabel(kind: string): string {
  const info = SYMBOL_KIND_INFO[kind];
  if (!info) return kind;
  return getLocale() === "zh-cn" ? info.zh : info.en;
}
