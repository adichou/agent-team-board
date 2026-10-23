package board.tests.core;

import board.core.CommandRecents;
import board.core.JsonUtil;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 C10（最近执行持久化：加载校验 / 截断 / 去重记录 / 保存容错）。单号：REQ-20261023-003 */
public class CommandRecentsTest {

  private Path tmp;
  private Path board;

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-recents-");
    board = Files.createDirectories(tmp.resolve("agent-team-board"));
    Files.createDirectories(board.resolve("runtime/desktop"));
  }

  private void seed(String json) throws Exception {
    Files.writeString(new CommandRecents(board).file(), json);
  }

  private static Map<String, String> vals(String... pairs) {
    Map<String, String> out = new LinkedHashMap<>();
    for (int i = 0; i + 1 < pairs.length; i += 2) {
      out.put(pairs[i], pairs[i + 1]);
    }
    return out;
  }

  // C10a：加载容错（缺失 / 损坏 / 非数组）与逐记录校验过滤
  @Test
  public void loadValidation() throws Exception {
    assertEquals(new CommandRecents(board).load().size(), 0, "文件缺失 → 空");
    seed("{broken");
    assertEquals(new CommandRecents(board).load().size(), 0, "损坏 → 空");
    seed("{\"a\":1}");
    assertEquals(new CommandRecents(board).load().size(), 0, "非数组 → 空");
    seed("""
        [
          {"name": "show", "vals": {"ID": "REQ-1"}, "extra": "--json", "at": "10:00:00"},
          {"vals": {"ID": "REQ"}, "extra": "", "at": "10:00:01"},
          {"name": "a", "extra": "", "at": "10:00:02"},
          {"name": "b", "vals": ["x"], "extra": "", "at": "10:00:03"},
          {"name": "c", "vals": {"k": 3}, "extra": "", "at": "10:00:04"},
          {"name": "d", "vals": {}, "at": "10:00:05"},
          {"name": "f", "vals": {}, "extra": ""},
          {"name": "e", "vals": {}, "extra": "", "extra2": "x", "at": "10:00:06"},
          "junk",
          {"name": "list", "vals": {}, "extra": "", "at": "10:00:07"}
        ]
        """);
    List<CommandRecents.Recent> loaded = new CommandRecents(board).load();
    assertEquals(loaded.size(), 3, "仅完整记录保留（缺 name / vals / 值非串 / 缺 at / 非对象 均剔除；多余字段容忍）");
    assertEquals(loaded.get(0).name(), "show");
    assertEquals(loaded.get(0).vals(), Map.of("ID", "REQ-1"));
    assertEquals(loaded.get(0).extra(), "--json");
    assertEquals(loaded.get(1).name(), "e", "多余字段不影响记录有效性");
    assertEquals(loaded.get(2).name(), "list");
    assertEquals(new CommandRecents(null).load().size(), 0, "未初始化项目不持久化");
  }

  // C10b：超限截断（11 条 → 10）
  @Test
  public void loadCapsAtLimit() throws Exception {
    StringBuilder json = new StringBuilder("[");
    for (int i = 1; i <= 12; i++) {
      json.append(i > 1 ? "," : "")
          .append("{\"name\": \"c").append(i).append("\", \"vals\": {}, \"extra\": \"\", \"at\": \"t").append(i)
          .append("\"}");
    }
    json.append("]");
    seed(json.toString());
    List<CommandRecents.Recent> loaded = new CommandRecents(board).load();
    assertEquals(loaded.size(), CommandRecents.LIMIT);
    assertEquals(loaded.get(0).name(), "c1");
    assertEquals(loaded.get(9).name(), "c10");
  }

  // C10c：record 去重置前 / 上限 / 保存回读 / 保存失败静默 / null 项目 no-op
  @Test
  public void recordDedupAndSave() throws Exception {
    List<CommandRecents.Recent> base = List.of(
        new CommandRecents.Recent("show", Map.of("ID", "旧"), "--json", "09:00:00"),
        new CommandRecents.Recent("list", Map.of(), "", "09:30:00"));
    List<CommandRecents.Recent> recorded = CommandRecents.record(base, "show", vals("ID", "REQ-2"),
        "", "10:00:00");
    assertEquals(recorded.size(), 2);
    assertEquals(recorded.get(0).name(), "show", "同名旧记录剔除、新记录置前");
    assertEquals(recorded.get(0).vals(), Map.of("ID", "REQ-2"));
    assertEquals(recorded.get(1).name(), "list");
    // 上限：从 10 条挤出最旧
    List<CommandRecents.Recent> full = new java.util.ArrayList<>();
    for (int i = 1; i <= 10; i++) {
      full.add(new CommandRecents.Recent("c" + i, Map.of(), "", "t" + i));
    }
    List<CommandRecents.Recent> capped = CommandRecents.record(full, "new", Map.of(), "", "t");
    assertEquals(capped.size(), 10);
    assertEquals(capped.get(0).name(), "new");
    assertEquals(capped.get(9).name(), "c9", "最旧被淘汰");
    // 空清单记录（循环零次分支）
    assertEquals(CommandRecents.record(List.of(), "solo", Map.of(), "", "t").size(), 1);
    // 保存与回读
    CommandRecents store = new CommandRecents(board);
    store.save(recorded);
    assertEquals(store.load().size(), 2);
    assertEquals(store.load().get(0).name(), "show");
    // 空清单保存（循环零次分支）
    store.save(List.of());
    assertEquals(store.load().size(), 0);
    // 保存失败静默：目标目录置为只读，写入抛错被吞
    Path file = store.file();
    Path dir = file.getParent();
    assertTrue(dir.toFile().setWritable(false), "测试前提：目录可置只读");
    store.save(recorded);
    dir.toFile().setWritable(true);
    assertEquals(store.load().size(), 0, "保存失败静默，原文件内容不受影响");
    // null 项目保存 no-op
    new CommandRecents(null).save(recorded);
  }
}
