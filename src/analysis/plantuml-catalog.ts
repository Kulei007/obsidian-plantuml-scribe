export interface TermInfo {
  zh: string;
  en: string;
}

/** Keyword catalog with bilingual completion details. Order drives suggestions. */
export const KEYWORD_INFO: Record<string, TermInfo> = {
  // Common
  title: { zh: "设置图表标题", en: "Set the diagram title" },
  caption: { zh: "图表下方的说明文字", en: "Caption below the diagram" },
  header: { zh: "页眉文字", en: "Page header text" },
  footer: { zh: "页脚文字", en: "Page footer text" },
  legend: { zh: "图例块开始（需配 endlegend）", en: "Start legend block (close with endlegend)" },
  endlegend: { zh: "图例块结束", en: "End legend block" },
  scale: { zh: "缩放比例或尺寸", en: "Scale factor or size" },
  skinparam: { zh: "设置样式参数", en: "Set a style parameter" },
  "<style>": { zh: "样式块开始（需配 </style>）", en: "Start style block (close with </style>)" },
  sprite: { zh: "定义图标精灵", en: "Define a sprite" },
  hide: { zh: "隐藏元素（空成员/圆圈等）", en: "Hide elements (empty members, circles …)" },
  show: { zh: "显示元素", en: "Show elements" },
  remove: { zh: "移除未连接的类", en: "Remove unlinked classes" },
  "left to right direction": { zh: "从左到右布局", en: "Left-to-right layout" },
  "top to bottom direction": { zh: "从上到下布局", en: "Top-to-bottom layout" },
  "hide empty description": { zh: "隐藏空描述区域", en: "Hide empty description areas" },

  // Sequence
  participant: { zh: "时序图：声明参与者", en: "Sequence: declare participant" },
  actor: { zh: "声明角色（小人图标）", en: "Declare an actor (stick figure)" },
  boundary: { zh: "时序图：边界对象", en: "Sequence: boundary object" },
  control: { zh: "时序图：控制对象", en: "Sequence: control object" },
  entity: { zh: "时序图：实体对象", en: "Sequence: entity object" },
  database: { zh: "声明数据库", en: "Declare a database" },
  collections: { zh: "时序图：集合对象", en: "Sequence: collections object" },
  queue: { zh: "时序图：队列对象", en: "Sequence: queue object" },
  as: { zh: "为元素指定别名", en: "Give an element an alias" },
  order: { zh: "时序图：指定参与者顺序", en: "Sequence: set participant order" },
  activate: { zh: "时序图：激活生命线", en: "Sequence: activate lifeline" },
  deactivate: { zh: "时序图：取消激活", en: "Sequence: deactivate lifeline" },
  destroy: { zh: "时序图：销毁参与者", en: "Sequence: destroy participant" },
  create: { zh: "时序图：创建参与者", en: "Sequence: create participant" },
  return: { zh: "时序图：返回消息", en: "Sequence: return message" },
  alt: { zh: "条件分支块（需配 else/end）", en: "Conditional block (else/end)" },
  else: { zh: "分支的另一路径", en: "Alternate branch" },
  opt: { zh: "可选块（需配 end）", en: "Optional block (close with end)" },
  loop: { zh: "循环块（需配 end）", en: "Loop block (close with end)" },
  par: { zh: "并行块（需配 else/end）", en: "Parallel block (else/end)" },
  and: { zh: "并行/分支连接的另一种写法", en: "Alternate branch separator" },
  group: { zh: "分组块（需配 end）", en: "Group block (close with end)" },
  break: {
    zh: "break：时序图中断块（需配 end）；活动图中跳出 repeat 循环",
    en: "break: break block in sequence (close with end); leave a repeat loop in activity",
  },
  critical: { zh: "关键区段块（需配 end）", en: "Critical section block (close with end)" },
  ref: { zh: "引用其它图（ref over ...）", en: "Reference another diagram (ref over …)" },
  note: {
    zh: "注释：left/right/top/bottom of 或 over；活动图用 left:/right:",
    en: "Note: left/right/top/bottom of or over; activity diagrams use left:/right:",
  },
  "floating note": { zh: "活动图：浮动注释（floating note）", en: "Activity: floating note" },
  hnote: { zh: "六边形注释", en: "Hexagonal note" },
  rnote: { zh: "矩形注释", en: "Rectangle note" },
  end: {
    zh: "结束当前块（alt/opt/loop/group 等）；活动图中结束活动",
    en: "Close block (alt/opt/loop/group …); end the activity in activity diagrams",
  },
  box: { zh: "参与者分组框（需配 end box）", en: "Participant box (close with end box)" },
  link: { zh: "时序图：给参与者加链接", en: "Sequence: link a participant" },
  autonumber: { zh: "时序图：消息自动编号", en: "Sequence: auto-number messages" },

  // Class
  class: { zh: "声明类", en: "Declare a class" },
  "abstract class": { zh: "声明抽象类", en: "Declare an abstract class" },
  abstract: { zh: "抽象元素修饰符", en: "Abstract modifier" },
  interface: { zh: "声明接口", en: "Declare an interface" },
  enum: { zh: "声明枚举", en: "Declare an enum" },
  struct: { zh: "声明结构体", en: "Declare a struct" },
  annotation: { zh: "声明注解", en: "Declare an annotation" },
  exception: { zh: "声明异常类", en: "Declare an exception" },
  metaclass: { zh: "声明元类", en: "Declare a metaclass" },
  stereotype: { zh: "声明构造型", en: "Declare a stereotype" },
  extends: { zh: "继承关系", en: "Inheritance relation" },
  implements: { zh: "实现关系", en: "Implementation relation" },
  namespace: { zh: "命名空间（需配 end）", en: "Namespace (close with end)" },
  package: { zh: "包（类/组件图配 end；活动图用 { } 分组）", en: "Package (end in class/component diagrams; { } group in activity)" },
  together: { zh: "将一组元素排在一起", en: "Group elements together" },

  // Use case / component / deployment
  usecase: { zh: "用例", en: "Use case" },
  component: { zh: "组件", en: "Component" },
  rectangle: { zh: "矩形区域（活动图可用 { } 分组）", en: "Rectangle (or { } activity group)" },
  node: { zh: "部署图：节点", en: "Deployment: node" },
  artifact: { zh: "部署图：制品", en: "Deployment: artifact" },
  cloud: { zh: "部署图：云", en: "Deployment: cloud" },
  folder: { zh: "部署图：文件夹", en: "Deployment: folder" },
  frame: { zh: "部署图：框架", en: "Deployment: frame" },
  storage: { zh: "部署图：存储", en: "Deployment: storage" },
  card: { zh: "卡片（部署图，或活动图 { } 分组）", en: "Card (deployment, or { } activity group)" },
  agent: { zh: "部署图：代理", en: "Deployment: agent" },
  file: { zh: "部署图：文件", en: "Deployment: file" },
  stack: { zh: "部署图：栈", en: "Deployment: stack" },

  // Activity
  start: { zh: "活动图：开始节点", en: "Activity: start node" },
  stop: { zh: "活动图：结束节点", en: "Activity: stop node" },
  if: { zh: "活动图：条件判断（需配 then/endif）", en: "Activity: condition (then/endif)" },
  then: { zh: "活动图：if 分支（then）", en: "Activity: if branch (then)" },
  elseif: { zh: "活动图：否则如果", en: "Activity: else if" },
  endif: { zh: "活动图：结束条件判断", en: "Activity: end if" },
  while: { zh: "活动图：循环（需配 endwhile）", en: "Activity: while loop (endwhile)" },
  endwhile: { zh: "活动图：结束 while 循环", en: "Activity: end while loop" },
  repeat: { zh: "活动图：repeat 循环", en: "Activity: repeat loop" },
  backward: { zh: "活动图：回退动作", en: "Activity: backward action" },
  fork: { zh: "活动图：分叉（需配 end fork）", en: "Activity: fork (end fork)" },
  again: { zh: "活动图：fork again", en: "Activity: fork again" },
  split: { zh: "活动图：分隔（需配 end split）", en: "Activity: split (end split)" },
  partition: { zh: "活动图：分区（{ } 分组）", en: "Activity: partition ({ } group)" },
  swimlane: { zh: "活动图：泳道", en: "Activity: swimlane" },
  detach: { zh: "活动图：分离流程", en: "Activity: detach flow" },
  kill: { zh: "活动图：终止流程", en: "Activity: kill flow" },
  label: { zh: "活动图：标签", en: "Activity: label" },
  goto: { zh: "活动图：跳转", en: "Activity: goto label" },
  switch: {
    zh: "活动图：多分支选择（switch / case / endswitch）",
    en: "Activity: switch (case / endswitch)",
  },
  case: { zh: "活动图：switch 的 case 分支", en: "Activity: case branch of switch" },
  endswitch: { zh: "活动图：结束 switch", en: "Activity: end switch" },

  // State
  state: { zh: "声明状态", en: "Declare a state" },

  // Object
  object: { zh: "声明对象", en: "Declare an object" },
  map: { zh: "声明映射（map）", en: "Declare a map" },

  // Mindmap / Gantt / WBS
  "left side": { zh: "思维导图：左侧分支", en: "Mindmap: left side branches" },
  "right side": { zh: "思维导图：右侧分支", en: "Mindmap: right side branches" },
  "project starts": { zh: "甘特图：项目开始日期", en: "Gantt: project start date" },
  lasts: { zh: "甘特图：任务持续时长", en: "Gantt: task duration" },
  starts: { zh: "甘特图：任务开始时间", en: "Gantt: task start" },
  ends: { zh: "甘特图：任务结束时间", en: "Gantt: task end" },
  happens: { zh: "甘特图：任务发生在某日", en: "Gantt: task happens on a day" },
  today: { zh: "甘特图：设置今天日期", en: "Gantt: set today's date" },
  weekday: { zh: "甘特图：工作日设置", en: "Gantt: working weekdays" },
  calendar: { zh: "甘特图：日历设置", en: "Gantt: calendar" },
  close: { zh: "甘特图：关闭某天", en: "Gantt: close a day" },
  lang: { zh: "设置语言", en: "Set language" },

  // Timing
  robust: { zh: "定时图：稳健状态（robust）", en: "Timing: robust state" },
  concise: { zh: "定时图：紧凑状态（concise）", en: "Timing: concise state" },
  clock: { zh: "定时图：时钟信号（clock）", en: "Timing: clock signal" },
  binary: { zh: "定时图：二进制信号（binary）", en: "Timing: binary signal" },
};

