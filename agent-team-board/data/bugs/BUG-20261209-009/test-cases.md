# BUG-20261209-009 用例清单

本单只写测试、不改业务代码：把 BUG-20261209-006（EXPECT-05）与 BUG-20261209-007（EXPECT-04）被豁免的「用 2.0.0 真实数据预演」验收，按真实数据的**结构**缩小后在内存 Git 里补成自动化用例（对应本单 README 期望行为 EXPECT-01 ~ EXPECT-03）。三条用例都是护栏用例——它们固定的是 2.0.0 合并修复之后已有的正确行为，在当前 dev 上写出即绿（README EXPECT-05 的要求）；写出即红说明行为已经回退，按仓库规则走交回分析、不修改用例。断言对象是合并结果（版本计划落盘数据）与纳入 / 合入记录，不是内部实现。本文先给出用例统计与执行事实，再按 EXPECT-01 ~ EXPECT-05 分节列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：3 条真实行为用例（黑盒：从发布页真实入口驱动完整挑选合并流程，核对版本计划落盘数据与 main 分支树两处独立事实），全部为开发轮新增；按 README EXPECT-05 定性为护栏用例，登记时即绿（现有行为已正确），无红灯登记。
- **用例分组**：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03；EXPECT-04、EXPECT-05 是本单的登记与实施约束，验收由交付物本身与上报时的机器核验承接（见对应节的说明，不配产品行为用例）。
- **测试文件与方法**：`scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs`：`test_SC01_已发布条目漏选提交缩小场景自动纳入并记原版本`、`test_SC02_文档托管的混合提交缩小场景文档跳过代码重放`、`test_SC03_两场景叠加一次合并互不干扰`。
- **环境与边界**：litenvi-node lite 链（内存 fs + 内存 Git + 共享浏览器，项目已声明 litenvi-node 0.1.0 依赖）；Git 历史在用例 setup 内真实构造——旧版本计划真实落盘、A1 的重放副本经 `cherry-pick -x` 真实进入 main、main 侧文档最终版为真实提交（等同「文档合并带入」后的 main 树状态）、docsMerge 落账真实写入版本计划文件（服务端据此组装托管集合）；不 Mock 业务函数、不预置业务结果。装配方式参照同目录 `build-merge-released-bug-20261209-006.test.mjs` 与 `build-merge-docsmanaged-bug-20261209-007.test.mjs`。
- **文件分区与入口**：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ 页面点「发布」进 `#buildView`；数据播种 `i_boardData` / `i_item` / `i_versionFile`；Git 经 `litenvi-node/lite-child_process` spawnSync 真实执行。

### 红灯与执行事实

- **无红灯登记（护栏用例，写出即绿）**：README EXPECT-05 明确「新增用例在当前 dev 上应为绿」。三条用例写完后首次真实执行 `node --test scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs`：pass 3 / fail 0，退出码 0——SC-01、SC-02、SC-03 全部一次通过，说明 2.0.0 合并修复（BUG-20261209-006 / 007）的行为在场且未回退；若日后任一条变红，即该行为回退的信号。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0。
- 关联回归（旁证）：本单零业务代码改动，既有用例不受影响；同一条合并线上的 BUG-20261209-006、007 专属测试文件实测 `node --test` 两文件共 11 条用例全部通过，退出码 0。未运行全量用例（项目已开启 litenvi，按本单范围收口）。

### 运行命令

```bash
# 本单 3 条用例
node --test scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs
# 关联回归（同一合并线上的既有用例，旁证）
node --test scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### EXPECT-01 已发布条目的漏选提交被自动纳入（缩小场景）

前置环境（内存 Git 里搭出的 2.0.0 现场结构）：两个版本计划——V1 状态已合并、只选了条目 P 的提交 A1；V2 是当前版本。dev 上另有提交 A2，主题挂 P 的单号、改了文件 F（lib.js），A2 不在 main 上。V2 选了提交 X，X 与 A2 改同一文件 F，X 单独重放会冲突。

- 跑挑选合并，A2 被自动纳入并先于 X 重放；纳入记录归属「已发布条目」（origin=released-item），带条目号 P 和原版本编号 V1。
- X 重放成功，合并不报「缺少前置提交」。
- 断言对象是合并结果和纳入记录，不是内部实现。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs","method":"test_SC01_已发布条目漏选提交缩小场景自动纳入并记原版本"}
```

