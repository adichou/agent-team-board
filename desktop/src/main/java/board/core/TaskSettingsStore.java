package board.core;

import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.file.Path;

/**
 * 批量任务设置存储（REQ-20260908-020 / REQ-20260909-010，task-settings.mjs 可见口径）：
 * 「完善完成后自动转入计划」开关（refine.autoPlanAfterDone，默认关闭＝人工移入计划）。
 * 宽松读：缺失/损坏/非严格 true 一律视为关闭；保存仅改该字段，其他分区（agents/models/
 * quality/developmentTesting 等桌面未开放编辑的分区）原样保留不丢失。
 */
public final class TaskSettingsStore {

  private TaskSettingsStore() {}

  private static Path settingsFile(Path board) {
    return board.resolve("runtime/tasks/settings.json");
  }

  /** 完善流转开关读取（仅严格 true 视为开启）。 */
  public static boolean autoPlanOn(Path board) {
    com.fasterxml.jackson.databind.JsonNode saved = JsonUtil.readTree(settingsFile(board));
    return saved != null && saved.path("refine").path("autoPlanAfterDone").isBoolean()
        && saved.path("refine").path("autoPlanAfterDone").asBoolean();
  }

  /** 保存完善流转开关：merge 既有 JSON（文件内其他分区原样保留），缺失则建默认骨架。 */
  public static void saveAutoPlan(Path board, boolean on) {
    com.fasterxml.jackson.databind.JsonNode saved = JsonUtil.readTree(settingsFile(board));
    ObjectNode root = saved instanceof ObjectNode obj ? obj
        : JsonUtil.MAPPER.createObjectNode();
    ObjectNode refine = root.has("refine") && root.get("refine").isObject()
        ? (ObjectNode) root.get("refine") : root.putObject("refine");
    refine.put("autoPlanAfterDone", on);
    JsonUtil.writeAtomic(settingsFile(board), root);
  }
}
