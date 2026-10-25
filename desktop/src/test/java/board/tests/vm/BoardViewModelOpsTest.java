package board.tests.vm;

import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertTrue;

import board.core.Actions;
import board.core.AtbException;
import board.core.BatchOperations;
import board.core.BoardItem;
import board.core.BoardService;
import board.core.Discussions;
import board.core.GitTrail;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ItemStatus;
import board.core.JsonUtil;
import board.core.ItemType;
import board.core.ProjectRegistry;
import board.core.StatusStore;
import board.vm.BoardViewModel;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 视图模型操作面覆盖（删除/编辑/待决/批量/提示词/闸门分支）。单号：REQ-20261023-001 */
public class BoardViewModelOpsTest {

  private Path tmp;
  private Path proj;
  private BoardViewModel vm;

  @BeforeMethod
  public void setUp() throws IOException {
    tmp = Files.createTempDirectory("atb-vmops-");
    proj = newProject("proj");
    vm = newVm();
  }

  private static Clock fixed() {
    return Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
  }

  private BoardViewModel newVm() {
    return new BoardViewModel(bundle(new ItemRepo(fixed(), new HoldStore(fixed()))), Runnable::run, Runnable::run);
  }

  private BoardViewModel.ServiceBundle bundle(ItemRepo repo) {
    return new BoardViewModel.ServiceBundle(new BoardService(), repo, new HoldStore(fixed()), new GitTrail(),
        new Discussions(fixed()), new ProjectRegistry(tmp.resolve("registry/projects.json")));
  }

  private Path newProject(String name) throws IOException {
    Path project = Files.createDirectories(tmp.resolve(name));
    Path board = project.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"),
        Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    return project;
  }

  private String makeItem(String title) {
    Path board = proj.resolve("agent-team-board");
    return new ItemRepo(fixed(), new HoldStore(fixed())).create(board,
        new ItemRepo.CreateCommand(ItemType.REQUIREMENT, title, "", null, "human", List.of(), false)).id;
  }

  private BoardItem first() {
    return vm.visibleItems().stream().findFirst().orElseThrow();
  }

  @Test
  public void projectNoneAndUninit() throws IOException {
    vm.openProject(null);
    assertEquals(vm.projectState().get(), "none");
    vm.refreshBoard(); // 无项目：直接返回
    assertEquals(vm.projectState().get(), "none");
    Path plain = Files.createDirectories(tmp.resolve("plain"));
    vm.openProject(plain);
    assertEquals(vm.projectState().get(), "uninitialized");
    assertFalse(vm.writesAllowed().get());
  }

  @Test
  public void createEditDeleteFlows() {
    String id = makeItem("操作单");
    vm.openProject(proj);
    // 编辑：成功与失败（非 submitted）
    vm.select(first());
    vm.editItem("新标题", "新描述");
    assertEquals(vm.visibleItems().stream().findFirst().orElseThrow().title(), "新标题");
    vm.transition("accepted", false);
    vm.editItem("x", "y");
    assertTrue(vm.error().get().contains("不能编辑"));
    // 忙碌时编辑直接返回
    vm.markBusyForTest();
    vm.editItem("a", "b");
    vm.transition("accepted", false);
    // 删除：非待接受失败；待接受成功
    String id2 = makeItem("待删单");
    vm.refreshBoard();
    vm.setLane("submitted");
    BoardItem target = vm.visibleItems().stream().filter(i -> i.id().equals(id2)).findFirst().orElseThrow();
    vm.select(target);
    vm.deleteItem();
    assertEquals(vm.selectedItem().get(), null);
    // 无选择直接返回；忙碌删除（带选择，busy 守卫生效）
    vm.deleteItem();
    String id3 = makeItem("忙碌删单");
    vm.refreshBoard();
    vm.setLane("submitted");
    vm.select(vm.visibleItems().stream().filter(i -> i.id().equals(id3)).findFirst().orElseThrow());
    vm.markBusyForTest();
    vm.deleteItem();
    vm.select(null);
    vm.editItem("t", "d");
    vm.transition("accepted", false);
    vm.deleteItem();
    // 失败删除 / 失败作答（apply 即时执行：错误呈现路径）
    String idAcc = makeItem("失败删单");
    new ItemRepo(fixed(), new HoldStore(fixed())).setStatus(proj.resolve("agent-team-board"), idAcc,
        "accepted", "h", null, false);
    vm.refreshBoard();
    vm.setLane("accepted");
    vm.select(vm.visibleItems().stream().filter(i -> i.id().equals(idAcc)).findFirst().orElseThrow());
    vm.deleteItem();
    assertTrue(vm.error().get().contains("不能删除"));
    vm.answerHold(java.util.Map.of("q1", "a"));
    assertTrue(vm.error().get().contains("没有待人工决策"));
    assertTrue(id.startsWith("REQ"));
  }

