# 测试用例 — BUG-20261211-007 atb rename --desc 更新需求说明后，README 描述一节重复追加旧说明而不是整体替换

> TDD 流程：开发阶段先在这里登记可执行用例（code-ref-js 引用）并跑红，再实现代码跑绿。
> 本阶段（AI 分析，2026-12-11）：4 条用例全部为本轮新登记的可执行用例，已按真实 CLI 入口跑出有效断言红灯（缺陷行为未实现，红灯逐条见下方「执行结果」）。

## 用例统计

总数 4 条，全部为本轮新登记红灯用例，按预期行为分组（README「### EXPECT-01 / EXPECT-02」）：

| 预期行为 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 说明整体替换 | SC-01、SC-02、SC-03 | 3 | scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs：testBugDescReplacedWholeBySuccessiveRenames、testReqDescReplacedWholeBySuccessiveRenames、testRepeatedSameDescRejectedWithoutRewrite |
| EXPECT-02 单次调用后结构正确 | SC-04 | 1 | 同文件：testSingleRenameKeepsSectionsUnique |

- 真实行为用例 4 条（均为黑盒 CLI 用例），无未实现占位；未覆盖范围：`atb rename` 无 `--desc` 的纯改标题路径（与本缺陷无关，既有口径不涉及描述节）、网页编辑弹窗保存（与 CLI 共用 i_editItem，缺陷与修复同步影响两端，本单以 CLI 为被测入口，UI 端行为由同一实现保证）。
- **用例影响说明（既有用例排查）**：全仓既有测试无一依赖本缺陷行为，本轮无用例需要修改或删除。核查范围与依据：
  - 直接覆盖 `i_editItem` / `f_writeDescriptionSection` / `f_readDescriptionSection` 的既有可执行用例为 0（全仓 scripts/tests grep 核实）。
  - 覆盖编辑保存的既有用例为 UI 侧 scripts/tests/ui/requirements/requirements-edit.test.mjs（SC-REQ-EDIT-03 等）：其说明输入为无二级标题的两行文本，断言「描述节整体替换 + 验收标准节保留」在缺陷行为与修复后均成立，不受影响、不修订。
  - `atb new` 的 scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs 只断言单行无二级标题描述的写入，不受影响、不修订。
- **修订说明（2026-12-12，分析轮，仅 SC-01）**：SC-01 的「预期 0 基线」读取与计数断言原装配在第二次 `rename` 之后，与断言注释自述的时点「第一次更新后」不符，属用例装配错误——按缺陷行为「第一版恰好一次」才可能通过，修复后第二次更新已整体替换、终态计数必为 0，与同用例后文「第一版零残留（期望 0）」断言内部矛盾，用例永远无法转绿。修订把该读取与断言移到两次 `rename` 之间（读到的才是「第一次更新后」的状态），断言文案与期望值一字不改，其余三例不动。
- **装配说明**：测试文件在 bin 分区（scripts/tests/bin/tasks/），被测入口为 package.json bin 声明的 atb 命令；沿用既有 CLI 黑盒装配——litenvi 内存世界（lite-fs 与 lite-child_process 逐例显式 t_mock，仓库根与 litenvi-node 源码排除在卷外），atb 经 `npm install -g` 安装到内存卷后以虚拟子进程执行；观测面为条目 README.md 直读。调用 helper 链：spawn → tests/lib/installed-atb.mjs 的 i_installedAtbEnv（虚拟 npm 安装 atb 并提供 PATH）→ 虚拟 atb 子进程。
- **通道说明**：说明文本经 `--desc <文本>` 参数传入而非 `--desc -` 标准输入——lite 世界虚拟 bin 命令不承接流式 stdin；两条通道在 CLI 层汇入同一条 `i_editItem` 写回路径，README「复现步骤」第 2 步的 stdin 用法换成参数形式不影响被测行为。
- **执行命令（逐文件）**：`node --test scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs`。
- **执行结果（2026-12-11，分析阶段）**：4 条全部红灯——SC-01/SC-02「第一版现象不应残留 1 !== 0」；SC-03「重复提交应被拒绝（退出码应为非 0）」（实际退出码 0 且 README 变化）；SC-04「## 问题现象 应恰好一次 2 !== 1」。均为有效断言失败（旧说明残留 / 误写现场可见于断言消息），非装配错误；`npx eslint` 与 `npm run lint` 全仓 0 错 0 警。

## 具体用例

### EXPECT-01 说明整体替换

#### 正常流程

##### SC-01 Bug 连续两次更新说明只保留最后一版

