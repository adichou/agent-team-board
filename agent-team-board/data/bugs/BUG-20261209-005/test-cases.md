# BUG-20261209-005 用例清单

本单修复「依赖纳入误判条目文档、报错点名无关前置」两处缺陷：挑选合并的依赖查找判「纯条目文档提交」时只认 `.md` 扩展名，已删除条目文档提交里混着 `coverage.json` 等非 `.md` 文件就被当成无主代码提交纳入重放，在已删除条目的文档上冲突；「缺少前置提交」点名取第一个归属现存条目的祖先、不看它改没改冲突文件，报错把人引向与冲突无关的条目。本文先给出用例统计，再按预期行为（EXPECT-01 ~ EXPECT-04）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：4 条真实行为用例（黑盒：从发布页真实入口驱动完整合并流程，核对版本计划落盘数据与 main 分支树这两处独立事实），全部为开发轮新增（登记时全部红灯，修复后转绿）。
- **用例分组**：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03；EXPECT-04 → SC-04。每项预期至少 1 条专用用例。
- **测试文件与方法**：`scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs`：`test_SC01_条目目录内非md文件也算条目文档`、`test_SC02_混合提交只看代码且条目文档冲突不阻断`、`test_SC03_点名前置必须改过冲突文件`、`test_SC04_实际形态不再停在文档纳入与无关点名`。
- **环境与边界**：litenvi-node lite 链（内存 fs + 内存 Git + 共享浏览器，项目已声明 litenvi-node 0.1.0 依赖）；Git 历史在用例 setup 内真实构造——main 侧独立推进 `lib.js` 让入选提交产生真实内容分叉冲突，条目文档落在 `agent-team-board/data/requirements/<条目ID>/` 目录内，不 Mock 业务函数、不预置业务结果；页面经真实发布页入口驱动完整合并流程。
- **文件分区与入口**：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ 页面点「发布」进 `#buildView`；数据播种 `i_boardData` / `i_item` / `i_versionFile`；Git 经 `litenvi-node/lite-child_process` spawnSync 真实执行。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 条目目录内非md文件也算条目文档 | 本文件 `test_SC01_条目目录内非md文件也算条目文档` | 落实 EXPECT-01：纯条目文档提交判定按路径（全部在条目目录内即算，不论扩展名） | 输入为已删除条目目录内 README.md + coverage.json 的纯文档提交 D，加上与 main 真实冲突的入选提交 X；预期 D 不进纳入留账、不重放、文档不落 main，报错落在 X 的真实冲突上 | 开发轮新增（红灯）；对应缺陷一「fac327b2 被当成代码纳入重放冲突」 | 见「运行命令」 |
| SC-02 混合提交只看代码且条目文档冲突不阻断 | 本文件 `test_SC02_混合提交只看代码且条目文档冲突不阻断` | 落实 EXPECT-02：混合提交（条目目录内 + 目录外都有）按代码提交纳入，条目文档部分冲突不阻断代码重放 | 输入含纯文档提交 E、混合提交 M（coverage.json + lib.js）与入选提交 P；预期只纳入 M、coverage.json 保持 main 原值 v1、代码叠加落 main、合并走完 | 开发轮新增（红灯——未修复时 E 被一并纳入、main 上 coverage.json 被推到 v3）；对应 EXPECT-02「只看代码部分」与 BUG-20261208-004 EXPECT-07 口径扩展 | 见「运行命令」 |
| SC-03 点名前置必须改过冲突文件 | 本文件 `test_SC03_点名前置必须改过冲突文件` | 落实 EXPECT-03：「缺少前置提交」只点名改过本次冲突文件的现存条目祖先 | 输入为与冲突零交集的现存条目文档提交 B、已删除条目文档提交 D 与真实冲突的入选提交 X；预期不点名 B/W、不出现加入计划引导，报错落在 X 的真实冲突上 | 开发轮新增（红灯）；对应缺陷二「b87af93d 与冲突文件零交集仍被点名」 | 见「运行命令」 |
| SC-04 实际2.0.0形态不再停在文档纳入与无关点名 | 本文件 `test_SC04_实际形态不再停在文档纳入与无关点名` | 落实 EXPECT-04：以实际提交形态（B 为 D 的祖先、D 含 4 个 .md + 1 个 coverage.json）整体验证两处缺陷同修 | 输入复刻 2.0.0 预演停摆现场的祖先序列（B → D → X）；预期不再出现针对 D 的纳入重放、不再出现针对 B 的「缺少前置提交」，报错符合 EXPECT-03 口径 | 开发轮新增（红灯）；对应 README 复现步骤的整体形态 | 见「运行命令」 |

