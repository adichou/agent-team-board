package board.tests.core;

import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import board.core.Actions;
import board.core.AtbException;
import board.core.AttachmentRules;
import board.core.BatchOperations;
import board.core.BoardItem;
import board.core.BoardPaths;
import board.core.BoardService;
import board.core.Discussions;
import board.core.Docs;
import board.core.GitTrail;
import board.core.HoldStore;
import board.core.IdGenerator;
import board.core.Ids;
import board.core.ItemRepo;
import board.core.ItemStatus;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.Lanes;
import board.core.Locks;
import board.core.ProjectRegistry;
import board.core.RefineStates;
import board.core.SearchRules;
import board.core.StatusStore;
import board.core.Templates;
import board.core.TestingEvidence;
import board.core.TitleRules;
import board.core.TransitionRules;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 覆盖率补漏（对应 test-cases.md 各用例的边界分支；单号：REQ-20261023-001）。 */
public class CoverageGapsTest {

  private Path tmp;
  private Path root;
  private Path board;
  private Clock clock;

  @BeforeMethod
  public void setUp() throws IOException {
    tmp = Files.createTempDirectory("atb-gap-");
    root = tmp.resolve("proj");
    board = root.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"),
        Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    clock = Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
  }

  private ItemRepo repo() {
    return new ItemRepo(clock, new HoldStore(clock));
  }

