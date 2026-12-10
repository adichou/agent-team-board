# BUG-20261209-006 用例清单

本单修复「已在旧版本发布的条目挡住新版本合并」：条目 P 早在旧版本纳入过，它挂在 dev 上、从未入选任何版本的提交 A 被报成「缺少前置提交」，照报错提示把 P 加入版本计划又被「不可重复纳入」拒绝，合并永远停住。修复后（方案 A），满足四个条件的 A（归属看板现存条目 P、P 已纳入过已合并或已发布的版本计划、改过本次的冲突文件或其改名前旧路径、不是 main 祖先且 main 上没有它的重放副本）按被依赖提交自动纳入，纳入留账记「已发布条目」归属、条目号与原版本编号；报错不再给出做不到的指引；界面徽标同步新增。本文先给出用例统计，再按预期行为（EXPECT-01 ~ EXPECT-05）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：6 条真实行为用例（黑盒：从发布页真实入口驱动完整合并流程，核对版本计划落盘数据与 main 分支树这两处独立事实），全部为开发轮新增（登记时 4 条红灯——SC-01、SC-02、SC-05、SC-06，修复后转绿；SC-03、SC-04 为护栏，登记时即绿，现有行为已正确）。
- **用例分组**：EXPECT-01 → SC-01、SC-04；EXPECT-02 → SC-02、SC-05；EXPECT-03 → SC-03；EXPECT-04 → SC-06；EXPECT-05 → 豁免专用用例（见该组说明）。
- **测试文件与方法**：`scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs`：`test_SC01_已纳入其他版本计划的条目报错不再引导加入计划`、`test_SC02_已发布条目的漏选提交自动纳入并记原版本`、`test_SC03_没改冲突文件的已发布条目提交不纳入不点名`、`test_SC04_从未纳入版本的条目维持原点名口径`、`test_SC05_合并失败留账且重试不重复纳入`、`test_SC06_界面徽标显示已发布条目且中英文同步`。
- **环境与边界**：litenvi-node lite 链（内存 fs + 内存 Git + 共享浏览器，项目已声明 litenvi-node 0.1.0 依赖）；Git 历史在用例 setup 内真实构造——main 侧内容分叉让所选提交产生真实冲突，旧版本计划（含 `merge.replays` 重放记录）真实落盘为独立版本目录，A1 的重放副本经 `cherry-pick -x` 真实进入 main；不 Mock 业务函数、不预置业务结果；页面经真实发布页入口驱动完整合并流程。
- **文件分区与入口**：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ 页面点「发布」进 `#buildView`；数据播种 `i_boardData` / `i_item` / `i_versionFile`；Git 经 `litenvi-node/lite-child_process` spawnSync 真实执行。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 已纳入其他版本计划的条目报错不再引导加入计划 | 本文件 `test_SC01_已纳入其他版本计划的条目报错不再引导加入计划` | 落实 EXPECT-01 第二条：blocker 条目已纳入另一版本计划时，报错说明「已纳入版本 X，不能重复纳入」，不提示「请把该提交加入版本计划后重试」 | 输入为 P 已纳入状态 draft 的旧版本计划 BLD-20260901-001、P 的漏选提交 A 改过冲突文件；预期报错含「已纳入版本」「不能重复纳入」、不含加入计划引导与「仍在看板、未入选本版本」 | 开发轮新增（红灯——未修复时报错仍是加入计划引导）；对应缺陷「照提示加不进去」的死局 | 见「运行命令」 |
| SC-02 已发布条目的漏选提交自动纳入并记原版本 | 本文件 `test_SC02_已发布条目的漏选提交自动纳入并记原版本` | 落实 EXPECT-02 主路径：四条件齐备的漏选提交 A2 与无主代码提交同一条纳入路径按祖先序重放，`merge.depsIncluded` 记 origin=released-item、条目号、原版本编号 | 输入复刻 1.0.0 同构形态（P 纳入 merged 旧计划、A1 重放副本在 main、A2 改 lib.js、D 无单号、X 所选）；预期合并走完、留账逐字段核对、main 树内容独立核对 | 开发轮新增（红灯——未修复时停在「缺少前置提交 A2」）；对应缺陷主现场 | 见「运行命令」 |
| SC-03 没改冲突文件的已发布条目提交不纳入不点名 | 本文件 `test_SC03_没改冲突文件的已发布条目提交不纳入不点名` | 落实 EXPECT-03：不满足条件 3（没改过冲突文件）的已发布条目提交不自动纳入、不点名，真实冲突按既有口径报错 | 输入为 P 已纳入 merged 旧计划但漏选提交 A 只改 lib2.js（与冲突文件零交集）；预期报错落在无主依赖 D 的真实冲突上、留账恰含 D | 开发轮新增（护栏，登记时即绿——现有实现已不纳入不点名）；验证修复不扩大纳入范围 | 见「运行命令」 |
| SC-04 从未纳入版本的条目维持原点名口径 | 本文件 `test_SC04_从未纳入版本的条目维持原点名口径` | 落实 EXPECT-01 第一条（护栏）：条目从未纳入任何版本计划时，报错保留「仍在看板、未入选本版本」说明与「请把该提交加入版本计划后重试」指引（照提示加得进去） | 输入与 SC-01 同布局但不建旧版本计划；预期报错保留原口径、不出现「已纳入版本」「不能重复纳入」 | 开发轮新增（护栏，登记时即绿）；守护改动不误伤有效指引 | 见「运行命令」 |
| SC-05 合并失败留账且重试不重复纳入 | 本文件 `test_SC05_合并失败留账且重试不重复纳入` | 落实 EXPECT-02 第三条：合并失败时纳入记录照常留账，重试凭重放副本排除候选、不重复纳入 | 输入为 SC-02 形态加 X 携带与 main 真实分叉的 other.js 改动；预期首轮 failed 但留账含 A2（released-item + 原版本）、重试后留账仍恰 [A2, D] 各一条、main 树 A2/D 重放恰一份 | 开发轮新增（红灯——未修复时首轮即报「缺少前置提交」无留账）；对应 EXPECT-02 数据不变量 | 见「运行命令」 |
| SC-06 界面徽标显示已发布条目且中英文同步 | 本文件 `test_SC06_界面徽标显示已发布条目且中英文同步` | 落实 EXPECT-04：「自动纳入 N 个被依赖提交」折叠区块的归属徽标新增「已发布条目 ◇（原版本 ◇）」，与「已删除条目」「无单号提交」并列；中英文同步 | 输入复用 SC-02 装配合并走完；预期展开区块后 A2 徽标为「已发布条目 REQ-…（原版本 BLD-…）」、切英文后为 Released item … (originally in version …) | 开发轮新增（红灯——未修复时合并走不到、区块无该徽标）；对应界面规格 | 见「运行命令」 |

