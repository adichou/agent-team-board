# 测试用例 — REQ-20261211-006 AI 分析完成时机器强制：悬空的待确认项必须清零，未覆盖范围必须有用户结论

> 本单验证 `atb refine done` 的两项新完成核验：条目文档悬空待确认项清零（SPEC-01）、未覆盖范围用户结论（SPEC-02）、「做」结论必须转成规格（SPEC-03）。用例从真实入口驱动：模拟 Agent 经宿主终端工具完整执行 `atb refine done` CLI（虚拟子进程运行 `scripts/atb.mjs`），看板数据落 lite 内存卷，提交走内存 Git，外部 ESLint 命令边界由测试承接（真实规则检查样例文件），红灯检查经 `node --test` 命令边界提供样例 TAP。

## 用例统计

**登记 5 例，全部是本单新行为的红灯用例（有效断言失败 ERR_ASSERTION，因核验尚未实现、完成回执当前被放行）。** 另有 2 例护栏用例（无登记项 / 结论齐全时照常完成的既有通过路径）已写入测试文件，按「护栏用例不登记」口径不列入下方引用，用于防止实现误拦正常完成。没有占位用例。

| 规格维度 | 正常流程 | 异常流程 | 数量 | 测试文件 / 方法 |
| --- | --- | --- | --- | --- |
| SPEC-01 悬空待确认项必须清零 | SC-01 | SC-02、SC-03 | 3 | `scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs` |
| SPEC-02 未覆盖范围必须有用户结论 | SC-04 | — | 1 | 同上 |
| SPEC-03 「做」的未覆盖项必须转成规格 | SC-05 | — | 1 | 同上 |

**入口与装配**：测试文件放 bin 分区（scripts/tests/bin/tasks/）——经 `i_createMockAgent`（scripts/tests/lib/mock-agent.mjs）创建独立宿主实例，Agent 用宿主终端工具发起 `refine next` / `refine done` 命令，虚拟子进程完整执行 package.json bin 声明的 `atb` 命令（scripts/atb.mjs）；领取用「摘除 litenvi-node 声明再领取、回执恢复完整配置」的既有装配（对齐 refine-autocommit-bug-20261125-001），无 UI 首跳。时间行为不涉真实睡眠，异步完成以子进程关闭与命令返回为观察点。

**用例影响与依据**：

- 全部 5 例为本轮新增（本单新行为：现有 `atb refine done` 无悬空项与未覆盖结论核验，登记后照常放行，故红灯是预期），不修改、不删除任何既有用例。
- 核查范围：既有 refine done 核验用例（refine-verification-req-20261124-002、refine-autocommit-bug-20261125-001、case-registration-req-20261125-004 等）验证的是基线比对、UI 三查、用例 lint 与红灯门槛，与本单新门槛叠加不冲突——护栏用例守护「无登记项 / 结论齐全照常完成」，实现后这些既有用例的通过路径不变。
- 界面：本设计复用现有「待人工确认」面板且不新增界面文案，无 i18n 用例影响；面板交互演示见条目 ui-demo.html，面板行为回归由既有确认面板用例覆盖。
- 执行记录：`node --test scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs` → 7 例：5 红（SC-01～SC-05，ERR_ASSERTION）2 绿（护栏）；`npx eslint --max-warnings 0 scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs` → 0 错误 0 警告（退出码 0）。红灯原因是核验未实现（完成回执被放行、退出码 0），属预期开发输入。

## 具体用例

### SPEC-01 悬空待确认项必须清零

完整规格文字（与 README 规格清单逐字一致）：悬空待确认项必须清零：条目文档（README.md、design.md、test-cases.md）里以「待人工确认」开头的章节小节用于登记待用户决策的事项，每个登记项是一个列表条目、编号形如 PEND-01 且本条目内唯一、行内必须带结论字段「（结论：…）」；结论只有四种写法——「待答复」（等用户作答的悬空态）、「已答复——<答复要点>；落实：<如何落实>」、「另立单——<新条目编号>」、「不处理——<原因>」；refine done 记完成前扫描这三份文档，凡登记项写「（结论：待答复）」、整个缺「结论：」字段、或合规结论缺要素（已答复缺答复或落实、另立单缺编号、不处理缺原因），一律拒绝完成，报错逐项列出编号与所在文件、说明三种出路并提示经 refine hold 由人工作答；条目保持已接受、运行不记完成，修正后用原 RUN-ID 重试可通过。改善痛点 1、3。

#### 正常流程

##### SC-01 悬空待确认项完成被拒

