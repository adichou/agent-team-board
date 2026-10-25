package board.tests.core;

import board.core.Actions;
import board.core.AtbException;
import board.core.BatchOperations;
import board.core.BoardItem;
import board.core.BoardService;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ItemStatus;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.Lanes;
import board.core.StatusStore;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 用例 B2/B3（看板聚合与徽标）、M1/M2（批量操作）、操作可用性。单号：REQ-20261023-001 */
public class ServiceBatchTest {

  private Path root;
  private Path board;
  private ItemRepo repo;

  @BeforeMethod
  public void setUp() throws IOException {
    root = Files.createTempDirectory("atb-svc-");
    board = root.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    repo = new ItemRepo(new TickingClock(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC),
        new HoldStore(Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC)));
  }

  // B3：项目三态（无项目 / 未初始化 / 已接入）
  @Test
  public void boardPayloadStates() throws IOException {
    BoardService service = new BoardService();
    assertTrue(service.loadBoard(null).noProject());
    BoardService.BoardPayload uninit = service.loadBoard(Files.createTempDirectory("atb-svc-uninit-"));
    assertFalse(uninit.initialized());
    assertNull(uninit.boardRoot());
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "条目", "", null, "human", List.of(), false)).id;
    BoardService.BoardPayload ready = service.loadBoard(root);
    assertTrue(ready.initialized());
    assertEquals(ready.items().size(), 1);
    assertEquals(ready.items().get(0).id(), id);
    assertNotNull(ready.generatedAt());
  }

  // B2：徽标（accepted 未完善默认、holding 概要、开发中/待测试派生）
  @Test
  public void boardBadges() {
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "徽标单", "", null, "human", List.of(), false)).id;
    repo.setStatus(board, id, "accepted", "human", null, false);
    BoardService service = new BoardService();
    List<BoardItem> items = service.loadBoard(root).items();
    assertEquals(items.get(0).refineState(), "unrefined");
    repo.setStatus(board, id, "planned", "human", null, false);
    repo.setStatus(board, id, "in-progress", "worker", null, false);
    HoldStore holds = new HoldStore(Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC));
    holds.declare(board, id, "原因", "worker", null, List.of(new HoldStore.HoldQuestion("q1", "q", null, null, null, null)));
    BoardItem holding = service.loadBoard(root).items().get(0);
    assertEquals(holding.holdBadge().unanswered(), 1);
    assertEquals(holding.holdBadge().total(), 1);
    assertEquals(Lanes.laneOf(holding.toStatus()), "developing");
    holds.answer(board, id, Map.of("q1", "a"), "human");
    // 上报完成 → 待测试档
    ItemStatus st = StatusStore.read(board.resolve("data/requirements/" + id));
    st.agentCompletedAt = "2026-09-01T09:00:00Z";
    StatusStore.write(board.resolve("data/requirements/" + id), st);
    BoardItem confirming = service.loadBoard(root).items().get(0);
    assertEquals(Lanes.laneOf(confirming.toStatus()), "confirming");
  }

  // M1/M2：批量操作（当前档内勾选、逐项结果、部分失败不谎报、空选择拒绝、非本档跳过）
  @Test
  public void batchOperations() {
    String ok1 = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "一", "", null, "human", List.of(), false)).id;
    String ok2 = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "二", "", null, "human", List.of(), false)).id;
    String moved = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "三", "", null, "human", List.of(), false)).id;
    repo.setStatus(board, moved, "accepted", "human", null, false);
    repo.setStatus(board, moved, "planned", "human", null, false); // moved 已离开待接受档
    AtbException empty = Tsupport.expectAtb(() -> BatchOperations.execute(board, BatchOperations.Op.ACCEPT, List.of(), "submitted"));
    assertTrue(empty.getMessage().contains("勾选"));
    BatchOperations.BatchOutcome outcome = BatchOperations.execute(board, BatchOperations.Op.ACCEPT, List.of(ok1, ok2, moved), "submitted");
    assertEquals(outcome.succeeded(), 2);
    assertEquals(outcome.failed(), 1);
    assertTrue(outcome.results().stream().anyMatch(r -> r.id().equals(moved) && r.error().contains("不在当前档位")));
    assertEquals(StatusStore.read(board.resolve("data/requirements/" + ok1)).status, "accepted");
    // 移入/移出计划批量
    BatchOperations.BatchOutcome plan = BatchOperations.execute(board, BatchOperations.Op.PLAN, List.of(ok1, ok2), "accepted");
    assertEquals(plan.succeeded(), 2);
    BatchOperations.BatchOutcome unplan = BatchOperations.execute(board, BatchOperations.Op.UNPLAN, List.of(ok1), "planned");
    assertEquals(unplan.succeeded(), 1);
    assertEquals(StatusStore.read(board.resolve("data/requirements/" + ok1)).status, "accepted");
    // 驳回接受批量
    BatchOperations.BatchOutcome reject = BatchOperations.execute(board, BatchOperations.Op.REJECT_ACCEPT, List.of(ok2), "planned");
    assertEquals(reject.failed(), 1); // planned 不能直接驳回回 submitted（须先移出）
    BatchOperations.BatchOutcome reject2 = BatchOperations.execute(board, BatchOperations.Op.REJECT_ACCEPT, List.of(ok1), "accepted");
    assertEquals(reject2.succeeded(), 1);
  }

  // 操作可用性：按状态/徽标计算可用人工操作
  @Test
  public void actionAvailability() {
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "操作单", "", null, "human", List.of(), false)).id;
    BoardService service = new BoardService();
    BoardItem submitted = service.loadBoard(root).items().get(0);
    assertEquals(Actions.allowed(submitted), List.of(Actions.ACCEPT, Actions.EDIT, Actions.DELETE));
    repo.setStatus(board, id, "accepted", "human", null, false);
    BoardItem accepted = service.loadBoard(root).items().get(0);
    assertEquals(Actions.allowed(accepted), List.of(Actions.PLAN, Actions.REJECT_ACCEPT));
    repo.setStatus(board, id, "planned", "human", null, false);
    BoardItem planned = service.loadBoard(root).items().get(0);
    assertEquals(Actions.allowed(planned), List.of(Actions.UNPLAN));
    repo.setStatus(board, id, "in-progress", "worker", null, false);
    BoardItem dev = service.loadBoard(root).items().get(0);
    assertEquals(Actions.allowed(dev), List.of(Actions.CONFIRM_DONE, Actions.RETURN_PLANNED));
    ItemStatus st = StatusStore.read(board.resolve("data/requirements/" + id));
    st.agentCompletedAt = "2026-09-01T09:00:00Z";
    StatusStore.write(board.resolve("data/requirements/" + id), st);
    BoardItem confirming = service.loadBoard(root).items().get(0);
    assertEquals(Actions.allowed(confirming), List.of(Actions.CONFIRM_DONE, Actions.RETURN_PLANNED));
    repo.setStatus(board, id, "done", "human", null, false);
    BoardItem done = service.loadBoard(root).items().get(0);
    assertEquals(Actions.allowed(done), List.of(Actions.REJECT_DONE));
  }
}
