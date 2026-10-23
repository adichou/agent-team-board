package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 全局任务只读聚合（BUG-20260910-004 口径，对齐 server.mjs aggregateGlobalTasks +
 * batch/refine/docs-* 简报）：跨注册项目聚合「在工作」的批量任务——develop/refine
 * 未结束且未终止批次 + summary/translate/docscheck 进行中 run；收尾即移出。
 * 逐项目容错（目录不存在 / 账本损坏 → 该项目 error 行；未初始化 → 空任务）；
 * 计数与候选按各面板同源实时口径（新接受 / 新置计划条目进入实时候选）。
 */
public final class GlobalTasks {

  /** 当前项（develop/refine 带条目跳转挂点；文档任务 itemId 为版本号）。 */
  public record Current(String itemId, String title, String owner, String createdAt) {}

  /** 计数（各类型按面板同源口径填充，未用字段为 0）。 */
  public record Counts(int total, int reported, int done, int failed, int blocked, int skipped,
      int interrupted, int remaining) {}

  /** 任务简报行。 */
  public record Task(String kind, String batchId, String verId, String status, boolean pauseRequested,
      boolean aborted, String createdAt, String lastActivityAt, Current current, Counts counts,
      String currentFile) {}

  /** 项目行（status: ok / error；error 行说明原因，tasks 恒空）。 */
  public record Project(String root, String name, String status, String error, List<Task> tasks) {}

  /** 类型词表（BUG-20260911-007 家族）。 */
  public static final Map<String, String> KIND_LABELS = Map.of(
      "develop", "AI 开发", "refine", "AI 分析", "summary", "AI 总结",
      "translate", "AI 翻译", "docscheck", "AI 校对");

  private static final Map<String, String> KIND_PREFIXES = Map.of(
      "RFB-", "refine", "batch-", "develop", "sum-", "summary", "tr-", "translate", "chk-", "docscheck");

  private static final java.util.Set<String> DEVELOP_FINAL = java.util.Set.of(
      "reported", "blocked", "failed", "skipped");
  private static final java.util.Set<String> REFINE_FINAL = java.util.Set.of(
      "done", "failed", "skipped", "interrupted");

  private final ItemRepo items;

  public GlobalTasks() {
    this(new ItemRepo(java.time.Clock.systemUTC(), new HoldStore(java.time.Clock.systemUTC())));
  }

  GlobalTasks(ItemRepo items) {
    this.items = items;
  }

  /** 聚合全部注册项目（只读；单项目异常只降级为该项目错误行）。 */
  public List<Project> overview(List<Path> projectRoots) {
    List<Project> rows = new ArrayList<>();
    if (projectRoots == null) {
      return rows;
    }
    for (Path root : projectRoots) {
      rows.add(rowOf(root));
    }
    return rows;
  }

  private Project rowOf(Path root) {
    String rootStr = root.toAbsolutePath().normalize().toString();
    if (!Files.isDirectory(root)) {
      return new Project(rootStr, lastName(rootStr), "error",
          "项目目录不存在（该项目可能已迁移）：" + rootStr, List.of());
    }
    Path board = BoardPaths.boardRootFrom(root);
    if (board == null) {
      return new Project(rootStr, lastName(rootStr), "ok", null, List.of());
    }
    List<String> corrupt = new ArrayList<>();
    List<JsonNode> developBatches = unfinishedBatches(board.resolve("runtime/dispatch/batches"), corrupt);
    List<JsonNode> refineBatches = unfinishedBatches(board.resolve("runtime/refine/batches"), corrupt);
    if (!corrupt.isEmpty()) {
      String shown = String.join("、", corrupt.subList(0, Math.min(3, corrupt.size())));
      String suffix = corrupt.size() > 3 ? " 等 " + corrupt.size() + " 个" : "";
      return new Project(rootStr, lastName(rootStr), "error",
          "批次账本 JSON 损坏：" + shown + suffix, List.of());
    }
    List<Task> tasks = new ArrayList<>();
    try {
      for (JsonNode b : developBatches) {
        tasks.add(developBrief(board, b, developBatches));
      }
      for (JsonNode b : refineBatches) {
        tasks.add(refineBrief(board, b, refineBatches));
      }
      addDocumentRuns(tasks,
          runsOfPhase(board.resolve("runtime/docs-summary/runs"), "running"),
          runsOfPhase(board.resolve("runtime/docs-translate/runs"), "running"),
          runsOfPhase(board.resolve("runtime/docs-check/runs"), "running"));
    } catch (RuntimeException e) {
      return new Project(rootStr, lastName(rootStr), "error", "读取失败：" + e.getMessage(), List.of());
    }
    return new Project(rootStr, lastName(rootStr), "ok", null, tasks);
  }

