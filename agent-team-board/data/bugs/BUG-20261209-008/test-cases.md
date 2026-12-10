# BUG-20261209-008 用例清单

本单修复「重放时一律跳过 .md 文件，把不是条目文档的 Markdown 也丢下了，后续提交改这些文件时冲突」：挑选合并的定向重放（`f_replaySkippingDocs`）原判定「扩展名是 `.md` 就跳过」，范围过宽——技能文档、命令说明这些不是条目文档的 Markdown 也被跳过不进 main，main 上要么缺文件要么内容落后，后续提交改这些文件时报冲突（预演 2.0.0 停在 `f7611d0c`，冲突文件 `skills/litenvi-refine/SKILL.md`）。修复后（EXPECT-01）：定向重放只跳过两类文件——条目目录内的文件（`agent-team-board/data/{requirements,bugs}/<条目ID>/` 下，不论扩展名）与文档合并托管的文件；其他 `.md` 按普通文件重放，照常进 main。根目录发布文档不受本单新增特殊处理（EXPECT-02）：已托管的照旧跳过（BUG-20261209-007），未被托管的按普通文件参与三方核对——核对得上就重放进 main，核对不上报真实冲突（比修复前「静默跳过丢改动」更如实，这一处变化是 design「需要开发轮核对的一点」的核对结论，由 SC-03 / SC-04 固定）。无主提交的定向重放进入条件同步收紧（EXPECT-03）：只有冲突文件全是条目目录内文件才进入，非条目 `.md` 冲突按真实冲突处理，不再静默跳过。本文先给出用例统计，再按预期行为（EXPECT-01 ~ EXPECT-04）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：6 条真实行为用例（黑盒：从发布页真实入口驱动完整合并流程，核对版本计划落盘数据与 main 分支树两处独立事实），全部为开发轮新增（登记时 5 条红灯——SC-01、SC-02、SC-03、SC-05、SC-06；SC-04 为护栏，登记时即绿，现有行为已正确）。
- **用例分组**：EXPECT-01 → SC-01、SC-02；EXPECT-02 → SC-03、SC-04；EXPECT-03 → SC-05；EXPECT-04 → SC-06。
- **测试文件与方法**：`scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs`：`test_SC01_定向重放不再丢技能文档且后续提交正常重放`、`test_SC02_跳过范围恰为条目文档与托管文件`、`test_SC03_未托管根目录发布文档参与核对进main`、`test_SC04_未托管根目录发布文档核对不上报真实冲突`、`test_SC05_无主提交非条目md冲突按真实冲突处理`、`test_SC06_实际2_0_0形态新建技能文档进main且后续提交可重放`。
- **环境与边界**：litenvi-node lite 链（内存 fs + 内存 Git + 共享浏览器，项目已声明 litenvi-node 0.1.0 依赖）；Git 历史在用例 setup 内真实构造——main 侧文档最终版为真实提交（等同「文档合并带入」后的 main 树状态），dev 上历史提交与 main 分叉制造真实三方冲突，`docsMerge` 落账真实写入版本计划文件（服务端据此组装托管集合）；不 Mock 业务函数、不预置业务结果；页面经真实发布页入口驱动完整合并流程。
- **文件分区与入口**：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/?project=…`（端口动态分配）；helper 链：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ 页面点「发布」进 `#buildView`；数据播种 `i_boardData` / `i_item` / `i_versionFile`；Git 经 `litenvi-node/lite-child_process` spawnSync 真实执行。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 定向重放不再丢技能文档且后续提交正常重放 | 本文件 `test_SC01_定向重放不再丢技能文档且后续提交正常重放` | 落实 EXPECT-01 主现场（复刻 `af9e3d59` → `f7611d0c`）：混合提交 M（改托管文档 G + 新建非条目 `.md` F）冲突走定向重放时 F 按普通文件重放进 main，后续提交 B 修改 F 能正常重放，合并不再停在 B | 输入为 dev 提交 M（AGENTS.md 的 L1 改为 L1-M 制造三方冲突 + 新建 `skills/litenvi-refine/SKILL.md`）+ dev 文档提交 DOC 与 main 侧文档最终版（落 docsMerge 账，托管集合 = AGENTS.md）+ dev 提交 B（F 追加一行）+ dev 提交 X（R 的提交）；预期合并走完、main 上 F 存在且含 B 的行、AGENTS.md 保持文档合并版本、M 的重放证据行附 docsManaged | 开发轮新增（红灯——未修复时 F 被「.md 一律跳过」丢下，main 上没有 F，B 报「隔离合并冲突（冲突文件：skills/litenvi-refine/SKILL.md）」版本失败） | 见「运行命令」 |
| SC-02 跳过范围恰为条目文档与托管文件 | 本文件 `test_SC02_跳过范围恰为条目文档与托管文件` | 落实 EXPECT-01 跳过范围边界：同一提交同时含托管文件（AGENTS.md）、条目目录内非 `.md` 文件（coverage.json）、非条目 `.md`（skills/x/SKILL.md）时，前两类跳过（不进 main）、非条目 `.md` 重放进 main | 输入为 dev 提交 M（AGENTS.md 改 L1-M + 新建 `agent-team-board/data/requirements/REQ-20260901-001/coverage.json` + 新建 `skills/x/SKILL.md`）+ DOC / main 侧文档最终版（docsMerge 账）+ X；预期合并走完、main 上有 skills/x/SKILL.md、无 coverage.json、AGENTS.md 保持文档合并版本 | 开发轮新增（红灯——未修复时三类全跳过、M 记「已包含 via=docs-merge」，main 上没有 skills/x/SKILL.md） | 见「运行命令」 |
| SC-03 未托管根目录发布文档参与核对进main | 本文件 `test_SC03_未托管根目录发布文档参与核对进main` | 落实 EXPECT-02「需要开发轮核对的一点」的固定：未被托管的根目录发布文档（AGENTS.md，无 docsMerge 账 = 文档合并未做）在定向重放里从「静默跳过」变为「参与三方核对」——核对得上（main 未动该文件）就重放进 main，后续提交不再因 main 缺这段改动而冲突 | 输入为 dev 提交 E（纯条目文档）+ dev 提交 D（无主混合：条目文档 doc.md 改动制造冲突 + AGENTS.md 改动 + code.js 新建）+ dev 提交 X（R 的提交，改 AGENTS.md 依赖 D 的改动）；预期合并走完、main 上 AGENTS.md 为 D 与 X 的叠加内容、条目文档 doc.md 不落地 | 开发轮新增（红灯——未修复时 D 的 AGENTS.md 改动被「.md 一律跳过」丢下，X 报「隔离合并冲突（冲突文件：AGENTS.md）」版本失败） | 见「运行命令」 |
| SC-04 未托管根目录发布文档核对不上报真实冲突 | 本文件 `test_SC04_未托管根目录发布文档核对不上报真实冲突` | 落实 EXPECT-02「核对不上报真实冲突」口径固定（护栏）：无主提交的根目录发布文档改动与 main 三方核对不上时，不静默跳过继续重放，按既有真实冲突口径报「隔离合并冲突」——修复前后报错与落盘行为一致 | 输入在 SC-03 布局上让 main 侧独立推进 AGENTS.md（G-M，与 D 的 G-2 真实分叉）并把 code.js 推进为与 D 相同的内容（定向重放无代码可应用，empty 形态）；预期版本停失败待重试、报错含「隔离合并冲突」、不出现「缺少前置提交」、main 树保持 main 侧内容 | 开发轮新增（护栏，登记时即绿——修复前后该形态都按真实冲突报错落回既有口径；固定「核对不上不得静默丢」不回退） | 见「运行命令」 |
| SC-05 无主提交非条目md冲突按真实冲突处理 | 本文件 `test_SC05_无主提交非条目md冲突按真实冲突处理` | 落实 EXPECT-03：无主提交（已删除条目）的冲突文件含非条目 `.md`（skills/x/SKILL.md，非托管）时不再因「冲突都是 .md」进入定向重放跳过文档继续重放——该文件核对不上按真实冲突报错，提交记失败，改动不静默落盘 | 输入为 main 侧推进 `skills/x/SKILL.md`（S-M，与 D 的 S-2 三方分叉）+ dev 提交 D（无主混合：SKILL.md 改动 + code.js 改动）+ dev 提交 X（R 的提交，改 code.js 依赖 D）；预期版本停失败待重试、报错含「隔离合并冲突」与 skills/x/SKILL.md、main 上 SKILL.md 保持 main 侧内容、code.js 不含 D 与 X 的改动 | 开发轮新增（红灯——未修复时 D 被判「冲突都是 .md」定向重放跳过 SKILL.md、code.js 应用记成功，X 随后干净重放，合并走完但 SKILL.md 改动静默丢失） | 见「运行命令」 |
| SC-06 实际2.0.0形态新建技能文档进main且后续提交可重放 | 本文件 `test_SC06_实际2_0_0形态新建技能文档进main且后续提交可重放` | 落实 EXPECT-04 的自动化等价场景（真实结构缩小版）：文档合并提交把文档 G（skills/agent-team-board/SKILL.md）带进 main；提交 A 新建非条目文档 F（skills/litenvi-refine/SKILL.md）并修改 G；A 之后的提交 B 修改 F；版本计划选 A 与 B 且已完成文档合并——断言 A 重放后 main 上有 F、B 能正常重放（合并走完不停在 B，等价「预演不再停在 f7611d0c」） | 输入与 2.0.0 的 `af9e3d59` / `f7611d0c` 同构（文件路径用真实对应路径）；预期合并走完、main 上 skills/litenvi-refine/SKILL.md = F-2（A 建 + B 改）、skills/agent-team-board/SKILL.md 保持文档合并版本、A 的重放证据行附 docsManaged、lib.js 落 X 的改动 | 开发轮新增（红灯——未修复时 A 的 F 被丢下、B 报冲突版本失败） | 见「运行命令」 |

