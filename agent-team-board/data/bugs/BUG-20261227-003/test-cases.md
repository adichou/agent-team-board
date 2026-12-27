# 测试用例 — BUG-20261227-003 全量测试红灯：引用块缺 method 字段时只报写法不合规，不再写明规格编号与不可解析

## 用例统计

- **总数：4 条本单红灯用例**（真实 atb CLI + 内存 Git 世界，mock agent 驱动；环境边界用 litenvi-node 的内存卷与命令门面承载），文件为 `scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs`。
- **按预期行为分组**：
  - **EXPECT-01 上报三入口：坏块拦下时保留规格映射信息**：SC-01（试运行）、SC-02（正式上报）、SC-03（run receipt 回执）。
  - **EXPECT-02 分析回执同口径**：SC-04（refine done，领取时已有的坏块）。
- **用例影响**：新增 4 / 修订既有用例 0。 REQ-20260916-008 的用例 1.5 是本单红灯的直接来源，但按 design.md「查证与口径」的结论（改法 B）**一字不动**——修复后它自然转绿，见文末「既有用例影响与修订留档」。
- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `bin/` 分区——经 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`，内部执行真实 atb CLI）装配，用 `agent.run(['report', …])` / `agent.run(['run', 'receipt', …])` / `agent.run(['refine', …])` 触发 CLI；夹具用 `i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`）搭内存 Git 世界与 dev 基线。不 Mock 自研业务逻辑：坏引用块用「缺 method 字段的合法 JSON」形状写入条目用例文档（与 REQ-20260916-008 用例 1.5 的坏块形状一致），拦下与否由真实登记检查、规格映射判定与引用核验给出。
- **登记时实测（条目工作区，dev 现状即缺陷现状，2026-12-27 分析轮）**：
  - 现状复核：`node --test scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs` → `# tests 24 · # pass 23 · # fail 1`，退出码 1，唯一红灯是 1.5（与登记一致；工作区需先按收口核验同款做法把 `node_modules` 链到主仓那份，否则出现 ESLint 无法启动的环境性失败）。
  - 本单用例：`node --test scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs` → `# tests 4 · # pass 0 · # fail 4`，退出码 1。四例的装配基线断言（认领 / 上报 / 领取成功）与 BUG-20261226-004 要素断言（`test-cases.md`、`引用块 1`、`写法不合规`、`"path"`）全部先通过，红灯都落在同一条业务断言「应写明规格编号与『没有专用用例』判定」上——四个入口的实际输出只有写法不合规文案（SC-03 为「用例登记检查未通过，已拦下回执」，SC-04 为「测试引用核验未通过」），规格编号、「不可解析」、豁免标准形态三要素全部缺失，与本单新行为一一对应。修复后四例应全部转绿。
  - `npm run lint`（工作区全量）→ 0 错误 0 警告（退出码 0）。
- **未覆盖范围（如实说明）**：
  - **「坏块 + 条目有说明块」「坏块 + README 无编号规格」时只报写法不合规、不叠加映射问题行**：护栏性边界（映射核对本就通过或无操作），当前 dev 已是该行为；由 BUG-20261226-004 的 SC-04 至 SC-06（世界无编号规格）与 REQ-20260916-008 既有用例（坏块不涉及）护栏，开发自测复核，本单不登记。
  - **坏块修正后重新上报成功**：恢复路径由 BUG-20261226-004 SC-04 覆盖（把坏块改成合法 JSON 后上报退出 0），本单不重复登记。
  - **V1 / 清单未声明 litenvi 的项目**：用例登记检查整体不适用（skip），本单契约随之不检查，属既有口径，不改、不登记。
  - **合回前验证的坏块跳过（worktree-verification）**：不受本单影响，BUG-20261226-004 SC-01 已覆盖。

### 场景登记

- SCEN-01 上报世界 SPEC-01 条目只有坏引用块（缺 method）、无说明块，`atb report --dry-run`（对应：EXPECT-01 SC-01）
- SCEN-02 同场景执行正式 `atb report`（对应：EXPECT-01 SC-02）
- SCEN-03 全绿文档上报成功后把用例文档改坏（换坏引用块并删说明块），交 `run receipt reported`（对应：EXPECT-01 SC-03）
- SCEN-04 领取时用例文档已带坏引用块的分析条目，`refine next` 后交 `refine done`（对应：EXPECT-02 SC-04）