  @Test
  public void createBusyAndUnready() {
    vm.openProject(proj);
    vm.startCreate();
    vm.formTitle().set("忙碌创建");
    vm.markBusyForTest();
    vm.createItem();
    assertTrue(vm.formVisible().get());
    // 未就绪项目（uninitialized）下创建直接返回
    BoardViewModel uninitVm = new BoardViewModel(bundle(new ItemRepo(fixed(), new HoldStore(fixed()))),
        Runnable::run, Runnable::run);
    try {
      uninitVm.openProject(Files.createDirectories(tmp.resolve("plain2")));
    } catch (IOException e) {
      throw new RuntimeException(e);
    }
    uninitVm.startCreate();
    uninitVm.formTitle().set("x");
    uninitVm.createItem();
    assertTrue(uninitVm.formVisible().get());
  }

  @Test
  public void holdFlows() {
    String id = makeItem("待决流");
    ItemRepo repo = new ItemRepo(fixed(), new HoldStore(fixed()));
    Path board = proj.resolve("agent-team-board");
    repo.setStatus(board, id, "accepted", "h", null, false);
    repo.setStatus(board, id, "planned", "h", null, false);
    repo.setStatus(board, id, "in-progress", "w", null, false);
    new HoldStore(fixed()).declare(board, id, "原因", "w", null,
        List.of(new HoldStore.HoldQuestion("q1", "问题", null, null, null, null)));
    vm.openProject(proj);
    vm.setLane("developing");
    vm.select(first());
    assertEquals(vm.holdQuestions(first()).size(), 1);
    vm.answerHold(Map.of("q1", "人工答复"));
    assertEquals(new HoldStore(fixed()).holdOf(board, id).questions.get(0).answer, "人工答复");
    // 复工：答完 → in-progress → planned
    vm.resumeHold();
    assertEquals(StatusStore.read(board.resolve("data/requirements/" + id)).status, "planned");
    // 无待决时作答（无选择 / 无记录路径）
    vm.resumeHold();
    assertTrue(vm.error().get().contains("没有活动"));
    vm.markBusyForTest();
    vm.answerHold(Map.of("q1", "x"));
    vm.resumeHold();
    vm.select(null);
    vm.answerHold(Map.of("q1", "x"));
    vm.resumeHold();
    assertEquals(vm.holdQuestions(null).size(), 0);
  }

  @Test
  public void batchReportPerItem() {
    makeItem("批量甲");
    makeItem("批量乙");
    vm.openProject(proj);
    vm.setLane("submitted");
    // 成功：逐项成功行 + 汇总
    vm.batchChecks().addAll(List.of("REQ-20260901-001", "REQ-20260901-002"));
    vm.batchOp(BatchOperations.Op.ACCEPT);
    String okReport = vm.batchReport().get();
    assertTrue(okReport.contains("成功 2 项"));
    assertTrue(okReport.contains("REQ-20260901-001"));
    assertTrue(okReport.contains("REQ-20260901-002"));
    // 部分失败：失败行带条目号与原因
    makeItem("批量丙");
    vm.refreshBoard();
    vm.setLane("submitted");
    vm.batchChecks().add("REQ-20260901-003");
    vm.batchChecks().add("REQ-20260901-001"); // 已 accepted，不在待接受档 → 失败
    vm.batchOp(BatchOperations.Op.ACCEPT);
    String partial = vm.batchReport().get();
    assertTrue(partial.contains("失败 1 项"));
    assertTrue(partial.contains("REQ-20260901-001"));
    assertFalse(partial.contains("REQ-20260901-003 ✗"));
  }