export const KEYWORDS = Object.keys(KEYWORD_INFO);

/** Keywords valid in every diagram kind (or across most diagram kinds). */
const COMMON_KEYWORDS = new Set([
  "title",
  "caption",
  "header",
  "footer",
  "legend",
  "endlegend",
  "scale",
  "skinparam",
  "<style>",
  "sprite",
  "hide",
  "show",
  "left to right direction",
  "top to bottom direction",
  "as",
  "note",
]);

/** Kind-specific keywords per PlantUML diagram type. */
const KEYWORDS_BY_KIND: Record<string, string[]> = {
  sequence: [
    "participant",
    "actor",
    "boundary",
    "control",
    "entity",
    "database",
    "collections",
    "queue",
    "order",
    "activate",
    "deactivate",
    "destroy",
    "create",
    "return",
    "alt",
    "else",
    "opt",
    "loop",
    "par",
    "and",
    "group",
    "break",
    "critical",
    "ref",
    "hnote",
    "rnote",
    "end",
    "box",
    "link",
    "autonumber",
  ],
  class: [
    "class",
    "abstract class",
    "abstract",
    "interface",
    "enum",
    "struct",
    "annotation",
    "exception",
    "metaclass",
    "stereotype",
    "extends",
    "implements",
    "namespace",
    "package",
    "together",
    "entity",
    "remove",
  ],
  usecase: ["actor", "usecase", "rectangle", "package", "together"],
  component: [
    "component",
    "interface",
    "node",
    "artifact",
    "cloud",
    "database",
    "folder",
    "frame",
    "storage",
    "card",
    "agent",
    "rectangle",
    "file",
    "stack",
    "package",
    "namespace",
    "together",
  ],
  deployment: [
    "component",
    "interface",
    "node",
    "artifact",
    "cloud",
    "database",
    "folder",
    "frame",
    "storage",
    "card",
    "agent",
    "rectangle",
    "file",
    "stack",
    "package",
    "namespace",
    "together",
  ],
  activity: [
    "start",
    "stop",
    "end",
    "floating note",
    "if",
    "then",
    "elseif",
    "else",
    "endif",
    "while",
    "endwhile",
    "repeat",
    "backward",
    "fork",
    "again",
    "split",
    "partition",
    "package",
    "rectangle",
    "card",
    "swimlane",
    "detach",
    "kill",
    "label",
    "goto",
    "group",
    "switch",
    "case",
    "endswitch",
    "break",
  ],
  state: ["state", "hide empty description"],
  object: ["object", "map"],
  mindmap: ["left side", "right side"],
  gantt: [
    "project starts",
    "lasts",
    "starts",
    "ends",
    "happens",
    "today",
    "weekday",
    "calendar",
    "close",
    "lang",
  ],
  timing: ["robust", "concise", "clock", "binary"],
  wbs: [],
  salt: [],
  json: [],
  yaml: [],
};

/**
 * Keywords applicable to the given diagram kind. Unknown/empty kinds return
 * the full list; known kinds return common keywords plus the kind's own.
 */
export function keywordsForKind(kind: string): string[] {
  const normalized = (kind || "").toLowerCase();
  if (!normalized || normalized === "unknown") return [...KEYWORDS];
  const specific = KEYWORDS_BY_KIND[normalized];
  if (!specific) return [...KEYWORDS];
  const allowed = new Set<string>([...COMMON_KEYWORDS, ...specific]);
  return KEYWORDS.filter((keyword) => allowed.has(keyword));
}

/** Arrow catalog with bilingual details. */
export const ARROW_INFO: Record<string, TermInfo> = {
  "->": { zh: "实线消息箭头", en: "Solid message arrow" },
  "-->": { zh: "虚线消息箭头", en: "Dashed message arrow" },
  "->>": { zh: "实线开放箭头（异步）", en: "Solid open arrow (async)" },
  "-->>": { zh: "虚线开放箭头（异步）", en: "Dashed open arrow (async)" },
  "<-": { zh: "左向实线箭头", en: "Left solid arrow" },
  "<--": { zh: "左向虚线箭头", en: "Left dashed arrow" },
  "<<-": { zh: "左向实线开放箭头", en: "Left solid open arrow" },
  "<<--": { zh: "左向虚线开放箭头", en: "Left dashed open arrow" },
  "o->": { zh: "圆点起点实线箭头", en: "Circle tail, solid arrow" },
  "o-->": { zh: "圆点起点虚线箭头", en: "Circle tail, dashed arrow" },
  "x->": { zh: "叉号起点实线箭头", en: "Cross tail, solid arrow" },
  "x-->": { zh: "叉号起点虚线箭头", en: "Cross tail, dashed arrow" },
  "->o": { zh: "圆点终点实线箭头", en: "Solid arrow to circle" },
  "->x": { zh: "叉号终点实线箭头", en: "Solid arrow to cross" },
  "<->": { zh: "双向实线箭头", en: "Bidirectional solid arrow" },
  "<<->": { zh: "双向开放箭头", en: "Bidirectional open arrow" },
  "..>": { zh: "虚线依赖箭头", en: "Dotted dependency arrow" },
  "<..": { zh: "左向虚线箭头", en: "Left dotted arrow" },
  "..": { zh: "虚线无箭头", en: "Dotted line, no arrow" },
  "--": { zh: "实线无箭头", en: "Solid line, no arrow" },
  "--|>": { zh: "继承/泛化（实线空心三角）", en: "Generalization (hollow triangle)" },
  "<|--": { zh: "继承/泛化（左向）", en: "Generalization (left)" },
  "..|>": { zh: "实现（虚线空心三角）", en: "Realization (dotted hollow triangle)" },
  "<|..": { zh: "实现（左向虚线）", en: "Realization (left dotted)" },
  "*--": { zh: "组合（实心菱形）", en: "Composition (filled diamond)" },
  "--*": { zh: "组合（右向）", en: "Composition (right)" },
  "o--": { zh: "聚合（空心菱形）", en: "Aggregation (hollow diamond)" },
  "--o": { zh: "聚合（右向）", en: "Aggregation (right)" },
  "#--": { zh: "带 # 的关系线", en: "Relation line with #" },
  "x--": { zh: "叉号端点的关系线", en: "Relation line with cross end" },
  "}--": { zh: "花括号端点的关系线", en: "Relation line with brace end" },
  "+--": { zh: "带 + 可见性的关系线", en: "Relation line with + visibility" },
  "^--": { zh: "带 ^ 端点的关系线", en: "Relation line with ^ end" },
};

export const ARROWS = Object.keys(ARROW_INFO);

