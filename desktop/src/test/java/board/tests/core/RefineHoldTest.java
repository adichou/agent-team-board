package board.tests.core;

import board.core.AtbException;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ItemStatus;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.Locks;
import board.core.RefineStates;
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

/** 用例 R1（完善三态）、H1-H3（待决作答/复工/作废/决策留痕）。单号：REQ-20261023-001 */
public class RefineHoldTest {

  private Path root;
  private Path board;
  private ItemRepo repo;
  private HoldStore holds;

  @BeforeMethod
  public void setUp() throws IOException {
    root = Files.createTempDirectory("atb-hold-");
    board = root.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    Clock clock = Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
    repo = new ItemRepo(clock, new HoldStore(clock));
    holds = new HoldStore(clock);
  }

  private String inProgress(String title) {
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, title, "", null, "human", List.of(), false)).id;
    repo.setStatus(board, id, "accepted", "human", null, false);
    repo.setStatus(board, id, "planned", "human", null, false);
    repo.setStatus(board, id, "in-progress", "worker", null, false);
    return id;
  }

  // R1：三态索引读写与容错
  @Test
  public void refineStates() {
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "r", "", null, "human", List.of(), false)).id;
    assertNull(RefineStates.stateOf(board, id));
    RefineStates.set(board, id, "unrefined", false);
    assertEquals(RefineStates.stateOf(board, id), "unrefined");
    RefineStates.set(board, id, "refining", true);
    assertTrue(RefineStates.read(board).get(id).reaccepted());
    assertEquals(RefineStates.STATES, List.of("unrefined", "refining", "refined"));
  }

  // H1：作答与复工（未答齐复工拒绝；复工走 in-progress→planned 专用通路并清锁/owner）
  @Test
  public void answerAndResume() throws IOException {
    String id = inProgress("待决单");
    holds.declare(board, id, "需要决策", "worker", "run-1", List.of(
        new HoldStore.HoldQuestion("q1", "问题一", null, null, null, null),
        new HoldStore.HoldQuestion("q2", "问题二", null, null, null, null)));
    assertEquals(HoldStore.unansweredCount(holds.holdOf(board, id)), 2);
    assertEquals(HoldStore.unansweredIds(holds.holdOf(board, id)), List.of("q1", "q2"));
    AtbException early = Tsupport.expectAtb(() -> holds.resume(board, id, "human"));
    assertTrue(early.getMessage().contains("未答"));
    holds.answer(board, id, Map.of("q1", "答一"), "human");
    assertEquals(HoldStore.unansweredCount(holds.holdOf(board, id)), 1);
    holds.answer(board, id, Map.of("q2", "  "), "human"); // 空白答案视为未答
    assertEquals(HoldStore.unansweredCount(holds.holdOf(board, id)), 1);
    holds.answer(board, id, Map.of("q2", "答二"), "human");
    Path lock = board.resolve("runtime/.locks/" + id + ".lock");
    Locks.acquire(lock, java.time.Duration.ofHours(24), Map.of("owner", "worker"));
    holds.resume(board, id, "human");
    assertEquals(holds.holdOf(board, id).state, "resumed");
    ItemStatus st = StatusStore.read(board.resolve("data/requirements/" + id));
    assertEquals(st.status, "planned");
    assertNull(st.owner);
    assertFalse(Files.exists(lock));
    // 重复复工（已 resumed）拒绝
    Tsupport.expectAtb(() -> holds.resume(board, id, "human"));
    // 无记录作答拒绝
    Tsupport.expectAtb(() -> holds.answer(board, "REQ-20260901-999", Map.of("q1", "x"), "human"));
  }

  // H2：作废（note 留痕）；非 holding 拒绝；活动记录判定
  @Test
  public void cancelAndActive() {
    String id = inProgress("作废单");
    assertNull(holds.activeOf(board, id));
    holds.declare(board, id, "原因", "worker", null, List.of(new HoldStore.HoldQuestion("q1", "q", null, null, null, null)));
    assertNotNull(holds.activeOf(board, id));
    assertEquals(holds.listActive(board).size(), 1);
    holds.cancel(board, id, "不需要了", "human");
    assertEquals(holds.holdOf(board, id).state, "cancelled");
    Tsupport.expectAtb(() -> holds.cancel(board, id, "again", "human"));
  }

  // H3：决策留痕文档（decisions.md 落 runtime 域；答完随完成闭环）
  @Test
  public void decisionsDoc() {
    String id = inProgress("留痕单");
    assertFalse(HoldStore.renderDecisionsDoc(board, id, "标题"));
    holds.declare(board, id, "原因", "worker", null, List.of(new HoldStore.HoldQuestion("q1", "问题", null, null, null, null)));
    assertTrue(HoldStore.renderDecisionsDoc(board, id, "标题"));
    Path doc = board.resolve("runtime/holds/decisions/" + id + ".md");
    assertTrue(Files.exists(doc));
    holds.answer(board, id, Map.of("q1", "答案"), "human");
    repo.setStatus(board, id, "done", "human", null, false);
    assertTrue(holds.holdOf(board, id).state.equals("closed-done"));
  }
}