对应规格：SPEC-01。验证结论为「待答复」的登记项让完成回执被拒、报错点名编号与文件、条目与运行状态不被推进。

- 前置数据：内存卷看板一条已接受条目，领取后 README 待人工确认节登记「- PEND-01：是否一并修复关联入口。（结论：待答复）」，登记引用指向样例红灯用例。
- 入口操作：模拟 Agent 经宿主终端执行 `atb refine done <RUN-ID> --summary …`。
- 预期：退出码非 0；报错含 PEND-01、所在文件（README）与 refine hold / 出路指引；条目状态保持已接受；运行账本不记完成。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs",
  "method": "testDanglingPendingRejectsDone"
}
```

#### 异常流程

##### SC-02 待确认项缺结论字段完成被拒

对应规格：SPEC-01。登记项整行没有「结论：」字段，与「待答复」同样视为悬空。

- 前置数据：README 待人工确认节登记「- PEND-01：是否一并修复关联入口。」（无结论字段）。
- 入口操作：模拟 Agent 执行 `atb refine done`。
- 预期：退出码非 0；报错点名 PEND-01 与所在文件；条目保持已接受、运行不记完成。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs",
  "method": "testPendingWithoutConclusionRejectsDone"
}
```

##### SC-03 另立单缺编号完成被拒

对应规格：SPEC-01。合规结论本身缺要素：「另立单——」后没有新条目编号，同样不得完成。

- 前置数据：README 登记「- PEND-01：是否另立单处理关联缺陷。（结论：另立单——）」。
- 入口操作：模拟 Agent 执行 `atb refine done`。
- 预期：退出码非 0；报错点名 PEND-01 并说明缺新条目编号；条目保持已接受、运行不记完成。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs",
  "method": "testNewItemConclusionWithoutIdRejectsDone"
}
```

护栏说明：无「待人工确认」节、或三种合规结论（已答复并落实 / 另立单带编号 / 不处理带原因）写齐时完成照常通过——对应测试文件内 `testCleanItemCompletesNormally`、`testConcludedItemsCompleteNormally` 两例护栏（不登记），防止实现误拦正常完成。

### SPEC-02 未覆盖范围必须有用户结论

完整规格文字（与 README 规格清单逐字一致）：未覆盖范围必须有用户结论：test-cases.md 里以「未覆盖范围」开头的章节小节登记分析未覆盖的范围取舍，每个登记项编号形如 UC-01、本条目内唯一；节内有登记项时每项必须带用户结论——「（结论：待结论）」或缺「结论：」字段视为无结论，refine done 拒绝完成并逐项报出编号与所在文件，已有结论的项不再拦截；「不做」的项保留在未覆盖范围并附原因。改善痛点 2、3。

#### 正常流程

##### SC-04 未覆盖范围缺结论只点名缺结论项

对应规格：SPEC-02。混合场景：已有结论（不做——原因）的 UC-01 不拦截，缺结论的 UC-02 使完成被拒且被点名。

- 前置数据：test-cases.md 未覆盖范围节登记两条——UC-01「（结论：不做——当前看板形态不需要）」、UC-02「（结论：待结论）」。
- 入口操作：模拟 Agent 执行 `atb refine done`。
- 预期：退出码非 0；报错点名 UC-02 与所在文件（test-cases.md）；条目保持已接受、运行不记完成。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs",
  "method": "testUncoveredWithoutConclusionRejectsDone"
}
```

### SPEC-03 「做」的未覆盖项必须转成规格

完整规格文字（与 README 规格清单逐字一致）：「做」的未覆盖项必须转成规格：未覆盖范围登记项的结论为「做」时，结论必须写明转入的规格编号（如「结论：做——转 SPEC-05」）且该编号存在于 README 规格清单（转出的规格与用例的逐项映射由既有规格映射核验兜底）；引用的编号不存在时 refine done 拒绝完成并指出编号。改善痛点 2。

#### 正常流程

##### SC-05 做结论引用不存在的规格被拒

对应规格：SPEC-03。「做」结论引用的 SPEC-09 不在 README 规格清单，说明未真正转成规格，完成被拒。

- 前置数据：test-cases.md 未覆盖范围节登记「- UC-01：项目列表随看板下发。（结论：做——转 SPEC-09）」，README 规格清单无 SPEC-09。
- 入口操作：模拟 Agent 执行 `atb refine done`。
- 预期：退出码非 0；报错点明 SPEC-09 不在 README 规格清单；条目保持已接受、运行不记完成。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs",
  "method": "testDoConclusionMissingSpecRejectsDone"
}
```
