import { App, FuzzySuggestModal } from "obsidian";
import { DiagramTemplate, DIAGRAM_TEMPLATES } from "../templates";
import { t, templateLabel } from "../i18n";

export class DiagramTypeModal extends FuzzySuggestModal<DiagramTemplate> {
  constructor(
    app: App,
    private readonly onChoose: (template: DiagramTemplate) => void,
    private readonly defaultId?: string,
  ) {
    super(app);
    this.setPlaceholder(t("modal.typePlaceholder"));
  }

  getItems(): DiagramTemplate[] {
    const items = [...DIAGRAM_TEMPLATES];
    if (this.defaultId) {
      const index = items.findIndex((item) => item.id === this.defaultId);
      if (index > 0) {
        items.unshift(items.splice(index, 1)[0]);
      }
    }
    return items;
  }

  getItemText(item: DiagramTemplate): string {
    return `${templateLabel(item)}  (${item.start})`;
  }

  onChooseItem(item: DiagramTemplate): void {
    this.onChoose(item);
  }
}
