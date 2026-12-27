# 测试用例 — BUG-20261222-004 复验收口与看板交互场景测试失败 9 条待排查

## 用例统计

- **总数**：可执行用例 5 条，全部为对既有用例的断言修订（文件与方法名不变，无新增用例文件）：EXPECT-01 → SC-01～SC-04（4 条收口用例）、EXPECT-02 → SC-05（1 条界面用例，原用例编号 SC-PROJECT-24）；EXPECT-03 无登记（豁免理由见条目）。
- **预期行为对应**：
  - EXPECT-01 → SC-01～SC-04（4 条；文件 `scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs`，方法 `testCloseoutAppliesDeletionBeforeReverify` / `testFailedReverifyKeepsAppliedDeletion` / `testRetryCleanupRecoversDeletionDeadlock` / `testReverifyAtCurrentRecoversDeletionDeadlock`，已按 BUG-20261221-008 语义修订并转绿）。
  - EXPECT-02 → SC-05（1 条；文件 `scripts/tests/ui/project/project-init.test.mjs`，方法 `test_SC_PROJECT_24_提交索引轮询联动与签名剪枝`，已按 BUG-20261220-019 重建预算语义修订并转绿；开发阶段按 atb-dev 规则补登记引用——分析阶段未登记的原因是该用例当时的失败形态为 Playwright expect 等待器超时，不满足有效断言红灯核验口径）。
  - EXPECT-03 → 无登记（无本单新行为，理由见条目豁免行）。
- **用例影响（对既有用例的反查与修订记录）**：
  - BUG-20261221-006 的 4 条收口用例受 BUG-20261221-008（提交 1579d56e7）影响：修订动作＝把「主仓保持未提交删除（` D`）」「dev 树里文件仍在」类旧断言改写为「删除随文档组进 dev（回执 rootDocs 点名 dev-doc-group）、dev 树失去文件、主仓快进后无该文件未提交差异」；保留复验序列、失败现场保留（cleanup-pending）、两个恢复入口、合回落账、工作区清理、dev 快进等收口结论断言。修订原因：008 已确认翻转默认值，旧断言与落地行为冲突（探针证据见 README 问题现象与 design.md 根因分析）。已执行（2026-12-22 开发阶段完成改写并转绿）。
  - BUG-20261129-010 修订过的 SC-PROJECT-24（`scripts/tests/ui/project/project-init.test.mjs`，方法 `test_SC_PROJECT_24_提交索引轮询联动与签名剪枝`）受 BUG-20261220-019（提交 ec8be8eb9）影响：修订动作＝新增「用户主动刷新（重新展开提交状态／重试读取）立即显示新提交号」主断言，后台轮询拍改为「预算期内允许旧状态」，保留签名不重建、零写请求、读不追加 Git 提交、列表不直显提交号等护栏。修订原因：019 的 15 秒后台重建预算使「单拍必更新」断言在预算窗口内必然失败。已执行（2026-12-22 开发阶段完成改写并转绿）。
  - BUG-20261220-006（eea00b400）曾破坏 BUG-20261221-005 的 SC-04 夹具假设，该 4 条已随 BUG-20261221-003（f0ba07726）消除（文件删除／夹具重写），本单不修订它们。
- **红灯运行证据（2026-12-22，条目工作区实测，分析阶段）**：`node --test scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` 退出码 1、stderr 为空，SC-01～SC-04 均 `not ok`（`code: 'ERR_ASSERTION'`，报「主仓应（恰好有一条/保留）GUIDE_en.md 的未提交删除：[]」）；`eslint --max-warnings 0 <该文件>` 0 错误 0 警告。
- **修订后验证（2026-12-22，条目工作区实测，开发阶段）**：`node --test scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` 退出码 0、4 条全 `ok`；`node --test scripts/tests/ui/project/project-init.test.mjs` 退出码 0、3 条全 `ok`，其中 SC-PROJECT-24 单跑循环 5 次全部通过、与同族 `project.test.mjs` 并行跑一次 25 条全通过；`npm run lint` 0 错误 0 警告（未改规则、配置与忽略项）。
- **执行命令（开发阶段核验范围）**：
  - `node --test scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs`
  - `node --test scripts/tests/ui/project/project-init.test.mjs`
  - `npm run lint`

