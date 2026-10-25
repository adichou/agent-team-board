package board.tests.core;

import board.core.AtbException;
import board.core.ItemStatus;
import board.core.Lanes;
import board.core.SearchRules;
import board.core.SortKeys;
import board.core.TitleRules;
import board.core.TransitionRules;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.testng.annotations.Test;

/** 用例 L1/L2（六档派生）、T1/T2（状态机与人工白名单）、S1（排序）、S2/S3（搜索与截断）、V1（标题）。
 * 单号：REQ-20261023-001 */
public class RulesTest {

  private static ItemStatus item(String id, String status, String title, String createdAt, String updatedAt, String agentCompletedAt) {
    ItemStatus st = new ItemStatus();
    st.id = id;
    st.type = id.startsWith("REQ") ? "requirement" : "bug";
    st.title = title;
    st.status = status;
    st.createdAt = createdAt;
    st.updatedAt = updatedAt;
    st.agentCompletedAt = agentCompletedAt;
    return st;
  }

  // L1：in-progress 按 agentCompletedAt 分 developing/confirming；其余状态原样
  @Test
  public void laneDerivation() {
    assertEquals(Lanes.laneOf(item("REQ-20260901-001", "submitted", "t", "2026-09-01T00:00:00Z", "2026-09-01T00:00:00Z", null)), "submitted");
    assertEquals(Lanes.laneOf(item("REQ-20260901-001", "accepted", "t", "2026-09-01T00:00:00Z", "2026-09-01T00:00:00Z", null)), "accepted");
    assertEquals(Lanes.laneOf(item("REQ-20260901-001", "planned", "t", "2026-09-01T00:00:00Z", "2026-09-01T00:00:00Z", null)), "planned");
    assertEquals(Lanes.laneOf(item("REQ-20260901-001", "in-progress", "t", "2026-09-01T00:00:00Z", "2026-09-01T00:00:00Z", null)), "developing");
    assertEquals(Lanes.laneOf(item("REQ-20260901-001", "in-progress", "t", "2026-09-01T00:00:00Z", "2026-09-01T00:00:00Z", "2026-09-02T00:00:00Z")), "confirming");
    assertEquals(Lanes.laneOf(item("REQ-20260901-001", "done", "t", "2026-09-01T00:00:00Z", "2026-09-01T00:00:00Z", "2026-09-02T00:00:00Z")), "done");
    assertEquals(Lanes.LANES, List.of("submitted", "accepted", "planned", "developing", "confirming", "done"));
    assertEquals(Lanes.label("confirming"), "待测试");
    assertFalse(Lanes.hint("developing").isEmpty());
    // 计数：各档数量与 active 标记
    List<ItemStatus> items = List.of(
        item("REQ-20260901-001", "submitted", "a", "2026-09-01T00:00:00Z", "2026-09-01T00:00:00Z", null),
        item("REQ-20260901-002", "in-progress", "b", "2026-09-01T00:00:01Z", "2026-09-01T00:00:01Z", null),
        item("BUG-20260901-003", "done", "c", "2026-09-01T00:00:02Z", "2026-09-01T00:00:02Z", "2026-09-01T00:00:03Z"));
    List<Lanes.LabelCount> counts = Lanes.counts(items, "developing");
    assertEquals(counts.stream().filter(c -> c.key().equals("submitted")).findFirst().orElseThrow().count(), 1);
    assertTrue(counts.stream().filter(c -> c.key().equals("developing")).findFirst().orElseThrow().active());
    assertEquals(counts.stream().filter(c -> c.key().equals("done")).findFirst().orElseThrow().count(), 1);
  }

  // L2：档位键合法性
  @Test
  public void laneValidity() {
    assertTrue(Lanes.isValidFilter("done"));
    assertFalse(Lanes.isValidFilter("all"));
    assertFalse(Lanes.isValidFilter(null));
  }

