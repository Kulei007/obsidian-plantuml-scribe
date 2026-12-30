# PlantUML Scribe

[English](README.md)

PlantUML Scribe 是一个 Obsidian 插件：为 `.puml` / `.plantuml` / `.pu` 文件提供带实时预览的
分栏编辑器，并增强 Markdown 笔记中的 `` ```plantuml `` / `` ```puml `` 代码块——在编辑器内
渲染图表，同时提供语法高亮、智能补全与语法诊断。图表由随插件打包的官方
[`@plantuml/core`](https://www.npmjs.com/package/@plantuml/core) 引擎在本地渲染，
完全离线可用，无需 Java 或服务端。

## 功能

- **`.puml` / `.plantuml` / `.pu` 分栏编辑** —— CodeMirror 6 编辑器，带行号、折叠
  （行号后的 chevron 图标、悬停显示；支持 `{ … }` 块、关键字块、多行 `note … end note`
  与 `<style> … </style>`）、撤销历史与实时预览（默认 250ms 防抖）。
- **内置 PlantUML 引擎** —— `@plantuml/core`（TeaVM 版）+ Graphviz 布局
  （`viz-global.js`）+ 43 个内置 `!theme` 主题；离线可用，无需联网。
- **图类型工具栏** —— 15 个 PlantUML 模板（时序图、类图、用例图、活动图、状态图、
  组件图、部署图、对象图、Timing、思维导图、甘特图、WBS、JSON、YAML、Salt）。
  切换类型会先弹出确认，确认后整体替换文档；当前类型按内容自动识别。
- **Markdown 代码块** —— 阅读视图与实时预览中用引擎渲染 `` ```plantuml `` / `` ```puml ``；
  编辑器内提供注释、指令、关键字、箭头、分隔符、字符串、构造型、颜色、Creole/HTML 标签
  高亮与诊断。粘贴含 Windows 换行（CRLF）的 PlantUML 代码到代码块或 `.puml` 编辑器时
  会自动转为 LF，避免外部复制的代码每行多出空行。
- **代码块编辑界面** —— 光标位于 Markdown 笔记的 PlantUML 代码块内时，代码块右上角浮现
  「代码 / 预览」分段切换（各代码块共用同一模式）；切到预览后，使用内置引擎在编辑器右侧
  浮窗中渲染并随输入按防抖更新，滚动/缩放时自动重新定位，代码块滚出视口时隐藏。浮窗提供
  与 `.puml` 预览一致的下载（SVG / PNG 导出弹窗）与缩放 / 平移控件。
- **全屏查看** —— 鼠标悬浮 Markdown 笔记中渲染好的 PlantUML 图或 `![[diagram.puml]]`
  嵌入图时，右上角出现全屏按钮；全屏浮层使用深色遮罩，支持手型拖动平移、以
  指针为锚点的滚轮缩放（50%–400%，按缩放后的实际尺寸重绘矢量 SVG，浅色图自动加白底，
  放大始终无损清晰）、下载（SVG / PNG 导出弹窗）、重置视图（按钮、双击或 `0`）以及
  快捷键（`+`、`-`、`Esc`）。
- **更新内容** —— 插件更新并加载新版本后，会显示一次更新成功提示；点击提示中的
  「查看更新内容」时才从 GitHub 读取公开的 Release 说明。设置页的
  「关于」也提供随时查看的入口，最多展示最近 5 个正式版本的双语说明。
  首次安装不会自动弹出更新提示。
- **补全与悬浮提示** —— 图类型模板、关键字、箭头、预处理指令、`skinparam` 键/值
  （含 `skinparam xxx { BorderColor … FontSize … }` 块内属性与 `sequenceMessageAlign
  center`、`sequenceDividerFontStyle bold`、`shadowing false` 等取值）、`<style>`
  样式块（选择器、样式属性与取值高亮和补全）、
  `!theme` 主题名（43 个）以及从当前图解析出的符号（参与者、角色、类、状态、节点、
  组件、用例、对象、宏等）；补全关键词按当前图类型过滤（如时序图只提示 `participant`/`alt`
  等，活动图只提示 `start`/`fork` 等；类型尚未确定时显示全部）；输入箭头字符（`-`、`->`、
  `-->`、`<--`、`..>`、`o->` 等）会过滤为匹配的箭头候选而不是关闭浮窗；时序图提供 `== 文本 ==`
  分隔符片段；在块起始行（`group`、`alt`、`{`、活动图 `if … then` 等）回车会自动缩进下一行，
  在闭合行（`end`、`endif`、`}` 等）回车自动反缩进；悬浮符号可查看定义行。
  在 PlantUML 代码（笔记或 `.puml`）中按
  `Tab` / `Enter` / `Space` / `:` 可弹出补全；所有补全窗统一为单行样式：插入文本在左、
  友好名称右对齐、类型说明在最右。
- **链式补全** —— `note` → left of / right of / over / top of / bottom of
  （每个位置提供单行 `: 文本` 与多行 `end note` 两种选项）；
  `skinparam` → 键 → 枚举值或取色器；`!theme` → 主题列表；`!include` → 常用标准库路径；
  `!pragma` → 取值。片段（`alt/else/end`、`if/then/endif`、`participant … as …`、
  `!define` …）带 `${n:text}` 占位符，在 Markdown 笔记中可用 Tab 跳格。
- **颜色** —— 在 PlantUML 代码内输入 `#` 打开色板浮层（快速样式、完整取色器
  HEX/rgba 与不透明度、"手动输入 #"）；`#RGB` / `#RRGGBB` / `#RRGGBBAA` 字面量前显示
  内联色块，点击即可原位替换。另有「插入 PlantUML 颜色」命令。
- **语法诊断** —— PlantUML 语法错误以错误图返回，插件提取出错行号与原因，在 `.puml`
  与 Markdown 代码块中划线提示；静态检查补充：未知 `!theme`、缺失的 `!include` 文件、
  `@start`/`@end` 配对、空图等。
- **导出** —— 将当前图导出为 SVG 或 1x/2x/3x PNG，走系统「另存为」对话框（不可用时
  回退到 vault）；默认不透明背景，需要时在导出弹窗中开启「透明背景」。
- **嵌入** —— 笔记中 `![[diagram.puml]]` 在实时预览与阅读视图中渲染，图文件修改后自动刷新。
- **本地 `!include`** —— `!include ./common.puml`、`!theme mytheme from ./themes`
  会按图文件所在目录解析 vault 内的文件；不会读取 vault 之外的内容。
- **C4 标准库** —— `!include <C4/C4_Context>` 等 C4 包含开箱可用：首次使用时以纯 JSON
  数据方式下载（不执行远端代码）并缓存到插件目录 `lib/c4.json`，之后离线可用；设置页显示
  加载状态，提供「下载 / 更新」按钮与数据源 URL 配置。
- **设置页双语** —— 设置界面跟随 Obsidian 界面语言（简体中文 / English）。
- **命令**
  - `插入 PlantUML 图`：选择图类型并插入模板。
  - `新建 PlantUML 文件`：在当前笔记旁新建 `.puml` 文件。
  - `更改光标处的 PlantUML 图类型`。
  - `插入 PlantUML 颜色`。

## PlantUML 特性说明

- **`!theme`**：43 个内置主题离线可用。
- **本地 `!include`**：离线可用，仅限 vault 内（可在设置中关闭）；嵌套包含相对包含它的文件解析。
- **C4 标准库**：支持 `!include <C4/C4_Context>`、`<C4/C4_Container>`、
  `<C4/C4_Component>`、`<C4/C4_Dynamic>`、`<C4/C4_Deployment>`。首次使用时从本仓库托管的
  `stdlib/c4.json` 下载数据（失败自动回退 jsDelivr 镜像）并缓存到插件目录 `lib/c4.json`，
  之后离线可用；只下载纯 JSON 数据，不执行远端代码。其他标准库（`<archimate/...>`、
  `<kubernetes/...>` 等）暂未启用，会给出提示。
- **图表主题来源** —— 「跟随 Obsidian」按应用明暗传入 dark 标志；「仅图内主题」始终使用浅色
  基调，由图内 `!theme` / `skinparam` 决定颜色。
- **默认字体** —— 图默认按中英文回退 Obsidian 的字体设置：英文字符使用外观设置里的
  「等宽字体」，中文字符使用「正文字体」（通过 CSS 字体回退列表逐字回退）；等宽字体栈中
  本身含中文字形的字体（如 `霞鹜文楷等宽`）只作兜底，避免中文被等宽字体截走。若图中写了
  `skinparam defaultFontName`，或 `!theme` / `<style>` 自带字体，则使用指定字体。

## 安装

### 社区插件市场

1. 打开 Obsidian 的 **设置 → 第三方插件**。
2. 关闭「安全模式」（如尚未关闭），点击 **浏览** 打开社区插件市场。
3. 搜索 **PlantUML Scribe**，点击 **安装**。
4. 安装完成后点击 **启用**。

> 若在市场中暂时搜索不到，可通过下方的 BRAT 或手动方式安装；上架后即可在市场中直接安装与更新。

### BRAT 安装

在 [BRAT](https://github.com/TfTHacker/obsidian42-brat) 中添加仓库：
`Kulei007/obsidian-plantuml-scribe`。

### 手动安装

1. 下载或构建 `main.js`、`manifest.json`、`styles.css`。
2. 放入 `<Vault>/.obsidian/plugins/plantuml-scribe/`。
3. 在「设置 → 第三方插件」中启用 **PlantUML Scribe**。

## 设置

| 设置项 | 默认值 | 说明 |
|---|---|---|
| 接管 `.puml`、`.plantuml` 与 `.pu` 文件 | 开 | 用分栏编辑器打开这些文件；如由其他插件接管可关闭 |
| 预览防抖 | 250ms | 停止输入后延迟多久重新渲染预览 |
| 默认图类型 | 时序图（Sequence） | 新建文件与插入弹窗的默认选项 |
| 图表主题来源 | 跟随 Obsidian | 「跟随 Obsidian」按应用明暗渲染；「仅图内主题」不传 dark 标志 |
| 渲染对齐 | 左对齐 | Markdown 代码块与 `![[x.puml]]` 嵌入中渲染图的对齐方式（左对齐 / 居中 / 右对齐）；`.puml` 分栏预览始终自适应居中；修改后即时生效 |
| Markdown 内高亮 | 开 | 控制笔记中 PlantUML 代码块高亮 |
| Markdown 内补全 | 开 | 控制笔记中 PlantUML 代码块补全 |
| 解析 vault 内的本地 `!include` 文件 | 开 | 允许 `!include ./file.puml` 按图文件目录读取 vault 内文件 |
| C4 标准库 | 状态 + 按钮 | 显示 C4 数据是否已加载；按钮用于下载 / 更新 `lib/c4.json` |
| 标准库数据源 URL | 本仓库 `stdlib/c4.json` | C4 数据的纯 JSON 来源；默认地址失败时自动回退 jsDelivr 镜像 |
| 更新内容 | — | 「关于」中的按钮；点击后从 GitHub 查看最近最多 5 个正式版本的说明 |

设置界面跟随 Obsidian 界面语言（简体中文 / English），随应用语言自动切换。
「更新内容」是只读入口，不会自动检查或安装插件更新；只有点击按钮后才联网。

## 与其他 PlantUML 插件共存

同一时间只应有一个插件接管 `.puml` / `.plantuml` / `.pu` 扩展名；如需交还，关闭本插件的
「接管 .puml、.plantuml 与 .pu 文件」并重新加载插件即可。嵌入（`![[diagram.puml]]`）
不受接管开关影响。

## 兼容性

- 渲染使用内置 `@plantuml/core` 引擎与 Graphviz 布局，离线可用，无需 Java 或服务端。
- 引擎使 `main.js` 约 4.9MB；仅桌面端（`isDesktopOnly`）。
- 除下文「网络与隐私」所述的主动点击查看更新说明外，不向 vault 之外发送任何数据；
  本地 include 只读取 vault 内文件。

## 网络与隐私

- 插件不会在后台轮询，也不会自动检查版本。只有用户点击「查看更新内容」时，
  才通过 Obsidian 的 `requestUrl` 请求 GitHub 公开的
  `api.github.com/repos/Kulei007/obsidian-plantuml-scribe/releases` 接口。
- 请求只用于读取该插件的公开 Release 标题、正文和链接；不会发送笔记、Vault
  内容、设置或用户标识，也不需要 GitHub Token。
- 获取到的正文仅用于当前弹窗渲染。成功结果只在内存中短暂缓存（约 5 分钟），
  不会写入 `data.json` 或 Vault；仅有用于一次性更新提示的「上次已见版本」
  标记会保存到插件数据（该文件同时保存你的插件设置）。
- 请求失败、超时或响应无效时会显示降级提示，并提供前往 GitHub 的链接。
- 插件自身的更新仍由 Obsidian 或 BRAT 管理；本功能只负责查看更新说明。
- 复制图表功能仅在用户点击复制或选择格式时向系统剪贴板写入图表内容（PNG 或 SVG），
  不会读取或上传剪贴板中的其他内容。

## 开发

```bash
npm install
npm run dev        # 监听构建
npm run build      # 类型检查 + 生产构建（main.js）+ 产物自检
npm run typecheck
npm run review     # eslint（社区规则）+ preflight 检查
```

构建注意：引擎是 TeaVM 编译产物，含标签语句，esbuild 的语法/标识符压缩会破坏它
（实测 `Undefined label`），因此生产构建只做空白压缩（关闭 `minifySyntax` /
`minifyIdentifiers`）。CodeMirror 6 由 Obsidian 运行时提供。

## 致谢与第三方许可

- [PlantUML](https://plantuml.com/) 与 [`@plantuml/core`](https://www.npmjs.com/package/@plantuml/core)
  （MIT，© Arnaud Roques）—— 打包进 `main.js` 的图引擎。
- [Viz.js](https://github.com/mdaines/viz-js)（MIT，© Michael Daines）——
  Graphviz 布局，打包进 `main.js`（以目标代码形式包含 Graphviz 与 Expat）。
- [C4-PlantUML](https://github.com/plantuml-stdlib/C4-PlantUML)（MIT，
  © Ricardo Niepel, kirchsth and contributors）—— C4 标准库数据
  （`stdlib/c4.json`，v2.14.0），按需以纯 JSON 数据下载，不打进 `main.js`。
- [TeaVM](https://github.com/konsoletyper/teavm)（Apache-2.0）—— 引擎使用的 Java 转 JS 编译器。
- [CodeMirror 6](https://codemirror.net/)（MIT）—— 由 Obsidian 运行时提供（未打包）。
- [Obsidian Sample Plugin](https://github.com/obsidianmd/obsidian-sample-plugin)
  （ISC，© Dynalist Inc.）—— 本项目起始的构建脚手架。

完整许可文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 许可

[MIT](LICENSE)
