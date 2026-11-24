# REQ-20261124-004 下线详情页「批量执行设置」里的依赖与 Codex 本项模型：删除相关界面、接口、调度逻辑、文案、文档和测试

- 状态：submitted（待人工接受）
- 创建：2026-11-24T01:23:34.203Z

## 描述

### 背景

需求 / Bug 详情页「基本信息」里有一块可展开的「批量执行设置」，包含两项配置：

- **依赖**：给条目勾选前置条目，意思是「前置条目人工验收完成后才自动实施」。
- **Codex 模型**：给单个条目指定模型与推理强度，优先于项目默认设置。

2026-11-24 核查代码后确认这两项已没有实际价值，决定全部下线并删除代码，不保留隐藏入口。

### 现状与问题

- **Codex 模型设置了不生效。** 只有「Codex 后台自动派发」会读取它，而这个功能的入口早已隐藏（REQ-20260908-020：任务模块只剩 AI 分析 / AI 开发 / AI 总结 / AI 翻译四个页签）。现在的「AI 开发」是把提示词复制到会话里执行，模型跟随会话。
- **依赖只在自动领取时生效，容易误解。** 「AI 开发」领取时会跳过前置条目未验收的条目，但手工认领（`/dev 编号`、`atb claim`）和 AI 分析都不检查它，父子归属也不算依赖。
- **本项目没有人用过。** 从未给任何条目配置过依赖或本项模型：本地策略文件 `agent-team-board/runtime/dispatch/policies.json` 自 9 月 6 日生成后一直是空的。

### 规格

**下线后的行为**

1. 详情页不再出现「批量执行设置」整块内容。
2. 「AI 开发」不再区分受依赖阻塞的条目：所有已计划且未认领的条目按创建时间从早到晚领取。面板统计里的「受依赖阻塞」、启动提示里的受阻数、`atb batch create` 输出、`atb batch check` 与 `atb batch brief` 结果里的「依赖受阻 N 项」一并去掉。执行记录里的「受阻」是 worker 上交的受阻回执，属于另一种状态，不在删除范围。
3. 读写条目策略的接口 `GET/POST /api/item/{编号}/policy` 删除，请求按未知接口返回 404。
4. Codex 后台自动派发（存量项目可能仍开着）选单时不再检查依赖，也不再有「依赖阻塞」等待状态；运行模型只取项目设置，不再有「本项指定优先」这一层。「以新配置重试本项」建议保留，新配置只作用于这一次执行，不再写成本条目的设置（设计阶段可调整）。
5. 依赖和本项模型都存在 `runtime/dispatch/policies.json`。下线后不再读写这个文件，派发目录首次创建时也不再新建；已有文件原样保留，其中的旧配置不再产生任何效果。

**需要删除的位置**

以下是按关键词检索到的涉及位置，分析阶段需逐一核对补全：

| 范围 | 删除内容 | 位置 |
| --- | --- | --- |
| 详情页界面 | 依赖多选与搜索、「保存依赖」、Codex 模型表单与「保存本项模型设置」，以及展开时读取、点击时保存的策略接口调用 | `scripts/web/app.js`、`scripts/web/actions/app.mjs`、`scripts/web/actions/items.mjs` |
| AI 开发与 Codex 派发界面 | 「受依赖阻塞」统计、启动提示里的受阻数、「依赖阻塞」等待提示 | `scripts/web/app.js`、`scripts/web/actions/app.mjs`、`scripts/web/actions/tasks.mjs`、`scripts/web/actions/dispatch.mjs` |
| 中英文文案 | 上述界面的全部文案，两种语言同步删除 | `scripts/web/i18n.js` |
| 样式 | 只被这块界面使用的 `.dep-*` 等样式 | `scripts/web/style.css` |
| 接口 | `GET/POST /api/item/{编号}/policy`；批次接口响应里的受阻数 | `scripts/server.mjs` |
| AI 开发领取与统计 | 领取时跳过依赖未完成的条目；建轮、核对、摘要里的受阻数；策略文件读写与初始化 | `scripts/lib/batch.mjs`、`scripts/server.mjs`、`scripts/atb.mjs` |
| Codex 自动派发 | 选单时的依赖检查与「依赖阻塞」等待状态；条目模型策略的读写；按本项模型解析运行模型 | `scripts/lib/scheduler.mjs`、`scripts/lib/dispatch-store.mjs`、`scripts/lib/codex-model-config.mjs` |
| 使用指引 | 「依赖与互斥」一节中关于详情页依赖设置的说明 | `skills/agent-team-board/batch-execution.md` |
| 测试 | 只验证这两项功能的用例，以及只为它们服务的测试辅助代码 | 见下方「测试处理」 |

**不在本单范围（保持不变）**

- 项目级的 Codex 模型设置（「沿用本机配置 / 指定模型」）和已隐藏的「Codex 后台自动派发」本身。本单只删「给单个条目指定模型」这一层。
- 条目的父子归属与计划顺序。
- 任务模块里的执行记录与日志。

**测试处理**

本项目已开启 litenvi。按 AGENTS.md 的约定，分析阶段先在本条目的 `test-cases.md` 列出受影响的用例和修订依据，再修改对应的可执行用例：

- 只验证这两项功能的用例随功能删除。这是规格变更带来的用例修订，需逐条写明依据，不属于放宽断言。
- 只把依赖或本项模型当作准备数据的用例，改写准备数据后保留，原有断言不得放宽。

按关键词检索到涉及的测试文件（分析阶段需逐个核对）：

- `scripts/tests/ui/requirements/requirements-policy.test.mjs`：详情页依赖与本项模型的界面用例。
- `scripts/tests/ui/tasks/` 下的 `dispatch-model-api.test.mjs`、`dispatch-running.test.mjs`、`dispatch-scheduling.test.mjs`、`dispatch-timeout.test.mjs`、`dispatch.test.mjs`。
- `scripts/tests/ui/batch/batch-lifecycle.test.mjs`。
- 测试辅助：`scripts/tests/lib/req-selectors.mjs`、`scripts/tests/lib/dispatch-world.mjs`。

### 界面展示

本次只做删除，没有新增控件、交互和提示。

```text
详情页「基本信息」页签（自上而下）

改动前                                  改动后
- 基本信息（状态、类型、归属、认领者等）    - 基本信息（状态、类型、归属、认领者等）
- 状态提示与操作按钮行                    - 状态提示与操作按钮行
- 下属 Bug 列表（仅需求）                - 下属 Bug 列表（仅需求）
- 批量执行设置（依赖 N 项）    ← 整块删除
    - 搜索框、前置条目勾选列表、「保存依赖」
    - 最近 Zcode / Codex 执行与「查看执行记录」
    - Codex 模型（默认继承项目设置）
        - 配置方式：继承项目设置 / 本项指定
        - 模型、推理强度、「保存本项模型设置」
```

### 待确认

1. 「批量执行设置」里还有不属于这两项功能的内容：「最近 Zcode 执行 / 最近 Codex 执行 · 查看执行记录」和「模型配置待处理」提示。建议随整块一并移除：执行记录仍可在任务模块「AI 开发」查看，「模型配置待处理」在列表行和 Codex 面板上也另有显示。
2. 各项目本地已有的 `runtime/dispatch/policies.json`：建议原样保留、不做清理。它是本地应用数据，不进 git，留着没有影响。

## 验收标准

- [ ] （待补充）
