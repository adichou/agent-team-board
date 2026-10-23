package board.core;

import com.fasterxml.jackson.databind.JsonNode;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 命令「最近执行」持久化（对齐浏览器 localStorage 口径，BUG-20260921-010 的桌面对应）：
 * 按项目隔离存于 agent-team-board/runtime/desktop/cmd-recents.json（runtime 本地留存、
 * 不进 git）；按命令去重前 10、仅成功执行计入由 CommandsViewModel 调用 record 保证；
 * 加载逐记录校验（损坏记录剔除、整体损坏回退空、超限截断），保存失败静默降级
 *（会话内口径，不阻塞执行）。残留的隐藏命令记录被忽略而非删除（REQ-20260922-001）。
 */
public final class CommandRecents {

  /** 上限（按命令去重前 10）。 */
  public static final int LIMIT = 10;

  /** 一条最近执行记录（vals 键为参数 label）。 */
  public record Recent(String name, Map<String, String> vals, String extra, String at) {}

  private final Path file;

  /** boardRoot 为 null（未初始化项目）时不持久化，仅会话内口径。 */
  public CommandRecents(Path boardRoot) {
    this.file = boardRoot == null ? null
        : boardRoot.resolve("runtime/desktop/cmd-recents.json");
  }

  /** 持久化文件路径（测试 / 排查用；可能为 null）。 */
  public Path file() {
    return file;
  }

  /** 装载：缺失 / 损坏 / 非数组 → 空；逐记录校验后截断至 LIMIT。 */
  public List<Recent> load() {
    if (file == null) {
      return List.of();
    }
    JsonNode root = JsonUtil.readTree(file);
    if (root == null || !root.isArray()) {
      return List.of();
    }
    List<Recent> out = new ArrayList<>();
    for (JsonNode r : root) {
      if (!valid(r)) {
        continue;
      }
      Map<String, String> vals = new LinkedHashMap<>();
      java.util.Iterator<Map.Entry<String, JsonNode>> fields = r.path("vals").fields();
      while (fields.hasNext()) {
        Map.Entry<String, JsonNode> field = fields.next();
        vals.put(field.getKey(), field.getValue().asText());
      }
      out.add(new Recent(r.path("name").asText(), Map.copyOf(vals), r.path("extra").asText(),
          r.path("at").asText()));
      if (out.size() == LIMIT) {
        break;
      }
    }
    return List.copyOf(out);
  }

  private static boolean valid(JsonNode r) {
    return r.isObject() && r.path("name").isTextual() && r.path("vals").isObject()
        && r.path("extra").isTextual() && r.path("at").isTextual() && stringVals(r.path("vals"));
  }

  private static boolean stringVals(JsonNode vals) {
    for (JsonNode v : vals) {
      if (!v.isTextual()) {
        return false;
      }
    }
    return true;
  }

  /** 保存：失败静默（记忆失败不阻塞执行）。 */
  public void save(List<Recent> recents) {
    if (file == null) {
      return;
    }
    try {
      List<Map<String, Object>> body = new ArrayList<>();
      for (Recent r : recents) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("name", r.name());
        row.put("vals", r.vals());
        row.put("extra", r.extra());
        row.put("at", r.at());
        body.add(row);
      }
      JsonUtil.writeAtomic(file, body);
    } catch (RuntimeException e) {
      // 写入失败（只读目录 / 目标被占等）：保持会话内行为
    }
  }

  /** 成功执行后记录（纯函数）：去重（旧同名剔除）、新记录置前、截断至 LIMIT。 */
  public static List<Recent> record(List<Recent> recents, String name, Map<String, String> vals, String extra,
      String at) {
    List<Recent> out = new ArrayList<>();
    out.add(new Recent(name, Map.copyOf(vals), extra, at));
    for (Recent r : recents) {
      if (out.size() == LIMIT) {
        break;
      }
      if (r.name().equals(name)) {
        continue;
      }
      out.add(r);
    }
    return List.copyOf(out);
  }
}