  // ---------- develop（AI 开发） ----------

  private Task developBrief(Path board, JsonNode batch, List<JsonNode> allUnfinished) {
    String batchId = text(batch, "batchId");
    List<JsonNode> runs = runsOfBatch(board.resolve("runtime/dispatch/runs"), batchId);
    Map<String, JsonNode> finalByItem = new LinkedHashMap<>();
    int interrupted = 0;
    for (JsonNode run : runs) {
      String phase = text(run, "phase");
      if ("interrupted".equals(phase)) {
        interrupted++;
      }
      if (DEVELOP_FINAL.contains(phase)) {
        finalByItem.putIfAbsent(text(run, "itemId"), run);
      }
    }
    java.util.Set<String> retryItems = keysOf(batch.path("retryItems"));
    List<String> candidates = developCandidates(board, batch, batchId, allUnfinished);
    int reported = 0;
    int blocked = 0;
    int failed = 0;
    int skipped = 0;
    int remaining = 0;
    for (String candidate : candidates) {
      JsonNode finalRun = finalByItem.get(candidate);
      if (finalRun == null || retryItems.contains(candidate)) {
        remaining++;
        continue;
      }
      if (blockedCancelled(board, finalRun)) {
        continue; // 已取消的受阻回执不占终态计数（BUG-20260916-003）
      }
      String phase = text(finalRun, "phase");
      if ("reported".equals(phase)) {
        reported++;
      } else if ("blocked".equals(phase)) {
        blocked++;
      } else if ("failed".equals(phase)) {
        failed++;
      } else {
        skipped++;
      }
    }
    JsonNode current = currentRunOf(runs, text(batch, "currentRunId"));
    return new Task("develop", batchId, null, text(batch, "status"),
        batch.path("pauseRequested").asBoolean(false), batch.path("aborted").asBoolean(false),
        text(batch, "createdAt"), text(batch, "lastActivityAt"),
        currentOf(board, current), new Counts(candidates.size(), reported, 0, failed, blocked, skipped,
            interrupted, remaining), null);
  }

  /** 实时候选：账本候选 + 当前 planned 且无 owner 的条目（不在任何未结束批次候选中）。 */
  private List<String> developCandidates(Path board, JsonNode batch, String batchId,
      List<JsonNode> allUnfinished) {
    List<String> out = new ArrayList<>(idsOf(batch.path("candidates")));
    java.util.Set<String> known = new java.util.HashSet<>(out);
    for (JsonNode other : allUnfinished) {
      if (!text(other, "batchId").equals(batchId)) {
        known.addAll(idsOf(other.path("candidates")));
      }
    }
    for (ItemStatus item : items.listItems(board)) {
      if ("planned".equals(item.status) && item.owner == null && !known.contains(item.id)) {
        out.add(item.id);
      }
    }
    return out;
  }

  private boolean blockedCancelled(Path board, JsonNode run) {
    if (!"blocked".equals(text(run, "phase"))) {
      return false;
    }
    if (run.path("cancelled").asBoolean(false)) {
      return true;
    }
    return itemStatusIs(board, text(run, "itemId"), "done"); // 存量兜底
  }

  // ---------- refine（AI 分析） ----------

