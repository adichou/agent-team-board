# BUG-20261209-007 用例清单

本单修复「文档合并先把根文档与技能文档的最终版带进 main，挑选合并里改过这些文档的历史提交无法重放」：发布流程先做「文档合并」把 dev 上根目录发布文档、技能文档的最新内容提交进 main，再走「挑选合并」重放条目提交——重放早先改过这些文档的历史提交时，Git 找不到提交当时的旧文字报冲突，而文档内容其实早已在 main 上（只是同一行后来又被文档合并带入的更新版改写）。修复后（EXPECT-01）：本版本文档合并已完成时，归文档合并管理的文件不参与三方比对、直接保留 main 版本；提交里其余代码文件照常重放；只有代码部分冲突才算冲突；文档部分跳过时在合入证据里记「文档部分以文档合并为准」。文档合并还没做时行为不变（EXPECT-02）；「同一行被改写」的形态不再误报冲突、按说明留痕（EXPECT-03）。本文先给出用例统计，再按预期行为（EXPECT-01 ~ EXPECT-04）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：5 条真实行为用例（黑盒：从发布页真实入口驱动完整合并流程，核对版本计划落盘数据、main 分支树与页面渲染三处独立事实），全部为开发轮新增（登记时 4 条红灯——SC-01、SC-02、SC-03、SC-05；SC-04 为护栏，登记时即绿，现有行为已正确）。
- **用例分组**：EXPECT-01 → SC-01、SC-02、SC-03；EXPECT-02 → SC-04；EXPECT-03 → SC-05；EXPECT-04 → 豁免专用用例（见该组说明）。
- **测试文件与方法**：`scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs`：`test_SC01_纯文档提交不再重放且合入证据记文档合并为准`、`test_SC02_混合提交文档跳过代码照常重放`、`test_SC03_代码部分真实冲突照常报错不列托管文件`、`test_SC04_文档合并未做时照常重放报冲突`、`test_SC05_同行被改写不报冲突且徽标中英文同步`。
- **环境与边界**：litenvi-node lite 链（内存 fs + 内存 Git + 共享浏览器，项目已声明 litenvi-node 0.1.0 依赖）；Git 历史在用例 setup 内真实构造——main 侧的文档最终版为真实提交（等同「文档合并带入」后的 main 树状态），dev 上历史文档提交与 main 同一行分叉制造真实三方冲突，`docsMerge` 落账真实写入版本计划文件（服务端据此组装托管集合）；不 Mock 业务函数、不预置业务结果；页面经真实发布页入口驱动完整合并流程。
- **文件分区与入口**：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ 页面点「发布」进 `#buildView`；数据播种 `i_boardData` / `i_item` / `i_versionFile`；Git 经 `litenvi-node/lite-child_process` spawnSync 真实执行。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 纯文档提交不再重放且合入证据记文档合并为准 | 本文件 `test_SC01_纯文档提交不再重放且合入证据记文档合并为准` | 落实 EXPECT-01 主路径（可干净重放的形态也拦截）：全部变更文件归文档合并管理的提交不参与比对、不产生重放提交，main 上文档保持文档合并版本，合入证据记 via='docs-merge' 与依据提交 | 输入为 dev 提交 D1（改 AGENTS.md 尾行，main 未改该行——cherry-pick 本会干净成功）+ main 侧文档最终版提交（改 AGENTS.md 首行，真实提交）+ 版本落 docsMerge 账 + 所选提交 X；预期合并走完、条目记 mergedVia='docs-merge' 与 mergeBasis、main 上 AGENTS.md 无 D1 的行 | 开发轮新增（红灯——未修复时 D1 干净重放把文档行带进 main，无 docs-merge 留痕）；对应 EXPECT-01「直接保留 main 上的版本」 | 见「运行命令」 |
| SC-02 混合提交文档跳过代码照常重放 | 本文件 `test_SC02_混合提交文档跳过代码照常重放` | 落实 EXPECT-01 冲突分支：混合提交（托管文档 + 代码）与 main 冲突时文档部分跳过、代码部分照常重放成功，重放证据行附 docsManaged 留痕 | 输入复刻 `af9e3d59` 同构形态（混合提交 M 改 AGENTS.md 同一行 + other.js 追加功能，main 侧文档版本改写该行制造真实三方冲突）+ 所选提交 X；预期合并走完、AGENTS.md 保持文档合并版本、other.js 的代码改动落 main、M 的重放证据行带 docsManaged: true | 开发轮新增（红灯——未修复时 M 报「隔离合并冲突（AGENTS.md）」版本失败）；对应缺陷主现场 | 见「运行命令」 |
| SC-03 代码部分真实冲突照常报错不列托管文件 | 本文件 `test_SC03_代码部分真实冲突照常报错不列托管文件` | 落实 EXPECT-01「只有代码部分冲突才算冲突」护栏：混合提交的代码部分与 main 真实分叉时照常报「隔离合并冲突」且版本失败，已托管的文档文件不列进冲突文件清单（托管文件不是冲突） | 输入在 SC-02 布局上让 main 侧独立推进 other.js（O-M）与 M 的 O-1 真实分叉；预期版本停 failed、报错含「隔离合并冲突」、不含 AGENTS.md（两处改动同时冲突时内存 Git 冲突报告只带首个冲突文件，故以「不含 AGENTS.md」为断言口径，真实 Git 下过滤后清单为 other.js 同样满足）；main 树文档保持文档合并版本、other.js 保持 main 侧内容 | 开发轮新增（红灯——未修复时报错的冲突文件清单含 AGENTS.md）；守护修复不放宽真实冲突判定 | 见「运行命令」 |
| SC-04 文档合并未做时照常重放报冲突 | 本文件 `test_SC04_文档合并未做时照常重放报冲突` | 落实 EXPECT-02（护栏）：版本计划没有 docsMerge 落账（文档合并未完成）时，同形态的文档提交照常参与三方比对并按现行口径报「隔离合并冲突」（行为不变） | 输入与 SC-05 同布局（D1 改 AGENTS.md 同一行、main 侧为改写后的版本）但版本记录不含 docsMerge 字段；预期版本停 failed、报错含 AGENTS.md 与「隔离合并冲突」、不出现 docs-merge 留痕 | 开发轮新增（护栏，登记时即绿——现有行为已正确；修复后不传托管集合、行为不变） | 见「运行命令」 |
| SC-05 同行被改写不报冲突且徽标中英文同步 | 本文件 `test_SC05_同行被改写不报冲突且徽标中英文同步` | 落实 EXPECT-03：提交对文档的改动已被落进 main 的更新版取代（同一行被改写，逐行相等探测判定不了）时不报冲突、按「文档部分以文档合并为准」留痕；条目行徽标「文档随文档合并」带依据，中英文同步；「合并完成」的重放证据计数不含文档托管行 | 输入复刻 `af37cb36` / `c3924afe` 现场形态（D1 改 AGENTS.md 的 L1 行，main 侧文档最终版把 L1 改成另一文字——三方不同，cherry-pick 必冲突且逐行探测返回 null）+ 纯文档提交（全部文件托管）；预期合并走完、条目徽标「文档随文档合并」+ title 依据短号、切英文为 Docs via docs merge、页面「重放证据 1 条」（仅所选提交 X 的行） | 开发轮新增（红灯——未修复时 D1 报冲突版本失败）；对应 EXPECT-03「判定为已包含、被后续改动取代，记一条说明」 | 见「运行命令」 |