其余既有用例逐一核查、确认不受影响，依据如下：本单改动只新增「已发布条目漏选提交」这一类纳入来源与 EXPECT-01 的报错文案分支——无主代码提交（已删除条目 / 无单号）的全量按序纳入、纯条目文档判定、重放副本排除、误标恢复、点名相关性收窄的既有口径全部不动；`build-merge-replay-bug-20261209-002.test.mjs`（SC-01 ~ SC-05）、`build-merge-docpath-bug-20261209-005.test.mjs`（SC-01 ~ SC-04）、`build-merge-recover-bug-20261208-004.test.mjs`（SC-01 ~ SC-08）、`build-merge-swallow-bug-20261208-004.test.mjs`（SC-01 ~ SC-04）、`build-deps-req-20261208-003.test.mjs`（SC-DEPS-01 ~ 07）、`build-merge-included-bug-20261208-003.test.mjs` 与 `build-workflows.test.mjs` 在本轮修复后实际运行全部通过，候选集合与断言均未受影响（其中 002 SC-02 / 005 SC-03 的「缺少前置提交」点名正例里条目均未纳入任何版本计划，走 SC-04 护栏的原文案路径）。

### 红灯与执行事实

- 真实执行 `node --test scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs`（6 条全跑，修复前）：pass 2 / fail 4，全部为 ERR_ASSERTION 断言失败（非环境错误、非加载失败），红灯点与本单缺陷一一对应——SC-01 红灯于「报错应说明 P 已纳入版本 BLD-20260901-001」（当轮实际报错仍为「缺少前置提交 <A>「feat: …」（其条目 … 仍在看板、未入选本版本，不自动纳入）…请把该提交加入版本计划后重试」，hash 为夹具动态生成）；SC-02 / SC-06 红灯于合并未走完（`'failed' !== 'merged'`，实际报错同为「缺少前置提交」点名）；SC-05 红灯于「纳入 A2 后不得再报缺少前置提交」（同上旧文案）。SC-03、SC-04 护栏登记时即绿。
- 修复后同命令重跑：6 条全部转绿（pass 6 / fail 0，退出码 0）。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0。
- 关联回归（litenvi 模式按本单范围运行）：`node --test` 七个依赖/合并相关测试文件共 49 条全绿（退出码 0）；i18n 相关两个测试文件共 8 条全绿（退出码 0）。未运行全量用例（项目已开启 litenvi，按本单范围收口）。