/** Preprocessor directives. */
export const DIRECTIVE_INFO: Record<string, TermInfo> = {
  "!theme": { zh: "应用内置主题（!theme 名称）", en: "Apply a bundled theme (!theme name)" },
  "!include": { zh: "包含本地文件或标准库", en: "Include a local file or stdlib" },
  "!include_once": { zh: "只包含一次", en: "Include once" },
  "!include_many": { zh: "允许重复包含", en: "Include many times" },
  "!includesub": { zh: "包含文件中的子段", en: "Include a sub-section of a file" },
  "!includedef": { zh: "包含定义", en: "Include definitions" },
  "!define": { zh: "定义宏/变量（!define NAME value）", en: "Define a macro/variable" },
  "!undef": { zh: "取消定义", en: "Undefine" },
  "!pragma": { zh: "设置引擎编译指示（如 layout）", en: "Set an engine pragma (e.g. layout)" },
  "!if": { zh: "条件预处理（需配 !endif）", en: "Conditional preprocessing (!endif)" },
  "!elseif": { zh: "否则如果", en: "Else if" },
  "!else": { zh: "否则分支", en: "Else branch" },
  "!endif": { zh: "结束条件预处理", en: "End conditional" },
  "!procedure": { zh: "定义过程（需配 !endprocedure）", en: "Define procedure (!endprocedure)" },
  "!function": { zh: "定义函数（需配 !endfunction）", en: "Define function (!endfunction)" },
  "!startsub": { zh: "子段开始（需配 !endsub）", en: "Start sub-section (!endsub)" },
  "!endsub": { zh: "子段结束", en: "End sub-section" },
  "!import": { zh: "导入变量", en: "Import variables" },
  "!unquoted": { zh: "不引用参数", en: "Unquoted argument" },
};

export const DIRECTIVES = Object.keys(DIRECTIVE_INFO);

export interface PragmaInfo {
  value: string;
  zh: string;
  en: string;
  /** Enumerated values for the second completion level; omit for free-form. */
  values?: string[];
}

/**
 * `!pragma` directives understood by the bundled PlantUML engine
 * (`PragmaKey`). `layout` is handled specially by the engine and accepts
 * `smetana`, `graphviz_dot`, `elk` or `vizjs`; `teoz`, `showDeprecation` and
 * `useIntermediatePackages` accept true/false; `useVerticalIf` accepts on/off.
 */
export const PRAGMA_VALUES: PragmaInfo[] = [
  {
    value: "layout",
    zh: "选择布局引擎（smetana / graphviz_dot / elk / vizjs）",
    en: "Layout engine (smetana / graphviz_dot / elk / vizjs)",
    values: ["smetana", "graphviz_dot", "elk", "vizjs"],
  },
  {
    value: "useVerticalIf",
    zh: "合并 if 分支的纵向空间（on / off）",
    en: "Merge vertical space of if branches (on / off)",
    values: ["on", "off"],
  },
  {
    value: "teoz",
    zh: "启用 Teoz 时序图布局（true / false）",
    en: "Enable Teoz sequence layout (true / false)",
    values: ["true", "false"],
  },
  {
    value: "useIntermediatePackages",
    zh: "类图用中间包包装（true / false）",
    en: "Wrap intermediate packages in class diagrams (true / false)",
    values: ["true", "false"],
  },
  {
    value: "showDeprecation",
    zh: "是否显示弃用提示（true / false）",
    en: "Show deprecation messages (true / false)",
    values: ["true", "false"],
  },
  {
    value: "svgsize",
    zh: "SVG 输出尺寸（宽 高）",
    en: "SVG output size (width height)",
  },
];

/** Enumerated values of a `!pragma <name>` directive; empty for free-form. */
export function pragmaValuesFor(name: string): string[] {
  const wanted = name.toLowerCase();
  const info = PRAGMA_VALUES.find((item) => item.value.toLowerCase() === wanted);
  return info?.values ?? [];
}

/** `skinparam` keys, grouped by prefix, with bilingual details. */
export const SKINPARAM_INFO: Record<string, TermInfo> = {
  // General
  backgroundColor: { zh: "背景色", en: "Background color" },
  defaultFontName: { zh: "默认字体名", en: "Default font family" },
  defaultFontSize: { zh: "默认字号", en: "Default font size" },
  defaultFontColor: { zh: "默认字体颜色", en: "Default font color" },
  shadowing: { zh: "是否显示阴影（true/false）", en: "Show shadows (true/false)" },
  roundCorner: { zh: "圆角大小（0/5/10/15/25/45）", en: "Corner rounding (0/5/10/15/25/45)" },
  linetype: { zh: "连线类型（ortho/polyline）", en: "Line type (ortho/polyline)" },
  dpi: { zh: "分辨率（72/96/150）", en: "DPI (72/96/150)" },
  handwritten: { zh: "手绘风格（true/false）", en: "Handwritten style (true/false)" },
  monochrome: { zh: "单色模式（true/false）", en: "Monochrome mode (true/false)" },
  nodesep: { zh: "节点间距", en: "Node separation" },
  ranksep: { zh: "层级间距", en: "Rank separation" },
  padding: { zh: "内边距", en: "Padding" },
  arrowColor: { zh: "箭头颜色", en: "Arrow color" },
  arrowFontColor: { zh: "箭头文字颜色", en: "Arrow label color" },
  arrowFontName: { zh: "箭头文字字体", en: "Arrow label font" },
  arrowFontSize: { zh: "箭头文字字号", en: "Arrow label size" },
  arrowThickness: { zh: "箭头粗细", en: "Arrow thickness" },

  // Sequence
  sequenceArrowColor: { zh: "时序图：箭头颜色", en: "Sequence: arrow color" },
  sequenceArrowThickness: { zh: "时序图：箭头粗细", en: "Sequence: arrow thickness" },
  sequenceLifeLineBackgroundColor: { zh: "时序图：生命线背景色", en: "Sequence: lifeline background" },
  sequenceLifeLineBorderColor: { zh: "时序图：生命线边框色", en: "Sequence: lifeline border" },
  sequenceParticipantBackgroundColor: { zh: "时序图：参与者背景色", en: "Sequence: participant background" },
  sequenceParticipantBorderColor: { zh: "时序图：参与者边框色", en: "Sequence: participant border" },
  sequenceParticipantFontColor: { zh: "时序图：参与者文字颜色", en: "Sequence: participant font color" },
  sequenceParticipantFontName: { zh: "时序图：参与者字体", en: "Sequence: participant font" },
  sequenceParticipantFontSize: { zh: "时序图：参与者字号", en: "Sequence: participant font size" },
  sequenceGroupBackgroundColor: { zh: "时序图：分组背景色", en: "Sequence: group background" },
  sequenceGroupBorderColor: { zh: "时序图：分组边框色", en: "Sequence: group border" },
  sequenceDividerBackgroundColor: { zh: "时序图：分隔条背景色", en: "Sequence: divider background" },
  sequenceDividerBorderColor: { zh: "时序图：分隔条边框色", en: "Sequence: divider border" },
  sequenceNoteBackgroundColor: { zh: "时序图：注释背景色", en: "Sequence: note background" },
  sequenceNoteBorderColor: { zh: "时序图：注释边框色", en: "Sequence: note border" },
  sequenceMessageAlign: { zh: "时序图：消息文字对齐（left/center/right）", en: "Sequence: message alignment" },
  sequenceDividerFontStyle: { zh: "时序图：分隔条文字样式（plain/bold/italic/bold-italic）", en: "Sequence: divider font style" },
  sequenceReferenceBackgroundColor: { zh: "时序图：引用块背景色", en: "Sequence: reference background" },
  sequenceReferenceBorderColor: { zh: "时序图：引用块边框色", en: "Sequence: reference border" },
  sequenceActorBackgroundColor: { zh: "时序图：角色背景色", en: "Sequence: actor background" },
  sequenceActorBorderColor: { zh: "时序图：角色边框色", en: "Sequence: actor border" },

  // Class
  classBackgroundColor: { zh: "类图：类背景色", en: "Class: background color" },
  classBorderColor: { zh: "类图：类边框色", en: "Class: border color" },
  classFontColor: { zh: "类图：类名文字颜色", en: "Class: name color" },
  classAttributeFontColor: { zh: "类图：属性文字颜色", en: "Class: attribute color" },
  classAttributeFontName: { zh: "类图：属性字体", en: "Class: attribute font" },
  classAttributeFontSize: { zh: "类图：属性字号", en: "Class: attribute size" },
  classAttributeIconSize: { zh: "类图：可见性图标大小", en: "Class: visibility icon size" },
  classHeaderBackgroundColor: { zh: "类图：类头背景色", en: "Class: header background" },
  classArrowColor: { zh: "类图：关系箭头颜色", en: "Class: arrow color" },
  classEdgeThickness: { zh: "类图：连线粗细", en: "Class: edge thickness" },

  // Use case
  usecaseBackgroundColor: { zh: "用例图：用例背景色", en: "Use case: background color" },
  usecaseBorderColor: { zh: "用例图：用例边框色", en: "Use case: border color" },
  usecaseFontColor: { zh: "用例图：用例文字颜色", en: "Use case: font color" },
  usecaseArrowColor: { zh: "用例图：箭头颜色", en: "Use case: arrow color" },
  actorBackgroundColor: { zh: "角色背景色", en: "Actor background color" },
  actorBorderColor: { zh: "角色边框色", en: "Actor border color" },
  actorFontColor: { zh: "角色文字颜色", en: "Actor font color" },

  // Component / deployment
  componentBackgroundColor: { zh: "组件图：组件背景色", en: "Component: background color" },
  componentBorderColor: { zh: "组件图：组件边框色", en: "Component: border color" },
  componentFontColor: { zh: "组件图：组件文字颜色", en: "Component: font color" },
  componentArrowColor: { zh: "组件图：箭头颜色", en: "Component: arrow color" },
  nodeBackgroundColor: { zh: "部署图：节点背景色", en: "Deployment: node background" },
  nodeBorderColor: { zh: "部署图：节点边框色", en: "Deployment: node border" },

  // State
  stateBackgroundColor: { zh: "状态图：状态背景色", en: "State: background color" },
  stateBorderColor: { zh: "状态图：状态边框色", en: "State: border color" },
  stateFontColor: { zh: "状态图：状态文字颜色", en: "State: font color" },
  stateArrowColor: { zh: "状态图：箭头颜色", en: "State: arrow color" },

  // Activity
  activityBackgroundColor: { zh: "活动图：动作背景色", en: "Activity: background color" },
  activityBorderColor: { zh: "活动图：动作边框色", en: "Activity: border color" },
  activityFontColor: { zh: "活动图：文字颜色", en: "Activity: font color" },
  activityArrowColor: { zh: "活动图：箭头颜色", en: "Activity: arrow color" },
  activityDiamondBackgroundColor: { zh: "活动图：菱形背景色", en: "Activity: diamond background" },
  activityDiamondBorderColor: { zh: "活动图：菱形边框色", en: "Activity: diamond border" },
  activityDiamondFontColor: { zh: "活动图：菱形文字颜色", en: "Activity: diamond font color" },
};