### 待人工确认

- 无。修复口径已按可核实证据定为「改法 B」（BUG-20261226-004 拦截保留 + 拦下信息补回 REQ-20260916-008 要素，旧用例 1.5 不动），证据链见 design.md「查证与口径」。同源重复单 BUG-20261227-002 是否撤单由人工决定，不阻塞本单。

## 既有用例影响与修订留档

本单的规格影响点：坏块拦截与规格映射判定的衔接（`scripts/lib/case-registration.mjs` 的坏块分支、`scripts/lib/batch.mjs` 的回执检查顺序、`scripts/atb.mjs` 的 report 检查顺序、`scripts/lib/refine-verification.mjs` 的 `f_references`）。反查断言依赖这条链路上消息内容的既有用例：

| 测试文件 | 用例 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs | 1.5 引用块登记内容不可解析时仍拦下 | 受影响，**保留不动** | 它断言的三要素正是本单要求恢复的契约；修复后转绿。修订断言迁就新文案属于「改法 A」，已被 design.md 证据否决 |
| 同上文件其余 23 例 | 1.1～1.8、2.x、3.x、4.x | 不受影响 | 装配的引用块全部合法（1.5 是唯一坏块用例），不触发坏块拦截分支；登记时实测 23 例全绿 |
| scripts/tests/bin/tasks/mergeback-bad-code-ref-bug-20261226-004.test.mjs | SC-01 至 SC-06 | 不受影响 | 六例世界里的条目 README 均无带编号规格（`# REQ-…` 单行标题），规格映射核对为空操作，合并反馈后输出不变；其断言（拦下、含「引用块 1」与 `"path"`、合回成功、堆栈留痕、点名清单）与本单要求同向 |
| scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs、refine-verification-req-20261124-002.test.mjs | 领取时已有引用块的免核验、引用核验各场景 | 不受影响 | 全文检索无「写法不合规 / 缺 method」坏块夹具（登记时 grep 核实），合法块的免核验口径不变 |
| scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs | 用例登记检查各场景 | 不受影响 | 夹具引用块均为合法 JSON，不触发坏块分支；「有未登记开发新增用例」时先报登记问题、不做映射核对的既有顺序本单不改 |

## 具体用例

### EXPECT-01 上报三入口：坏块拦下时保留规格映射信息

预期原文：条目用例文档里有写法不合规的 code-ref 引用块（不是合法 JSON，或缺 path / method 字段），且对应规格条目因此构成「没有专用用例」（条目内没有 `##### SC-数字` 说明块）时，`atb report --dry-run`（只读试运行）、`atb report`（正式上报，写报告改状态之前）、`atb run receipt --result reported`（批量/loop 回执，运行不记 reported、不自动提交）三个入口的拦下信息必须同时含：①BUG-20261226-004 EXPECT-04 的全部要素——点名文档（test-cases.md）、第几个引用块、原因与正确写法（键与值都加双引号的 JSON，含 "path" 与 "method"）；②REQ-20260916-008 SPEC-1/SPEC-3 的全部要素——规格编号（`规格 SPEC-xx 没有专用用例`）、「登记内容不可解析」说明、豁免标准形态（`豁免专用用例：理由`）。被拦下时不产生上报或完成留痕——既有口径不变。验收：对「坏块 + 无说明块」条目执行三个入口，命令均非 0 退出且两组要素齐全；坏引用块全部合法、规格条目齐全时照常上报（BUG-20261226-004 与 REQ-20260916-008 既有用例全绿）。

#### 正常流程

##### SC-01 试运行拦下坏引用块时同时写明规格编号与不可解析