  // T1：状态机合法边放行、非法边拒绝；错误消息包含合法路径说明
  @Test
  public void machineTransitions() {
    assertTrue(TransitionRules.machineAllowed("submitted", "accepted"));
    assertTrue(TransitionRules.machineAllowed("accepted", "planned"));
    assertTrue(TransitionRules.machineAllowed("accepted", "in-progress"));
    assertTrue(TransitionRules.machineAllowed("accepted", "submitted"));
    assertTrue(TransitionRules.machineAllowed("planned", "in-progress"));
    assertTrue(TransitionRules.machineAllowed("planned", "accepted"));
    assertTrue(TransitionRules.machineAllowed("in-progress", "done"));
    assertTrue(TransitionRules.machineAllowed("in-progress", "planned"));
    assertTrue(TransitionRules.machineAllowed("done", "in-progress"));
    assertTrue(TransitionRules.machineAllowed("pending-alignment", "in-progress"));
    assertFalse(TransitionRules.machineAllowed("submitted", "planned"));
    assertFalse(TransitionRules.machineAllowed("done", "planned"));
    assertFalse(TransitionRules.machineAllowed("submitted", "done"));
    assertFalse(TransitionRules.machineAllowed("weird", "accepted"));
    AtbException e = Tsupport.expectAtb(() -> TransitionRules.requireMachineAllowed("submitted", "planned"));
    assertTrue(e.getMessage().contains("submitted → accepted → planned → in-progress → done"));
    assertTrue(TransitionRules.humanOnly("accepted"));
    assertTrue(TransitionRules.humanOnly("planned"));
    assertTrue(TransitionRules.humanOnly("done"));
    assertFalse(TransitionRules.humanOnly("submitted"));
  }

  // T2：网页/桌面人工操作白名单：accepted→in-progress 不属于人工界面操作（提示走认领）
  @Test
  public void boardWhitelist() {
    assertTrue(TransitionRules.boardAllowed("submitted", "accepted"));
    assertTrue(TransitionRules.boardAllowed("accepted", "planned"));
    assertTrue(TransitionRules.boardAllowed("planned", "accepted"));
    assertTrue(TransitionRules.boardAllowed("accepted", "submitted"));
    assertTrue(TransitionRules.boardAllowed("in-progress", "done"));
    assertTrue(TransitionRules.boardAllowed("in-progress", "planned"));
    assertTrue(TransitionRules.boardAllowed("done", "in-progress"));
    assertFalse(TransitionRules.boardAllowed("accepted", "in-progress"));
    assertFalse(TransitionRules.boardAllowed("done", "accepted"));
    AtbException claim = Tsupport.expectAtb(() -> TransitionRules.requireBoardAllowed("accepted", "in-progress"));
    assertTrue(claim.getMessage().contains("atb claim"));
    AtbException generic = Tsupport.expectAtb(() -> TransitionRules.requireBoardAllowed("done", "accepted"));
    assertTrue(generic.getMessage().contains("done → accepted"));
  }

