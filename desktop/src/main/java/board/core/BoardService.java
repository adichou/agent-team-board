package board.core;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** 看板聚合（对齐 server.mjs /api/board：徽标装配 + 项目三态；boardRoot/projectRoot 可空）。 */
public class BoardService {

  /** 看板载荷（noProject：无已选项目；initialized：板根是否已初始化）。 */
  public record BoardPayload(boolean noProject, boolean initialized, java.nio.file.Path boardRoot,
      java.nio.file.Path projectRoot, String generatedAt, List<BoardItem> items) {}

  /** 载入看板。 */
  public BoardPayload loadBoard(java.nio.file.Path projectRoot) {
    if (projectRoot == null) {
      return new BoardPayload(true, false, null, null, nowIso(), List.of());
    }
    java.nio.file.Path boardRoot = BoardPaths.boardRootFrom(projectRoot);
    if (boardRoot == null) {
      return new BoardPayload(false, false, null, projectRoot, nowIso(), List.of());
    }
    ItemRepo repo = new ItemRepo(Clock.systemUTC(), new HoldStore(Clock.systemUTC()));
    return new BoardPayload(false, true, boardRoot, projectRoot, nowIso(),
        decorate(repo.listItems(boardRoot), boardRoot));
  }

  private static String nowIso() {
    return Instant.now(Clock.systemUTC()).toString();
  }

  /**
   * 状态列表 → 看板行。徽标：accepted → refineState（无记录按未完善）；holding → 待决概要；
   * 需求 → 内嵌子 Bug 计数（经目录嵌套关系聚合）。
   */
  public static List<BoardItem> decorate(List<ItemStatus> items, java.nio.file.Path boardRoot) {
    Map<String, List<ItemStatus>> childBugs = new HashMap<>();
    for (ItemStatus st : items) {
      if (!"bug".equals(st.type)) {
        continue;
      }
      try {
        ItemRepo.ResolvedItem resolved = ItemRepo.resolve(boardRoot, st.id);
        if (resolved.nested()) {
          String parent = resolved.dir().getParent().getParent().getFileName().toString();
          childBugs.computeIfAbsent(parent, k -> new ArrayList<>()).add(st);
        }
      } catch (AtbException ignored) {
        // 目录缺失（并发删除）：不计入
      }
    }
    HoldStore holds = new HoldStore(Clock.systemUTC());
    List<BoardItem> out = new ArrayList<>();
    for (ItemStatus st : items) {
      String refineState = "accepted".equals(st.status) ? RefineStates.displayStateOf(boardRoot, st.id) : null;
      BoardItem.HoldBadge badge = null;
      HoldStore.HoldRecord hold = holds.activeOf(boardRoot, st.id);
      if (hold != null) {
        badge = new BoardItem.HoldBadge(HoldStore.unansweredCount(hold), hold.questions.size(),
            hold.declaredAt, hold.declaredBy, hold.runId);
      }
      List<String> bugIds = new ArrayList<>();
      int openBug = 0;
      if ("requirement".equals(st.type)) {
        for (ItemStatus bug : childBugs.getOrDefault(st.id, List.of())) {
          bugIds.add(bug.id);
          if (!"done".equals(bug.status)) {
            openBug++;
          }
        }
      }
      out.add(new BoardItem(st.id, st.type, st.title, st.status, st.owner, st.createdAt, st.updatedAt,
          st.agentCompletedAt, st.lastReport, refineState, badge, bugIds, bugIds.size(), openBug));
    }
    return out;
  }
}
