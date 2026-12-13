import { BaseCell, type DatabasePageBreakCell } from "./BaseCell";


export default class PageBreakCell extends BaseCell {
  readonly description = "Page Break Cell";

  constructor (arg?: DatabasePageBreakCell) {
    super("import", arg?.id);
  }

  serialize(): DatabasePageBreakCell {
    return {
      type: "pageBreak",
      id: this.id
    };
  }
}