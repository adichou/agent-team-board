# 测试用例 — REQ-20261211-007 支持需求特性开关管理

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本轮共登记 **7 条 TDD 红灯用例**（分析阶段登记、实现前必红的有效断言失败，无 `assert.ok(false)` 占位），无既有用例受本单规格影响（见下方影响说明）。各规格维度分布：

| 规格 | 用例编号 | 数量 | 测试文件与方法 |
| ---- | ---- | ---- | ---- |
| SC-1 「增加特性开关」按钮入口 | SC-1-01 | 1 | ui/requirements/feature-flag-req-20261211-007.test.mjs · testMergedDrawerShowsAddFlagButton |
| SC-2 点击按钮创建特性开关需求单 | SC-2-01 | 1 | 同上文件 · testAddFlagCreatesFeatureFlagItem |
| SC-3 特性开关需求单合回 dev 时自动登记 | SC-3-01 | 1 | ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs · testFlagItemMergeBackRegistersFlag |
| SC-4 版本计划创建面板提示特性开关清单 | SC-4-01、SC-4-02 | 2 | ui/requirements/feature-flag-req-20261211-007.test.mjs · testCreatePanelShowsFeatureFlagNotice / testBrokenRegistryShowsErrorAndKeepsPanelUsable |
| SC-5 勾选开关创建「去掉特性开关」需求单 | SC-5-01 | 1 | ui/requirements/feature-flag-req-20261211-007.test.mjs · testCreateRemoveFlagItemFromPanel |
| SC-6 去掉开关需求单合回 dev 时移除登记 | SC-6-01 | 1 | ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs · testRemoveFlagItemMergeBackDropsRegistryRow |

**环境边界与装配**：全部用例为浏览器黑盒（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 内存卷 / socket 服务 / 命令替身，零真实 OS 进程）。SC-1 / SC-2 / SC-4 / SC-5 从页面真实入口触发（需求详情抽屉、发布视图「创建版本计划」面板 `#bldNewBtn`）；SC-3 / SC-6 为「页面创建 → 人工流转 → 真实 CLI 合回」全链——页面按钮 / 面板创建需求单后，人工专属状态（accepted / planned）经真实 `atb status` 模拟人工终端流转（不经过开发钩子，与 `i_createHumanTerminal` 同口径），再经真实 `atb claim`（建独立工作区）→ 写改动 → `atb report` 收口合回 dev；收口验证的 npm lint / test:coverage 经 npm 命令替身即时成功（命令边界模拟，与既有 `cron-manual-dev-mergeback` 装配同型），ATB 的收口提交、合回与登记动作全部真实执行。「已合入」现场按合回账本形状播种（`runtime/commits/runs/<runId>/run.json`，`phase=committed`，只写初始条件）；登记清单按 README 登记文件口径播种（`data/requirements/feature-flags.json`）。登记断言的独立事实源为内存卷登记文件与 dev 分支 git 内容（`environment.git.i_run(['show', 'dev:…'])`），不只看页面回显。等待全部用纯等待原语（`expect.poll` / `locator.waitFor`），不使用真实睡眠；页面事实先等到再断言，行为未实现时给出断言红灯（ERR_ASSERTION）而不是等待超时。

**护栏用例（不登记、不计入红灯）**：同测试文件内另有两例护栏，覆盖异常流程的自然通过侧，不登记红灯——① `testUnmergedAndBugHideAddFlagButton`（未合入条目与 Bug 单不显示按钮，属 SC-1 异常流程）；② SC-4 空态（登记无开关时不显示提示区）由 SC-4-01 的种子覆盖面自然包含（有记录才显示）。二者实现后防回归，当前绿灯，不作为本单红灯证据。

**用例影响与变更依据**：检索既有用例（`merge-state`、`requirements-create`、`build-ver-card`、`requirements-transitions` 等命中「基本信息操作区」「创建版本计划面板」的用例）逐文件核对后确认均不受影响——本单只新增按钮、提示区、登记文件与收口登记动作，不改既有状态机流转、候选口径与版本创建行为；无既有用例修订或删除。