/**
 * Conservative extension of commonly used documented `skinparam` keys.
 * Deliberately not exhaustive: only mainstream properties that are frequent
 * in real diagrams and well known from the PlantUML skinparam reference.
 */
Object.assign(SKINPARAM_INFO, {
  // Global layout / text
  boxPadding: { zh: "参与者的 box 组内边距", en: "Padding inside participant boxes" },
  participantPadding: { zh: "参与者之间的水平间距", en: "Horizontal padding between participants" },
  maxMessageSize: { zh: "消息自动换行的最大宽度", en: "Max message width before wrapping" },
  wrapWidth: { zh: "文本自动换行宽度", en: "Text wrap width" },
  defaultFontStyle: { zh: "默认字体样式", en: "Default font style" },
  defaultTextAlignment: { zh: "默认文本对齐（left/center/right）", en: "Default text alignment (left/center/right)" },
  actorStyle: { zh: "角色样式（hollow/stickman）", en: "Actor style (hollow/stickman)" },
  componentStyle: { zh: "组件样式（uml1/uml2）", en: "Component style (uml1/uml2)" },
  fixCircleLabelOverlapping: { zh: "避免用例图人形与标签重叠", en: "Avoid actor label overlapping" },
  pageBorderColor: { zh: "页面边框颜色", en: "Page border color" },
  pageExternalColor: { zh: "页面外部区域颜色", en: "Page external color" },
  pageMargin: { zh: "页面外边距", en: "Page margin" },
  noteBackgroundColor: { zh: "注释背景色", en: "Note background color" },
  noteBorderColor: { zh: "注释边框色", en: "Note border color" },
  noteFontColor: { zh: "注释文字颜色", en: "Note text color" },

  // Class diagram
  classBorderThickness: { zh: "类图：边框粗细", en: "Class: border thickness" },
  classFontName: { zh: "类图：类名文字字体", en: "Class: name font" },
  classFontSize: { zh: "类图：类名文字字号", en: "Class: name font size" },
  classFontStyle: { zh: "类图：类名文字样式", en: "Class: name font style" },
  classHeaderFontColor: { zh: "类图：类头文字颜色", en: "Class: header text color" },
  classAttributeFontStyle: { zh: "类图：属性文字样式", en: "Class: attribute font style" },
  classAttributeBackgroundColor: { zh: "类图：属性区背景色", en: "Class: attribute area background" },
  classArrowFontColor: { zh: "类图：关系标签颜色", en: "Class: relation label color" },
  classArrowFontSize: { zh: "类图：关系标签字号", en: "Class: relation label size" },
  classArrowThickness: { zh: "类图：关系箭头粗细", en: "Class: relation thickness" },
  hideCircle: { zh: "类图：隐藏类名前圆圈图标", en: "Class: hide the circled icon" },
  hideMembers: { zh: "类图：隐藏所有成员", en: "Class: hide all members" },
  hideEmptyMembers: { zh: "类图：隐藏空成员区", en: "Class: hide empty member compartments" },
  hideEmptyFields: { zh: "类图：隐藏空属性区", en: "Class: hide empty fields" },
  hideEmptyMethods: { zh: "类图：隐藏空方法区", en: "Class: hide empty methods" },

  // Use case / actor
  usecaseBorderThickness: { zh: "用例图：用例边框粗细", en: "Use case: border thickness" },
  usecaseFontName: { zh: "用例图：文字字体", en: "Use case: font" },
  usecaseFontSize: { zh: "用例图：文字字号", en: "Use case: font size" },
  usecaseFontStyle: { zh: "用例图：文字样式", en: "Use case: font style" },
  usecaseArrowFontColor: { zh: "用例图：箭头标签颜色", en: "Use case: arrow label color" },
  usecaseArrowFontSize: { zh: "用例图：箭头标签字号", en: "Use case: arrow label size" },
  usecaseArrowThickness: { zh: "用例图：箭头粗细", en: "Use case: arrow thickness" },
  actorBorderThickness: { zh: "角色：边框粗细", en: "Actor: border thickness" },
  actorFontName: { zh: "角色：文字字体", en: "Actor: font" },
  actorFontSize: { zh: "角色：文字字号", en: "Actor: font size" },
  actorFontStyle: { zh: "角色：文字样式", en: "Actor: font style" },

  // Component
  componentBorderThickness: { zh: "组件图：边框粗细", en: "Component: border thickness" },
  componentFontName: { zh: "组件图：文字字体", en: "Component: font" },
  componentFontSize: { zh: "组件图：文字字号", en: "Component: font size" },
  componentFontStyle: { zh: "组件图：文字样式", en: "Component: font style" },
  componentArrowFontColor: { zh: "组件图：箭头标签颜色", en: "Component: arrow label color" },
  componentArrowFontSize: { zh: "组件图：箭头标签字号", en: "Component: arrow label size" },
  componentArrowThickness: { zh: "组件图：箭头粗细", en: "Component: arrow thickness" },

  // Deployment / C4-like elements
  nodeBorderThickness: { zh: "部署图：节点边框粗细", en: "Deployment: node border thickness" },
  nodeFontColor: { zh: "部署图：节点文字颜色", en: "Deployment: node text color" },
  nodeFontName: { zh: "部署图：节点文字字体", en: "Deployment: node font" },
  nodeFontSize: { zh: "部署图：节点文字字号", en: "Deployment: node font size" },
  artifactBackgroundColor: { zh: "部署图：制品背景色", en: "Deployment: artifact background" },
  artifactBorderColor: { zh: "部署图：制品边框色", en: "Deployment: artifact border" },
  artifactFontColor: { zh: "部署图：制品文字颜色", en: "Deployment: artifact text color" },
  cloudBackgroundColor: { zh: "部署图：云背景色", en: "Deployment: cloud background" },
  cloudBorderColor: { zh: "部署图：云边框色", en: "Deployment: cloud border" },
  databaseBackgroundColor: { zh: "部署图：数据库背景色", en: "Deployment: database background" },
  databaseBorderColor: { zh: "部署图：数据库边框色", en: "Deployment: database border" },
  databaseFontColor: { zh: "部署图：数据库文字颜色", en: "Deployment: database text color" },
  folderBackgroundColor: { zh: "部署图：文件夹背景色", en: "Deployment: folder background" },
  folderBorderColor: { zh: "部署图：文件夹边框色", en: "Deployment: folder border" },
  frameBackgroundColor: { zh: "部署图：框架背景色", en: "Deployment: frame background" },
  frameBorderColor: { zh: "部署图：框架边框色", en: "Deployment: frame border" },
  queueBackgroundColor: { zh: "部署图：队列背景色", en: "Deployment: queue background" },
  queueBorderColor: { zh: "部署图：队列边框色", en: "Deployment: queue border" },
  storageBackgroundColor: { zh: "部署图：存储背景色", en: "Deployment: storage background" },
  storageBorderColor: { zh: "部署图：存储边框色", en: "Deployment: storage border" },
  cardBackgroundColor: { zh: "部署图：卡片背景色", en: "Deployment: card background" },
  cardBorderColor: { zh: "部署图：卡片边框色", en: "Deployment: card border" },
  rectangleBackgroundColor: { zh: "部署图：矩形背景色", en: "Deployment: rectangle background" },
  rectangleBorderColor: { zh: "部署图：矩形边框色", en: "Deployment: rectangle border" },
  packageBackgroundColor: { zh: "部署图：包背景色", en: "Deployment: package background" },
  packageBorderColor: { zh: "部署图：包边框色", en: "Deployment: package border" },
  packageFontColor: { zh: "部署图：包文字颜色", en: "Deployment: package text color" },
  agentBackgroundColor: { zh: "部署图：代理背景色", en: "Deployment: agent background" },
  agentBorderColor: { zh: "部署图：代理边框色", en: "Deployment: agent border" },
  agentFontColor: { zh: "部署图：代理文字颜色", en: "Deployment: agent text color" },
  boundaryBackgroundColor: { zh: "部署图：边界背景色", en: "Deployment: boundary background" },
  boundaryBorderColor: { zh: "部署图：边界边框色", en: "Deployment: boundary border" },
  boundaryFontColor: { zh: "部署图：边界文字颜色", en: "Deployment: boundary text color" },
  controlBackgroundColor: { zh: "部署图：控制背景色", en: "Deployment: control background" },
  controlBorderColor: { zh: "部署图：控制边框色", en: "Deployment: control border" },
  controlFontColor: { zh: "部署图：控制文字颜色", en: "Deployment: control text color" },
  entityBackgroundColor: { zh: "部署图：实体背景色", en: "Deployment: entity background" },
  entityBorderColor: { zh: "部署图：实体边框色", en: "Deployment: entity border" },
  entityFontColor: { zh: "部署图：实体文字颜色", en: "Deployment: entity text color" },
  interfaceBackgroundColor: { zh: "部署图：接口背景色", en: "Deployment: interface background" },
  interfaceBorderColor: { zh: "部署图：接口边框色", en: "Deployment: interface border" },
  interfaceFontColor: { zh: "部署图：接口文字颜色", en: "Deployment: interface text color" },

  // State
  stateBorderThickness: { zh: "状态图：边框粗细", en: "State: border thickness" },
  stateFontName: { zh: "状态图：文字字体", en: "State: font" },
  stateFontSize: { zh: "状态图：文字字号", en: "State: font size" },
  stateFontStyle: { zh: "状态图：文字样式", en: "State: font style" },
  stateArrowThickness: { zh: "状态图：箭头粗细", en: "State: arrow thickness" },
  stateArrowFontColor: { zh: "状态图：箭头标签颜色", en: "State: arrow label color" },
  stateArrowFontSize: { zh: "状态图：箭头标签字号", en: "State: arrow label size" },
  stateMessageAlign: { zh: "状态图：消息文字对齐（left/center/right）", en: "State: message alignment (left/center/right)" },

  // Activity
  activityBorderThickness: { zh: "活动图：边框粗细", en: "Activity: border thickness" },
  activityFontName: { zh: "活动图：文字字体", en: "Activity: font" },
  activityFontSize: { zh: "活动图：文字字号", en: "Activity: font size" },
  activityFontStyle: { zh: "活动图：文字样式", en: "Activity: font style" },
  activityArrowFontColor: { zh: "活动图：箭头标签颜色", en: "Activity: arrow label color" },
  activityArrowFontSize: { zh: "活动图：箭头标签字号", en: "Activity: arrow label size" },
  activityArrowThickness: { zh: "活动图：箭头粗细", en: "Activity: arrow thickness" },
  activityDiamondFontName: { zh: "活动图：菱形文字字体", en: "Activity: diamond font" },
  activityDiamondFontSize: { zh: "活动图：菱形文字字号", en: "Activity: diamond font size" },
  activityDiamondFontStyle: { zh: "活动图：菱形文字样式", en: "Activity: diamond font style" },
  activityStartColor: { zh: "活动图：起点颜色", en: "Activity: start node color" },
  activityEndColor: { zh: "活动图：终点颜色", en: "Activity: end node color" },
  activityBarBackgroundColor: { zh: "活动图：分叉条背景色", en: "Activity: fork/join bar background" },

  // Sequence details
  sequenceActorFontColor: { zh: "时序图：角色文字颜色", en: "Sequence: actor text color" },
  sequenceActorFontName: { zh: "时序图：角色字体", en: "Sequence: actor font" },
  sequenceActorFontSize: { zh: "时序图：角色字号", en: "Sequence: actor font size" },
  sequenceActorBorderThickness: { zh: "时序图：角色边框粗细", en: "Sequence: actor border thickness" },
  sequenceParticipantBorderThickness: { zh: "时序图：参与者边框粗细", en: "Sequence: participant border thickness" },
  sequenceDividerFontName: { zh: "时序图：分隔条文字字体", en: "Sequence: divider font" },
  sequenceDividerFontSize: { zh: "时序图：分隔条文字字号", en: "Sequence: divider font size" },
  sequenceGroupFontColor: { zh: "时序图：分组文字颜色", en: "Sequence: group text color" },
  sequenceGroupFontName: { zh: "时序图：分组字体", en: "Sequence: group font" },
  sequenceGroupFontSize: { zh: "时序图：分组字号", en: "Sequence: group font size" },
  sequenceNoteFontColor: { zh: "时序图：注释文字颜色", en: "Sequence: note text color" },
  sequenceNoteFontName: { zh: "时序图：注释字体", en: "Sequence: note font" },
  sequenceNoteFontSize: { zh: "时序图：注释字号", en: "Sequence: note font size" },
  sequenceReferenceFontColor: { zh: "时序图：引用块文字颜色", en: "Sequence: reference text color" },
  sequenceReferenceFontName: { zh: "时序图：引用块字体", en: "Sequence: reference font" },
  sequenceReferenceFontSize: { zh: "时序图：引用块字号", en: "Sequence: reference font size" },
});

