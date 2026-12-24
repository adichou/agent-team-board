# BUG-20261222-008 用例清单

## 用例统计

- 规格收窄与用例删除（2026-12-24 交回重析）：atb-eslint-plugin 的 BUG-20261224-002 合回后，config 分区守护测试命名约定翻转为「只要求以 `.test.mjs` 点分结尾」，连字符形态（`-test.mjs`）反而判错名。dev 现状本就合规，原 EXPECT-03（改名）与原 EXPECT-04（package.json 补双 glob）作废（原因与回退记录见 README「规格收窄」节）。作废规格的用例按规则删除，不保留指向已取消行为的用例：
  - **SC-03 删除**（原 `scripts/tests/config/eslint.config-naming-test.mjs › testEslintConfigHasNoNamingDiagnostics`）：断言旧命名约定与「lint 无命名类诊断」；新约定下命名类诊断不再出现、旧命名反而违规，该用例无法指向任何现存行为，承载文件一并删除。命名约定本身由 atb-eslint-plugin 自己的用例守护，本仓不重复验证。
  - **SC-04 删除**（原 `scripts/tests/config/package-fields-test.mjs › testTestScriptsMatchBothNamingForms`）：断言测试脚本同时含两种 glob；改名回退后单一 `.test.mjs` 形态下既有 glob 覆盖全部测试文件（2026-12-24 实测 `scripts/tests/**/*.test.mjs` 匹配 538 个、`find` 同数、连字符命名 0 个），承载方法从 package 守护文件移除、文件恢复 dev 原名原文。
- 本轮复核（2026-12-24，条目工作区，回退后现场）：`npm run lint` 退出码 0（0 错误 0 警告）；样本用例 1/1 通过；恢复原名后的 7 个 config 守护文件逐个单跑全绿（package 11/1——唯一失败「清单登记与真实依赖字段保持一致」为 dev 主仓同测同败的既有回归，归 BUG-20261224-002，eslint.config 41/41、atb-refine 14/14、atb-dev 3/3、hooks 1/1、codex 1/1、atb-req 1/1）；6 个 lint 修复涉及的测试文件单跑全绿。SC-01/SC-02 引用块自上一轮登记起未改动，转绿来自排除清单共享装配修复。

- 总用例数：1 例可执行用例（SC-01 与 SC-02 共用一个可执行方法，方法计 1；EXPECT-05 豁免专用用例，理由见其节）。SC-01 登记时按缺陷形态断言，2026-12-22 在条目工作区实测红灯——失败诊断带「lite-cmd-node：npm 依赖未准备：cron-parser」原文与 `ERR_ASSERTION` 标记；按承接路线 1 修复后，2026-12-22 在条目工作区实测转绿 1/1，断言内容未改动，仅世界装配从文件内自建清单换用共享装配助手 `i_sourceExcludeRoots`（见 design.md 实施记录）。该用例按预期行为拆三组断言：预期 1 / 预期 2 覆盖 EXPECT-01，预期 3 覆盖 EXPECT-02；EXPECT-02 视角单列 SC-02 说明块，方法只计一次。
- 按预期行为分布：
  - EXPECT-01 既有「自建排除清单」形态的测试世界能通过依赖检查：SC-01（预期 1 / 预期 2）；
  - EXPECT-02 放行边界不放宽（依赖 node_modules 子树可见）：SC-02（预期 3，与 SC-01 同一用例）；
  - EXPECT-05 收窄后的 lint 归零（11 个非命名错误）：豁免专用用例——修复已在上一轮人工批准范围内实施完成，无法再产出有效断言红灯；验收以 `npm run lint` 退出码为准（说明见 EXPECT-05 节）。
- 涉及文件与方法：
  - scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs——`testMockAgentListsFromPlainExcludeWorld`（SC-01 与 SC-02 共用，断言分组见上）。