  private String req(String title) {
    return repo().create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, title, "描述", null, "human", List.of(), false)).id;
  }

  // ---- 基础规则 ----

  @Test
  public void idAndTypeEdges() {
    assertFalse(Ids.isValid(null));
    assertEquals(ItemType.fromWire("requirement"), ItemType.REQUIREMENT);
    assertEquals(Lanes.laneOf(status("in-progress", "")), "developing");
    Tsupport.expectAtb(() -> TitleRules.validate(null));
    // 空日期配置（date 缺失）自举
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1));
    assertEquals(IdGenerator.nextId(board, ItemType.REQUIREMENT, clock), "REQ-20260901-001");
  }



  private static void writeStatusQuietly(Path dest, Path src) {
    StatusStore.write(dest, StatusStore.read(src));
  }

  private static ItemStatus status(String status, String agentCompletedAt) {
    ItemStatus st = new ItemStatus();
    st.id = "REQ-20260901-001";
    st.type = "requirement";
    st.title = "t";
    st.status = status;
    st.agentCompletedAt = agentCompletedAt;
    return st;
  }

  @Test
  public void registryEdges() throws IOException {
    Path regFile = tmp.resolve("reg/projects.json");
    Files.createDirectories(regFile.getParent());
    Files.writeString(regFile, "{\"projects\":\"not-array\"}");
    ProjectRegistry reg = new ProjectRegistry(regFile);
    assertTrue(reg.load().projects().isEmpty());
    Path projA = Files.createDirectories(tmp.resolve("a"));
    reg.register(projA, false);
    reg.unregister(projA);
    Tsupport.expectAtb(() -> reg.unregister(projA)); // 不在列表 → 抛错（removed 已含的分支由再移出覆盖）
    reg.register(projA, false);
    reg.unregister(projA);
    reg.register(projA, false);
    reg.unregister(projA);
  }

  @Test
  public void templatesAndMisc() {
    Instant now = Instant.parse("2026-09-01T08:00:00Z");
    assertTrue(Templates.reqReadme("REQ-20260901-001", "t", null, now).contains("（待补充）"));
    assertTrue(Templates.reqReadme("REQ-20260901-001", "t", "", now).contains("（待补充）"));
    assertTrue(Templates.bugReadme("BUG-20260901-001", "b", null, now).contains("（待补充）"));
    assertTrue(Templates.bugReadme("BUG-20260901-001", "b", "现象", now).contains("现象"));
    assertEquals(TransitionRules.boardAllowed("submitted", "submitted"), false);
    assertEquals(TransitionRules.boardAllowed("planned", "planned"), false);
    assertEquals(TransitionRules.boardAllowed("in-progress", "submitted"), false);
    Tsupport.expectAtb(() -> BatchOperations.execute(board, BatchOperations.Op.ACCEPT, null, "submitted"));
  }

  @Test
  public void actionsWeirdStatus() {
    BoardItem item = BoardService.decorate(List.of(status("pending-alignment", null)), board).get(0);
    assertEquals(Actions.allowed(item), List.of());
  }

  // ---- 锁 / JSON / 状态读写 ----

  @Test
  public void lockEdges() throws IOException {
    Path lockPath = tmp.resolve("locks/a.lock");
    Files.createDirectories(lockPath.getParent());
    // 占用者为目录（内容不可读）→ 持有者未知
    Files.createDirectory(lockPath);
    AtbException asDir = Tsupport.expectAtb(() -> Locks.acquire(lockPath, java.time.Duration.ofMinutes(5), Map.of("pid", 1)));
    assertTrue(asDir.getMessage().contains("未知"));
    // 不可读文件（权限收回）→ 持有者未知 + acquireOrOwned content null
    Path lockFile = tmp.resolve("locks/b.lock");
    Files.writeString(lockFile, "{\"owner\" : \"w1\"}");
    Files.setPosixFilePermissions(lockFile, Set.of(PosixFilePermission.OWNER_WRITE));
    AtbException unreadable = Tsupport.expectAtb(() -> Locks.acquireOrOwned(lockFile, java.time.Duration.ofMinutes(5), "w2"));
    assertTrue(unreadable.getMessage().contains("锁被占用"));
    Files.setPosixFilePermissions(lockFile, Set.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE));
    Files.deleteIfExists(lockFile);
    Files.deleteIfExists(lockPath);
  }

  @Test
  public void jsonAtomicStringForms() throws IOException {
    Path file = tmp.resolve("s.txt");
    JsonUtil.writeAtomic(file, "abc");
    assertEquals(Files.readString(file), "abc\n");
    JsonUtil.writeAtomic(file, "abc\n");
    assertEquals(Files.readString(file), "abc\n");
  }

  @Test
  public void statusStoreBroken() throws IOException {
    Path emptyDir = Files.createDirectories(tmp.resolve("item/REQ-20260901-001"));
    Tsupport.expectAtb(() -> StatusStore.read(emptyDir));
    JsonUtil.writeAtomic(emptyDir.resolve("status.json"), Map.of("id", "REQ-20260901-001"));
    Tsupport.expectAtb(() -> StatusStore.read(emptyDir));
    JsonUtil.writeAtomic(emptyDir.resolve("status.json"), Map.of("status", "submitted"));
    Tsupport.expectAtb(() -> StatusStore.read(emptyDir));
    ItemStatus st = status("submitted", null);
    StatusStore.pushHistory(st, null, "submitted", "b", null, "2026-09-01T08:00:00Z");
    assertEquals(st.history.get(0).note, "");
  }

  // ---- 搜索 / 看板装配 ----

  @Test
  public void searchAndDecorateEdges() throws IOException {
    assertEquals(SearchRules.normalize(null), "");
    ItemStatus noFields = new ItemStatus();
    assertFalse(SearchRules.matches(noFields, "任意"));
    assertTrue(SearchRules.matches(noFields, ""));
    // 装配：需求 + 内嵌 Bug（done 与 open）+ 独立 Bug
    String reqId = req("聚合需求");
    ItemRepo repo = repo();
    String bugA = repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "开放缺陷", "", null, "h", List.of(), false)).id;
    String bugB = repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "完成缺陷", "", null, "h", List.of(), false)).id;
    Path nested = board.resolve("data/requirements/" + reqId + "/bugs");
    Files.createDirectories(nested.resolve(bugA));
    Files.createDirectories(nested.resolve(bugB));
    writeStatusQuietly(nested.resolve(bugA), board.resolve("data/bugs/" + bugA));
    writeStatusQuietly(nested.resolve(bugB), board.resolve("data/bugs/" + bugB));
    deleteRecursively(board.resolve("data/bugs/" + bugA));
    deleteRecursively(board.resolve("data/bugs/" + bugB));
    repo.setStatus(board, bugA, "accepted", "h", null, false);
    repo.setStatus(board, bugB, "accepted", "h", null, false);
    ItemStatus b2 = StatusStore.read(nested.resolve(bugB));
    b2.status = "done";
    StatusStore.write(nested.resolve(bugB), b2);
    List<BoardItem> decorated = BoardService.decorate(repo.listItems(board), board);
    BoardItem reqItem = decorated.stream().filter(i -> i.id().equals(reqId)).findFirst().orElseThrow();
    assertEquals(reqItem.bugCount(), 2);
    assertEquals(reqItem.openBugCount(), 1);
    assertTrue(decorated.stream().anyMatch(i -> i.id().equals(bugA)));
  }

  // ---- 文档 ----

  @Test
  public void docsEdges() throws IOException {
    Path dir = Files.createDirectories(tmp.resolve("item"));
    Files.writeString(dir.resolve("README.md"), "# t\n\n## 描述\n\n正文");
    Files.writeString(dir.resolve("decisions.md"), "留痕");
    Files.writeString(dir.resolve("notes.txt"), "非文档");
    assertEquals(Docs.orderedDocs(dir), List.of("README.md"));
    // 描述节在文末（无下一节）
    assertEquals(Docs.readDescriptionSection(dir, ItemType.REQUIREMENT), "正文");
    // README 缺失
    Path noReadme = Files.createDirectories(tmp.resolve("item2"));
    assertNull(Docs.readDescriptionSection(noReadme, ItemType.REQUIREMENT));
    Tsupport.expectAtb(() -> Docs.writeDescriptionSection(noReadme, ItemType.REQUIREMENT, "x"));
    // 描述为 null / 空占位
    Docs.writeDescriptionSection(dir, ItemType.REQUIREMENT, null);
    assertTrue(Files.readString(dir.resolve("README.md")).contains("（待补充）"));
    // 首行标题同步：空文件 / 首行非标题 / 首行无编号
    Files.writeString(dir.resolve("README.md"), "");
    Files.writeString(dir.resolve("design.md"), "正文首行\nREQ-20260901-001 旧\n");
    Files.writeString(dir.resolve("test-cases.md"), "# 无编号标题\n");
    Docs.syncDocTitles(dir, "REQ-20260901-001", "旧", "新");
    assertTrue(Files.readString(dir.resolve("design.md")).startsWith("正文首行"));
    // 不可读文档（权限收回）
    Path locked = Files.createDirectories(tmp.resolve("item3"));
    Files.writeString(locked.resolve("README.md"), "# x\n");
    Files.setPosixFilePermissions(locked.resolve("README.md"), Set.of(PosixFilePermission.OWNER_WRITE));
    assertEquals(Docs.orderedDocs(locked), List.of("README.md"));
    Tsupport.expectAtb(() -> Docs.readDoc(locked, "README.md"));
    Files.setPosixFilePermissions(locked.resolve("README.md"),
        Set.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE));
  }

  // ---- refine / hold ----

  @Test
  public void refineEdges() throws IOException {
    Files.createDirectories(board.resolve("runtime/refine"));
    Files.writeString(board.resolve("runtime/refine/states.json"), "{broken");
    assertTrue(RefineStates.read(board).isEmpty());
    JsonUtil.writeAtomic(board.resolve("runtime/refine/states.json"), Map.of("version", 1));
    assertTrue(RefineStates.read(board).isEmpty());
    String id = req("r");
    JsonUtil.writeAtomic(board.resolve("runtime/refine/states.json"), Map.of("version", 1, "items",
        Map.of(id, Map.of("state", "weird"))));
    assertNull(RefineStates.stateOf(board, id));
    assertEquals(RefineStates.displayStateOf(board, id), "unrefined");
  }

  @Test
  public void holdEdges() throws IOException {
    HoldStore holds = new HoldStore(clock);
    // 记录损坏/缺 questions
    Files.createDirectories(board.resolve("runtime/holds"));
    JsonUtil.writeAtomic(board.resolve("runtime/holds/holds.json"), Map.of("version", 1,
        "items", Map.of("REQ-20260901-001", Map.of("state", "holding", "declaredAt", "t"))));
    assertEquals(HoldStore.unansweredCount(holds.holdOf(board, "REQ-20260901-001")), 0);
    // 无记录作答/复工/作废/闭环
    Tsupport.expectAtb(() -> holds.resume(board, "REQ-20260901-999", "h"));
    Tsupport.expectAtb(() -> holds.cancel(board, "REQ-20260901-999", "n", "h"));
    holds.closeWithDone(board, "REQ-20260901-999", 0, false, "h");
    // 已答完但条目非 in-progress → 复工拒绝
    String id = req("r");
    ItemRepo repo = repo();
    repo.setStatus(board, id, "accepted", "h", null, false);
    repo.setStatus(board, id, "planned", "h", null, false);
    repo.setStatus(board, id, "in-progress", "w", null, false);
    holds.declare(board, id, "原因", null, null, List.of(new HoldStore.HoldQuestion("q1", "q", null, null, null, null)));
    holds.answer(board, id, Map.of("q1", "a"), "h");
    ItemStatus st = StatusStore.read(board.resolve("data/requirements/" + id));
    st.status = "done";
    StatusStore.write(board.resolve("data/requirements/" + id), st);
    Tsupport.expectAtb(() -> holds.resume(board, id, "h"));
    // 作废 note null；listActive 只列 holding
    holds.declare(board, id, "原因2", "w", null, List.of(new HoldStore.HoldQuestion("q1", "q", null, null, null, null)));
    holds.cancel(board, id, null, "h");
    assertEquals(holds.listActive(board).size(), 0);
  }

  // ---- ItemRepo ----

  @Test
  public void itemRepoEdges() throws IOException {
    ItemRepo repo = repo();
    Tsupport.expectAtb(() -> repo.create(board, new ItemRepo.CreateCommand(null, "t", "", null, "h", List.of(), false)));
    ItemStatus created = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "无描述", null, "", null, List.of(), false));
    assertNotNull(created.id);
    // bug 删除（非需求分支）
    String bugId = repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "b", "", null, "h", List.of(), false)).id;
    repo.delete(board, bugId, "h");
    // 只改标题 / 只改描述
    String id = req("编辑边");
    repo.edit(board, id, "仅标题", null, "h");
    repo.edit(board, id, null, "仅描述", "h");
    repo.edit(board, id, null, "", "h");
    assertTrue(Files.readString(board.resolve("data/requirements/" + id + "/README.md")).contains("（待补充）"));
    // 嵌套 Bug 目录形态为文件 → 跳过
    String bug2 = repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "b2", "", null, "h", List.of(), false)).id;
    Path reqRoot = board.resolve("data/requirements");
    Path hostBugs = reqRoot.resolve(req("宿主") + "/bugs");
    Files.createDirectories(hostBugs);
    deleteRecursively(board.resolve("data/bugs/" + bug2));
    Files.writeString(hostBugs.resolve(bug2), "file-not-dir");
    Tsupport.expectAtb(() -> repo.resolve(board, bug2));
    // requirements/bugs 根下混入普通文件
    Files.writeString(reqRoot.resolve("plain.txt"), "x");
    Files.writeString(board.resolve("data/bugs/plain.txt"), "x");
    assertTrue(repo.listItems(board).size() >= 3);
    // createdAt / id 缺失参与排序
    String id2 = req("排序单");
    ItemStatus st2 = StatusStore.read(board.resolve("data/requirements/" + id2));
    String file = BoardPaths.statusFileOfItemDir(board.resolve("data/requirements/" + id2)).toString();
    Map<String, Object> raw = new java.util.LinkedHashMap<>(JsonUtil.MAPPER.convertValue(st2, Map.class));
    raw.remove("createdAt");
    JsonUtil.writeAtomic(Path.of(file), raw);
    assertTrue(repo.listItems(board).size() >= 3);
    // Bug 详情（无子 Bug 概要）与 done 子 Bug 计数
    ItemRepo.ItemDetail bugDetail = repo.getDetail(board, bugId == null ? id : repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "详情Bug", "", null, "h", List.of(), false)).id);
    assertEquals(bugDetail.bugs().size(), 0);
    assertEquals(bugDetail.openBugCount(), 0);
  }

  @Test
  public void setStatusMoreEdges() {
    ItemRepo repo = repo();
    String id = req("流转边");
    repo.setStatus(board, id, "accepted", "h", null, false);
    repo.setStatus(board, id, "planned", "h", null, false);
    repo.setStatus(board, id, "in-progress", null, null, false); // by null + note ""
    assertEquals(StatusStore.read(board.resolve("data/requirements/" + id)).status, "in-progress");
    // done→in-progress（驳回完成）
    repo.setStatus(board, id, "done", "h", null, false);
    repo.setStatus(board, id, "in-progress", "h", null, false);
    // declaredBy null 的 hold 完成拦截与退回拦截
    HoldStore holds = new HoldStore(clock);
    repo.setStatus(board, id, "in-progress", "w", null, false);
    holds.declare(board, id, "原因", null, null, List.of(new HoldStore.HoldQuestion("q1", "q", null, null, null, null)));
    AtbException done = Tsupport.expectAtb(() -> repo.setStatus(board, id, "done", "h", null, false));
    assertTrue(done.getMessage().contains("人工决策未答"));
    AtbException back = Tsupport.expectAtb(() -> repo.setStatus(board, id, "planned", "h", null, false));
    assertTrue(back.getMessage().contains("待人工决策中"));
    repo.setStatus(board, id, "done", "h", null, true);
  }

  // ---- GitTrail ----

  @Test
  public void gitTrailEdges() throws IOException, InterruptedException {
    GitTrail trail = new GitTrail();
    assertTrue(trail.itemCommitStatusIndex(board, null).isEmpty());
    // git 项目：itemDir null → skipped；提交失败长消息截断
    Path proj = root;
    runGit(proj, "init", "-q");
    runGit(proj, "config", "user.email", "t@t");
    runGit(proj, "config", "user.name", "t");
    assertEquals(new GitTrail().commitItemCreation(proj, "REQ-20260901-001", null).status(), "skipped");
    // 假 git：超时（timeout=0）与长错误消息
    Path fake = tmp.resolve("bin/fake-git");
    Files.createDirectories(fake.getParent());
    Files.writeString(fake, "#!/bin/sh\nif [ \"$1\" = \"rev-parse\" ]; then echo \"$(pwd)\"; exit 0; fi\n"
        + "echo \"$(head -c 300 /dev/zero | tr '\\0' 'x')\" >&2; exit 1\n");
    Files.setPosixFilePermissions(fake, Set.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_EXECUTE));
    GitTrail broken = new GitTrail(fake);
    ItemRepo repo = repo();
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "x", "", null, "h", List.of(), false)).id;
    GitTrail.TrailResult failed = broken.commitItemCreation(proj, id, board.resolve("data/requirements/" + id));
    assertEquals(failed.status(), "failed");
    assertTrue(failed.reason().length() < 400);
    // 超时分支：timeout 归零后 waitFor 立即超时
    GitTrail.GIT_TIMEOUT_SECONDS = 0;
    try {
      GitTrail.TrailResult timeout = broken.commitItemCreation(proj, id, board.resolve("data/requirements/" + id));
      assertEquals(timeout.status(), "failed");
    } finally {
      GitTrail.GIT_TIMEOUT_SECONDS = 15;
    }
    // 假 git log：空行 / 短行 / 正常行（主题含单号）
    Path logGit = tmp.resolve("bin/log-git");
    Files.writeString(logGit, "#!/bin/sh\nprintf 'h1\\t2026-09-01T00:00:00Z\\tfeat " + id + " done\\n\\nshortline\\nh2\\t2026-09-02T00:00:00Z\\tother\\n'\n");
    Files.setPosixFilePermissions(logGit, Set.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_EXECUTE));
    Map<String, GitTrail.ItemCommits> index = new GitTrail(logGit).itemCommitStatusIndex(board, proj);
    assertEquals(index.get(id).commits(), 1);
  }

  private static void runGit(Path cwd, String... args) throws IOException, InterruptedException {
    List<String> cmd = new ArrayList<>();
    cmd.add("git");
    cmd.addAll(List.of(args));
    ProcessBuilder pb = new ProcessBuilder(cmd);
    pb.directory(cwd.toFile());
    pb.redirectErrorStream(true);
    Process p = pb.start();
    p.waitFor();
    if (p.exitValue() != 0) {
      throw new IOException("git failed: " + new String(p.getInputStream().readAllBytes()));
    }
  }

  // ---- TestingEvidence ----

  @Test
  public void evidenceEdges() throws IOException {
    String id = req("证据");
    Path dir = board.resolve("data/requirements/" + id);
    Path tests = Files.createDirectories(dir.resolve("tests"));
    // manifest 带 methods/cases；analysis-red 命中与未命中
    JsonUtil.writeAtomic(tests.resolve("manifest.json"), Map.of(
        "cases", Map.of("c1", "a.test.mjs", "c2", "b.test.mjs"),
        "methods", List.of(Map.of("id", "m1", "caseIds", List.of("c1")))));
    JsonUtil.writeAtomic(tests.resolve("analysis-red.json"), Map.of("phase", "invalid",
        "results", List.of(Map.of("caseId", "c1", "status", "fail"))));
    JsonUtil.writeAtomic(tests.resolve("develop-results.json"), Map.of("phase", "verified",
        "results", List.of(Map.of("caseId", "c1", "status", "pass"), Map.of("caseId", "c2", "status", "fail"))));
    JsonUtil.writeAtomic(tests.resolve("full-results.json"), Map.of(
        "totals", Map.of("total", 4, "passed", 2, "failed", 1, "skipped", 1, "todo", 0, "cancelled", 0), "durationMs", 9));
    TestingEvidence.Evidence ok = TestingEvidence.load(board, id);
    assertEquals(ok.status(), "ok");
    TestingEvidence.Presentation p = TestingEvidence.presentation(ok);
    assertEquals(p.totals().total(), 4);
    assertEquals(p.totals().unrun(), 0);
    assertFalse(p.analysisRed());
    assertFalse(p.developVerified());
    assertEquals(p.rows().size(), 2);
    assertEquals(p.rows().get(0).analysisStatus(), "fail");
    assertEquals(p.rows().get(1).developStatus(), "fail");
    // 空 presentation
    assertNull(TestingEvidence.presentation(null).totals());
    assertEquals(TestingEvidence.presentation(TestingEvidence.load(board, id)).rows().size(), 2);
    // 覆盖率：html 可用 / summary 无 runId / runId null
    Path cov = Files.createDirectories(dir.resolve("coverage/html"));
    Files.writeString(cov.resolve("index.html"), "<html></html>");
    JsonUtil.writeAtomic(cov.getParent().resolve("summary.json"), Map.of("changed", Map.of("covered", 1, "total", 1)));
    TestingEvidence.CoverageEvidence c1 = TestingEvidence.loadCoverage(board, id, "run-1");
    assertEquals(c1.status(), "ok");
    assertTrue(c1.htmlAvailable());
    JsonUtil.writeAtomic(cov.getParent().resolve("summary.json"), Map.of("runId", "run-9"));
    assertEquals(TestingEvidence.loadCoverage(board, id, "run-1").status(), "stale");
    assertEquals(TestingEvidence.loadCoverage(board, id, null).status(), "ok");
    assertEquals(TestingEvidence.loadCoverage(board, "bad", null).status(), "invalid");
  }

  // ---- Discussions ----

  @Test
  public void discussionEdges() throws IOException {
    Discussions disc = new Discussions(clock);
    Tsupport.expectAtb(() -> disc.get(board, "DISC-1"));
    String reqId = req("讨论边");
    Discussions.DiscussionMeta meta = disc.create(board, reqId);
    // nextDiscId 跨日重置（另一日期时钟 → 新编号）
    JsonUtil.writeAtomic(board.resolve("runtime/discussions/settings.json"),
        Map.of("version", 1, "date", "20250101", "counters", Map.of("disc", 9)));
    Discussions day2 = new Discussions(Clock.fixed(Instant.parse("2026-09-02T08:00:00Z"), ZoneOffset.UTC));
    Discussions.DiscussionMeta meta2 = day2.create(board, reqId);
    assertEquals(meta2.id(), "DISC-20260902-001");
    // 损坏元数据跳过清单
    Files.writeString(board.resolve("runtime/discussions/" + meta.id() + "/discussion.json"), "{broken");
    assertTrue(disc.list(board).size() >= 1);
    // 开新轮 / 收尾幂等 / 指定轮归档 / 不存在轮次
    disc.continueDiscussion(board, meta2.id(), "h");
    disc.requestFinish(board, meta2.id(), "h");
    disc.requestFinish(board, meta2.id(), "h");
    Tsupport.expectAtb(() -> disc.archiveRound(board, meta2.id(), "h", 77));
    Tsupport.expectAtb(() -> disc.readOutcome(board, meta2.id(), 99));
    assertNull(disc.discussionFull(board, "REQ-20260901-999"));
    // 需求已删除时提示词标题回退（先建讨论再删需求）
    Discussions.DiscussionMeta meta3 = disc.create(board, reqId);
    String lastId = disc.list(board).get(disc.list(board).size() - 1).id();
    deleteRecursively(board.resolve("data/requirements/" + reqId));
    assertTrue(disc.startPrompt(board, lastId).contains("需求已删除"));
  }

  private static void deleteRecursively(Path dir) throws IOException {
    if (!Files.exists(dir)) {
      return;
    }
    try (var walk = Files.walk(dir)) {
      for (Path p : walk.sorted(java.util.Comparator.reverseOrder()).toList()) {
        Files.deleteIfExists(p);
      }
    }
  }

  // ---- 附件 ----

  @Test
  public void attachmentEdges() throws IOException {
    assertNull(AttachmentRules.mimeOf(null));
    assertNull(AttachmentRules.mimeOf("png"));
    // 逐个非法字符
    for (String bad : new String[] {"a\u0001b.png", "a*.png", "a?.png", "a\".png", "a<.png", "a>.png", "a|.png", "a\\b.png"}) {
      String name = bad;
      Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(new AttachmentRules.NewAttachment(name,
          Base64.getEncoder().encodeToString("x".getBytes(StandardCharsets.UTF_8)), null))));
    }
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(new AttachmentRules.NewAttachment(null,
        Base64.getEncoder().encodeToString("x".getBytes(StandardCharsets.UTF_8)), null))));
    assertEquals(AttachmentRules.composeDescription(null, List.of("a.png")), AttachmentRules.referenceLine("a.png"));
    // 附件落盘：同名加序号路径（通过 create 组合）
    ItemRepo repo = repo();
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "附件", "描述", null, "h",
        List.of(new AttachmentRules.NewAttachment("dup.png", Base64.getEncoder().encodeToString("x".getBytes()), null)),
        false)).id;
    assertTrue(Files.exists(board.resolve("data/requirements/" + id + "/attachments/dup.png")));
  }

  // ---- 路径 ----

  @Test
  public void pathEdges() throws IOException {
    assertNull(BoardPaths.boardRootFrom(null));
    assertNull(BoardPaths.boardRootFromItemDir(Path.of("/"), 1));
    Path clean = Files.createTempDirectory("atb-clean-");
    assertEquals(BoardPaths.statusFileOfItemDir(clean), clean.resolve("status.json"));
    Path project = Files.createDirectories(tmp.resolve("ign"));
    assertEquals(BoardPaths.ensureRuntimeIgnore(project), true);
    assertEquals(BoardPaths.ensureRuntimeIgnore(project), false);
    Path emptyGi = Files.createDirectories(tmp.resolve("ign2"));
    Files.writeString(emptyGi.resolve(".gitignore"), "");
    assertEquals(BoardPaths.ensureRuntimeIgnore(emptyGi), true);
  }

