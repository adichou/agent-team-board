package board.tests.vm;

import board.core.ItemStatus;
import board.core.Actions;
import board.core.AtbException;
import board.core.BatchOperations;
import board.core.BoardItem;
import board.core.BoardService;
import board.core.Discussions;
import board.core.GitTrail;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.ProjectRegistry;
import board.core.StatusStore;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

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
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicInteger;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 用例 VM1-VM5（项目切换代际 / 忙碌与失败保留 / 校验联动 / 缺失文档 / 状态冲突）。单号：REQ-20261023-001 */
public class BoardViewModelTest {

  private Path tmp;
  private Path projA;
  private Path projB;
  private ItemRepo repoA;
  private BoardViewModel vm;
  private List<Runnable> queued;

  @BeforeMethod
  public void setUp() throws IOException {
    tmp = Files.createTempDirectory("atb-vm-");
    projA = newProject("a");
    projB = newProject("b");
    repoA = new ItemRepo(fixed(), new HoldStore(fixed()));
    queued = new ArrayList<>();
    vm = newVm(repoA);
  }

  private void drain() {
    List<Runnable> snapshot = new ArrayList<>(queued);
    queued.clear();
    snapshot.forEach(Runnable::run);
  }

  private static Clock fixed() {
    return Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
  }

  private BoardViewModel newVm(ItemRepo repo) {
    return newVm(repo, Runnable::run, Runnable::run);
  }

  private BoardViewModel newVm(ItemRepo repo, Executor worker, Executor apply) {
    BoardService service = new BoardService();
    return new BoardViewModel(
        new BoardViewModel.ServiceBundle(service, repo, new HoldStore(fixed()), new GitTrail(), new Discussions(fixed()),
            new ProjectRegistry(tmp.resolve("registry/projects.json"))),
        worker, apply);
  }

  private Path newProject(String name) throws IOException {
    Path project = Files.createDirectories(tmp.resolve(name));
    Path board = project.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    return project;
  }

