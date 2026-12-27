# 用例 — BUG-20261224-005 dev 全量测试红灯从 2 例涨到 75 例：守卫与钩子拦截类用例大面积失败

本单的用例由两部分组成：①既有失败用例的红灯登记（62 例，全部为 TAP 诊断 `code: 'ERR_ASSERTION'` 的有效断言红灯——登记时已真实运行确认红，修复后应转绿，沿用 BUG-20261222-011 的既有失败登记口径）；②本单新增 1 例夹具依赖根防线用例（写出即红，EXPECT-01 契约 + EXPECT-02 端到端）。本单不删除任何既有用例、不改回执核验逻辑、不放宽守卫与规则断言；开发阶段修 A 族夹具依赖根推导、补 B 族样例注释模板，全部红灯用例随之复绿。

## 用例统计

- **登记红灯总数：63 例**。其中既有失败用例 62 例（A 族 49 例 + B 族 13 例），本单新增 1 例（`scripts/tests/bin/agent/guard-fixture-dep-root-bug-20261224-005.test.mjs`，分析轮已真实跑红：断言「依赖根应是 node_modules 目录本身」拿到 `actual: 'src'`，确认 A 族根因形态；ESLint 0 错误 0 警告）。
- **断言形态不符未登记：12 例（UC-01）**：失败本身真实、单跑稳定复现，但失败形态是守卫副本加载失败后工具效果真实执行抛出的工具层异常（`code: 'ERR_TEST_FAILURE'`，如 Write 未先 Read 的「File has not been read yet」），不满足「有效断言红灯」登记口径，不登记引用、保留 SC 说明与清单（见「未覆盖范围」），修复后随全量验收转绿。
- **各预期行为分布**：EXPECT-01（依赖根推导契约）1 例（新增，兼作 EXPECT-02 关联）；EXPECT-02（守卫拦截复绿）49 例既有 + 1 例新增关联；EXPECT-03（refine 样例四要素）13 例既有；EXPECT-04（全量恢复 0 失败）无独立用例，以两次全量复核验收（豁免专用用例：全量基线本身即验收方式，逐例引用无意义）。
- **执行命令（分析阶段实测）**：
  - 全量：`npm test` → 2554 例 / 74 失败 / 2480 通过，退出码 1（2026-12-24 14:28，主仓 dev bfb5055a4，本地链接布局；日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-24T06-28-24-3NZ.log`）。
  - 新增用例：`node --test scripts/tests/bin/agent/guard-fixture-dep-root-bug-20261224-005.test.mjs` → 1 例失败（断言红灯，本单工作区与主仓均复现）。
- **用例影响（变更说明）**：
  - **保留**：全部既有用例正文与断言零改动——它们的预期仍是当前已确认规格（守卫应拦截、回执应通过），失败源于夹具装配缺陷（A）与夹具内容过期（B），不是规格变化。
  - **新增**：EXPECT-01 的依赖根推导契约用例 1 例（新文件，见 SC-01）。
  - **修改（开发阶段，让既有过期用例恢复）**：B 族 5 个测试文件内嵌样例生成器补「输入：」「预期：」注释要素，与既有失败用例的对应关系（编号按具体用例节）：`case-registration-req-20261125-004.test.mjs` 模板恢复 → SC-51（SC-07）、SC-52（SC-17）转绿；`refine-done-reject-no-item-ids-bug-20261212-009.test.mjs` → SC-53 转绿；`refine-existing-refs-bug-20261128-008.test.mjs` → SC-54～SC-57 转绿；`refine-spec-baseline-req-20261201-001.test.mjs` → SC-58 转绿；`spec-mapping-no-dedicated-case-req-20260916-008.test.mjs` → SC-59～SC-63 转绿。A 族夹具修复对应关系：`scripts/tests/lib/installed-atb.mjs` 依赖根推导修复 → SC-01～SC-50 与 UC-01 全部转绿。
  - **删除**：无。

## 场景登记

- SCEN-01 litenvi-node/atb-eslint-plugin 经符号链接本地安装时，i_dependencyRoot() 按真实路径推导落到依赖包检出目录的上级，守卫副本 espree 解析失败、守卫按放行处理，A 族拦截断言整体失真（对应：EXPECT-01 SC-01、EXPECT-02 SC-02～SC-50）。
- SCEN-02 refine 回执核验的内嵌样例用例只带「场景：」注释，被现行四要素规则报错，期望回执照常通过的用例失败（对应：EXPECT-03 SC-51～SC-63）。
- SCEN-03 守卫副本加载失败后 12 例失败形态为工具层异常，不是断言红灯，不登记引用、随夹具修复转绿（处置：UC-01）。
- SCEN-04 dev 全量恢复 0 失败的总验收（对应：EXPECT-01、EXPECT-02、EXPECT-03、EXPECT-04——由各预期 SC 用例集合与 npm 布局、本地链接布局两次全量复核共同验收，无独立用例）。

## 具体用例

### EXPECT-01 守卫夹具依赖根在任何官方布局下都指向含声明依赖的 node_modules

前置数据：仓库依赖按 npm 或本地链接布局安装。真实入口：`node --test` 运行新增防线文件；夹具内经 mock Agent 宿主工具发起 Write。独立观测：`i_dependencyRoot()` 返回值、状态文件内容不变。

#### 正常流程

##### SC-01 依赖根推导正确时守卫夹具在本地链接布局下仍拦截状态直写（新增，兼验证 EXPECT-02）

本单新增夹具依赖根防线用例（`code: 'ERR_ASSERTION'` 断言红灯，登记时实测：expected 'node_modules' / actual 'src'）。先断依赖根契约（basename 为 node_modules、其下 espree 与 litenvi-node 可解析），再断夹具端到端拦截（blocked=true、原因含「已拦截」、状态文件不变）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-dep-root-bug-20261224-005.test.mjs",
  "method": "testDependencyRootAndGuardFixtureInterception"
}
```

