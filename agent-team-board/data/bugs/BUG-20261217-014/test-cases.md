# 测试用例 — BUG-20261217-014 合回失败的条目被 loop mergeback 跳过后直接进入全量测试相位，输出看似处理完实际一条未合

## 用例统计

- **总数：4 条本单红灯用例**（真实 atb CLI + 内存 Git 世界，mock agent 驱动；环境边界用 litenvi 卷与内存 Git 承载），文件为 `scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs`。
- **按预期行为分组**：
  - **EXPECT-01 重跑输出明确列出合回失败条目与处理入口**：SC-01（「待全量测试」重入路径——首轮全量启动失败后恢复重跑）、SC-04（「全量已留痕」重入路径——直接返回「合回已完成」的分支）。
  - **EXPECT-02 未合回条目在场时相位与 notice 不给出「处理完」的印象**：SC-02（重跑后 `atb loop check` 的相位与 notice）。
  - **EXPECT-03 loop check 的 mergeFailed 计数与 mergeback 输出一致**：SC-03（输出「N 条」与 counts.mergeFailed 对齐）。
- **用例影响**：新增 4 / 修订既有用例 0。本单行为尚未实现、无既有用例断言「重跑 mergeback」的输出契约；按被改入口反查触达既有用例的核查清单见文末「既有用例影响与修订留档」。
- **入口分区**（`atb/no-undeclared-entry-in-test`）：本单用例文件属 `bin/` 分区——经 `i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`，内部执行真实 atb CLI）装配，helper 链为 `i_createMockAgent → i_installedAtbEnv / f_installedPath`（入口装配）与 `agent.run(['loop', …])`（CLI 触发）；夹具另用 `i_gitFace`（`scripts/tests/lib/atb-git-proxy.mjs`）搭建内存 Git 世界与 dev 基线。不 Mock 自研业务逻辑，合回失败由注入 git commit 失败真实触发。
- **登记时实测（工作区，dev 现状即缺陷现状，2026-12-17 分析轮）**——核验命令与 `refine done` 同形态：
  - `node --test --test-name-pattern "^(?:SC-01 重跑合回须点名未合回条目与处理入口|SC-02 未合回在场时相位与 notice 不给处理完印象|SC-03 重跑输出的未合回条数与 check 计数一致|SC-04 全量已留痕的重入同样须点名未合回条目)$" scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` → 4 例全部红灯（`failureType: testCodeFailure`、`code: 'ERR_ASSERTION'`、退出码 1、stderr 0 字节）。红灯落点与本单新行为一一对应：
    - SC-01：重跑输出实为 `{"ok":true,"phase":"fulltest","merged":0,"failed":0,"results":[]}`——即缺陷报告里「成功 0 条 · 失败 0 条」的 JSON 形态，条目号与运行号不可见（预期 1 断言失败）。
    - SC-02：重跑后 check 实为 `status: "fulltest"`、notice「待合回条目已逐条处理完，全量测试已由 ATB 自动发起并真实通过…」（相位与 notice 双双误导）。
    - SC-03：输出全文无「N 条」未合回表述，与 counts.mergeFailed=1 对不上（预期 1 断言失败；重跑前基线断言 counts.mergeFailed=1 先绿）。
    - SC-04：重入返回实为 `{"stop":"fulltest","notice":"合回已完成…"}`，对挂着的失败条目只字不提（预期 1 断言失败）。
  - 各例夹具内的装配基线断言（上报周期成功、首轮合回留痕 1 条失败、首轮后 counts.mergeFailed=1）全部先绿，红灯均落在本单新行为断言上；修复后四例应全部转绿（转绿判据 = 输出按 EXPECT-01/02/03 契约如实交代未合回条目，或实现选择自动重试且按真实结果呈现）。
  - `npx eslint --max-warnings 0 scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` → 0 错误 0 警告。
