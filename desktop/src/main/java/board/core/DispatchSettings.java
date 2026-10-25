package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * 派发设置与模型待处理记录（dispatch-store.mjs 设置页可见口径）：
 * 设置读取容错（缺失/损坏按默认生效，不阻塞设置页——BUG-20260920-001 局部失败口径），
 * 未初始化项目（无板根）如实报错由设置页呈现「派发设置加载失败 + 重试」错误卡；
 * 模型待处理（REQ-20260906-024）：runtime/dispatch/pending.json open 记录计数（顶栏
 * 「待处理 N」badge 数据源），损坏/缺失容错为空。
 */
public final class DispatchSettings {

  /** 待处理记录（非敏感字段）。 */
  public record PendingItem(String requestId, String itemId, String kind, String summary,
                            String status, String updatedAt) {}

  private DispatchSettings() {}

  /**
   * 读取派发设置：缺失/损坏 → null（默认生效，成功态）；未初始化（board null）→ AtbException。
   */
  public static JsonNode load(Path board) {
    if (board == null) {
      throw new AtbException("未找到 agent-team-board，请先初始化");
    }
    return JsonUtil.readTree(board.resolve("runtime/dispatch/settings.json"));
  }

  /** open 待处理记录（updatedAt 倒序）；缺失/损坏/无板根容错为空。 */
  public static List<PendingItem> pendingOpen(Path board) {
    List<PendingItem> open = new ArrayList<>();
    JsonNode saved = board == null ? null
        : JsonUtil.readTree(board.resolve("runtime/dispatch/pending.json"));
    JsonNode items = saved == null ? null : saved.path("items");
    if (items == null || !items.isObject()) {
      return open;
    }
    items.forEach(node -> {
      if ("open".equals(node.path("status").asText(null))) {
        open.add(new PendingItem(node.path("requestId").asText(""), node.path("itemId").asText(""),
            node.path("kind").asText(""), node.path("summary").asText(""), node.path("status").asText(),
            node.path("updatedAt").asText("")));
      }
    });
    open.sort(Comparator.comparing(PendingItem::updatedAt).reversed());
    return open;
  }
}