  private Task refineBrief(Path board, JsonNode batch, List<JsonNode> allUnfinished) {
    String batchId = text(batch, "batchId");
    List<JsonNode> runs = runsOfBatch(board.resolve("runtime/refine/runs"), batchId);
    Map<String, JsonNode> finalByItem = new LinkedHashMap<>();
    List<JsonNode> activeRuns = new ArrayList<>();
    for (JsonNode run : runs) {
      String phase = text(run, "phase");
      if (REFINE_FINAL.contains(phase)) {
        finalByItem.putIfAbsent(text(run, "itemId"), run);
      } else {
        activeRuns.add(run);
      }
    }
    activeRuns.sort(Comparator.comparing((JsonNode r) -> text(r, "createdAt"))
        .thenComparing(r -> text(r, "runId"))); // 升序：末位即最新在途（REQ-20260922-004）
    java.util.Set<String> retryItems = keysOf(batch.path("retryItems"));
    List<String> candidates = refineCandidates(board, batch, batchId, allUnfinished);
    Map<String, RefineStates.RefineRec> states = RefineStates.read(board);
    int done = 0;
    int failed = 0;
    int skipped = 0;
    int interrupted = 0;
    int remaining = 0;
    for (String candidate : candidates) {
      JsonNode finalRun = finalByItem.get(candidate);
      boolean requeued = retryItems.contains(candidate) || reacceptedForRerun(states, board, candidate);
      if (finalRun == null || requeued) {
        remaining++;
        continue;
      }
      String phase = text(finalRun, "phase");
      if ("done".equals(phase)) {
        done++;
      } else if ("failed".equals(phase)) {
        failed++;
      } else if ("skipped".equals(phase)) {
        skipped++;
      } else {
        interrupted++;
      }
    }
    JsonNode current = currentRefineRun(runs, activeRuns, text(batch, "currentRunId"));
    return new Task("refine", batchId, null, text(batch, "status"),
        batch.path("pauseRequested").asBoolean(false), batch.path("aborted").asBoolean(false),
        text(batch, "createdAt"), text(batch, "lastActivityAt"),
        currentOf(board, current), new Counts(candidates.size(), 0, done, failed, 0, skipped,
            interrupted, remaining), null);
  }

  /** 实时候选：账本候选 + accepted 且未完善的条目（不在其他未结束批次候选中）。 */
  private List<String> refineCandidates(Path board, JsonNode batch, String batchId,
      List<JsonNode> allUnfinished) {
    List<String> out = idsOf(batch.path("candidates"));
    java.util.Set<String> known = new java.util.HashSet<>(out);
    for (JsonNode other : allUnfinished) {
      if (!text(other, "batchId").equals(batchId)) {
        known.addAll(idsOf(other.path("candidates")));
      }
    }
    Map<String, RefineStates.RefineRec> states = RefineStates.read(board);
    for (ItemStatus item : items.listItems(board)) {
      RefineStates.RefineRec rec = states.get(item.id);
      boolean refined = rec != null && "refined".equals(rec.state());
      if ("accepted".equals(item.status) && !refined && !known.contains(item.id)) {
        out.add(item.id);
      }
    }
    return out;
  }

  private boolean reacceptedForRerun(Map<String, RefineStates.RefineRec> states, Path board, String itemId) {
    RefineStates.RefineRec rec = states.get(itemId);
    if (rec == null || !"unrefined".equals(rec.state()) || rec.runId() == null || !rec.reaccepted()) {
      return false;
    }
    return itemStatusIs(board, itemId, "accepted");
  }

  // ---------- 文档任务（summary / translate / docscheck） ----------