其余既有用例逐一核查、确认不受影响，依据如下：本单改动只收窄/校正依赖查找的两处判定——纯文档判定从「全部 .md」扩为「全部 .md 或全部在条目目录内」（只影响混有非 .md 条目文档的候选）、blocker 点名加「改过冲突文件」前置条件（SC-DEPS-06 的前置 W 改过冲突文件 lib.js，点名口径不变）；`build-deps-req-20261208-003.test.mjs`（SC-DEPS-01 ~ 07）、`build-merge-recover-bug-20261208-004.test.mjs`（SC-05 ~ 08，含纯 .md 文档不纳入与 .md 文档冲突跳过重放的既有断言）、`build-merge-swallow-bug-20261208-004.test.mjs`（SC-01 ~ 04）、`build-merge-replay-bug-20261209-002.test.mjs`（SC-01 ~ 05，含「缺少前置提交」点名正例 SC-02）、`build-merge-included-bug-20261208-003.test.mjs`（4 条）与 `build-workflows.test.mjs`（21 条）在本轮修复后实际运行全部通过，候选集合与断言均未受影响。

### 红灯与执行事实

- 真实执行 `node --test scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs`（4 条全跑，修复前）：SC-01 ~ SC-04 全部红灯，均为 ERR_ASSERTION 断言失败（非环境错误、非加载失败），红灯点与本单两处缺陷一一对应——SC-01/SC-02/SC-03/SC-04 的纳入留账或 main 树断言失败（D/E 被当成代码纳入并重放，coverage.json 落进 main），SC-03/SC-04 报错出现「缺少前置提交 <B 短hash>「doc: …」（其条目 <W> 仍在看板、未入选本版本，不自动纳入）…请把该提交加入版本计划后重试」的假障碍（当轮实际运行值 hash 为夹具动态生成，每次运行不同）。
- 修复后同命令重跑：4 条全部转绿。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告。
- 关联回归（litenvi 模式按本单范围运行）：`node --test` 五个依赖/合并相关测试文件 24 条全绿；`build-workflows.test.mjs` 21 条全绿。未运行全量用例（项目已开启 litenvi，按本单范围收口）。

### 运行命令

```bash
# 本单 4 条用例
node --test scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs
# 关联回归（依赖纳入既有用例与工作流回归）
node --test scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs scripts/tests/ui/build/build-merge-included-bug-20261208-003.test.mjs
node --test scripts/tests/ui/build/build-workflows.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### EXPECT-01 条目目录下的任何文件都算条目文档

前置条件：一个提交改动的文件全部位于 `agent-team-board/data/{requirements,bugs}/<条目ID>/` 目录内，不论扩展名（`.md`、`.json`、`.html`、图片等），且该条目已删除或无单号。修复后判为纯条目文档提交，不纳入依赖重放，不出现「已删除条目的文档被重放并冲突」。夹具让入选提交 X 与 main 侧独立推进真实冲突，专门验证报错落在真实原因上。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs","method":"test_SC01_条目目录内非md文件也算条目文档"}
```

#### 正常流程

##### SC-01 条目目录内非md文件也算条目文档

- 准备数据：看板仅入选条目 R（REQ-20260901-001 不在板，其提交判为已删除条目）；Git 为 main 基线 → dev 提交 D（已删除条目目录内 README.md + coverage.json，主题带该编号）→ X（R 的提交，改 lib.js）→ main 侧独立推进 lib.js 制造真实分叉；版本只关联 R 的 X，无重放记录。
- 入口操作：发布页 → 版本页签 → 「合并入 main」步 → 「挑选合并到 main」→ 确认。
- 预期：版本停在失败待重试（X 与 main 真实冲突）；R 不写 mergedAt；纳入留账为空、重放证据不含 D；已删除条目的两个条目文档（含 coverage.json）都不落进 main；报错含 X 短 hash、冲突文件 lib.js 与「隔离合并冲突」。
- 独立观测：读版本计划落盘数据（version.json）核对 merge.depsIncluded / merge.replays / merge.error 与条目行；另用 Git 独立读 main 树核对文件内容。

### EXPECT-02 混有代码的文档提交只看代码部分

