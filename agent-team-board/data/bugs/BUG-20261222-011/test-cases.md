# 用例 — BUG-20261222-011 dev 全量测试存在 36 例既有失败

本单的用例是**既有失败用例的红灯登记**。36 例失败按失败诊断形态分三类处置：20 例为有效断言红灯（TAP 诊断 `code: 'ERR_ASSERTION'`），直接用 code-ref-js 引用登记为红灯用例（现状红，修复后应转绿）；15 例失败形态为工具层异常或诊断截断（`code: 'ERR_TEST_FAILURE'`——夹具装配破坏导致工具效果真实执行后抛错，或大差异 diff 截断丢码、Playwright 等待超时），按核验合同不属有效断言红灯，不登记引用，修复后随全量验收转绿；1 例负载敏感（单跑复绿）归 EXPECT-08。本单不新增测试文件、不删除任何既有用例；各簇的用例修订（预期对齐已合入规格）在开发阶段实施，修订后引用同步更新。

## 用例统计

- **红灯登记总数：20 例**（全部为既有用例的具名回调引用，分布见下表）。每例均已真实运行确认当前为断言红灯（单文件复跑 13 个失败文件，35 例复红、confirm-multi-instance 复绿；本轮 20 例的 TAP 诊断均为 `code: 'ERR_ASSERTION'`）。修复后全部复绿（开发阶段分簇验证）。
- **断言形态不符未登记：15 例**（UC-04）：失败本身真实、单跑稳定复现，但诊断形态不满足「有效断言红灯」——12 例为守卫夹具装配破坏后工具层异常抛出（S1/S2/S3、codex 命令钩子、lite-ai-agent ZCode、fixture 自检 4 例、init-adapter SC-06/SC-13），2 例为 deepEqual 大差异 diff 被截断丢码（eslint.config SC-4.1 与 REQ-20261210-001 SC-05），1 例为 Playwright 失败形态（SC-PROJECT-24）。修复后全部复绿。
- **负载敏感未登记：3 例**（UC-01 / EXPECT-08）：confirm-multi-instance（本轮全量失败、单文件复跑复绿）、release-skipped-npm SC-03 与 feedback-channel SC-09（创建时两次实测偶发、本轮全量未触发）。按 v2 合同不冒充红灯，加固后以全量连续两次 0 失败验收。另有已登记用例 EXPECT-02 SC-18 在基线重落核验中发现并发负载下偶发失败——根因在共享夹具的会话轮询聚合（非用例正文问题），夹具加固一并归入 EXPECT-08 第 4 项，用例引用保持登记（详见用例影响与 EXPECT-08）。
- **开发阶段新增登记：1 例**（EXPECT-04 形态守护）：`scripts/tests/config/eslint.config.test.mjs` 的「公共接口清单一致性接线块范围守护」——按 EXPECT-04 验收口径（新块形态由既有 SC-07-02 同等守护）新增，写出时即为绿灯（开发新增用例不要求红灯），登记引用块见 SC-32。
- **执行命令（分析阶段实测）**：
  - 全量：`npm test` → 2498 例 / 36 失败 / 2462 通过，退出码 1（2026-12-22 晚，本单工作区 dev 快照）。
  - 红灯复跑：`node --test scripts/tests/bin/agent/codex.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/hooks.test.mjs scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs scripts/tests/bin/tasks/confirm-multi-instance.test.mjs scripts/tests/config/eslint.config.test.mjs scripts/tests/config/package.test.mjs scripts/tests/ui/project/project-init.test.mjs scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs` → 119 例 / 35 失败（除负载敏感 1 例外全部稳定复红），退出码 1。
