package board.tests.core;

import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import board.core.BatchOperations;
import board.core.DocSearch;
import board.core.ItemStatus;
import board.core.RefineStates;
import board.core.SearchRules;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 需求模块差异补齐核心规则（D1-D3 / B2 / S10）。单号：REQ-20261023-003 第 3 批 */
public class ReqModuleGapTest {

  private Path tmp;
  private Path board;

  @BeforeMethod
  public void setUp() throws IOException {
    tmp = Files.createTempDirectory("atb-reqgap-");
    board = tmp.resolve("proj/agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.getParent());
  }

  private Path itemDir(String id) throws IOException {
    return Files.createDirectories(board.resolve("data/requirements").resolve(id));
  }

  private static ItemStatus status(String id, String status, String owner) {
    ItemStatus st = new ItemStatus();
    st.id = id;
    st.type = "requirement";
    st.title = "t-" + id;
    st.status = status;
    st.owner = owner;
    return st;
  }

  // D1：命中口径（H1 跳过 / 大小写 / 首个匹配行 / 摘要截断 / 留痕文档不参与 / 损坏条目跳过）
  @Test
  public void docSearchHitRules() throws IOException {
    Path dir = itemDir("REQ-20260901-001");
    Files.writeString(dir.resolve("README.md"),
        "# REQ-20260901-001 Alpha\n\n## 描述\n\nAlpha 部署 Gateway 服务\n");
    Files.writeString(dir.resolve("design.md"), "# 设计\n\nALPHA 关键词首行\nALPHA 第二行\n");
    Files.writeString(dir.resolve("decisions.md"), "gateway 留痕不参与");
    // H1 含关键词不算命中；README 正文第 5 行首个命中；design 命中首个匹配行（第 3 行）
    DocSearch.SearchResult r = DocSearch.search(board, List.of("REQ-20260901-001"), "alpha");
    assertEquals(r.hits().size(), 2);
    assertEquals(r.hits().get(0).name(), "README.md");
    assertEquals(r.hits().get(0).line(), 5);
    assertEquals(r.hits().get(0).text(), "Alpha 部署 Gateway 服务");
    assertEquals(r.hits().get(1).name(), "design.md");
    assertEquals(r.hits().get(1).line(), 3);
    assertFalse(r.truncated());
    // 留痕文档不参与
    DocSearch.SearchResult only = DocSearch.search(board, List.of("REQ-20260901-001"), "留痕");
    assertTrue(only.hits().isEmpty());
    // 损坏条目（编号合法但目录不存在）跳过不抛
    DocSearch.SearchResult broken = DocSearch.search(board, List.of("REQ-20260901-999"), "任意");
    assertTrue(broken.hits().isEmpty());
    // 文档不可读（权限收回）跳过
    Path dir2 = itemDir("REQ-20260901-002");
    Path unreadable = dir2.resolve("README.md");
    Files.writeString(unreadable, "# t\n\nsecret 内容\n");
    Files.setPosixFilePermissions(unreadable, Set.of(PosixFilePermission.OWNER_WRITE));
    DocSearch.SearchResult unread = DocSearch.search(board, List.of("REQ-20260901-002"), "secret");
    assertTrue(unread.hits().isEmpty());
    Files.setPosixFilePermissions(unreadable,
        Set.of(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE));
  }

  // D1 摘要截断：trim 后超 160 字符截断加「…」；未超不追加
  @Test
  public void docSearchSnippetTruncate() throws IOException {
    Path dir = itemDir("REQ-20260901-010");
    String longLine = "关键词 " + "x".repeat(200);
    String shortLine = "关键词 短句";
    Files.writeString(dir.resolve("README.md"), "# t\n\n" + longLine + "\n" + shortLine + "\n");
    DocSearch.SearchResult r = DocSearch.search(board, List.of("REQ-20260901-010"), "关键词");
    assertEquals(r.hits().size(), 1);
    String snippet = r.hits().get(0).text();
    assertEquals(snippet.length(), DocSearch.SNIPPET + 1); // 160 + “…”
    assertTrue(snippet.endsWith("…"));
    Files.writeString(dir.resolve("README.md"), "# t\n\n" + shortLine + "\n");
    DocSearch.SearchResult r2 = DocSearch.search(board, List.of("REQ-20260901-010"), "关键词");
    assertEquals(r2.hits().get(0).text(), shortLine);
    assertFalse(r2.hits().get(0).text().endsWith("…"));
  }

  // D2：上限 50 + truncated；空关键词空结果
  @Test
  public void docSearchLimit() throws IOException {
    List<String> ids = new ArrayList<>();
    for (int i = 1; i <= 30; i++) {
      String id = String.format("REQ-20260901-%03d", i);
      ids.add(id);
      Path dir = itemDir(id);
      Files.writeString(dir.resolve("README.md"), "# t\n\n命中一\n命中二\n"); // 每条目仅首个匹配行计 1
      Files.writeString(dir.resolve("design.md"), "# t\n\n命中三\n");
    }
    DocSearch.SearchResult r = DocSearch.search(board, ids, "命中");
    assertEquals(r.hits().size(), 50);
    assertTrue(r.truncated());
    // 恰好 50（25 条目 × 2 文档）不置截断
    DocSearch.SearchResult exact = DocSearch.search(board, ids.subList(0, 25), "命中");
    assertEquals(exact.hits().size(), 50);
    assertFalse(exact.truncated());
    // 空关键词：不搜索（null 与空白同口径；根/清单空防御）
    DocSearch.SearchResult empty = DocSearch.search(board, ids, "   ");
    assertTrue(empty.hits().isEmpty());
    assertFalse(empty.truncated());
    assertTrue(DocSearch.search(board, ids, null).hits().isEmpty());
    assertTrue(DocSearch.search(null, ids, "命中").hits().isEmpty());
    assertTrue(DocSearch.search(board, null, "命中").hits().isEmpty());
  }

  // D3：完善徽标三态
  @Test
  public void refineBadge() {
    RefineStates.Badge unrefined = RefineStates.badge("accepted", null);
    assertNotNull(unrefined);
    assertEquals(unrefined.label(), "未完善");
    assertTrue(unrefined.hint().contains("AI 分析"));
    assertEquals(RefineStates.badge("accepted", "refining").label(), "完善中");
    assertEquals(RefineStates.badge("accepted", "refined").label(), "已完善");
    assertNull(RefineStates.badge("submitted", "unrefined"));
    assertNull(RefineStates.badge("in-progress", "refining"));
    assertNull(RefineStates.badge("done", "refined"));
  }

  // B2：当前档可操作全集（planned 排除已认领；其他档空）
  @Test
  public void operableIdsByLane() {
    ItemStatus ownedEmpty = status("REQ-20260901-007", "planned", ""); // owner 空串同未认领
    List<ItemStatus> items = List.of(
        status("REQ-20260901-001", "submitted", null),
        status("REQ-20260901-002", "accepted", null),
        status("REQ-20260901-003", "planned", null),
        status("REQ-20260901-004", "planned", "worker-1"),
        ownedEmpty,
        status("REQ-20260901-005", "in-progress", "worker-2"),
        status("REQ-20260901-006", "done", null));
    assertEquals(BatchOperations.operableIds(items, "submitted"), List.of("REQ-20260901-001"));
    assertEquals(BatchOperations.operableIds(items, "accepted"), List.of("REQ-20260901-002"));
    assertEquals(BatchOperations.operableIds(items, "planned"),
        List.of("REQ-20260901-003", "REQ-20260901-007"));
    assertTrue(BatchOperations.operableIds(items, "developing").isEmpty());
    assertTrue(BatchOperations.operableIds(items, "confirming").isEmpty());
    assertTrue(BatchOperations.operableIds(items, "done").isEmpty());
    // null 防御：清单空 / 档位空 → 空集合
    assertTrue(BatchOperations.operableIds(null, "submitted").isEmpty());
    assertTrue(BatchOperations.operableIds(items, null).isEmpty());
  }

  // S10：全量条目命中计数（跨档；空关键词计全量）
  @Test
  public void itemHitCount() {
    List<ItemStatus> items = List.of(
        status("REQ-20260901-001", "submitted", null),
        status("REQ-20260901-002", "accepted", null));
    assertEquals(SearchRules.itemHitCount(items, "REQ-20260901"), 2);
    assertEquals(SearchRules.itemHitCount(items, "t-REQ-20260901-002"), 1);
    assertEquals(SearchRules.itemHitCount(items, "不存在"), 0);
    assertEquals(SearchRules.itemHitCount(items, ""), 2);
    assertEquals(SearchRules.itemHitCount(null, "x"), 0);
  }
}
