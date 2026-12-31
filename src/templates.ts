export interface DiagramTemplate {
  id: string;
  label: string;
  zhLabel: string;
  /** Opening tag, e.g. `@startuml`. */
  start: string;
  /** Closing tag, e.g. `@enduml`. */
  end: string;
  body: string;
}

export type PlantUmlKind =
  | "sequence"
  | "class"
  | "usecase"
  | "activity"
  | "state"
  | "component"
  | "deployment"
  | "object"
  | "timing"
  | "mindmap"
  | "gantt"
  | "wbs"
  | "json"
  | "yaml"
  | "salt"
  | "unknown";

export const DIAGRAM_TEMPLATES: DiagramTemplate[] = [
  {
    id: "sequence",
    label: "Sequence",
    zhLabel: "时序图",
    start: "@startuml",
    end: "@enduml",
    body: "actor User\nparticipant App\nUser -> App : Request\nApp --> User : Response",
  },
  {
    id: "class",
    label: "Class",
    zhLabel: "类图",
    start: "@startuml",
    end: "@enduml",
    body: "class Animal {\n  +String name\n  +makeSound()\n}\nclass Dog\nAnimal <|-- Dog",
  },
  {
    id: "usecase",
    label: "Use Case",
    zhLabel: "用例图",
    start: "@startuml",
    end: "@enduml",
    body: 'actor User\nusecase "Do something" as UC1\nUser --> UC1',
  },
  {
    id: "activity",
    label: "Activity",
    zhLabel: "活动图",
    start: "@startuml",
    end: "@enduml",
    body: "start\n:Step one;\nif (Condition?) then (yes)\n  :Step two;\nelse (no)\n  :Other step;\nendif\nstop",
  },
  {
    id: "state",
    label: "State",
    zhLabel: "状态图",
    start: "@startuml",
    end: "@enduml",
    body: "[*] --> Idle\nIdle --> Running : start\nRunning --> Idle : stop\nRunning --> [*]",
  },
  {
    id: "component",
    label: "Component",
    zhLabel: "组件图",
    start: "@startuml",
    end: "@enduml",
    body: "[Web App] --> [API]\n[API] --> [Database]",
  },
  {
    id: "deployment",
    label: "Deployment",
    zhLabel: "部署图",
    start: "@startuml",
    end: "@enduml",
    body: "node Server {\n  artifact App\n}\ndatabase DB\nServer --> DB",
  },
  {
    id: "object",
    label: "Object",
    zhLabel: "对象图",
    start: "@startuml",
    end: "@enduml",
    body: 'object User {\n  name = "Alice"\n}\nobject Order\nUser --> Order',
  },
  {
    id: "timing",
    label: "Timing",
    zhLabel: "时序图（Timing）",
    start: "@startuml",
    end: "@enduml",
    body: 'robust "Web Browser" as WB\nconcise "Web User" as WU\n@0\nWB is Idle\n@100\nWB is Running\nWU is Waiting',
  },
  {
    id: "mindmap",
    label: "Mindmap",
    zhLabel: "思维导图",
    start: "@startmindmap",
    end: "@endmindmap",
    body: "* Root\n** Branch A\n*** Leaf 1\n** Branch B",
  },
  {
    id: "gantt",
    label: "Gantt",
    zhLabel: "甘特图",
    start: "@startgantt",
    end: "@endgantt",
    body: "Project starts 2026-01-01\n[Task A] lasts 5 days\n[Task B] lasts 3 days\n[Task B] starts at [Task A]'s end",
  },
  {
    id: "wbs",
    label: "WBS",
    zhLabel: "工作分解图",
    start: "@startwbs",
    end: "@endwbs",
    body: "* Project\n** Phase 1\n*** Task A\n** Phase 2\n*** Task B",
  },
  {
    id: "json",
    label: "JSON",
    zhLabel: "JSON 图",
    start: "@startjson",
    end: "@endjson",
    body: '{\n  "name": "value",\n  "list": [1, 2, 3]\n}',
  },
  {
    id: "yaml",
    label: "YAML",
    zhLabel: "YAML 图",
    start: "@startyaml",
    end: "@endyaml",
    body: "name: value\nlist:\n  - item1\n  - item2",
  },
  {
    id: "salt",
    label: "Salt",
    zhLabel: "界面原型（Salt）",
    start: "@startsalt",
    end: "@endsalt",
    body: "{\n  [Button]\n  (Radio)\n  [ ] Checkbox\n}",
  },
];

const START_TAG_TEMPLATES: Record<string, string> = {
  "@startmindmap": "mindmap",
  "@startgantt": "gantt",
  "@startwbs": "wbs",
  "@startsalt": "salt",
  "@startjson": "json",
  "@startyaml": "yaml",
};

const UML_SUBTYPE_TEMPLATES: Record<string, string> = {
  sequence: "sequence",
  class: "class",
  usecase: "usecase",
  activity: "activity",
  state: "state",
  component: "component",
  deployment: "deployment",
  object: "object",
  timing: "timing",
};

export function findTemplateById(id: string): DiagramTemplate | undefined {
  return DIAGRAM_TEMPLATES.find((template) => template.id === id);
}

