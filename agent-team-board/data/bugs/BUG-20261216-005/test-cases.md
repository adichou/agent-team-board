# BUG-20261216-005 用例说明

## 用例统计

- 总用例数：3（全部为本轮新增的红灯用例，全部为真实行为用例，无占位）。
- 各预期行为对应用例：
  - EXPECT-01（基线与工作区逐字一致的用例修订不拦上报并注明来源）：SC-01，1 例；
  - EXPECT-02（基线修订与 dev 改动并存于同一用例的合并结果不拦上报并注明来源）：SC-02，1 例；
  - EXPECT-03（三向归因不放松保护，拦截清单只列本单真实改动）：SC-03，1 例。
- 测试文件与方法：`scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs` 的 `testReportPassesWhenCaseMatchesBaselineVerbatim`（SC-01）、`testReportPassesWhenBaselineRevisionMergedWithDevChange`（SC-02）、`testBlocksOnlyOwnChangeWhenBaselineRevisionsPresent`（SC-03）。
- 入口与分区：`bin` 分区（`scripts/tests/bin/agent/`），经模拟 Agent 宿主终端执行 `package.json.bin` 声明的 `atb` 命令（claim / report / show），工作区、测试源文件与 Git 走 litenvi-node 假环境；helper 链 `i_createMockAgent` → 宿主终端 → `atb`，装配沿 `scripts/tests/lib/`（mock-agent / atb-git-proxy / dispatch-world）。
- 用例影响：全部新增（本单新行为——检查器尚无「基线/dev/工作区」三向逐用例归因）。既有用例不受影响：BUG-20261207-001（report-dev-modified-cases）与 BUG-20261205-001（baseline-rebuild）覆盖「工作区与 dev 逐字一致放行」「无基线留存修订场景下本单真实改动仍拦」「目标分支引用读不到照旧拦截」等既有口径，其场景不含「基线已留存修订 + dev 并发改同文件」，三向归因不改变其输入与预期。
- 未覆盖范围（本轮不覆盖的说明，非 UC 登记项）：
  - 批量回执（`run receipt`）通道与 `atb report` 共用同一判定函数 `i_checkConfirmedCases`，修复同时作用于两条通道；红灯用例经 report 通道验证，回执通道的既有同步放行路径由 BUG-20261207-001 SC-02 覆盖。
  - 上报成功后的收口合回落账内容（SC-01/SC-02 的 dev 最终内容断言）依赖真实 git 按行合并；本仓库测试环境的 lite git 按文件级三方对照，同文件双侧改动无法自动合并，夹具按真实合并结果构造同步后状态，合回落账由既有收口用例覆盖（dev 历史保持线性的快进合回）。
- 当前红绿结果（2026-12-16，分析轮）：3 例全部红灯（断言失败，`code: 'ERR_ASSERTION'`，符合「分析只登记新行为红灯」）；命令与退出码：
  - `node --test scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs` → 退出码 1（3 fail / 0 pass）；
  - `npx eslint --max-warnings 0 scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs` → 退出码 0（0 错误 0 警告）。
- 开发轮复核（2026-12-16，开发实现三向归因后）：3 例全部转绿；`npm run lint` 退出码 0（0 错误 0 警告）；`node --test scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs` 退出码 0（3 pass / 0 fail，连跑 5 遍全绿，与相邻同族文件并行跑 1 次全绿）；同族既有用例（BUG-20261207-001 / REQ-20261125-001 / BUG-20261205-001 / BUG-20261129-001 / BUG-20261129-002 / BUG-20261129-003 / BUG-20261201-006 / BUG-20261128-007，共 9 个文件 42 例）同轮全部通过，保护语义无回归。本单开发只改实现、未新增用例，用例登记维持分析轮清单。

## 场景登记

- SCEN-01 上一轮已入库的用例修订随重新认领留进认领基线，并发条目改 dev 同一文件的其他用例，开发侧同步 dev 后上报：被修订用例的工作区正文与基线逐字一致，检查应放行并在通过说明注明来源（对应：EXPECT-01 SC-01）
- SCEN-02 基线修订与 dev 改动落在同一用例的不同行，同步合并后该用例正文与基线、与 dev 都不一致，且「dev 对工作区」的差异逐行核对全部来自基线留存内容，上报应放行并注明来源（对应：EXPECT-02 SC-02）
- SCEN-03 与 SCEN-01 同类场景下，本单本轮真实修改了另一个已确认用例后上报：上报仍被拦，拦截清单只点名本轮真实改动的用例、不混入基线已留存的修订（对应：EXPECT-03 SC-03）

## 具体用例

### EXPECT-01 基线与工作区逐字一致的用例修订不算本单修改，上报放行并注明来源

前置：认领基线里某用例已含本单上一轮的修订（工作区同步 dev 后，该用例正文与基线留存版本逐字一致），dev 侧并发改了同一文件里的其他用例并同步进工作区。用户操作：执行 `atb report`（批量 `run receipt` 同一判定）。

验收：上报成功（退出码 0）、条目标记待测试；反馈不出现「用例保护检查未通过」、不把该用例或所在文件列为本单修改；通过说明单独注明此类文件的数量与差异来源（只给数量、不点名文件与用例名）；dev 收口合回后同时保留 dev 侧改动与本单基线里的修订。

#### 正常流程

##### SC-01 基线与工作区逐字一致的用例修订不拦上报