其余既有用例逐一核查、确认不受影响，依据如下：本单改动只在合并循环新增「文档合并托管」一条路径——入参缺省 null（文档合并未做 / 读取降级）时零行为变化；既有「已包含」逐行探测（BUG-20261208-003）、依赖自动纳入与点名（REQ-20261208-003 / BUG-20261208-004 / 20261209-006）、重放副本排除（BUG-20261209-002）、纯条目文档判定（BUG-20261209-005）的口径全部不动；`build-merge-included-bug-20261208-003.test.mjs`、`build-deps-req-20261208-003.test.mjs`、`build-merge-recover-bug-20261208-004.test.mjs`、`build-merge-swallow-bug-20261208-004.test.mjs`、`build-merge-replay-bug-20261209-002.test.mjs`、`build-merge-docpath-bug-20261209-005.test.mjs`、`build-merge-released-bug-20261209-006.test.mjs` 与 `build-workflows.test.mjs` 在本轮修复后实际运行全部通过（夹具均无 docsMerge 落账，不进托管路径）。`f_replaySkippingDocs` 返回值形态改为 `{ status }` 对象，既有唯一调用方（BUG-20261208-004 的条目文档跳过分支）同步适配，判定语义不变（`status==='ok'` 才算成功，其余落回冲突处理）。

