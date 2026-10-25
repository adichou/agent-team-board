package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.TimeUnit;

/**
 * 旧布局一键迁移（REQ-20260916-007，migrate-layout.mjs 同构）：
 * docs/agent-team-board/ → agent-team-board/{data,runtime}。
 * 条目文档（markdown / attachments 等，status.json 除外）git mv（保留历史）或直接移动 → data/；
 * status.json → runtime/status/&lt;ID&gt;.json（被跟踪者先退出索引，本地保留）；
 * 其余目录/文件（config.json、.locks、模块账本等应用数据）→ runtime/（被跟踪者退出版本控制）。
 * batch-execution.md 目标由调用方/本仓库标记决定（skills/agent-team-board/ 或 runtime 共享文档）。
 * BUG-20260924-001：目标已存在不再一律报错——目录对目录递归合并；同名同内容判重保一份；
 * 同名异内容 / 类型冲突报「迁移冲突」双方保留。幂等可重试；迁移前后条目清单核验一致。
 */
public final class LayoutMigration {

  private static final String LEGACY_REL_DIR = "docs/agent-team-board";
  private static final String LEGACY_PREFIX = LEGACY_REL_DIR + "/";

  /** 布局探测结果（legacy / modern / 均无；projectRoot 为标记所在目录规范化路径）。 */
  public record State(boolean legacy, boolean modern, Path projectRoot, Path legacyDir) {}

  /** 迁移统计（四路计数口径与 migrate-layout.mjs 一致）。 */
  public record Moved(int gitMv, int plain, int untracked, int duplicate) {}

  /** 迁移结果：changed=false 时 reason 说明（已是新布局）；items 为迁移后条目数。 */
  public record Result(boolean changed, String reason, int items, Moved moved) {}

  /** 条目清单记录（核验用）。 */
  public record Item(String status, String title) {}

  /** 迁移过程逐路路径清单（movePath 逐项登记；migrate 汇总为 Moved 计数）。 */
  public static final class Moves {

    private final List<String> gitMv = new ArrayList<>();
    private final List<String> plain = new ArrayList<>();
    private final List<String> untracked = new ArrayList<>();
    private final List<String> duplicate = new ArrayList<>();

    public List<String> gitMv() {
      return gitMv;
    }

    public List<String> plain() {
      return plain;
    }

    public List<String> untracked() {
      return untracked;
    }

    public List<String> duplicate() {
      return duplicate;
    }
  }

  private final String gitBinary;

  public LayoutMigration(String gitBinary) {
    this.gitBinary = gitBinary;
  }

  // ---------- 探测 ----------

  /** 向上探测布局标记：docs/agent-team-board（旧）优先，其次 agent-team-board/{data,runtime}（新）。 */
  public State state(Path cwd) {
    Path dir = cwd.toAbsolutePath().normalize();
    while (dir != null) {
      Path legacy = dir.resolve(LEGACY_REL_DIR);
      if (Files.exists(legacy)) {
        return new State(true, false, real(dir), real(legacy));
      }
      Path board = dir.resolve(BoardPaths.BOARD_REL_DIR);
      if (Files.exists(board.resolve("data")) || Files.exists(board.resolve("runtime"))) {
        return new State(false, true, real(dir), null);
      }
      dir = dir.getParent();
    }
    return new State(false, false, cwd.toAbsolutePath().normalize(), null);
  }

  /** 设置页三态提示文案。 */
  public static String hint(State st) {
    if (st.legacy()) {
      return "检测到旧布局（docs/agent-team-board/）：可一键迁移到新布局（agent-team-board/）";
    }
    if (st.modern()) {
      return "已是新布局（agent-team-board/），无需迁移";
    }
    return "未检测到看板数据：请用「初始化项目」新建";
  }

  // ---------- 迁移 ----------