export const SKINPARAM_KEYS = Object.keys(SKINPARAM_INFO);

/** Bare property names accepted inside `skinparam xxx { ... }` blocks. */
export const SKINPARAM_BLOCK_INFO: Record<string, TermInfo> = {
  BorderColor: { zh: "边框颜色", en: "Border color" },
  BackgroundColor: { zh: "背景颜色", en: "Background color" },
  FontColor: { zh: "文字颜色", en: "Font color" },
  FontName: { zh: "字体名", en: "Font name" },
  FontSize: { zh: "字号", en: "Font size" },
  FontStyle: {
    zh: "文字样式（plain/bold/italic/bold-italic）",
    en: "Font style (plain/bold/italic/bold-italic)",
  },
  Shadowing: { zh: "是否显示阴影（true/false）", en: "Show shadows (true/false)" },
  RoundCorner: { zh: "圆角大小", en: "Corner rounding" },
  LineColor: { zh: "线条颜色", en: "Line color" },
  LineThickness: { zh: "线条粗细", en: "Line thickness" },
  Padding: { zh: "内边距", en: "Padding" },
  Margin: { zh: "外边距", en: "Margin" },
};

export const SKINPARAM_BLOCK_KEYS = Object.keys(SKINPARAM_BLOCK_INFO);

/** Enumerated skinparam values (color keys are offered the color picker). */
export const SKINPARAM_VALUES: Record<string, string[]> = {
  shadowing: ["true", "false"],
  handwritten: ["true", "false"],
  monochrome: ["true", "false"],
  actorStyle: ["hollow", "stickman"],
  componentStyle: ["uml1", "uml2"],
  defaultTextAlignment: ["left", "center", "right"],
  stateMessageAlign: ["left", "center", "right"],
  roundCorner: ["0", "5", "10", "15", "25", "45"],
  linetype: ["ortho", "polyline"],
  dpi: ["72", "96", "150"],
  defaultFontSize: ["12", "14", "16", "18"],
  sequenceMessageAlign: ["left", "center", "right"],
  sequenceDividerFontStyle: ["plain", "bold", "italic", "bold-italic"],
};