- 对应预期行为：EXPECT-01（README「### EXPECT-01」原文：每次执行 rename --desc 后，README 描述一节只保留本次传入的说明，上一次的说明被完整替换）；即「## 复现步骤」的回归用例。
- 前置数据：内存卷看板 + 一条待接受 Bug（登记描述为无二级标题占位句）。
- 真实入口操作：`atb rename <ID> "第一次更新" --desc <第一版说明>`，随后 `atb rename <ID> "第二次更新" --desc <第二版说明>`；两版说明均含「## 问题现象 / ## 复现步骤 / ## 预期行为 / ### 待确认」结构，标记字样互相区分（第一版 / 第二版）。
- 明确预期：两次命令退出码 0 且回显已编辑；第二版各标记恰好出现一次；第一版各标记（现象 / 步骤 / 预期 / 待确认）零残留；「## 现象」「## 期望行为」各保留一份。
- 修订依据（2026-12-12）：「预期 0 基线」的 `afterFirst` 读取与「第一版现象恰好一次」计数断言，原装配在第二次 `rename` 之后，与断言注释自述时点「第一次更新后」不符，属用例装配错误（缺陷行为下才可能通过，与「第一版零残留」断言内部矛盾）；已移到两次 `rename` 之间，断言文案与期望值不变。
- 独立观测：条目 README.md 全文直读 + 标记计数（不经返回值互证）。
- 实际文件 / 方法：scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs；testBugDescReplacedWholeBySuccessiveRenames。

```code-ref-js
{"path": "scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs", "method": "testBugDescReplacedWholeBySuccessiveRenames"}
```

##### SC-02 需求连续两次更新说明只保留最后一版

- 对应预期行为：EXPECT-01（同上原文）；用户报告的入口是待接受需求，README 描述节为「## 描述」、模板尾节为「## 验收标准」。
- 前置数据：内存卷看板 + 一条待接受需求（登记描述为无二级标题占位句）。
- 真实入口操作：`atb new req` 后连续两次 `atb rename <ID> <新标题> --desc <说明>`，分别写入第一版、第二版说明。
- 明确预期：第二版各标记恰好一次；第一版标记零残留；「## 描述」「## 验收标准」各保留一份。
- 独立观测：条目 README.md 全文直读 + 标记计数。
- 实际文件 / 方法：scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs；testReqDescReplacedWholeBySuccessiveRenames。

```code-ref-js
{"path": "scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs", "method": "testReqDescReplacedWholeBySuccessiveRenames"}
```

#### 异常 / 边界流程

##### SC-03 重复提交同一份说明不再重复写入

- 对应预期行为：EXPECT-01 的幂等面（README「### EXPECT-01」第 2 条：重复提交同一份说明时按既有契约拒绝保存，退出码非 0、输出含「无变化」，README 逐字节一致）。
- 前置数据：一条待接受 Bug，已用 rename --desc 写入含二级标题的说明（首次更新）。
- 真实入口操作：以完全相同的说明再次执行 `atb rename <ID> --desc <同一份说明>`（标题省略，走「带 --desc 时标题可省略」既有口径）。
- 明确预期：第二次命令非 0 退出且输出含「无变化」；README 与首次更新后逐字节一致，不新增副本。当前实现把当前说明误读为空（节边界落在说明第一个内部二级标题上），误判「有变化」照常重写并叠加副本，退出码 0——红灯落点。
- 独立观测：README 全文直读与首调后快照逐字节比对 + 命令退出码 / 输出。
- 实际文件 / 方法：scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs；testRepeatedSameDescRejectedWithoutRewrite。

```code-ref-js
{"path": "scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs", "method": "testRepeatedSameDescRejectedWithoutRewrite"}
```

### EXPECT-02 单次调用后结构正确

#### 正常流程

##### SC-04 已含二级标题的说明单次更新后各节唯一

- 对应预期行为：EXPECT-02（README「### EXPECT-02」原文：说明内部的二级标题不被当成描述一节的结束，新说明完整写入，三级标题行原样保留；旧说明片段不留在新说明之后；各二级标题数量正确）。
- 前置数据：一条待接受 Bug，其 README 现象一节预置为含二级标题的第一版说明（模拟分析流程写入的现场，属初始条件播种：直接改写条目 README 的「（待补充）」占位句，不代替任何业务步骤）。
- 真实入口操作：单次 `atb rename <ID> "第二次更新" --desc <第二版说明>`。
- 明确预期：命令成功；「## 问题现象」「## 预期行为」各恰好一次、「## 复现步骤」恰两次（第二版说明自带一次 + 模板尾节一次）；第二版说明完整写入且「### 待确认」及内容保留；第一版标记零残留；「## 现象」「## 期望行为」各一份。当前实现把第一版首个内部二级标题当成节结束、旧说明整体保留在后——各标题计数 2≠1，红灯落点。
- 独立观测：条目 README.md 全文直读 + 标题行计数。
- 实际文件 / 方法：scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs；testSingleRenameKeepsSectionsUnique。

```code-ref-js
{"path": "scripts/tests/bin/tasks/rename-desc-replace-bug-20261211-007.test.mjs", "method": "testSingleRenameKeepsSectionsUnique"}
```