前置条件：一个提交既改了条目目录内的文件，又改了条目目录外的代码文件。修复后按代码提交处理、照常纳入；重放时如果只有条目文档部分冲突、代码部分不冲突，不阻断（沿用 BUG-20261208-004 的 EXPECT-07 口径，条目文档扩展到非 `.md`）。夹具让 main 上留有该条目目录文件 v1 旧版、dev 上先有纯文档提交 E（v1→v2）再有混合提交 M（v2→v3 + lib.js），M 重放的冲突只落在 coverage.json 上。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs","method":"test_SC02_混合提交只看代码且条目文档冲突不阻断"}
```

#### 正常流程

##### SC-02 混合提交只看代码且条目文档冲突不阻断

- 准备数据：看板仅入选条目 R；Git 为 main 基线（含该条目目录 coverage.json v1 遗留）→ dev 提交 E（coverage.json v1→v2，纯条目文档）→ M（coverage.json v2→v3 + lib.js 追加 M-行，混合提交）→ P（R 的提交，lib.js 追加 P-功能）；版本只关联 R 的 P。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并走完、版本转已合并；纳入留账恰含 M 一条（E 不纳入）、重放证据恰含 M（dep 行）与 P；main 上 coverage.json 保持 v1（条目文档不落地）、lib.js 为 M 与 P 的代码叠加；R 记录 mergedAt、版本报错为空。
- 独立观测：读版本计划落盘数据核对留账与重放证据；Git 独立读 main 树核对两个文件内容。

### EXPECT-03 报错点名的前置必须是真正相关的那一个

前置条件：无主候选用尽，需要报「缺少前置提交」。修复后被点名的提交必须改过本次的冲突文件（或它们的改名前旧路径）；没有这样的提交时按「真实冲突」口径报错：给出冲突提交和冲突文件清单，不点名任何条目，也不提示「把该提交加入版本计划后重试」。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs","method":"test_SC03_点名前置必须改过冲突文件"}
```

#### 正常流程

##### SC-03 点名前置必须改过冲突文件

- 准备数据：看板条目 W（在板未入选，提交 B 只改 W 自己条目目录内的 README.md，与冲突文件零交集）与 R（入选本版本）；Git 为 main 基线 → dev 提交 B → D（已删除条目目录内 README.md + coverage.json）→ X（R 的提交，改 lib.js）→ main 侧独立推进 lib.js；版本只关联 R 的 X。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试；报错不出现「缺少前置提交」、B 短 hash、W 条目号与「请把该提交加入版本计划」引导，改含 X 短 hash、冲突文件 lib.js 与「隔离合并冲突」；D 不进纳入留账、不重放；两个条目的条目文档都不落 main。
- 独立观测：读版本计划落盘的 merge.error 原文逐项核对；Git 独立读 main 树核对条目文档缺席与 lib.js 保持 main 侧内容。

### EXPECT-04 用 2.0.0 的实际数据预演不再停在这里

前置条件：BUG-20261208-004、BUG-20261209-002 的修复已在 dev，`af37cb36` 已有重放证据。修复后预演不再出现针对 `fac327b2` 的重放，也不再出现针对 `b87af93d` 的「缺少前置提交」；合并继续往后走，如果停在别处，报错符合 EXPECT-03 的口径。夹具按实际提交形态构造祖先序列（B 为 D 的祖先、D 含 4 个 `.md` + 1 个 `coverage.json`、X 与 main 真实冲突），停在 X 的真实冲突处即为符合口径的结果。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs","method":"test_SC04_实际形态不再停在文档纳入与无关点名"}
```

#### 正常流程

##### SC-04 实际形态不再停在文档纳入与无关点名

- 准备数据：看板条目 W（在板未入选）与 R（入选本版本）；Git 为 main 基线 → dev 提交 B（W 条目目录 3 个 `.md`，对应 b87af93d 形态）→ D（已删除条目目录 4 个 `.md` + 1 个 `coverage.json`，对应 fac327b2 形态）→ X（R 的提交，改 lib.js，对应 da34e5f4 形态）→ main 侧独立推进 lib.js；版本只关联 R 的 X。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并停在被选提交的真实冲突处（失败待重试）；报错误含 X 短 hash 与「隔离合并冲突」，不出现「缺少前置提交」、B 短 hash、W 条目号与加入计划引导；D 不进纳入留账、不产生重放；已删除条目 5 个条目文档与 W 的条目文档都不落 main。
- 独立观测：读版本计划落盘数据核对 merge.error / depsIncluded / replays；Git 独立读 main 树逐个核对条目文档缺席、lib.js 保持 main 侧内容。