// ---- 终批补漏（Docs/DecisionsDoc/TestingEvidence/Discussions/ItemRepo/BoardPaths/SearchRules/RefineStates/AttachmentRules）----

@Test
public void docsFinalEdges() throws IOException {
  Path dir = Files.createDirectories(tmp.resolve("d1"));
  // README 存在但缺节 → 写回拒绝
  Files.writeString(dir.resolve("README.md"), "# t\n\n正文\n");
  Tsupport.expectAtb(() -> Docs.writeDescriptionSection(dir, ItemType.REQUIREMENT, "x"));
  // syncDocTitles 遇不可读文档
  Files.writeString(dir.resolve("design.md"), "# 设计 — REQ-20260901-001 旧\n");
  Files.writeString(dir.resolve("test-cases.md"), "# 用例\n");
  Files.setPosixFilePermissions(dir.resolve("test-cases.md"), Set.of(PosixFilePermission.OWNER_WRITE));
  Docs.syncDocTitles(dir, "REQ-20260901-001", "旧", "新");
  assertTrue(Files.readString(dir.resolve("design.md")).contains("新"));
  Files.setPosixFilePermissions(dir.resolve("test-cases.md"),
      Set.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE));
}

@Test
public void decisionsDocRichRender() throws IOException {
  Path holdsDir = Files.createDirectories(board.resolve("runtime/holds"));
  Map<String, Object> sparse = Map.of("state", "weird", "itemId", "REQ-20260901-001");
  Map<String, Object> archived = Map.of("state", "resumed", "itemId", "REQ-20260901-001", "round", "2",
      "questions", List.of(Map.of("id", "q1", "text", "问", "answer", "答")),
      "events", List.of(Map.of("at", "2026-09-01T00:00:00Z", "kind", "resumed", "by", "", "note", "")));
  Map<String, Object> current = Map.of("itemId", "REQ-20260901-001", "questions", List.of());
  JsonUtil.writeAtomic(holdsDir.resolve("holds.json"), Map.of("version", 1,
      "items", Map.of("REQ-20260901-001", current),
      "archived", Map.of("REQ-20260901-001", List.of(sparse, archived))));
  assertTrue(HoldStore.renderDecisionsDoc(board, "REQ-20260901-001", null));
  assertTrue(Files.readString(holdsDir.resolve("decisions/REQ-20260901-001.md")).contains("历史轮次"));
}

