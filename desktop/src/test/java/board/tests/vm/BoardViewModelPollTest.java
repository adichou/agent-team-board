package board.tests.vm;

import board.core.BoardService;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ProjectRegistry;
import board.vm.BoardViewModel;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 B1（轮询静默刷新：成功保持选择 / 失败保留旧数据 / 代际守卫 / 无项目忽略）。单号：REQ-20261023-003 */
public class BoardViewModelPollTest {

  private Path tmp;
  private Path projA;
  private Path projB;
  private final Clock fixed = Clock.fixed(Instant.parse("2026-10-24T08:00:00Z"), ZoneOffset.UTC);

  /** 注入的按需失败看板服务（轮询失败/恢复分支）。 */
  private static final class FlakyBoardService extends BoardService {
    boolean fail;

    @Override
    public BoardPayload loadBoard(Path projectRoot) {
      if (fail) {
        throw new IllegalStateException("注入的读取失败");
      }
      return super.loadBoard(projectRoot);
    }
  }

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-poll-");
    projA = newProject("a");
    projB = newProject("b");
  }

  private Path newProject(String name) throws IOException {
    Path project = Files.createDirectories(tmp.resolve(name));
    Path board = project.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    return project;
  }

  private BoardViewModel newVm(BoardService service, Executor worker, Executor apply) {
    return new BoardViewModel(
        new BoardViewModel.ServiceBundle(service, new ItemRepo(fixed, new HoldStore(fixed)),
            new HoldStore(fixed), new board.core.GitTrail(), new board.core.Discussions(fixed),
            new ProjectRegistry(tmp.resolve("registry-" + System.nanoTime() + ".json"))),
        worker, apply);
  }

  private void writeItem(Path project, String id, String title) throws Exception {
    Path dir = project.resolve("agent-team-board/data/requirements").resolve(id);
    Files.createDirectories(dir);
    Files.writeString(dir.resolve("README.md"), "# " + title + "\n\n- 创建：2026-10-24T08:00:00Z\n");
    Files.writeString(project.resolve("agent-team-board/runtime/status").resolve(id + ".json"),
        "{\"id\":\"" + id + "\",\"type\":\"requirement\",\"status\":\"submitted\","
            + "\"title\":\"" + title + "\",\"createdAt\":\"2026-10-20T08:00:00Z\","
            + "\"updatedAt\":\"2026-10-20T08:00:00Z\"}");
  }

  // 成功静默应用：busy 不置位、外部改动可见、选择/档位保持；pollOk 置位
  @Test
  public void pollAppliesSilently() throws Exception {
    BoardViewModel vm = newVm(new BoardService(), Runnable::run, Runnable::run);
    vm.openProject(projA);
    writeItem(projA, "REQ-20261024-001", "第一条");
    vm.refreshBoard();
    assertFalse(vm.busy().get());
    assertEquals(vm.visibleItems().size(), 1);
    vm.select(vm.visibleItems().get(0));

    // CLI/浏览器侧改动 → 轮询后可见，选择保持
    writeItem(projA, "REQ-20261024-002", "第二条");
    vm.pollRefresh();
    assertFalse(vm.busy().get());
    assertEquals(vm.visibleItems().size(), 2);
    assertEquals(vm.selectedItem().get().id(), "REQ-20261024-001");
    assertTrue(vm.pollOk().get());
    assertEquals(vm.staleNotice().get(), "");
  }

  // 失败：保留旧数据 + staleNotice + pollOk=false；恢复成功后清除
  @Test
  public void pollFailureKeepsStaleData() throws Exception {
    FlakyBoardService service = new FlakyBoardService();
    BoardViewModel vm = newVm(service, Runnable::run, Runnable::run);
    vm.openProject(projA);
    writeItem(projA, "REQ-20261024-001", "第一条");
    vm.refreshBoard();
    assertEquals(vm.visibleItems().size(), 1);

    service.fail = true;
    vm.pollRefresh();
    assertFalse(vm.busy().get());
    assertFalse(vm.pollOk().get());
    assertTrue(vm.staleNotice().get().contains("刷新失败"));
    assertEquals(vm.visibleItems().size(), 1); // 旧数据保留

    service.fail = false;
    vm.pollRefresh();
    assertTrue(vm.pollOk().get());
    assertEquals(vm.staleNotice().get(), "");
  }

  // 代际守卫：切换项目后迟到的轮询结果丢弃
  @Test
  public void pollGenerationGuard() throws Exception {
    List<Runnable> deferred = new ArrayList<>();
    BoardViewModel vm = newVm(new BoardService(), deferred::add, Runnable::run);
    writeItem(projA, "REQ-20261024-001", "第一条");
    writeItem(projB, "REQ-20261024-002", "第二条");
    vm.openProject(projA);   // refresh 任务#1 入队
    vm.pollRefresh();        // poll 任务#2 入队（projA）
    vm.openProject(projB);   // 代际 +1；refresh 任务#3 入队（projB）
    deferred.forEach(Runnable::run); // #1/#2 迟到被丢弃，#3 应用 projB
    assertEquals(vm.projectRoot().get(), projB);
    assertEquals(vm.visibleItems().get(0).id(), "REQ-20261024-002"); // 迟到结果未覆盖新项目
    assertTrue(vm.visibleItems().stream().noneMatch(i -> i.id().equals("REQ-20261024-001")));
  }

  // 错误路径代际守卫：迟到的失败提示不落到新项目
  @Test
  public void pollErrorGenerationGuard() throws Exception {
    List<Runnable> deferred = new ArrayList<>();
    FlakyBoardService service = new FlakyBoardService();
    BoardViewModel vm = newVm(service, deferred::add, Runnable::run);
    writeItem(projA, "REQ-20261024-001", "第一条");
    writeItem(projB, "REQ-20261024-002", "第二条");
    vm.openProject(projA);   // refresh #1 入队
    service.fail = true;
    vm.pollRefresh();        // 失败轮询 #2 入队（projA）
    vm.openProject(projB);   // 代际 +1；refresh #3 入队
    deferred.forEach(Runnable::run); // #2/#3 均失败：#3 如实报错，#2 迟到被代际丢弃
    assertEquals(vm.projectRoot().get(), projB);
    assertEquals(vm.staleNotice().get(), ""); // #2 的失败提示未落到新项目
    service.fail = false;
    vm.pollRefresh();        // 恢复后轮询成功
    deferred.forEach(Runnable::run);
    assertTrue(vm.pollOk().get());
    assertEquals(vm.staleNotice().get(), "");
  }

  // 无项目：轮询忽略
  @Test
  public void pollWithoutProjectIsIgnored() {
    BoardViewModel vm = newVm(new BoardService(), Runnable::run, Runnable::run);
    vm.openProject(null);
    vm.pollRefresh();
    assertFalse(vm.busy().get());
    assertEquals(vm.visibleItems().size(), 0);
    assertTrue(vm.pollOk().get()); // 无数据时不产生失败提示
  }
}