- **用例影响（变更说明）**：分析阶段零新增、零删除、零修订——全部红灯引用指向既有用例。开发阶段按 EXPECT-01～08 实施：EXPECT-01/02 只改 `scripts/tests/lib/mock-agent.mjs` 夹具（MODULE_COPIES 补守卫闭包缺失的 code-scan.mjs）不改用例正文；EXPECT-03 修订 root-doc-delete-reverify 4 例预期（对齐 BUG-20261221-008 新默认：删除随 doc 组进 dev、主仓零残留，用例名与回调名不变）；EXPECT-04 修订 eslint.config.test.mjs 移除清单并新增 1 例形态守护用例（已登记）；EXPECT-05 改 4 个随包分发 skills 文档行文（去 5 处完整单号、语义不变）；EXPECT-06 修订 SC-16 断言沿 manual-upload 流程（回调名不变）；EXPECT-07 修订 SC-PROJECT-24 联动观测路径（回调名不变）；EXPECT-08 加固 3 例负载敏感用例的等待写法（谓词文件存在才读 / 定位收紧锚点 / 阈值对齐闸门口径）。不修改 eslint.config.mjs、hooks.json、litenvi-node 与任何业务实现（实跑证伪检查：B 簇删除随 doc 组进 dev 且主仓零残留，与 BUG-20261221-008 已合入规格一致，无实现回归）。
- **交回分析轮（基线重落，run-20261222-223748-18f8）**：开发轮停放现场的全部用例修订（EXPECT-03 四例断言重写、EXPECT-04 移除清单与 JSDoc 修订、EXPECT-06 SC-16 断言重排、EXPECT-07 SC-PROJECT-24 观测路径、EXPECT-08 三例等待写法）已逐一核对新规格一致；引用块 21 个全部可解析到唯一具名用例（回调名未变，仅 3 例用例标题文案随新默认改名）。本轮新修订 1 处测试装配：`scripts/tests/lib/mock-agent.mjs` 的 Codex 会话轮询（run 与 execCommand 两处）由逐轮覆盖改为逐轮累积输出——宿主按 outputRead 游标增量返回输出，覆盖式取末轮会在并发负载下丢掉先前增量，EXPECT-02 SC-18 的放行命令输出因此偶发为空（JSON.parse 抛「Unexpected end of JSON input」）；修复后并发 2 轮 136 例全绿、该文件单跑 3 轮全绿，用例正文与断言零改动、引用块字段不变。基线已重落：EXPECT-08 由 3 例扩为 4 项，开发可持本基线复工。

| 预期行为 | 登记红灯 | 未登记（形态不符） | 文件 |
| --- | --- | --- | --- |
| EXPECT-01 守卫夹具副本清单覆盖守卫依赖闭包 | 3 | 4 | guard-fixture-closure(-branches)-bug-20261204-005 |
| EXPECT-02 钩子拦截类用例全部复绿，拦截语义不放宽 | 10 | 8 | hooks / codex / lite-ai-agent / merged-state-guard / mock-agent-init-adapter |
| EXPECT-03 根文档「删除随收口」用例按 BUG-20261221-008 新默认修订 | 4 | 0 | root-doc-delete-reverify-bug-20261221-006 |
| EXPECT-04 eslint.config 自有追加比较补齐 manifest 一致性接线块 | 0 | 2 | config/eslint.config.test.mjs |
| EXPECT-05 打包 skills 文档无完整单号 | 1 | 0 | config/package.test.mjs |
| EXPECT-06 发布运行对齐「等待人工上传」 | 0 | 1 | ui/tasks/manifest-language-downstream-req-20261218-014 |
| EXPECT-07 提交索引轮询对齐限频预算 | 0 | 1 | ui/project/project-init.test.mjs |
| EXPECT-08 负载敏感加固（不登记红灯） | 0 | 0 | bin/tasks/confirm-multi-instance、ui/build/release-skipped-npm、ui/requirements/feedback-channel |

## 场景登记

- SCEN-01 守卫夹具副本清单缺守卫传递依赖，守卫在夹具世界加载失败被放行（对应：EXPECT-01 SC-01～SC-07、EXPECT-02 SC-08～SC-26）。
- SCEN-02 根文档删除随收口的默认已翻转，旧「带回主仓」断言失效（对应：EXPECT-03 SC-27～SC-30）。
- SCEN-03 eslint.config 新增自有接线块未入比较清单，工厂等价断言多出差异（对应：EXPECT-04 SC-31～SC-32）。
- SCEN-04 随包分发的 skills 文档被写入完整单号，打包门禁命中（对应：EXPECT-05 SC-33）。
- SCEN-05 发布第⑬步改为等待人工上传，旧「自动收尾」断言等不到终态（对应：EXPECT-06 SC-34）。
- SCEN-06 提交索引后台轮询加限频预算后，页面时钟联动断言在预算期内等不到新提交（对应：EXPECT-07 SC-35）。
- SCEN-07 全量负载下等待写法不稳，单跑复绿的三例负载敏感用例（处置：UC-01）。
- SCEN-08 dev 全量测试恢复 0 失败的总验收（对应：EXPECT-01、EXPECT-02、EXPECT-03、EXPECT-04、EXPECT-05、EXPECT-06、EXPECT-07、EXPECT-08——由各预期条目 SC 用例集合与两次全量复核共同验收，无独立用例）。
- SCEN-09 共享夹具的 Codex 会话轮询逐轮覆盖返回值，并发负载下丢掉先前增量，已登记用例 EXPECT-02 SC-18 的放行命令输出偶发为空（对应：EXPECT-02 SC-18——用例正文与断言零改动，加固随 EXPECT-08 第 4 项在本轮基线重落完成）。

