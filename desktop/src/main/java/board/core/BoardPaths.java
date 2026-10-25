package board.core;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/** 板根/数据/运行数据路径定位（对齐 core.mjs 数据分域布局）。 */
public final class BoardPaths {

  public static final String BOARD_REL_DIR = "agent-team-board";
  public static final String RUNTIME_IGNORE_LINE = BOARD_REL_DIR + "/runtime/";

  private BoardPaths() {}

  /** 向上查找板根（存在 agent-team-board/data 或 agent-team-board/runtime 即认定已初始化）。 */
  public static Path boardRootFrom(Path cwd) {
    if (cwd == null) {
      return null;
    }
    Path dir = cwd.toAbsolutePath().normalize();
    while (dir != null) {
      Path board = dir.resolve(BOARD_REL_DIR);
      if (Files.exists(board.resolve("data")) || Files.exists(board.resolve("runtime"))) {
        return board;
      }
      dir = dir.getParent();
    }
    return null;
  }

  /** 条目目录向上有界查找板根（≤maxLevels 层，未命中返回 null）。 */
  public static Path boardRootFromItemDir(Path itemDir, int maxLevels) {
    Path dir = itemDir.toAbsolutePath().normalize();
    for (int i = 0; i <= maxLevels; i++) {
      if (Files.exists(dir.resolve("runtime"))) {
        return dir;
      }
      dir = dir.getParent();
      if (dir == null) {
        return null;
      }
    }
    return null;
  }

  /** 条目实时状态文件（runtime/status/<ID>.json）。 */
  public static Path statusFileOfItemDir(Path itemDir) {
    Path board = boardRootFromItemDir(itemDir, 8);
    if (board == null) {
      return itemDir.resolve("status.json");
    }
    return board.resolve("runtime/status").resolve(itemDir.getFileName() + ".json");
  }

  public static Path itemsRoot(Path boardRoot) {
    return boardRoot.resolve("data");
  }

  public static Path runtimeRoot(Path boardRoot) {
    return boardRoot.resolve("runtime");
  }

  public static Path projectRootOf(Path boardRoot) {
    return boardRoot.toAbsolutePath().normalize().getParent();
  }

  /** git 仓库根（存在 .git 即认定）。 */
  public static Path gitRootFrom(Path cwd) {
    Path dir = cwd.toAbsolutePath().normalize();
    while (dir != null) {
      if (Files.exists(dir.resolve(".git"))) {
        return dir;
      }
      dir = dir.getParent();
    }
    return null;
  }

  /** 根 .gitignore 幂等追加唯一忽略规则（初始化用；返回是否修改）。 */
  public static boolean ensureRuntimeIgnore(Path projectRoot) throws IOException {
    Path gi = projectRoot.resolve(".gitignore");
    String cur = JsonUtil.readString(gi);
    if (cur == null) {
      cur = "";
    }
    if (List.of(cur.split("\n")).contains(RUNTIME_IGNORE_LINE)) {
      return false;
    }
    String base = cur.replaceAll("\n+$", "");
    Files.writeString(gi, (base.isEmpty() ? "" : base + "\n") + RUNTIME_IGNORE_LINE + "\n");
    return true;
  }
}
