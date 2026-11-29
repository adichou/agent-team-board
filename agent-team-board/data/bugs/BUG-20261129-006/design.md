# 设计 — BUG-20261129-006 上报测试报告时不再要求 Agent 填写覆盖率，避免把未测量记成 0%

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：未定位（排查过程：`atb report --coverage` 参数与基本信息页「最近报告」的百分比展示早已存在，登记时未追溯是哪个需求首次引入；AGENTS.md「TDD 与收口」一节与 SKILL.md 的 CLI 速查里仍把 `--coverage N` 写成上报示例，修复时需一并核对并改写）

## 根因分析

登记时的初步观察（修复阶段复核后补充结论）：

1. `atb report` 的 `--coverage` 是 Agent 自报的一个数字，系统不做任何测量，也不校验它是否真的测过。`scripts/lib/core.mjs` 的上报函数只区分「没传」（存空）和「传了数字」（原样保存），0 是合法数字，于是被当成实测值。
2. 批量开发的提示模板（`scripts/lib/batch.mjs`）直接示范 `report <ID> --coverage <N>`，Agent 为了让命令「完整」容易顺手填 0。
3. 基本信息页与 `atb show` 原样展示 `lastReport.coverage`，没有任何「自报、未核实」的标注。

**AI 分析核实（2026-11-29，BUG-20261129-006）**——上面三点经对照代码确认成立，并补充两处更正与若干遗漏位置，供开发修改时逐项核对：

- 引入来源栏提到「AGENTS.md 把 `--coverage N` 写成上报示例」：核实后 **AGENTS.md 里没有** `--coverage` 上报示例，只有 `npm run test:coverage`（实测覆盖率脚本，本单保留）。真正把 `--coverage` 写成上报示例的是 `skills/agent-team-board/SKILL.md`（两处）、`skills/agent-team-board/worker-spec.md`、`skills/agent-team-board/dev-closeout.md`（「测量过才带 `--coverage`」）。
- 第 2 点的提示模板不止 `batch.mjs`：自动派发的执行者提示与续跑提示在 `scripts/lib/scheduler.mjs`，受阻续接提示在 `scripts/lib/batch.mjs`；三处都要去掉 `--coverage`。
- 第 3 点的展示位置：`scripts/web/app.js`（基本信息页「最近报告」一行与上报通知）、`scripts/atb.mjs`（`show` 输出、上报回显、帮助与用法）、`scripts/web/i18n.js` 与 `scripts/lib/cli-registry.mjs`（文案登记，中英文要同步）。
- 第 1 点的保存位置：`i_report` 把数字写进 `lastReport.coverage`、历史记录文本和 test-report.md 的「覆盖率」一行；修复时三处都不应再写数字。`lastReport.coverage` 建议保持 `null`（既有用例 SC-AGENT-04 断言「没测量时为 null」）。
- 修复方案要点（不引入开源库：只是删参数、删展示，没有可复用的第三方能力）：命令层忽略 `--coverage`（兼容旧调用、不报错）；`i_report` 不再接收/保存数字；三处提示词与三份技能文档删掉 `--coverage`；基本信息页只显示时间与框架名；存量状态文件里的旧数字不迁移、不删除，只是不再读取展示。
- 待人工确认的两点见 README「待确认事项」：`--coverage` 非法值是否也静默忽略；旧项目里已复制的 `worker-spec.md` 快照是否刷新。


## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 开发实施记录（2026-11-29，交回分析前的现场）

**引入来源复核**：`git log -S"[--coverage N]"` 显示 `atb report` 的 `--coverage` 参数随早期需求管理模块的合并提交
（6f2ead60，主题带 BUG-20260830-001 等大批单号）一并进入仓库，无法归到单个需求 / Bug——维持「未定位」，不编造单号。
设计前文核实过 AGENTS.md 没有 `--coverage` 上报示例，属实；真正写示例的是 SKILL.md、worker-spec.md、dev-closeout.md。

**已做的改动（保留在条目工作区，分析修订用例后可直接续做）**：

- 命令层：`atb report` 的帮助与用法提示不再列 `--coverage`，上报回显不再带百分比；`--coverage` 仍被解析但任意值都忽略、不报错
  （含越界与非数字——按「参数已无意义就不该让上报失败」处理，与 README 待确认事项 1 的建议一致，请人工确认）。
- `i_report`：不再接收覆盖率，`lastReport.coverage` 固定写 `null`，历史记录固定写「上报测试报告，待人工确认完成」，test-report.md 去掉「覆盖率」一行。
- `atb show`：最近报告行只输出时间与框架名。
- 基本信息页：「最近报告」一行显示时间与框架名（原实现没有框架名，按预期行为补上）；上报通知固定为「⚑ Agent 已上报完成，请人工测试。」，中英文词条同步。
- 三处提示词（`scheduler.mjs` 两处、`batch.mjs` 一处）与三份技能文档删掉 `--coverage`；命令面板选项说明与英文词条同步。

**运行结果**：lint（改动文件）退出码 0；SC-02～SC-08 全部绿灯；两条修订的既有用例 SC-REQ-TABSROW-07、SC-REQ-ASSOC-01 绿灯。
**SC-01 仍红灯，原因是用例自身有问题，不是实现没做到**：用例把条目标题写成「旧版本带覆盖率上报」，又断言 `atb show`
的**整段输出**不含「覆盖率」——而 `show` 第一行必然打印标题，这个词就来自标题。SC-02 同一检查只看「最近报告」那一行，
没有这个问题。建议把 SC-01 的该条断言收窄到「最近报告」行（与 SC-02 同口径），或把夹具标题换成不含「覆盖率」的文字；
其余预期（回显、状态、历史、报告文件）当前实现都已满足。

**分析复核（2026-11-29，refine-22，开发交回后）**：交回意见只有一条（SC-01 断言过宽），对照用例与 `atb show` 的输出核实**成立**，已把断言收窄到「最近报告」行，详见 test-cases.md「用例统计」的修订说明。交回记录里请人工确认的「`--coverage` 非法值静默忽略」仍没有任何人工作答，规格里继续标「待确认」，本轮没有为它新增用例；开发现场按静默忽略实现的部分在得到确认前不算已验收范围。

**开发续做记录（2026-11-29，refine-26 用例复核之后）**：用例 SC-01 的断言已由分析收窄到「最近报告」一行，工作区里停放的开发实现没有再改动任何业务代码（只保留分析修订的用例与文档）。本轮在条目工作区重新验证：

- 全量 lint：`npx eslint . --max-warnings 0`，退出码 0。
- 本单三个测试文件（bin/agent、ui/requirements、ui/tasks 的 report-coverage 用例）共 9 条，全部通过。
- 受影响的既有用例 SC-REQ-TABSROW-07、SC-REQ-ASSOC-01 各 1 条，通过；护栏 SC-AGENT-04（不带覆盖率上报后 `lastReport.coverage === null`）1 条，通过。
- 未测量覆盖率，不报告数字。

仍未决：`--coverage` 非法值（越界、非数字）目前按静默忽略实现，等人工确认口径（README 待确认事项 1），确认前不算已验收范围。

## 风险与边界