  // S1：五种排序（含同值回退单号与非法键原顺序）
  @Test
  public void sorts() {
    ItemStatus a = item("REQ-20260901-002", "submitted", "a", "2026-09-01T00:00:00Z", "2026-09-02T00:00:00Z", null);
    ItemStatus b = item("REQ-20260901-001", "submitted", "b", "2026-09-02T00:00:00Z", "2026-09-01T00:00:00Z", null);
    ItemStatus c = item("BUG-20260901-003", "submitted", "c", "2026-09-02T00:00:00Z", "2026-09-01T00:00:00Z", null);
    List<ItemStatus> items = new ArrayList<>(List.of(a, b, c));
    assertEquals(SortKeys.sort(items, "updated-desc").stream().map(x -> x.id).toList(),
        List.of("REQ-20260901-002", "BUG-20260901-003", "REQ-20260901-001"));
    assertEquals(SortKeys.sort(items, "updated-asc").stream().map(x -> x.id).toList(),
        List.of("BUG-20260901-003", "REQ-20260901-001", "REQ-20260901-002"));
    assertEquals(SortKeys.sort(items, "created-desc").stream().map(x -> x.id).toList(),
        List.of("BUG-20260901-003", "REQ-20260901-001", "REQ-20260901-002"));
    assertEquals(SortKeys.sort(items, "created-asc").stream().map(x -> x.id).toList(),
        List.of("REQ-20260901-002", "BUG-20260901-003", "REQ-20260901-001"));
    assertEquals(SortKeys.sort(items, "id-asc").stream().map(x -> x.id).toList(),
        List.of("BUG-20260901-003", "REQ-20260901-001", "REQ-20260901-002"));
    assertEquals(SortKeys.sort(items, "bogus").stream().map(x -> x.id).toList(),
        List.of("REQ-20260901-002", "REQ-20260901-001", "BUG-20260901-003"));
    assertEquals(SortKeys.DEFAULT, "updated-desc");
    assertTrue(SortKeys.isValid("id-asc"));
    assertFalse(SortKeys.isValid("nope"));
    // 空时间字段回退：createdAt 缺失按空串参与比较（不炸）
    ItemStatus noTime = item("REQ-20260901-000", "submitted", "x", null, null, null);
    assertEquals(SortKeys.sort(List.of(noTime, a), "updated-desc").size(), 2);
  }

  // S2/S3：关键词叠加档位；已完成档默认 100 截断 + 提示；关键词不截断可搜更早
  @Test
  public void searchAndDoneTruncation() {
    assertEquals(SearchRules.normalize("  需求 a \n"), "需求 a");
    List<ItemStatus> done = new ArrayList<>();
    for (int i = 0; i < 105; i++) {
      done.add(item(String.format("REQ-20260901-%03d", i), "done", i == 104 ? "唯一标题命中" : "普通条目" + i,
          "2026-09-01T00:00:%02dZ".formatted(i % 60), "2026-09-01T01:00:%02dZ".formatted(i % 60), null));
    }
    SearchRules.LaneView truncated = SearchRules.applyLane(done, "done", "");
    assertEquals(truncated.visible().size(), 100);
    assertTrue(truncated.truncated());
    assertEquals(truncated.totalInLane(), 105);
    // 关键词下不截断，可搜到更早条目
    SearchRules.LaneView hit = SearchRules.applyLane(done, "done", "唯一标题命中");
    assertEquals(hit.visible().size(), 1);
    assertFalse(hit.truncated());
    // 空关键词 = 恢复全量匹配
    assertTrue(SearchRules.matches(done.get(0), ""));
    assertTrue(SearchRules.matches(done.get(104), "唯一标题"));
    assertTrue(SearchRules.matches(done.get(104), "req-20260901-104"));
    assertFalse(SearchRules.matches(done.get(0), "不存在词"));
    // 非已完成档不截断
    SearchRules.LaneView dev = SearchRules.applyLane(done, "developing", "");
    assertEquals(dev.visible().size(), 0);
    assertFalse(dev.truncated());
    // done + 关键词命中数超 100 时也不截断
    List<ItemStatus> many = new ArrayList<>();
    for (int i = 0; i < 102; i++) {
      many.add(item(String.format("BUG-20260902-%03d", i), "done", "共享标题", "2026-09-02T00:00:00Z", "2026-09-02T00:00:00Z", null));
    }
    SearchRules.LaneView manyView = SearchRules.applyLane(many, "done", "共享标题");
    assertEquals(manyView.visible().size(), 102);
    assertFalse(manyView.truncated());
  }

  // V1：标题去空白非空、≤120 码位
  @Test
  public void titleRules() {
    TitleRules.validate("  标题  ");
    TitleRules.validate("x".repeat(120));
    AtbException empty = Tsupport.expectAtb(() -> TitleRules.validate("   "));
    assertTrue(empty.getMessage().contains("标题不能为空"));
    AtbException tooLong = Tsupport.expectAtb(() -> TitleRules.validate("汉".repeat(121)));
    assertTrue(tooLong.getMessage().contains("120"));
    assertEquals(TitleRules.MAX_LENGTH, 120);
  }
}