@Test
public void evidenceFinalEdges() throws IOException {
  // coverage 目录存在但无证据文件 → partial
  String idA = req("证据A");
  Files.createDirectories(board.resolve("data/requirements/" + idA + "/coverage"));
  assertEquals(TestingEvidence.load(board, idA).status(), "partial");
  // 空证据的展示模型（empty=true）
  String idB = req("证据B");
  TestingEvidence.Evidence empty = TestingEvidence.load(board, idB);
  assertTrue(TestingEvidence.presentation(empty).empty());
  // manifest 有但红绿全量缺 → presentation 各 null 分支
  String idC = req("证据C");
  Path tests = Files.createDirectories(board.resolve("data/requirements/" + idC + "/tests"));
  JsonUtil.writeAtomic(tests.resolve("manifest.json"), Map.of("cases", Map.of("c1", "a.mjs"), "methods", List.of()));
  TestingEvidence.Evidence partial = TestingEvidence.load(board, idC);
  TestingEvidence.Presentation pp = TestingEvidence.presentation(partial);
  assertEquals(pp.rows().get(0).analysisStatus(), "未执行");
  assertNull(pp.totals());
  // fullResults 存在但 totals 非对象
  JsonUtil.writeAtomic(tests.resolve("analysis-red.json"), Map.of("phase", "valid-red", "results", "not-array"));
  JsonUtil.writeAtomic(tests.resolve("develop-results.json"), Map.of("phase", "verified",
      "results", List.of(Map.of("caseId", "c1", "status", "pass"))));
  JsonUtil.writeAtomic(tests.resolve("full-results.json"), Map.of("totals", "bad"));
  TestingEvidence.Presentation p2 = TestingEvidence.presentation(TestingEvidence.load(board, idC));
  assertNull(p2.totals());
  assertTrue(p2.analysisRed());
  // 全通过 + status 缺省 → unknown 分支
  JsonUtil.writeAtomic(tests.resolve("analysis-red.json"), Map.of("phase", "valid-red",
      "results", List.of(Map.of("caseId", "c1"))));
  JsonUtil.writeAtomic(tests.resolve("develop-results.json"), Map.of("phase", "verified",
      "results", List.of(Map.of("caseId", "c1", "status", "pass"))));
  JsonUtil.writeAtomic(tests.resolve("full-results.json"), Map.of("totals", Map.of("tests", 2, "pass", 2)));
  TestingEvidence.Presentation p3 = TestingEvidence.presentation(TestingEvidence.load(board, idC));
  assertTrue(p3.developVerified());
  assertEquals(p3.totals().unrun(), 0);
  assertEquals(p3.rows().get(0).analysisStatus(), "unknown");
}

