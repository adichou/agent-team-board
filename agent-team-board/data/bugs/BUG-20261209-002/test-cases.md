# BUG-20261209-002 用例清单

本单修复「依赖查找不认重放副本」：挑选合并以 cherry-pick 重放进 main，原始提交不会进入 main 历史，main 上只有另一个 hash 的重放副本；依赖查找列候选时只按「原始 hash 是否 main 祖先」判断，重放副本已在 main 上的提交仍被列为候选，无主候选用尽后被报成「缺少前置提交（条目未入选）」的假障碍，合并被中止且报错把人引向「把条目加入版本计划」。本文先给出用例统计与影响说明，再按预期行为（EXPECT-01 ~ EXPECT-03）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：3 条真实行为用例（黑盒：从发布页真实入口驱动完整合并流程，核对版本计划落盘数据与 main 分支树这两处独立事实），全部在本轮新写。其中 2 条为本单新行为用例（本轮登记，登记时全部红灯），1 条为护栏用例（不登记红灯，见下）。
- **用例分组**：EXPECT-01 → SC-01；EXPECT-02 → SC-03（护栏）；EXPECT-03 → SC-02。每项预期至少 1 条专用用例。
- **测试文件与方法**：`scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs`：`test_SC01_重放副本在main祖先不报缺少前置提交`、`test_SC02_报错只点名确实未进main的前置提交`、`test_SC03_原始提交在main历史的祖先不算候选`。
- **环境与边界**：litenvi-node lite 链（内存 fs + 内存 Git + 共享浏览器，项目已声明 litenvi-node 0.1.0 依赖）；Git 历史在用例 setup 内真实构造——重放副本由 `git cherry-pick -x` 真实落进 main（副本 hash 与原始不同），冲突由 main 侧内容分叉真实产生，不 Mock 业务函数、不预置业务结果；页面经真实发布页入口驱动完整合并流程，环境门面经 lite 骨架逐例复位。
- **文件分区与入口**（按 eslint.config.mjs / package.json 最终生效配置）：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs：lite 四门面 t_mock + `atb serve` CLI 装配 + liteBrowser 共享页导航）→ 页面点「发布」进 `#buildView`；数据播种 `i_boardData` / `i_item` / `i_versionFile`；Git 经 `litenvi-node/lite-child_process` spawnSync 真实执行。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 重放副本在 main 的祖先不再被报成缺少前置提交 | 本文件 `test_SC01_重放副本在main祖先不报缺少前置提交` | 落实 EXPECT-01 新行为：依赖查找排除「重放副本是 main 祖先」的候选 | 输入同 README 复现步骤（P 已发布且重放副本在 main、D 无主、X 依赖 D）；预期从「报缺少前置提交 A…（未入选）」改为「不点名 A/P，按既有真实冲突口径报错」 | 新增：现有实现把重放副本已在 main 的提交当 blocker，报错与本单预期相悖（登记时红灯） | 见「运行命令」 |
| SC-02 报错只点名确实未进 main 的前置提交 | 本文件 `test_SC02_报错只点名确实未进main的前置提交` | 落实 EXPECT-03 新行为：点名对象只限确实未进 main 的提交，条目号真实 | 输入混有重放副本在 main 的 P1 与确实未进 main 的 P2；预期报错点名 C2/P2，不点名 C1/P1 | 新增：现有实现按祖先序把重放副本在 main 的 C1 当第一个 blocker 点名（登记时红灯） | 见「运行命令」 |
| SC-03 原始提交在 main 历史的祖先不算候选（护栏） | 本文件 `test_SC03_原始提交在main历史的祖先不算候选` | 守住 EXPECT-02 的既有正确行为：直接在 main 历史里的祖先不算候选、合并正常走完 | 输入为 A 直接提交在 main、D/X 建于其上；断言合并成功、纳入留账与重放证据如实、main 树正确 | 新增护栏：修复改候选过滤逻辑，须防「排除重放副本」时误伤 main 祖先形态；护栏不登记红灯（登记时即绿灯） | 见「运行命令」 |

