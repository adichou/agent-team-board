package board.core;

import java.time.ZonedDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/** 条目文档模板（与 core.mjs reqReadme/reqDesign/reqTestCases/bugReadme/bugDesign 逐字对齐）。 */
public final class Templates {

  private static final String OPEN_SOURCE_RULE = """
      **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
      （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
      且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
      MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
      强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
      引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
      未使用开源库的条目不创建该文件。""";

  private Templates() {}

  private static String iso(java.time.Instant at) {
    return DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(ZonedDateTime.ofInstant(at, ZoneOffset.UTC));
  }

  public static String reqReadme(String id, String title, String description, java.time.Instant at) {
    return "# " + id + " " + title + "\n\n"
        + "- 状态：submitted（待人工接受）\n"
        + "- 创建：" + iso(at) + "\n\n"
        + "## 描述\n\n" + (description == null || description.isEmpty() ? "（待补充）" : description) + "\n\n"
        + "## 验收标准\n\n- [ ] （待补充）\n";
  }

  public static String reqDesign(String id, String title) {
    return "# 设计 — " + id + " " + title + "\n\n"
        + "> 由 Agent 在 /dev 开发前补充，人可随时批注。\n\n"
        + "## 背景\n\n## 方案\n\n（技术选型、接口设计、影响面）\n\n"
        + OPEN_SOURCE_RULE + "\n\n## 风险与边界\n";
  }

  public static String reqTestCases(String id, String title) {
    return "# 测试用例 — " + id + " " + title + "\n\n"
        + "> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。\n\n"
        + "| # | 用例 | 优先级 | 结果 |\n| -- | ---- | ------ | ---- |\n";
  }

  public static String bugReadme(String id, String title, String description, java.time.Instant at) {
    return "# " + id + " " + title + "\n\n"
        + "- 状态：submitted（待人工接受）\n"
        + "- 归属：独立 Bug（引入来源见 design.md）\n"
        + "- 创建：" + iso(at) + "\n\n"
        + "## 现象\n\n" + (description == null || description.isEmpty() ? "（待补充）" : description) + "\n\n"
        + "## 复现步骤\n\n1.\n\n## 期望行为\n";
  }

  public static String bugDesign(String id, String title) {
    return "# 设计 — " + id + " " + title + "\n\n"
        + "> 由 Agent 在 /dev 开发前补充，人可随时批注。\n\n"
        + "## 引入来源（源单）\n\n"
        + "本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：\n\n"
        + "- 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）\n"
        + "- 引入来源：未定位（排查过程：…）\n"
        + "- （登记时暂空：尚未排查）\n\n"
        + "## 根因分析\n\n## 方案\n\n"
        + OPEN_SOURCE_RULE + "\n\n## 风险与边界\n";
  }
}