## 场景登记

- SCEN-01 未提交未登记的根第一层文档删除随上报收口收尾：默认随本单文档组进 dev（回执 rootDocs 点名去向），主仓经快进失去该文件且无未提交差异；README 声明 `atb:root-docs-hold` 的才带回主仓保持未提交（对应：EXPECT-01 SC-01、SC-02）
- SCEN-02 合回后复验与恢复入口读到收口后的真实状态：复验序列「工作区合回前验证 → 主仓复验」各一次；复验失败现场保留不回滚；「重试收口」与「在当前 dev 上重新复验」只重跑主仓复验一次并完成清理（对应：EXPECT-01 SC-03、SC-04）
- SCEN-03 已完成档条目外部新增关联提交后提交状态的收敛观察面：用户主动刷新（重新展开「提交状态」／重试读取）立即显示新提交号；后台主轮询在重建预算期内允许复用旧索引延迟收敛（对应：EXPECT-02）
- SCEN-04 历史失败 4 条的处置边界：不回填旧自动上传链路用例，以 BUG-20261221-003 登记的现行链路用例为准（处置：UC-01）

## 未覆盖范围

- UC-01 release-webauth-feedback SC-01～SC-03 与 release-autodone-redo SC-04 的历史失败：分别随 BUG-20261221-003 删除用例文件与重写夹具消除，现行 dev 无此失败（最新全量日志 fulltest-2026-12-21T19-23-00-967Z.log 证实）；本单不回填、不新增旧链路用例，现行第⑬步（页面显示上传命令、人工执行、「查询版本」收尾）由 BUG-20261221-003 的登记用例覆盖（结论：不处理——这 4 条失败已随 BUG-20261221-003 的发布第⑬步重设计事实消除，属已合入的现行行为而非遗留缺陷，无需本单覆盖；若人工要求回填旧链路回归用例，应另立需求处理）

## 具体用例

### EXPECT-01 复验收口组 4 条按 BUG-20261221-008 已合入语义修订后全部转绿（正常流程）

`root-doc-delete-reverify-bug-20261221-006.test.mjs` 的 SC-01～SC-04 断言改写为现行语义后，`node --test` 该文件 4 条全 `ok`、退出码 0。具体断言口径：未提交、未登记的根第一层文档删除随上报收口进入本单文档组提交（回执 `rootDocs` 点名该文件去向 `dev-doc-group` 并带承载提交 hash 与主题行），dev 树不再保留被删文件；主仓经快进检出同步失去该文件，`git status --porcelain -uall` 不出现该文件的未提交差异，复验在快进后的主仓执行、依赖「文件不存在」的关联用例通过；收口结论类断言原样保留（复验序列各一次、失败现场保留不回滚、两个恢复入口照常完成清理、条目置为已合入、工作区目录与记录清理、dev 快进）；声明 `atb:root-docs-hold` 的带回路径由 BUG-20261221-008 自己的用例覆盖、本组不再重复断言旧默认。

#### 正常流程

##### SC-01 删除随文档组进 dev，收口一次完成（已按 BUG-20261221-008 语义修订）

对应预期行为 EXPECT-01。修订前旧断言「主仓恰好有一条 GUIDE_en.md 未提交改动（` D`）」「dev 树里文件仍在」与 008 已合入行为冲突（红灯证据见上文统计）。已改写为：收口 committed、复验序列「工作区 → 主仓」各一次、回执 rootDocs 点名 GUIDE_en.md 去向 dev-doc-group 并带承载提交 hash 与主题行、dev 树不再保留被删文件、主仓快进检出后无该文件未提交差异、条目置为已合入、工作区目录与记录清理、dev 快进。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs", "method": "testCloseoutAppliesDeletionBeforeReverify"}
```

##### SC-02 复验失败时文档组提交不回滚，现场保留可重试（已按 BUG-20261221-008 语义修订）

对应预期行为 EXPECT-01。修订前主仓首轮复验按 `forceFirstMainFail` 注入失败后，旧断言「主仓保留未提交删除」失败而「失败留痕（failed）」「现场 cleanup-pending」通过。已改写为：文档组提交不回滚（dev 树不再保留被删文件）、主仓快进检出后无该文件未提交差异；失败留痕、现场保留与工作区保留断言原样保留。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs", "method": "testFailedReverifyKeepsAppliedDeletion"}
```

