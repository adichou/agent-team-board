package board.core;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 状态机与人工操作白名单（对齐 core.mjs TRANSITIONS 与 server.mjs boardTransitionAllowed）。
 * 状态机：submitted → accepted → planned → in-progress → done；人工回退边见 TRANSITIONS。
 * 网页/桌面端人工操作白名单不含 accepted → in-progress（该边由 Agent claim 认领触发）。
 */
public final class TransitionRules {

  public static final Map<String, Set<String>> TRANSITIONS = Map.of(
      "submitted", Set.of("accepted"),
      "accepted", Set.of("planned", "in-progress", "submitted"),
      "planned", Set.of("in-progress", "accepted"),
      "pending-alignment", Set.of("in-progress"),
      "in-progress", Set.of("done", "planned"),
      "done", Set.of("in-progress"));

  private static final Set<String> HUMAN_ONLY = Set.of("accepted", "planned", "done");

  public static final List<String> STATES =
      List.of("submitted", "accepted", "planned", "pending-alignment", "in-progress", "done");

  private TransitionRules() {}

  /** 状态机合法边。 */
  public static boolean machineAllowed(String from, String to) {
    return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
  }

  /** 人工（网页/桌面）操作白名单。 */
  public static boolean boardAllowed(String from, String to) {
    if ("submitted".equals(from) && "accepted".equals(to)) {
      return true;
    }
    if ("accepted".equals(from) && "planned".equals(to)) {
      return true;
    }
    if ("planned".equals(from) && "accepted".equals(to)) {
      return true;
    }
    if ("accepted".equals(from) && "submitted".equals(to)) {
      return true;
    }
    if ("in-progress".equals(from) && "done".equals(to)) {
      return true;
    }
    if ("in-progress".equals(from) && "planned".equals(to)) {
      return true;
    }
    return "done".equals(from) && "in-progress".equals(to);
  }

  /** 仅人工可执行的转入状态。 */
  public static boolean humanOnly(String to) {
    return HUMAN_ONLY.contains(to);
  }

  /** 白名单不通过时抛错（认领路径与非法流转分别说明）。 */
  public static void requireBoardAllowed(String from, String to) {
    if (boardAllowed(from, to)) {
      return;
    }
    if ("accepted".equals(from) && "in-progress".equals(to)) {
      throw new AtbException("网页端不承担认领：accepted 条目请由 Agent 执行 atb claim <ID>（自动进入 in-progress）");
    }
    throw new AtbException("网页端不允许 " + from + " → " + to);
  }

  /** 状态机非法流转抛错（消息含合法路径说明，与 Node 同口径）。 */
  public static void requireMachineAllowed(String from, String to) {
    if (!machineAllowed(from, to)) {
      throw new AtbException("非法流转：" + from + " → " + to + "。"
          + "合法路径 submitted → accepted → planned → in-progress → done；"
          + "人工可回退：done → in-progress、accepted → submitted、planned → accepted（移出计划）、"
          + "in-progress → planned（退回已计划）。其中 accepted / planned / done 只能由人工执行。");
    }
  }
}
