# BUG-20261222-018 测试用例

## 用例统计

- 新增红灯 1 例，覆盖 EXPECT-01。EXPECT-02 为既有护栏，豁免专用用例（见下）。
- 样本红灯成因唯一性验证（2026-12-23，本单工作区）：给样本文件的排除清单临时追加 `i_dependencyExcludeRoots()` 后 SC-01 立即转绿（1/1 通过，验证后已还原红灯形态）——红灯只由「存放根依赖链接不在排除清单」造成，逐文件接线与共享装配两条承接路线都能转绿。开发前 SC-01 红在 `assert.doesNotReject`（已装 cron-parser 被误判缺失，失败栈顶 `i_installedAtbEnv`），修复后转绿。
- 用例形态修订（2026-12-23，开发交回分析后决策）：登记时样本用例把世界装配写在用例体内，开发按规格给该装配接线 `i_dependencyExcludeRoots()` 必改用例正文，被用例保护检查拦下；按决策 (a) 把装配移出用例体，改为文件内 `f_world` helper（与受影响 5 文件同一 helper 形态），接线落在 helper、code-ref-js 引用（path + method）不变，断言与预期逐字不变。修订后在工作区复验：修复前形态（helper 排除清单暂去 `i_dependencyExcludeRoots()`）SC-01 红在 `assert.doesNotReject`（「npm 依赖未准备：cron-parser」，失败栈顶 `i_installedAtbEnv`），恢复接线后 1/1 通过。
- lint：`npx eslint scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs`（2026-12-23 实测 0 错误 0 警告；执行前先运行实际 lint，不修改规则、配置或忽略项）。
- 受影响既有用例（2026-12-23 实测，本单工作区，工作区布局）：5 个依赖库调试用例文件 19 例中 18 例在装配期失败（`i_installedAtbEnv` 报「npm 依赖未准备：cron-parser」，业务断言未执行；`mergeback-depdebug-restore` SC-03 走共享 `i_ensureServer` 装配、通过），主仓布局 19 例全部通过。原场景输入及业务预期无需调整，修复（exclude 清单接线 `i_dependencyExcludeRoots()`）后应全部跑到原业务断言并通过。清单：

| 测试文件 | 用例数 | 工作区布局实测 | 影响 | 修订动作 |
| --- | --- | --- | --- | --- |
| scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs | 6 | 6 失败 | 装配期依赖检查失败 | 夹具 exclude 接线共享助手，用例不改 |
| scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs | 4 | 4 失败 | 同上 | 同上 |
| scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs | 3 | 3 失败 | 同上 | 同上 |
| scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs | 3 | 3 失败 | 同上 | 同上 |
| scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs | 3 | 2 失败（SC-03 过） | SC-01 / SC-02 装配期依赖检查失败（SC-03 走共享装配不受影响） | `f_syncWorld` exclude 接线共享助手，用例不改 |

- 核查后不在本单范围：共享装配（mock-agent `i_resetHookWorld`、lite-board `f_excludeRoots`）由 BUG-20261221-012 修复并有 `mock-agent-worktree-bug-20261221-012` SC-01 护栏；js-loader-closeout 等 5 个自建清单文件已由已合回 BUG-20261222-017 接线；其余自建清单文件残余归 BUG-20261222-008（开发中，2026-12-22 实测口径 101 文件 496 例，本单 5 文件在其范围内，其登记合同只收样本断言红灯、逐文件恢复核验归修复单 UC-01）。本单样本与 008 样本（`mock-agent-plain-exclude-bug-20261222-008` SC-01）断言世界不同形：本单复刻依赖调试世界的完整装配（lite-cmd-os / lite-cmd-git / lite-process 接线、package.json 依赖声明、任务设置残留、npm 安装态）并断言 `atb deps list --json` 业务面，不互替；两单是否并单由人工核对时定夺。
- 本单执行命令（条目工作区内）：`node --test scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs`；开发后另跑受影响 5 文件（条目工作区布局 19 例全绿）并对照主仓布局（19 例全绿）回归。
- 测试分区为 bin/tasks，经模拟 Agent 命令边界执行真实 ATB（`agent.run(['deps','list','--json'])`，命令串首词为字面量 `atb`，入口静态核验可追）；helper 为文件内 `f_world`（世界装配与收尾，不含断言）与 `f_tail`（输出净化，不含断言），均写在用例体外；复用项目已有 litenvi-node，无新增依赖。

## 场景登记