护栏用例不登记为红灯引用，只在这里说明它守住的条款：SC-03 守住 EXPECT-02「原始提交是 main 祖先的祖先同样不算候选」与 EXPECT-01「合并继续处理」的成功形态——候选排除规则改动后，`git log main..<提交>` 天然排除的 main 祖先仍不得进入候选、纳入留账与重放证据仍如实。

其余既有用例逐一核查、确认不受影响，依据如下：`build-deps-req-20261208-003.test.mjs` 7 条、`build-merge-swallow-bug-20261208-004.test.mjs` 与 `build-merge-recover-bug-20261208-004.test.mjs` 共 8 条、`build-merge-included-bug-20261208-003.test.mjs` 3 条与 `build-merge-snapshot.test.mjs` 的夹具里都没有「重放副本已在 main 的未选祖先」（依赖候选要么干净重放、要么真实缺失），本单候选排除规则不改变它们的候选集合与断言；「缺少前置提交」点名诊断的既有断言（如 SC-DEPS-03）是「包含」判断且本单保留该文案模板正例口径（EXPECT-03），点名对象变化不破坏这些断言。

### 红灯与执行事实（分析轮，修复完成前）

- 2026-12-09 分析轮真实执行 `node --test scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs`（3 条全跑）：SC-01、SC-02 红灯，均为 ERR_ASSERTION 断言失败（非环境错误、非加载失败），红灯点与本单缺陷一一对应——SC-01 报错出现「缺少前置提交 <A 短hash>「feat: 优化决策界面布局 REQ-20261001-001」（其条目 REQ-20261001-001 仍在看板、未入选本版本，不自动纳入）…请把该提交加入版本计划后重试」（与 2.0.0 预演报错同构；本轮实际运行值为 `81b51d52`/`6cac2dda`，夹具 hash 每次运行重新生成）；SC-02 报错点名重放副本在 main 的 C1/P1 而非确实未进 main 的 C2/P2（本轮实际值 `b3f4571b`/`6f8d35de`）。
- SC-03 护栏绿灯（合并成功、留账与 main 树断言全过），证明夹具装配路径本身成立、两条红灯是行为缺陷而非环境问题。SC-01/SC-02 修复后预期转绿：报错改按真实冲突口径（SC-01）或点名确实未进 main 的 C2/P2（SC-02）。
- lint：`node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs` → 0 错误 0 警告。
- 未覆盖范围（如实说明）：EXPECT-01 的「合并继续走完」成功形态（重放副本被排除、无主候选重放成功、版本转已合并）与护栏 SC-03（EXPECT-02 场景）结构相同，未单独设成功态用例；发布页失败状态条 / 条目行徽标 / `bld-iso-auto` 折叠区块的渲染细节未逐条断言——失败呈现由 merge.error / merge.depsIncluded 落盘数据驱动，本单断言到数据层即等价锁定展示内容，渲染组件复用既有测试已覆盖路径，另附 `ui-demo.html` 交互演示（见 README「界面展示」节）。

### 运行命令

```bash
# 本单 3 条用例（SC-01/SC-02 修复前红灯，SC-03 护栏绿灯）
node --test scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs
```

## 具体用例

### EXPECT-01 有重放副本的祖先不算「未入选」