const SKINPARAM_BLOCK_VALUES: Record<string, string[]> = {
  FontStyle: ["plain", "bold", "italic", "bold-italic"],
  Shadowing: ["true", "false"],
  RoundCorner: ["0", "5", "10", "15", "25", "45"],
  FontSize: ["12", "14", "16", "18"],
};

function findCaseInsensitive<T>(
  map: Record<string, T>,
  key: string,
): T | undefined {
  if (Object.prototype.hasOwnProperty.call(map, key)) return map[key];
  const lower = key.toLowerCase();
  for (const candidate of Object.keys(map)) {
    if (candidate.toLowerCase() === lower) return map[candidate];
  }
  return undefined;
}

export function skinparamKeyInfo(key: string): TermInfo | undefined {
  return (
    findCaseInsensitive(SKINPARAM_INFO, key) ??
    findCaseInsensitive(SKINPARAM_BLOCK_INFO, key)
  );
}

export function isKnownSkinparamKey(key: string): boolean {
  return skinparamKeyInfo(key) !== undefined;
}

export function isSkinparamBlockKey(key: string): boolean {
  return findCaseInsensitive(SKINPARAM_BLOCK_INFO, key) !== undefined;
}

const THICKNESS_VALUES = ["1", "2", "3", "4"];
const PADDING_VALUES = ["0", "4", "8", "12", "16", "20"];
const SPACING_VALUES = ["10", "20", "30", "40", "50"];
const FONT_NAME_VALUES = [
  "Arial",
  "Verdana",
  "Helvetica",
  "Times New Roman",
  "Courier New",
  "sans-serif",
  "serif",
  "monospace",
];
const FONT_SIZE_VALUES = ["12", "14", "16", "18"];
const FONT_STYLE_VALUES = ["plain", "bold", "italic", "bold-italic"];
const ROUND_CORNER_VALUES = ["0", "5", "10", "15", "25", "45"];
const LINE_STYLE_VALUES = ["1", "2", "3", "4", "2-2", "4-4", "8.0-3.0", "10-5"];

export function skinparamValuesFor(key: string): string[] {
  return (
    findCaseInsensitive(SKINPARAM_VALUES, key) ??
    findCaseInsensitive(SKINPARAM_BLOCK_VALUES, key) ??
    (/thickness$/i.test(key) ? THICKNESS_VALUES : undefined) ??
    (/(?:padding|margin)$/i.test(key) ? PADDING_VALUES : undefined) ??
    (/fontname$/i.test(key) ? FONT_NAME_VALUES : undefined) ??
    (/fontsize$/i.test(key) ? FONT_SIZE_VALUES : undefined) ??
    (/fontstyle$/i.test(key) ? FONT_STYLE_VALUES : undefined) ??
    (/roundcorner$/i.test(key) ? ROUND_CORNER_VALUES : undefined) ??
    (/(?:nodesep|ranksep)$/i.test(key) ? SPACING_VALUES : undefined) ??
    []
  );
}

/** `<style>` block property keys with bilingual details. */
export const STYLE_PROPERTY_INFO: Record<string, TermInfo> = {
  BackgroundColor: { zh: "背景色", en: "Background color" },
  LineColor: { zh: "线条/边框颜色", en: "Line/border color" },
  LineThickness: { zh: "线条/边框粗细", en: "Line/border thickness" },
  LineStyle: {
    zh: "线条样式（如 2-2 为虚线，数字或 数字-数字）",
    en: "Line style (number or number-number, e.g. 2-2 dashed)",
  },
  HeadColor: { zh: "箭头头部颜色", en: "Arrow head color" },
  FontColor: { zh: "文字颜色", en: "Text color" },
  FontName: { zh: "字体名", en: "Font name" },
  FontSize: { zh: "字号", en: "Font size" },
  FontStyle: {
    zh: "文字样式（plain/bold/italic/bold-italic）",
    en: "Font style (plain/bold/italic/bold-italic)",
  },
  FontWeight: { zh: "字重（normal/bold）", en: "Font weight (normal/bold)" },
  HyperLinkColor: { zh: "超链接颜色", en: "Hyperlink color" },
  HyperlinkUnderlineStyle: {
    zh: "超链接下划线样式",
    en: "Hyperlink underline style",
  },
  HyperlinkUnderlineThickness: {
    zh: "超链接下划线粗细",
    en: "Hyperlink underline thickness",
  },
  RoundCorner: { zh: "圆角大小", en: "Corner rounding" },
  DiagonalCorner: { zh: "斜切角大小", en: "Diagonal corner size" },
  Shadowing: { zh: "是否显示阴影（0/1）", en: "Show shadows (0/1)" },
  Padding: { zh: "内边距", en: "Padding" },
  Margin: { zh: "外边距", en: "Margin" },
  MinimumWidth: { zh: "最小宽度", en: "Minimum width" },
  MaximumWidth: {
    zh: "最大宽度（多行文本会换行）",
    en: "Maximum width (long labels wrap)",
  },
  HorizontalAlignment: {
    zh: "水平对齐（left/center/right，多行标签生效）",
    en: "Horizontal alignment (left/center/right; multi-line labels)",
  },
  ExportedName: { zh: "导出名称（部分 SVG 导出可能未实现）", en: "Exported name (may be unimplemented for some SVG exports)" },
  Image: { zh: "背景图片", en: "Background image" },
  ImagePosition: { zh: "背景图片位置", en: "Background image position" },
  ShowStereotype: { zh: "是否显示构造型", en: "Show stereotype" },
  MarkerShape: { zh: "标记形状", en: "Marker shape" },
  MarkerSize: { zh: "标记大小", en: "Marker size" },
  MarkerColor: { zh: "标记颜色", en: "Marker color" },
  BarWidth: { zh: "条宽", en: "Bar width" },
  Width: { zh: "固定宽度", en: "Fixed width" },
};

/** `<style>` selectors (root, diagram types, nested elements). */
const STYLE_SELECTOR_GROUPS: Array<{
  zh: string;
  en: string;
  names: string[];
}> = [
  {
    zh: "文档/根元素",
    en: "Document/root selector",
    names: ["root", "default", "document", "title", "caption", "header", "footer", "legend"],
  },
  {
    zh: "图类型选择器",
    en: "Diagram type selector",
    names: [
      "activityDiagram",
      "sequenceDiagram",
      "classDiagram",
      "usecaseDiagram",
      "componentDiagram",
      "deploymentDiagram",
      "stateDiagram",
      "objectDiagram",
      "timingDiagram",
      "mindmapDiagram",
      "ganttDiagram",
      "wbsDiagram",
      "jsonDiagram",
      "yamlDiagram",
      "saltDiagram",
      "nwdiagDiagram",
      "packetdiagDiagram",
      "chenEerDiagram",
      "filesDiagram",
      "gitDiagram",
      "chartDiagram",
    ],
  },
  {
    zh: "时序图元素",
    en: "Sequence element",
    names: [
      "participant",
      "actor",
      "boundary",
      "control",
      "entity",
      "database",
      "collections",
      "collection",
      "queue",
      "lifeLine",
      "lifeline",
      "activation",
      "activationBox",
      "destroy",
      "divider",
      "group",
      "reference",
      "note",
      "arrow",
      "box",
      "groupHeader",
      "referenceHeader",
    ],
  },
  {
    zh: "类图/对象/状态/用例元素",
    en: "Class/object/state/usecase element",
    names: [
      "class",
      "interface",
      "abstract",
      "enum",
      "annotation",
      "object",
      "map",
      "state",
      "stateBody",
      "package",
      "namespace",
      "stereotype",
      "visibilityIcon",
      "private",
      "protected",
      "public",
      "spot",
      "spotAnnotation",
      "spotInterface",
      "spotEnum",
      "spotProtocol",
      "spotStruct",
      "spotEntity",
      "spotException",
      "spotClass",
      "spotAbstractClass",
      "spotMetaClass",
      "spotStereotype",
      "spotDataClass",
      "spotRecord",
      "usecase",
      "start",
      "stop",
      "end",
      "choice",
      "fork",
      "join",
      "entryPoint",
      "exitPoint",
      "requirement",
      "business",
    ],
  },
  {
    zh: "组件/部署/C4 元素",
    en: "Component/deployment/C4 element",
    names: [
      "component",
      "node",
      "artifact",
      "cloud",
      "database",
      "folder",
      "frame",
      "storage",
      "card",
      "agent",
      "rectangle",
      "file",
      "stack",
      "hexagon",
      "circle",
      "person",
      "system",
      "container",
      "containerBoundary",
      "port",
      "server",
      "process",
    ],
  },
  {
    zh: "活动图元素",
    en: "Activity element",
    names: [
      "activity",
      "activityBar",
      "action",
      "swimlane",
      "partition",
      "diamond",
      "label",
      "delay",
      "goto",
      "composite",
      "boxless",
      "constraintArrow",
      "description",
      "body",
      "element",
    ],
  },
  {
    zh: "甘特/定时/思维导图/WBS 元素",
    en: "Gantt/timing/mindmap/WBS element",
    names: [
      "task",
      "milestone",
      "separator",
      "closed",
      "calendar",
      "timeline",
      "timegrid",
      "day",
      "month",
      "year",
      "undone",
      "unstarted",
      "clock",
      "robust",
      "concise",
      "binary",
      "rootNode",
      "leafNode",
    ],
  },
  {
    zh: "JSON/YAML/Chen/图表元素",
    en: "JSON/YAML/Chen/chart element",
    names: [
      "key",
      "value",
      "string",
      "number",
      "boolean",
      "null",
      "array",
      "keyValue",
      "bracket",
      "chenAttribute",
      "chenEntity",
      "chenRelationship",
      "line",
      "area",
      "scatter",
      "axis",
      "hAxis",
      "vAxis",
      "grid",
    ],
  },
  {
    zh: "Salt/界面元素",
    en: "Salt/UI element",
    names: [
      "button",
      "textbox",
      "checkbox",
      "radio",
      "dropdown",
      "scrollbar",
      "table",
      "tab",
      "window",
      "menu",
      "menuBar",
      "tree",
      "list",
      "icon",
      "image",
    ],
  },
  {
    zh: "通用元素",
    en: "Generic element",
    names: [
      "generic",
      "highlight",
      "clickable",
      "qualified",
      "name",
      "newpage",
      "verticalSeparator",
      "mainframe",
      "hnote",
      "rnote",
      "sprite",
    ],
  },
];