- **文件命名说明（为什么是 .test.mjs 而非 .test.ts）**：领取回执带「TypeScript 生成约定」，它来自项目清单声明了 `typescript` 依赖（REQ-20261216-009 起代码检视用官方 TS 解析器解析源文件，属工具依赖），技术栈标注因此并入 TypeScript。本仓库源码与全部既有用例实为 JavaScript/ESM（`.mjs`）：`npm test` 只发现 `scripts/tests/**/*.test.mjs`（package.json test 脚本），红灯核验器（`scripts/lib/refine-verification.mjs`）对 code-ref-js 引用也是按 `node --test <文件>` 直接执行。为保证 npm test 可发现、核验可执行，本单用例文件沿用仓库既有 `.test.mjs` 命名与目录布局（与同批先例 BUG-20261217-002 等一致）。
- **环境装配说明**：条目工作区此前无自身 `node_modules`（工作区依赖链接在工作区存放根上一级，litenvi 的 npm 守卫沿真实路径向上只查到工作区层，mock agent 执行 atb 会报「依赖未准备：cron-parser」）。本分析轮在工作区执行 `npm ci --offline --no-audit --no-fund`（131 包，全部命中本地缓存，不改 package-lock.json）后用例可运行；该目录被 .gitignore 忽略、不随合回进入 dev（与 BUG-20261217-002 工作区先例一致）。
- **未覆盖范围（如实说明）**：
  - **无合回失败条目的主路径**（待合回条目逐条串行合回、处理完进入全量相位、单条失败不阻塞后续、全量自动发起与留痕）：既有用例已护栏（REQ-20261212-001 SC-05/SC-06、BUG-20261212-010 SC-01/SC-02/SC-05），本单不重设；本单四例的夹具基线断言已覆盖其不被误伤的观测面（首轮合回正常结束、失败留痕、计数正确）。
  - **「自动重试合回失败条目」形态的重试细节**（重试又失败时的留痕、挂起声明去重）：README 把重试/不重试列为实现二选一，用例按契约断言（重试合回成功时输出如实呈现即可），不锁定重试机制；若实现选择自动重试，其细节由开发按既有挂起流程护栏补用例并同步登记。
  - **`atb run autocommit` 单条重试与任务页「确认并继续」入口本身**：既有用例护栏（`refine-autocommit-bug-20261125-001` 等），本单只锁「重跑 mergeback 的诚实输出」契约。
  - **Status Board 任务页对 loop notice 的展示**：页面透出服务端下发的 notice 原文，无独立渲染文案（全仓检索「已逐条处理完」「合回已完成」仅命中 `scripts/lib/batch.mjs` 与 `scripts/atb.mjs`），修共享文案函数即覆盖，豁免专用用例。

## 具体用例

### EXPECT-01 重跑输出明确列出合回失败条目与处理入口

预期原文：存在合回失败条目、而重跑一轮没有处理任何待合回条目时，输出里明确列出这些条目（条目号或运行号可对上）和它们的处理入口（`atb run autocommit <RUN-ID>` 或任务页「确认并继续」）。重试这些条目则按重试结果如实呈现；不重试则明确输出「N 条合回失败未处理」并列出条目与处理入口，此时不得出现「已逐条处理完」「合回已完成」，也不得只给「成功 0 条 · 失败 0 条」汇总而不提未合回的条目。上一轮全量测试已留痕时的重入路径同样受本条约束。

#### 正常流程

##### SC-01 重跑合回须点名未合回条目与处理入口

- 对应预期：EXPECT-01（「待全量测试」重入路径：首轮全量启动失败、修复后重跑——真实缺陷的重现动作）。
- 前置：1 条条目完整上报进入待合回；注入合回 commit 失败使首轮 `loop mergeback` 真实留痕 1 条合回失败（运行挂在待人工确认提交）；卸载内置 npm 使首轮合回后的全量测试启动失败（start-failed，与真实缺陷「修复依赖后重试」同构）；恢复 npm。
- 真实入口操作：重跑 `atb loop mergeback`，读文本与 `--json` 载荷。
- 明确预期：输出点名该条目（条目号或运行号可对上）；未重试合回成功时输出不含「已逐条处理完」并给出处理入口（autocommit 或任务页）；登记时实测输出为 `{"ok":true,"phase":"fulltest","merged":0,"failed":0,"results":[]}`——条目号与运行号不可见，预期 1 断言红灯。
- 实际文件/方法：`scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` 的 `testRerunNamesUnmergedItemsAndEntry`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs", "method": "testRerunNamesUnmergedItemsAndEntry"}
```

#### 异常流程

##### SC-04 全量已留痕的重入同样须点名未合回条目

- 对应预期：EXPECT-01（「全量已留痕」重入分支：首轮全量测试已按真实结果留痕，重跑直接命中 stop 返回）。
- 前置：同 SC-01 但 npm 全程可用——首轮合回失败后全量测试真实发起并按通过留痕（`counts.mergeFailed` 基线断言为 1）。
- 真实入口操作：重跑 `atb loop mergeback`。
- 明确预期：重入返回点名该条目；未重试合回成功时返回不含「合回已完成/已逐条处理完」并给出处理入口；登记时实测返回 `{"stop":"fulltest","notice":"合回已完成…"}`——预期 1 断言红灯。
- 实际文件/方法：同上文件的 `testRecordedFulltestRerunNamesUnmergedItems`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs", "method": "testRecordedFulltestRerunNamesUnmergedItems"}
```

### EXPECT-02 未合回条目在场时，相位与 notice 不给出「处理完」的印象

预期原文：还有合回失败的条目挂着、而重跑一轮没有处理任何条目时，进入全量测试相位之前先把这个事实说出来——不进入全量测试相位，或照常进入但 notice 明确写出「N 条未合回」并说明被测的 dev 不含这些条目。「待合回条目已逐条处理完」这类文案在这种情形下不得出现，mergeback 返回与 `atb loop check` 共用同一文案函数，两处都要如实。

#### 异常流程

##### SC-02 未合回在场时相位与 notice 不给处理完印象