  @Test
  public void batchAndPrompts() {
    makeItem("批量一");
    makeItem("批量二");
    vm.openProject(proj);
    vm.setLane("submitted");
    // 空选择直接返回
    vm.batchOp(BatchOperations.Op.ACCEPT);
    vm.batchChecks().addAll(List.of("REQ-20260901-001", "REQ-20260901-002"));
    vm.batchOp(BatchOperations.Op.ACCEPT);
    assertTrue(vm.batchChecks().isEmpty());
    // 部分失败（非本档条目混入）
    makeItem("新待接受");
    vm.refreshBoard();
    vm.setLane("submitted");
    vm.batchChecks().add("REQ-20260901-003");
    vm.batchChecks().add("REQ-20260901-001"); // 已 accepted，不在待接受档
    vm.batchOp(BatchOperations.Op.ACCEPT);
    assertTrue(vm.error().get().contains("部分失败"));
    // 忙碌批量直接返回
    vm.markBusyForTest();
    vm.batchChecks().add("REQ-20260901-003");
    vm.batchOp(BatchOperations.Op.ACCEPT);
    assertTrue(vm.batchChecks().size() == 1);
    // 提示词与批量操作键
    assertTrue(vm.devPrompt().contains("AI 开发调度员"));
    assertTrue(vm.refinePrompt().contains("AI 分析调度员"));
    assertEquals(vm.batchOpsForLane().size(), 1); // 当前档 submitted → 接受
    vm.setLane("accepted");
    assertEquals(vm.batchOpsForLane().size(), 2);
    vm.setLane("planned");
    assertEquals(vm.batchOpsForLane().size(), 1);
  }

  @Test
  public void browseAndDocEdges() {
    makeItem("浏览单");
    vm.openProject(proj);
    vm.setSort("bogus");
    assertEquals(vm.sortKey().get(), "updated-desc");
    vm.select(first());
    vm.loadDoc("design.md");
    assertEquals(vm.docStatus().get(), "ok");
    vm.cancelCreate();
    vm.startCreate();
    vm.cancelCreate();
    assertFalse(vm.formVisible().get());
    // docsOf：无选择 / 无项目
    assertEquals(vm.docsOf(null).size(), 0);
    vm.openProject(null);
    assertEquals(vm.projectState().get(), "none");
  }

  @Test
  public void transitionGuards() {
    makeItem("守卫单");
    vm.openProject(proj);
    vm.select(first());
    vm.markBusyForTest();
    vm.transition("accepted", false); // 忙碌直接返回
    vm.transition("planned", false);
    vm.select(null);
    vm.transition("accepted", false); // 无选择直接返回
    // 成功路径错误分支：驳回接受
    vm.refreshBoard();
    BoardItem item = vm.visibleItems().stream().findFirst().orElseThrow();
    vm.select(item);
    vm.transition("submitted", false);
    assertEquals(vm.visibleItems().stream().findFirst().orElseThrow().status(), "submitted");
    assertTrue(Actions.allowed(vm.visibleItems().stream().findFirst().orElseThrow()).contains(Actions.ACCEPT));
  }