其余既有用例逐一核查、确认不受影响，依据如下：本单改动只收窄定向重放的文件跳过范围与无主提交分支的进入条件——「条目目录内文件跳过（不论扩展名）」与「托管文件跳过（skipExtra）」两条保留，BUG-20261209-005 定下的纯条目文档判定（`f_isPureItemDocCommit`，含「变更全部为 .md」口径）不动（它决定无主候选是否纳入，与重放跳过是两件事）；BUG-20261209-007 的托管短路、混合提交恢复 amend、冲突清单剔除托管文件路径不动；BUG-20261208-003 的已包含探测、BUG-20261209-002 的重放副本排除、BUG-20261209-006 的已发布条目纳入口径全部不动。`build-merge-included-bug-20261208-003.test.mjs`、`build-deps-req-20261208-003.test.mjs`、`build-merge-recover-bug-20261208-004.test.mjs`、`build-merge-swallow-bug-20261208-004.test.mjs`、`build-merge-replay-bug-20261209-002.test.mjs`、`build-merge-docpath-bug-20261209-005.test.mjs`、`build-merge-released-bug-20261209-006.test.mjs`、`build-merge-docsmanaged-bug-20261209-007.test.mjs` 与 `build-workflows*.test.mjs` 在修复后实际运行全部通过（逐文件运行结果见「红灯与执行事实」）。

