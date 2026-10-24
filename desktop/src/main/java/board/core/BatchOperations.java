package board.core;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** 批量人工操作（仅当前档内勾选项逐项执行；逐项成功/失败，部分失败不谎报全成功）。 */
public final class BatchOperations {

  /** 批量操作类型。 */
  public enum Op {
    ACCEPT("accepted"),
    PLAN("planned"),
    UNPLAN("accepted"),
    REJECT_ACCEPT("submitted");

    private final String targetStatus;

    Op(String targetStatus) {
      this.targetStatus = targetStatus;
    }

    /** 目标状态。 */
    public String targetStatus() {
      return targetStatus;
    }
  }

  /** 单项结果。 */
  public record BatchOpResult(String id, boolean ok, String error) {}

  /**
   * 当前档可操作全集（REQ-20260908-027 全选口径，对齐浏览器 operableInCurrentLane /
   * implCandidates）：待接受档 = 全部待接受；已接受档 = 全部已接受；已计划档 = 已计划
   * 且无 owner（已认领单不可移出计划）；其余档无可勾选条目（空集合）。
   */
  public static List<String> operableIds(List<ItemStatus> items, String lane) {
    if (items == null) {
      return List.of();
    }
    return switch (lane == null ? "" : lane) {
      case "submitted" -> items.stream().filter(it -> "submitted".equals(it.status))
          .map(it -> it.id).toList();
      case "accepted" -> items.stream().filter(it -> "accepted".equals(it.status))
          .map(it -> it.id).toList();
      case "planned" -> items.stream()
          .filter(it -> "planned".equals(it.status) && (it.owner == null || it.owner.isEmpty()))
          .map(it -> it.id).toList();
      default -> List.of();
    };
  }

  /** 批量结果。 */
  public record BatchOutcome(List<BatchOpResult> results, int succeeded, int failed) {}

  private BatchOperations() {}

  /** 执行批量操作（expectedLane：当前档位，非本档跳过并说明；空选择拒绝）。 */
  public static BatchOutcome execute(Path boardRoot, Op op, List<String> ids, String expectedLane) {
    if (ids == null || ids.isEmpty()) {
      throw new AtbException("批量操作至少勾选一项（当前档位内）");
    }
    ItemRepo repo = new ItemRepo(java.time.Clock.systemUTC(), new HoldStore(java.time.Clock.systemUTC()));
    List<BatchOpResult> results = new ArrayList<>();
    int succeeded = 0;
    int failed = 0;
    for (String id : ids) {
      try {
        ItemStatus st = ItemRepo.resolveStatus(boardRoot, id).read();
        if (!Lanes.laneOf(st).equals(expectedLane)) {
          failed++;
          results.add(new BatchOpResult(id, false, "不在当前档位（" + Lanes.label(expectedLane) + "），已跳过"));
          continue;
        }
        repo.setStatus(boardRoot, id, op.targetStatus(), "board", null, false);
        succeeded++;
        results.add(new BatchOpResult(id, true, null));
      } catch (AtbException e) {
        failed++;
        results.add(new BatchOpResult(id, false, e.getMessage()));
      }
    }
    return new BatchOutcome(results, succeeded, failed);
  }
}