### 运行命令

```bash
# 本单 6 条用例
node --test scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs
# 关联回归（依赖纳入既有用例与 i18n）
node --test scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs scripts/tests/ui/build/build-merge-included-bug-20261208-003.test.mjs scripts/tests/ui/build/build-workflows.test.mjs
node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### EXPECT-01 报错不再给出做不到的指引

前置条件：被点名的前置提交改过本次的冲突文件，但它的条目从未纳入过任何已发布的版本。修复后报「缺少前置提交」，条目号正确；如果该条目已纳入另一个版本计划，报错说明「该条目已纳入版本 X，不能重复纳入」，不提示「请把该提交加入版本计划后重试」。分两条用例：SC-01 验「已纳入另一版本计划」的新文案，SC-04 验「从未纳入任何版本」的原口径保留。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs","method":"test_SC01_已纳入其他版本计划的条目报错不再引导加入计划"}
```

#### 正常流程

##### SC-01 已纳入其他版本计划的条目报错不再引导加入计划

- 准备数据：看板条目 P（在板未入选本版本）与 R（入选本版本）；Git 为 main 基线 → dev 提交 A（P 的漏选提交，改 lib.js 追加 A-行）→ D（无单号，追加 D-行）→ X（R 的提交，把 D-行 改成 D-改）→ main 侧独立改写 lib.js；另一版本计划 BLD-20260901-001 已纳入 P（状态 draft，未合并未发布——不满足自动纳入条件）；当前版本只关联 R 的 X。
- 入口操作：发布页 → 版本页签 → 「合并入 main」步 → 「挑选合并到 main」→ 确认。
- 预期：版本停在失败待重试、R 不写 mergedAt；报错含「缺少前置提交」、A 短 hash、P 条目号、「已纳入版本 BLD-20260901-001」与「不能重复纳入」，不含「请把该提交加入版本计划」与「仍在看板、未入选本版本」；纳入留账恰含无单号依赖 D（A 未自动纳入）；main 保持 main 侧内容。
- 独立观测：读版本计划落盘数据（version.json）核对 merge.error 原文与 merge.depsIncluded；另用 Git 独立读 main 树核对文件内容。

#### 异常与护栏

##### SC-04 从未纳入版本的条目维持原点名口径