唯一受影响的既有用例是 BUG-20261208-004 的 SC-08「已删除条目文档不带入且混合提交不阻断」（`scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs`）：它把子目录里的说明文档 `docs/note.md`（不在条目目录内）当作已删除条目的文档，与本单 EXPECT-01 / EXPECT-03 对同一形态预期相反。**用户已裁决（2026-12-09）保留本单规格不变**；SC-08 的修订安排在 BUG-20261208-004 自己的分析轮进行（该条目需人工退回已接受后才能进入分析队列，截至本单第二次分析时尚未退回），本单不修改 004 的任何文件与用例——其 SC-08 红灯保持至该条目修订，属预期（依据与论证见 design.md「开发轮核对与规格冲突」「用户裁决」两节）。

### 红灯与执行事实

- 真实执行 `node --test scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs`（6 条全跑，修复前）：pass 1 / fail 5，全部为 ERR_ASSERTION 断言失败（非环境错误、非加载失败），红灯点与本单缺陷一一对应——SC-01 / SC-06 红灯于合并未走完（`'failed' !== 'merged'`，实际报「隔离合并冲突（冲突文件：skills/litenvi-refine/SKILL.md）」，与 README 复现步骤同款）；SC-02 红灯于「main 应有非条目 .md 文件」（实际 `null !== 'S-1\n'`，skills/x/SKILL.md 被「.md 一律跳过」丢下）；SC-03 红灯于合并未走完（`'failed' !== 'merged'`，实际报「隔离合并冲突（冲突文件：AGENTS.md）」——D 的 AGENTS.md 改动被丢后 X 冲突）；SC-05 红灯于版本状态（`expected: 'failed' / actual: 'merged'`——修复前无主提交的非条目 .md 改动被静默跳过后记成功、合并走完）。SC-04 护栏登记时即绿（初次运行曾因用例自身装配错误——main 侧推进误落在 dev 分支——红过一次，修正构造后即绿，属测试修正非业务断言放宽）。
- 修复后同命令重跑：6 条全部转绿（pass 6 / fail 0，退出码 0）。
- lint：`npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0。
- 关联回归（litenvi 模式按本单范围运行）：`node --test` 九个依赖/合并相关测试文件共 60 条用例，pass 59 / fail 1——唯一失败是 BUG-20261208-004 的 SC-08「已删除条目文档不带入且混合提交不阻断」，定性为该用例钉住旧的过宽行为与本单 EXPECT-03 规格互斥（详见 design.md「开发轮核对与规格冲突」节），已按流程交回分析裁决，未修改该用例；其余 59 条（含 BUG-20261209-007 / 006 / 005 / 002、BUG-20261208-004 其他用例 / 003、REQ-20261208-003 的专属测试文件与 `build-workflows.test.mjs`）全部通过。未运行全量用例（项目已开启 litenvi，按本单范围收口）。
- 第二次分析轮复核（2026-12-09，工作区停放现场，修复在场）：本单 6 条用例 `node --test scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs` → pass 6 / fail 0，退出码 0；lint `npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告，退出码 0；BUG-20261208-004 的 SC-08 保持红灯（`node --test --test-name-pattern "已删除条目文档不带入且混合提交不阻断" scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs` → not ok 1 / fail 1）——SC-08 修订安排在该条目自己的分析轮（用户裁决保留本单规格，见 design.md「用户裁决」节），本单不改其用例，该红灯属预期。本轮只修订条目文档（design.md 裁决记录与本节说明），未新登记用例，6 条用例与 code-ref-js 引用块逐字未动。
- 复工收口轮复核（2026-12-09，用户裁决后重新派发，停放现场完整复用）：本单 6 条用例 `node --test scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs` → pass 6 / fail 0，退出码 0；lint `npm run lint` → 0 错误 0 警告，退出码 0；九文件关联回归（命令见「运行命令」）→ pass 60 / fail 0，退出码 0——上一轮预期红灯的 BUG-20261208-004 SC-08 已由该条目自己的分析轮修订（`docs/note.md` 移入条目目录 `agent-team-board/data/requirements/REQ-20260901-001/note.md`，单独运行 → pass 1 / fail 0），与本单修复兼容，规格互斥消除。本轮实现与 6 条用例、code-ref-js 引用块逐字未动，只更新条目文档（test-report.md 状态与执行事实、本节复工事实）。