#### 正常流程

##### SC-01 已发布条目漏选提交缩小场景自动纳入并记原版本

- 准备数据：看板条目 P（已纳入旧版本 V1=BLD-20260901-001，状态 merged）与 R（入选本版本）；Git 为 main 基线（lib.js = 基线、other.js = O-1）→ dev 提交 A1（P 的已发布提交，lib.js 追加 A-行）→ main 上 `cherry-pick -x` A1（V1 时期的重放副本）→ main 独立推进 other.js（O-M）→ dev 提交 A2（P 的漏选提交，lib.js 追加 A2-行，不在 main）→ X（R 的提交，把 A2-行 改成 A2-改，与 A2 同文件故单独重放冲突）；V1 关联 P 的 A1 并种 A1 → 副本重放记录，V2 关联 R 的 X。
- 入口操作：发布页 → 版本页签 → 「合并入 main」步 → 「挑选合并到 main」→ 确认。
- 预期：合并走完（merged）、版本报错为空（全程不报「缺少前置提交」）；纳入记录（merge.depsIncluded）恰含 A2 一条，origin=released-item、ticket=P 条目号、releasedIn=V1 编号、dependedBy=X；重放证据含 A2（dep 行）与 X（R 的行），已在 main 的 A1 幂等不重放；main 树独立核对：lib.js = A-行 + A2-改 的叠加内容、other.js 保持 main 侧内容；条目 R 记录合并完成。
- 独立观测：读版本计划落盘数据（version.json）核对 merge.depsIncluded、merge.replays 与 merge.error；另用 Git 独立读 main 树核对两个文件内容。

### EXPECT-02 文档合并托管的文档不参与比对（缩小场景）

前置环境：dev 上有文档提交 D 改了文档 G（AGENTS.md）；版本计划已完成文档合并（docsMerge 落账），main 上有 D 的重放副本（文档最终版）。dev 上提交 A 修改 G（同行被文档合并改写为另一文字，与 main 三方不同），同时修改代码文件 C（code.js）。V2 选了 A。

- A 重放成功；main 上 G 保持文档合并带入的版本，C 是 A 的版本。
- 合入证据里有一条标明「文档部分以文档合并为准」（docsManaged 留痕）。
- 不报冲突。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs","method":"test_SC02_文档托管的混合提交缩小场景文档跳过代码重放"}
```

#### 正常流程

##### SC-02 文档托管的混合提交缩小场景文档跳过代码重放

- 准备数据：看板条目 P 入选本版本；Git 为 main 基线（AGENTS.md = L0/L1/L2、lib.js = 基线、code.js = C-1）→ dev 提交 A（P 的混合提交：AGENTS.md 的 L1 改为 L1-M + code.js 追加 A-功能）→ dev 提交 D（docs: 发布文档，AGENTS.md 的 L1-M 改写为 L1-DOC）→ main 侧真实提交文档最终版（L0/L1-DOC/L2，等同文档合并带入后的 main 树，即 D 的重放副本）；版本落 docsMerge 账（commitHash=D、replayedHash=main 侧提交），V2 关联 P 的 A。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：不报冲突、合并走完（merged）、版本报错为空；main 树独立核对：AGENTS.md 保持文档合并带入的版本（无 L1-M）、code.js 是 A 的版本（C-1 + A-功能）；合入证据含 A 的行且标 docsManaged=true（文档部分以文档合并为准）、有真实重放提交（replayed 与原始 hash 不同、不带 via 全托管标记）；条目 P 记录合并完成且不带 docs-merge 全托管标记（混合提交是普通合入）。
- 独立观测：读版本计划落盘数据核对 merge.replays 与 merge.error；Git 独立读 main 树核对两个文件内容。

### EXPECT-03 两个场景叠加时结果不变

前置环境：EXPECT-01 和 EXPECT-02 的数据同时存在（已发布条目 P1 的漏选提交 A2 + 文档合并托管的混合提交 A），V2 同时选了 X 和 A。

- 一次挑选合并把两者都处理完，互不干扰；结果与各自单独跑时一致（纳入记录 = SC-01 的结果，合入证据与 main 树 = SC-01 与 SC-02 结果的并集）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs","method":"test_SC03_两场景叠加一次合并互不干扰"}
```