**执行命令**：

```bash
node --test scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs
node --test scripts/tests/ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs
npx eslint scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs scripts/tests/ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs --max-warnings 0
```

**本轮实际执行记录**（分析阶段，两文件均按上方命令真实执行）：

- `feature-flag-req-20261211-007.test.mjs`：5 红（SC-1-01、SC-2-01、SC-4-01、SC-4-02、SC-5-01，均为 ERR_ASSERTION）+ 1 护栏绿灯。
- `feature-flag-ledger-req-20261211-007.test.mjs`：2 红（SC-3-01、SC-6-01，均为 ERR_ASSERTION）。
- 红灯原因：按钮（SC-1/SC-2）、提示区与去掉按钮（SC-4/SC-5/SC-6）、合回登记与移除（SC-3/SC-6）尚未实现，首个存在性断言失败；SC-3 / SC-6 的登记断言要等实现推进后才会到达（当前红灯先在按钮 / 提示区存在性断言触发，实现后红灯点会推进到登记行为本身）。
- 两文件 eslint 检查 0 错 0 警。

## 具体用例

### SC-1 「增加特性开关」按钮入口

#### 正常流程

##### SC-1-01 已合入需求详情显示增加特性开关按钮

对应规格：SC-1（已合入需求单详情抽屉操作按钮行显示「增加特性开关」，与「取消合入」同处操作行）。
准备：一条已合入需求单（合回账本 `phase=committed` 留痕）；操作：确认档打开该条目详情抽屉；预期：操作行出现「增加特性开关」按钮（`data-flag-add`），文案正确，且与「取消合入」按钮并存。
红灯原因：按钮渲染尚未实现，详情抽屉定位不到 `data-flag-add`，存在性断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs",
  "method": "testMergedDrawerShowsAddFlagButton"
}
```

#### 异常流程

异常流程护栏（未合入条目与 Bug 单不显示按钮）随本文件 `testUnmergedAndBugHideAddFlagButton` 实现，属自然通过侧护栏，不登记红灯（见统计节护栏说明）。

### SC-2 点击按钮创建特性开关需求单

#### 正常流程

##### SC-2-01 点击按钮创建特性开关需求单

对应规格：SC-2（点击按钮创建一条待接受需求单：标题含原需求编号；描述含原需求编号与标题、开关默认关闭、实验室特性免责声明「不承诺长期演进」；toast 写明新单编号；原需求单状态不变）。
准备：一条已合入需求单；操作：详情抽屉点「增加特性开关」；预期：toast 反馈、看板恰新增一条 submitted 需求单（标题含原需求编号）、README 描述含原需求编号与标题 / 默认关闭 / 实验室特性 / 不承诺长期演进、原需求单保持 in-progress 且标题不变。
红灯原因：按钮不存在，点击前的存在性断言失败（ERR_ASSERTION），创建断言不达。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs",
  "method": "testAddFlagCreatesFeatureFlagItem"
}
```

### SC-3 特性开关需求单合回 dev 时自动登记

#### 正常流程

##### SC-3-01 特性开关需求单合回后自动登记