### EXPECT-02 守卫钩子拦截类用例全部复绿，拦截语义不放宽

A 族既有失败用例的红灯登记（49 例，全部 ERR_ASSERTION 断言红灯；与 SC-01 新增用例同根因）。登记时逐例在全量实测中失败；修复 `installed-atb.mjs` 依赖根推导后全部复绿。各用例的操作、断言与独立观测以用例正文为准（引用块即完整源码），此处不复制。

#### 正常流程

##### SC-02 SC-01 业务项目工作区内持锁合规提交根目录文档放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testBusinessWorktreeDocCommit"
}
```

##### SC-03 SC-02 工作区内子目录文档与 SKILL 文档按位置放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testPositionScopeDocCommit"
}
```

##### SC-04 SC-03 工作区内配置文件放行、疑似密钥文件强制排除

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testConfigAllowedSecretsExcluded"
}
```

##### SC-05 SC-04 业务项目主仓文档合规提交放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testMainRepoDocCommitAllowed"
}
```

##### SC-06 SC-05 拦截提示写明文档与配置的提交通道

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testHintMentionsConfigScope"
}
```

##### SC-07 SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整

```code-ref-js
{
  "path": "scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testCommitGuardHintHasNoItemIds"
}
```

##### SC-08 状态文件未播种时新建状态文件被拦截且不落盘

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs",
  "method": "testGuardBlocksCreatingStatusFileWithoutSeed"
}
```

##### SC-09 守卫夹具按拷贝清单装配后可加载并拦截状态直写

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs",
  "method": "testGuardFixtureCopiesLoadAndBlockStatusWrite"
}
```

##### SC-10 夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs",
  "method": "testFixtureCopiesLoadAndWorldVerdictBlocksWrite"
}
```

##### SC-11 夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误

```code-ref-js
{
  "path": "scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs",
  "method": "testStatusPatchBlockedWithoutPatchParseError"
}
```

##### SC-12 S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S10_Agent_apply_patch_触碰状态文件被拦截_patch_目标解析"
}
```

##### SC-13 S6 Agent Bash 流程外裸 git commit 被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S6_Agent_Bash_流程外裸_git_commit_被拦截"
}
```

##### SC-14 S7 Agent exec_command 流程外裸 git commit 等价拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S7_Agent_exec_command_流程外裸_git_commit_等价拦截"
}
```

##### SC-15 S8 Agent exec_command atb status accepted（人工专属）被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/hooks.test.mjs",
  "method": "test_S8_Agent_exec_command_atb_status_accepted_人工专属_被拦截"
}
```

##### SC-16 Codex 宿主的命令型工具按守卫结论拦截或放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs",
  "method": "test_Codex_宿主的命令型工具按守卫结论拦截或放行"
}
```

##### SC-17 Codex 宿主按 command 型配置拦截状态补丁

```code-ref-js
{
  "path": "scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs",
  "method": "test_Codex_宿主按_command_型配置拦截状态补丁"
}
```

##### SC-18 SPEC-17-01 Agent 执行 atb status merged 被守卫拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs",
  "method": "testGuardBlocksAtbStatusMerged"
}
```

##### SC-19 SPEC-17-02 Agent 调状态接口置已合入被守卫拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs",
  "method": "testGuardBlocksHttpStatusApiMerged"
}
```

##### SC-20 SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_05_人工专属状态命令对_Agent_终端被拦截_对人工终端放行"
}
```