### 红灯与执行事实

- 真实执行 `node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs`（5 条全跑，修复前）：pass 1 / fail 4，全部为 ERR_ASSERTION 断言失败（非环境错误、非加载失败），红灯点与本单缺陷一一对应——SC-01 红灯于「main 的 AGENTS.md 应保持文档合并版本、不含 D1 的行」（修复前 D1 干净重放把文档行带进 main，实际含 `L2-D1`）；SC-02 / SC-05 红灯于合并未走完（`'failed' !== 'merged'`，实际报错「隔离合并冲突（提交 …；冲突文件：AGENTS.md）」）；SC-03 红灯于「报错不得列出已托管的 AGENTS.md」（修复前冲突文件清单含 AGENTS.md）。SC-04 护栏登记时即绿。
- 修复后同命令重跑：5 条全部转绿（pass 5 / fail 0，退出码 0）。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0。
- 关联回归（litenvi 模式按本单范围运行）：`node --test` 八个依赖/合并相关测试文件全绿（退出码 0）；i18n 相关两个测试文件全绿（退出码 0）。未运行全量用例（项目已开启 litenvi，按本单范围收口）。

### 运行命令

```bash
# 本单 5 条用例
node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs
# 关联回归（同一合并循环上的既有用例）
node --test scripts/tests/ui/build/build-merge-included-bug-20261208-003.test.mjs scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs scripts/tests/ui/build/build-workflows.test.mjs
# i18n（改了 scripts/web/i18n.js）
node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### EXPECT-01 由文档合并管理的文档，挑选合并不再重放

前置条件：版本已经完成文档合并（根目录发布文档、技能文档已提交进 main）。所选提交里有的文件属于这些文档。重放该提交时，这些文档文件不参与三方比对，直接保留 main 上的版本（文档合并已经带入了更新、更完整的内容）；提交里其余的代码文件照常重放，只有代码部分冲突才算冲突；合入证据里记一条「文档部分以文档合并为准」。分三条用例：SC-01 验纯文档提交（可干净重放的形态也拦截、不留痕不落 main），SC-02 验混合提交（文档跳过、代码照常重放），SC-03 验代码真实冲突（只有代码冲突才算冲突、托管文件不列进冲突清单）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs","method":"test_SC01_纯文档提交不再重放且合入证据记文档合并为准"}
```

#### 正常流程

##### SC-01 纯文档提交不再重放且合入证据记文档合并为准

- 准备数据：看板条目 P 与 R 均入选本版本；Git 为 main 基线（AGENTS.md = L0/L1/L2、lib.js）→ dev 提交 D1（P 的提交，AGENTS.md 尾行 L2 改为 L2-D1——main 未改该行，cherry-pick 本可干净成功）→ dev 提交 DOC（docs: 发布文档，AGENTS.md 首行 L1 改为 L1-DOC）→ main 侧真实提交文档最终版（AGENTS.md = L0/L1-DOC/L2，等同文档合并带入后的 main 树）→ dev 提交 X（R 的提交，改 lib.js）；版本计划 items = P(D1) + R(X)，并落 docsMerge 账（commitHash=DOC、replayedHash=main 侧文档提交、replays=[{itemId:'docs', original:DOC, replayed:main 侧文档提交}]）。
- 入口操作：发布页 → 版本页签 → 「合并入 main」步 → 「挑选合并到 main」→ 确认。
- 预期：合并走完（merged）；D1 不参与比对、不在 main 产生重放提交——main 上 AGENTS.md 保持文档合并版本（无 L2-D1）、lib.js 落 X 的改动；合入证据（merge.replays）有 D1 的行 via='docs-merge'、replayed=main 侧文档提交（依据），无 D1 的真重放行；条目 P 记 mergedAt + mergedVia='docs-merge' + mergeBasis=依据短号；条目 R 普通合入。
- 独立观测：读版本计划落盘数据（version.json）核对 merge.replays 与条目行字段；另用 Git 独立读 main 树核对 AGENTS.md / lib.js 内容。