- SCEN-01 条目工作区布局 × 依赖调试系自建排除清单世界 × 模拟 Agent 命令边界执行 `atb deps list`：依赖检查通过并读到业务结果（对应：EXPECT-01 SC-01）
- SCEN-02 受影响 5 文件的 18 例既有用例在修复后恢复可执行、跑到原业务断言并通过：与 SCEN-01 同一缺陷、同一修复承载，样本红灯已覆盖装配面，逐文件运行明细随开发回归核验（对应：EXPECT-01 SC-01，运行明细见用例统计影响清单与 README 验收说明）
- SCEN-03 主仓布局同一用例——依赖本就在被排除的源码根内、`i_dependencyExcludeRoots()` 返回空数组，当前即绿、不受本缺陷影响（处置：UC-02）
- SCEN-04 真实缺依赖的世界仍报「依赖未准备」——litenvi 既有契约，本单不改其行为（处置：UC-03）

## 具体用例

### EXPECT-01 依赖库调试系用例的测试世界在条目工作区布局能通过依赖检查

预期行为全文：5 个依赖库调试用例文件（dep-debug-cli-req-20261216-004、dep-debug-disk-truth-bug-20261217-027、dep-debug-batch-apply-bug-20261217-022、dep-debug-off-link-bug-20261217-020、mergeback-depdebug-restore-bug-20261218-005）的 `fs.t_mock` 自建排除清单补上共享助手 `i_dependencyExcludeRoots()`（工作区布局展开为存放根 node_modules 链接，主仓布局返回空数组），断言逻辑不变；验收：本单 SC-01 与 18 例既有用例在条目工作区布局全部跑到原业务断言并全部通过（mergeback SC-03 保持通过，5 文件合计 19 例全绿），主仓布局行为不变。

##### SC-01 条目工作区布局下依赖调试世界可装配并执行命令

- 前置条件：条目工作区通过上层存放根链接解析已安装依赖；用例文件内 `f_world` helper 自建排除清单装配内存世界（接线形态同受影响 5 文件：仓库源码根 + litenvi 库目录 + `i_dependencyExcludeRoots()`，工作区布局展开为存放根 node_modules 链接；修复前形态即暂去最后一项），播种 dep-debug 形态世界（package.json 依赖声明、父目录同名开发目录、任务设置残留记录、npm 安装态 node_modules）。
- 操作：经模拟 Agent 运行 `atb deps list --json`。
- 预期：依赖检查命中存放根链接，装配与启动不抛「npm 依赖未准备」，退出码 0，输出可解析 JSON，deps 恰为 demo-lib 一项且按磁盘实际形态报 debug false（残留记录不影响显示）。
- 独立观测：`assert.doesNotReject` 承载装配面（失败诊断保留「依赖未准备」底层原文），`{ code, out }` 与 deps 清单逐项断言，失败时诊断带净化后的输出尾部，开发可直接定位是依赖检查失败；断言全部写在用例体内，装配与收尾在 `f_world` helper（不含断言）。
- 实际文件/方法：scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs › `testDepDebugWorldAssemblesInWorktree`

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs",
  "method": "testDepDebugWorldAssemblesInWorktree"
}
```

### EXPECT-02 依赖检查的既有护栏与内存隔离不放宽

预期行为全文：实际缺依赖时仍如实报告缺失；排除范围仅新增存放根依赖链接子树，看板业务数据仍隔离在内存卷，不出现额外真实盘写入；主仓布局既有命令继续可执行。

豁免专用用例：上述行为均为现有护栏，继续由既有依赖检查（`i_installedAtbEnv` 对真实缺依赖报「npm 依赖未准备」）、`mock-agent-worktree-bug-20261221-012` SC-01（共享装配工作区护栏）与既有模拟 Agent 用例（内存看板隔离）覆盖；本单接线只扩展排除子树，不触碰检查与隔离逻辑，SC-01 端到端覆盖了隔离面（`atb deps list` 读的是内存卷里的看板并按内存卷磁盘形态输出），本单不新增重复用例。

## 未覆盖范围

- UC-01 受影响 5 文件的逐文件恢复运行明细：既有用例当前失败形态是装配检查抛错而非断言失败，不满足登记合同对断言红灯的要求（同 BUG-20261222-008 UC-01 口径）；修复验收以「本单 SC-01 转绿 + 5 文件条目工作区布局 19 例全绿 + 主仓布局 19 例全绿」核验，逐文件运行明细归开发上报的测试记录（结论：不逐例登记——登记合同只收本单新行为的断言红灯）。
- UC-02 主仓布局不回归：主仓布局依赖本就在被排除的源码根内，`i_dependencyExcludeRoots()` 返回空数组，接线与否不改变主仓行为，当前即绿、无法产出有效断言红灯；实证对照为 5 文件主仓布局 19 例全过（2026-12-23 实测），由开发后的主仓对照回归兜底（结论：不处理——主仓布局当前即绿，由全量回归兜底）。
- UC-03 真实缺依赖仍报「依赖未准备」：litenvi lite-cmd-node 既有契约，当前行为已正确、本单不改；本单修复不得放宽该契约（结论：不处理——litenvi 既有契约当前行为已正确，本单不改）。