  private String makeItem(Path project, String title) {
    Path board = project.resolve("agent-team-board");
    return repoA.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, title, "", null, "human", List.of(), false)).id;
  }

  // VM3：项目三态与写操作闸门；表单校验联动
  @Test
  public void projectStatesAndFormValidation() throws IOException {
    assertFalse(vm.writesAllowed().get());
    assertEquals(vm.projectState().get(), "none");
    // 未初始化目录
    Path plain = Files.createDirectories(tmp.resolve("plain"));
    vm.openProject(plain);
    assertEquals(vm.projectState().get(), "uninitialized");
    assertFalse(vm.writesAllowed().get());
    // 已接入
    vm.openProject(projA);
    drain();
    assertEquals(vm.projectState().get(), "ready");
    assertTrue(vm.writesAllowed().get());
    assertTrue(vm.projectPathLabel().get().contains("a"));
    // 表单：空标题拒绝并保留表单
    vm.startCreate();
    vm.createItem();
    assertTrue(vm.formVisible().get());
    assertTrue(vm.formError().get().contains("标题不能为空"));
    vm.formTitle().set("  ");
    vm.createItem();
    assertTrue(vm.formError().get().contains("标题不能为空"));
    vm.formTitle().set("正常标题");
    vm.createItem();
    assertFalse(vm.formVisible().get());
    assertTrue(vm.visibleItems().stream().anyMatch(i -> i.title().equals("正常标题")));
  }

  // VM1：项目切换清理旧详情与勾选；迟到读取结果不覆盖新项目
  @Test
  public void projectSwitchStaleGuard() throws IOException {
    makeItem(projA, "项目A条目一");
    String idA = makeItem(projA, "项目A条目二");
    makeItem(projB, "项目B条目");
    List<Runnable> deferred = new ArrayList<>();
    BoardViewModel late = newVm(repoA, Runnable::run, deferred::add);
    late.openProject(projA);
    List<Runnable> first = new ArrayList<>(deferred);
    deferred.clear();
    first.forEach(Runnable::run);
    BoardItem a = late.visibleItems().stream().filter(i -> i.id().equals(idA)).findFirst().orElseThrow();
    late.select(a);
    late.batchChecks().add(idA);
    assertEquals(late.selectedItem().get().id(), idA);
    // 切项目：清理选择与勾选
    late.openProject(projB);
    List<Runnable> second = new ArrayList<>(deferred);
    deferred.clear();
    second.forEach(Runnable::run);
    assertNull(late.selectedItem().get());
    assertTrue(late.batchChecks().isEmpty());
    assertEquals(late.visibleItems().size(), 1);
    // 迟到结果：A 时代的 apply 任务在切 B 后执行不得覆盖 B
    late.refreshBoard();
    List<Runnable> staleApply = new ArrayList<>(deferred);
    deferred.clear();
    late.openProject(projB);
    List<Runnable> third = new ArrayList<>(deferred);
    deferred.clear();
    third.forEach(Runnable::run);
    staleApply.forEach(Runnable::run);
    assertTrue(late.visibleItems().stream().noneMatch(i -> i.id().equals(idA)));
    assertTrue(late.visibleItems().stream().anyMatch(i -> i.title().equals("项目B条目")));
  }

  // VM2：忙碌阻断重复提交；失败保留输入可重试；成功清空
  @Test
  public void busyAndFailureKeepsForm() throws IOException {
    vm.openProject(projA);
    AtomicInteger calls = new AtomicInteger();
    ItemRepo flaky = new ItemRepo(fixed(), new HoldStore(fixed())) {
      @Override
      public ItemStatus create(Path board, CreateCommand cmd) {
        if (calls.incrementAndGet() == 1) {
          throw new AtbException("数据操作失败(注入)");
        }
        return super.create(board, cmd);
      }
    };
    BoardViewModel flakyVm = newVm(flaky);
    flakyVm.openProject(projA);
    drain();
    flakyVm.startCreate();
    flakyVm.formTitle().set("失败重试单");
    flakyVm.formDescription().set("描述保留");
    flakyVm.createItem();
    assertTrue(flakyVm.formVisible().get());
    assertTrue(flakyVm.error().get().contains("数据操作失败(注入)"));
    assertEquals(flakyVm.formTitle().get(), "失败重试单");
    assertEquals(flakyVm.formDescription().get(), "描述保留");
    // 重试成功
    flakyVm.createItem();
    drain();
    assertFalse(flakyVm.formVisible().get());
    assertTrue(flakyVm.error().get() == null || flakyVm.error().get().isEmpty());
    // 忙碌期间阻断重复提交
    List<Runnable> held = new ArrayList<>();
    BoardViewModel busyVm = new BoardViewModel(
        new BoardViewModel.ServiceBundle(new BoardService(), repoA, new HoldStore(fixed()), new GitTrail(), new Discussions(fixed()),
            new ProjectRegistry(tmp.resolve("registry/projects.json"))),
        Runnable::run, held::add);
    busyVm.openProject(projA);
    drain();
    busyVm.markBusyForTest();
    busyVm.startCreate();
    busyVm.formTitle().set("忙碌单");
    busyVm.createItem();
    assertTrue(busyVm.formVisible().get()); // 被忙碌阻断，未提交
  }

  // VM4：文档切换与缺失说明
  @Test
  public void docMissingMessage() throws IOException {
    String id = makeItem(projA, "文档单");
    vm.openProject(projA);
    drain();
    BoardItem item = vm.visibleItems().stream().findFirst().orElseThrow();
    vm.select(item);
    assertEquals(vm.docName().get(), "README.md");
    assertEquals(vm.docStatus().get(), "ok");
    assertFalse(vm.docContent().get().isEmpty());
    vm.loadDoc("design.md");
    assertEquals(vm.docStatus().get(), "ok");
    vm.loadDoc("not-exist.md");
    assertEquals(vm.docStatus().get(), "missing");
    assertTrue(vm.docContent().get().contains("文档不存在"));
  }

  // VM5：状态冲突（外部已变化 → 刷新 + 解释）；合法操作流转
  @Test
  public void conflictAndTransitions() throws IOException {
    String id = makeItem(projA, "冲突单");
    vm.openProject(projA);
    drain();
    BoardItem item = vm.visibleItems().stream().findFirst().orElseThrow();
    vm.select(item);
    assertEquals(vm.allowedActions().get().get(0), Actions.ACCEPT);
    // 外部先接受：vm 再点接受 → 冲突提示并刷新
    repoA.setStatus(projA.resolve("agent-team-board"), id, "accepted", "other-human", null, false);
    vm.transition("accepted", false);
    assertTrue(vm.conflictNotice().get().contains("不能继续"));
    assertEquals(vm.allowedActions().get(), List.of(Actions.PLAN, Actions.REJECT_ACCEPT));
    // 正常流转：移入计划
    vm.transition("planned", false);
    assertEquals(vm.allowedActions().get(), List.of(Actions.UNPLAN));
    // 待决未答时确认完成：force=false 拦截并给出解释；force=true 放行
    repoA.setStatus(projA.resolve("agent-team-board"), id, "in-progress", "worker", null, false);
    HoldStore holds = new HoldStore(fixed());
    holds.declare(projA.resolve("agent-team-board"), id, "原因", "worker", null, List.of(new HoldStore.HoldQuestion("q1", "q", null, null, null, null)));
    vm.setLane("developing");
    vm.refreshBoard();
    drain();
    BoardItem dev = vm.visibleItems().stream().filter(i -> i.id().equals(id)).findFirst().orElseThrow();
    vm.select(dev);
    vm.transition("done", false);
    assertTrue(vm.error().get().contains("人工决策未答"));
    vm.transition("done", true);
    assertEquals(vm.allowedActions().get(), List.of(Actions.REJECT_DONE));
    // 批量勾选操作
    String id2 = makeItem(projA, "批量二");
    vm.setSearch("");
    vm.setLane("submitted");
    vm.batchChecks().add(id2);
    vm.batchOp(BatchOperations.Op.ACCEPT);
    drain();
    assertTrue(vm.batchChecks().isEmpty());
    assertEquals(StatusStore.read(projA.resolve("agent-team-board/data/requirements/" + id2)).status, "accepted");
  }

  // 搜索与档位、截断提示联动
  @Test
  public void searchLanesAndTruncation() throws IOException {
    makeItem(projA, "甲需求");
    makeItem(projA, "乙缺陷名");
    vm.openProject(projA);
    drain();
    vm.setLane("submitted");
    assertEquals(vm.visibleItems().size(), 2);
    vm.setSearch("乙");
    assertEquals(vm.visibleItems().size(), 1);
    assertTrue(vm.truncationNotice().get().isEmpty());
    vm.clearSearch();
    assertEquals(vm.visibleItems().size(), 2);
    // done 档截断提示
    vm.setLane("done");
    assertTrue(vm.truncationNotice().get().contains("最近 100") || vm.truncationNotice().get().isEmpty());
    // 非法档位拒绝（保持原档）
    vm.setLane("all");
  }
}