@Test
public void discussionsFinalEdges() throws Exception {
  Discussions disc = new Discussions(clock);
  Tsupport.expectAtb(() -> disc.get(board, "DISC-20260901-999"));
  String reqId = req("讨论终");
  // 已存在 Bug 绑定拒绝
  ItemRepo repo = repo();
  String bugId = repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "b", "", null, "h", List.of(), false)).id;
  Tsupport.expectAtb(() -> disc.create(board, bugId));
  // 计数器损坏（readTree null）→ 自举；同日第二单不重置
  Files.writeString(board.resolve("runtime/discussions/settings.json"), "{bad");
  Discussions.DiscussionMeta m1 = disc.create(board, reqId);
  Discussions.DiscussionMeta m2 = disc.create(board, reqId);
  assertEquals(m2.id(), "DISC-20260901-002");
  // 清单：id 与目录不符跳过；createdAt 缺失参与排序
  Path ghost = Files.createDirectories(board.resolve("runtime/discussions/DISC-20260901-003"));
  JsonUtil.writeAtomic(ghost.resolve("discussion.json"), Map.of("id", "OTHER", "reqId", reqId));
  Path noDate = Files.createDirectories(board.resolve("runtime/discussions/DISC-20260901-004"));
  JsonUtil.writeAtomic(noDate.resolve("discussion.json"), Map.of("id", "DISC-20260901-004", "reqId", reqId));
  assertEquals(disc.list(board).size(), 3);
  assertNull(disc.discussionFull(board, reqId + "X"));
  // 发布标记绑定不符 / 纪要在但草稿缺 / 草稿非对象 / changes 非法条目 / 原文多次
  Path rd = board.resolve("runtime/discussions/" + m1.id() + "/rounds/1");
  JsonUtil.writeAtomic(rd.resolve("PUBLISH.json"), Map.of("discussionId", "DISC-99999999-999", "reqId", reqId, "round", 1));
  assertEquals(disc.readOutcome(board, m1.id()).state(), "error");
  JsonUtil.writeAtomic(rd.resolve("PUBLISH.json"), Map.of("discussionId", m1.id(), "reqId", reqId, "round", 1));
  Files.writeString(rd.resolve("minutes.md"), "m");
  assertEquals(disc.readOutcome(board, m1.id()).state(), "error");
  JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), List.of(1, 2));
  assertEquals(disc.readOutcome(board, m1.id()).state(), "error");
  JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", m1.id(), "reqId", reqId, "round", 1,
      "changes", List.of(Map.of("id", "c1"), Map.of("id", "", "before", "a", "after", "b"))));
  assertEquals(disc.readOutcome(board, m1.id()).state(), "error");
  String readme = Files.readString(board.resolve("data/requirements/" + reqId + "/README.md"));
  String baseline = java.util.HexFormat.of().formatHex(
      java.security.MessageDigest.getInstance("SHA-256").digest(readme.getBytes(StandardCharsets.UTF_8)));
  String dup = "占位\n占位";
  repo.edit(board, reqId, null, dup, "h");
  String readme2 = Files.readString(board.resolve("data/requirements/" + reqId + "/README.md"));
  String baseline2 = java.util.HexFormat.of().formatHex(
      java.security.MessageDigest.getInstance("SHA-256").digest(readme2.getBytes(StandardCharsets.UTF_8)));
  JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", m1.id(), "reqId", reqId, "round", 1,
      "baseline", baseline2, "changes", List.of(Map.of("id", "c1", "before", "占位", "after", "唯一"))));
  assertEquals(disc.readOutcome(board, m1.id()).state(), "published");
  Tsupport.expectAtb(() -> disc.applyDraft(board, m1.id(), List.of("not-in-draft"), "h"));
  AtbException multi = Tsupport.expectAtb(() -> disc.applyDraft(board, m1.id(), List.of("c1"), "h"));
  assertTrue(multi.getMessage().contains("出现多次"));
  Tsupport.expectAtb(() -> disc.applyDraft(board, m1.id(), null, "h"));
  // README 缺失 → 应用拒绝
  Path m3Dir = board.resolve("runtime/discussions/" + m2.id() + "/rounds/1");
  JsonUtil.writeAtomic(m3Dir.resolve("PUBLISH.json"), Map.of("discussionId", m2.id(), "reqId", reqId, "round", 1));
  Files.writeString(m3Dir.resolve("minutes.md"), "m");
  deleteRecursively(board.resolve("data/requirements/" + reqId));
  JsonUtil.writeAtomic(m3Dir.resolve("readme-draft.json"), Map.of("discussionId", m2.id(), "reqId", reqId, "round", 1,
      "changes", List.of()));
  assertEquals(disc.readOutcome(board, m2.id()).state(), "published");
  AtbException noReadme = Tsupport.expectAtb(() -> disc.applyDraft(board, m2.id(), List.of("c1"), "h"));
  assertTrue(noReadme.getMessage().contains("缺少 README") || noReadme.getMessage().contains("changes 为空"));
}

