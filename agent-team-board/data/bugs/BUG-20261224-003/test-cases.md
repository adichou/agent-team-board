# 测试用例 — BUG-20261224-003

## 用例统计

- 总数：4 项预期行为（EXPECT-01 ～ EXPECT-04），3 个新登记红灯用例——EXPECT-01 → SC-1、EXPECT-02 → SC-2、EXPECT-03 → SC-3（SC-3 同时承担 EXPECT-01 的组合场景与守卫语义回退对照）；EXPECT-04 无独立红灯（详见下方影响与未覆盖范围），复用 SC-1 的用例承载其「依赖段按工作区事实 + 还原不留痕迹」的可验证部分。3 例全部为有效断言红灯：当前 dev 基线的合成口径 `f_stagedManifestContentOf`（dev 版整体 + 工作区依赖段）把 scripts 段与 "//" 登记键按 dev 版生效，登记用例在合回前验证期间读到 dev 旧内容必然失败、合回挂起——红灯落点均为「合回成功」断言（dev 无新提交、条目未合入），失败原因逐字带出「合回前验证失败：关联用例未通过（1 条）」与夹具断言信息。
- 文件与方法：
  - `scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs`：`test_SC01_StagingKeepsWorkspaceTestScripts`（SC-1）、`test_SC02_StagingKeepsWorkspaceRegistryKey`（SC-2）、`test_SC03_GuardLintStaysDevWhileTestScriptsKept`（SC-3）。
