# 测试用例 — REQ-20261210-003 发布模块挑选条目的范围改为「待测试中已合入」的条目，发布成功后自动把条目置为已完成

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本条目登记 **7 例新行为红灯用例**（分析阶段、实现前有效断言红灯，非占位断言），全部集中在 1 个新测试文件；另按规格修订 **4 个既有测试文件**里的候选相关用例（修订依据见下表）。全部用例均为真实行为用例——经浏览器页面或服务契约接口驱动完整生产前后端断言目标行为，无 `assert.ok(false)` 占位、无源码字符串检查。

| 规格维度 | 用例 | 文件与方法 |
| --- | --- | --- |
| SC-1 发布候选范围过滤 | 1 例（SC-1-01） | `scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` 的 `testCreatePanelListsOnlyMergedInTestItems` |
| SC-2 候选面板状态反馈 | 1 例（SC-2-01） | 同文件 `testCandidateEmptyStatesExplainScope` |
| SC-3 发布成功自动完成条目 | 2 例（SC-3-01、SC-3-02） | 同文件 `testReleaseSuccessCompletesVersionItems`、`testReleaseAutoCompleteSkipsNonTestItems` |
| SC-4 非候选条目纳入被拒 | 1 例（SC-4-01） | 同文件 `testVersionEntryRejectsItemsOutsideScope` |
| SC-5 发布成功判定（main/dev 推送） | 1 例（SC-5-01） | 同文件 `testPushFailureKeepsItemsUntilRetrySucceeds` |
| SC-6 npm 不算发布成功 | 1 例（SC-6-01） | 同文件 `testNpmFailureKeepsReleasedAndCompleted` |

分区与入口：`ui/build` 分区——全部用例经 `i_openBoard` / `i_openBuild`（helper 链：`scripts/tests/lib/lite-build-util.mjs` → `scripts/tests/lib/lite-board.mjs` → `atb serve` 启动 + 共享浏览器导航 `http://127.0.0.1:{port}/?project=…`）满足 ui 入口；SC-4-01 另经 `fixture.environment.http.request` 直调服务端面（与 `build-service-contract` 同口径，页面控件无法表达非法输入）。远端 Git 用 `scripts/tests/lib/publish-remote.mjs` 在「git 命令」边界模拟，npm 用 `mgr.command('npm')` 命令钩子模拟仓库拒绝（`t.after` 复位）。

本轮执行命令（红灯验证）：

```
cd <工作区> && node --test scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs
cd <工作区> && npx eslint scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs --max-warnings 0
```

红灯现状（2026-12-11 实测，7/7 红、退出码 1、失败类型均为 `ERR_ASSERTION` 断言红灯）：SC-1-01 候选面板无待测试条目行（候选仍为 done 口径）；SC-2-01 空态文案仍是旧口径；SC-4-01 待测试已合入条目创建被拒（400≠201）；SC-3-01/02 发布成功后条目仍是 in-progress；SC-5-01 重试发布成功后条目未自动完成；SC-6-01 npm 失败后条目未自动完成。

### 受影响的既有用例与修订依据（分析轮直接修订）