  @Test
  public void staleApplySkipsAndDeferred() throws IOException {
    Path projB = newProject("projB");
    makeItem("迟到基线");
    List<Runnable> deferred = new ArrayList<>();
    BoardViewModel.ServiceBundle failing = new BoardViewModel.ServiceBundle(
        new FailingBoardService(), new ItemRepo(fixed(), new HoldStore(fixed())),
        new HoldStore(fixed()), new GitTrail(), new Discussions(fixed()),
        new ProjectRegistry(tmp.resolve("registry/projects.json")));
    BoardViewModel late = new BoardViewModel(failing, Runnable::run, deferred::add);
    // 失败刷新：非陈旧路径（错误呈现）+ 陈旧路径（gen 跳过）
    late.openProject(proj);
    runAll(deferred);
    late.refreshBoard();
    runAll(deferred);
    assertTrue(late.error().get().contains("看板读取失败"));
    late.refreshBoard();
    late.openProject(projB);
    runAll(deferred);
    // 正常服务：逐操作陈旧 apply 覆盖
    BoardViewModel vm2 = new BoardViewModel(bundle(new ItemRepo(fixed(), new HoldStore(fixed()))),
        Runnable::run, deferred::add);
    vm2.openProject(proj);
    runAll(deferred);
    vm2.startCreate();
    vm2.formTitle().set("迟到单");
    coverStale(vm2, deferred, () -> vm2.createItem(), projB);
    coverStale(vm2, deferred, () -> vm2.transition("accepted", false), projB);
    coverStale(vm2, deferred, () -> vm2.transition("done", true), projB);
    coverStale(vm2, deferred, () -> vm2.deleteItem(), projB);
    coverStale(vm2, deferred, () -> vm2.editItem("改", "描述"), projB);
    coverStale(vm2, deferred,
        () -> vm2.batchChecks().add("REQ-20260901-001"),
        () -> vm2.batchOp(board.core.BatchOperations.Op.ACCEPT), projB);
    coverStale(vm2, deferred, () -> vm2.answerHold(java.util.Map.of("q1", "a")), projB);
    coverStale(vm2, deferred, () -> vm2.resumeHold(), projB);
    coverStale(vm2, deferred, vm2::refreshBoard, projB);
    // 成功路径的陈旧 apply：删除待接受条目 / 编辑待接受条目 / 待决作答与复工
    BoardViewModel okVm = new BoardViewModel(bundle(new ItemRepo(fixed(), new HoldStore(fixed()))),
        Runnable::run, deferred::add);
    makeItem("删除成功单");
    okVm.openProject(proj);
    runAll(deferred);
    okVm.setLane("submitted");
    BoardItem submittedItem = okVm.visibleItems().stream()
        .filter(i -> "submitted".equals(i.status())).findFirst().orElseThrow();
    okVm.select(submittedItem);
    coverStale(okVm, deferred, okVm::deleteItem, projB);
    String idHold = makeItem("待决成功单");
    ItemRepo holdRepo = new ItemRepo(fixed(), new HoldStore(fixed()));
    holdRepo.setStatus(proj.resolve("agent-team-board"), idHold, "accepted", "h", null, false);
    holdRepo.setStatus(proj.resolve("agent-team-board"), idHold, "planned", "h", null, false);
    holdRepo.setStatus(proj.resolve("agent-team-board"), idHold, "in-progress", "w", null, false);
    new HoldStore(fixed()).declare(proj.resolve("agent-team-board"), idHold, "原因", "w", null,
        List.of(new HoldStore.HoldQuestion("q1", "问题", null, null, null, null)));
    okVm.openProject(proj);
    runAll(deferred);
    okVm.setLane("developing");
    okVm.select(okVm.visibleItems().stream().filter(i -> i.id().equals(idHold)).findFirst().orElseThrow());
    coverStale(okVm, deferred, () -> okVm.answerHold(java.util.Map.of("q1", "答案")), projB);
    new HoldStore(fixed()).answer(proj.resolve("agent-team-board"), idHold, java.util.Map.of("q1", "答案2"), "h");
    okVm.openProject(proj);
    runAll(deferred);
    okVm.setLane("developing");
    okVm.select(okVm.visibleItems().stream().filter(i -> i.id().equals(idHold)).findFirst().orElseThrow());
    coverStale(okVm, deferred, okVm::resumeHold, projB);
    makeItem("编辑成功单");
    okVm.openProject(proj);
    runAll(deferred);
    okVm.setLane("submitted");
    BoardItem editTarget = okVm.visibleItems().stream()
        .filter(i -> "submitted".equals(i.status())).findFirst().orElseThrow();
    okVm.select(editTarget);
    coverStale(okVm, deferred, () -> okVm.editItem("成功编辑", "描述"), projB);
    // 错误路径的陈旧 apply：删除/编辑/作答在 accepted 条目上失败
    BoardViewModel errVm = new BoardViewModel(bundle(new ItemRepo(fixed(), new HoldStore(fixed()))),
        Runnable::run, deferred::add);
    String idAcc = makeItem("错误路径单");
    new ItemRepo(fixed(), new HoldStore(fixed())).setStatus(proj.resolve("agent-team-board"), idAcc,
        "accepted", "h", null, false);
    errVm.openProject(proj);
    runAll(deferred);
    errVm.setLane("accepted");
    errVm.select(errVm.visibleItems().stream().filter(i -> i.id().equals(idAcc)).findFirst().orElseThrow());
    coverStale(errVm, deferred, errVm::deleteItem, projB);
    coverStale(errVm, deferred, () -> errVm.editItem("t", "d"), projB);
    coverStale(errVm, deferred, () -> errVm.answerHold(java.util.Map.of("q1", "a")), projB);
    // 创建失败路径的陈旧 apply（注入失败 repo）
    ItemRepo failingCreate = new ItemRepo(fixed(), new HoldStore(fixed())) {
      @Override
      public ItemStatus create(java.nio.file.Path b, CreateCommand cmd) {
        throw new AtbException("创建失败(注入)");
      }
    };
    BoardViewModel failVm = new BoardViewModel(bundle(failingCreate), Runnable::run, deferred::add);
    failVm.openProject(proj);
    runAll(deferred);
    failVm.startCreate();
    failVm.formTitle().set("失败单");
    deferred.clear();
    failVm.createItem();
    failVm.openProject(projB);
    runAll(deferred);
    assertEquals(vm2.projectState().get(), "ready");
  }

  private void coverStale(BoardViewModel vm, List<Runnable> deferred, Runnable op, Path other) {
    coverStale(vm, deferred, () -> {}, op, other);
  }