- 入口与分区：bin 分区（scripts/tests/bin/agent/），经 `i_createMockAgent` 宿主终端工具完整执行 atb.mjs（claim → 工作区改 package.json → 登记关联用例 → report → 自动合回）；项目数据落 lite 内存卷，Git 用 lite-cmd-git 内存实现；npm 替身对 `npm run lint` 读执行目录生效清单并记账（lintViews），node 替身拦登记用例的定向运行（--test-name-pattern）、按核对谓词读生效清单返回真实判定的 TAP 并记账（caseViews）——lint 与登记用例两个观测面互为印证，不模拟真实 ESLint / Node 测试进程，外部命令边界建模同 BUG-20261223-003 夹具口径。
- 夹具数据形状：dev 基线清单按本仓真实清单结构仿造——scripts 声明 lint / pretest / test / test:coverage 四键，顶层 "//" 登记键含说明行与登记条目行（`<分组>.<包名>=<精确正式版本>` 一行一条）；SC-2 的 dev 登记键多写 `dependencies.node-diff3=4.0.0` 一行、依赖段含 node-diff3（复刻 BUG-20261224-002 现场）；SC-1 的工作区改动同时含 test / test:coverage 加 `*-test.mjs` 匹配与 cron-parser 写法收精确版本（复刻 BUG-20261222-008 现场，让依赖段与 scripts 段在同一暂换里同时被核对）；SC-3 的工作区改动为 scripts.lint 改松加 test / test:coverage 两键各加匹配（改松守卫 + 复刻 BUG-20261222-008 现场，两键同改的取舍见下方修订记录）。
- SC-3 夹具修订记录（2026-12-24 开发轮交回重析，run-20261224-125317-91ac）：开发轮按本用例文档原操作定义（工作区只改 scripts.lint 与 scripts.test）实施后 SC-3 无法转绿——夹具自相矛盾：SC-3 复用 SC-1 的登记用例与核对谓词（要求 test 与 test:coverage 两键同时含新形态匹配），而其工作区没改 test:coverage，修后口径下暂换版 coverage 恒为工作区事实（dev 旧形态），谓词必败、合回必挂，任何符合 design.md 的实现都无法让它转绿（证据：runtime/dispatch/runs/run-20261224-1400/sc3-fixture-analysis.md）。本轮修订：SC-3 的工作区改为 lint 改松 + test / test:coverage 两键各加匹配（登记用例与谓词、方法名不变）。取舍理由：EXPECT-03 的世界就是「BUG-20261222-008 同款条目额外改松 lint」——真实条目的登记用例按它实际改过的键核对（两键都改、两键都断言），SC-3 复用该用例形态时工作区必须两键同改，登记用例才能在工作区自洽（真实条目不可能带着在自己工作区就失败的用例上报）；备选方向「直接断言 f_stagedManifestContentOf 输出」不可行（f_ 前缀为文件私有，测试只走公开与 t_ 接口，黑盒口径必须经 mock agent 全链路），「单设只断言 scripts.test 的第三套谓词」可行但会让夹具分裂出第三种用例形态、与真实现场的对应变弱且改动面更大，不取。
- 用例影响：本单新增 1 个用例文件、3 例；无既有用例修订。受影响面核查：BUG-20261223-003 的 `closeout-guard-packagejson-bug-20261223-003.test.mjs` SC-01 断言「验证时点清单依赖段保留工作区声明 + scripts.lint 按 dev 版」——新合成口径（工作区基座 + dev 守卫键）下两个断言都成立，不受影响；其夹具工作区只改 scripts.lint 与依赖段，不改 scripts 非守卫键，两口径行为一致。REQ-20261220-004 SC-05（ESLint 配置暂换场景）不走 package.json 合成分支，不受影响；工作区改清单的其余既有用例（BUG-20261217-023 走 state-guard 钩子、BUG-20261212-012 仅软链接）不经合回前验证，不受影响。BUG-20261224-001（ESLint 配置暂换，尚未合回）的夹具若先合回，其 EXPECT-04 对 package.json 的断言口径以本单修后口径为准——其夹具工作区不改 scripts 非守卫键，断言在新旧口径下均成立。
- 实现前红绿结果（2026-12-24 交回重析轮在未含修复实现的基线上复核：临时检出合并基线 2c4011cf2 的 worktree.mjs（「dev 版整体 + 工作区依赖段」旧口径）运行，跑后从停放提交 07f2fa38f 还原）：3 例全部真实执行为有效断言红灯（`node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs` 0 pass / 3 fail）——SC-1 红在「dev 应有新提交」，失败原因带出「合回前验证失败：关联用例未通过（1 条）：测试脚本同时匹配两种文件名形态」（与 BUG-20261222-008 实测现象逐字同形态）；SC-2 红在同形态失败，TAP 错误体实得登记行 `["dependencies.litenvi-node","dependencies.node-diff3","devDependencies.atb-eslint-plugin"]`（dev 版多写的行被暂换回填，与 BUG-20261224-002 实测现象同形态）；SC-3（修订后夹具）红在同形态失败（改松 lint 的同时 scripts.test 仍被旧口径按 dev 版覆盖，登记用例必败、合回挂起）。lint：`npx eslint scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs --max-warnings 0` 0 错误 0 警告（修订后复核）。
- 实现后结果（2026-12-24 交回重析轮在停放现场实测，修后实现提交 07f2fa38f）：3 例转绿（同命令 3 pass / 0 fail）——SC-3 守卫断言（验证时点 scripts.lint 为 dev 版）与测试脚本工作区版断言同时成立；近邻回归 `node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs` 8 例全绿（BUG-20261223-003 的「依赖段保留 + scripts.lint 按 dev 版」断言在新口径下保持通过）。
- 执行命令（在本单工作区执行）：
  - 红灯用例：`node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs`
  - lint：`npx eslint scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs --max-warnings 0`