## 具体用例

### EXPECT-01 守卫夹具副本清单覆盖守卫依赖闭包

夹具副本清单（mock-agent.mjs MODULE_COPIES）当前缺 `scripts/lib/code-scan.mjs`（守卫闭包 9 文件、清单 8 文件）。修复后以下 7 例复绿；其中 3 例为断言红灯已登记引用，4 例红灯形态为守卫加载失败后工具层异常抛出（`ERR_TEST_FAILURE`，UC-04）不登记引用、保留 SC 说明块。

#### 正常流程

##### SC-01 拷贝清单装配后守卫可加载并拦截状态直写

直接点名缺失项：「夹具拷贝清单缺少守卫依赖：scripts/lib/code-scan.mjs」。修复验收：清单补齐后装配可加载、拦截真实发生。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs",
  "method": "testGuardFixtureCopiesLoadAndBlockStatusWrite"
}
```

##### SC-02 清单条目在仓库存在且副本与源码一致

当前红灯形态：守卫加载失败被放行，Write 触到 litenvi 1.3.0 读态校验抛「File has not been read yet」（工具层异常，不登记引用）。修复验收：副本清单与源码逐一一致、拦截恢复。

##### SC-03 副本内相对导入含动态 import 都能在插件根解析

当前红灯直接报出缺失：`swift/lintest-info.mjs → ../../code-scan.mjs` 解析不到。修复验收：副本闭包自洽。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs",
  "method": "testGuardFixtureCopiesResolveEveryRelativeImport"
}
```

##### SC-04 钩子配置调起的守卫脚本都在拷贝清单内

当前红灯形态：守卫脚本加载失败（工具层异常，不登记引用）。修复验收：hooks.json / codex.json 调起的守卫及其依赖全部在清单内、真实执行拦截。

##### SC-05 未播种状态文件的新建被拦截且不落盘

当前红灯：`blocked=false`（守卫失效放行，断言红灯）。修复验收：恢复拦截且不落盘。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs",
  "method": "testGuardBlocksCreatingStatusFileWithoutSeed"
}
```

##### SC-06 卷卸载重建后守卫仍拦截重复直写

当前红灯形态：放行后 Write 抛「File has not been read yet」（工具层异常，不登记引用）。修复验收：重建世界后拦截恢复。

##### SC-07 夹具世界拦截的是守卫副本而非仓库源码

当前红灯形态：副本加载失败放行，Write 抛读态错误（工具层异常，不登记引用）。修复验收：拦截由插件根内副本执行。

### EXPECT-02 钩子拦截类用例全部复绿，拦截语义不放宽

夹具闭包补齐后守卫恢复拦截语义，19 例复绿；其中 10 例为断言红灯（`blocked=false` 断言失败）已登记引用，其余红灯形态为守卫失效后工具层异常抛出（UC-04）。验收口径：被拦截调用拿到 `blocked=true` 与可读原因、文件不变，放行调用真实落盘；如放行路径触到 litenvi-node 1.3.0 严格工具语义（先 Read 再写、补丁上下文逐字一致），按新语义修订用例装配，不放宽守卫断言。

#### 正常流程

##### SC-08 Agent Write 直写条目状态文件被拦截且文件未变

当前红灯形态：守卫失效放行后 Write 抛「File has not been read yet」（工具层异常，不登记引用）。修复验收：恢复拦截、文件不变。

##### SC-09 Agent Edit 直写条目状态文件等价拦截

当前红灯形态：同 SC-08（工具层异常，不登记引用）。修复验收：Edit 与 Write 同 matcher 拦截。

##### SC-10 Agent 无锁 Write 插件源码被拦截且内容未变

当前红灯形态：同 SC-08（工具层异常，不登记引用）。修复验收：无锁源码写入被拦截、内容未变。

##### SC-11 Agent Bash 流程外裸 git commit 被拦截

当前红灯：`blocked` 相关断言失败（守卫放行导致）。修复验收：恢复拦截并给出提交通道指引。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S6_Agent_Bash_流程外裸_git_commit_被拦截"
}
```

