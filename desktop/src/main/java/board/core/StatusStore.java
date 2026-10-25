package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.file.Path;

/** 条目状态文件读写（runtime/status/<ID>.json；损坏抛错、缺失/坏内容 readOrNull 返回 null）。 */
public final class StatusStore {

  private StatusStore() {}

  /** 读状态：缺 id/status 视为损坏抛错。 */
  public static ItemStatus read(Path itemDir) {
    ItemStatus st = readOrNull(itemDir);
    if (st == null || st.id == null || st.status == null) {
      throw new AtbException(itemDir + " 缺少合法的状态文件（runtime/status/" + itemDir.getFileName() + ".json）");
    }
    return st;
  }

  /** 容错读（缺失/损坏/坏 JSON 返回 null）。 */
  public static ItemStatus readOrNull(Path itemDir) {
    JsonNode node = JsonUtil.readTree(BoardPaths.statusFileOfItemDir(itemDir));
    if (node == null) {
      return null;
    }
    try {
      return JsonUtil.MAPPER.treeToValue(node, ItemStatus.class);
    } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
      return null;
    }
  }

  /** 原子写状态文件。 */
  public static void write(Path itemDir, ItemStatus st) {
    JsonUtil.writeAtomic(BoardPaths.statusFileOfItemDir(itemDir), st);
  }

  /** 追加历史。 */
  public static void pushHistory(ItemStatus st, String from, String to, String by, String note, String atIso) {
    ItemStatus.HistoryEntry entry = new ItemStatus.HistoryEntry();
    entry.at = atIso;
    entry.from = from;
    entry.to = to;
    entry.by = by;
    entry.note = note == null ? "" : note;
    st.history.add(entry);
  }
}