#### 异常与护栏

##### SC-02 混合提交文档跳过代码照常重放

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs","method":"test_SC02_混合提交文档跳过代码照常重放"}
```

- 准备数据：看板条目 P 与 R 均入选；Git 为 main 基线（AGENTS.md = L0/L1/L2、other.js = O-1）→ dev 提交 M（P 的混合提交：AGENTS.md 的 L1 改为 L1-M + other.js 追加 M-功能，主题挂 P 单号）→ dev 提交 DOC（AGENTS.md 的 L1-M 改写为 L1-DOC）→ main 侧真实提交文档最终版（AGENTS.md = L0/L1-DOC/L2，与 M 的 L1-M 同一行不同文字——三方不同，cherry-pick 必冲突）→ dev 提交 X（R 的提交，改 lib.js）；版本落 docsMerge 账同 SC-01。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并走完（merged）；M 的 AGENTS.md 部分以文档合并为准——main 上 AGENTS.md 保持 L0/L1-DOC/L2（无 L1-M）；代码部分照常重放——main 上 other.js 为 O-1 + M-功能；M 的重放证据行存在（replayed=重放提交）且附 docsManaged: true 留痕；条目 P 记 mergedAt（混合合入，无 mergedVia 标记）；X 正常重放。
- 独立观测：读版本计划落盘的 merge.replays 与条目行；Git 独立读 main 树核对两个文件内容。

##### SC-03 代码部分真实冲突照常报错不列托管文件

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs","method":"test_SC03_代码部分真实冲突照常报错不列托管文件"}
```

- 准备数据：与 SC-02 相同的 P / M / DOC 布局（M 改 AGENTS.md 的 L1-M + other.js 追加 M-功能，main 侧文档版本改写 L1）；差异：main 侧另起一笔把 other.js 独立推进为 O-M（与 M 的 O-1 真实分叉，代码部分无法靠跳过文档解决）。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试（M 的代码部分真实冲突，只有代码部分冲突才算冲突）；报错含「隔离合并冲突」，不列已托管的 AGENTS.md（托管文件不是冲突；内存 Git 冲突报告只带首个冲突文件，故不强制断言 other.js 出现，真实 Git 下过滤后清单为 other.js 同样满足），也不出现「缺少前置提交」；main 树 AGENTS.md 保持文档合并版本、other.js 保持 main 侧内容 O-M（M 的两处改动都不落盘）。
- 独立观测：读版本计划落盘的 merge.error 原文逐项核对；Git 独立读 main 树核对文件内容。

### EXPECT-02 文档合并还没做时，行为不变

前置条件：版本尚未完成文档合并。挑选合并照常重放这些文档文件，和现在一样。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs","method":"test_SC04_文档合并未做时照常重放报冲突"}
```

#### 正常流程

##### SC-04 文档合并未做时照常重放报冲突

- 准备数据：与 SC-05 同布局（D1 改 AGENTS.md 的 L1 为 L1-D1，main 侧 AGENTS.md 为 L1-DOC 的最终版——三方不同必冲突），差异：版本计划不含 docsMerge 字段（文档合并尚未执行）；看板条目 P 与 R 均入选，版本 items = P(D1) + R(X)。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试（现行冲突口径不变）；报错含「隔离合并冲突」、D1 短 hash 与冲突文件 AGENTS.md；不出现 via='docs-merge' 的合入证据行、条目不记 mergedVia='docs-merge'；main 上无 D1 的文档行。
- 独立观测：读版本计划落盘的 merge.error 与 merge.replays；Git 独立读 main 树核对 AGENTS.md。

### EXPECT-03 “内容已被更新版本取代”能被识别

前置条件：某提交对文档的改动已经落进 main，但同一行后来又被别的提交改写。判定为「已包含、被后续改动取代」，不报冲突，记一条说明（不需要人工补证据）。修复实现说明：该形态由 EXPECT-01 的托管跳过覆盖——提交新增行不在 main（逐行相等探测判定不了），但文件归文档合并管理 → 不报冲突、按「文档部分以文档合并为准」留痕。SC-05 验该形态（复刻 `af37cb36` / `c3924afe` 现场），并连带验界面徽标与计数展示。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs","method":"test_SC05_同行被改写不报冲突且徽标中英文同步"}
```