/** `<style>` selectors (root, document, diagram types, element selectors). */
export const STYLE_SELECTOR_INFO: Record<string, TermInfo> = {};
for (const group of STYLE_SELECTOR_GROUPS) {
  for (const name of group.names) {
    if (STYLE_SELECTOR_INFO[name]) continue;
    STYLE_SELECTOR_INFO[name] = {
      zh: `${group.zh}：${name}`,
      en: `${group.en}: ${name}`,
    };
  }
}

export const STYLE_KEYWORDS = [
  ...Object.keys(STYLE_PROPERTY_INFO),
  ...Object.keys(STYLE_SELECTOR_INFO),
];

export const STYLE_VALUES: Record<string, string[]> = {
  FontStyle: FONT_STYLE_VALUES,
  FontWeight: ["normal", "bold"],
  HorizontalAlignment: ["left", "center", "right"],
  Shadowing: ["0", "1"],
  RoundCorner: ROUND_CORNER_VALUES,
  DiagonalCorner: ROUND_CORNER_VALUES,
  LineThickness: THICKNESS_VALUES,
  LineStyle: LINE_STYLE_VALUES,
  FontSize: FONT_SIZE_VALUES,
  FontName: FONT_NAME_VALUES,
  Padding: PADDING_VALUES,
  Margin: PADDING_VALUES,
  ShowStereotype: ["true", "false"],
};

const STYLE_KEYWORD_LC = new Set(STYLE_KEYWORDS.map((key) => key.toLowerCase()));
const STYLE_SELECTOR_LC = new Set(
  Object.keys(STYLE_SELECTOR_INFO).map((key) => key.toLowerCase()),
);
const STYLE_PROPERTY_LC = new Set(
  Object.keys(STYLE_PROPERTY_INFO).map((key) => key.toLowerCase()),
);

export function isStyleKeyword(key: string): boolean {
  return STYLE_KEYWORD_LC.has(key.toLowerCase());
}

export function isStyleSelector(key: string): boolean {
  return STYLE_SELECTOR_LC.has(key.toLowerCase());
}

export function isStyleProperty(key: string): boolean {
  return STYLE_PROPERTY_LC.has(key.toLowerCase());
}

export function styleKeyInfo(key: string): TermInfo | undefined {
  return (
    findCaseInsensitive(STYLE_PROPERTY_INFO, key) ??
    findCaseInsensitive(STYLE_SELECTOR_INFO, key)
  );
}

export function styleValuesFor(key: string): string[] {
  return (
    findCaseInsensitive(STYLE_VALUES, key) ??
    skinparamValuesFor(key)
  );
}

export interface StyleCandidates {
  properties: string[];
  selectors: string[];
}

const STYLE_PROPS_FONT = [
  "FontColor",
  "FontName",
  "FontSize",
  "FontStyle",
  "FontWeight",
  "HyperLinkColor",
  "HyperlinkUnderlineStyle",
  "HyperlinkUnderlineThickness",
];
const STYLE_PROPS_BOX = [
  "BackgroundColor",
  "LineColor",
  "LineThickness",
  "LineStyle",
  "RoundCorner",
  "DiagonalCorner",
  "Shadowing",
  "Padding",
  "Margin",
  "MinimumWidth",
  "MaximumWidth",
  "Image",
  "ImagePosition",
  "ShowStereotype",
];
const STYLE_PROPS_SHAPE = [
  ...STYLE_PROPS_BOX,
  ...STYLE_PROPS_FONT,
  "HorizontalAlignment",
];
const STYLE_PROPS_TEXT = [
  ...STYLE_PROPS_FONT,
  "HorizontalAlignment",
];
const STYLE_PROPS_LINE = [
  "LineColor",
  "LineThickness",
  "LineStyle",
  "HeadColor",
  ...STYLE_PROPS_FONT,
];
const STYLE_PROPS_DIAGRAM = [
  ...STYLE_PROPS_SHAPE,
  "HeadColor",
  "ExportedName",
  "MarkerShape",
  "MarkerSize",
  "MarkerColor",
  "BarWidth",
  "Width",
];

const STYLE_BOX_SELECTORS = [
  "participant",
  "actor",
  "boundary",
  "control",
  "entity",
  "collections",
  "collection",
  "queue",
  "note",
  "rnote",
  "hnote",
  "box",
  "rectangle",
  "card",
  "agent",
];
const STYLE_SPOT_SELECTORS = [
  "spot",
  "spotAnnotation",
  "spotInterface",
  "spotEnum",
  "spotProtocol",
  "spotStruct",
  "spotEntity",
  "spotException",
  "spotClass",
  "spotAbstractClass",
  "spotMetaClass",
  "spotStereotype",
  "spotDataClass",
  "spotRecord",
];
const STYLE_SEQUENCE_CHILDREN = [
  "participant",
  "actor",
  "boundary",
  "control",
  "entity",
  "database",
  "collections",
  "collection",
  "queue",
  "lifeLine",
  "lifeline",
  "activation",
  "activationBox",
  "destroy",
  "divider",
  "group",
  "groupHeader",
  "reference",
  "referenceHeader",
  "note",
  "rnote",
  "hnote",
  "arrow",
  "box",
];
const STYLE_CLASS_CHILDREN = [
  "class",
  "interface",
  "abstract",
  "enum",
  "annotation",
  "object",
  "map",
  "state",
  "package",
  "namespace",
  "stereotype",
  "visibilityIcon",
  "private",
  "protected",
  "public",
  ...STYLE_SPOT_SELECTORS,
  "arrow",
  "note",
  "element",
  "generic",
];
const STYLE_ACTIVITY_CHILDREN = [
  "activity",
  "activityBar",
  "action",
  "start",
  "stop",
  "end",
  "diamond",
  "arrow",
  "group",
  "partition",
  "swimlane",
  "fork",
  "split",
  "note",
  "label",
  "delay",
  "goto",
  "composite",
  "boxless",
  "constraintArrow",
  "description",
  "body",
  "element",
  "highlight",
];
const STYLE_COMPONENT_CHILDREN = [
  "component",
  "node",
  "artifact",
  "cloud",
  "database",
  "folder",
  "frame",
  "storage",
  "card",
  "agent",
  "rectangle",
  "file",
  "stack",
  "port",
  "interface",
  "package",
  "namespace",
  "arrow",
  "note",
  "hexagon",
  "circle",
  "person",
  "system",
  "container",
  "containerBoundary",
  "server",
  "process",
  "generic",
];