- 对应预期：EXPECT-01。
- 前置：上报世界里 SPEC-01 条目只有坏引用块（缺 method 字段的合法 JSON）、条目范围内没有说明块；认领成功。
- 真实入口操作：`atb report --dry-run`。
- 明确预期：试运行非 0 退出；输出同时含 `test-cases.md`、`引用块 1`、`写法不合规`、带双引号的 `"path"`（004 要素），以及 `规格 SPEC-01 没有专用用例`、`不可解析`、`豁免专用用例：理由`（008 要素）。登记时实测红灯落在「应写明规格编号与『没有专用用例』判定」，实际输出只有写法不合规文案。
- 实际文件/方法：`scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs` 的 `testDryRunBlockedBadRefKeepsSpecMapping`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs", "method": "testDryRunBlockedBadRefKeepsSpecMapping"}
```

#### 异常流程

##### SC-02 正式上报拦下坏引用块时同时写明规格编号与不可解析

- 对应预期：EXPECT-01。
- 前置：同 SC-01 的文档形态；认领成功，留存状态原文与 dev HEAD 基线。
- 真实入口操作：`atb report --framework "node --test" --summary 开发完成`。
- 明确预期：正式上报在写报告、改状态之前拦下且两组要素齐全；不写 test-report.md、条目状态文件不改写、认领锁保留、来源分支提交哈希不变。登记时实测红灯落点同 SC-01。
- 实际文件/方法：`scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs` 的 `testReportBlockedBadRefKeepsSpecMapping`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs", "method": "testReportBlockedBadRefKeepsSpecMapping"}
```

##### SC-03 回执拦下坏引用块时同时写明规格编号与不可解析

- 对应预期：EXPECT-01。
- 前置：全绿文档走完 loop next → claim → report（上报成功、报告已写入工作区条目目录）；随后把用例文档改坏——SPEC-01 条目换成坏引用块并删除说明块（事故的发生路径）。
- 真实入口操作：`atb run receipt <RUN-ID> --result reported --report-ref test-report.md`。
- 明确预期：回执非 0 退出且两组要素齐全；运行账本 phase 不记 reported，原测试报告原样保留。登记时实测红灯落在「应写明规格编号与『没有专用用例』判定」，实际输出为「用例登记检查未通过，已拦下回执（运行不记 reported、不自动提交）」加写法不合规文案。
- 实际文件/方法：`scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs` 的 `testReceiptBlockedBadRefKeepsSpecMapping`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs", "method": "testReceiptBlockedBadRefKeepsSpecMapping"}
```

### EXPECT-02 分析回执同口径

预期原文：`refine done` 对领取时就已经写在文档里的坏块照旧拦下（BUG-20261226-004 EXPECT-04 行为不变），但拦下信息同样不得吞掉规格映射判定：对应规格条目构成「没有专用用例」时，拦下信息在写法点名与正确写法之外，须同时含规格编号、「登记内容不可解析」说明与豁免标准形态；分析运行不记完成、不自动提交。验收：领取时已有「坏块 + 无说明块」的条目交 refine done，命令非 0 退出且两组要素齐全，运行账本不记完成。

#### 异常流程

##### SC-04 分析回执拦下领取时已有的坏引用块时同时写明规格编号与不可解析

- 对应预期：EXPECT-02。
- 前置：分析世界的条目在领取前用例文档就带坏引用块（SPEC-01 条目、无说明块）；`refine next` 领取（坏块原文记入领取时清单）后补写带编号规格的 README（保证文档有本轮变更）。
- 真实入口操作：`atb refine done <RUN-ID> --summary 补全规格清单 --json`。
- 明确预期：refine done 非 0 退出；输出同时含 `引用块 1`、`写法不合规`、带双引号的 `"path"`，以及 `规格 SPEC-01 没有专用用例`、`不可解析`、`豁免专用用例：理由`；运行账本 phase 不记 done。登记时实测红灯落在「应写明规格编号与『没有专用用例』判定」，实际输出为「测试引用核验未通过」加写法不合规文案。
- 实际文件/方法：`scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs` 的 `testRefineDoneBadRefKeepsSpecMapping`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/spec-mapping-badref-message-bug-20261227-003.test.mjs", "method": "testRefineDoneBadRefKeepsSpecMapping"}
```

## 未覆盖范围

- 无新增登记项；四条护栏性边界见「用例统计」的未覆盖范围说明（坏块+说明块/无编号规格只报写法问题、修正后重报成功、V1 跳过、合回兜底），均由 BUG-20261226-004 与 REQ-20260916-008 的既有用例护栏或属既有口径。
