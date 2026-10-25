package board.core;

import java.util.List;
import java.util.Map;

/** 六档派生（REQ-20260906-013：in-progress 按 agentCompletedAt 分 developing/confirming）。 */
public final class Lanes {

  public static final List<String> LANES =
      List.of("submitted", "accepted", "planned", "developing", "confirming", "done");

  public static final Map<String, String> LABEL = Map.of(
      "submitted", "待接受",
      "accepted", "已接受",
      "planned", "已计划",
      "developing", "开发中",
      "confirming", "待测试",
      "done", "已完成");

  public static final Map<String, String> HINT = Map.of(
      "submitted", "新条目，等待人工接受",
      "accepted", "已接受，可在详情页「移入计划」排入开发计划",
      "planned", "已排入开发计划，开发启动后最旧优先处理",
      "developing", "Agent 开发中（未上报）",
      "confirming", "Agent 已上报完成，等待人工测试",
      "done", "已人工确认完成");

  private Lanes() {}

  /** 派生档位。 */
  public static String laneOf(ItemStatus it) {
    if ("in-progress".equals(it.status)) {
      return it.agentCompletedAt != null && !it.agentCompletedAt.isEmpty() ? "confirming" : "developing";
    }
    return it.status;
  }

  public static String label(String lane) {
    return LABEL.get(lane);
  }

  public static String hint(String lane) {
    return HINT.get(lane);
  }

  public static boolean isValidFilter(String key) {
    return key != null && LANES.contains(key);
  }

  /** 六档 chips 计数与选中态。 */
  public static List<LabelCount> counts(List<ItemStatus> items, String active) {
    return LANES.stream().<LabelCount>mapMulti((lane, downstream) -> {
      long count = items.stream().filter(it -> laneOf(it).equals(lane)).count();
      downstream.accept(new LabelCount(lane, LABEL.get(lane), count, lane.equals(active)));
    }).toList();
  }

  /** 档位 chip 数据。 */
  public record LabelCount(String key, String label, long count, boolean active) {}
}