  private void addDocumentRuns(List<Task> tasks, List<JsonNode> summaryRuns,
      List<JsonNode> translateRuns, List<JsonNode> checkRuns) {
    for (JsonNode run : summaryRuns) {
      int total = run.path("files").size();
      int done = countByValue(run.path("files"), "summarized");
      tasks.add(new Task("summary", null, text(run, "verId"), "running", false, false,
          text(run, "createdAt"), text(run, "updatedAt"),
          docCurrent(run), new Counts(total, 0, done, 0, 0, 0, 0, total - done),
          currentFileOf(run, "summarizing")));
    }
    for (JsonNode run : translateRuns) {
      int total = run.path("files").size();
      int done = countByValue(run.path("files"), "translated");
      tasks.add(new Task("translate", null, text(run, "verId"), "running", false, false,
          text(run, "createdAt"), text(run, "updatedAt"),
          docCurrent(run), new Counts(total, 0, done, 0, 0, 0, 0, total - done),
          currentFileOf(run, "translating")));
    }
    for (JsonNode run : checkRuns) {
      int total = run.path("files").size();
      int pass = countByValue(run.path("files"), "pass");
      int fail = countByValue(run.path("files"), "fail");
      int done = pass + fail;
      tasks.add(new Task("docscheck", null, text(run, "verId"), "running", false, false,
          text(run, "createdAt"), text(run, "updatedAt"),
          docCurrent(run), new Counts(total, 0, done, fail, 0, 0, 0, total - done),
          currentFileOf(run, "checking")));
    }
  }

  private Current docCurrent(JsonNode run) {
    return new Current(text(run, "verId"), "", text(run, "owner"), text(run, "createdAt"));
  }

  private String currentFileOf(JsonNode run, String phaseValue) {
    JsonNode files = run.path("files");
    if (files.isObject()) {
      java.util.Iterator<Map.Entry<String, JsonNode>> it = files.fields();
      while (it.hasNext()) {
        Map.Entry<String, JsonNode> entry = it.next();
        if (phaseValue.equals(entry.getValue().asText())) {
          return entry.getKey();
        }
      }
    }
    return null;
  }

  private int countByValue(JsonNode files, String value) {
    int count = 0;
    if (files.isObject()) {
      for (JsonNode v : files) {
        if (value.equals(v.asText())) {
          count++;
        }
      }
    }
    return count;
  }

  // ---------- 纯规则（筛选 / 归类 / 匹配） ----------

  /** 状态归类键（筛选与 chip 共用）：aborted 优先，缺状态回 prepared。 */
  public static String statusKeyOf(Task task) {
    if (task.aborted()) {
      return "aborted";
    }
    String status = task.status();
    return status == null || status.isEmpty() ? "prepared" : status;
  }

  /** 类型归类：词表内直接命中；缺失 / 未知按账本标识前缀推断（RFB-/batch-/sum-/tr-/chk-）。 */
  public static String kindOf(Task task) {
    if (task != null && task.kind() != null && KIND_LABELS.containsKey(task.kind())) {
      return task.kind();
    }
    String id = task == null || task.batchId() == null ? "" : task.batchId();
    for (Map.Entry<String, String> entry : KIND_PREFIXES.entrySet()) {
      if (id.startsWith(entry.getKey())) {
        return entry.getValue();
      }
    }
    return "unknown";
  }

  /** 关键词过滤（前端口径，不发请求）：项目名 / 路径 / 当前条目编号与标题 / owner。 */
  public static boolean matches(Task task, Project project, String q) {
    String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
    if (needle.isEmpty()) {
      return true;
    }
    Current cur = task == null ? null : task.current();
    return contains(project == null ? null : project.name(), needle)
        || contains(project == null ? null : project.root(), needle)
        || contains(cur == null ? null : cur.itemId(), needle)
        || contains(cur == null ? null : cur.title(), needle)
        || contains(cur == null ? null : cur.owner(), needle);
  }

  // ---------- 账本读取 ----------

  private List<JsonNode> unfinishedBatches(Path batchesDir, List<String> corrupt) {
    List<JsonNode> out = new ArrayList<>();
    if (!Files.isDirectory(batchesDir)) {
      return out;
    }
    for (Path dir : listDirs(batchesDir)) {
      JsonNode node = JsonUtil.readTree(dir.resolve("batch.json"));
      if (node == null) {
        corrupt.add(dir.getFileName().toString());
        continue;
      }
      if (!"finished".equals(text(node, "status")) && !node.path("aborted").asBoolean(false)) {
        out.add(node);
      }
    }
    out.sort(Comparator.comparing((JsonNode b) -> text(b, "createdAt"))
        .thenComparing(b -> text(b, "batchId")));
    return out;
  }