- 准备数据：与 SC-01 同布局（P 的漏选提交 A 改过冲突文件 lib.js、无单号依赖 D、X 所选、main 侧独立改写 lib.js），但不建旧版本计划——P 从未纳入任何版本计划。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试；报错保留原点名口径——「缺少前置提交」、A 短 hash、P 条目号、「仍在看板、未入选本版本」与「请把该提交加入版本计划后重试」，不出现「已纳入版本」「不能重复纳入」（照提示可加入，指引有效）。
- 独立观测：读版本计划落盘的 merge.error 原文逐项核对。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs","method":"test_SC04_从未纳入版本的条目维持原点名口径"}
```

### EXPECT-02 已发布条目的漏选提交按被依赖提交自动纳入

前置条件：依赖查找时，冲突提交的未选祖先里有提交 A，同时满足：1. A 归属看板现存条目 P（提交主题带 P 的单号，P 不是已删除条目）；2. P 已纳入过某个状态为「已合并」或「已发布」的版本计划（当前版本或其他版本都算）；3. A 改过本次的冲突文件，或它们的改名前旧路径；4. A 不是 main 的祖先，main 上也没有它的重放副本。预期结果：A 不再被报成「缺少前置提交」，而是作为被依赖的提交自动纳入，按祖先顺序在冲突提交之前重放；纳入清单（`merge.depsIncluded`）里记一条：提交号、主题、归属 = 已发布条目、条目号 P、P 所属的原版本编号；合并失败时这些纳入记录照常留账，重试不重复纳入。分两条用例：SC-02 验主路径与留账字段，SC-05 验失败留账与重试不重复。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs","method":"test_SC02_已发布条目的漏选提交自动纳入并记原版本"}
```

#### 正常流程

##### SC-02 已发布条目的漏选提交自动纳入并记原版本

- 准备数据：看板条目 P（已纳入旧版本 BLD-20260901-001，状态 merged——对应 1.0.0 同构）与 R（入选本版本）；Git 为 main 基线（lib.js + other.js）→ dev 提交 A1（P 的已发布提交，lib.js 追加 A-行）→ main 上 cherry-pick -x A1（旧版本时期的重放副本）→ main 独立推进 other.js → dev 提交 A2（P 的漏选提交，主题挂 P 单号、改 lib.js 追加 A2-行——对应 7fa6ea02 形态）→ D（无单号，追加 D-行）→ X（R 的提交，改 lib.js 与 other.js）；当前版本关联 R 的 X，旧计划关联 P 的 A1 并种 A1 → 副本 的重放记录。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并走完、版本转已合并、R 记 mergedAt、报错为空；纳入留账按祖先序恰含 A2 与 D，A2 行 origin = released-item、ticket = P、releasedIn = BLD-20260901-001、dependedBy = X，D 行保持 no-ticket；重放证据含 A2（dep 行）与 X（R 的行）、不含已在 main 的 A1；main 上 lib.js 为「基线 → A-行 → A2-行 → D-改」叠加、other.js 保持 main 侧内容。
- 独立观测：读版本计划落盘数据核对 merge.depsIncluded / merge.replays / 条目行；Git 独立读 main 树核对两个文件内容。

#### 异常与恢复

##### SC-05 合并失败留账且重试不重复纳入

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs","method":"test_SC05_合并失败留账且重试不重复纳入"}
```

- 准备数据：与 SC-02 相同的 P / A1 / A2 / D 布局（A1 重放副本在 main、A2 改 lib.js、D 无单号）；差异：X 额外把 other.js 改为 O-1X，而 main 侧已把 other.js 独立推进为 O-M（真实分叉，无法靠纳入补齐）。
- 入口操作：同 SC-01 的页面合并入口，执行两轮（首轮合并 + 点「重试挑选合并」）。
- 预期：首轮合并停在 failed（X 与 main 真实冲突），报错按「隔离合并冲突」真实冲突口径、不再点名「缺少前置提交」；纳入留账照常落账——恰含 A2（released-item + 条目号 + 原版本编号）与 D；重试后版本仍 failed，留账仍恰含 A2 与 D 各一条（A2、D 凭重放副本排除出候选，不重复纳入），main 上 lib.js 含 A2 与 D 的重放结果恰一份、other.js 保持 main 侧内容，重放证据里 A2 的 dep 行恰一条。
- 独立观测：读版本计划落盘数据核对两轮的 merge.depsIncluded / merge.replays / merge.error；Git 独立读 main 树核对内容与重放不重复。

### EXPECT-03 不满足条件的现存条目提交仍然拦下

前置条件：未选祖先里有归属现存条目的提交，但不满足 EXPECT-02 的任一条件（没改过冲突文件，或条目从未纳入过已发布的版本）。修复后不自动纳入；满足 EXPECT-01 前置的，按 EXPECT-01 报错（见 SC-01）；没改过冲突文件的，不点名。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs","method":"test_SC03_没改冲突文件的已发布条目提交不纳入不点名"}
```

