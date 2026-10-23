package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

/**
 * 桌面启动偏好（浏览器 localStorage 启动偏好的机器级等价载体）：
 * 语言（atb.lang）/ 需求排序记忆 / 项目选择记忆。缺失或损坏回默认；保存失败静默降级。
 */
public final class DesktopPrefs {

  /** 偏好快照（空串 = 未记忆）。 */
  public record Prefs(String lang, String reqSort, String project) {}

  private final Path file;

  public DesktopPrefs(Path file) {
    this.file = file;
  }

  /** 读取（缺失/损坏 → 默认空值）。 */
  public Prefs load() {
    JsonNode node = JsonUtil.readTree(file);
    if (node == null) {
      return new Prefs("", "", "");
    }
    return new Prefs(node.path("lang").asText(""), node.path("reqSort").asText(""),
        node.path("project").asText(""));
  }

  /** 保存（原子写；失败静默不抛——偏好不可用不阻塞功能）。 */
  public void save(Prefs prefs) {
    try {
      Files.createDirectories(file.getParent());
      JsonUtil.writeAtomic(file, Map.of(
          "lang", prefs.lang(), "reqSort", prefs.reqSort(), "project", prefs.project()));
    } catch (Exception e) {
      // 静默降级：偏好持久化失败不影响当前会话
    }
  }
}