  private List<JsonNode> runsOfBatch(Path runsDir, String batchId) {
    List<JsonNode> out = new ArrayList<>();
    if (!Files.isDirectory(runsDir)) {
      return out;
    }
    for (Path dir : listDirs(runsDir)) {
      JsonNode node = JsonUtil.readTree(dir.resolve("run.json"));
      if (node != null && batchId.equals(text(node, "batchId"))) {
        out.add(node);
      }
    }
    out.sort(Comparator.comparing((JsonNode r) -> text(r, "createdAt")).reversed()
        .thenComparing(r -> text(r, "runId")).reversed());
    return out;
  }

  private List<JsonNode> runsOfPhase(Path runsDir, String phase) {
    List<JsonNode> out = new ArrayList<>();
    if (!Files.isDirectory(runsDir)) {
      return out;
    }
    for (Path dir : listDirs(runsDir)) {
      JsonNode node = JsonUtil.readTree(dir.resolve("run.json"));
      if (node != null && phase.equals(text(node, "phase"))) {
        out.add(node);
      }
    }
    out.sort(Comparator.comparing((JsonNode r) -> text(r, "createdAt")));
    return out;
  }

  private JsonNode currentRunOf(List<JsonNode> runs, String currentRunId) {
    if (currentRunId.isEmpty()) { // batch.json 值经 text() 归一，空串=未指定
      return null;
    }
    for (JsonNode run : runs) {
      if (currentRunId.equals(text(run, "runId"))) {
        return run;
      }
    }
    return null;
  }

  private JsonNode currentRefineRun(List<JsonNode> runs, List<JsonNode> activeRuns, String currentRunId) {
    JsonNode byId = currentRunOf(runs, currentRunId);
    if (byId != null && REFINE_FINAL.contains(text(byId, "phase"))) {
      byId = null; // 指向终态：视作无当前项
    }
    if (byId == null) {
      return activeRuns.isEmpty() ? null : activeRuns.get(activeRuns.size() - 1); // 回退最新在途（升序末位）
    }
    return byId;
  }

  private Current currentOf(Path board, JsonNode run) {
    if (run == null) {
      return null;
    }
    String itemId = text(run, "itemId");
    String title = "";
    try {
      ItemStatus st = ItemRepo.resolveStatus(board, itemId).read();
      title = st.title == null ? "" : st.title;
    } catch (RuntimeException e) {
      // 条目缺失/损坏：标题留空（跳转仍可用）
    }
    return new Current(itemId, title, text(run, "owner"), text(run, "createdAt"));
  }

  private boolean itemStatusIs(Path board, String itemId, String status) {
    try {
      return status.equals(ItemRepo.resolveStatus(board, itemId).read().status);
    } catch (RuntimeException e) {
      return false;
    }
  }

  private static List<Path> listDirs(Path dir) {
    List<Path> out = new ArrayList<>();
    try (DirectoryStream<Path> stream = Files.newDirectoryStream(dir)) {
      for (Path p : stream) {
        out.add(p);
      }
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    out.sort(Comparator.comparing(p -> p.getFileName().toString()));
    return out;
  }

  private static String text(JsonNode node, String field) {
    return node.path(field).asText("");
  }

  private static List<String> idsOf(JsonNode candidates) {
    List<String> out = new ArrayList<>();
    for (JsonNode c : candidates) {
      if (c.isObject()) {
        out.add(text(c, "id"));
      } else if (c.isTextual()) {
        out.add(c.asText());
      }
    }
    return out;
  }

  private static java.util.Set<String> keysOf(JsonNode object) {
    java.util.Set<String> out = new java.util.HashSet<>();
    if (object.isObject()) {
      object.fieldNames().forEachRemaining(out::add);
    }
    return out;
  }

  private static boolean contains(String value, String needle) {
    return value != null && value.toLowerCase(Locale.ROOT).contains(needle);
  }

  private static String lastName(String path) {
    return path.substring(path.lastIndexOf('/') + 1);
  }
}
