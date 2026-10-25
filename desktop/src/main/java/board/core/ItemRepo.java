package board.core;

import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * 条目数据层（对齐 core.mjs：创建 / 编辑 / 删除 / 状态流转 / 列表 / 详情 / 文档读取）。
 * 状态写入器可注入（测试回滚分支）；时间经 Clock 注入（测试确定性）。
 */
public class ItemRepo {

  /** 创建命令。 */
  public record CreateCommand(ItemType type, String title, String description, String parent, String by,
      List<AttachmentRules.NewAttachment> attachments, boolean accept) {}

  /** 已删除条目。 */
  public record DeletedItem(String id, String title, ItemType type, Path dir) {}

  /** 删除结果。 */
  public record SetStatusResult(boolean changed, ItemStatus status) {}

  /** 条目定位结果。 */
  public record ResolvedItem(Path dir, ItemType type, boolean nested) {}

  /** 状态读写句柄（HoldStore 等外部账本复用同一目录定位）。 */
  public static final class ItemStatusRef {
    private final Path dir;

    ItemStatusRef(Path dir) {
      this.dir = dir;
    }

    public Path dir() {
      return dir;
    }

    public ItemStatus read() {
      return StatusStore.read(dir);
    }

    public void write(ItemStatus st) {
      StatusStore.write(dir, st);
    }
  }

  /** 状态写入器（默认写 runtime/status；测试注入失败场景）。 */
  @FunctionalInterface
  public interface StatusWriter {
    void write(Path itemDir, ItemStatus st);
  }

  private final Clock clock;
  private final HoldStore holds;
  private final StatusWriter statusWriter;

  public ItemRepo(Clock clock, HoldStore holds) {
    this(clock, holds, StatusStore::write);
  }

  /** 全参构造（状态写入器可注入，测试回滚分支）。 */
  public ItemRepo(Clock clock, HoldStore holds, StatusWriter statusWriter) {
    this.clock = clock;
    this.holds = holds;
    this.statusWriter = statusWriter;
  }

  private String nowIso() {
    return Instant.now(clock).toString();
  }

  // ---------- 定位 ----------

  /** 编号定位条目目录（顶层 requirements/bugs，Bug 兼容嵌套归属形态）。 */
  public static ResolvedItem resolve(Path boardRoot, String id) {
    Ids.requireValid(id);
    ItemType type = Ids.typeOf(id);
    Path topDir = boardRoot.resolve("data").resolve(type.dirName()).resolve(id);
    if (Files.isDirectory(topDir)) {
      return new ResolvedItem(topDir, type, false);
    }
    if (type == ItemType.BUG) {
      Path reqRoot = boardRoot.resolve("data/requirements");
      List<String> names = listDirNames(reqRoot);
      for (String name : names) {
        Path nested = reqRoot.resolve(name).resolve("bugs").resolve(id);
        if (Files.isDirectory(nested)) {
          return new ResolvedItem(nested, type, true);
        }
      }
    }
    throw new AtbException("找不到 " + id + "（可用 atb list 查看全部条目）");
  }

  /** 状态读写句柄（目录 + 状态文件同一口径）。 */
  public static ItemStatusRef resolveStatus(Path boardRoot, String id) {
    return new ItemStatusRef(resolve(boardRoot, id).dir());
  }