- 分区与入口：SC-01/SC-02 在 scripts/tests/bin（bin 分区）——经 mock-agent 命令边界调用 package.json 声明的 `atb` 命令（`agent.run(['list','--json'])`，命令串首词为字面量 `atb`，入口静态核验可追）；helper 只有文件内 `f_plainWorld`（只做世界装配与收尾，不含断言）与 `f_dependencyNodeModulesOf`（模块加载期推导依赖 node_modules 路径，此时卷未 mock、lite-fs 门面透传真实盘，只读探测、不含断言）。
- 用例影响（本轮新增或修订的既有用例逐项说明）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-03 根配置经真实 lint 后没有命名类诊断（已删除） | 原 scripts/tests/config/eslint.config-naming-test.mjs › testEslintConfigHasNoNamingDiagnostics | 原 EXPECT-03 作废：插件 BUG-20261224-002 翻转命名约定，dev 文件本就合规 | 断言对象（旧命名合规、无命名诊断）不再存在 | 删除用例与承载文件；命名守护归插件自有用例 | —— |
| SC-04 测试脚本同时匹配两种文件名形态（已删除） | 原 scripts/tests/config/package-fields-test.mjs › testTestScriptsMatchBothNamingForms | 原 EXPECT-04 作废：无改名即无双 glob 需要，单 glob 已覆盖全部 538 个测试文件 | 断言对象（双 glob）随 package.json 回退消失 | 删除方法、文件恢复 dev 原名原文 | —— |
| 7 个守护文件的 73 例（原改名搬家） | scripts/tests/config/package.test.mjs 等 7 个原文件 | 原 EXPECT-03 作废 | 改名随规格作废回退 | `git mv` 恢复原文件名并恢复原文（与 dev 逐字节一致，`git diff` 为零），73 例不再有基线差异 | 7 个文件单跑（见上文复核） |

  受本单缺陷影响的既有用例（分析实测 101 文件 496 例，口径见 design.md 根因分析）不在本条目逐例登记——登记合同只收本单新行为的断言红灯，既有用例登记时失败形态是安装检查抛错而非断言失败；其恢复核验归修复单，口径见未覆盖范围 UC-01。本单修复动作本身影响到的既有已确认用例（4 个界面文件补增断言的 7 例）已按交回重析的基线修订逐例登记于下文「基线修订」节。
- 执行命令：`node --test scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs`。
- lint 命令：`npx eslint scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs`（2026-12-22 实测 0 错误 0 警告）；全量 `npm run lint` 退出码 0（2026-12-24 重析回退现场实测）。
- 红灯成因唯一性验证：分析期给该文件世界的排除清单临时追加依赖 node_modules 路径后，用例转绿（验证后已还原红灯版本）——红灯只由「依赖 node_modules 不在排除清单」造成，对两条承接路线（共享装配接线 / litenvi 上游透传）都能转绿。

## 场景登记

- SCEN-01 条目工作区布局 × 自建排除清单世界 × 模拟 Agent 命令边界执行 atb 命令：依赖检查通过并读到业务结果（对应：EXPECT-01 SC-01）
- SCEN-02 依赖检查实际遍历的 node_modules 子树对测试世界的可见性（放行边界）（对应：EXPECT-02 SC-02）
- SCEN-03 主仓布局同一用例——依赖本就在被排除的源码根内，当前即绿、不受本缺陷影响（处置：UC-02）
- SCEN-04 受影响的 101 个既有测试文件在修复后逐文件恢复可执行（处置：UC-01）
- SCEN-05 真实缺依赖的世界仍报「依赖未准备」——litenvi 既有契约，本单不改其行为（处置：UC-03）
- SCEN-06 同文件不同机制的残余失败：skills-runtime-prompts 按源码根相对路径直读插件规则文件（处置：UC-04）
- SCEN-07 dev 上 `npm run lint` 有 11 个非命名类既有错误，本单逐条消除并以 lint 退出码验收（处置：UC-06）
- SCEN-09 守卫类测试文件单跑失败、全量通过（处置：UC-05）

（原 SCEN-07「dev 上 lint 有 22 个错误，其中 11 个来自 config 分区测试文件的旧命名」与原 SCEN-08「改名后的测试文件是否仍被全量测试发现」随原 EXPECT-03/EXPECT-04 作废一并撤销：命名错误已随插件约定翻转消失、改名已回退，场景不再存在。）

## 具体用例

### EXPECT-01 既有「自建排除清单」形态的测试世界在条目工作区布局能通过依赖检查

预期行为全文：模拟 Agent 命令边界执行 atb 命令（如 `atb list --json`）不再在业务断言之前报「npm 依赖未准备」，用例能真实执行到业务断言并成功（空看板返回空条目清单）。

#### 正常流程

##### SC-01 自建排除清单世界下模拟 Agent 可启动 ATB 并读取空看板

