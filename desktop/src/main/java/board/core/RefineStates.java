package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 完善三态索引（runtime/refine/states.json，对齐 refine-states.mjs）。 */
public final class RefineStates {

  public static final List<String> STATES = List.of("unrefined", "refining", "refined");

  private RefineStates() {}

  /** 记录（reattended：再接受标记）。 */
  public record RefineRec(String state, String updatedAt, String runId, boolean reaccepted) {}

  private static Path statesPath(Path boardRoot) {
    return boardRoot.resolve("runtime/refine/states.json");
  }

  /** 全量读取（缺失/损坏 → 空 map）。 */
  public static Map<String, RefineRec> read(Path boardRoot) {
    Map<String, RefineRec> out = new LinkedHashMap<>();
    JsonNode node = JsonUtil.readTree(statesPath(boardRoot));
    if (node == null || !node.path("items").isObject()) {
      return out;
    }
    node.path("items").fields().forEachRemaining(entry -> {
      JsonNode rec = entry.getValue();
      String state = rec.path("state").asText(null);
      if (state != null && STATES.contains(state)) {
        out.put(entry.getKey(), new RefineRec(state,
            rec.path("updatedAt").asText(""),
            rec.path("runId").asText(null),
            rec.path("reaccepted").asBoolean(false)));
      }
    });
    return out;
  }

  /** 单条状态；无记录返回 null。 */
  public static String stateOf(Path boardRoot, String id) {
    RefineRec rec = read(boardRoot).get(id);
    return rec == null ? null : rec.state();
  }

  /** 置位（非法状态拒绝；整体原子写回）。 */
  public static void set(Path boardRoot, String id, String state, boolean reaccepted) {
    if (!STATES.contains(state)) {
      throw new AtbException("非法完善状态：" + state + "（合法值：" + String.join(" | ", STATES) + "）");
    }
    JsonNode node = JsonUtil.readTree(statesPath(boardRoot));
    Map<String, Object> items = new LinkedHashMap<>();
    if (node != null && node.path("items").isObject()) {
      node.path("items").fields().forEachRemaining(entry -> items.put(entry.getKey(), JsonUtil.MAPPER.convertValue(entry.getValue(), Map.class)));
    }
    Map<String, Object> rec = new LinkedHashMap<>();
    rec.put("state", state);
    rec.put("updatedAt", java.time.Instant.now().toString());
    if (reaccepted) {
      rec.put("reaccepted", true);
    }
    items.put(id, rec);
    try {
      Files.createDirectories(statesPath(boardRoot).getParent());
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    JsonUtil.writeAtomic(statesPath(boardRoot), Map.of("version", 1, "items", items));
  }

  /** 排序辅助（保持确定性）。 */
  public static List<String> sortedIds(Path boardRoot) {
    return read(boardRoot).keySet().stream().sorted(Comparator.naturalOrder()).toList();
  }

  /** 兼容：无记录条目按「未完善」展示。 */
  public static String displayStateOf(Path boardRoot, String id) {
    String state = stateOf(boardRoot, id);
    return state == null ? "unrefined" : state;
  }

  /** 完善徽标（REQ-20260908-020：已接受单三态标记；非已接受不展示）。 */
  public record Badge(String label, String hint) {}

  /** 徽标三态：null/未知状态回退「未完善」；status 非 accepted 返回 null（不展示）。 */
  public static Badge badge(String status, String state) {
    if (!"accepted".equals(status)) {
      return null;
    }
    if ("refining".equals(state)) {
      return new Badge("完善中", "子代理正在完善本文档");
    }
    if ("refined".equals(state)) {
      return new Badge("已完善", "文档已由 AI 分析补全");
    }
    return new Badge("未完善", "已接受未完善：可由 AI 分析任务补全文档");
  }
}