### 运行命令

```bash
# 本单 6 条用例
node --test scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs
# 关联回归（同一合并循环上的既有用例）
node --test scripts/tests/ui/build/build-merge-included-bug-20261208-003.test.mjs scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs scripts/tests/ui/build/build-merge-replay-bug-20261209-002.test.mjs scripts/tests/ui/build/build-merge-docpath-bug-20261209-005.test.mjs scripts/tests/ui/build/build-merge-released-bug-20261209-006.test.mjs scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs scripts/tests/ui/build/build-workflows.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npm run lint
```

## 具体用例

### EXPECT-01 定向重放只跳过两类文档

前置条件：提交走定向重放。

- 只跳过：条目目录内的文件（`agent-team-board/data/{requirements,bugs}/<条目ID>/` 下，不论扩展名），以及文档合并托管的文件。
- 其他 `.md` 文件（技能文档、命令说明、子目录里的说明文档等）按普通文件重放，照常进 main。
- 本例中 `af9e3d59` 重放后，main 上有 `skills/litenvi-refine/SKILL.md`，`f7611d0c` 能正常重放。

分两条用例：SC-01 验主现场（混合提交新建非条目 `.md` 进 main、后续提交正常重放），SC-02 验跳过范围边界（同一提交三类文件并存时恰好前两类跳过）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs","method":"test_SC01_定向重放不再丢技能文档且后续提交正常重放"}
```

#### 正常流程

##### SC-01 定向重放不再丢技能文档且后续提交正常重放

- 准备数据：看板条目 P 与 R 均入选本版本；Git 为 main 基线（AGENTS.md = L0/L1/L2、lib.js = 基线）→ dev 提交 M（P 的混合提交：AGENTS.md 的 L1 改为 L1-M——与 main 文档最终版三方不同必冲突 + 新建 `skills/litenvi-refine/SKILL.md` = S-1）→ dev 提交 DOC（AGENTS.md 改 L1-DOC）→ main 侧真实提交文档最终版（L0/L1-DOC/L2，等同文档合并带入后的 main 树）→ dev 提交 B（P 的后续提交：SKILL.md 追加 S-2 行，复刻 `f7611d0c` 修改 main 上缺失文件的形态）→ dev 提交 X（R 的提交，改 lib.js）；版本计划 items = P(M, B) + R(X)，并落 docsMerge 账（commitHash=DOC、replayedHash=main 侧文档提交、replays=[{itemId:'docs', original:DOC, replayed:main 侧文档提交}]——托管集合 = AGENTS.md）。
- 入口操作：发布页 → 版本页签 → 「合并入 main」步 → 「挑选合并到 main」→ 确认。
- 预期：合并走完（merged，不再停在 B）；main 上 `skills/litenvi-refine/SKILL.md` 存在且为 M 建 + B 改的叠加内容（S-1 + S-2）——非条目 `.md` 按普通文件重放；main 上 AGENTS.md 保持文档合并版本（L1-DOC，托管跳过不改写）；M 的重放证据行存在（有真实重放提交）且附 docsManaged: true、无 via 标记；main 上 lib.js 落 X 的改动。
- 独立观测：读版本计划落盘数据（version.json）核对 merge.replays 与 merge.error；另用 Git 独立读 main 树核对三个文件内容。

#### 异常与护栏

##### SC-02 跳过范围恰为条目文档与托管文件

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs","method":"test_SC02_跳过范围恰为条目文档与托管文件"}
```

