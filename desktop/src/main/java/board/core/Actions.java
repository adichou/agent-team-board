package board.core;

import java.util.ArrayList;
import java.util.List;

/** 条目级可用人工操作（按状态与档位派生；编辑/删除仅待接受）。 */
public final class Actions {

  public static final String ACCEPT = "接受";
  public static final String PLAN = "移入计划";
  public static final String UNPLAN = "移出计划";
  public static final String REJECT_ACCEPT = "驳回接受";
  public static final String CONFIRM_DONE = "确认完成";
  public static final String RETURN_PLANNED = "退回已计划";
  public static final String REJECT_DONE = "驳回完成";
  public static final String EDIT = "编辑";
  public static final String DELETE = "删除";

  private Actions() {}

  /** 按条目状态计算可用操作（顺序即界面顺序）。 */
  public static List<String> allowed(BoardItem item) {
    List<String> out = new ArrayList<>();
    if ("submitted".equals(item.status())) {
      out.add(ACCEPT);
      out.add(EDIT);
      out.add(DELETE);
      return out;
    }
    if ("accepted".equals(item.status())) {
      out.add(PLAN);
      out.add(REJECT_ACCEPT);
      return out;
    }
    if ("planned".equals(item.status())) {
      out.add(UNPLAN);
      return out;
    }
    if ("in-progress".equals(item.status())) {
      out.add(CONFIRM_DONE);
      out.add(RETURN_PLANNED);
      return out;
    }
    if ("done".equals(item.status())) {
      out.add(REJECT_DONE);
    }
    return out;
  }
}
