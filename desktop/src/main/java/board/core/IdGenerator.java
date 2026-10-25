package board.core;

import java.nio.file.Path;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;

/** 编号生成（按日重置计数器 + config.lock 互斥，对齐 core.mjs nextId）。 */
public final class IdGenerator {

  private static final java.time.Duration CONFIG_LOCK_STALE = java.time.Duration.ofSeconds(30);

  private IdGenerator() {}

  /** 生成下一个编号（REQ-/BUG-YYYYMMDD-NNN）。 */
  public static String nextId(Path boardRoot, ItemType type, Clock clock) {
    if (type == null) {
      throw new AtbException("非法类型：null");
    }
    Path lockPath = boardRoot.resolve("runtime/.locks/config.lock");
    Locks.acquire(lockPath, CONFIG_LOCK_STALE, Map.of("pid", ProcessHandle.current().pid()));
    try {
      Path cfgPath = boardRoot.resolve("runtime/config.json");
      com.fasterxml.jackson.databind.JsonNode cfg = JsonUtil.readTree(cfgPath);
      String date = cfg == null || cfg.path("date").asText("").isEmpty() ? "" : cfg.path("date").asText();
      String today = Ids.localDateStamp(LocalDate.now(clock));
      int requirementCount = cfg == null ? 0 : cfg.path("counters").path("requirement").asInt(0);
      int bugCount = cfg == null ? 0 : cfg.path("counters").path("bug").asInt(0);
      if (!today.equals(date)) {
        date = today;
        requirementCount = 0;
        bugCount = 0;
      }
      int next;
      if (type == ItemType.REQUIREMENT) {
        requirementCount++;
        next = requirementCount;
      } else {
        bugCount++;
        next = bugCount;
      }
      JsonUtil.writeAtomic(cfgPath, Map.of(
          "version", 1,
          "date", date,
          "counters", Map.of("requirement", requirementCount, "bug", bugCount)));
      String prefix = type == ItemType.REQUIREMENT ? "REQ" : "BUG";
      return prefix + "-" + date + "-" + Ids.pad(next, 3);
    } finally {
      Locks.release(lockPath);
    }
  }
}