  private static List<String> listDirNames(Path dir) {
    List<String> names = new ArrayList<>();
    if (!Files.isDirectory(dir)) {
      return names;
    }
    try (DirectoryStream<Path> stream = Files.newDirectoryStream(dir)) {
      for (Path p : stream) {
        names.add(p.getFileName().toString());
      }
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    names.sort(Comparator.naturalOrder());
    return names;
  }

  // ---------- 查询 ----------

  /** 全量列表：需求（含内嵌 Bug）+ 独立 Bug；按 createdAt 升序（同值回退单号）。 */
  public List<ItemStatus> listItems(Path boardRoot) {
    List<ItemStatus> items = new ArrayList<>();
    Path reqRoot = boardRoot.resolve("data/requirements");
    for (String name : listDirNames(reqRoot)) {
      Path dir = reqRoot.resolve(name);
      if (!Files.isDirectory(dir)) {
        continue;
      }
      ItemStatus st = StatusStore.readOrNull(dir);
      if (st == null) {
        continue;
      }
      items.add(st);
      items.addAll(childBugs(dir));
    }
    Path bugRoot = boardRoot.resolve("data/bugs");
    for (String name : listDirNames(bugRoot)) {
      Path dir = bugRoot.resolve(name);
      if (!Files.isDirectory(dir)) {
        continue;
      }
      ItemStatus st = StatusStore.readOrNull(dir);
      if (st != null) {
        items.add(st);
      }
    }
    items.sort(Comparator
        .comparing((ItemStatus st) -> st.createdAt == null ? "" : st.createdAt)
        .thenComparing(st -> st.id == null ? "" : st.id));
    return items;
  }

  private static List<ItemStatus> childBugs(Path reqDir) {
    List<ItemStatus> bugs = new ArrayList<>();
    Path root = reqDir.resolve("bugs");
    for (String name : listDirNames(root)) {
      ItemStatus st = StatusStore.readOrNull(root.resolve(name));
      if (st != null) {
        bugs.add(st);
      }
    }
    return bugs;
  }

  /** 子 Bug 概要。 */
  public record ChildBug(String id, String title, String status, String agentCompletedAt) {}

  /** 条目详情（状态 + 文档清单 + 需求子 Bug 概要）。 */
  public record ItemDetail(ItemStatus status, List<String> docs, List<ChildBug> bugs, int bugCount, int openBugCount) {}

  /** 详情读取。 */
  public ItemDetail getDetail(Path boardRoot, String id) {
    ResolvedItem resolved = resolve(boardRoot, id);
    ItemStatus st = StatusStore.read(resolved.dir());
    List<ChildBug> bugs = resolved.type() == ItemType.REQUIREMENT ? childBugSummaries(resolved.dir()) : List.of();
    int open = (int) bugs.stream().filter(b -> !"done".equals(b.status())).count();
    return new ItemDetail(st, Docs.orderedDocs(resolved.dir()), bugs, bugs.size(), open);
  }

  private static List<ChildBug> childBugSummaries(Path reqDir) {
    List<ChildBug> out = new ArrayList<>();
    for (ItemStatus bug : childBugs(reqDir)) {
      out.add(new ChildBug(bug.id, bug.title, bug.status, bug.agentCompletedAt));
    }
    return out;
  }

  /** 读条目文档（白名单 + 防穿越 + 缺失拒绝）。 */
  public String readDoc(Path boardRoot, String id, String name) {
    return Docs.readDoc(resolve(boardRoot, id).dir(), name);
  }

  // ---------- 创建 ----------

  /** 创建条目（模板 + 附件 + 可选一步接受；接受写失败回滚删除目录）。 */
  public ItemStatus create(Path boardRoot, CreateCommand cmd) {
    if (cmd.type() == null) {
      throw new AtbException("type 必须是 requirement 或 bug");
    }
    String title = TitleRules.validate(cmd.title());
    String description = cmd.description() == null ? "" : cmd.description();
    if (cmd.parent() != null && !cmd.parent().isEmpty()) {
      if (cmd.type() == ItemType.BUG) {
        throw new AtbException("Bug 不再支持创建时归属需求（一律独立 Bug）；引入来源（源单）请写入 design.md「引入来源」节");
      }
      throw new AtbException("需求不能归属其他需求");
    }
    List<AttachmentRules.Attachment> atts = AttachmentRules.parse(cmd.attachments());
    String id = IdGenerator.nextId(boardRoot, cmd.type(), clock);
    Path dir = boardRoot.resolve("data").resolve(cmd.type().dirName()).resolve(id);
    try {
      Files.createDirectories(dir);
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    Instant now = Instant.now(clock);
    String nowIso = now.toString();
    ItemStatus st = new ItemStatus();
    st.id = id;
    st.type = cmd.type().wire();
    st.title = title;
    st.status = "submitted";
    st.parent = null;
    st.owner = null;
    st.createdAt = nowIso;
    st.updatedAt = nowIso;
    st.agentCompletedAt = null;
    st.lastReport = null;
    StatusStore.pushHistory(st, null, "submitted", cmd.by() == null ? "board" : cmd.by(), "", nowIso);
    statusWriter.write(dir, st);

    List<String> saved = new ArrayList<>();
    for (AttachmentRules.Attachment att : atts) {
      saved.add(saveAttachment(dir, att));
    }
    String descBody = AttachmentRules.composeDescription(description, saved);
    try {
      if (cmd.type() == ItemType.REQUIREMENT) {
        Files.writeString(dir.resolve("README.md"), Templates.reqReadme(id, title, descBody, now));
        Files.writeString(dir.resolve("design.md"), Templates.reqDesign(id, title));
        Files.writeString(dir.resolve("test-cases.md"), Templates.reqTestCases(id, title));
      } else {
        Files.writeString(dir.resolve("README.md"), Templates.bugReadme(id, title, descBody, now));
        Files.writeString(dir.resolve("design.md"), Templates.bugDesign(id, title));
      }
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }

    if (cmd.accept()) {
      try {
        st.status = "accepted";
        st.updatedAt = nowIso;
        StatusStore.pushHistory(st, "submitted", "accepted", cmd.by() == null ? "board" : cmd.by(), "创建并接受", nowIso);
        statusWriter.write(dir, st);
      } catch (RuntimeException e) {
        deleteRecursively(dir);
        throw e;
      }
      try {
        RefineStates.set(boardRoot, id, "unrefined", false);
      } catch (RuntimeException ignored) {
        // 索引写失败不阻断状态流转（与 Node 同口径）
      }
    }
    return st;
  }

  /** 落盘单个附件（同名加序号），返回最终文件名。 */
  public static String saveAttachment(Path itemDir, AttachmentRules.Attachment att) {
    Path attDir = itemDir.resolve("attachments");
    try {
      Files.createDirectories(attDir);
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    Path target = AttachmentRules.uniqueTarget(attDir, att.name());
    try {
      Files.write(target, att.data());
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    return target.getFileName().toString();
  }

  private static void deleteRecursively(Path dir) {
    try (var walk = Files.walk(dir)) {
      walk.sorted(Comparator.reverseOrder()).forEach(p -> {
        try {
          Files.deleteIfExists(p);
        } catch (IOException ignored) {
          // 尽力删除（与 Node rmSync force 语义近似）
        }
      });
    } catch (IOException ignored) {
      // 目录不存在视为已回滚
    }
  }

  // ---------- 编辑（仅待接受） ----------

  /** 标题 + 描述一次改完（与 core.mjs editItem 同口径）。 */
  public ItemStatus edit(Path boardRoot, String id, String title, String description, String by) {
    ResolvedItem resolved = resolve(boardRoot, id);
    ItemStatus st = StatusStore.read(resolved.dir());
    requireSubmitted(st, id, "编辑");
    boolean hasTitle = title != null;
    boolean hasDesc = description != null;
    if (!hasTitle && !hasDesc) {
      throw new AtbException("标题与描述均无变化，无需保存（至少传一项）");
    }
    String newTitle = null;
    if (hasTitle) {
      newTitle = TitleRules.validate(title);
    }
    boolean descChanged = false;
    if (hasDesc) {
      String current = Docs.readDescriptionSection(resolved.dir(), resolved.type());
      if (current == null) {
        throw new AtbException("README.md 缺少「" + Docs.headingOf(resolved.type()) + "」节，无法写回描述（不做模糊写入）");
      }
      descChanged = !normalizedDescription(description).equals(current);
    }
    boolean titleChanged = hasTitle && !newTitle.equals(st.title);
    if (!titleChanged && !descChanged) {
      throw new AtbException("标题与描述均无变化，无需保存");
    }
    String oldTitle = st.title;
    if (titleChanged) {
      Docs.syncDocTitles(resolved.dir(), id, st.title, newTitle);
    }
    if (descChanged) {
      Docs.writeDescriptionSection(resolved.dir(), resolved.type(), description);
    }
    if (titleChanged) {
      st.title = newTitle;
    }
    st.updatedAt = nowIso();
    String note;
    if (titleChanged && descChanged) {
      note = "标题 + 描述修改：「" + oldTitle + "」→「" + newTitle + "」（README「" + Docs.headingOf(resolved.type()) + "」节整体替换）";
    } else if (titleChanged) {
      note = "标题修改：「" + oldTitle + "」→「" + newTitle + "」";
    } else {
      note = "描述修改（README「" + Docs.headingOf(resolved.type()) + "」节整体替换）";
    }
    StatusStore.pushHistory(st, st.status, st.status, by, note, nowIso());
    statusWriter.write(resolved.dir(), st);
    return st;
  }

  private static String normalizedDescription(String description) {
    String trimmed = description.trim();
    return trimmed.isEmpty() ? "（待补充）" : trimmed;
  }

  /** 仅改标题（renameItem 兼容口径）。 */
  public ItemStatus rename(Path boardRoot, String id, String title, String by) {
    ResolvedItem resolved = resolve(boardRoot, id);
    ItemStatus st = StatusStore.read(resolved.dir());
    requireSubmitted(st, id, "改标题");
    String newTitle = TitleRules.validate(title);
    if (newTitle.equals(st.title)) {
      throw new AtbException("新标题与原标题相同（" + st.title + "），无需修改");
    }
    String oldTitle = st.title;
    Docs.syncDocTitles(resolved.dir(), id, st.title, newTitle);
    st.title = newTitle;
    st.updatedAt = nowIso();
    StatusStore.pushHistory(st, st.status, st.status, by, "标题修改：「" + oldTitle + "」→「" + newTitle + "」", nowIso());
    statusWriter.write(resolved.dir(), st);
    return st;
  }

  private static void requireSubmitted(ItemStatus st, String id, String action) {
    if (!"submitted".equals(st.status)) {
      throw new AtbException(id + " 当前状态 " + st.status + " 不能" + action
          + "（仅待接受可改；其余状态请直接编辑条目目录下的 markdown 文档，或另立新单）");
    }
  }

  // ---------- 删除（仅待接受） ----------

  /** 删除待接受条目（下属 Bug 阻止；目录与状态文件一并移除）。 */
  public DeletedItem delete(Path boardRoot, String id, String by) {
    ResolvedItem resolved = resolve(boardRoot, id);
    ItemStatus st = StatusStore.read(resolved.dir());
    if (!"submitted".equals(st.status)) {
      throw new AtbException(id + " 当前状态 " + st.status + " 不能删除（仅待接受可删；已进入流程的条目请用驳回 / 新单处理）");
    }
    if (resolved.type() == ItemType.REQUIREMENT && !childBugs(resolved.dir()).isEmpty()) {
      List<String> bugIds = childBugs(resolved.dir()).stream().map(b -> b.id).toList();
      throw new AtbException(id + " 还有下属 Bug（" + String.join("、", bugIds) + "）：请先删除这些 Bug 或移动归属，再删除需求");
    }
    deleteRecursively(resolved.dir());
    try {
      Files.deleteIfExists(BoardPaths.statusFileOfItemDir(resolved.dir()));
    } catch (IOException ignored) {
      // 状态文件已不存在则忽略
    }
    return new DeletedItem(id, st.title, resolved.type(), resolved.dir());
  }

  // ---------- 状态流转 ----------

  /** 状态流转（对齐 core.mjs setStatus：防呆、默认 note、锁清理、完善索引钩子）。 */
  public SetStatusResult setStatus(Path boardRoot, String id, String to, String by, String note, boolean force) {
    if (!TransitionRules.STATES.contains(to)) {
      throw new AtbException("非法状态：" + to + "（合法值：" + String.join(" | ", TransitionRules.STATES) + "）");
    }
    ResolvedItem resolved = resolve(boardRoot, id);
    ItemStatus st = StatusStore.read(resolved.dir());
    if (st.status.equals(to)) {
      return new SetStatusResult(false, st);
    }
    TransitionRules.requireMachineAllowed(st.status, to);
    HoldRecordView hold = activeHold(boardRoot, id);
    if ("in-progress".equals(st.status) && "done".equals(to)) {
      if (hold != null) {
        long unanswered = HoldStore.unansweredCount(hold.rec);
        if (unanswered > 0 && !force) {
          throw new AtbException(id + " 尚有 " + unanswered + " 项人工决策未答（待人工决策，"
              + (hold.rec.declaredBy == null ? "worker" : hold.rec.declaredBy) + " 声明）："
              + "请先在「待人工确认」补齐决策并复工；确要按现状完成请显式越过（二次确认）");
        }
        holds.closeWithDone(boardRoot, id, unanswered, unanswered > 0, by);
        HoldStore.renderDecisionsDoc(boardRoot, id, st.title);
      }
    }
    if ("in-progress".equals(st.status) && "planned".equals(to) && hold != null) {
      throw new AtbException(id + " 待人工决策中（" + HoldStore.unansweredCount(hold.rec) + " 项未答，"
          + (hold.rec.declaredBy == null ? "worker" : hold.rec.declaredBy) + " 声明）："
          + "请先补齐决策并复工（复工即回已计划），或作废声明后再退回；不得借退回绕过决策闭环");
    }
    if ("accepted".equals(st.status) && "submitted".equals(to)
        && "refining".equals(RefineStates.stateOf(boardRoot, id))) {
      throw new AtbException(id + " 完善中，待本轮 AI 分析结束后再驳回回待接受");
    }
    String from = st.status;
    st.status = to;
    st.updatedAt = nowIso();
    String effectiveNote = note == null ? defaultNote(from, to) : note;
    if ("in-progress".equals(to)) {
      captureEnterDevSnapshotQuietly(boardRoot, id, by);
    }
    if ("in-progress".equals(from) && "done".equals(to)) {
      Locks.release(boardRoot.resolve("runtime/.locks").resolve(id + ".lock"));
    }
    if (("in-progress".equals(from) && "planned".equals(to)) || "done".equals(from)) {
      st.owner = null;
      st.agentCompletedAt = null;
      Locks.release(boardRoot.resolve("runtime/.locks").resolve(id + ".lock"));
    }
    StatusStore.pushHistory(st, from, to, by, effectiveNote, nowIso());
    statusWriter.write(resolved.dir(), st);
    if ("accepted".equals(to)) {
      try {
        RefineStates.set(boardRoot, id, "unrefined", RefineStates.stateOf(boardRoot, id) != null);
      } catch (RuntimeException ignored) {
        // 索引写失败不阻断状态流转
      }
    }
    return new SetStatusResult(true, st);
  }

  private static String defaultNote(String from, String to) {
    return switch (from + "->" + to) {
      case "accepted->planned" -> "人工置为已计划";
      case "planned->accepted" -> "人工移出计划，退回已接受";
      case "accepted->submitted" -> "人工驳回接受，退回待接受";
      case "in-progress->done" -> "人工确认完成";
      case "in-progress->planned" -> "人工退回已计划，撤单重排";
      case "done->in-progress" -> "人工驳回完成，退回开发";
      default -> "";
    };
  }

  private void captureEnterDevSnapshotQuietly(Path boardRoot, String id, String by) {
    // 收口归因快照仍由 CLI 批量链路负责；桌面端进入开发仅记事件（不阻断流转）。
    try {
      Path dir = boardRoot.resolve("runtime/snapshots");
      Files.createDirectories(dir);
      Files.writeString(dir.resolve(id + ".enter-dev.txt"),
          "at=" + nowIso() + "\nby=" + (by == null ? "" : by) + "\nsource=desktop\n");
    } catch (IOException ignored) {
      // 快照失败不阻断状态流转（与 Node captureManualTreeSnapshot 容错口径一致）
    }
  }

  private record HoldRecordView(HoldStore.HoldRecord rec) {}

  private HoldRecordView activeHold(Path boardRoot, String id) {
    HoldStore.HoldRecord rec = holds.activeOf(boardRoot, id);
    return rec == null ? null : new HoldRecordView(rec);
  }
}
