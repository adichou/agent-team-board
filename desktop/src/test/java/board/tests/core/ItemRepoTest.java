package board.tests.core;

import board.core.AtbException;
import board.core.AttachmentRules;
import board.core.BoardPaths;
import board.core.Docs;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ItemStatus;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.Lanes;
import board.core.Locks;
import board.core.RefineStates;
import board.core.StatusStore;
import board.core.Templates;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 用例 C1-C4（创建）、E1-E3（编辑）、D1（删除）、T3-T8（状态流转）、B1（列表）、D4（文档）。
 * 单号：REQ-20261023-001 */
public class ItemRepoTest {

  private Path root;
  private Path board;
  private Clock clock;
  private ItemRepo repo;

  @BeforeMethod
  public void setUp() throws IOException {
    root = Files.createTempDirectory("atb-item-");
    board = root.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    clock = new TickingClock(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
    repo = new ItemRepo(clock, new HoldStore(clock));
  }

  private String create(ItemType type, String title) {
    return repo.create(board, new ItemRepo.CreateCommand(type, title, "", null, "human", List.of(), false)).id;
  }

  // C1：需求/Bug 模板与初始状态
  @Test
  public void createTemplates() throws IOException {
    String reqId = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "需求标题", "描述内容", null, "human", List.of(), false)).id;
    assertEquals(reqId, "REQ-20260901-001");
    Path dir = board.resolve("data/requirements/" + reqId);
    assertTrue(Files.readString(dir.resolve("README.md")).contains("# REQ-20260901-001 需求标题"));
    assertTrue(Files.readString(dir.resolve("README.md")).contains("## 描述"));
    assertTrue(Files.readString(dir.resolve("design.md")).contains("设计 — REQ-20260901-001 需求标题"));
    assertTrue(Files.readString(dir.resolve("test-cases.md")).contains("测试用例 — REQ-20260901-001 需求标题"));
    assertEquals(StatusStore.read(dir).status, "submitted");
    assertEquals(StatusStore.read(dir).history.size(), 1);
    String bugId = repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "缺陷", "现象", null, "human", List.of(), false)).id;
    assertTrue(Files.readString(board.resolve("data/bugs/" + bugId + "/design.md")).contains("引入来源"));
    assertTrue(Files.readString(board.resolve("data/bugs/" + bugId + "/README.md")).contains("## 现象"));
  }

  // C2：创建并接受（含接受写失败回滚：注入第二次写失败的状态写入器）
  @Test
  public void createAndAccept() {
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "直达", "", null, "human", List.of(), true)).id;
    ItemStatus st = StatusStore.read(board.resolve("data/requirements/" + id));
    assertEquals(st.status, "accepted");
    assertEquals(st.history.get(st.history.size() - 1).note, "创建并接受");
    // 回滚：失败写入器
    AtomicInteger writes = new AtomicInteger();
    ItemRepo failing = new ItemRepo(clock, new HoldStore(clock), (itemDir, st2) -> {
      if (writes.incrementAndGet() <= 1) {
        StatusStore.write(itemDir, st2);
      } else {
        throw new AtbException("状态写入失败(注入)");
      }
    });
    AtbException e = Tsupport.expectAtb(() -> failing.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "回滚单", "", null, "human", List.of(), true)));
    assertTrue(e.getMessage().contains("状态写入失败(注入)"));
    assertFalse(Files.exists(board.resolve("data/requirements/REQ-20260901-002")));
  }

  // C3：附件非法整单拒绝（不占号不留目录）；合法附件落盘 + 引用行
  @Test
  public void createAttachmentSemantics() throws IOException {
    List<AttachmentRules.NewAttachment> bad = List.of(
        new AttachmentRules.NewAttachment("a.png", Base64.getEncoder().encodeToString("x".repeat(9 * 1024 * 1024).getBytes(StandardCharsets.UTF_8)), null));
    Tsupport.expectAtb(() -> repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "附件超限", "", null, "human", bad, false)));
    assertEquals(Files.list(board.resolve("data/requirements")).count(), 0);
    assertEquals(JsonUtil.readTree(board.resolve("runtime/config.json")).get("counters").get("requirement").asInt(), 0);
    List<AttachmentRules.NewAttachment> good = List.of(
        new AttachmentRules.NewAttachment("shot.png", Base64.getEncoder().encodeToString("img".getBytes()), null));
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "带截图", "描述", null, "human", good, false)).id;
    Path dir = board.resolve("data/requirements/" + id);
    assertTrue(Files.exists(dir.resolve("attachments/shot.png")));
    assertTrue(Files.readString(dir.resolve("README.md")).contains("![截图](attachments/shot.png)"));
  }

  // C4：parent 拒绝（Bug 独立 / 需求不可归属）；非法类型/标题拒绝
  @Test
  public void createRejections() {
    Tsupport.expectAtb(() -> repo.create(board, new ItemRepo.CreateCommand(ItemType.BUG, "b", "", "REQ-20260901-001", "human", List.of(), false)));
    Tsupport.expectAtb(() -> repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "r", "", "REQ-20260901-001", "human", List.of(), false)));
    Tsupport.expectAtb(() -> repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "  ", "", null, "human", List.of(), false)));
  }

  // E1：编辑（仅 submitted；标题/描述组合、同值拒绝、至少一项）
  @Test
  public void editItem() throws IOException {
    String id = create(ItemType.REQUIREMENT, "原标题");
    ItemStatus edited = repo.edit(board, id, "新标题", "新描述", "human");
    assertEquals(edited.title, "新标题");
    assertTrue(Files.readString(board.resolve("data/requirements/" + id + "/README.md")).contains("## 描述\n\n新描述"));
    assertTrue(Files.readString(board.resolve("data/requirements/" + id + "/design.md")).startsWith("# 设计 — REQ-20260901-001 新标题"));
    Tsupport.expectAtb(() -> repo.edit(board, id, null, null, "human"));
    Tsupport.expectAtb(() -> repo.edit(board, id, "新标题", "新描述", "human")); // 均与当前一致 → 无变化
    repo.setStatus(board, id, "accepted", "human", null, false);
    Tsupport.expectAtb(() -> repo.edit(board, id, "x", "y", "human"));
  }

  // E2：描述节读取与写回（缺节拒绝、整节替换、空占位）；Bug 用「## 现象」
  @Test
  public void descriptionSections() throws IOException {
    String reqId = create(ItemType.REQUIREMENT, "需求");
    String bugId = create(ItemType.BUG, "缺陷");
    assertTrue(Docs.readDescriptionSection(board.resolve("data/requirements/" + reqId), ItemType.REQUIREMENT).contains("（待补充）"));
    assertEquals(Docs.headingOf(ItemType.REQUIREMENT), "## 描述");
    assertEquals(Docs.headingOf(ItemType.BUG), "## 现象");
    Path reqDir = board.resolve("data/requirements/" + reqId);
    Files.writeString(reqDir.resolve("README.md"), "# 无节 README\n\n正文\n");
    assertNull(Docs.readDescriptionSection(reqDir, ItemType.REQUIREMENT));
    Tsupport.expectAtb(() -> repo.edit(board, reqId, null, "描述", "human"));
    Path bugDir = board.resolve("data/bugs/" + bugId);
    Files.writeString(bugDir.resolve("README.md"), "# t\n\n## 现象\n\n旧现象\n\n## 期望行为\n\n- e\n");
    Docs.writeDescriptionSection(bugDir, ItemType.BUG, "");
    assertTrue(Files.readString(bugDir.resolve("README.md")).contains("## 现象\n\n（待补充）\n\n## 期望行为"));
    Tsupport.expectAtb(() -> Docs.headingOf(null));
  }

  // E3：标题同步首行（含 ID 且匹配旧标题才替换；首行改写过保持原样）
  @Test
  public void titleSync() throws IOException {
    String id = create(ItemType.REQUIREMENT, "旧标题");
    Path dir = board.resolve("data/requirements/" + id);
    Docs.syncDocTitles(dir, id, "旧标题", "新标题");
    assertTrue(Files.readString(dir.resolve("README.md")).startsWith("# REQ-20260901-001 新标题"));
    Docs.syncDocTitles(dir, id, "不存在的当前标题", "再新");
    assertTrue(Files.readString(dir.resolve("README.md")).startsWith("# REQ-20260901-001 新标题"));
    // rename：仅 submitted 可改；同标题拒绝
    Tsupport.expectAtb(() -> repo.rename(board, id, "旧标题", "human"));
    ItemStatus renamed = repo.rename(board, id, "更标题", "human");
    assertEquals(renamed.title, "更标题");
    repo.setStatus(board, id, "accepted", "human", null, false);
    Tsupport.expectAtb(() -> repo.rename(board, id, "x", "human"));
  }

  // D1：删除（仅 submitted；需求有下属 Bug 拒绝并列编号；状态文件清理）
  @Test
  public void deleteItem() throws IOException {
    String id = create(ItemType.REQUIREMENT, "待删");
    ItemRepo.DeletedItem deleted = repo.delete(board, id, "human");
    assertEquals(deleted.id(), id);
    assertFalse(Files.exists(board.resolve("data/requirements/" + id)));
    assertFalse(Files.exists(BoardPaths.statusFileOfItemDir(board.resolve("data/requirements/" + id))));
    // 下属 Bug 阻止
    String reqId = create(ItemType.REQUIREMENT, "有子单");
    String bugId = create(ItemType.BUG, "子缺陷");
    Path nested = board.resolve("data/requirements/" + reqId + "/bugs/" + bugId);
    Files.createDirectories(nested);
    StatusStore.write(nested, StatusStore.read(board.resolve("data/bugs/" + bugId)));
    AtbException e = Tsupport.expectAtb(() -> repo.delete(board, reqId, "human"));
    assertTrue(e.getMessage().contains(bugId));
    // 非 submitted 拒绝
    String other = create(ItemType.REQUIREMENT, "流程中");
    repo.setStatus(board, other, "accepted", "human", null, false);
    Tsupport.expectAtb(() -> repo.delete(board, other, "human"));
    Tsupport.expectAtb(() -> repo.delete(board, "REQ-20990101-999", "human"));
  }

  // T3：确认完成防呆（未答拦截；force 越过并闭环；答完自动闭环）
  @Test
  public void doneHoldGuards() {
    String id = create(ItemType.REQUIREMENT, "守卫单");
    repo.setStatus(board, id, "accepted", "human", null, false);
    repo.setStatus(board, id, "planned", "human", null, false);
    repo.setStatus(board, id, "in-progress", "worker", null, false);
    HoldStore holds = new HoldStore(clock);
    holds.declare(board, id, "需要决策", "worker", null, List.of(new HoldStore.HoldQuestion("q1", "问什么", null, null, null, null)));
    Tsupport.expectAtb(() -> repo.setStatus(board, id, "done", "human", null, false));
    ItemStatus forced = repo.setStatus(board, id, "done", "human", null, true).status();
    assertEquals(forced.status, "done");
    assertEquals(holds.holdOf(board, id).state, "closed-done");
    // 答完后确认完成自动闭环
    String id2 = create(ItemType.REQUIREMENT, "答完单");
    repo.setStatus(board, id2, "accepted", "human", null, false);
    repo.setStatus(board, id2, "planned", "human", null, false);
    repo.setStatus(board, id2, "in-progress", "worker", null, false);
    holds.declare(board, id2, "需要决策2", "worker", null, List.of(new HoldStore.HoldQuestion("q1", "问", null, null, null, null)));
    holds.answer(board, id2, Map.of("q1", "人工答案"), "human");
    assertEquals(repo.setStatus(board, id2, "done", "human", null, false).status().status, "done");
    assertEquals(holds.holdOf(board, id2).state, "closed-done");
  }

  // T4：退回已计划 hold 拦截；驳回完成清 owner/agentCompletedAt/锁
  @Test
  public void returnToPlannedAndRejectDone() {
    String id = create(ItemType.REQUIREMENT, "退回单");
    repo.setStatus(board, id, "accepted", "human", null, false);
    repo.setStatus(board, id, "planned", "human", null, false);
    repo.setStatus(board, id, "in-progress", "worker", null, false);
    HoldStore holds = new HoldStore(clock);
    holds.declare(board, id, "待决", "worker", null, List.of(new HoldStore.HoldQuestion("q1", "问", null, null, null, null)));
    Tsupport.expectAtb(() -> repo.setStatus(board, id, "planned", "human", null, false));
    holds.answer(board, id, Map.of("q1", "答"), "human");
    holds.resume(board, id, "human");
    // in-progress → planned（人工退回）清 owner/agentCompletedAt/锁
    repo.setStatus(board, id, "in-progress", "worker", null, false);
    ItemStatus st = StatusStore.read(board.resolve("data/requirements/" + id));
    st.agentCompletedAt = "2026-09-01T09:00:00Z";
    StatusStore.write(board.resolve("data/requirements/" + id), st);
    Path lock = board.resolve("runtime/.locks/" + id + ".lock");
    Locks.acquire(lock, java.time.Duration.ofHours(24), Map.of("owner", "worker"));
    ItemStatus back = repo.setStatus(board, id, "planned", "human", null, false).status();
    assertNull(back.owner);
    assertNull(back.agentCompletedAt);
    assertFalse(Files.exists(lock));
    // done → in-progress 驳回完成同口径
    repo.setStatus(board, id, "in-progress", "worker2", null, false);
    repo.setStatus(board, id, "done", "human", null, false);
    ItemStatus reopened = repo.setStatus(board, id, "in-progress", "human", null, false).status();
    assertNull(reopened.owner);
    assertNull(reopened.agentCompletedAt);
  }

  // T5：完善中 accepted 不可驳回回 submitted
  @Test
  public void refiningRejectBlocked() {
    String id = create(ItemType.REQUIREMENT, "完善中单");
    repo.setStatus(board, id, "accepted", "human", null, false);
    RefineStates.set(board, id, "refining", false);
    AtbException e = Tsupport.expectAtb(() -> repo.setStatus(board, id, "submitted", "human", null, false));
    assertTrue(e.getMessage().contains("完善中"));
    RefineStates.set(board, id, "unrefined", false);
    assertEquals(repo.setStatus(board, id, "submitted", "human", null, false).status().status, "submitted");
  }

  // T6：进入 accepted 置未完善；再接受带 reaccepted
  @Test
  public void acceptedRefineIndex() {
    String id = create(ItemType.REQUIREMENT, "索引单");
    repo.setStatus(board, id, "accepted", "human", null, false);
    assertEquals(RefineStates.stateOf(board, id), "unrefined");
    RefineStates.set(board, id, "refined", false);
    repo.setStatus(board, id, "submitted", "human", null, false);
    repo.setStatus(board, id, "accepted", "human", null, false);
    assertEquals(RefineStates.read(board).get(id).reaccepted(), true);
    Tsupport.expectAtb(() -> RefineStates.set(board, id, "bad-state", false));
  }

  // T7：默认 note 与自定义 note
  @Test
  public void defaultNotes() {
    String id = create(ItemType.REQUIREMENT, "note 单");
    assertEquals(repo.setStatus(board, id, "accepted", "human", null, false).status().history.get(1).note, "");
    assertEquals(repo.setStatus(board, id, "planned", "human", null, false).status().history.get(2).note, "人工置为已计划");
    assertEquals(repo.setStatus(board, id, "accepted", "human", null, false).status().history.get(3).note, "人工移出计划，退回已接受");
    assertEquals(repo.setStatus(board, id, "submitted", "human", null, false).status().history.get(4).note, "人工驳回接受，退回待接受");
    assertEquals(repo.setStatus(board, id, "accepted", "human", "自定义", false).status().history.get(5).note, "自定义");
    repo.setStatus(board, id, "planned", "human", null, false);
    repo.setStatus(board, id, "in-progress", "worker", null, false);
    assertEquals(repo.setStatus(board, id, "done", "human", null, false).status().history.get(8).note, "人工确认完成");
    assertEquals(repo.setStatus(board, id, "in-progress", "human", null, false).status().history.get(9).note, "人工驳回完成，退回开发");
  }

  // T8：同状态幂等；非法目标拒绝
  @Test
  public void idempotentAndInvalid() {
    String id = create(ItemType.REQUIREMENT, "幂等单");
    assertFalse(repo.setStatus(board, id, "submitted", "human", null, false).changed());
    Tsupport.expectAtb(() -> repo.setStatus(board, id, "weird", "human", null, false));
  }

  // B1：列表聚合（内嵌 Bug + 独立 Bug + createdAt 排序 + 损坏目录跳过）
  @Test
  public void listItems() throws IOException {
    String req1 = create(ItemType.REQUIREMENT, "甲");
    String bugIndependent = create(ItemType.BUG, "独立缺陷");
    String req2 = create(ItemType.REQUIREMENT, "乙");
    // req1 下嵌一个 Bug
    String bugNested = create(ItemType.BUG, "嵌套缺陷");
    Path nested = board.resolve("data/requirements/" + req1 + "/bugs/" + bugNested);
    Files.createDirectories(nested);
    StatusStore.write(nested, StatusStore.read(board.resolve("data/bugs/" + bugNested)));
    deleteRecursively(board.resolve("data/bugs/" + bugNested)); // 原位置移除，避免与嵌套形态重复计数
    // 损坏目录（无状态文件）跳过
    Files.createDirectories(board.resolve("data/requirements/REQ-20260901-900"));
    List<ItemStatus> items = repo.listItems(board);
    assertEquals(items.size(), 4);
    assertEquals(items.stream().map(x -> x.id).toList(), List.of(req1, bugIndependent, req2, bugNested));
    ItemRepo.ItemDetail detail = repo.getDetail(board, req1);
    assertEquals(detail.bugs().size(), 1);
    assertEquals(detail.openBugCount(), 1);
    assertEquals(detail.docs().get(0), "README.md");
  }

  // D4：文档读取（四件套顺序 + 附加 .md + 留痕排除 + 白名单/穿越/缺失拒绝）
  @Test
  public void docReading() throws IOException {
    String id = create(ItemType.REQUIREMENT, "文档单");
    Path dir = board.resolve("data/requirements/" + id);
    Files.writeString(dir.resolve("extra.md"), "附加");
    Files.writeString(dir.resolve("decisions.md"), "留痕");
    assertEquals(Docs.orderedDocs(dir), List.of("README.md", "design.md", "test-cases.md", "extra.md"));
    assertTrue(repo.readDoc(board, id, "extra.md").contains("附加"));
    Tsupport.expectAtb(() -> repo.readDoc(board, id, "missing.md"));
    Tsupport.expectAtb(() -> repo.readDoc(board, id, "../escape.md"));
    Tsupport.expectAtb(() -> repo.readDoc(board, id, "notes.txt"));
    // 未知字段往返保留
    ItemStatus st = StatusStore.read(dir);
    st.setExtra("customField", Map.of("k", "v"));
    StatusStore.write(dir, st);
    assertNotNull(StatusStore.read(dir).getExtras().get("customField"));
    assertEquals(Templates.bugDesign("BUG-20260901-001", "b").contains("引入来源"), true);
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

  // resolveItemDir：非法编号 / 不存在 / 嵌套 Bug 定位
  @Test
  public void resolveDirs() {
    String id = create(ItemType.REQUIREMENT, "定位单");
    assertEquals(repo.resolve(board, id).dir(), board.resolve("data/requirements/" + id));
    Tsupport.expectAtb(() -> repo.resolve(board, "REQ-20260901-999"));
    Tsupport.expectAtb(() -> repo.resolve(board, "bad"));
  }
}