#### 正常流程

##### SC-05 同行被改写不报冲突且徽标中英文同步

- 准备数据：看板条目 P 与 R 均入选；Git 为 main 基线（AGENTS.md = L0/L1/L2）→ dev 提交 D1（P 的纯文档提交，AGENTS.md 的 L1 改为 L1-D1）→ dev 提交 DOC → main 侧真实提交文档最终版（AGENTS.md = L0/L1-DOC/L2——同一行被改写成另一文字）→ dev 提交 X（R 的提交，改 lib.js）；版本落 docsMerge 账同 SC-01。
- 入口操作：同 SC-01 的页面合并入口；合并结算后在「关联条目与提交」列表核对 P 行徽标，点顶栏语言按钮切换英文再核对。
- 预期：合并走完（merged）；D1 不报冲突（同行被改写的形态不再误报），条目 P 记 mergedVia='docs-merge' + mergeBasis=依据短号；条目行徽标显示「文档随文档合并」、悬浮 title 含「文档部分以文档合并为准」与依据提交短号；切英文后徽标为 Docs via docs merge；页面合并完成说明「重放证据 1 条」（仅所选提交 X 的行，文档托管行不计入重放证据计数）；main 上 AGENTS.md 保持文档合并版本。
- 独立观测：读版本计划落盘数据核对 merge.replays（D1 行 via='docs-merge'）与条目行；页面文本逐项核对（Playwright locator 与 title 属性断言）；Git 独立读 main 树核对 AGENTS.md。

### EXPECT-04 用 2.0.0 的实际数据预演

前置条件：修复落地，`7fa6ea02` 的问题（BUG-20261209-006）也已解决。预演不再在 `af9e3d59` 及其后改过技能文档的提交上报冲突。

豁免专用用例：该验收需要真实仓库的完整提交历史、真实 2.0.0 版本计划（219 个条目、102 条重放证据、docsMerge 落账 12 个根文档 + 技能文档 6 文件）与真实 main/dev 分叉，内存 Git 用例无法装载；按本单收口流程在系统临时目录的共享克隆仓库上用真实数据预演验收（结果记入 test-report.md），其同构行为逻辑（纯托管短路、混合提交定向重放、代码真实冲突照常报错）已由 SC-01 / SC-02 / SC-03 黑盒覆盖。

预演结果（2026-12-09，临时共享克隆，已删除，真实仓库 main 前后一致 `4703ab59…`）：输入与 BUG-20261209-006 预演完全一致（待合并条目 200、误标提交 29、跨计划重放证据 453 行、占用映射已发布 437；托管集合 18 路径 = 12 个根目录 .md + 6 个技能文档）。合并不再停在 `af9e3d59`（EXPECT-04 达成）：重放成功 285 行、54 个条目完成、纳入 45 个被依赖提交（含已发布条目 `7fa6ea02` 的 released-item 纳入 1 条）；合入证据里 3 行 `via='docs-merge'`（纯托管短路，含 `af37cb36` / `c3924afe` 同构）、2 行 `docsManaged: true`（混合提交文档跳过、代码照常重放，含 `af9e3d59`）。之后停在 `f7611d0c`（REQ-20261031-001，2026-11-10），报「隔离合并冲突（冲突文件：skills/litenvi-refine/SKILL.md）」——定性为**真实冲突**（非本单同类问题）：该文件不在本版本文档合并托管范围（2.0.0 技能文档合并只带入 agent-team-board 5 个文件 + litenvi-dev/SKILL.md 共 6 个），且 main 上没有它（`af9e3d59` 重放时按既有「.md 不落地」规则未带入——BUG-20261208-004 / 20261209-005 口径：无主提交的 .md 条目文档不进 main）；修改一个 main 上不存在的文件属于 main 缺前置内容的真实冲突，修复方向涉及技能文档覆盖范围或 .md 落地口径，不在本单范围扩大。`af9e3d59` 之后改过两个托管 SKILL.md 的提交共 19 个，其中 1 个排在 `f7611d0c` 之前已被托管越过，其余 18 个排在停住点之后待后续版本处理。
