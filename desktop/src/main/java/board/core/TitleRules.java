package board.core;

/** 标题校验（去空白非空、≤120 码位，与 core.mjs createItem/editItem 同口径）。 */
public final class TitleRules {

  public static final int MAX_LENGTH = 120;

  private TitleRules() {}

  /** 校验并返回归一标题（空白拒绝 / 超长拒绝）。 */
  public static String validate(String raw) {
    String title = raw == null ? "" : raw.trim();
    if (title.isEmpty()) {
      throw new AtbException("标题不能为空");
    }
    if (title.codePointCount(0, title.length()) > MAX_LENGTH) {
      throw new AtbException("标题过长（不超过 " + MAX_LENGTH + " 字）");
    }
    return title;
  }
}
