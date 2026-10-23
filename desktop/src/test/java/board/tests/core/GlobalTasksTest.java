package board.tests.core;

import board.core.GlobalTasks;
import board.core.ItemStatus;
import board.core.StatusStore;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 GT1-GT6（全局任务只读聚合：develop/refine/文档任务/容错/纯规则）。单号：REQ-20260910-004 口径 */
public class GlobalTasksTest {

  private Path tmp;
  private Path projA;
  private Path boardA;
  private final GlobalTasks global = new GlobalTasks();

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-gt-");
    projA = Files.createDirectories(tmp.resolve("projA"));
    boardA = projA.resolve("agent-team-board");
    Files.createDirectories(boardA.resolve("data/requirements"));
    Files.createDirectories(boardA.resolve("data/bugs"));
    Files.createDirectories(boardA.resolve("runtime/status"));
  }

  private void item(String id, String type, String status, String title, String owner) throws Exception {
    Path dir = boardA.resolve("data").resolve("requirement".equals(type) ? "requirements" : "bugs").resolve(id);
    Files.createDirectories(dir);
    Files.writeString(dir.resolve("README.md"), "# " + title + "\n");
    ItemStatus st = new ItemStatus();
    st.id = id;
    st.type = type;
    st.status = status;
    st.title = title;
    st.owner = owner;
    st.createdAt = "2026-10-20T08:00:00Z";
    st.updatedAt = "2026-10-20T08:00:00Z";
    StatusStore.write(dir, st);
  }

  private void json(Path file, String body) throws Exception {
    Files.createDirectories(file.getParent());
    Files.writeString(file, body);
  }

  private void developBatch(String batchId, String status, boolean aborted, String candidates,
      String retryItems, String currentRunId) throws Exception {
    json(boardA.resolve("runtime/dispatch/batches").resolve(batchId).resolve("batch.json"), "{"
        + "\"batchId\":\"" + batchId + "\",\"mode\":\"zcode\",\"status\":\"" + status + "\","
        + "\"pauseRequested\":false,\"abortRequested\":false,\"aborted\":" + aborted + ","
        + "\"currentRunId\":" + (currentRunId == null ? "null" : "\"" + currentRunId + "\"") + ","
        + "\"candidates\":" + candidates + ",\"retryItems\":" + retryItems + ","
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"lastActivityAt\":\"2026-10-24T09:00:00Z\"}");
  }

  private void developRun(String runId, String batchId, String itemId, String phase, String createdAt,
      boolean cancelled) throws Exception {
    json(boardA.resolve("runtime/dispatch/runs").resolve(runId).resolve("run.json"), "{"
        + "\"runId\":\"" + runId + "\",\"batchId\":\"" + batchId + "\",\"itemId\":\"" + itemId + "\","
        + "\"phase\":\"" + phase + "\",\"owner\":\"w-" + runId + "\",\"createdAt\":\"" + createdAt + "\""
        + (cancelled ? ",\"cancelled\":true" : "") + "}");
  }

  private void refineBatch(String batchId, String candidates, String currentRunId) throws Exception {
    json(boardA.resolve("runtime/refine/batches").resolve(batchId).resolve("batch.json"), "{"
        + "\"batchId\":\"" + batchId + "\",\"mode\":\"zcode\",\"status\":\"running\","
        + "\"pauseRequested\":false,\"abortRequested\":false,\"aborted\":false,"
        + "\"currentRunId\":" + (currentRunId == null ? "null" : "\"" + currentRunId + "\"") + ","
        + "\"candidates\":" + candidates + ",\"retryItems\":{},"
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"lastActivityAt\":\"2026-10-24T09:00:00Z\"}");
  }

  private void refineRun(String runId, String batchId, String itemId, String phase, String createdAt)
      throws Exception {
    json(boardA.resolve("runtime/refine/runs").resolve(runId).resolve("run.json"), "{"
        + "\"runId\":\"" + runId + "\",\"batchId\":\"" + batchId + "\",\"itemId\":\"" + itemId + "\","
        + "\"phase\":\"" + phase + "\",\"owner\":\"r-" + runId + "\",\"createdAt\":\"" + createdAt + "\"}");
  }

  private GlobalTasks.Project rowOf(List<GlobalTasks.Project> rows, String root) {
    return rows.stream().filter(r -> r.root().equals(root)).findFirst().orElseThrow();
  }

  private GlobalTasks.Task taskOf(GlobalTasks.Project row, String kind, String batchId) {
    return row.tasks().stream()
        .filter(t -> kind.equals(t.kind()) && (batchId == null || batchId.equals(t.batchId())))
        .findFirst().orElseThrow();
  }

  // GT1：develop 计数终态映射 / retry 重排 / blocked 已取消（标记 + 条目 done 存量兜底）/ 实时候选
  @Test
  public void developAggregation() throws Exception {
    item("REQ-20260101-001", "requirement", "planned", "甲（实时候选）", null);
    item("REQ-20260101-002", "requirement", "planned", null, null); // 当前项标题 null → 空串
    item("REQ-20260101-003", "requirement", "planned", "丙", null);
    item("REQ-20260101-004", "requirement", "planned", "丁", null);
    item("REQ-20260101-005", "requirement", "planned", "戊", null);
    item("REQ-20260101-007", "requirement", "done", "庚（已完成的存量受阻）", null);
    item("REQ-20260101-008", "requirement", "planned", "辛（失败终态）", null);
    item("REQ-20260101-009", "requirement", "planned", "壬（出局终态）", null);
    item("REQ-20260101-010", "requirement", "planned", "癸（受阻终态）", null);
    item("REQ-20260101-011", "requirement", "planned", "子（被认领，不进实时候选）", "someone");

    developBatch("batch-20260101-001", "running", false,
        "[\"REQ-20260101-002\",\"REQ-20260101-003\",\"REQ-20260101-004\",\"REQ-20260101-005\",\"REQ-20260101-007\","
            + "\"REQ-20260101-008\",\"REQ-20260101-009\",\"REQ-20260101-010\"]",
        "{\"REQ-20260101-003\":true}", "run-1");
    developBatch("batch-20260101-002", "finished", false, "[\"REQ-20260101-001\"]", "{}", null); // 已结束不出现
    developBatch("batch-20260101-003", "running", true, "[\"REQ-20260101-001\"]", "{}", null);  // 已终止不出现

    developRun("run-1", "batch-20260101-001", "REQ-20260101-002", "running", "2026-10-24T09:00:00Z", false);
    developRun("run-2", "batch-20260101-001", "REQ-20260101-002", "reported", "2026-10-24T08:30:00Z", false);
    developRun("run-3", "batch-20260101-001", "REQ-20260101-003", "reported", "2026-10-24T08:20:00Z", false);
    developRun("run-4", "batch-20260101-001", "REQ-20260101-004", "blocked", "2026-10-24T08:10:00Z", true);
    developRun("run-5", "batch-20260101-001", "REQ-20260101-007", "blocked", "2026-10-24T08:05:00Z", false);
    developRun("run-6", "batch-20260101-001", "REQ-20260101-005", "interrupted", "2026-10-24T08:00:00Z", false);
    developRun("run-7", "batch-20260101-001", "REQ-20260101-008", "failed", "2026-10-24T07:50:00Z", false);
    developRun("run-8", "batch-20260101-001", "REQ-20260101-009", "skipped", "2026-10-24T07:40:00Z", false);
    developRun("run-9", "batch-20260101-001", "REQ-20260101-010", "blocked", "2026-10-24T07:30:00Z", false);
    // 损坏 run.json：读取跳过不影响聚合
    json(boardA.resolve("runtime/dispatch/runs/broken-run/run.json"), "{oops");
    // currentRunId 指向不存在的运行目录（runs 为空）与 currentRunId 空串
    developBatch("batch-20260101-004", "running", false, "[]", "{}", "run-no-such");
    developBatch("batch-20260101-005", "running", false, "[123]", "{}", "");

    List<GlobalTasks.Project> rows = global.overview(List.of(projA));
    GlobalTasks.Project row = rows.get(0);
    assertEquals(row.status(), "ok");
    assertEquals(row.name(), "projA");
    assertEquals(row.tasks().size(), 3); // finished/aborted 排除；另两个 currentRunId 空指向

    GlobalTasks.Task task = taskOf(row, "develop", "batch-20260101-001");
    GlobalTasks.Counts counts = task.counts();
    assertEquals(counts.total(), 9); // 8 账本候选 + 实时 planned 候选 REQ-...-001
    assertEquals(counts.reported(), 1); // 乙（丙 retry 重排不计）
    assertEquals(counts.blocked(), 1); // 癸；丁已取消 + 庚条目 done 存量兜底均不计
    assertEquals(counts.failed(), 1); // 辛
    assertEquals(counts.skipped(), 1); // 壬
    assertEquals(counts.interrupted(), 1); // 戊
    assertEquals(counts.remaining(), 3); // 甲（无终态）+ 丙（retry）+ 戊（interrupted 非终态）
    assertFalse(task.aborted());
    assertEquals(task.status(), "running");
    assertNotNull(task.current());
    assertEquals(task.current().itemId(), "REQ-20260101-002"); // currentRunId 指向在途 run-1
    assertNull(taskOf(row, "develop", "batch-20260101-004").current()); // runs 为空 → 无当前项
    GlobalTasks.Task emptyId = taskOf(row, "develop", "batch-20260101-005");
    assertNull(emptyId.current()); // currentRunId 空串 → 无当前项
    assertEquals(emptyId.counts().total(), 1); // 数值候选跳过，仅剩实时候选
    assertEquals(task.current().owner(), "w-run-1");
    assertEquals(task.current().title(), ""); // 标题缺失回退空串
  }

  // GT2：refine 计数 / reaccepted 重排 / currentRun 回退最新在途 / currentRunId 缺失
  @Test
  public void refineAggregation() throws Exception {
    item("REQ-20260102-001", "requirement", "accepted", "完善一", null);
    item("REQ-20260102-002", "requirement", "accepted", "完善二（实时候选）", null);
    item("REQ-20260102-003", "requirement", "accepted", "完善三（重排）", null);
    item("REQ-20260102-004", "requirement", "refined-done-item", "已完善", null);
    item("REQ-20260102-005", "requirement", "accepted", "完善五（出局）", null);
    item("REQ-20260102-006", "requirement", "accepted", "完善六（中断）", null);
    item("REQ-20260102-007", "requirement", "accepted", "完善七（refine retry）", null);
    item("REQ-20260102-008", "requirement", "planned", "计划中（不进 refine 实时候选）", null);
    item("REQ-20260102-009", "requirement", "accepted", "已完善九（refined 且未被认领）", null);

    refineBatch("RFB-20260102-001",
        "[{\"id\":\"REQ-20260102-001\"},{\"id\":\"REQ-20260102-003\"}]", null);
    refineBatch("RFB-20260102-002", "[{\"id\":\"REQ-20260102-004\"}]", "run-r4");
    json(boardA.resolve("runtime/refine/batches/RFB-20260102-003/batch.json"), "{"
        + "\"batchId\":\"RFB-20260102-003\",\"status\":\"running\",\"aborted\":false,"
        + "\"currentRunId\":null,\"candidates\":[{\"id\":\"REQ-20260102-005\"},{\"id\":\"REQ-20260102-006\"}],"
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"lastActivityAt\":\"2026-10-24T09:00:00Z\"}");
    // retryItems 重排 + 文本形态候选 + currentRunId 指向在途 run
    json(boardA.resolve("runtime/refine/batches/RFB-20260102-004/batch.json"), "{"
        + "\"batchId\":\"RFB-20260102-004\",\"status\":\"running\",\"aborted\":false,"
        + "\"currentRunId\":\"run-r8\",\"candidates\":[\"REQ-20260102-007\"],"
        + "\"retryItems\":{\"REQ-20260102-007\":true},"
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"lastActivityAt\":\"2026-10-24T09:00:00Z\"}");
    refineRun("run-r8", "RFB-20260102-004", "REQ-20260102-007", "running", "2026-10-24T09:10:00Z");
    refineRun("run-r9", "RFB-20260102-004", "REQ-20260102-007", "done", "2026-10-24T09:05:00Z");

    refineRun("run-r1", "RFB-20260102-001", "REQ-20260102-001", "done", "2026-10-24T08:10:00Z");
    refineRun("run-r2", "RFB-20260102-001", "REQ-20260102-003", "done", "2026-10-24T08:20:00Z");
    refineRun("run-r3", "RFB-20260102-001", "REQ-20260102-003", "running", "2026-10-24T08:30:00Z");
    refineRun("run-r4", "RFB-20260102-002", "REQ-20260102-004", "failed", "2026-10-24T08:40:00Z");
    refineRun("run-r5", "RFB-20260102-003", "REQ-20260102-005", "skipped", "2026-10-24T08:50:00Z");
    refineRun("run-r6", "RFB-20260102-003", "REQ-20260102-006", "interrupted", "2026-10-24T08:55:00Z");
    refineRun("run-r7", "RFB-20260102-003", "REQ-20260102-988", "running", "2026-10-24T09:00:00Z");

    // REQ-20260102-004 refineStates 已 refined → 不进实时候选
    json(boardA.resolve("runtime/refine/states.json"), "{"
        + "\"version\":1,\"items\":{"
        + "\"REQ-20260102-003\":{\"state\":\"unrefined\",\"updatedAt\":\"2026-10-24T08:00:00Z\",\"runId\":\"run-r2\",\"reaccepted\":true},"
        + "\"REQ-20260102-004\":{\"state\":\"refined\",\"updatedAt\":\"2026-10-24T08:00:00Z\"},"
        + "\"REQ-20260102-001\":{\"state\":\"unrefined\",\"updatedAt\":\"2026-10-24T08:00:00Z\"},"
        + "\"REQ-20260102-005\":{\"state\":\"unrefined\",\"updatedAt\":\"2026-10-24T08:00:00Z\",\"runId\":\"run-x\",\"reaccepted\":false},"
        + "\"REQ-20260102-009\":{\"state\":\"refined\",\"updatedAt\":\"2026-10-24T08:00:00Z\"}"
        + "}}");

    List<GlobalTasks.Project> rows = global.overview(List.of(projA));
    GlobalTasks.Project row = rows.get(0);
    assertEquals(row.tasks().size(), 4);

    GlobalTasks.Task first = taskOf(row, "refine", "RFB-20260102-001");
    assertEquals(first.counts().total(), 3); // 账本 2 候选 + 实时 accepted 未完善 REQ-...-002
    assertEquals(first.counts().done(), 1); // 完善一；完善三 reaccepted 重排不计 done
    assertEquals(first.counts().failed(), 0);
    assertEquals(first.counts().remaining(), 2); // 完善二 + 完善三
    assertNotNull(first.current());
    assertEquals(first.current().itemId(), "REQ-20260102-003"); // currentRunId 空 → 回退最新在途 run-r3

    GlobalTasks.Task second = taskOf(row, "refine", "RFB-20260102-002");
    assertNull(second.current()); // currentRunId 指向终态 run → 视作无当前项
    assertEquals(second.counts().failed(), 1);
    // 账本候选（已 refined 不进实时）+ 未被其他未结束批次认领的实时 accepted 未完善候选
    assertEquals(second.counts().total(), 2);
    assertEquals(second.counts().remaining(), 1);

    GlobalTasks.Task third = taskOf(row, "refine", "RFB-20260102-003");
    assertEquals(third.counts().skipped(), 1); // 完善五
    assertEquals(third.counts().interrupted(), 1); // 完善六
    assertEquals(third.counts().total(), 3); // 账本 2 候选 + 未被认领的实时 accepted 未完善候选
    assertNotNull(third.current());
    assertEquals(third.current().itemId(), "REQ-20260102-988"); // 回退最新在途
    assertEquals(third.current().title(), ""); // 条目缺失 → 标题留空不报错

    GlobalTasks.Task fourth = taskOf(row, "refine", "RFB-20260102-004");
    assertEquals(fourth.counts().done(), 0); // retryItems 重排不占终态
    assertEquals(fourth.counts().remaining(), 2); // 重排项 + 未认领的实时候选
    assertEquals(fourth.counts().total(), 2); // 文本形态候选 + 实时候选
    assertNotNull(fourth.current());
    assertEquals(fourth.current().itemId(), "REQ-20260102-007"); // currentRunId 指向在途 run
  }

  // GT4：summary / translate / docscheck 计数与收尾排除
  @Test
  public void documentRuns() throws Exception {
    json(boardA.resolve("runtime/docs-summary/runs/sum-001/run.json"), "{"
        + "\"runId\":\"sum-001\",\"verId\":\"BLD-20260103-001\",\"phase\":\"running\",\"owner\":\"s1\","
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"updatedAt\":\"2026-10-24T08:30:00Z\","
        + "\"files\":{\"README.md\":\"summarized\",\"FEATURES.md\":\"summarizing\",\"CHANGELOG.md\":\"pending\"}}");
    json(boardA.resolve("runtime/docs-summary/runs/sum-002/run.json"), "{"
        + "\"runId\":\"sum-002\",\"verId\":\"BLD-20260103-002\",\"phase\":\"done\",\"owner\":\"s2\","
        + "\"createdAt\":\"2026-10-24T07:00:00Z\",\"updatedAt\":\"2026-10-24T07:30:00Z\",\"files\":{}}");
    json(boardA.resolve("runtime/docs-translate/runs/tr-001/run.json"), "{"
        + "\"runId\":\"tr-001\",\"verId\":\"BLD-20260103-001\",\"phase\":\"running\",\"owner\":\"t1\","
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"updatedAt\":\"2026-10-24T08:30:00Z\","
        + "\"files\":{\"README_en.md\":\"translated\"}}");
    json(boardA.resolve("runtime/docs-check/runs/chk-001/run.json"), "{"
        + "\"runId\":\"chk-001\",\"verId\":\"BLD-20260103-001\",\"phase\":\"running\",\"owner\":\"c1\","
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"updatedAt\":\"2026-10-24T08:30:00Z\","
        + "\"files\":{\"README.md\":\"pass\",\"FEATURES.md\":\"fail\",\"CHANGELOG.md\":\"pending\"}}");
    json(boardA.resolve("runtime/docs-translate/runs/tr-broken/run.json"), "{oops"); // 损坏跳过
    json(boardA.resolve("runtime/docs-translate/runs/tr-002/run.json"), "{"
        + "\"runId\":\"tr-002\",\"verId\":\"BLD-20260103-003\",\"phase\":\"running\",\"owner\":\"t2\","
        + "\"createdAt\":\"2026-10-24T08:00:00Z\",\"updatedAt\":\"2026-10-24T08:30:00Z\"}"); // 无 files

    List<GlobalTasks.Project> rows = global.overview(List.of(projA));
    GlobalTasks.Project row = rows.get(0);
    assertEquals(row.tasks().size(), 4); // sum-002 已收尾不出现；tr-broken 损坏跳过

    GlobalTasks.Task summary = taskOf(row, "summary", null);
    assertEquals(summary.counts().total(), 3);
    assertEquals(summary.counts().done(), 1);
    assertEquals(summary.counts().remaining(), 2);
    assertEquals(summary.currentFile(), "FEATURES.md");
    assertEquals(summary.current().itemId(), "BLD-20260103-001");

    GlobalTasks.Task translate = row.tasks().stream()
        .filter(t -> "translate".equals(t.kind()) && "BLD-20260103-001".equals(t.verId()))
        .findFirst().orElseThrow();
    assertEquals(translate.counts().total(), 1);
    assertEquals(translate.counts().done(), 1);
    assertEquals(translate.counts().remaining(), 0);
    assertNull(translate.currentFile()); // 无正在翻译文件

    GlobalTasks.Task emptyTranslate = row.tasks().stream()
        .filter(t -> "translate".equals(t.kind()) && "BLD-20260103-003".equals(t.verId()))
        .findFirst().orElseThrow();
    assertEquals(emptyTranslate.counts().total(), 0); // 无 files → 0/0
    assertNull(emptyTranslate.currentFile());

    GlobalTasks.Task check = taskOf(row, "docscheck", null);
    assertEquals(check.counts().done(), 2); // pass + fail
    assertEquals(check.counts().failed(), 1);
    assertEquals(check.counts().remaining(), 1);
  }

  // GT5：项目行容错（目录不存在 / 账本损坏 / 未初始化）
  @Test
  public void projectRowsTolerance() throws Exception {
    Path nope = tmp.resolve("nope-project");
    Path plain = Files.createDirectories(tmp.resolve("plain-project"));
    Path corruptProj = Files.createDirectories(tmp.resolve("corrupt-project"));
    Path corruptBoard = corruptProj.resolve("agent-team-board");
    Files.createDirectories(corruptBoard.resolve("runtime/dispatch/batches/broken"));
    Files.writeString(corruptBoard.resolve("runtime/dispatch/batches/broken/batch.json"), "{oops");
    for (int i = 2; i <= 5; i++) {
      Path more = corruptBoard.resolve("runtime/dispatch/batches/broken-" + i);
      Files.createDirectories(more);
      Files.writeString(more.resolve("batch.json"), "{oops");
    }

    Path mildCorrupt = Files.createDirectories(tmp.resolve("mild-corrupt-project"));
    Path mildBoard = mildCorrupt.resolve("agent-team-board");
    Files.createDirectories(mildBoard.resolve("runtime/refine/batches/one-bad"));
    Files.writeString(mildBoard.resolve("runtime/refine/batches/one-bad/batch.json"), "{oops");

    List<GlobalTasks.Project> rows = global.overview(List.of(projA, nope, plain, corruptProj, mildCorrupt));
    assertEquals(rows.size(), 5);

    GlobalTasks.Project missing = rowOf(rows, nope.toAbsolutePath().normalize().toString());
    assertEquals(missing.status(), "error");
    assertTrue(missing.error().contains("项目目录不存在"));
    assertTrue(missing.tasks().isEmpty());

    GlobalTasks.Project uninitialized = rowOf(rows, plain.toAbsolutePath().normalize().toString());
    assertEquals(uninitialized.status(), "ok");
    assertTrue(uninitialized.tasks().isEmpty());

    GlobalTasks.Project corrupt = rowOf(rows, corruptProj.toAbsolutePath().normalize().toString());
    assertEquals(corrupt.status(), "error");
    assertTrue(corrupt.error().contains("批次账本 JSON 损坏"));
    assertTrue(corrupt.error().contains("broken"));
  }

  // GT6：statusKeyOf / kindOf 前缀兜底 / matches
  @Test
  public void pureRules() {
    GlobalTasks.Counts zero = new GlobalTasks.Counts(0, 0, 0, 0, 0, 0, 0, 0);
    GlobalTasks.Current cur = new GlobalTasks.Current("REQ-1", "标题 Alpha", "worker-x", "2026-10-24T08:00:00Z");
    GlobalTasks.Task aborted = new GlobalTasks.Task("develop", "batch-1", null, "running", false, true, "", "", cur, zero, null);
    assertEquals(GlobalTasks.statusKeyOf(aborted), "aborted"); // aborted 优先
    GlobalTasks.Task noStatus = new GlobalTasks.Task("develop", "batch-1", null, null, false, false, "", "", cur, zero, null);
    assertEquals(GlobalTasks.statusKeyOf(noStatus), "prepared"); // 缺状态回 prepared
    GlobalTasks.Task emptyStatus = new GlobalTasks.Task("develop", "batch-1", null, "", false, false, "", "", cur, zero, null);
    assertEquals(GlobalTasks.statusKeyOf(emptyStatus), "prepared"); // 空状态回 prepared
    GlobalTasks.Task paused = new GlobalTasks.Task("develop", "batch-1", null, "paused", true, false, "", "", cur, zero, null);
    assertEquals(GlobalTasks.statusKeyOf(paused), "paused");
    assertTrue(paused.pauseRequested());

    assertEquals(GlobalTasks.kindOf(new GlobalTasks.Task("refine", "RFB-1", null, "running", false, false, "", "", null, zero, null)), "refine");
    assertEquals(GlobalTasks.kindOf(new GlobalTasks.Task("odd", "RFB-2", null, "running", false, false, "", "", null, zero, null)), "refine"); // 前缀兜底
    assertEquals(GlobalTasks.kindOf(new GlobalTasks.Task(null, "batch-3", null, "running", false, false, "", "", null, zero, null)), "develop");
    assertEquals(GlobalTasks.kindOf(new GlobalTasks.Task(null, "sum-4", null, "running", false, false, "", "", null, zero, null)), "summary");
    assertEquals(GlobalTasks.kindOf(new GlobalTasks.Task(null, "tr-5", null, "running", false, false, "", "", null, zero, null)), "translate");
    assertEquals(GlobalTasks.kindOf(new GlobalTasks.Task(null, "chk-6", null, "running", false, false, "", "", null, zero, null)), "docscheck");
    assertEquals(GlobalTasks.kindOf(new GlobalTasks.Task(null, "???", null, "running", false, false, "", "", null, zero, null)), "unknown");
    assertEquals(GlobalTasks.kindOf(null), "unknown");

    GlobalTasks.Project proj = new GlobalTasks.Project("/tmp/projA", "projA", "ok", null, List.of());
    GlobalTasks.Task task = new GlobalTasks.Task("develop", "batch-1", null, "running", false, false, "", "", cur, zero, null);
    assertTrue(GlobalTasks.matches(task, proj, ""));
    assertTrue(GlobalTasks.matches(task, proj, "projA"));
    assertTrue(GlobalTasks.matches(task, proj, "/tmp/proj"));
    assertTrue(GlobalTasks.matches(task, proj, "req-1"));
    assertTrue(GlobalTasks.matches(task, proj, "alpha"));
    assertTrue(GlobalTasks.matches(task, proj, "WORKER-X"));
    assertFalse(GlobalTasks.matches(task, proj, "找不到的词"));
    GlobalTasks.Task noCurrent = new GlobalTasks.Task("develop", "batch-1", null, "running", false, false, "", "", null, zero, null);
    assertTrue(GlobalTasks.matches(noCurrent, proj, "projA"));
    assertFalse(GlobalTasks.matches(noCurrent, proj, "req-1"));
    assertFalse(GlobalTasks.matches(task, null, "anything")); // 项目行缺失 → 不命中

    assertTrue(GlobalTasks.matches(task, proj, null)); // null 关键词恒命中
    assertFalse(GlobalTasks.matches(null, proj, "req-1")); // 任务缺失 → 命中字段无从谈起
    assertEquals(GlobalTasks.kindOf(
        new GlobalTasks.Task(null, null, null, "running", false, false, "", "", null, zero, null)), "unknown");
    assertTrue(global.overview(null).isEmpty()); // null 注册清单 → 空聚合
  }
}