- 对应预期：EXPECT-02（重跑后 `atb loop check` 的相位与 notice 诚实性；文案函数与 mergeback 返回共用，一处锁两出口）。
- 前置：同 SC-01 的世界（1 条合回失败条目、首轮全量启动失败、恢复 npm）。
- 真实入口操作：重跑 `atb loop mergeback` 后执行 `atb loop check --json`，读 status 与 notice。
- 明确预期：未重试合回成功时，check 相位不是 `fulltest`，或 notice 明确写出未合回；同条件下 notice 不含「已逐条处理完」。登记时实测 check 为 `status: "fulltest"`、notice「待合回条目已逐条处理完，全量测试已由 ATB 自动发起并真实通过…」，预期 1 断言红灯。
- 实际文件/方法：同上文件的 `testPhaseAndNoticeStayHonestWhileUnmerged`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs", "method": "testPhaseAndNoticeStayHonestWhileUnmerged"}
```

### EXPECT-03 loop check 的 mergeFailed 计数与 mergeback 输出一致

预期原文：重跑未处理任何条目且有失败条目在场时，mergeback 输出报告的「未合回/未处理」条数等于 `atb loop check` 的 `counts.mergeFailed`，不能输出说 0、计数是 1。

#### 异常流程

##### SC-03 重跑输出的未合回条数与 check 计数一致

- 对应预期：EXPECT-03（输出与计数的一致性；计数逻辑本身正确、作为一致性基准不动）。
- 前置：同 SC-01 的世界；重跑前基线断言 `counts.mergeFailed` 为 1（先绿，锚定计数正确）。
- 真实入口操作：重跑 `atb loop mergeback` 后 `atb loop check --json` 读 counts。
- 明确预期：未重试合回成功时，重跑输出中出现的「N 条」与 check 的 `counts.mergeFailed`（此场景 1）一致；重试全部合回成功时计数应清零。登记时实测输出全文无「N 条」未合回表述，预期 1 断言红灯。
- 实际文件/方法：同上文件的 `testRerunCountMatchesMergeFailed`。

```code-ref-js
{"path": "scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs", "method": "testRerunCountMatchesMergeFailed"}
```

## 既有用例影响与修订留档

被改入口 = `i_loopMergeback` 的输出与相位流转（`scripts/lib/batch.mjs` 第 1916–1971 行）与共享 notice 文案 `f_fulltestNotice`（第 1884–1899 行）。本单行为尚未实现、无既有用例断言「重跑 mergeback」的输出；按被改入口反查全部触达 mergeback / fulltest notice / 合回计数的既有测试文件（检索 `loop mergeback`、`mergeFailed`、`mergeQueue`、`fulltest` 的调用与断言痕迹），逐个核查：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261212-001 SC-05 串行合回失败不阻塞并进入待全量相位 | `scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs` › `testMergebackSerialSkipsFailure` | 无变化（边界相关，重点核查） | 该场景的失败条目**已被本轮处理**（输出含失败明细），进入全量相位的既有断言与本单不冲突——本单三条预期只约束「本轮未处理任何条目而失败条目在场」的重跑场景；修复的判断条件须落在「本轮是否处理过条目」（README 验收说明与 design 风险节已写明），不得笼统写成「mergeFailed > 0 就不进全量相位」 | 保留（核查无影响；修复后随本单关联用例复跑确认） | 修复后按本单影响面复跑（开发阶段验证范围） |
| REQ-20261212-001 SC-03 / SC-04 / SC-06（mergeback 动作、分析互斥、留痕回收） | 同上文件其余用例 | 无变化 | 世界里无遗留失败条目；SC-06 断言留痕后 mergeFailed 清零，与本单契约一致 | 保留（核查无影响） | 同上 |
| BUG-20261212-010 SC-01–SC-07（全量测试自动发起与留痕） | `scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` | 无变化（SC-02 与本单共用恢复入口，重点核查） | 各场景世界里失败条目都在当轮处理（无「上一轮遗留失败」），notice 断言场景里无未合回条目、「已逐条处理完」为真；SC-02 的「重新 mergeback 重试启动」走本单同一条重跑路径，修复不得破坏其启动重试语义（本单 SC-01 即复用了该重试路径的真实形态） | 保留（核查无影响） | 同上 |
| BUG-20261217-001 loop check 超载防护（bin 与 ui 两侧） | `scripts/tests/bin/tasks/loop-check-oversize-bug-20261217-001.test.mjs`、`scripts/tests/ui/tasks/loop-panel-oversize-bug-20261217-001.test.mjs` | 无变化 | 断言 loop check 载荷尺寸控制（mergeQueue 截断与「另有 N 条」note），不断言 notice 文案语义与相位判断 | 保留（核查无影响） | 同上 |
| 其余检索命中（`dev-loop-rerun-pass-bug-req-20261215-001`、`dev-loop-fulltest-rerun-req-20261214-007`、`swift-mode-routing-req-20261216-012`、`swift-stack-req-20261215-002` 等） | 各自文件 | 无变化 | 复用同一 loop 夹具/命令账本，但断言面是全量测试重跑与 Swift 模式路由，不触达本单的输出契约 | 保留（核查无影响） | 同上 |