##### SC-12 Agent exec_command 流程外裸 git commit 等价拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S7_Agent_exec_command_流程外裸_git_commit_等价拦截"
}
```

##### SC-13 Agent 执行 atb status accepted（人工专属）被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S8_Agent_exec_command_atb_status_accepted_人工专属_被拦截"
}
```

##### SC-14 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S10_Agent_apply_patch_触碰状态文件被拦截_patch_目标解析"
}
```

##### SC-15 Codex 命令钩子按配置调起守卫并拦截状态直写

当前红灯形态：守卫失效放行后补丁效果执行，抛「apply_patch：找不到补丁上下文」（工具层异常，不登记引用）。修复验收：apply_patch 条目恰好调起一次 file 模式守卫并拦截。

##### SC-16 ZCode 宿主经 lite-ai-agent 调起守卫并拦截状态直写

当前红灯形态：工具层异常（不登记引用）。修复验收：宿主按 hooks.json 调起守卫并拦截。

##### SC-17 Codex 宿主按 command 型配置拦截状态补丁

当前红灯：拦截断言失败（守卫放行导致）。修复验收：command 型配置按守卫结论拦截状态补丁。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs",
  "method": "test_Codex_宿主按_command_型配置拦截状态补丁"
}
```

##### SC-18 Codex 宿主的命令型工具按守卫结论拦截或放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs",
  "method": "test_Codex_宿主的命令型工具按守卫结论拦截或放行"
}
```

基线重落轮补充记录：夹具会话轮询聚合修复（EXPECT-08 第 4 项）后本例在并发负载下复绿；用例正文与断言零改动。

##### SC-19 Agent 执行 atb status merged 被守卫拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs",
  "method": "testGuardBlocksAtbStatusMerged"
}
```

##### SC-20 Agent 调状态接口置已合入被守卫拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs",
  "method": "testGuardBlocksHttpStatusApiMerged"
}
```

##### SC-21 人工专属状态命令对 Agent 终端被拦截、对人工终端放行

当前红灯：`blocked` 断言失败（守卫放行导致）。修复验收：Agent 被拦、人工终端放行。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_05_人工专属状态命令对_Agent_终端被拦截_对人工终端放行"
}
```

##### SC-22 Agent Write 直写条目状态文件被拦截且文件未变（init-adapter 装配）

当前红灯形态：守卫失效放行后 Write 抛读态错误（工具层异常，不登记引用）。修复验收：恢复拦截、文件不变。

##### SC-23 Agent Edit 直写条目状态文件等价拦截（init-adapter 装配）

当前红灯：拦截断言失败（守卫放行导致）。修复验收：恢复拦截。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_07_Agent_Edit_直写条目状态文件等价拦截"
}
```

##### SC-24 ZCode 补丁放行时真实落盘，改写状态文件时被拦截

当前红灯：状态文件补丁未被拦截（断言失败）。修复验收：放行路径的 Add File 补丁真实落盘（严格补丁引擎下 Add File 无需上下文）；状态文件补丁被拦截。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_10_ZCode_补丁放行时真实落盘_改写状态文件时被拦截"
}
```

##### SC-25 Codex 补丁改写状态文件被拦截，普通补丁放行落盘

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_11_Codex_补丁改写状态文件被拦截_普通补丁放行落盘"
}
```

##### SC-26 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分

当前红灯形态：守卫失效使四类结果混同（工具层异常路径触发，不登记引用）。修复验收：四类结果恢复可区分（守卫拒绝 = blocked；工具自身失败如补丁上下文不匹配、old_string 不唯一照原样抛出）。

### EXPECT-03 根文档「删除随收口」用例按 BUG-20261221-008 新默认修订

现行默认：未登记、未提交的根第一层文档改动（含删除）随本单收口 doc 组进 dev（分组暂存 `git add -A` 口径含删除），仅 `atb:root-docs-hold` 反向声明的才带回主仓。4 例按旧默认编写（主仓应有未提交带回），当前红灯「主仓应恰好一条未提交改动」实得 0；修订预期后复绿。4 例均为断言红灯，全部登记。

#### 正常流程

##### SC-27 复验前删除已随 doc 组进 dev，收口一次完成

修订方向：断言删除进入 dev doc 组（复验读 dev 时文件已不存在，关联用例通过）、主仓零未提交残留。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testCloseoutAppliesDeletionBeforeReverify"
}
```

##### SC-28 复验失败时删除保留在 dev 不回滚

