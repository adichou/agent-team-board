package board.core;

import java.util.List;
import java.util.Locale;

/** 关键词搜索与已完成档截断（README：搜索叠加当前档；已完成默认最近 100 项 + 截断提示）。 */
public final class SearchRules {

  public static final int DONE_LANE_LIMIT = 100;

  private SearchRules() {}

  /** 去空白归一。 */
  public static String normalize(String q) {
    return q == null ? "" : q.trim();
  }

  /** 命中：编号或标题包含（大小写不敏感）；空关键词恒命中。 */
  public static boolean matches(ItemStatus it, String q) {
    String needle = normalize(q).toLowerCase(Locale.ROOT);
    if (needle.isEmpty()) {
      return true;
    }
    return str(it.id).toLowerCase(Locale.ROOT).contains(needle)
        || str(it.title).toLowerCase(Locale.ROOT).contains(needle);
  }

  /**
   * 全量条目命中计数（跨档，反馈条「搜索命中条目 N 项」数据源；口径对齐浏览器
   * boardCountHint 的 totalHits = /api/search items 命中数，同样受 50 上限约束）。
   */
  public static int itemHitCount(List<ItemStatus> items, String q) {
    if (items == null) {
      return 0;
    }
    String needle = normalize(q).toLowerCase(Locale.ROOT);
    int count = 0;
    for (ItemStatus it : items) {
      if (needle.isEmpty() || str(it.id).toLowerCase(Locale.ROOT).contains(needle)
          || str(it.title).toLowerCase(Locale.ROOT).contains(needle)) {
        count++;
      }
    }
    return Math.min(count, DocSearch.MAX_HITS);
  }

  /**
   * 应用档位 + 关键词：done 档无关键词时按最新更新取前 100 并标记截断（有关键词不截断，
   * 便于搜索定位更早条目）；其余档不截断。
   */
  public static LaneView applyLane(List<ItemStatus> items, String lane, String q) {
    String needle = normalize(q);
    List<ItemStatus> inLane = items.stream().filter(it -> Lanes.laneOf(it).equals(lane)).toList();
    if ("done".equals(lane) && needle.isEmpty()) {
      List<ItemStatus> sorted = SortKeys.sort(inLane, "updated-desc");
      List<ItemStatus> visible = sorted.size() > DONE_LANE_LIMIT ? sorted.subList(0, DONE_LANE_LIMIT) : sorted;
      return new LaneView(visible, sorted.size() > DONE_LANE_LIMIT, inLane.size());
    }
    List<ItemStatus> matched = inLane.stream().filter(it -> matches(it, needle)).toList();
    return new LaneView(matched, false, inLane.size());
  }

  private static String str(String v) {
    return v == null ? "" : v;
  }

  /** 档位视图：可见条目 / 是否截断 / 档内总数。 */
  public record LaneView(List<ItemStatus> visible, boolean truncated, int totalInLane) {

    /** 截断提示文案（未截断为空串）。 */
    public String notice() {
      return truncated
          ? "已完成条目较多，仅显示最近 " + DONE_LANE_LIMIT + " 项（共 " + totalInLane
              + " 项）；更早条目可通过关键词搜索定位"
          : "";
    }
  }
}