#### 正常流程

##### SC-03 没改冲突文件的已发布条目提交不纳入不点名

- 准备数据：看板条目 P（已纳入旧版本 BLD-20260901-001，状态 merged）与 R（入选本版本）；Git 为 main 基线 → dev 提交 A（P 的漏选提交，只改 lib2.js，与冲突文件零交集）→ D（无单号，lib.js 追加 D-行）→ X（R 的提交，把 D-行 改成 D-改）→ main 侧独立改写 lib.js；当前版本只关联 R 的 X。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试；报错按真实冲突口径指明无主依赖 D 的短 hash、冲突文件 lib.js 与「隔离合并冲突」，不出现「缺少前置提交」、A 短 hash、P 条目号与加入计划引导；纳入留账恰含 D（A 不在）；main 上无 lib2.js、lib.js 保持 main 侧内容。
- 独立观测：读版本计划落盘的 merge.error 原文与 merge.depsIncluded；Git 独立读 main 树核对文件内容。

### EXPECT-04 界面如实显示这一类纳入

前置条件：本次合并纳入了 EXPECT-02 类的提交。修复后「自动纳入 N 个被依赖提交」折叠区块里，这类提交的归属徽标显示「已发布条目」，旁边写明条目号和原版本编号，和现有的「已删除条目」「无单号提交」两种徽标并列；中英文文案同步。

界面设计：徽标沿用区块既有归属徽标形态（`bld-iso-doc-tag` 胶囊样式，与「已删除条目 ◇」「无单号提交」同一容器同一行内排布，浅/深色主题变量跟随区块现状）；中文文案为「已发布条目 <条目号>（原版本 <版本编号>）」，英文为「Released item <条目号> (originally in version <版本编号>)」，登记为 EN_DYNAMIC 插值词条（两个占位），与既有「已删除条目 ◇」词条并列；区块 summary 与「被 ◇（◇）依赖」说明维持现状，不新增操作入口。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs","method":"test_SC06_界面徽标显示已发布条目且中英文同步"}
```

#### 正常流程

##### SC-06 界面徽标显示已发布条目且中英文同步

- 准备数据：与 SC-02 相同的装配（P 纳入 merged 旧版本、A2 漏选提交改 lib.js、D 无单号、X 所选），合并走完后核对区块。
- 入口操作：同 SC-01 的页面合并入口；合并结算后在合并步展开「自动纳入 N 个被依赖提交」折叠区块（默认收起，先点 summary 展开）；再点顶栏语言按钮切换英文。
- 预期：区块 summary 汇总「自动纳入 2 个被依赖提交」；展开后两行分别含 A2、D 的短 hash，A2 的徽标显示「已发布条目 REQ-…（原版本 BLD-20260901-001）」、D 保持「无单号提交」徽标；切英文后 A2 徽标为「Released item REQ-… (originally in version BLD-20260901-001)」、D 为「No-ticket commit」。
- 独立观测：页面区块文本逐项核对（Playwright locator 断言），并以版本计划落盘的 merge.depsIncluded 与页面渲染互证。

### EXPECT-05 用 2.0.0 的实际数据预演能越过这里

前置条件：修复在 dev 上。预演不再停在 `da34e5f4`；`7fa6ea02` 被自动纳入，纳入清单里记为已发布条目 REQ-20260907-001、原版本 BLD-20260927-001；按「把 `7fa6ea02` 当作已选」做过的模拟预演显示，越过这里后合并能走到 299 个提交、55 个条目，之后停在另一个问题上（见 BUG-20261209-007）。

豁免专用用例：该验收需要真实仓库的完整提交历史、真实 2.0.0 版本计划（219 个条目、102 条重放证据）与真实 main/dev 分叉，内存 Git 用例无法装载；按本单收口流程在系统临时目录的克隆仓库上用真实数据预演验收（结果记入 test-report.md），其同构行为逻辑（漏选提交自动纳入、留账记原版本、重试不重复纳入）已由 SC-02 / SC-05 黑盒覆盖。