##### SC-21 SC-07 Agent Edit 直写条目状态文件等价拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_07_Agent_Edit_直写条目状态文件等价拦截"
}
```

##### SC-22 SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_10_ZCode_补丁放行时真实落盘_改写状态文件时被拦截"
}
```

##### SC-23 SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs",
  "method": "test_SC_11_Codex_补丁改写状态文件被拦截_普通补丁放行落盘"
}
```

##### SC-24 SC-01 主仓无锁修改新增产品文档放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs",
  "method": "testMainRepoWriteExpansion"
}
```

##### SC-25 SC-02 工作区内产品文档无锁修改放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs",
  "method": "testWorktreeWriteExpansion"
}
```

##### SC-26 SC-04 主仓通道②接受产品文档全集合规提交

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs",
  "method": "testMainRepoCommitChannelExpansion"
}
```

##### SC-27 SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs",
  "method": "testWorktreeCommitLockCondition"
}
```

##### SC-28 SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs",
  "method": "testCdThenRelativeRedirectDenied"
}
```

##### SC-29 SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs",
  "method": "testCdSemicolonSedInPlaceDenied"
}
```

##### SC-30 SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs",
  "method": "testCdThenTeeDenied"
}
```

##### SC-31 SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs",
  "method": "testCdThenCpDenied"
}
```

##### SC-32 SC-25 工作区里没有该条目的认领锁时，写源码被拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs",
  "method": "testWorktreeWriteWithoutItemLockDenied"
}
```

##### SC-33 SC-26 工作区的分支不是 dev/main，也不豁免

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs",
  "method": "testWorktreeBranchExemptionDoesNotApply"
}
```

##### SC-34 SC-27 持有该条目的认领锁时，工作区里的源码写入放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs",
  "method": "testWorktreeWriteWithItemLockAllowed"
}
```

##### SC-35 SC-28 只有别的条目的认领锁时，仍然拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs",
  "method": "testOtherItemLockDoesNotAllowWorktreeWrite"
}
```

##### SC-36 SC-29 用 Bash 改写工作区里的源码，同样拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs",
  "method": "testBashRewriteInWorktreeDenied"
}
```

##### SC-37 SC-50 安装版守卫保护源码仓库的条目工作区

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs",
  "method": "testInstalledGuardFindsWorktreeLock"
}
```

##### SC-38 护栏：内联代码含写文件调用仍保守拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testGuardrailWriteInlineEvalStillBlocked"
}
```

##### SC-39 护栏：重定向到真实文件仍拦截，源码外目标不受影响

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testGuardrailRealFileRedirectStillBlocked"
}
```

##### SC-40 SC-01 带 2>&1 的只读测试命令在主仓会话下放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testFdRedirectRelativeTestRunAllowed"
}
```

##### SC-41 SC-02 cd 进工作区后带 2>&1 的只读测试命令放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testFdRedirectCdWorktreeTestRunAllowed"
}
```

##### SC-42 SC-03 npm --prefix 工作区跑测试带 2>&1 放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testFdRedirectNpmPrefixTestRunAllowed"
}
```

##### SC-43 SC-04 绝对路径列运行目录带 2>&1 放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testFdRedirectAbsoluteRuntimeLsAllowed"
}
```

##### SC-44 SC-05 2>&1 与 1>&2 并存的只读测试命令放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testFdRedirectDualFdVariantAllowed"
}
```

##### SC-45 SC-06 只读内联脚本带源码路径放行

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testReadOnlyInlineEvalAllowed"
}
```

##### SC-46 护栏：sed -i、tee、rm、cp、perl -pi 写主仓源码仍拦截

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testGuardrailClassicWriteCommandsStillBlocked"
}
```

##### SC-47 护栏：非在途工作区不触发主仓拦截，看板数据、根发布文档与工作区写入不受影响

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs",
  "method": "testMainRepoGuardKeepsExistingBehavior"
}
```

##### SC-48 SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs",
  "method": "testMainRepoWriteDeniedWhenWorktreeItemInFlight"
}
```

##### SC-49 SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs",
  "method": "testMainRepoWriteDeniedListsEveryWorktreeItem"
}
```

##### SC-50 SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs",
  "method": "testMainRepoBashRewriteDeniedWhenWorktreeItemInFlight"
}
```

### EXPECT-03 refine 回执核验的内嵌样例满足现行四要素注释规则

B 族既有失败用例的红灯登记（13 例，全部 ERR_ASSERTION 断言红灯；失败诊断含 `atb/no-missing-test-comment` 四要素缺失报错）。修法是让既有过期夹具恢复：5 个文件的样例生成器补全注释后，样例通过现行 lint，本组用例全部转绿；核验逻辑与规则断言零改动。

#### 正常流程

