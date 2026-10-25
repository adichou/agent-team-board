package board.core;

import java.time.LocalDate;
import java.util.regex.Pattern;

/** 编号规则（REQ-/BUG-YYYYMMDD-NNN，与 core.mjs ID_RE 同口径）。 */
public final class Ids {

  public static final Pattern ID_RE = Pattern.compile("^(REQ|BUG)-\\d{8}-\\d{3,}$");

  private Ids() {}

  public static boolean isValid(String id) {
    return id != null && ID_RE.matcher(id).matches();
  }

  /** 非法编号抛错（消息与 Node 同口径）。 */
  public static void requireValid(String id) {
    if (!isValid(id)) {
      throw new AtbException("非法编号：" + id + "（形如 REQ-YYYYMMDD-NNN / BUG-YYYYMMDD-NNN）");
    }
  }

  /** 编号前缀 → 类型（非法抛错）。 */
  public static ItemType typeOf(String id) {
    requireValid(id);
    return id.startsWith("REQ") ? ItemType.REQUIREMENT : ItemType.BUG;
  }

  /** 本地日期戳（YYYYMMDD）。 */
  public static String localDateStamp(LocalDate date) {
    return "%04d%02d%02d".formatted(date.getYear(), date.getMonthValue(), date.getDayOfMonth());
  }

  /** 十进制左补零。 */
  public static String pad(int n, int len) {
    return String.format("%0" + len + "d", n);
  }
}