修订方向：复验失败不回滚已进 dev 的删除（对齐 008 后的落账语义），原「带回差异保留主仓」的观测改为 dev 侧事实。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testFailedReverifyKeepsAppliedDeletion"
}
```

##### SC-29 重试收口幂等，删除去向后复验通过并完成清理

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testRetryCleanupRecoversDeletionDeadlock"
}
```

##### SC-30 dev 前进后在当前 dev 上重新复验通过并完成清理

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testReverifyAtCurrentRecoversDeletionDeadlock"
}
```

### EXPECT-04 eslint.config 自有追加比较补齐 manifest 一致性接线块

REQ-20261221-005 在 eslint.config.mjs 追加了 `atb-local/stack-api-manifest-consistency` 接线块（files 限 stack-support 目录），用例的自有追加移除清单未跟上，deepEqual 与插件工厂产出比对多出一块。修订移除清单后复绿；「除登记块外零自有追加」约束不放宽。两例失败均为断言差异（deepEqual），但差异 diff 过大被测试运行器截断、TAP 诊断丢掉断言码（`ERR_TEST_FAILURE`），按核验合同不登记引用（UC-04）；修复后复绿。

#### 正常流程

##### SC-31 no-undef 接线来自插件工厂且 ATB 无自有分片

修订方向：`f_ownAdditionsRemoved()` 补识别新接线块，deepEqual 恢复相等；修订记录按文件内既有「经 REQ-xxxx 修订」格式续写。

##### SC-32 接线是唯一自有追加且公共配置不承担

同口径修第二处比较断言；新块的形态（恰好一个、error、files 范围）按 REQ-20261218-002 SC-07-02 的守护口径补同等守护。

开发阶段按上述口径新增 1 例形态守护用例（开发新增用例，写出时即为绿灯、不要求红灯；回调具名）：

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_公共接口清单一致性接线块范围守护"
}
```

##### SC-36 公共接口清单一致性接线块范围守护（开发新增，登记引用如上）

场景：该规则接线块恰好一个、以 error 级接线、files 全部限定在 stack-support 目录下（沿 REQ-20261218-002 SC-07-02 的形态守护口径）；守护「除登记块外零自有追加」的约束不放宽。

### EXPECT-05 打包 skills 文档不再含完整单号

门禁用例本身正确（BUG-20261212-009 定的约定），修复在文档侧：4 个随包分发 skills 文档去掉 5 处完整单号、保留语义（README EXPECT-05）。改完本例复绿。

#### 正常流程

##### SC-33 打包 skills 文档全文无单号且扫描覆盖发布清单