- 对应预期行为：EXPECT-01（用例的预期 1 / 预期 2 断言组）。
- 前置数据：标准形态世界——fs mock 排除清单只含源码根、litenvi 根与钩子夹具根，不含依赖所在的 node_modules 路径（受影响测试文件的现状装配形态）；内存卷播种空看板项目骨架。
- 真实入口操作：模拟 Agent 命令边界执行 `atb list --json`（经 lite-child_process 虚拟子进程跑真实 CLI，安装检查在内）。
- 明确预期：执行不因依赖检查抛错；退出码 0；输出 JSON 的 `items` 为空数组。
- 独立观测：命令返回值 `{ code, out }` 逐项断言，失败时诊断保留底层「依赖未准备」原文，开发可直接定位是依赖检查失败。
- 实际文件/方法：scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs › `testMockAgentListsFromPlainExcludeWorld`

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs",
  "method": "testMockAgentListsFromPlainExcludeWorld"
}
```

#### 异常流程

豁免专用用例：EXPECT-01 的异常面（依赖真缺仍报缺失）是 litenvi 既有契约、当前行为已正确，无法产出断言红灯，交接至未覆盖范围 UC-03；修复后 SC-01 的世界仍走同一检查路径，缺依赖世界照旧报错。

### EXPECT-02 放行边界不放宽：依赖 node_modules 子树可见、其余仍隔离

预期行为全文：依赖检查实际遍历的那份 `node_modules` 子树对测试世界可见（走真实盘透传），依赖之外的真实盘内容与看板业务数据仍隔离在内存卷——修复不得以取消内存隔离为代价，也不得把透传范围扩大到依赖之外。

#### 正常流程

##### SC-02 依赖检查遍历的 node_modules 子树对自建排除清单世界可见

- 对应预期行为：EXPECT-02。与 SC-01 是同一个可执行用例（`testMockAgentListsFromPlainExcludeWorld`）——EXPECT-02 的可见边界由该用例的「预期 3」断言组承载，这里按预期行为单列说明块，方法统计只计一次。
- 前置数据：同 SC-01 的标准形态世界；探测路径在模块加载期按真实磁盘逐级向上推导（同 lite-cmd-node 依赖检查的遍历口径），与 mock 状态无关——工作区布局命中存放根链接那份，主仓布局命中源码根内那份。
- 真实入口操作：经 lite-fs 公开门面探测该 node_modules 下已装依赖目录（cron-parser）的存在性。
- 明确预期：`existsSync` 为 true（子树走真实盘可见）；探测路径推导本身先断言基线（litenvi-node 必然可解析）。
- 独立观测：断言失败诊断带探测路径全文；被内存卷遮住时即为本单误报的直接成因，与预期 1 的端到端失败互相印证。
- 实际文件/方法：scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs › `testMockAgentListsFromPlainExcludeWorld`

```code-ref-js
{
  "path": "scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs",
  "method": "testMockAgentListsFromPlainExcludeWorld"
}
```

#### 异常流程

豁免专用用例：「其余真实盘内容与看板数据仍隔离」这半边当前已正确、无法产出断言红灯；SC-01 端到端覆盖了它——`atb list` 读的是内存卷里的空看板并返回空清单，若看板数据被透传或装配错乱，该断言链即失败。

### EXPECT-05 收窄后的 lint 归零：dev 上 11 个非命名类既有错误逐条消除

预期行为全文：EXPECT-05 `npm run lint` 退出码为 0（2026-12-24 收窄：仅指命名以外的 11 个既有错误）：dev 上现存的 11 个 lint 错误（界面测试点击后缺断言 7 个、用例注释缺「预期」2 个、`scripts/server.mjs` 行内禁用未登记 1 个、`package.json` 依赖版本范围写法 1 个）逐条消除；消除方式只允许补断言、补注释、改正写法，不得删改既有用例的断言意图，也不得修改或关闭 lint 规则、添加忽略项来换取通过。原 EXPECT-03（config 分区改名）与原 EXPECT-04（测试脚本补双 glob）作废删除，见 README「规格收窄」。

#### 正常流程

豁免专用用例：这 11 个错误的修复（4 个界面文件补 7 条点击后结果断言、2 个用例注释补「预期：」总述行、`scripts/server.mjs` 静默 catch 改为有真实处理并删除行内禁用、`package.json` 的 cron-parser 改精确版本）已在上一轮实施中按人工批准范围写成可执行改动并实测通过（逐文件单跑全绿，明细见 design.md「实施记录（2026-12-24，第三轮）」与 test-report.md），本轮无法在不动这些已批准修复的前提下再造有效断言红灯——登记合同要求的「有效断言红灯」以「实现尚未完成」为前提，本预期已不满足该前提。替代验收：`npm run lint` 退出码 0（系统在合回前验证与 dev 收口复验各执行一次，2026-12-24 重析回退现场实测退出码 0）；被修复的 6 个测试文件单跑结果见上文「本轮复核」。处理时的硬约束（不写恒真断言、不改规则、不加忽略）由 design.md「补充方案」第 4 节与界面用例的逐字引文（见下文基线修订节）留痕。

## 基线修订：受本单修复影响的已确认用例（2026-12-24 重析修订）

本节把本单修复动作影响到的既有已确认用例按现行工作区逐例登记：分析阶段新增或修订既有用例时，受影响用例按编号、名称、文件与方法逐项列明（atb-refine v2 的规格影响说明要求）；开发上报时，系统按认领时留存的用例基线逐用例对照，因此这份清单同时是「现行工作区实际形态」的书面口径。

**改名搬家部分已随规格作废撤销（2026-12-24 重析）**：上一轮把 7 个 config 守护文件改名搬家的 73 例登记为本节第一部分；本轮确认原 EXPECT-03 作废后，7 个文件已用 `git mv` 恢复原文件名并恢复原文，与 dev 主仓逐字节一致（`git diff refs/remotes/principal-dev -- scripts/tests/config/` 为空），这 73 例不再有任何基线差异，原逐例清单随之作废，不再保留。

现仍受本单修复影响的只有一类：**补增断言（7 例，对应 EXPECT-05）**。11 个既有 lint 错误里落在界面测试的 7 个（规则 `atb/no-unasserted-page-click-in-test`），逐例在点击或切换之后补一条读真实结果的断言；以下引文与现行文件逐字一致（含新增行注释），既有断言一字未改，改动属人工批准的「补充方案」（见 design.md「补充方案（2026-12-24 扩充）」）。

#### `scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs`（2 例）

- 用例「SC-03 未稳定显示不建议发布」— 方法 `testStabilityShowsUnstable`，点「基本信息」页签后新增：

```js
  // 预期：点击后的基本信息视图实际带上未稳定文案（结果断言，实读视图全文）
  const text = await f_viewText(f);
  assert.ok(text.includes('版本未稳定，不建议发布'), `未稳定版本的基本信息应显示「版本未稳定，不建议发布」，实得：${text.slice(0, 600)}`);