  /** 迁移旧布局项目；已是新布局 → changed=false；无看板数据 → 抛错。 */
  public Result migrate(Path cwd, Path skillsDir) {
    State st = state(cwd);
    if (!st.legacy()) {
      if (st.modern()) {
        return new Result(false, "已是新布局（agent-team-board/），无需迁移", 0,
            new Moved(0, 0, 0, 0));
      }
      throw new AtbException("未找到旧布局数据（docs/agent-team-board）：请先在项目根执行 atb init");
    }
    Path root = st.projectRoot();
    Path legacyDir = st.legacyDir();
    Path skills = skillsDir;
    if (skills == null) {
      Path own = root.resolve("skills/agent-team-board");
      if (Files.exists(own.resolve("SKILL.md"))) {
        skills = own; // 本产品仓库标记：机制文档按用户数据归 skills/
      }
    }
    Path board = root.resolve(BoardPaths.BOARD_REL_DIR);
    Path dataDir = board.resolve("data");
    Path runtimeDir = board.resolve("runtime");
    Path statusDir = runtimeDir.resolve("status");
    boolean hasGit = isGitRepo(root);
    Set<String> tracked = hasGit ? trackedFiles(root) : null;

    // 迁移前清单基线：旧布局残留 ∪ 已迁入 data 的条目（部分迁移后重入续迁）
    Map<String, Item> before = itemInventory(legacyDir, null);
    for (Map.Entry<String, Item> entry : itemInventory(dataDir, statusDir).entrySet()) {
      before.putIfAbsent(entry.getKey(), entry.getValue());
    }

    Moves moves = new Moves();
    mkdirs(dataDir);
    mkdirs(statusDir);
    for (Path src : listSorted(legacyDir)) {
      String name = src.getFileName().toString();
      if ("batch-execution.md".equals(name) && skills != null) {
        mkdirs(skills);
        movePath(root, src, skills.resolve(name), tracked, moves, false);
        continue;
      }
      if ("requirements".equals(name) || "bugs".equals(name)) {
        for (Path itemDir : listSorted(src)) {
          if (!Files.isDirectory(itemDir)) { // 非条目杂项：归 runtime 同名子目录
            movePath(root, itemDir, runtimeDir.resolve(name).resolve(itemDir.getFileName()),
                tracked, moves, true);
            continue;
          }
          migrateItemDir(root, itemDir, dataDir.resolve(name).resolve(itemDir.getFileName()),
              statusDir, tracked, moves);
        }
        continue;
      }
      movePath(root, src, runtimeDir.resolve(name), tracked, moves, true);
    }

    // 兜底：旧前缀下仍被跟踪的残留（整目录搬移绕过索引等）退出索引
    if (hasGit) {
      for (String path : trackedFiles(root)) {
        if (path.startsWith(LEGACY_PREFIX)) {
          git(root, "rm", "-q", "--cached", "--ignore-unmatch", "--", path);
          moves.untracked.add(path);
        }
      }
    }
    pruneEmptyTree(legacyDir);
    removeEmptyDirsUp(Files.exists(legacyDir) ? legacyDir : legacyDir.getParent(), root);
    try {
      BoardPaths.ensureRuntimeIgnore(root);
    } catch (IOException e) {
      throw new AtbException("迁移执行失败：无法写入 .gitignore：" + e.getMessage());
    }

    Map<String, Item> after = itemInventory(dataDir, statusDir);
    verifyInventory(before, after);
    return new Result(true, null, after.size(), new Moved(moves.gitMv().size(),
        moves.plain().size(), moves.untracked().size(), moves.duplicate().size()));
  }

  /** 迁移前后条目清单核验：键集一致且逐条状态/标题一致，否则抛「迁移核验失败」。 */
  public static void verifyInventory(Map<String, Item> before, Map<String, Item> after) {
    if (!before.keySet().equals(after.keySet())) {
      throw new AtbException("迁移核验失败：条目清单不一致（前 " + before.size() + " 后 " + after.size()
          + "）；数据已保留，请人工核对后重试");
    }
    for (Map.Entry<String, Item> entry : before.entrySet()) {
      Item expect = entry.getValue();
      Item actual = after.get(entry.getKey());
      if (actual == null || !actual.status().equals(expect.status())
          || !actual.title().equals(expect.title())) {
        throw new AtbException("迁移核验失败：" + entry.getKey() + " 状态/标题不一致（前 "
            + expect.status() + "/" + expect.title() + " 后 "
            + (actual == null ? "缺失" : actual.status() + "/" + actual.title()) + "）");
      }
    }
  }