前置数据：工作区测试文件含「核对库存」「核对退货」两个已确认用例；认领基线指向退货用例已含夹具搬迁行的修订版（夹具构造「重新认领重拍基线」现场）；dev 上并发条目修改库存用例（3→4）；工作区同步 dev 后库存为 dev 版本、退货与基线逐字一致。

真实入口操作：模拟 Agent 经宿主终端依次执行 `atb claim`、`atb show` 与 `atb report`（同步用真实 Git 命令完成）。

明确预期与独立观测：上报退出码 0；反馈不含「用例保护检查未通过」、不含退货用例名、通过说明注明差异来自认领基线（关键词「认领基线」）；状态文件 `agentCompletedAt` 落值（独立事实源：状态 JSON 落盘）；收口合回后 dev 上文件内容与工作区一致（独立事实源：`git show dev:<文件>`）。

预期结果：基线已留存的修订不算本单修改，检查放行并注明来源。当前实现按「工作区对 dev」两向对照把该修订列为已修改并拦截（反馈见运行输出），三条预期全部不成立。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs",
  "method": "testReportPassesWhenCaseMatchesBaselineVerbatim"
}
```

#### 异常流程

豁免专用用例：EXPECT-01 的异常分支（目标分支引用读不到、解析失败不拦截）属 BUG-20261207-001 既有口径且本单不改变其行为，由既有用例覆盖，不另设专用用例。

### EXPECT-02 基线修订与 dev 改动并存于同一用例的合并结果不算本单修改

前置：认领基线里某用例已含本单修订（若干行），dev 侧并发修改了同一用例的其他行；同步合并后该用例正文与基线、与 dev 都不一致（两者的合并结果），但「dev 对工作区」的差异逐行核对全部能在基线留存版本里找到（工作区多出的每一行都在基线留存版本里、dev 有而工作区没有的每一行都不在基线留存版本里）。判定规则详见 README EXPECT-02（逐字一致 / 逐行归因 / 其余情形算本单修改三层）。

验收：同 EXPECT-01——上报成功、不拦截、反馈不点名该用例，通过说明注明此类文件数量与来源；dev 合回后同时保留 dev 侧改动与本单基线修订。

#### 正常流程

##### SC-02 基线修订与 dev 改动并存的合并用例不拦上报

前置数据：工作区测试文件含单个已确认用例「核对库存」（用例体含说明行与断言行）；认领基线指向用例体内多一行搬迁语句的修订版（夹具构造）；dev 上并发条目修改同一用例的断言行与常量行（3→4）；同步合并后工作区用例体同时含基线的搬迁行与 dev 的改动值，与基线、与 dev 均不一致。

真实入口操作：模拟 Agent 经宿主终端依次执行 `atb claim`、`atb show` 与 `atb report`。

明确预期与独立观测：与 SC-01 同口径——上报退出码 0；反馈不含拦截文案与该用例名、通过说明注明来源（关键词「认领基线」）；状态文件 `agentCompletedAt` 落值；合回后 dev 上文件内容与工作区一致（`git show dev:<文件>`）。

预期结果：合并用例对 dev 的差异经三向逐行核对全部来自基线留存内容，检查放行并注明来源。当前实现把该用例列为已修改并拦截，三条预期全部不成立。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs",
  "method": "testReportPassesWhenBaselineRevisionMergedWithDevChange"
}
```

#### 异常流程

豁免专用用例：合并结果的异常分支（差异里混入基线与 dev 都没有的内容）即 EXPECT-03 的拦截口径，由 SC-03 覆盖，不重复设例。

### EXPECT-03 三向归因不放松保护：拦截清单只列本单真实改动

前置：与 EXPECT-01 同类场景（基线已留存某用例修订，dev 未动该文件），但本单本轮在此基础上真实修改了另一个已确认用例。用户操作：执行 `atb report`。

验收：上报仍被拦（退出码非 0），拦截反馈点名本单本轮真实改动的文件与用例、不包含基线已留存修订所在的用例名；反馈保留「恢复后重报 / 交回分析」两条处理路径；被拦时不改条目状态（状态 JSON 逐字不变）、不改写工作区内容、不改 dev。

#### 异常流程

##### SC-03 拦截清单只列本单真实改动不混入基线修订

前置数据：工作区测试文件含「核对库存」「核对退货」两个已确认用例；认领基线指向退货用例已含夹具搬迁行的修订版（夹具构造）；dev 保持认领时原版本；本单本轮把库存用例改为 6（未提交的开发中现场）。

真实入口操作：模拟 Agent 经宿主终端依次执行 `atb claim`、`atb show` 与 `atb report`。

明确预期与独立观测：上报退出码非 0；反馈点名库存文件与用例名、不出现退货用例名（当前实现两例都列，预期红灯）；反馈含「恢复…上报 / 交回…分析」两条出路；状态 JSON 与被拦前逐字一致、工作区文件保持本单改动原样、`git show dev:<文件>` 仍为原版本（三个独立事实源交叉核对）。

预期结果：三向归因后保护语义不回归——真实改动仍拦、基线修订不再混入拦截清单。当前反馈混入退货用例修订，第二条预期不成立（红灯点）；其余预期当前即成立，修复后须全部保持。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/case-baseline-attribution-bug-20261216-005.test.mjs",
  "method": "testBlocksOnlyOwnChangeWhenBaselineRevisionsPresent"
}
```
