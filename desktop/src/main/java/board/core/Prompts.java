package board.core;

import java.util.List;

/**
 * AI 快捷入口提示词（与 Node 端 generatePrompt / buildRefinePrompt 同文：
 * 静态段在前 + 尾部运行参数区；模型跟随行与 autoPlan 分态约束段收敛尾部）。
 */
public final class Prompts {

  public static final String FOLLOW_SESSION_PROMPT_LINE =
      "子代理模型与智能/推理档位：跟随主调度会话——启动每个子代理时，其模型与智能/推理档位必须与当前主调度会话保持一致："
          + "执行端支持显式指定时显式传入与会话一致的值，"
          + "不支持的执行端不另行指定、依赖子代理默认继承主会话配置；"
          + "不得改用其他静态值，也不得落到与主会话不同的默认档。";

  public static final String REFINE_SCHEDULER_KEEP_ACCEPTED_LINE =
      "硬性约束：条目全程保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；";

  public static final List<String> REFINE_SCHEDULER_AUTO_PLAN_LINES = List.of(
      "硬性约束：完善期间条目保持 accepted（已接受）；不要修改业务源码；不要修改条目 status.json；",
      "不要执行 atb status（改条目状态仅限人工与系统）；本轮已开启「完善完成后自动转入计划」：",
      "子代理 refine done 回执核验通过后，系统（非 Agent）会自动把条目 accepted → planned（回显「已自动转入计划」）；",
      "看到该输出或条目变为 planned 均属预期系统行为，不要据此暂停、中止或等待人工确认——照常 refine check，",
      "nextAction=continue 时继续派发下一个子代理；");

  public static final String REFINE_UI_DEMO_QUALITY =
      "单文件 html（内联 CSS/JS）、无外网依赖、无构建步骤、浏览器直接打开可交互，"
          + "覆盖界面布局/交互行为/状态反馈（正常/空/加载/失败等状态切换；深浅色适配可选，ASCII 线框仅作可选补充）";

  public static final List<String> REFINE_BUG_DOC_LINES = List.of(
      "   design/test-cases 留待开发阶段；Bug 补现象/复现步骤/期望行为/验收说明——涉及 UI 的 Bug",
      "   （现象为界面问题或修复会改动界面）同样须提供界面展示：界面展示节链接 ./ui-demo.html",
      "   并在条目目录创建 ui-demo.html 可交互演示，质量门槛同需求：" + REFINE_UI_DEMO_QUALITY + "，",
      "   演示建议对照展示缺陷现象与期望修复后状态（如通过状态切换/开关对比）；");

  public static final String REFINE_DEMO_PERMIT_LINE =
      "不要调用 claim/report、不要写 test-report.md、不要 git commit；只编辑条目目录下 markdown（涉及 UI 的需求或 Bug 可另建约定的 ui-demo.html）。";

  private Prompts() {}

  /** AI 开发调度提示词（对齐 batch.mjs generatePrompt，modelSource=follow 口径）。 */
  public static String devSchedulerPrompt(String projectRoot, String workerSpecPath, String atbPath) {
    return String.join("\n", List.of(
        "你是当前项目的 AI 开发调度员，只负责派发与接收短回执。",
        "每轮新启动一个子代理，按执行规范领取当前队列中最早的一个可实施条目，认领、实施、测试并上报。",
        "实时取单：每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项；运行中新移入计划的条目立即可领取，无需任何并入操作；实时队列取空即本轮结束。",
        "每个子代理只做一项；子代理会话命名统一为：<条目编号>（与主调度会话区分）。",
        "同一时间只运行一个；不要让子代理再派发子代理。",
        "只传项目根与规范路径，不复制本会话的历史实施记录。",
        "",
        "完整需求、代码、测试日志、报告均由子代理按需读取或落盘。",
        "主会话只接收规定的短回执，并调用最小核对入口（命令见运行参数）。",
        "nextAction=continue 时启动下一个新子代理；stop 时结束；",
        "needs_attention 时说明简短原因和记录入口，等待人工处理。",
        "不要重复读取全队列、完整报告，不逐项输出长总结，不高频轮询。",
        "收尾只给本轮计数和异常入口。不得代替人工接受需求或确认完成。",
        "",
        "运行参数（随项目与任务变化，命令占位符以本区实际值为准）：",
        "项目：" + projectRoot,
        "执行规范：" + workerSpecPath,
        "调度核对入口：node " + atbPath + " batch check --dir " + projectRoot,
        FOLLOW_SESSION_PROMPT_LINE));
  }