规格把候选口径从「仅已完成（done）条目」（BUG-20260913-001）收窄为「待测试中已合入」（SC-1 / SC-4），凡以 done 条目创建版本或从「添加条目」面板勾选条目的既有用例都被波及；修订原则是保留原用例验证的契约（编号 / 落盘 / 状态锁 / 归一形态），只把种子与断言搬到新口径下。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期 | 修订动作 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUILD-FLOW-01 候选资格与全选全不选 | `build-workflows.test.mjs` `test_SC_BUILD_FLOW_01_候选资格与全选全不选` | SC-1/SC-2 | 种子改「待测试已合入 ×2 + 已完成 + 待测试未合入」，dev 落归属提交；可选仅 002；空态文案改新口径 | 修改（红灯：候选行缺失） | `node --test scripts/tests/ui/build/build-workflows.test.mjs` |
| SC-BUILD-FLOW-03 创建版本与刷新 | 同文件 `test_SC_BUILD_FLOW_03_创建版本与刷新` | SC-1 | 种子改待测试已合入；payload 断言由空提交数组改为 `[归属提交]` | 修改（红灯） | 同上 |
| SC-BUILD-FLOW-07 整组自动关联全部提交 | 同文件 `test_SC_BUILD_FLOW_07_整组自动关联全部提交` | SC-1 | 条目状态改待测试已上报（提交本就在 dev） | 修改（红灯） | 同上 |
| SC-BUILD-FLOW-08 添加条目排除跨版本占用 | 同文件 `test_SC_BUILD_FLOW_08_添加条目排除跨版本占用` | SC-1 | 003 改待测试已合入、004 改待测试未合入；文案同步 | 修改（红灯） | 同上 |
| SC-BUILD-FLOW-09 创建在途禁止重复提交 | 同文件 `test_SC_BUILD_FLOW_09_创建在途禁止重复提交` | SC-1 | 种子改待测试已合入并落归属提交 | 修改（红灯） | 同上 |
| SC-BUILD-FLOW-17 创建面板输入框位于候选之前 | 同文件 `test_SC_BUILD_FLOW_17_创建面板输入框位于候选之前` | SC-1 | 种子改待测试已合入并落归属提交（布局断言不变） | 修改（红灯） | 同上 |
| SC-BUILD-FLOW-19 无提交条目纳入版本落盘形态 | 同文件 `test_SC_BUILD_FLOW_19_无提交条目未合入不进候选` | SC-1/SC-4 | 前提反转：无关联提交 = 未合入，不可纳入；断言改为不进候选、零创建请求 | 修改（当前即绿：新旧口径都排除该条目；实现后保持绿作范围护栏） | 同上 |
| SC-BUILD-STORE-01…07（创建契约、增删与状态锁、信息编辑、合并流转、列表倒序、删除矩阵、无提交与非法形态矩阵） | `build-service-contract.test.mjs` 各 `test_SC_BUILD_STORE_0x_*` | SC-1/SC-4 | 种子统一改待测试已合入（`f_itemCommit` 落 dev 归属提交）；STORE-01/07 的拒绝矩阵加入已完成与未合入条目；STORE-07 预期 1 由「无提交可纳入」反转为「拒绝」 | 修改（红灯） | `node --test scripts/tests/ui/build/build-service-contract.test.mjs` |
| SC-GUIDE-01…07（f_createGuideVersion helper 的全部用例） | `build-guide-doc-req-20261201-008.test.mjs` `f_createGuideVersion` | SC-1 | helper 种子改待测试已合入并落 dev 归属提交（调用方自带 setup 时先执行调用方装配） | 修改（红灯：候选行缺失，实现后随口径转绿） | `node --test scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` |
| 替换正式版本后重试合并成功、替换既有污染并重新关联后重试合并使 main 自愈 | `build-local-deps-req-20261116-003.test.mjs` `f_openMergeFixture` | SC-1 | 夹具条目改待测试已上报（其提交本就在 dev，重选「添加条目」面板依赖新口径） | 修改（红灯：重选候选行缺失） | `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` |

核查后保留（不修改）：SC-BUILD-FLOW-02（空选择拦截与候选内容无关）；`build-i18n-bug-20261208-001`（无 CJK 断言，空态文案更换后实现需在 `scripts/web/i18n.js` 同步英文词典，用例不需改）；`build-ver-card`（只断言创建面板输入框存在）；`publish-*` / `main-full-test-*` / `build-merge-*` / `build-docs-*` 等发布与合并流用例（版本记录直接落盘、不经候选；其版本条目在看板不存在——SC-3 的「条目缺失跳过」保证这些发布流行为不变）。

## 具体用例

### SC-1 发布候选范围过滤

发布模块的版本候选只包含「待测试中已合入」的条目：状态为待测试（开发中且已上报）、关联提交已合回 dev 分支（按看板提交归属口径判定）且未被任何版本计划占用的需求单 / Bug 单；已完成（done）条目、未合入或无关联提交的待测试条目、开发中未上报条目不再进入候选。「新建版本」与「添加条目」两个面板及候选接口（/api/build/candidates）同口径。

#### 正常流程

##### SC-1-01 新建与添加面板只列待测试中已合入条目

场景：看板四条条目——001 待测试已合入（dev 上有归属提交）、002 待测试未合入（提交留在工作分支）、003 已完成、004 开发中未上报。打开发布页「新建版本」与「添加条目」面板，两个面板的候选列表都应只有 001，其余三类条目一律不出现。实现前红灯：候选仍是 done 口径，001 不出现。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testCreatePanelListsOnlyMergedInTestItems"
}
```

### SC-2 候选面板状态反馈

候选面板沿用既有布局与交互（勾选条目即整组自动关联其提交、全选 / 全不选、已选计数、宽口径命中折叠），头部副标题改述新口径；空态区分两种并各自给出指引——「暂无待测试中已合入的条目」与「待测试中已合入的条目均已纳入版本计划」；候选行不再出现「暂无关联提交（仍可纳入版本）」提示（候选必有已合入提交）。新增或调整的文案在 scripts/web/i18n.js 同步中英两语言。

#### 正常流程

##### SC-2-01 候选面板空态区分无候选与全部占用

场景：看板 A 只有一条未合入的待测试条目（无归属提交，两种口径下都进不了候选）→ 空态应显示新口径文案「暂无待测试中已合入的条目…」且只出现一次；看板 B 的待测试已合入条目被草稿版本占用 → 空态应显示「待测试中已合入的条目均已纳入版本计划…」。实现前红灯：空态仍是旧文案「暂无可纳入版本的条目」。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testCandidateEmptyStatesExplainScope"
}
```