```

- 用例「SC-04 稳定显示可以准备发布」— 方法 `testStabilityShowsStable`，点「基本信息」页签后新增：

```js
  // 预期：点击后的基本信息视图实际带上稳定文案（结果断言，实读视图全文）
  const text = await f_viewText(f);
  assert.ok(text.includes('版本稳定，可以准备发布'), `稳定版本的基本信息应显示「版本稳定，可以准备发布」，实得：${text.slice(0, 600)}`);
```

#### `scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs`（3 例）

- 用例「SC-03 配置与文档详情的复制同样在标题行」— 方法 `testOtherCategoriesUseHeadIcon`，点关闭后新增：

```js
  // 预期：点关闭后弹层遮罩真实移除（结果断言，实读 DOM）
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '文档详情关闭后弹层应移除');
```

- 用例「SC-04 空分类的标题行不显示复制」— 方法 `testEmptyCategoryHasNoCopy`，点关闭后新增：

```js
  // 预期：空分类详情点关闭后弹层遮罩真实移除（结果断言，实读 DOM）
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '空分类详情关闭后弹层应移除');
```

- 用例「SC-07 配置与文档详情的说明行保持显示」— 方法 `testConfigDocDetailKeepsHeaderRow`，点关闭后新增：

```js
  // 预期：文档详情说明行用例点关闭后弹层遮罩真实移除（结果断言，实读 DOM）
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '说明行用例关闭后弹层应移除');
```

#### `scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs`（1 例）

- 用例「SC-06 链接换回后点刷新开关立即显示未勾选」— 方法 `testDepDebugRefreshReflectsDiskImmediately`，点「刷新」后新增：

```js
  // 预期：刷新点击后开关实际显示为未勾选（结果断言，实读开关勾选态）
  assert.equal(await f.page.getByLabel(`调试模式：${f_LIB}`).isChecked(), false, '点「刷新」重新识别后开关应真实显示为未勾选（磁盘已换回普通目录）');