- 准备数据：看板条目 P 与 R 均入选；Git 为 main 基线（AGENTS.md = L0/L1/L2、lib.js = 基线）→ dev 提交 M（P 的混合提交：AGENTS.md 的 L1 改为 L1-M + 新建 `agent-team-board/data/requirements/REQ-20260901-001/coverage.json`（已删除条目目录内、非 `.md`）+ 新建 `skills/x/SKILL.md` = S-1）→ dev 提交 DOC → main 侧真实提交文档最终版 → dev 提交 X（R 的提交，改 lib.js）；版本落 docsMerge 账同 SC-01。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并走完（merged）；main 上有 `skills/x/SKILL.md`（S-1，非条目 `.md` 重放进 main——本单核心，未修复时红灯）；main 上没有 `agent-team-board/data/requirements/REQ-20260901-001/coverage.json`（条目目录内文件不论扩展名仍不落地）；main 上 AGENTS.md 保持文档合并版本（托管文件仍跳过）；M 的重放证据行有真实重放提交且附 docsManaged: true（不是 via='docs-merge' 的空留痕）。
- 独立观测：读版本计划落盘的 merge.replays；Git 独立读 main 树核对三个文件的存在性与内容。

### EXPECT-02 根目录发布文档的行为不变

前置条件：定向重放的提交改了根目录第一层的发布文档（`README.md`、`AGENTS.md` 等）。