const STYLE_CONTAINER_CANDIDATES: Record<string, StyleCandidates> = {
  root: {
    properties: Object.keys(STYLE_PROPERTY_INFO),
    selectors: Object.keys(STYLE_SELECTOR_INFO),
  },
  default: {
    properties: Object.keys(STYLE_PROPERTY_INFO),
    selectors: Object.keys(STYLE_SELECTOR_INFO),
  },
  document: {
    properties: Object.keys(STYLE_PROPERTY_INFO),
    selectors: Object.keys(STYLE_SELECTOR_INFO),
  },
  sequenceDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: STYLE_SEQUENCE_CHILDREN,
  },
  classDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: STYLE_CLASS_CHILDREN,
  },
  activityDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: STYLE_ACTIVITY_CHILDREN,
  },
  componentDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: STYLE_COMPONENT_CHILDREN,
  },
  deploymentDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: STYLE_COMPONENT_CHILDREN,
  },
  usecaseDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["actor", "usecase", "rectangle", "package", "note", "arrow", "generic"],
  },
  objectDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["object", "map", "class", "arrow", "note", "generic"],
  },
  stateDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: [
      "state",
      "stateBody",
      "start",
      "stop",
      "end",
      "choice",
      "fork",
      "join",
      "entryPoint",
      "exitPoint",
      "note",
      "arrow",
      "composite",
      "generic",
    ],
  },
  timingDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["robust", "concise", "binary", "clock", "arrow", "axis", "grid", "label", "note"],
  },
  mindmapDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["node", "rootNode", "leafNode", "arrow"],
  },
  ganttDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: [
      "task",
      "milestone",
      "separator",
      "closed",
      "calendar",
      "timeline",
      "timegrid",
      "day",
      "month",
      "year",
      "undone",
      "unstarted",
      "delay",
    ],
  },
  wbsDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["node", "rootNode", "leafNode"],
  },
  jsonDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["key", "value", "string", "number", "boolean", "null", "array", "keyValue", "bracket"],
  },
  yamlDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["key", "value", "string", "number", "boolean", "null", "array", "keyValue", "bracket"],
  },
  saltDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: [
      "button",
      "textbox",
      "checkbox",
      "radio",
      "dropdown",
      "scrollbar",
      "table",
      "tab",
      "window",
      "menu",
      "menuBar",
      "tree",
      "list",
      "icon",
      "image",
      "grid",
    ],
  },
  nwdiagDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["node", "server", "circle", "rectangle", "component"],
  },
  packetdiagDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["node", "server", "rectangle", "component"],
  },
  chenEerDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["chenAttribute", "chenEntity", "chenRelationship"],
  },
  filesDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["file", "folder", "storage", "node"],
  },
  gitDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["node", "arrow", "label"],
  },
  chartDiagram: {
    properties: STYLE_PROPS_DIAGRAM,
    selectors: ["line", "area", "scatter", "axis", "hAxis", "vAxis", "grid"],
  },
};

const STYLE_ELEMENT_PROPERTIES: Record<string, string[]> = {};
const registerStyleElements = (names: string[], properties: string[]) => {
  for (const name of names) {
    STYLE_ELEMENT_PROPERTIES[name] = properties;
  }
};
registerStyleElements(STYLE_BOX_SELECTORS, STYLE_PROPS_SHAPE);
registerStyleElements(
  [
    "class",
    "interface",
    "abstract",
    "enum",
    "annotation",
    "object",
    "map",
    "state",
    "stateBody",
    "package",
    "namespace",
    "stereotype",
    "component",
    "node",
    "artifact",
    "cloud",
    "database",
    "folder",
    "frame",
    "storage",
    "file",
    "stack",
    "hexagon",
    "circle",
    "person",
    "system",
    "container",
    "containerBoundary",
    "port",
    "server",
    "process",
    "usecase",
    "activity",
    "activityBar",
    "action",
    "swimlane",
    "partition",
    "diamond",
    "delay",
    "goto",
    "composite",
    "boxless",
    "constraintArrow",
    "body",
    "element",
    "requirement",
    "business",
    "task",
    "milestone",
    "separator",
    "closed",
    "calendar",
    "timeline",
    "timegrid",
    "day",
    "month",
    "year",
    "undone",
    "unstarted",
    "start",
    "stop",
    "end",
    "choice",
    "fork",
    "join",
    "entryPoint",
    "exitPoint",
    "clock",
    "robust",
    "concise",
    "binary",
    "rootNode",
    "leafNode",
    "chenAttribute",
    "chenEntity",
    "chenRelationship",
    "axis",
    "hAxis",
    "vAxis",
    "grid",
    "line",
    "area",
    "scatter",
    "generic",
    "highlight",
    "clickable",
    "qualified",
    "name",
    "newpage",
    "verticalSeparator",
    "mainframe",
    "key",
    "value",
    "string",
    "number",
    "boolean",
    "null",
    "array",
    "keyValue",
    "bracket",
    "button",
    "textbox",
    "checkbox",
    "radio",
    "dropdown",
    "scrollbar",
    "table",
    "tab",
    "window",
    "menu",
    "menuBar",
    "tree",
    "list",
    "icon",
    "image",
    "divider",
    "group",
    "groupHeader",
    "reference",
    "referenceHeader",
    "title",
    "caption",
    "header",
    "footer",
    "legend",
    ...STYLE_SPOT_SELECTORS,
  ],
  STYLE_PROPS_SHAPE,
);
registerStyleElements(
  [
    "arrow",
    "lifeLine",
    "lifeline",
    "activation",
    "activationBox",
    "destroy",
    "constraintArrow",
  ],
  STYLE_PROPS_LINE,
);
registerStyleElements(
  [
    "visibilityIcon",
    "private",
    "protected",
    "public",
    "label",
    "description",
  ],
  STYLE_PROPS_TEXT,
);

const STYLE_DEFAULT_ELEMENT_PROPS = STYLE_PROPS_SHAPE;

/**
 * Properties and nested selectors applicable inside a selector block.
 * Top-level `<style>` returns every selector and property; inside a leaf
 * selector only its applicable properties are returned (no unrelated
 * selectors or properties).
 */
export function styleCandidatesFor(selector: string | null): StyleCandidates {
  if (!selector) {
    return {
      properties: Object.keys(STYLE_PROPERTY_INFO),
      selectors: Object.keys(STYLE_SELECTOR_INFO),
    };
  }
  const container = findCaseInsensitive(STYLE_CONTAINER_CANDIDATES, selector);
  if (container) return container;
  const properties =
    findCaseInsensitive(STYLE_ELEMENT_PROPERTIES, selector) ??
    STYLE_DEFAULT_ELEMENT_PROPS;
  return { properties, selectors: [] };
}

export function isColorSkinparam(key: string): boolean {
  return /color|background/i.test(key);
}

/**
 * Common standard-library include paths. C4 entries are downloaded on demand
 * (`<C4/...>`); the rest are listed for reference but not available yet.
 */
export const STDLIB_INCLUDES: Array<{ path: string; zh: string; en: string }> = [
  { path: "<C4/C4_Context>", zh: "C4 系统上下文图", en: "C4 system context" },
  { path: "<C4/C4_Container>", zh: "C4 容器图", en: "C4 container" },
  { path: "<C4/C4_Component>", zh: "C4 组件图", en: "C4 component" },
  { path: "<C4/C4_Dynamic>", zh: "C4 动态图", en: "C4 dynamic" },
  { path: "<C4/C4_Deployment>", zh: "C4 部署图", en: "C4 deployment" },
  { path: "<archimate/Archimate>", zh: "ArchiMate 企业架构", en: "ArchiMate enterprise architecture" },
  { path: "<kubernetes/Kubernetes>", zh: "Kubernetes 图标", en: "Kubernetes icons" },
  { path: "<azure/AzureCommon>", zh: "Azure 云服务图标", en: "Azure cloud icons" },
  { path: "<tupadr3/font-awesome>", zh: "Font Awesome 图标（tupadr3）", en: "Font Awesome icons (tupadr3)" },
  { path: "<tupadr3/font-awesome5>", zh: "Font Awesome 5 图标（tupadr3）", en: "Font Awesome 5 icons (tupadr3)" },
];

/** Keywords that open a dedicated chained completion flow instead of plain insert. */
export const SPECIAL_KEYWORDS = new Set([
  "note",
  "floating note",
  "ref",
  "skinparam",
  "!theme",
  "!include",
  "!pragma",
]);