@Test
public void itemRepoFinalEdges() throws IOException {
  ItemRepo repo = repo();
  // 排序：createdAt 缺失 + id 缺失两件
  String a = req("排序A");
  String b = req("排序B");
  stripField(a, "createdAt");
  stripField(b, "id");
  assertEquals(repo.listItems(board).size(), 2);
  // getDetail 需求含 done 子 Bug
  String host = req("宿主终");
  String bugId = repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "子终", "", null, "h", List.of(), false)).id;
  Path nested = board.resolve("data/requirements/" + host + "/bugs/" + bugId);
  Files.createDirectories(nested);
  StatusStore.write(nested, StatusStore.read(board.resolve("data/bugs/" + bugId)));
  deleteRecursively(board.resolve("data/bugs/" + bugId));
  repo.setStatus(board, bugId, "accepted", "h", null, false);
  ItemStatus doneBug = StatusStore.read(nested);
  doneBug.status = "done";
  StatusStore.write(nested, doneBug);
  assertEquals(repo.getDetail(board, host).openBugCount(), 0);
  assertEquals(repo.getDetail(board, host).bugCount(), 1);
  // 创建并接受 by=null
  String accepted = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "直达", "", null, null, List.of(), true)).id;
  assertEquals(StatusStore.read(board.resolve("data/requirements/" + accepted)).status, "accepted");
  // planned → in-progress（Agent 认领边，默认 note 空）
  repo.setStatus(board, accepted, "planned", "h", null, false);
  ItemStatus claimed = repo.setStatus(board, accepted, "in-progress", "worker", null, false).status();
  assertEquals(claimed.status, "in-progress");
}

private void stripField(String id, String field) throws IOException {
  Path itemDir = board.resolve("data/requirements/" + id);
  ItemStatus st = StatusStore.read(itemDir);
  Map<String, Object> raw = new java.util.LinkedHashMap<>(JsonUtil.MAPPER.convertValue(st, Map.class));
  raw.remove(field);
  JsonUtil.writeAtomic(BoardPaths.statusFileOfItemDir(itemDir), raw);
}

@Test
public void pathsAndSearchFinalEdges() throws IOException {
  // 仅 runtime 无 data 的板根也认定已初始化
  Path proj = Files.createDirectories(tmp.resolve("rt-only"));
  Files.createDirectories(proj.resolve("agent-team-board/runtime/status"));
  assertEquals(BoardPaths.boardRootFrom(proj).toString().endsWith("agent-team-board"), true);
  // .gitignore 已有内容（非空 base）
  Path proj2 = Files.createDirectories(tmp.resolve("gi"));
  Files.writeString(proj2.resolve(".gitignore"), "node_modules\n");
  assertEquals(BoardPaths.ensureRuntimeIgnore(proj2), true);
  assertTrue(Files.readString(proj2.resolve(".gitignore")).startsWith("node_modules"));
  // 截断提示文案
  List<ItemStatus> done = new ArrayList<>();
  for (int i = 0; i < 101; i++) {
    done.add(status("done", null));
  }
  assertTrue(SearchRules.applyLane(done, "done", "").notice().contains("最近 100"));
}

@Test
public void refineAndAttachmentFinalEdges() throws IOException {
  Files.createDirectories(board.resolve("runtime/refine"));
  // 条目缺 state 字段跳过 + 有效记录在其上叠加
  JsonUtil.writeAtomic(board.resolve("runtime/refine/states.json"), Map.of("version", 1, "items",
      Map.of("REQ-20260901-001", Map.of(), "REQ-20260901-002", Map.of("state", "unrefined"))));
  assertNull(RefineStates.stateOf(board, "REQ-20260901-001"));
  RefineStates.set(board, "REQ-20260901-003", "unrefined", false);
  assertEquals(RefineStates.stateOf(board, "REQ-20260901-003"), "unrefined");
  // 附件反斜杠名拒绝
  Tsupport.expectAtb(() -> AttachmentRules.requireSafeName("a\\b.png"));
}