- 已由文档合并托管的，跳过（BUG-20261209-007 已实现）。
- 没有被托管的，维持改动前的行为，本单不改变它。

规格落实说明：「已托管跳过」沿用 BUG-20261209-007 的 skipExtra 路径，本单不动（SC-01 / SC-02 的 AGENTS.md 保持文档合并版本同时覆盖该口径）；「未被托管的」按 design「需要开发轮核对的一点」的核对结论处理——它不应继承「`.md` 一律跳过」的丢文件缺陷（那正是本单要修的缺陷本身），而是与非条目 `.md` 同规则参与三方核对：核对得上就重放进 main（SC-03），核对不上报真实冲突（SC-04）。这一处与修复前「静默跳过丢改动」相比是更如实的有意变化，用 SC-03 / SC-04 固定下来，不引入根目录发布文档的任何新特殊处理。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs","method":"test_SC03_未托管根目录发布文档参与核对进main"}
```

#### 正常流程

##### SC-03 未托管根目录发布文档参与核对进main

- 准备数据：看板条目 R 入选（REQ-20260901-001 不在板，其提交视为已删除条目）；Git 为 main 基线（AGENTS.md = G-1、lib.js = 基线、`agent-team-board/data/requirements/REQ-20260901-001/doc.md` = W-1）→ dev 提交 E（纯条目文档，doc.md → W-1.5）→ dev 提交 D（无主混合提交，主题挂已删除条目号：doc.md → W-2 + AGENTS.md → G-2 + code.js 新建 = C-1；AGENTS.md 为未被托管的根目录发布文档，main 未动该文件 → 三方核对得上）→ dev 提交 X（R 的提交，AGENTS.md → G-3，依赖 D 的改动）；版本计划不含 docsMerge 字段（文档合并未做，AGENTS.md 未托管），items = R(X)。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并走完（merged）；X 冲突触发依赖查找把 D 纳入（D 含 code.js 非纯条目文档），D 定向重放时 doc.md 跳过（条目目录内文件仍不落地）、AGENTS.md 参与核对核对得上应用 G-2（本单核心，未修复时红灯：G-2 被静默丢下）→ X 重放成功落 G-3；main 上 AGENTS.md = G-2 + G-3 的叠加内容、doc.md 保持 main 原值 W-1、code.js = C-1；depsIncluded 恰含 D 一条。
- 独立观测：读版本计划落盘的 merge.depsIncluded 与 merge.replays；Git 独立读 main 树核对三个文件内容。

#### 异常与护栏

##### SC-04 未托管根目录发布文档核对不上报真实冲突

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs","method":"test_SC04_未托管根目录发布文档核对不上报真实冲突"}
```

- 准备数据：与 SC-03 同布局；差异：main 侧另起一笔把 AGENTS.md 独立推进为 G-M（与 D 的 G-2 真实分叉——三方核对不上），并把 code.js 独立推进为与 D 相同的内容 C-1（D 重放时代码部分 target === change 无可应用改动，定向重放无代码可应用）；版本计划不含 docsMerge 字段，items = R(X)。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试（护栏：修复前后一致——核对不上的根目录发布文档不得静默跳过后记成功，按既有真实冲突口径报错）；报错含「隔离合并冲突」，不出现「缺少前置提交」与加入计划引导；main 树保持 main 侧内容：AGENTS.md = G-M、doc.md = W-1、code.js = main 侧内容（D 的改动全部不落盘）；条目 R 不记已合并。
- 独立观测：读版本计划落盘的 merge.error 原文逐项核对；Git 独立读 main 树核对文件内容。