当前红灯命中 4 文件 5 处（BUG-20261221-008 ×2、BUG-20261221-009 ×3）。修复验收：逐文件扫描零命中、扫描覆盖全部打包文件。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "test_打包skills文档全文无单号且扫描覆盖发布清单"
}
```

### EXPECT-06 发布运行用例对齐第⑬步「等待人工上传」流程

BUG-20261221-003 后 npm 目标发布运行停 `manual-upload`，人工上传后经「查询版本」收口。用例 30 秒等待 `succeeded|failed|canceled` 实得 `manual-upload` 超时（Playwright 等待超时形态，诊断码不满足断言红灯，不登记引用，UC-04）。按新流程修订断言后复绿。

#### 正常流程

##### SC-34 显式 ts 的项目发布栈解析照常走 npm 通道

修订方向：保留原意图（栈解析拿得到、不被「技术栈未配置发布」拦阻、走 npm 通道），断言改为——第⑬步进入 manual-upload 且步骤含上传命令与仓库地址，再经查询打桩（版本已存在）收口 succeeded。

### EXPECT-07 提交索引轮询用例对齐后台轮询限频预算

BUG-20261220-019 后台轮询（poll=1）15 秒预算期内复用既有索引；页面时钟快进跨越不了真实时间预算，外部提交后详情抽屉等不到新提交号（Playwright 元素等待超时形态，不登记引用，UC-04）。按预算口径修订联动断言后复绿。

#### 正常流程

##### SC-35 提交索引轮询联动与签名剪枝

修订方向：联动断言改经预算外可观察路径（用户主动请求即时重建入口，如提交后重新展开「提交状态」），保留「签名不变不重建已打开详情」「索引重读零 Git 提交追加」「轮询零写请求」等既有断言；不用真实睡眠等预算。

### EXPECT-08 负载敏感用例加固（3 例不登记红灯 + 1 例已登记用例的夹具加固）

前三例单跑复绿、仅全量负载下失败，按 v2 合同不登记红灯（单跑核验会得到假绿）。第 4 项为交回分析轮（基线重落）新发现：已登记用例 EXPECT-02 SC-18 在并发负载下偶发失败，根因在共享夹具的会话轮询聚合而非用例正文，夹具修复后复绿。加固后验收：等待条件改为等可观察信号，全量 `npm test` 连续两次 0 失败。

- confirm-multi-instance「原实例退出后第二实例提示确认任务已中断」：点击「确认并继续」后状态文件 15 秒轮询窗内未落盘，读谓词抛 ENOENT（本轮全量失败、单文件复跑复绿）。加固方向：读谓词改「文件存在才读」再等状态，真实等待不吞错。
- release-skipped-npm SC-03（创建时实测偶发，本轮全量绿）：按钮选择器 strict mode 竞态，定位收紧到当前面板再断言。
- feedback-channel SC-09（创建时实测偶发，本轮全量绿）：200ms 计时阈值断言，改虚拟时钟或闸门。
- EXPECT-02 SC-18（lite-ai-agent「Codex 宿主的命令型工具按守卫结论拦截或放行」，基线重落轮新增）：A 簇夹具修复恢复守卫拦截后，本例走到放行命令断言段；并发负载下 `atb list --json` 输出偶发为空（exit_code=0、output 为空串），JSON.parse 抛「Unexpected end of JSON input」。归因：宿主 exec_command 会话按 outputRead 游标增量返回输出（litenvi-node 的 f_collect），共享夹具 run 与 execCommand 的轮询循环每轮覆盖返回值——命令输出落在首个收集窗口、进程退出拖过该窗口时，末轮增量恰为空。单跑命令在 1 秒收集窗口内完成故永不触发；实测并发 15 文件 2/2 失败、单跑 4/4 通过。加固：夹具两处轮询改逐轮累积输出（测试装配修订，不改用例正文与断言、不改 litenvi 依赖）；修复后并发 2 轮 136 例全绿、该文件单跑 3 轮全绿。

## 未覆盖范围

- **UC-01 三例负载敏感用例未登记红灯**（SCEN-07 处置）：confirm-multi-instance、release-skipped-npm SC-03、feedback-channel SC-09 在单跑或本轮全量下为绿，作为红灯登记无法通过「真实断言红灯」核验；它们的修复与加固效果由 EXPECT-08 的验收口径（连续两次全量 0 失败）承接。（结论：不登记红灯——三例单跑或本轮全量为绿，登记即假绿、无法通过真实断言红灯核验；落实：归入 EXPECT-08 加固，验收为等待写法改可观察信号后全量 `npm test` 连续两次 0 失败）
- **UC-02 放行路径严格语义适配未单独登记红灯**：当前实跑未发现纯放行路径用例失败（S4 / S5 / S5c 均绿），夹具闭包补齐预计恢复全簇；开发期若复跑发现放行路径用例仍触 litenvi-node 1.3.0 严格工具语义，按新语义修订装配并在本文件补登记引用。（结论：不处理——当前实跑未见纯放行路径失败，预计补齐夹具副本后全簇复绿；开发期复跑 EXPECT-01/02 全簇确认，若出现按新语义修订装配并在本文件补登记）
- **UC-03 共享层巡检兜底机制不在本单范围**：v2 收口只跑 lint 与本单关联用例是已确认流程，共享夹具 / 配置 / 文档的巡检兜底机制（如何让共享层破坏更早被发现）超出本单范围。（结论：不处理——v2 验证范围是已确认的流程约定，本单只恢复全量基线为 0 失败作为兜底事实；巡检机制建设如需推进按需求流程另行登记）
- **UC-04 十五例断言形态不符的失败未登记红灯引用**：失败真实且单跑稳定复现，但诊断形态不满足「有效断言红灯」——12 例守卫夹具装配破坏后工具层异常抛出（S1/S2/S3、codex 命令钩子、lite-ai-agent ZCode、fixture 自检 SC-02/SC-04/SC-06/SC-07、init-adapter SC-22/SC-26），2 例 deepEqual 大差异 diff 被截断丢码（eslint.config SC-31/SC-32），1 例 Playwright 失败形态（SC-35）。（结论：不登记红灯——核验合同只认 TAP 诊断含断言码的红灯，工具层异常与截断诊断不能冒充断言红灯；落实：修复随 EXPECT-01/02/04/06/07 的分项验收与全量连续两次 0 失败承接，开发期若把其中用例改为断言形态可补登记）