前置条件：冲突提交的祖先里有一个提交，原始 hash 不是 main 祖先，但重放记录里的副本是 main 祖先。修复后它不得被列为候选、不得被当成「缺少前置提交」点名，合并不因它中止；若排除后确因真实冲突无法推进，报错按既有真实冲突口径。夹具用 main 侧独立改动让无主依赖 D 真实冲突，专门验证「报错必须落在真实原因上」这一异常反馈分支。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs","method":"test_SC01_重放副本在main祖先不报缺少前置提交"}
```

#### 正常流程

##### SC-01 重放副本在 main 的祖先不再被报成缺少前置提交

- 准备数据：看板条目 P（已发布、未入选本版本）与 R（入选本版本）；Git 为 main 基线（lib.js「基线」）→ dev 提交 A（lib.js 追加 A-行，主题含 P 编号）→ main 上 `cherry-pick -x A` 得重放副本（版本计划 merge.replays 种入 A → 副本）→ main 独立追加 M-行 → dev 提交 D（无单号，追加 D-行）→ X（R 的提交，把 D-行改成 D-改）。X 重放必冲突且依赖 D；D 重放到分叉后的 main 也必冲突。
- 入口操作：发布页 → 版本页签 → 「合并入 main」步 → 「挑选合并到 main」→ 确认。
- 预期：版本停在失败待重试（D 与 main 真实冲突，修复前后一致）；R 不写 mergedAt；版本失败原因不出现「缺少前置提交」、A 的短 hash、P 的条目号、「请把该提交加入版本计划」；报错按既有真实冲突口径指明 D 的短 hash 与「隔离合并冲突」。
- 独立观测：读版本计划落盘数据（version.json）核对 merge.error 与条目行；另用 Git 独立读 main 树——lib.js 保持「基线 + A-行（副本带入）+ M-行（main 侧）」，D 未落盘。

### EXPECT-02 原始提交是 main 祖先的祖先同样不算候选

前置条件：祖先里有一个提交本身就是 main 的祖先（未经 cherry-pick，直接在 main 历史里）。与 EXPECT-01 同样处理：不算候选、不点名，无主候选照常纳入，合并能走完时走完。本项现有行为已正确，用例作为护栏随修复一起回归，不登记红灯引用。

#### 正常流程

##### SC-03 原始提交在 main 历史的祖先不算候选且合并正常走完（护栏）

- 准备数据：看板条目 P 与 R；Git 为 main 基线 → main 上直接提交 A（lib.js 追加 A-行，主题含 P 编号，原始 hash 即 main 祖先）→ dev 自 main 分出 → 提交 D（无单号，追加 D-行）→ X（R 的提交，把 D-行改成 D-改）；版本只关联 R 的 X，无重放记录。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并成功、版本转已合并；R 记录 mergedAt 且无失败原因、版本报错为空；纳入留账恰含 D 一条（origin 为 no-ticket、dependedBy 为 X），不含 A；重放证据含 D（dep 行）与 X，不含 A；全程无「缺少前置提交」点名。
- 独立观测：Git 独立读 main 树——lib.js 为「基线 + A-行 + D-改」（D 与 X 的变更依次落盘，A 内容保留）。

### EXPECT-03 报错只在条目确实未进 main 时出现

前置条件：依赖查找找不到可纳入的无主代码提交，且祖先里存在归属现存条目、提交既非 main 祖先也无在 main 上的重放副本的提交。修复后点名对象必须真实：报「缺少前置提交」时条目号正确，重放副本在 main 上的提交不触发这条报错、不被点名。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs","method":"test_SC02_报错只点名确实未进main的前置提交"}
```

#### 正常流程

##### SC-02 报错只点名确实未进 main 的前置提交

- 准备数据：看板条目 P1（重放副本在 main）、P2（确实未进 main）、R（入选本版本）；Git 为 main 基线 → dev 提交 C1（P1，追加 A1-行）→ main 上 `cherry-pick -x C1` 得副本、main 独立追加 M-行 → dev 提交 C2（P2，追加 A2-行）→ D（无单号，追加 D-行）→ X（R 的提交，把 D-行改成 D-改）；版本关联 R 的 X，merge.replays 种入 C1 → 副本。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试；报错点名确实未进 main 的 C2（短 hash）及其真实条目号 P2（「其条目 <P2> 仍在看板」），保留「缺少前置提交」点名诊断与引导语；不出现 C1 短 hash 与 P1 条目号（副本已在 main，不触发点名）。
- 独立观测：读版本计划落盘的 merge.error 原文逐项核对点名对象；Git 独立读 main 树——lib.js 保持「基线 + A1-行（副本带入）+ M-行」，未入选前置不得被带入。