  private void coverStale(BoardViewModel vm, List<Runnable> deferred, Runnable setup, Runnable op, Path other) {
    deferred.clear();
    vm.openProject(proj);
    runAll(deferred);
    while (vm.visibleItems().isEmpty()) {
      makeItem("补充单");
      vm.refreshBoard();
      runAll(deferred);
    }
    if (vm.selectedItem().get() == null) {
      vm.select(vm.visibleItems().stream().findFirst().orElseThrow());
    }
    setup.run();
    deferred.clear();
    op.run();
    vm.openProject(other);
    runAll(deferred);
  }

  /** 看板读取失败注入服务。 */
  static final class FailingBoardService extends BoardService {
    @Override
    public BoardPayload loadBoard(java.nio.file.Path projectRoot) {
      throw new AtbException("读取失败(注入)");
    }
  }

  private void runAll(List<Runnable> deferred) {
    List<Runnable> snapshot = new ArrayList<>(deferred);
    deferred.clear();
    snapshot.forEach(Runnable::run);
  }

  @Test
  public void browseFinalEdges() throws IOException {
    // 提示词（无项目）
    BoardViewModel fresh = newVm();
    assertTrue(fresh.devPrompt().contains("AI 开发调度员"));
    assertTrue(fresh.refinePrompt().contains("AI 分析调度"));
    assertEquals(fresh.docsOf(null).size(), 0);
    assertEquals(fresh.holdQuestions(null).size(), 0);
    fresh.openProject(Files.createDirectories(tmp.resolve("plain3")));
    assertEquals(fresh.holdQuestions(null).size(), 0);
    fresh.loadDoc("README.md");
    // 就绪项目上的分支
    makeItem("浏览终");
    vm.openProject(proj);
    vm.setSort("id-asc");
    assertEquals(vm.sortKey().get(), "id-asc");
    vm.setSort("updated-desc");
    // 文档缺失的条目（删除 md 后选中）
    String id = vm.visibleItems().stream().findFirst().orElseThrow().id();
    try (var walk = Files.walk(proj.resolve("agent-team-board/data/requirements/" + id))) {
      for (Path f : walk.filter(x -> x.toString().endsWith(".md")).toList()) {
        Files.deleteIfExists(f);
      }
    }
    vm.refreshBoard();
    vm.select(vm.visibleItems().stream().findFirst().orElseThrow());
    assertEquals(vm.docStatus().get(), "missing");
    assertEquals(vm.holdQuestions(vm.visibleItems().stream().findFirst().orElseThrow()).size(), 0);
    // 选中条目外部消失 → 刷新清空选择
    try (var walk = Files.walk(proj.resolve("agent-team-board/data/requirements/" + id))) {
      for (Path f : walk.sorted(java.util.Comparator.reverseOrder()).toList()) {
        Files.deleteIfExists(f);
      }
    }
    java.nio.file.Files.deleteIfExists(proj.resolve("agent-team-board/runtime/status/" + id + ".json"));
    vm.refreshBoard();
    assertEquals(vm.selectedItem().get(), null);
  }

  @Test
  public void createBugTypeAndGuards() throws IOException {
    // Bug 类型创建
    vm.openProject(proj);
    vm.startCreate();
    vm.formType().set("bug");
    vm.formTitle().set("桌面Bug");
    vm.createItem();
    assertTrue(vm.visibleItems().stream().anyMatch(i -> i.type().equals("bug")));
    // 未初始化项目上的各操作 guard（boardRoot null）
    BoardViewModel uninit = newVm();
    uninit.openProject(Files.createDirectories(tmp.resolve("plain4")));
    uninit.startCreate();
    uninit.formTitle().set("x");
    uninit.createItem();
    uninit.transition("accepted", false);
    uninit.deleteItem();
    uninit.editItem("t", "d");
    uninit.batchChecks().add("REQ-20260901-001");
    uninit.batchOp(board.core.BatchOperations.Op.ACCEPT);
    uninit.answerHold(java.util.Map.of("q1", "a"));
    uninit.resumeHold();
    assertTrue(uninit.formVisible().get());
  }

  @Test
  public void selectionAndApplyItemsEdges() {
    makeItem("选中边");
    vm.openProject(proj);
    vm.select(vm.visibleItems().stream().findFirst().orElseThrow());
    vm.refreshBoard(); // 选中保持 → allowedActions 更新路径
    assertNotNull(vm.selectedItem().get());
    vm.loadDoc("design.md");
    assertEquals(vm.docStatus().get(), "ok");
  }
}