  /**
   * 路径搬移：已跟踪 → git mv（保留历史）；未跟踪 → 直接 rename；
   * untrack（应用数据退出版本控制）→ git rm --cached 后 rename（本地保留）。
   * 目标已存在：目录对目录递归合并；同名同内容判重保一份；异内容/类型冲突报「迁移冲突」。
   * 源不存在（幂等重入）静默跳过。
   */
  public void movePath(Path root, Path src, Path dst, Set<String> tracked, Moves moves,
                       boolean untrack) {
    if (!Files.exists(src)) {
      return; // 已迁移过（幂等重入）
    }
    mkdirs(dst.getParent());
    String rel = relOf(root, src);
    boolean isTracked = tracked != null && tracked.contains(rel);
    if (Files.exists(dst)) {
      boolean srcDir = Files.isDirectory(src);
      boolean dstDir = Files.isDirectory(dst);
      if (srcDir && dstDir) {
        for (Path child : listSorted(src)) {
          movePath(root, child, dst.resolve(child.getFileName()), tracked, moves, untrack);
        }
        deleteQuietly(src); // 合并后空壳清理（非空保留待重试）
        return;
      }
      if (!srcDir && !dstDir) {
        if (!sameContent(src, dst)) {
          throw new AtbException("迁移冲突：" + dst + "（源 " + src + "）同名文件内容不同；"
              + "双方数据均已保留，请人工核对处理后再重试");
        }
        boolean dstTracked = tracked != null && tracked.contains(relOf(root, dst));
        if (isTracked && !dstTracked) {
          deleteQuietly(dst); // 内容一致：让位给 git mv / untrack 流程（保历史与跟踪口径）
        } else {
          if (isTracked) {
            git(root, "rm", "-q", "--", rel);
          } else {
            deleteQuietly(src);
          }
          moves.duplicate.add(rel);
          return;
        }
      } else {
        throw new AtbException("迁移冲突：" + dst + "（源 " + src + "）类型不一致（源为"
            + (srcDir ? "目录" : "文件") + "、目标为" + (dstDir ? "目录" : "文件") + "）；"
            + "双方数据均已保留，请人工核对处理后再重试");
      }
    }
    if (untrack && isTracked) {
      git(root, "rm", "-q", "--cached", "--", rel);
      rename(src, dst);
      moves.untracked.add(rel);
      return;
    }
    if (isTracked) {
      git(root, "mv", "--", rel, relOf(root, dst));
      moves.gitMv.add(rel);
      return;
    }
    rename(src, dst);
    moves.plain.add(rel);
  }

  // ---------- 内部 ----------

  /** 单个条目目录迁移：文档 → data 同构路径；status.json → runtime/status/<ID>.json；嵌套 bugs 递归。 */
  private void migrateItemDir(Path root, Path itemDir, Path dataTarget, Path statusDir,
                              Set<String> tracked, Moves moves) {
    String id = itemDir.getFileName().toString();
    mkdirs(dataTarget);
    for (Path child : listSorted(itemDir)) {
      String name = child.getFileName().toString();
      if (Files.isDirectory(child)) {
        if ("bugs".equals(name)) { // 嵌套下属 Bug（data/<type>/<REQ>/bugs/<BUG>）递归按条目处理
          for (Path bugDir : listSorted(child)) {
            migrateItemDir(root, bugDir, dataTarget.resolve("bugs").resolve(bugDir.getFileName()),
                statusDir, tracked, moves);
          }
          continue;
        }
        movePath(root, child, dataTarget.resolve(name), tracked, moves, false);
        continue;
      }
      if ("status.json".equals(name)) {
        movePath(root, child, statusDir.resolve(id + ".json"), tracked, moves, true);
        continue;
      }
      movePath(root, child, dataTarget.resolve(name), tracked, moves, false);
    }
  }

  /** 条目清单：旧布局（status.json 在条目目录）与新布局（runtime/status/<ID>.json）双形态。 */
  private static Map<String, Item> itemInventory(Path itemsRootDir, Path statusDir) {
    Map<String, Item> map = new TreeMap<>();
    for (String type : List.of("requirements", "bugs")) {
      Path typeDir = itemsRootDir.resolve(type);
      if (!Files.isDirectory(typeDir)) {
        continue;
      }
      for (Path itemDir : listSorted(typeDir)) {
        if (!Files.isDirectory(itemDir)) {
          continue;
        }
        String name = itemDir.getFileName().toString();
        putIfPresent(map, name, statusOf(statusDir, itemDir, name));
        Path nested = itemDir.resolve("bugs");
        if (Files.isDirectory(nested)) {
          for (Path bugDir : listSorted(nested)) {
            String bugName = bugDir.getFileName().toString();
            putIfPresent(map, bugName, statusOf(statusDir, bugDir, bugName));
          }
        }
      }
    }
    return map;
  }