  /** AI 分析调度提示词（对齐 refine-store.mjs buildRefinePrompt）。 */
  public static String refineSchedulerPrompt(String projectRoot, String atbPath, boolean autoPlan,
      boolean includeModelLine) {
    List<String> lines = new java.util.ArrayList<>(List.of(
        "你是当前项目的 AI 分析调度员，只负责派发与接收短回执。",
        "在当前项目的 Agent 会话中执行本提示词：可同时展开最多 3 个子代理并行完善，各自领取不同的已接受条目补全文档。",
        "实时取单：任一子代理回执后立即核对（refine check），在途不足 3 且队列有余即补派下一项（需求优先、最旧优先）；运行中新接受的单立即可领取，无需任何并入操作；实时队列取空即本轮结束。",
        "子代理会话命名统一为：<条目编号>（与主调度会话区分）。",
        "每个子代理只做一项、只领取一项；同时最多 3 个子代理并行、各自领取不同条目；不要让子代理再派发子代理。",
        "CLI 约定：atb 指 node 运行参数「CLI 入口」给出的命令（下同）。",
        "",
        "子代理流程（每项一个）：",
        "1. 领取：atb refine next --by refine-<序号> --dir <项目根>",
        "   （返回条目、目录、缺失原因；返回 busy（在途已达 3，等待回执）或 stop 时按提示结束本轮，把提示返回主会话）",
        "   领取/回执命令在子代理会话内执行（工作目录用 --dir 指定）。",
        "2. 阅读条目现有说明与项目代码/文档，直接编辑条目目录下的 markdown 补全：",
        "   需求只补 README：描述 + 验收标准；涉及 UI 时须含界面布局、交互行为、状态反馈与界面展示——",
        "   界面展示节保留布局/交互/状态反馈的文字说明并链接 ./ui-demo.html，同时在条目目录创建 ui-demo.html",
        "   可交互演示：" + REFINE_UI_DEMO_QUALITY + "；"));
    lines.addAll(REFINE_BUG_DOC_LINES);
    lines.addAll(List.of(
        "   项目里查不到的事实一律写「待确认」，不要编造。",
        "3. 回执：atb refine done <RUN-ID> --summary \"<补全要点>\"（须真实改过文档）；",
        "   无法完善用 atb refine fail <RUN-ID> --reason \"<短句>\"；认领冲突用 atb refine release。",
        "   遇到必须人工确认的问题用 atb refine hold <RUN-ID> --reason \"<短句>\" --question \"<问题>\"：",
        "   声明后队列暂停、人工看板作答确认后答案随续跑回传（REQ-20260914-001）。",
        REFINE_DEMO_PERMIT_LINE,
        "4. 主会话核对：atb refine check --dir <项目根>",
        "   nextAction=continue 时在途不足 3 且队列有余，补派下一个子代理；needs_attention 时等待在途子代理回执后再核对；stop 时结束。主会话只接收规定的短回执，不复制子代理的完整文档内容。",
        "",
        "运行参数（随项目与任务变化，命令占位符以本区实际值为准）：",
        "项目根：" + projectRoot,
        "CLI 入口：node " + atbPath));
    if (includeModelLine) {
      lines.add(FOLLOW_SESSION_PROMPT_LINE);
    }
    lines.add("条目状态约束：");
    lines.addAll(autoPlan ? REFINE_SCHEDULER_AUTO_PLAN_LINES : List.of(REFINE_SCHEDULER_KEEP_ACCEPTED_LINE));
    return String.join("\n", lines);
  }
}