### SC-3 发布成功自动完成条目

确认发布后，版本计划被置为「已发布」那一刻（远端 main 与 dev 都推送成功之后），系统自动把该版本计划纳入的、仍处于待测试的条目置为已完成（done），条目历史留痕注明由发布自动完成；已完成条目保持不变（幂等，决定②）；已不是待测试的条目（如发布前已退回）不流转、不阻塞发布；条目在看板中已不存在时跳过（存量版本计划兼容）。

#### 正常流程

##### SC-3-01 发布成功后版本计划内待测试条目自动完成

场景：一条待测试条目被纳入已合并版本，远端 origin 可推送；检查并确认发布成功（主按钮「已发布」、版本计划落账确认）后，条目状态文件应变为 done 且历史留痕「发布成功自动完成」。实现前红灯：发布成功但条目仍是 in-progress。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testReleaseSuccessCompletesVersionItems"
}
```

##### SC-3-02 已完成条目不变且非待测试条目跳过不阻塞

场景：版本计划同时纳入三条条目——001 待测试、002 已完成（存量历史形态）、003 已接受（发布前退回）；发布成功后 001 应自动完成、002 保持已完成（幂等）、003 保持已接受不流转，且发布本身成功不受影响。实现前红灯：001 未自动完成。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testReleaseAutoCompleteSkipsNonTestItems"
}
```

### SC-4 非候选条目纳入被拒

创建版本计划与添加条目接口对候选范围外的条目拒绝：已完成条目、未合入或无关联提交的待测试条目、开发中未上报条目、已被其他版本占用的条目均返回 400 并说明原因（与候选口径一致的服务端兜底；这些输入页面控件无法表达，属服务契约）。

#### 异常流程

##### SC-4-01 非候选条目创建与添加被拒绝

场景：直调创建与添加条目接口——待测试已合入条目创建成功（201）；已完成条目、未合入（无关联提交）的待测试条目创建均 400 且带原因；已完成条目经添加条目接口同样 400；被拒创建不残留版本目录。实现前红灯：待测试已合入条目被旧口径拒绝（400）、已完成条目反而创建成功。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testVersionEntryRejectsItemsOutsideScope"
}
```

### SC-5 发布成功判定（main 与 dev 都推送成功）

发布动作按既有顺序执行（main 全量测试 → 推送 main → 推送 dev → 置为已发布 → npm）：任一前序步骤失败（含项目没有 origin、推送被远端拒绝、main 全量测试失败）时发布失败——版本计划不置为已发布、条目保持待测试、确认锁按既有口径回退；修复后重试发布成功时，条目随发布成功自动完成。

#### 异常流程

##### SC-5-01 推送失败条目保持待测试修复重试后自动完成

场景：远端 dev 配置为「远端有本地没有的提交」（推送被拒）后确认发布——发布失败且原因指向推送 dev、版本计划未置为已发布、条目保持待测试；解除远端拒绝后点「重试」发布成功，条目应自动完成。实现前红灯：重试发布成功后条目仍未完成。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testPushFailureKeepsItemsUntilRetrySucceeds"
}
```

### SC-6 npm 不算发布成功

npm 上传失败或结果待核对不影响发布成功——版本计划保持已发布、已自动完成的条目保持已完成（决定⑤）；npm 失败原因在发布动作清单与结果区如实展示，npm 步骤可单独重试或查询仓库核对，不回退已成功的其他步骤。

#### 异常流程

##### SC-6-01 npm 失败保留已发布与自动完成并如实展示

场景：配置 npm 仓库的发布夹具，在「git/npm 命令」边界注入 npm publish 回包 E403 仓库拒绝；确认发布后——npm 失败原因应如实展示在发布页签、版本计划保持已发布（release.confirmedAt 在）、条目应已完成。实现前红灯：条目未自动完成。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs",
  "method": "testNpmFailureKeepsReleasedAndCompleted"
}
```
