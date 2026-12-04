import { BaseCell } from "./BaseCell";


export default class InsertCell extends BaseCell {
  readonly description = "Insert Cell";

  constructor () {
    super("insert");
  }

  serialize() {
    return null
  }
}