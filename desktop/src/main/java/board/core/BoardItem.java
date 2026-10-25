package board.core;

import java.util.List;

/** 看板行（状态 + 徽标 + 子 Bug 概要；由 BoardService 装配）。 */
public record BoardItem(
    String id,
    String type,
    String title,
    String status,
    String owner,
    String createdAt,
    String updatedAt,
    String agentCompletedAt,
    ItemStatus.LastReport lastReport,
    String refineState,
    HoldBadge holdBadge,
    List<String> bugs,
    int bugCount,
    int openBugCount) {

  /** 待决徽标概要。 */
  public record HoldBadge(int unanswered, int total, String declaredAt, String declaredBy, String runId) {}

  /** 原始状态视图（档位派生等用）。 */
  public ItemStatus toStatus() {
    ItemStatus st = new ItemStatus();
    st.id = id;
    st.type = type;
    st.title = title;
    st.status = status;
    st.owner = owner;
    st.createdAt = createdAt;
    st.updatedAt = updatedAt;
    st.agentCompletedAt = agentCompletedAt;
    return st;
  }
}