@Test
public void coreFinalEdgesBatch2() throws Exception {
  // HoldStore：unansweredIds(null)
  assertEquals(HoldStore.unansweredIds(null).size(), 0);
  // DecisionsDoc：archived 非数组 / items 条目为字符串 / 事件缺 at / 三态答案
  Path holdsDir = Files.createDirectories(board.resolve("runtime/holds"));
  Map<String, Object> rich = Map.of("state", "holding", "round", "3", "runId", "run-9", "reason", "为何",
      "declaredAt", "2026-09-01T00:00:00Z", "declaredBy", "w",
      "questions", List.of(
          Map.of("id", "q1", "text", "t1", "answer", "已答"),
          Map.of("id", "q2", "text", "t2", "answer", "  "),
          Map.of("id", "q3", "text", "t3")),
      "events", List.of(Map.of("kind", "declared")));
  JsonUtil.writeAtomic(holdsDir.resolve("holds.json"), Map.of("version", 1,
      "items", Map.of("REQ-20260901-001", rich),
      "archived", Map.of("REQ-20260901-001", "not-array")));
  assertTrue(HoldStore.renderDecisionsDoc(board, "REQ-20260901-001", "标题"));
  JsonUtil.writeAtomic(holdsDir.resolve("holds.json"), Map.of("version", 1,
      "items", Map.of("REQ-20260901-001", "string-entry")));
  assertFalse(HoldStore.renderDecisionsDoc(board, "REQ-20260901-001", "标题"));
  // RefineStates：set 时文件缺失（node null 分支）
  Files.deleteIfExists(board.resolve("runtime/refine/states.json"));
  RefineStates.set(board, "REQ-20260901-001", "unrefined", false);
  // TestingEvidence：manifest 为数组 / tests 目录空壳 / 空结果集 / 空状态
  String idE = req("证据E");
  Path testsE = Files.createDirectories(board.resolve("data/requirements/" + idE + "/tests"));
  Files.writeString(testsE.resolve("manifest.json"), "[1,2]");
  assertEquals(TestingEvidence.load(board, idE).status(), "partial");
  String idF = req("证据F");
  Files.createDirectories(board.resolve("data/requirements/" + idF + "/tests"));
  assertEquals(TestingEvidence.load(board, idF).status(), "partial");
  String idG = req("证据G");
  Path testsG = Files.createDirectories(board.resolve("data/requirements/" + idG + "/tests"));
  JsonUtil.writeAtomic(testsG.resolve("manifest.json"), Map.of("cases", Map.of()));
  JsonUtil.writeAtomic(testsG.resolve("analysis-red.json"), Map.of("phase", "other", "results", List.of()));
  JsonUtil.writeAtomic(testsG.resolve("develop-results.json"), Map.of("phase", "verified", "results", List.of()));
  JsonUtil.writeAtomic(testsG.resolve("full-results.json"), Map.of("durationMs", 1));
  TestingEvidence.Presentation pg = TestingEvidence.presentation(TestingEvidence.load(board, idG));
  assertFalse(pg.developVerified());
  assertNull(pg.totals());
  JsonUtil.writeAtomic(testsG.resolve("analysis-red.json"), Map.of("phase", "valid-red",
      "results", List.of(Map.of("caseId", "c0", "status", ""))));
  assertEquals(TestingEvidence.presentation(TestingEvidence.load(board, idG)).rows().size(), 0);
  // ItemRepo：bugs 根下无状态目录 / 嵌套 Bug 损坏 / 需求子 Bug done 计数
  ItemRepo repo = repo();
  Files.createDirectories(board.resolve("data/bugs/BUG-20260901-050"));
  String host = req("宿主批二");
  Files.createDirectories(board.resolve("data/requirements/" + host + "/bugs/BUG-20260901-051"));
  assertTrue(repo.listItems(board).size() >= 1);
}

@Test
public void discussionsBatch2() throws Exception {
  Discussions disc = new Discussions(clock);
  String reqId = req("讨论批二");
  // settings 缺失（删除后 create → nextDiscId node null 分支）
  disc.create(board, reqId);
  Files.deleteIfExists(board.resolve("runtime/discussions/settings.json"));
  Discussions.DiscussionMeta m2 = disc.create(board, reqId);
  // 继续讨论两轮，指定轮归档 + 二次归档幂等
  disc.continueDiscussion(board, m2.id(), "h");
  disc.continueDiscussion(board, m2.id(), "h");
  Path rd1 = board.resolve("runtime/discussions/" + m2.id() + "/rounds/1");
  JsonUtil.writeAtomic(rd1.resolve("PUBLISH.json"), Map.of("discussionId", m2.id(), "reqId", reqId, "round", 1));
  Files.writeString(rd1.resolve("minutes.md"), "m");
  JsonUtil.writeAtomic(rd1.resolve("readme-draft.json"), Map.of("discussionId", m2.id(), "reqId", reqId,
      "round", 1, "changes", List.of()));
  assertEquals(disc.readOutcome(board, m2.id(), 1).state(), "published");
  Path rd2 = board.resolve("runtime/discussions/" + m2.id() + "/rounds/2");
  JsonUtil.writeAtomic(rd2.resolve("PUBLISH.json"), Map.of("discussionId", m2.id(), "reqId", reqId, "round", 2));
  Files.writeString(rd2.resolve("minutes.md"), "m");
  JsonUtil.writeAtomic(rd2.resolve("readme-draft.json"), Map.of("discussionId", m2.id(), "reqId", reqId,
      "round", 2, "changes", List.of()));
  assertEquals(disc.readOutcome(board, m2.id(), 2).state(), "published");
  disc.archiveRound(board, m2.id(), "h", 2); // 轮次查找 continue 分支
  disc.archiveRound(board, m2.id(), "h", 2); // 已归档幂等
  // 发布标记 reqId 不符 / 轮次不符；草稿 reqId 不符 / 轮次不符；changes 非对象与 before 空
  JsonUtil.writeAtomic(rd1.resolve("PUBLISH.json"), Map.of("discussionId", m2.id(), "reqId", "REQ-99999999-999", "round", 1));
  assertEquals(disc.readOutcome(board, m2.id(), 1).state(), "error");
  JsonUtil.writeAtomic(rd1.resolve("PUBLISH.json"), Map.of("discussionId", m2.id(), "reqId", reqId, "round", 9));
  assertEquals(disc.readOutcome(board, m2.id(), 1).state(), "error");
  JsonUtil.writeAtomic(rd1.resolve("PUBLISH.json"), Map.of("discussionId", m2.id(), "reqId", reqId, "round", 1));
  JsonUtil.writeAtomic(rd1.resolve("readme-draft.json"), Map.of("discussionId", m2.id(), "reqId", "REQ-99999999-999",
      "round", 1, "changes", List.of()));
  assertEquals(disc.readOutcome(board, m2.id(), 1).state(), "error");
  JsonUtil.writeAtomic(rd1.resolve("readme-draft.json"), Map.of("discussionId", m2.id(), "reqId", reqId,
      "round", 9, "changes", List.of()));
  assertEquals(disc.readOutcome(board, m2.id(), 1).state(), "error");
  JsonUtil.writeAtomic(rd1.resolve("readme-draft.json"), Map.of("discussionId", m2.id(), "reqId", reqId,
      "round", 1, "changes", List.of("string-entry")));
  assertEquals(disc.readOutcome(board, m2.id(), 1).state(), "error");
  JsonUtil.writeAtomic(rd1.resolve("readme-draft.json"), Map.of("discussionId", m2.id(), "reqId", reqId,
      "round", 1, "changes", List.of(Map.of("id", "c1", "before", "", "after", "x"))));
  assertEquals(disc.readOutcome(board, m2.id(), 1).state(), "error");
  // 未发布即应用（waiting）与发布后删除 README 应用（content null）
  Discussions.DiscussionMeta m3 = disc.create(board, reqId);
  Tsupport.expectAtb(() -> disc.applyDraft(board, m3.id(), List.of("c1"), "h"));
  Path rd3 = board.resolve("runtime/discussions/" + m3.id() + "/rounds/1");
  JsonUtil.writeAtomic(rd3.resolve("PUBLISH.json"), Map.of("discussionId", m3.id(), "reqId", reqId, "round", 1));
  Files.writeString(rd3.resolve("minutes.md"), "m");
  JsonUtil.writeAtomic(rd3.resolve("readme-draft.json"), Map.of("discussionId", m3.id(), "reqId", reqId,
      "round", 1, "baseline", "a".repeat(64),
      "changes", List.of(Map.of("id", "c1", "before", "x", "after", "y"))));
  assertEquals(disc.readOutcome(board, m3.id()).state(), "published");
  Files.delete(board.resolve("data/requirements/" + reqId + "/README.md"));
  AtbException noFile = Tsupport.expectAtb(() -> disc.applyDraft(board, m3.id(), List.of("c1"), "h"));
  assertTrue(noFile.getMessage().contains("缺少 README"));
  // discussionFull 命中路径（读到成果）
  assertNotNull(disc.discussionFull(board, reqId));
}