```

#### `scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs`（1 例）

- 用例「SC-02 保存父目录落盘 depDebug 分区并回显」— 方法 `testDepDebugParentDirSavePersistsAndEchoes`，两次切换分区后新增：

```js
  // 预期：切回后的依赖库调试面板实际回显已保存的父目录（结果断言，实读输入框值）
  assert.equal(await f.page.locator('#depParentDir').inputValue(), '/mock/libs', '切走再切回后父目录输入应真实回显 /mock/libs');
```

### 与其余 7 个 lint 错误的关系

EXPECT-05 的 7 个非界面错误不触碰任何已确认用例，不在本节登记：2 个用例注释补「预期：」总述行（注释增补，断言不动）、`scripts/server.mjs` 的静默 catch 改为有真实处理的写法并删除行内禁用注释、`package.json` 的 cron-parser 改精确版本；逐条处理方式见 design.md「补充方案」第 4 节。

## 未覆盖范围

- UC-01 受影响既有测试文件（实测 101 文件 496 例，时点快照见 design.md）的逐文件恢复核验：登记合同只收本单新行为的断言红灯，既有用例当前失败形态是安装检查抛错而非断言失败，不符合登记门槛；修复验收以「依赖未准备签名消失 + 本单样本转绿 + 修复侧抽样真实运行」核验，逐文件运行结果归修复单的测试报告（结论：不处理——不在本条目逐例登记，登记合同只收本单新行为的断言红灯；逐文件恢复核验随修复单验收，口径已写进 README 验收说明）
- UC-02 主仓布局不回归：主仓布局依赖本就在被排除的源码根内、本单样本当前即绿，无法产出有效断言红灯；由修复单的全量测试兜底，红灯样本在主仓布局应保持绿灯（结论：不处理——主仓布局当前即绿、无法产出有效断言红灯，由修复单全量测试兜底）
- UC-03 真实缺依赖仍报「依赖未准备」：litenvi lite-cmd-node 既有契约，当前行为已正确、本单不改，无法产出断言红灯；修复若走 litenvi 上游路线，须按 atb-refine v2 的 GAP 流程在上游需求里保持该契约不被放宽（结论：不处理——litenvi 既有契约当前行为已正确、本单不改；上游路线时按 GAP 流程保持契约不放宽）
- UC-04 skills-runtime-prompts-req-20261215-008 的 1 例失败（用例按 `<源码根>/node_modules/atb-eslint-plugin/...` 相对路径直读插件规则文件，工作区布局下该路径不存在）：机制与本单不同——不是依赖检查误报而是路径直读，本单的存放根 node_modules 透传不修复它（工作区根下本无该路径）；未查到已登记单号，建议人工评估另行登记（结论：不处理——机制不同，是路径直读而非依赖检查误报，本单透传不覆盖；未查到已登记单号，建议人工评估另行登记）
- UC-05 守卫类测试文件单跑失败：board-cred-doc-guard、root-doc-guard、worktree-guard、worktree-guard-cd-relative、worktree-main-guard 五个文件单跑共 23 例失败，dev 主仓单跑结果相同，2026-12-23 的 dev 全量测试里通过；成因未查清，与排除清单和（原已撤销的）改名都无关（结论：不处理——不在本单范围，成因此前未查清；若后续全量测试出现同类失败再另行登记）
- UC-06 收窄后的 EXPECT-05 不设断言红灯用例：11 个既有 lint 错误的修复已在上一轮人工批准范围内实施完成并实测通过，登记合同要求的「有效断言红灯」以「实现尚未完成」为前提，本预期无法满足；验收改由 `npm run lint` 退出码 0 承担（合回前验证与 dev 收口复验各执行一次，2026-12-24 重析回退现场实测退出码 0），逐文件单跑结果见上文「本轮复核」（结论：豁免专用用例——修复已完成、红灯不可再造；lint 门禁即验收，理由与执行记录见 EXPECT-05 节与 test-report.md）