  private static void putIfPresent(Map<String, Item> map, String id, JsonNode node) {
    if (node != null) {
      map.put(id, new Item(node.path("status").asText(""), node.path("title").asText("")));
    }
  }

  private static JsonNode statusOf(Path statusDir, Path itemDir, String name) {
    return statusDir == null
        ? JsonUtil.readTree(itemDir.resolve("status.json"))
        : JsonUtil.readTree(statusDir.resolve(name + ".json"));
  }

  /** 递归删除「只含空目录」的残留壳（有文件即保留对应分支）。 */
  private void pruneEmptyTree(Path dir) {
    List<Path> children;
    try (var stream = Files.list(dir)) {
      children = stream.toList();
    } catch (IOException e) {
      return; // 目录不存在（文件/已删除）：无壳可清
    }
    for (Path child : children) {
      pruneEmptyTree(child);
    }
    deleteQuietly(dir); // 非空目录删除失败自然保留
  }

  /** 自 dir 向上删除空目录链，直至 stop（遇到非空目录即止）。 */
  private void removeEmptyDirsUp(Path dir, Path stop) {
    Path cur = dir;
    while (!cur.equals(stop)) {
      List<Path> children;
      try (var stream = Files.list(cur)) {
        children = stream.toList();
      } catch (IOException e) {
        return; // 不可读/不存在：无从判定，保守停止
      }
      if (!children.isEmpty()) {
        return;
      }
      deleteQuietly(cur);
      cur = cur.getParent();
    }
  }

  private static boolean sameContent(Path a, Path b) {
    try {
      return Arrays.equals(Files.readAllBytes(a), Files.readAllBytes(b));
    } catch (IOException e) {
      throw new AtbException("迁移执行失败：内容比对读取失败：" + e.getMessage());
    }
  }

  private static void rename(Path src, Path dst) {
    try {
      Files.move(src, dst);
    } catch (IOException e) {
      throw new AtbException("迁移执行失败：无法移动 " + src + " → " + dst + "：" + e.getMessage());
    }
  }

  private static void deleteQuietly(Path path) {
    try {
      Files.deleteIfExists(path);
    } catch (IOException e) {
      // 非空目录等：保留待下次重试
    }
  }

  private static void mkdirs(Path dir) {
    try {
      Files.createDirectories(dir);
    } catch (IOException e) {
      throw new AtbException("迁移执行失败：无法创建目录 " + dir + "：" + e.getMessage());
    }
  }

  private static List<Path> listSorted(Path dir) {
    try (var stream = Files.list(dir)) {
      return stream.sorted().toList();
    } catch (IOException e) {
      throw new AtbException("迁移执行失败：无法读取目录 " + dir + "：" + e.getMessage());
    }
  }

  private static Path real(Path path) {
    try {
      return path.toRealPath();
    } catch (IOException e) {
      return path.toAbsolutePath().normalize();
    }
  }

  private static String relOf(Path root, Path path) {
    return root.toAbsolutePath().normalize()
        .relativize(path.toAbsolutePath().normalize()).toString();
  }

  private boolean isGitRepo(Path root) {
    try {
      git(root, "rev-parse", "--is-inside-work-tree");
      return true;
    } catch (AtbException e) {
      return false;
    }
  }

  private Set<String> trackedFiles(Path root) {
    Set<String> files = new java.util.HashSet<>();
    for (String line : git(root, "ls-files").split("\n")) {
      if (!line.isBlank()) {
        files.add(line.trim());
      }
    }
    return files;
  }

  private String git(Path cwd, String... args) {
    List<String> command = new ArrayList<>();
    command.add(gitBinary);
    command.addAll(List.of(args));
    Process process;
    try {
      process = new ProcessBuilder(command).directory(cwd.toFile()).start();
    } catch (IOException e) {
      throw new AtbException("git 执行失败：" + e.getMessage());
    }
    try {
      if (!process.waitFor(GitTrail.GIT_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
        process.destroyForcibly();
        throw new AtbException("git 命令超时：" + String.join(" ", args));
      }
      String out = new String(process.getInputStream().readAllBytes());
      String err = new String(process.getErrorStream().readAllBytes());
      if (process.exitValue() != 0) {
        throw new AtbException("git " + args[0] + "失败：" + (err.isBlank() ? out : err).trim());
      }
      return out;
    } catch (IOException e) {
      throw new AtbException("git 执行失败：" + e.getMessage());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new AtbException("git 执行被中断");
    }
  }
}