对应规格：SC-3（特性开关需求单收口合回 dev 后，`data/requirements/feature-flags.json` 自动登记原始需求编号、原始需求标题、对应需求条目编号、加入时间，且登记文件提交进 dev）。
准备：一条已合入原需求单；操作（全链真实入口）：页面点「增加特性开关」创建特性开关需求单 → 真实 CLI 人工流转（status accepted / planned）→ `atb claim`（建独立工作区）→ 写工作区改动 → `atb report` 收口合回（npm 替身成功）；预期：合回完成后登记文件恰有一条记录（sourceReq / sourceTitle / flagReq / addedAt 逐项断言），dev 分支 git 中该文件含特性开关需求单编号，原需求单状态不变。
红灯原因：按钮尚未实现，点击前的存在性断言失败（ERR_ASSERTION）；实现后红灯点推进到「合回后登记文件与记录存在」断言。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs",
  "method": "testFlagItemMergeBackRegistersFlag"
}
```

### SC-4 版本计划创建面板提示特性开关清单

#### 正常流程

##### SC-4-01 创建面板显示特性开关提示区与清单

对应规格：SC-4（面板内候选列表上方显示特性开关提示区，逐条展示原始需求编号与标题、对应需求条目编号、加入时间，每条带默认不勾选的勾选框，提示语写明可忽略、不阻断创建）。
准备：登记文件两条开关记录；操作：发布视图点「＋ 新建版本」打开创建面板；预期：提示区（`data-flag-notice`）出现且含两条开关行，清单文本含全部原始需求编号 / 标题 / 对应需求条目编号，勾选框默认不勾选，提示语含「忽略」。
红灯原因：提示区渲染尚未实现，定位不到 `data-flag-notice`，存在性断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs",
  "method": "testCreatePanelShowsFeatureFlagNotice"
}
```

#### 异常流程

##### SC-4-02 登记损坏时面板失败态不阻断创建

对应规格：SC-4 异常流程（登记文件损坏时提示区显示「读取失败」失败态，版本计划创建照常可用，不阻断面板）。
准备：登记文件内容为非法 JSON；操作：打开创建面板；预期：提示区文本含「读取失败」，`#bldCreateBtn`「创建版本计划」按钮照常渲染可用。
红灯原因：失败态提示尚未实现，提示区「读取失败」文案断言失败（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs",
  "method": "testBrokenRegistryShowsErrorAndKeepsPanelUsable"
}
```

空态（登记无开关时不显示提示区）为自然通过侧护栏，随 SC-4-01 种子覆盖面包含，不单独登记。

### SC-5 勾选开关创建「去掉特性开关」需求单

#### 正常流程

##### SC-5-01 勾选开关创建去掉特性开关需求单

对应规格：SC-5（勾选开关点击「创建去掉开关需求」立即创建一条待接受需求单，描述逐条引用被去掉开关的原始需求编号与对应需求条目编号；未勾选时按钮禁用——异常流程护栏并入本例预期 1）。
准备：登记文件两条开关记录；操作：创建面板勾选第一条开关 → 点「创建去掉开关需求」；预期：未勾选时按钮禁用、勾选后可用；点击后看板新增一条 submitted 需求单，描述含被去掉开关的原需求编号（REQ-20261001-001）与对应需求条目编号（REQ-20261201-001），且不含未勾选的第二条开关。
红灯原因：提示区与去掉按钮尚未实现，提示区存在性断言失败（ERR_ASSERTION）；实现后红灯点推进到创建与描述断言。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feature-flag-req-20261211-007.test.mjs",
  "method": "testCreateRemoveFlagItemFromPanel"
}
```

### SC-6 去掉开关需求单合回 dev 时移除登记

#### 正常流程

##### SC-6-01 去掉开关需求单合回后移除登记

对应规格：SC-6（去掉开关需求单收口合回 dev 后，登记文件移除对应记录并入 Git，其余记录保持不变）。
准备：登记文件两条开关记录（A、B）；操作（全链真实入口）：创建面板勾选 A → 点「创建去掉开关需求」创建去掉单 → 真实 CLI 人工流转（status accepted / planned）→ `atb claim`（建工作区）→ 写改动 → `atb report` 收口合回；预期：合回完成后登记文件移除 A 的记录、恰保留 B 一条且内容不变，dev 分支的登记文件不再含 A、仍含 B。
红灯原因：提示区尚未实现，勾选前的存在性断言失败（ERR_ASSERTION）；实现后红灯点推进到「合回后记录被移除」断言。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feature-flag-ledger-req-20261211-007.test.mjs",
  "method": "testRemoveFlagItemMergeBackDropsRegistryRow"
}
```
