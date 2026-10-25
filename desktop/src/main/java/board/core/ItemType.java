package board.core;

/** 条目类型（wire 值与 Node status.json 的 type 字段一致）。 */
public enum ItemType {
  REQUIREMENT("requirement", "requirements"),
  BUG("bug", "bugs");

  private final String wire;
  private final String dirName;

  ItemType(String wire, String dirName) {
    this.wire = wire;
    this.dirName = dirName;
  }

  /** status.json / API 中的字符串形态。 */
  public String wire() {
    return wire;
  }

  /** data/ 下的目录名。 */
  public String dirName() {
    return dirName;
  }

  /** wire 值反解；未知返回 null。 */
  public static ItemType fromWire(String wire) {
    if ("requirement".equals(wire)) {
      return REQUIREMENT;
    }
    if ("bug".equals(wire)) {
      return BUG;
    }
    return null;
  }
}