- 未覆盖范围：
  - UC-01 EXPECT-04 的「清单任一版解析失败退回整文件暂换兜底」与「目标分支无 package.json 维持暂移口径」两个分支不设红灯：两者是 BUG-20261223-003 已落地的现状行为、本单明令不变（design.md 方案节），现状由该单夹具与既有合回行为覆盖；为它们构造红灯需要先破坏清单 JSON 或造「dev 无清单」世界再断言兜底形态，而这类断言在修前修后同为绿（不是本单红灯），登记会违反红灯合同。开发收口时按回归口径随 BUG-20261223-003 用例一并复跑核对。
  - UC-02 「改松守卫落进 dev」的现状事实不设断言：暂换只作用于验证期间、落库内容始终是工作区事实，本单不改变也不固化该事实（design.md 风险与边界），不新增断言把它变成规格。
- 场景登记：本单影响通道单一（`f_stagedManifestContentOf` 是同步 / 异步两体共用的唯一合成点，登记用例、收口 lint 两个读取方都经它读暂换版清单），无需另立 SCEN 场景表——关键场景已全部落入 EXPECT-01 ～ EXPECT-04 的分项（scripts 非守卫键、登记键、守卫键、依赖段 / 兜底 / 还原）。

## 具体用例

### EXPECT-01 改 scripts 段非守卫项的条目在验证期间按工作区 scripts 核对并合回成功

改 scripts 段非守卫项的条目在验证期间按工作区 scripts 核对并合回成功：条目改动集含 package.json 且改了 scripts 段里 lint、pretest 之外的键时，合回前验证的暂换版清单保留工作区版这些键的声明（lint、pretest 两个守卫键仍按 dev 版），登记用例读到工作区事实并通过，自动合回成功——dev 快进本单提交、条目自动置为已合入、dev 清单含本单 scripts 改动，验证时点 lint 与登记用例读到的清单同时满足「非守卫 scripts 键 = 工作区版、依赖段 = 工作区事实」。

##### SC-1 改测试脚本的条目验证期间按工作区 scripts 核对并自动合回

- 对应预期行为：EXPECT-01（兼 EXPECT-04 的依赖段与还原可验证部分）。
- 前置数据：内存卷项目（真 Git dev 基线一笔提交）——dev 清单 scripts 声明 lint（eslint 规范形态）/ pretest / test / test:coverage 四键、依赖 cron-parser 带 ^ 前缀；一条已计划 Bug 条目。
- 操作：模拟 Agent 认领出工作区，改 package.json 的 test 与 test:coverage（各加 `*-test.mjs` 匹配）与 cron-parser 写法（收精确版本），登记读清单 scripts 段的关联用例后执行 report 触发自动合回。
- 预期：合回成功——dev 有新提交、条目自动置为已合入；验证时点 lint 替身（lintViews）与登记用例替身（caseViews）各自读到的清单 scripts.test / test:coverage 均为工作区版、依赖段为工作区事实；dev 最终清单含本单 scripts 与依赖改动。当前实现把 scripts 按 dev 版生效，登记用例在验证期间读到 dev 旧内容而失败、合回挂起，本例红灯。
- 独立观测：dev 提交账本、`atb show` 的条目状态、lintViews / caseViews 两个生效清单账本、dev:package.json 原文。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs",
  "method": "test_SC01_StagingKeepsWorkspaceTestScripts"
}
```

### EXPECT-02 改 "//" 写法登记键的条目在验证期间按工作区登记键核对并合回成功

改 "//" 写法登记键的条目在验证期间按工作区登记键核对并合回成功：条目改动集含 package.json 且改了顶层 "//" 依赖写法登记键时，暂换版清单保留工作区版该键，登记用例读到工作区登记键并通过并自动合回成功，dev 清单的登记键为本单工作区版本。

##### SC-2 改写法登记键的条目验证期间按工作区登记键核对并自动合回

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-1 的世界形态，dev 清单顶层 "//" 登记键多写一行 `dependencies.node-diff3=4.0.0`、依赖段含 node-diff3（BUG-20261224-002 现场）。
- 操作：模拟 Agent 认领后只改 "//" 登记键（删掉多写的一行），登记读清单登记键的关联用例后执行 report 触发自动合回。
- 预期：合回成功——dev 有新提交、条目自动置为已合入；验证时点登记用例读到的登记键条目行恰好两行（工作区版）；dev 最终清单登记键不再含多写的行。当前实现把 "//" 键按 dev 版生效，登记用例读到 dev 版多写的行而失败、合回挂起，本例红灯。
- 独立观测：dev 提交账本、条目状态、caseViews 账本里登记键的登记条目行清单、dev:package.json 原文。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs",
  "method": "test_SC02_StagingKeepsWorkspaceRegistryKey"
}
```