##### SC-51 SC-07 再次分析时领取前已登记的用例不再要求红灯

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs",
  "method": "testRerefineExemptsExistingRegistration"
}
```

##### SC-52 SC-17 释放后重领仍执行上一轮尚未核验的登记

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs",
  "method": "testReleasedRefineStillVerifiesUnreviewedCases"
}
```

##### SC-53 SC-01 规格映射退回提示除条目号外全文没有单号且指明修法

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testSpecMappingRejectMessage"
}
```

##### SC-54 SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs",
  "method": "testLegacyFailedRunFallsBackToDoneBaseline"
}
```

##### SC-55 SC-02 从未记过清单时旧格式记录不作为续接基准

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs",
  "method": "testOnlyLegacyRunsReadsCurrentDocument"
}
```

##### SC-56 SC-03 旧格式记录不盖过更早那轮带清单的未完成运行

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs",
  "method": "testLegacyRunDoesNotOverrideRecordedBaseline"
}
```

##### SC-57 SC-04 回退之后本轮新登记的绿用例仍被拒绝

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs",
  "method": "testNewGreenRegistrationStillRejectedAfterFallback"
}
```

##### SC-58 SC-02 不一致退回后使用新提交复核

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs",
  "method": "testRejectedMapping"
}
```

##### SC-59 1.1 条目既有说明块又有引用块时分析回执照常通过

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs",
  "method": "testRefAndCaseBlockPassesRefineDone"
}
```

##### SC-60 1.4 只有引用块没有说明块时分析回执被拦并写明被复用用例

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs",
  "method": "testRefOnlyEntryBlockedWithReusedCase"
}
```

##### SC-61 2.1a 无编号规格的 Bug 条目分析回执不受影响

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs",
  "method": "testUnnumberedBugReadmePassesRefineDone"
}
```

##### SC-62 2.2 分析回执被拦后原 RUN-ID 修正重报成功

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs",
  "method": "testRefineDoneBlockedThenResubmitSameRun"
}
```

##### SC-63 4.1b 四项核对全过时分析回执照常通过

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs",
  "method": "testAllSpecsWithBlocksPassRefineDone"
}
```

### EXPECT-04 dev 全量恢复 0 失败并可作为常绿基线

豁免专用用例：全量基线本身即本项验收方式——npm 布局与本地链接布局各跑一次 `npm test` 恢复 0 失败、退出码 0，由 SC-01～SC-63 的集合与两次全量复核共同验收，不另设用例。

## 未覆盖范围

- **UC-01 断言形态不符未登记（12 例）**：守卫副本加载失败后工具效果真实执行抛出工具层异常（`ERR_TEST_FAILURE`），按 v2 核验合同不登记红灯引用；修复夹具依赖根后随全量验收转绿。清单（文件 | 用例）：codex.test.mjs | Codex command hook 按配置执行守卫并拦截状态直写；guard-fixture-closure-branches-bug-20261204-005.test.mjs | 守卫夹具清单条目在仓库存在且副本与源码一致、夹具副本内的相对导入含动态import都能在插件根解析到文件、宿主钩子配置调起的守卫脚本都在夹具拷贝清单内、卸载文件卷后重建夹具世界守卫仍拦截重复直写、夹具世界里执行拦截的是守卫副本而非仓库源码；hooks.test.mjs | S1/S2/S3（Agent Write/Edit 直写状态文件与无锁改源码被拦截）；lite-ai-agent-req-20261126-004.test.mjs | ZCode 宿主经 lite-ai-agent 调起守卫并拦截状态直写；mock-agent-init-adapter-req-20261130-002.test.mjs | SC-06（Agent Write 直写条目状态文件被拦截且文件未变）、SC-13（守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分）。（结论：不处理——不属范围缺口：这 12 例失败真实但形态是工具层异常而非断言红灯，按 v2 核验合同不登记引用；修复 A 族夹具依赖根后在全量验收中转绿，无需另立单。）
- **UC-02 「清单登记与真实依赖字段保持一致」（11 例）**：登记时列出的失败，已由 BUG-20261224-002（12-24 13:17 合回）修复，本单不再处理，不登记。（结论：不处理——已由 BUG-20261224-002 修复并合回，当前 dev 全量实测该 11 例已绿，无需本单再做。）
- **UC-03 依赖布局切换验证**：本单验收要求 npm 布局与本地链接布局各跑一次全量；分析轮只在本地链接布局实测（当前主仓状态），npm 布局的对照结论引自 12-23 11:33 全量历史日志，开发收口时需两种布局各复核一次。（结论：不处理——分析轮已把两种布局的验收口径写进 README EXPECT-04 与 design 风险边界，npm 布局对照有 12-23 11:33 全量日志佐证；剩余复核属开发收口动作，随本单验收落实，不需要另立单。）
