package board.core;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** 看板列表排序（REQ-20260908-002，键枚举与 core.mjs BOARD_SORTS 一致；同值回退单号）。 */
public final class SortKeys {

  public static final List<String> SORTS =
      List.of("updated-desc", "updated-asc", "created-desc", "created-asc", "id-asc");

  public static final String DEFAULT = "updated-desc";

  private SortKeys() {}

  public static boolean isValid(String key) {
    return SORTS.contains(key);
  }

  /** 排序（非法键原顺序拷贝返回，不改入参）。 */
  public static List<ItemStatus> sort(List<ItemStatus> items, String sortKey) {
    if (!isValid(sortKey)) {
      return new ArrayList<>(items);
    }
    boolean byCreated = "created-desc".equals(sortKey) || "created-asc".equals(sortKey);
    boolean asc = "updated-asc".equals(sortKey) || "created-asc".equals(sortKey);
    Comparator<ItemStatus> comparator;
    if ("id-asc".equals(sortKey)) {
      comparator = Comparator.comparing(x -> str(x.id));
    } else {
      Comparator<ItemStatus> byTime = Comparator.comparing(x -> byCreated ? str(x.createdAt) : str(x.updatedAt));
      if (asc) {
        comparator = byTime.thenComparing(x -> str(x.id));
      } else {
        comparator = byTime.reversed().thenComparing(x -> str(x.id));
      }
    }
    return items.stream().sorted(comparator).toList();
  }

  private static String str(String v) {
    return v == null ? "" : v;
  }
}