#### 正常流程

##### SC-03 两场景叠加一次合并互不干扰

- 准备数据：看板条目 P1（纳入旧版本 V1，状态 merged）、P2 与 R（均入选本版本）；Git 为 main 基线（AGENTS.md = L0/L1/L2、lib.js、other.js = O-1、code.js = C-1）→ dev 提交 A1（P1 的已发布提交，lib.js 追加 A-行）→ main `cherry-pick -x` A1（V1 重放副本）→ main 独立推进 other.js（O-M）→ main 提交文档最终版（AGENTS.md = L0/L1-DOC/L2）→ dev 提交 A2（P1 的漏选提交，lib.js 追加 A2-行）→ dev 提交 A（P2 的混合提交：AGENTS.md 的 L1 改为 L1-M + code.js 追加 A-功能）→ dev 提交 D（AGENTS.md 的 L1-M 改写为 L1-DOC）→ dev 提交 X（R 的提交，把 A2-行 改成 A2-改）；V1 关联 P1 的 A1 并种重放记录，V2 关联 R 的 X 与 P2 的 A，并落 docsMerge 账（同 SC-02）。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：一次合并走完（merged）、版本报错为空、全程不报「缺少前置提交」与文档冲突；纳入记录与 SC-01 单独跑一致（恰含 A2、released-item + P1 + V1 + 被 X 依赖）；重放证据三行齐备且互不干扰（A2 的 dep 行、X 的行、A 的 docsManaged 行；A1 幂等不重放）；main 树四个文件同时落盘且互不覆盖：lib.js = SC-01 结果、AGENTS.md 与 code.js = SC-02 结果、other.js 保持 main 侧内容；条目 R 与 P2 都记录合并完成。
- 独立观测：读版本计划落盘数据核对 merge.depsIncluded、merge.replays 与 merge.error；Git 独立读 main 树核对四个文件内容。

### EXPECT-04 补登记不留豁免

本条是本单的登记约束，验收由交付物本身承接，不配产品行为用例：

- 本文档的 EXPECT-01 ~ EXPECT-03 各有自己的「##### SC-数字」用例说明块与 `code-ref-js` 引用块（见上三节），全文不出现「豁免专用用例」行——本文档写完即达成。
- 本单不改 BUG-20261209-006、BUG-20261209-007 的 `test-cases.md`（那两个条目的用例已确认，按规则不由开发修改；两处豁免行下方的「自动化用例由本单承接」补充说明已由分析轮经用户同意加好）——由收口提交范围机器核验：本单收口提交只含本测试文件、本文档与系统留痕，diff 里不含那两个条目的任何文件。

### EXPECT-05 不改业务代码

本条是本单的实施约束，验收由实施事实与执行结果承接：

- 只新增测试文件和条目文档：`scripts/lib`、`scripts/server.mjs`、`scripts/web` 零改动——由收口提交范围机器核验（本单收口 diff 里不含这三处）。
- 新增用例在当前 dev 上应为绿（固定已有正确行为的护栏用例）：即上方 SC-01 ~ SC-03 三条自动化用例，首次运行 pass 3 / fail 0、退出码 0（见「红灯与执行事实」）；日后写出即红说明行为已回退，按仓库规则走交回分析、不修改用例。