##### SC-03 重试收口幂等复验通过并完成清理（已按 BUG-20261221-008 语义修订）

对应预期行为 EXPECT-01。修订前「重试收口应完成（committed）」「重试应只重跑主仓复验一次」断言已通过（恢复入口在现行语义下有效），失败在「主仓保留未提交删除」旧断言。已改写：主仓状态断言按快进后形态改写（无该文件未提交差异、dev 树不再保留被删文件），幂等复验与清理断言保留。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs", "method": "testRetryCleanupRecoversDeletionDeadlock"}
```

##### SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理（已按 BUG-20261221-008 语义修订）

对应预期行为 EXPECT-01。修订前「重新复验应通过并完成清理（committed）」「verifiedTip 记录选定提交」「别人的提交保留」断言已通过，失败在「主仓保留未提交删除」「dev 树里文件仍在」旧断言。已改写：主仓与 dev 树断言按 008 语义改写（dev 树失去被删文件是文档组提交的预期结果），其余保留。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs", "method": "testReverifyAtCurrentRecoversDeletionDeadlock"}
```

### EXPECT-02 SC-PROJECT-24 按 BUG-20261220-019 已合入的重建预算语义修订后转绿（正常流程）

`project-init.test.mjs` 的 SC-PROJECT-24 断言改写为预算语义后，`node --test` 该文件 3 条全 `ok`。具体断言口径：外部新增关联提交后，「用户主动刷新入口」立即读到新提交号（重新展开「提交状态」或点「重试读取」，详情提交号与列表徽标随本次请求更新）；后台主轮询的收敛服从重建预算（预算期内推进一个轮询拍允许仍显示旧状态，不断言「单拍必更新」）；签名不变不重建已打开详情、轮询读不追加 Git 提交、轮询不产生条目写请求、列表卡片不直显提交号等护栏断言原样保留。

##### SC-05 提交索引轮询联动与签名剪枝（已按 BUG-20261220-019 预算语义修订）

对应预期行为 EXPECT-02。原用例编号 SC-PROJECT-24（REQ-20261031-004 登记、BUG-20261129-010 修订，方法名保持不变）。分析阶段未登记红灯的原因：该用例当时的失败形态为 Playwright expect 等待器超时（`code: 'ERR_TEST_FAILURE'`），不满足有效断言红灯核验要求的 `ERR_ASSERTION` 口径；开发阶段按上述口径完成断言改写（用户主动刷新主断言＋预算期内后台拍允许旧状态＋四项护栏保留），转绿后按 atb-dev「开发新增的用例必须登记」规则在此补登记引用。稳定性复核：单跑循环 5 次全部通过，并与同族 `project.test.mjs` 并行跑一次 25 条全通过。

```code-ref-js
{"path": "scripts/tests/ui/project/project-init.test.mjs", "method": "test_SC_PROJECT_24_提交索引轮询联动与签名剪枝"}
```

### EXPECT-03 已随 BUG-20261221-003 消除的 4 条历史失败不回填旧链路（范围界定）

release-webauth-feedback SC-01～SC-03 与 release-autodone-redo SC-04 不在本单修复范围：覆盖的旧自动上传链路已不存在，现行第⑬步（页面显示上传命令、人工执行、「查询版本」收尾）的行为由 BUG-20261221-003 登记的用例覆盖。本单只留存定位结论，不新增、不恢复旧链路用例。

豁免专用用例：这 4 条的失败已随 BUG-20261221-003 的重设计消除（用例文件删除／夹具重写，最新全量日志证实不再出现），本单对它们没有可登记的新行为红灯；验证以 BUG-20261221-003 登记的现行链路用例为准，不在本单重复登记。