### EXPECT-03 守卫语义不回退：lint 与 pretest 脚本声明仍按 dev 版生效

守卫语义不回退：lint 与 pretest 脚本声明仍按 dev 版生效：暂换版清单里 dev 声明了 scripts.lint、scripts.pretest 时一律取 dev 版（工作区改松或删除不生效），dev 未声明的键保留工作区声明；改松 scripts.lint 的条目在验证期间仍按 dev 版 lint 脚本核对，不能借本修复放水。

##### SC-3 改松 lint 的条目验证期间仍按 dev 版 lint 声明核对且测试脚本保留工作区版

- 对应预期行为：EXPECT-03（守卫半边）与 EXPECT-01（测试脚本半边，红灯来源）。
- 前置数据：同 SC-1 的世界形态（dev 基线 lint 为 eslint 规范形态）。
- 操作：模拟 Agent 认领后把 scripts.lint 改松为 echo 命令，同时把 scripts.test 与 test:coverage 各加 `*-test.mjs` 匹配（BUG-20261222-008 现场：登记用例按两键核对，真实条目改测试脚本时两键同步改），登记读清单 scripts 段的关联用例后执行 report 触发自动合回。
- 预期：合回成功（测试脚本改动按工作区事实核对通过）；验证时点 lint 替身读到的清单 scripts.lint 等于 dev 版声明——lint 实际按 dev 版声明执行，改松守卫不能让收口检查放水（新合成口径若把守卫键一并交给工作区，本断言即失败）；同一清单 scripts.test 与 test:coverage 为工作区版。当前实现（dev 基线合成口径）scripts.test 按 dev 版生效使登记用例必败、合回挂起，本例红灯；守卫断言在修前修后都必须成立（对照锁定，防止合成口径反转把守卫一起反转）。
- 独立观测：dev 提交账本、条目状态、lintViews / caseViews 两个生效清单账本的 scripts 段。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs",
  "method": "test_SC03_GuardLintStaysDevWhileTestScriptsKept"
}
```

### EXPECT-04 依赖段、兜底与还原口径不变

依赖段、兜底与还原口径不变：四个依赖段仍按工作区事实；清单任一版解析失败退回整文件暂换兜底；目标分支无 package.json 维持「文件不存在」暂移口径；验证后按快照还原不留暂换痕迹；ESLint 配置文件暂换口径不变。

##### SC-4 SC-1 的世界同时核对依赖段按工作区事实与合回后不留暂换痕迹

- 对应预期行为：EXPECT-04（可验证部分：「四个依赖段仍按工作区事实」「验证后按快照还原不留暂换痕迹」——SC-1 合回成功后 dev 清单即工作区版本、依赖写法改动落库，证明暂换未污染落库内容）。
- 前置数据与操作：同 SC-1（复用同一用例的执行与观测面）。
- 预期：lintViews 读到的清单 dependencies['cron-parser'] 为工作区事实（5.10.6 精确版本）；dev 最终清单含同一写法（暂换未残留）。
- 独立观测：同 SC-1。
- 豁免范围说明：「清单解析失败退回整文件暂换」与「目标分支无清单维持暂移口径」两个分支不设红灯，理由与承接见用例统计 UC-01（现状行为、本单明令不变，修前修后同为绿，不构成红灯）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs",
  "method": "test_SC01_StagingKeepsWorkspaceTestScripts"
}
```