@Test
public void coreFinalEdgesBatch3() throws Exception {
  // DecisionsDoc：items 显式 null 条目
  Path holdsDir = board.resolve("runtime/holds");
  Files.createDirectories(holdsDir);
  Files.writeString(holdsDir.resolve("holds.json"),
      "{\"version\":1,\"items\":{\"REQ-20260901-001\":null},\"archived\":{}}");
  assertFalse(HoldStore.renderDecisionsDoc(board, "REQ-20260901-001", "t"));
  // RefineStates：states.json 为数组形态（items 非对象）
  Files.createDirectories(board.resolve("runtime/refine"));
  Files.writeString(board.resolve("runtime/refine/states.json"), "[1]");
  RefineStates.set(board, "REQ-20260901-002", "unrefined", false);
  // Discussions：after 空字段 + error 态应用
  Discussions disc = new Discussions(clock);
  String reqId = req("讨论批三");
  Discussions.DiscussionMeta m = disc.create(board, reqId);
  Path rd = board.resolve("runtime/discussions/" + m.id() + "/rounds/1");
  JsonUtil.writeAtomic(rd.resolve("PUBLISH.json"), Map.of("discussionId", m.id(), "reqId", reqId, "round", 1));
  Files.writeString(rd.resolve("minutes.md"), "m");
  JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", m.id(), "reqId", reqId,
      "round", 1, "changes", List.of(Map.of("id", "c1", "before", "x", "after", ""))));
  assertEquals(disc.readOutcome(board, m.id()).state(), "error");
  JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", m.id(), "reqId", reqId,
      "round", 1, "baseline", "b".repeat(64), "changes", List.of()));
  assertEquals(disc.readOutcome(board, m.id()).state(), "published");
  // ItemRepo：createdAt 同空并列（null→""），其一 id 为空参与并列比较
  ItemRepo repo = repo();
  String a = req("并列A");
  String b = req("并列B");
  stripField(a, "createdAt");
  stripField(b, "createdAt");
  stripField(b, "id");
  assertEquals(repo.listItems(board).size(), 3);
  // TestingEvidence：develop phase 非 verified 且结果全过
  String idH = req("证据H");
  Path testsH = Files.createDirectories(board.resolve("data/requirements/" + idH + "/tests"));
  JsonUtil.writeAtomic(testsH.resolve("manifest.json"), Map.of("cases", Map.of()));
  JsonUtil.writeAtomic(testsH.resolve("analysis-red.json"), Map.of("phase", "other"));
  JsonUtil.writeAtomic(testsH.resolve("develop-results.json"), Map.of("phase", "other",
      "results", List.of(Map.of("caseId", "c1", "status", "pass"))));
  JsonUtil.writeAtomic(testsH.resolve("full-results.json"), Map.of("durationMs", 1));
  assertFalse(TestingEvidence.presentation(TestingEvidence.load(board, idH)).developVerified());
}


@Test
public void coreFinalEdgesBatch4() throws Exception {
  ItemRepo repo = repo();
  // 认领边（accepted → in-progress）与存量边（pending-alignment → in-progress）：补齐 defaultNote 全链评估
  String id = req("认领边单");
  repo.setStatus(board, id, "accepted", "h", null, false);
  assertEquals(repo.setStatus(board, id, "in-progress", "worker", null, false).status().status, "in-progress");
  ItemStatus st = StatusStore.read(board.resolve("data/requirements/" + id));
  st.status = "pending-alignment";
  StatusStore.write(board.resolve("data/requirements/" + id), st);
  assertEquals(repo.setStatus(board, id, "in-progress", "w2", null, false).changed(), true); // 存量边放行
  // DecisionsDoc：items 未含该条目（get 为 null）
  Path holdsDir = Files.createDirectories(board.resolve("runtime/holds"));
  JsonUtil.writeAtomic(holdsDir.resolve("holds.json"), Map.of("version", 1, "items", Map.of()));
  assertFalse(HoldStore.renderDecisionsDoc(board, "REQ-20260901-001", "t"));
  // Discussions：error 态成果应用（reason 分支）
  Discussions disc = new Discussions(clock);
  String reqId = req("讨论批四");
  Discussions.DiscussionMeta m = disc.create(board, reqId);
  Path rd = board.resolve("runtime/discussions/" + m.id() + "/rounds/1");
  JsonUtil.writeAtomic(rd.resolve("PUBLISH.json"), Map.of("discussionId", m.id(), "reqId", reqId, "round", 1));
  assertEquals(disc.readOutcome(board, m.id()).state(), "error");
  AtbException err = Tsupport.expectAtb(() -> disc.applyDraft(board, m.id(), List.of("c1"), "h"));
  assertTrue(err.getMessage().contains("不能应用"));
  // TestingEvidence：status 空串 → unknown
  String idI = req("证据I");
  Path testsI = Files.createDirectories(board.resolve("data/requirements/" + idI + "/tests"));
  JsonUtil.writeAtomic(testsI.resolve("manifest.json"), Map.of("cases", Map.of("c1", "a.mjs")));
  JsonUtil.writeAtomic(testsI.resolve("analysis-red.json"), Map.of("phase", "valid-red",
      "results", List.of(Map.of("caseId", "c1", "status", ""))));
  JsonUtil.writeAtomic(testsI.resolve("develop-results.json"), Map.of("phase", "verified",
      "results", List.of(Map.of("caseId", "c1", "status", "pass"))));
  JsonUtil.writeAtomic(testsI.resolve("full-results.json"), Map.of("totals", Map.of()));
  TestingEvidence.Presentation pi = TestingEvidence.presentation(TestingEvidence.load(board, idI));
  assertEquals(pi.rows().get(0).analysisStatus(), "unknown");
  assertTrue(pi.developVerified());
  // verified 相但缺 results 数组（链上第三段为假）
  JsonUtil.writeAtomic(testsI.resolve("develop-results.json"), Map.of("phase", "verified"));
  assertFalse(TestingEvidence.presentation(TestingEvidence.load(board, idI)).developVerified());
  // verified 相 + results 非空非零 + 全通过（链直达 allPass）
  JsonUtil.writeAtomic(testsI.resolve("manifest.json"), Map.of("cases", Map.of("c9", "z.mjs")));
  JsonUtil.writeAtomic(testsI.resolve("develop-results.json"), Map.of("phase", "verified",
      "results", List.of(Map.of("caseId", "c9", "status", "pass"))));
  assertTrue(TestingEvidence.presentation(TestingEvidence.load(board, idI)).developVerified());
}
}