### EXPECT-03 非条目文档的 Markdown 冲突按真实冲突处理

前置条件：无主提交（已删除条目 / 无单号）走定向重放，它的冲突文件里有非条目文档的 `.md`，且不是托管文件。

- 不再因为“冲突都是 .md”就跳过文档继续重放。
- 该文件参与三方核对：核对得上就重放，核对不上报真实冲突。

「核对得上就重放」由 SC-03 的同构形态覆盖（未托管的根目录发布文档核对得上 → 重放进 main）；本组 SC-05 验「核对不上报真实冲突」：冲突文件清单里有非条目 `.md` 时无主分支不再进入定向重放（进入条件收紧为冲突文件全是条目目录内文件），提交按真实冲突记失败——修复前它会被「冲突都是 .md → 定向重放 → 非条目 `.md` 跳过」静默丢弃改动并记成功。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs","method":"test_SC05_无主提交非条目md冲突按真实冲突处理"}
```

#### 异常与护栏

##### SC-05 无主提交非条目md冲突按真实冲突处理

- 准备数据：看板条目 R 入选（REQ-20260901-001 不在板）；Git 为 main 基线（`skills/x/SKILL.md` = S-1、code.js = C-1）→ main 侧另起一笔把 `skills/x/SKILL.md` 独立推进为 S-M（与 dev 分叉）→ dev 提交 D（无主混合提交，主题挂已删除条目号：`skills/x/SKILL.md` → S-2 + code.js → C-2；SKILL.md 为非条目 `.md` 且非托管，与 main 三方核对不上）→ dev 提交 X（R 的提交，code.js → C-3，依赖 D 的改动）；版本计划不含 docsMerge 字段，items = R(X)。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本停在失败待重试（本单核心，未修复时红灯：D 会被「冲突都是 .md」定向重放跳过 SKILL.md、只应用 code.js 记成功，X 随后干净重放，合并走完而 SKILL.md 改动静默丢失）；报错含「隔离合并冲突」与冲突文件 `skills/x/SKILL.md`；main 上 `skills/x/SKILL.md` 保持 main 侧内容 S-M（D 的 S-2 不落盘）、code.js 保持 C-1（D 与 X 的改动都不落盘）；条目 R 不记已合并；重放证据不含 D 的成功行。
- 独立观测：读版本计划落盘的 merge.error 与 merge.replays；Git 独立读 main 树核对两个文件内容。

### EXPECT-04 用 2.0.0 的实际数据预演

前置条件：修复在 dev 上，BUG-20261209-006、007 的修复也在。

- 预演不再停在 `f7611d0c`。
- 预演后 main 上有上表里“不存在”的那 9 类文件（或至少有 `skills/litenvi-refine/` 下的 5 个）。
- 之后停在别处如实记录。

自动化等价用例说明：EXPECT-04 的真实数据预演按本单收口流程在系统临时目录的共享克隆仓库上执行（结果记入 test-report.md 与本组说明）；SC-06 在内存 Git 里按真实结构搭缩小场景作为自动化用例——文档合并提交把文档 G（`skills/agent-team-board/SKILL.md`）带进 main；提交 A 新建非条目文档的 Markdown 文件 F（`skills/litenvi-refine/SKILL.md`）并修改 G；A 之后的提交 B 修改 F；版本计划选了 A 和 B 且已完成文档合并（docsMerge 落账）。断言 A 重放后 main 上有 F、B 能正常重放（合并走完不停在 B，等价「预演不再停在 `f7611d0c`」）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs","method":"test_SC06_实际2_0_0形态新建技能文档进main且后续提交可重放"}
```

#### 正常流程

##### SC-06 实际2.0.0形态新建技能文档进main且后续提交可重放

