package board.tests.vm;

import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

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
import board.core.RefineStates;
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

/** 需求模块差异补齐视图模型（V8-V11）。单号：REQ-20261023-003 第 3 批 */
public class BoardViewModelGapTest {

  private Path tmp;
  private Path proj;
  private Path projB;
  private ItemRepo repo;
  private BoardViewModel vm;
  private List<Runnable> queued;

  @BeforeMethod
  public void setUp() throws IOException {
    tmp = Files.createTempDirectory("atb-vmgap-");
    proj = newProject("proj");
    projB = newProject("projB");
    repo = new ItemRepo(fixed(), new HoldStore(fixed()));
    queued = new ArrayList<>();
    vm = newVm(Runnable::run, Runnable::run);
  }

  private static Clock fixed() {
    return Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
  }

  private BoardViewModel newVm(java.util.concurrent.Executor worker, java.util.concurrent.Executor apply) {
    return new BoardViewModel(new BoardViewModel.ServiceBundle(new BoardService(), repo,
        new HoldStore(fixed()), new GitTrail(), new Discussions(fixed()),
        new ProjectRegistry(tmp.resolve("registry/projects.json"))), worker, apply);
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

  private Path board() {
    return proj.resolve("agent-team-board");
  }

  private String makeItem(String title) {
    return repo.create(board(), new ItemRepo.CreateCommand(ItemType.REQUIREMENT, title, "", null, "human",
        List.of(), false)).id;
  }

  // V8：文档搜索联动（worker 搜索 / 反馈条计数 / 清空与切档）
  @Test
  public void docsSearchAndFeedback() throws IOException {
    String id1 = makeItem("甲需求");
    Path dir = board().resolve("data/requirements").resolve(id1);
    Files.writeString(dir.resolve("README.md"), "# t\n\n## 描述\n\n网关部署流程\n");
    String id2 = makeItem("乙需求");
    repo.setStatus(board(), id2, "accepted", "human", null, false);
    vm.openProject(proj);
    vm.setLane("submitted");
    // 文档内容命中（条目 id/title 不含关键词）：docs 命中 + 0 条目命中切档提示
    vm.setSearch("网关");
    assertEquals(vm.docsHits().size(), 1);
    assertEquals(vm.docsHits().get(0).id(), id1);
    assertEquals(vm.docsHits().get(0).name(), "README.md");
    assertFalse(vm.docsTruncated().get());
    assertTrue(vm.searchFeedback().get().contains("搜索命中条目 0 项（当前档可见 0 项）"));
    assertTrue(vm.searchFeedback().get().contains("切换状态筛选"));
    // 命中定位：点击选中条目并加载命中文档
    vm.openDocHit(vm.docsHits().get(0));
    assertEquals(vm.selectedItem().get().id(), id1);
    assertEquals(vm.docName().get(), "README.md");
    vm.select(null);
    // 条目命中但在其他档：当前档可见 0
    vm.setSearch("乙");
    assertTrue(vm.docsHits().isEmpty());
    assertTrue(vm.searchFeedback().get().contains("搜索命中条目 1 项（当前档可见 0 项）"));
    // 切到命中所在档：可见 1；同词重复设置不重复搜索（skip 分支）
    vm.setLane("accepted");
    assertTrue(vm.searchFeedback().get().contains("搜索命中条目 1 项（当前档可见 1 项）"));
    vm.setSearch("乙");
    // 清空：命中与反馈清空（重复清空不报错）
    vm.clearSearch();
    assertTrue(vm.docsHits().isEmpty());
    assertTrue(vm.searchFeedback().get().isEmpty());
    vm.clearSearch();
  }

  // V8：关键词变化后迟到的旧结果丢弃；命中定位 null / 条目已删防御
  @Test
  public void docsSearchQueryChangedGuard() throws IOException {
    String id = makeItem("守卫单");
    Files.writeString(board().resolve("data/requirements").resolve(id).resolve("README.md"),
        "# t\n\n## 描述\n\n旧词内容\n");
    List<Runnable> deferred = new ArrayList<>();
    BoardViewModel late = newVm(Runnable::run, deferred::add);
    late.openProject(proj);
    deferred.forEach(Runnable::run);
    deferred.clear();
    late.setSearch("旧词");
    late.setSearch("新词"); // 旧词的 apply 尚未执行 → 关键词已变
    deferred.forEach(Runnable::run);
    assertTrue(late.docsHits().isEmpty()); // 旧词结果不落地
    // openDocHit 防御：null 与已删条目
    late.openDocHit(null);
    late.openDocHit(new board.core.DocSearch.DocHit("REQ-20990101-999", "README.md", 1, "x"));
    assertNull(late.selectedItem().get());
  }

  // V8：切项目清空命中；迟到搜索结果不写入新项目
  @Test
  public void docsSearchStaleGuard() throws IOException {
    String id = makeItem("项目A单");
    Files.writeString(board().resolve("data/requirements").resolve(id).resolve("README.md"),
        "# t\n\n## 描述\n\n项目A 关键词\n");
    List<Runnable> deferred = new ArrayList<>();
    BoardViewModel late = newVm(Runnable::run, deferred::add);
    late.openProject(proj);
    deferred.forEach(Runnable::run);
    deferred.clear();
    late.setSearch("项目A");
    assertTrue(late.docsHits().isEmpty()); // apply 被挂起，命中尚未落地
    late.openProject(projB);
    deferred.forEach(Runnable::run); // 迟到 apply：代际不符，不得写入新项目
    assertTrue(late.docsHits().isEmpty());
    assertTrue(late.searchFeedback().get().isEmpty());
  }

  // V8：文档内容未命中时反馈为条目命中计数（docs 部分为空）；未初始化项目不搜索
  @Test
  public void docsSearchNoDocHit() throws IOException {
    makeItem("标题单");
    vm.openProject(proj);
    vm.setSearch("标题");
    assertTrue(vm.docsHits().isEmpty());
    assertTrue(vm.searchFeedback().get().contains("搜索命中条目 1 项"));
    // 未初始化项目：boardRoot 为空 → 只清空不发起搜索
    Path plain = Files.createDirectories(tmp.resolve("plain"));
    vm.openProject(plain);
    vm.setSearch("标题");
    assertTrue(vm.docsHits().isEmpty());
  }

  // V9：全选/全不选（当前档 operable 全集；planned 排除已认领；busy 忽略）
  @Test
  public void selectAllAndNone() throws IOException {
    String a = makeItem("待接受一");
    String b = makeItem("待接受二");
    String c = makeItem("待接受三");
    repo.setStatus(board(), c, "accepted", "human", null, false);
    repo.setStatus(board(), c, "planned", "human", null, false);
    // CLI 认领写 owner（桌面读取 status.json 现状；已认领单不可移出计划）
    Path cDir = board().resolve("data/requirements").resolve(c);
    board.core.ItemStatus cSt = StatusStore.read(cDir);
    cSt.owner = "worker-x";
    StatusStore.write(cDir, cSt);
    vm.openProject(proj);
    vm.setLane("submitted");
    vm.selectAllChecks();
    assertEquals(vm.batchChecks().size(), 2);
    assertTrue(vm.batchChecks().contains(a));
    assertTrue(vm.batchChecks().contains(b));
    vm.deselectChecks();
    assertTrue(vm.batchChecks().isEmpty());
    // planned 档：仅无 owner 项可勾选（c 已被 worker-x 认领 → 不可移出计划）
    vm.setLane("planned");
    vm.selectAllChecks();
    assertTrue(vm.batchChecks().isEmpty());
    // busy 期间忽略
    vm.setLane("submitted");
    vm.markBusyForTest();
    vm.selectAllChecks();
    assertTrue(vm.batchChecks().isEmpty());
    vm.deselectChecks();
  }

  // V10：相邻条目导航（同状态冻结快照 / 边界 / 删除剔除 / 位置文案）
  @Test
  public void neighborNavigation() throws IOException {
    String a = makeItem("导航一");
    String b = makeItem("导航二");
    String c = makeItem("导航三");
    String d = makeItem("导航四");
    repo.setStatus(board(), d, "accepted", "human", null, false);
    vm.openProject(proj);
    BoardItem first = vm.visibleItems().stream().filter(i -> i.id().equals(a)).findFirst().orElseThrow();
    vm.select(first);
    assertEquals(vm.navPos(), "1 / 3"); // 同状态（submitted）三条，accepted 的 d 不在范围
    assertTrue(vm.navNext());
    assertEquals(vm.selectedItem().get().id(), b);
    assertTrue(vm.navNext());
    assertEquals(vm.selectedItem().get().id(), c);
    assertFalse(vm.navNext()); // 边界停止
    assertTrue(vm.navPrev());
    assertEquals(vm.selectedItem().get().id(), b);
    assertTrue(vm.navPrev());
    assertEquals(vm.selectedItem().get().id(), a);
    assertFalse(vm.navPrev()); // 边界停止
    // 删除一条后刷新：快照剔除已删单号，位置重算
    repo.delete(board(), b, "human");
    vm.refreshBoard();
    BoardItem cur = vm.visibleItems().stream().filter(i -> i.id().equals(a)).findFirst().orElseThrow();
    vm.select(cur);
    assertEquals(vm.navPos(), "1 / 2");
    assertTrue(vm.navNext());
    assertEquals(vm.selectedItem().get().id(), c);
    // 未选中时导航不可用
    vm.select(null);
    assertFalse(vm.navNext());
    assertFalse(vm.navPrev());
    assertEquals(vm.navPos(), "");
    // 选中条目不在冻结快照内（快照失配）：导航与位置均不可用
    vm.select(cur);
    vm.setNavScopeForTest(List.of("REQ-20990101-999"));
    assertFalse(vm.navNext());
    assertFalse(vm.navPrev());
    assertEquals(vm.navPos(), "");
  }

  // V11：批量驳回待接受（accepted → submitted 逐项；文案口径）
  @Test
  public void batchRejectToSubmitted() throws IOException {
    String a = makeItem("驳回一");
    String b = makeItem("驳回二");
    repo.setStatus(board(), a, "accepted", "human", null, false);
    repo.setStatus(board(), b, "accepted", "human", null, false);
    vm.openProject(proj);
    vm.setLane("accepted");
    assertTrue(vm.batchOpsForLane().contains("驳回待接受"));
    vm.selectAllChecks();
    assertEquals(vm.batchChecks().size(), 2);
    vm.batchOp(BatchOperations.Op.REJECT_ACCEPT);
    assertEquals(StatusStore.read(board().resolve("data/requirements/" + a)).status, "submitted");
    assertEquals(StatusStore.read(board().resolve("data/requirements/" + b)).status, "submitted");
    assertTrue(vm.batchChecks().isEmpty());
    assertTrue(vm.batchReport().get().contains("成功 2"));
    // 完善中单被服务端拦截 → 计入失败清单（逐项反馈不谎报）
    String cc = makeItem("驳回三");
    repo.setStatus(board(), cc, "accepted", "human", null, false);
    RefineStates.set(board(), cc, "refining", false);
    vm.refreshBoard();
    vm.setLane("accepted");
    vm.selectAllChecks();
    vm.batchOp(BatchOperations.Op.REJECT_ACCEPT);
    assertEquals(StatusStore.read(board().resolve("data/requirements/" + cc)).status, "accepted");
    assertTrue(vm.batchReport().get().contains("失败 1"));
    assertTrue(vm.batchReport().get().contains(cc));
  }
}