/** Strips PlantUML comments (`'` line comments and `/' ... '/` blocks). */
export function stripPlantUmlComments(code: string): string {
  return code
    .replace(/\/'[\s\S]*?'\//g, " ")
    .split("\n")
    .map((line) => line.replace(/(^|\s)'(?=\s|$).*$/, "$1"))
    .join("\n");
}

const START_RE = /^\s*@start(\w+)/i;

/** Returns the `@startxxx` tag (lower-case, no args) of the first start line. */
export function startTagOf(code: string): string | null {
  for (const raw of code.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("'") || line.startsWith("/'")) continue;
    const match = START_RE.exec(raw);
    if (match) return `@start${match[1].toLowerCase()}`;
    if (line.startsWith("@")) break;
  }
  return null;
}

/**
 * Heuristic PlantUML diagram-type classification. PlantUML picks the diagram
 * type from the body content for `@startuml` blocks; this mirrors that with a
 * small keyword score so the toolbar can show the detected type and symbol
 * extraction can pick the right rules.
 */
export function classifyPlantUml(code: string): PlantUmlKind {
  const tag = startTagOf(code);
  if (tag && START_TAG_TEMPLATES[tag]) {
    return START_TAG_TEMPLATES[tag] as PlantUmlKind;
  }

  const body = stripPlantUmlComments(code).toLowerCase();
  const scores: Record<string, number> = {};

  const add = (kind: string, score: number) => {
    scores[kind] = (scores[kind] ?? 0) + score;
  };

  if (
    /^\s*(participant|actor|boundary|control|collections|queue|database)\b/m.test(body) ||
    /^\s*entity\s+[\w.-]+(?:\s+as\s+[\w.-]+)?\s*$/m.test(body)
  ) {
    add("sequence", 3);
  }
  if (
    /^\s*[\w.-]+\s*(?:<--|->|-->|<-|->>|<<--|-->>|<<-|->x|<-x|o->|->o)\s*[\w.-]+\s*:/m.test(body)
  ) {
    add("sequence", 3);
  }
  if (/^\s*(alt|opt|loop|par|group|critical|autonumber|activate|deactivate)\b/m.test(body)) {
    add("sequence", 2);
  }

  if (/^\s*(class|interface|enum|abstract|annotation|exception|metaclass|stereotype|struct)\b/m.test(body)) {
    add("class", 3);
  }
  if (/^\s*entity\s+[\w.-]+\s*\{/m.test(body)) add("class", 3);
  if (/<\|--|--\|>|\*--|--\*|o--|--o/.test(body)) add("class", 2);

  if (/^\s*usecase\b/m.test(body)) add("usecase", 3);
  if (/^\s*\([^()\n]+\)\s*(?:as\b|-->|<--)/m.test(body)) add("usecase", 2);
  if (/^\s*actor\b/m.test(body) && !/^\s*(participant|boundary|control)\b/m.test(body)) {
    add("usecase", 1);
  }

  if (/^\s*start\s*$/m.test(body) && /^\s*:[^;\n]+;/m.test(body)) add("activity", 4);
  // Beta/new activity syntax: a bare `start`/`stop` line or a `:action;` line is
  // already unambiguous even before the user has written a complete diagram.
  if (/^\s*(start|stop)\s*$/m.test(body)) add("activity", 3);
  if (/^\s*:[^;\n]+;\s*$/m.test(body)) add("activity", 3);
  if (
    /^\s*(switch|case|endswitch|repeat|backward|swimlane|partition|package|rectangle|card|goto|label|detach|kill)\b/m.test(body) ||
    /^\s*\|[^|\n]+\|\s*$/m.test(body)
  ) {
    add("activity", 2);
  }
  // Activity group headers always open a brace block (`group/partition/
  // package/rectangle/card Name {`); this also breaks the sequence `group`
  // tie in favor of activity diagrams.
  if (/^\s*(?:group|partition|package|rectangle|card)\b[^\n{]*\{\s*$/m.test(body)) {
    add("activity", 3);
  }
  if (/^\s*(if|while)\s*\(.*\)\s*(then|is)\b/m.test(body)) add("activity", 2);
  if (/^\s*(fork|split)\s*$/m.test(body)) add("activity", 2);

  const stateDeclaration = /^\s*state\b/m.test(body);
  if (stateDeclaration || /\[\*\]/.test(body)) add("state", 3);
  // A labelled state transition such as `Idle --> Running : start` also
  // matches the sequence-message heuristic. Once the body declares a state,
  // let that declaration break the tie in favor of a state diagram.
  if (/-->/.test(body) && (stateDeclaration || /\[\*\]/.test(body))) add("state", 1);

  if (/^\s*(node|artifact|cloud|frame|storage|folder)\b/m.test(body)) add("deployment", 3);
  if (/^\s*(component)\b/m.test(body) || /\[[^\]\n]+\]\s*--/.test(body)) add("component", 3);

  if (/^\s*(object|map)\b/m.test(body)) add("object", 3);

  if (/^\s*(robust|concise|clock|binary)\b/m.test(body)) add("timing", 4);
  if (/^\s*@\d+\s*$/m.test(body)) add("timing", 2);

  let best: PlantUmlKind = "sequence";
  let bestScore = 0;
  for (const [kind, score] of Object.entries(scores)) {
    if (score > bestScore) {
      best = kind as PlantUmlKind;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : "unknown";
}

/** Best-matching template for the current document content. */
export function detectTemplate(code: string): DiagramTemplate | undefined {
  const tag = startTagOf(code);
  if (tag && START_TAG_TEMPLATES[tag]) {
    return findTemplateById(START_TAG_TEMPLATES[tag]);
  }
  const kind = classifyPlantUml(code);
  const id = UML_SUBTYPE_TEMPLATES[kind];
  if (id) return findTemplateById(id);
  return findTemplateById("sequence");
}

/** Full document text for a template (`@startxxx` + body + `@endxxx`). */
export function templateDocument(template: DiagramTemplate): string {
  return `${template.start}\n${template.body}\n${template.end}`;
}

/** Markdown fenced block for a template. */
export function buildPlantUmlBlock(template: DiagramTemplate): string {
  return ["```plantuml", template.start, template.body, template.end, "```"].join(
    "\n",
  );
}