- 准备数据：看板条目 P 与 R 均入选；Git 为 main 基线（lib.js = 基线）→ dev 提交 A（P 的混合提交，复刻 `af9e3d59`：新建 `skills/litenvi-refine/SKILL.md` = F-1 + 修改 `skills/agent-team-board/SKILL.md` = G-A）→ dev 提交 DOC（技能文档最终版：`skills/agent-team-board/SKILL.md` → G-DOC）→ main 侧真实提交（G-DOC，等同文档合并带入后的 main 树）→ dev 提交 B（P 的后续提交，复刻 `f7611d0c`：`skills/litenvi-refine/SKILL.md` → F-2）→ dev 提交 X（R 的提交，改 lib.js）；版本计划 items = P(A, B) + R(X)，落 docsMerge 账（commitHash=DOC、replayedHash=main 侧提交、replays=[{itemId:'docs', original:DOC, replayed:main 侧提交}]——托管集合 = `skills/agent-team-board/SKILL.md`）。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：合并走完（merged，不再停在 B）；main 上有 `skills/litenvi-refine/SKILL.md`（F-2 = A 建 + B 改的叠加内容，等价「`skills/litenvi-refine/` 下的文件进 main」）；main 上 `skills/agent-team-board/SKILL.md` 保持文档合并版本 G-DOC（托管跳过）；A 的重放证据行附 docsManaged: true；main 上 lib.js 落 X 的改动。
- 独立观测：读版本计划落盘数据核对 merge.replays 与 merge.error；Git 独立读 main 树核对三个文件内容。

### 预演结果（EXPECT-04 真实数据）

预演结果（2026-12-09，临时共享克隆，用后已删除，真实仓库 main 前后一致 `4703ab59…`）：入参照 server.mjs 合并接口组装——待合并条目 200（版本计划总 219）、误标提交 29、跨计划重放证据 453 行、占用映射已发布 437、托管集合 18 路径（12 个根目录发布文档 + 6 个技能文档）。**不再停在 `f7611d0c`（EXPECT-04 达成）**：重放证据 332 行（真重放 323 + 混合提交文档跳过 docsManaged 7 + 纯托管短路 docs-merge 2，基线真重放 305），54 个条目完成（与基线一致），纳入 46 个被依赖提交（基线 45，含已发布条目 `7fa6ea02` 的 released-item 纳入）。`skills/litenvi-refine/` 下 5 个 Markdown 全部进 main（SKILL.md、references/node.md、references/test-entry.md、references/swift.md、references/plain-language.md——README 影响范围表所列「不存在」的文件全部落地），`.codex/skills/atb-test-writing/SKILL.md`、`.trae/skills/atb-test-writing/SKILL.md`、`.zcode/plans/` 下计划文件与 `commands/dev.md` 的修改同样进 main。

之后停在 REQ-20261031-001 的提交 `01b80137`（2026-11-01「doc: 引入 ESLint 承载边界守卫：blackbox 页面黑盒禁令与 f_/pkg_ 方法隔离访问规则」），报「隔离合并冲突（提交 01b801378d9c…；冲突文件：agent-team-board/data/requirements/REQ-20261031-001/README.md、design.md、test-cases.md）」，其后 145 个所选提交记「前序提交失败，未执行」。**定性为真实冲突，不是本单同类问题**：main 上这批条目文档已有内容（最后修改提交 `266a802e`，同为 REQ-20261031-001 的 doc 提交、是 main 祖先），`01b80137` 不是它的祖先、二者对同一批条目文档的内容真实分叉；`01b80137` 的改动不在 main 上（逐行「已包含」探测判不了——同一批行后来被 `266a802e` 改写），条目目录内文件也不属文档合并托管范围。形态与 BUG-20261208-003 / 20261209-007「改动内容先于所选提交被带入 main」同类，但落在**条目文档**上（那两单只覆盖根目录发布文档与技能文档的托管/已包含口径）——属于候选的下一个问题，如实报告，不在本单范围扩大。预演脚本、原始输出与完整结果在收口前的执行记录中（临时目录用后已删除，过程数据见 test-report.md）。
