# BUG-20261208-004 用例清单

本单修复「隔离合并失败被吞掉」：依赖提交重放失败后，失败没有记到被依赖条目头上，条目被误标为已合并，缺的提交永远不会补上；同时无主依赖链没有按原始顺序完整纳入，报错文案还有条目号显示成 undefined、把误标说成未入选两处误导。本文先给出用例统计与影响说明，再按预期行为（EXPECT-01 ~ EXPECT-07）分组列出每条用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：8 条真实行为用例（黑盒：从发布页真实入口驱动完整合并流程，核对版本计划落盘数据与 main 分支树这两处独立事实），全部为本轮新登记，登记时全部红灯。
- **用例分组**：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03；EXPECT-04 → SC-04；EXPECT-05 → SC-05；EXPECT-06 → SC-06；EXPECT-07 → SC-07、SC-08。每条规格至少 1 条专用用例。
- **测试文件与方法**：
  - `scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs`：`test_SC01_依赖提交失败记入条目失败行`、`test_SC02_中止后未处理提交补失败行`、`test_SC03_报错条目号显示真实编号`、`test_SC04_误标提交重放失败点名误标与依赖条目`。
  - `scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs`：`test_SC05_误标提交重试重新入队重放`、`test_SC06_改名链全量按序纳入`、`test_SC07_无主代码提交全量按序纳入`、`test_SC08_已删除条目文档不带入且混合提交不阻断`。
- **环境与边界**：litenvi-node lite 链（内存 fs + 内存 Git，项目已声明 litenvi-node 0.1.0 依赖）；Git 历史在用例 setup 内真实构造，冲突由「main 缺前置内容 / main 侧分叉」真实产生，不 Mock 业务函数、不预置业务结果；环境边界（文件系统、Git、浏览器）全部经 lite 门面控制并在用例间复位。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 ~ SC-08（本单新增 8 条） | 上列两个新测试文件 | 落实 EXPECT-01 ~ EXPECT-07 全部新行为 | 失败语义（失败行、误标判定、报错文案）与纳入范围（全量按序纳入、文档不带入） | 新增：现有实现把无失败行的条目误标为已合并、报错条目号显示 undefined、按「已合并」跳过误标条目、只按冲突文件路径纳入，均与本单期望行为相悖 | 见下方「运行命令」 |
| SC-DEPS-04（REQ-20261208-003） | `scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs` 的 `test_SC_DEPS_04_无主祖先随全量纳入按序进入main` | 原 SPEC-04「不被依赖的未选祖先不纳入」被本单 EXPECT-07「无主代码提交全量按序纳入」废止（2026-12-08 用户确认全量按序纳入方案，2026-12-09 续跑答复 q1 再次确认） | 路径无关的无单号祖先 Y 从「不纳入、不进 main、不进留账」改为「按 dev 原始顺序纳入、落进 main、进留账与区块」；main 增量从 X + A 两条改为 X + Y + A 三条 | 修订：改写该用例断言为新口径（Y 进 main、depsIncluded 按序含 X 与 Y、区块两行），用例名与说明同步改写并注明修订依据；2026-12-09 复审轮查明上一轮唯一红灯是用例自身交互缺陷（末条 UI 断言未展开默认收起的 bld-iso-auto 区块就用 innerText 断言行内容，折叠 details 的 innerText 只含 summary，恒红），已在该断言前补「先点 summary 展开」步骤（对齐 SC-DEPS-03 写法，断言口径未改），修复已在工作区、执行转绿 | `node --test --test-name-pattern "^SC-DEPS-04 .*" scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs` |
| SC-08（本单，2026-12-09 第二次分析轮修订测试数据） | `scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs` 的 `test_SC08_已删除条目文档不带入且混合提交不阻断` | EXPECT-07「已删除条目的条目文档不带入 main、混合提交的文档冲突不阻断代码重放」的口径被后续条目收窄：BUG-20261209-005 落定「条目文档按路径判定（条目目录 `agent-team-board/data/{requirements,bugs}/<条目ID>/` 内才算，不看扩展名）」，BUG-20261209-008 确认规格进一步规定条目目录外的 `.md`（技能文档、子目录说明等）按普通文件重放、无主提交里非条目 Markdown 的冲突按真实冲突处理——两条规格与 SC-08 原数据互斥，只能留一个（2026-12-09 用户决定保留 BUG-20261209-008 规格、修订 SC-08 数据） | 输入里代表「已删除条目文档」的示例文件 `docs/note.md` 不在条目目录内，照原数据它不属于条目文档，无法再代表「已删除条目的文档不带入」这一行为；断言意图不受影响 | 修订：示例文件从条目目录外的 `docs/note.md` 换到已删除条目 REQ-20260901-001 的条目目录内（`agent-team-board/data/requirements/REQ-20260901-001/note.md`），断言与用例名未动、不放宽；引用块原文未变，按「领取时已有引用块」口径不要求红灯 | `node --test --test-name-pattern "^SC-05 .*|^SC-06 .*|^SC-07 .*|^SC-08 .*" scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs`（修订后 4 条全绿，见「红灯与执行事实」） |

其余既有用例逐一核查、确认不受影响，依据如下：

- `build-deps-req-20261208-003.test.mjs` 其余 6 条（SC-DEPS-01/02/03/05/06/07）：夹具里除被依赖提交外没有其他无主祖先，全量按序纳入不改变它们的纳入集合；SC-DEPS-06 的点名诊断断言全是「包含」判断（短 hash、主题、条目号），本单把报错里的「undefined」换成真实条目号不会破坏这些断言，反而由本单 SC-03 单独收紧验证。重试幂等（SC-DEPS-05）与执行隔离（SC-DEPS-07）的成功路径行为本单不改变。
- `build-merge-included-bug-20261208-003.test.mjs` 3 条与 `build-merge-snapshot.test.mjs`：夹具里 dev 侧提交全部是版本所选提交，没有未选无主祖先；「已包含」探测与重放计数口径本单不变。
- `build-workflows.test.mjs` 相关用例：SC-BUILD-FLOW-16 等只做只读范围分析（不执行合并），「自动纳入」字样出现在版本创建的整组关联场景（与合并无关），均不受影响。

### 红灯与执行事实（分析轮登记红灯，复审轮转绿）

- 分析轮（修复完成前）：SC-01 ~ SC-08 全部红灯（ERR_ASSERTION 断言失败，非环境错误），红灯点与本单缺陷一一对应：SC-01/SC-02/SC-04 版本被误判 merged；SC-03 报错出现「其条目 undefined 仍在看板」；SC-05 误标提交被跳过、main 无补入内容；SC-06/SC-07 纳入清单漏掉路径无关的无主祖先；SC-08 已删除条目的文档被带进 main。
- 分析轮修订后的 SC-DEPS-04 同为红灯（原口径断言已按新规格改写，等待同一修复转绿）。
- 2026-12-09 复审轮：开发实现已全部完成并以停放现场保留在工作区；上一轮唯一红灯查明是用例自身交互缺陷——SC-DEPS-04 末条 UI 断言未展开默认收起的 bld-iso-auto 折叠区块就用 innerText 断言行内容（折叠 details 的 innerText 只含 summary 一行，恒红），数据分析断言本身全部通过。复审在该断言前补「先点 summary 展开」步骤（对齐 SC-DEPS-03 写法，断言口径未改）后转绿；随后真实执行：本单 SC-01 ~ SC-08 共 8 条、SC-DEPS-01 ~ 07 共 7 条、`build-merge-included-bug-20261208-003` 与 `build-merge-snapshot` 共 10 条，全部绿灯；五个测试文件 lint（`--max-warnings 0`）0 错误 0 警告。本轮无新登记红灯用例（修复已存在，修订用例后全绿）。
- 2026-12-09 第二次分析轮（SC-08 数据修订）：起因是 SC-08 原示例 `docs/note.md` 与后来确认的规格互斥——BUG-20261209-005 落定条目文档按路径判定（条目目录内才算），BUG-20261209-008 确认条目目录外的 `.md` 按普通文件重放、其冲突按真实冲突处理，两者只能留一个；用户决定保留 BUG-20261209-008 规格，把 SC-08 示例文件换到已删除条目 REQ-20260901-001 的条目目录内（详见 design.md「SC-08 用例数据修订」节）。断言意图与用例名未变、引用块原文未变（按「领取时已有引用块」口径不要求红灯），本轮无新登记红灯用例。修订后实跑 `node --test --test-name-pattern "^SC-05 .*|^SC-06 .*|^SC-07 .*|^SC-08 .*" scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs`：SC-05 ~ SC-08 共 4 条全绿（退出码 0，BUG-20261209-008 的修复虽未在 dev，但修订后的示例文件在条目目录内、现有实现就会跳过，预期为绿与实测一致）；该文件 lint（`node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs`）0 错误 0 警告（退出码 0）。同文件 SC-05 / SC-06 / SC-07 不受本次修订影响（夹具与断言未动，随同实测通过）。
- 未覆盖范围（如实说明）：发布页失败状态条与条目行徽标的渲染细节（CSS 类、role=alert）未在本单逐条断言——失败呈现由版本落盘数据（merge.error / 条目 mergeError / mergedAt）驱动，本单断言到数据层即等价锁定展示内容；渲染组件复用既有测试已覆盖的 `bld-iso-note` / `st-fail` 路径，另附 `ui-demo.html` 交互演示（见 README 界面展示节）。EXPECT-07 的「纳入无预览确认」由 SC-07 的入口操作隐含验证（确认合并后直接执行、无预览步骤），未单独设断言。

### 运行命令

```bash
# 本单 8 条用例（两个文件；复审轮与 2026-12-09 SC-08 数据修订轮实测全绿）
node --test --test-name-pattern "^SC-01 .*|^SC-02 .*|^SC-03 .*|^SC-04 .*" scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs
node --test --test-name-pattern "^SC-05 .*|^SC-06 .*|^SC-07 .*|^SC-08 .*" scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs
# 受影响既有用例（复审轮补展开步骤后实测全绿）
node --test --test-name-pattern "^SC-DEPS-04 .*" scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs scripts/tests/ui/build/build-merge-included-bug-20261208-003.test.mjs scripts/tests/ui/build/build-merge-snapshot.test.mjs
```

## 具体用例

### EXPECT-01 依赖提交重放失败时，被依赖的所选提交必须记为失败：该条目要有指明依赖提交失败的失败行、不得标为已合并，版本显示合并失败及原因。

复现本单缺陷的核心场景：条目 A 有两个提交，前一个已干净重放、后一个的依赖提交 D 重放冲突失败。修复前失败被丢掉，A 因已有成功行被误标为已合并、版本误判全部成功；修复后失败必须落到 A 名下。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs","method":"test_SC01_依赖提交失败记入条目失败行"}
```

#### 正常流程

##### SC-01 依赖提交失败记入条目失败行

- 准备数据：看板已完成条目 A；Git 历史为 main 基线（lib.js）→ dev 上 P1（加新文件，可干净重放）→ 无单号依赖提交 D（改 lib.js）→ P2（依赖 D 内容改 lib.js）；再把 main 侧独立改 lib.js 制造分叉，使 D 重放必冲突。版本只关联 A 的 P1 + P2。
- 入口操作：发布页 → 版本页签 → 「合并入 main」步 → 「挑选合并到 main」→ 确认。
- 预期：版本停在失败待重试；A 不写 mergedAt；A 的失败行指明依赖提交失败（含 D 的 8 位短 hash 与「依赖」字样）；版本失败原因含条目号（供发布页警示条展示）。
- 独立观测：读版本计划落盘数据（version.json）核对失败行与 mergedAt；另用 Git 独立核对 main 树——P1 已重放进 main、lib.js 保持 main 侧内容（D 与 P2 未进）。

### EXPECT-02 合并循环中止后，队列里尚未处理的所选提交逐个补失败行（原因写明「前序提交失败，未执行」），只有全部提交都有成功结果的条目才标为已合并。

对应缺陷里「后面的提交没有任何结果行、条目被误标」的第二个成因：中止点之后的提交既不能算成功、也不能没有交代。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs","method":"test_SC02_中止后未处理提交补失败行"}
```

#### 正常流程

##### SC-02 中止后未处理提交补失败行

- 准备数据：条目 B 有三个提交（P0 在中止点前、P3/P4 在中止点后，都改独立新文件），条目 A 的 P2 依赖失败导致循环中止（Git 构造同 SC-01）。版本关联 A 与 B。
- 入口操作：同 SC-01 的页面合并入口。
- 预期：版本失败；B 不写 mergedAt；B 有失败行且写明「前序提交失败，未执行」。
- 独立观测：Git 核对 main 树——中止点前的 P0 已进 main，P3/P4 未进。

### EXPECT-03 冲突与依赖报错里的条目号显示真实编号（取提交归属解析结果），不出现「undefined」。

对应 2026-12-08 报错里「其条目 undefined」的文案缺陷：候选对象缺条目号字段，模板取值落空。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs","method":"test_SC03_报错条目号显示真实编号"}
```

#### 正常流程

##### SC-03 报错条目号显示真实编号

- 准备数据：看板两个已完成条目——W 在板但未入选、A 入版本；Git 上 W 的提交改 lib.js（提交主题含 W 的条目号），A 的提交依赖 W 内容；main 侧分叉使 A 重放必冲突并点名 W。
- 入口操作：同页面合并入口。
- 预期：版本失败；报错在「其条目 <编号> 仍在看板」槽位显示 W 的真实条目号；整段报错不出现「undefined」；同时点名缺失前置短 hash 与被依赖的所选提交短 hash。
- 独立观测：读版本计划落盘的 merge.error 原文逐字核对。

### EXPECT-04 历史误标（已标为已合并但提交不在 main）的计划内提交在开始合并或重试时重新入队自动重放；重放失败时报错写明该提交此前被误标、本次重放失败原因及被依赖的条目，不提示「未入选本版本」；重放成功或确认已在 main 上则不再出现该提示。

2026-12-09 续跑人工答复 q2 确认的口径：误标提示保留在「自动重放失败」场景，与 EXPECT-01 的报错要求同口径。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-swallow-bug-20261208-004.test.mjs","method":"test_SC04_误标提交重放失败点名误标与依赖条目"}
```

#### 正常流程

##### SC-04 误标提交重放失败点名误标与依赖条目

- 准备数据：复刻 2026-12-08 误标现场——条目 A 已写 mergedAt 但其提交 Pa 从未进入 main（种子数据直接写入版本记录）；Git 上 Pa 依赖看板在板未入选条目 W 的改动，main 侧分叉使重放必失败。
- 入口操作：发布页 → 「重试挑选合并」→ 确认。
- 预期：A 被重新入队自动重放并失败；版本停在失败；报错写明「此前被误标」、含 Pa 短 hash、A 的条目号与重放失败指向的前置条目 W；A 的 mergedAt 复位，不再挡住后续重试。
- 独立观测：读版本计划落盘数据核对 status、merge.error 原文与条目 mergedAt。

### EXPECT-05 条目标为已合并但其提交既不是 main 祖先也无重放记录时，重试合并把这些提交重新入队重放，不因「已合并」标记被跳过，main 上能查到补入的内容。

误标数据必须能恢复：重试不再看「已合并」标记的脸色，只看提交是否真的在 main 上。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs","method":"test_SC05_误标提交重试重新入队重放"}
```

#### 正常流程

##### SC-05 误标提交重试重新入队重放

- 准备数据：条目 A 已写 mergedAt（种子），其提交在 dev 上新增 recovered.txt（main 缺该文件、重放无冲突）。
- 入口操作：发布页 → 「重试挑选合并」→ 确认。
- 预期：提交被重新入队并重放成功；main 上查得到 recovered.txt 的内容；版本转已合并、无残留误标提示；重放证据（merge.replays）记录该提交且 itemId 为条目号。
- 独立观测：Git 独立读 main 树核对补入内容；读版本计划核对 replays 落账。

### EXPECT-06 改名/删除型冲突经全量按序纳入后可正常合入：无主祖先提交（含改名前旧路径的创建提交）按 dev 原始顺序纳入并先于依赖提交重放，不再按冲突路径逐级发现。

2026-12-09 续跑人工答复 q1 确认的改写口径：不再单独要求「按冲突路径逐级发现旧路径祖先」，改名场景由全量按序纳入覆盖验证。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs","method":"test_SC06_改名链全量按序纳入"}
```

#### 正常流程

##### SC-06 改名链全量按序纳入

- 准备数据：对应真实缺陷中 f9a86ba4 的改名形态——dev 上 E1 创建 src/old.txt → D 在同一提交里删旧增新（改名迁移为 src/new.txt）→ 条目 A 的提交 P 依赖 D 内容改 src/new.txt；main 缺整条链。
- 入口操作：同页面合并入口。
- 预期：合并成功；纳入留账（merge.depsIncluded）按 dev 原始顺序完整包含 E1 与 D（修复前只按冲突文件路径找到 D、E1 漏纳）；重放证据顺序为 E1 → D → P；main 树旧路径不残留、新路径为 P 的最终内容。
- 独立观测：读版本计划核对 depsIncluded 与 replays 的顺序断言；Git 读 main 树核对两个路径。

### EXPECT-07 无主依赖补齐走全量按序纳入：无主代码提交全部按 dev 原始顺序纳入重放；归属现存条目但未入选的提交不纳入、需要时停下点名报错；未入选条目和已删除条目的条目文档不带入 main；「条目文档 + 代码」混合提交的冲突只落在已删除条目文档上时不阻断代码重放；纳入无预览确认、清单留在版本计划里可查。

全量按序纳入的两条边界：路径无关的无主代码提交也要纳入（SC-07）；已删除条目的文档不带入、混合提交的文档冲突不阻断代码（SC-08）。「归属现存条目但未入选时停下点名报错」由 SC-03 覆盖验证（同一点名诊断路径）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs","method":"test_SC07_无主代码提交全量按序纳入"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/build-merge-recover-bug-20261208-004.test.mjs","method":"test_SC08_已删除条目文档不带入且混合提交不阻断"}
```

#### 正常流程

##### SC-07 无主代码提交全量按序纳入

- 准备数据：dev 上 E1（已删除条目 REQ-20260901-001，改 lib.js）→ E2（无单号，新增路径无关的 other.js）→ 条目 A 的提交 P 依赖 E1 改 lib.js。
- 入口操作：同页面合并入口。
- 预期：合并成功；depsIncluded 按 dev 原始顺序恰好为 [E1, E2]（修复前 E2 因与冲突文件路径无关被漏纳）；main 的 lib.js 为叠加内容、E2 的 other.js 同样落进 main。
- 独立观测：读版本计划核对 depsIncluded 顺序；Git 读 main 树核对两个文件。

##### SC-08 已删除条目文档不带入且混合提交不阻断

- 准备数据：dev 上 E_doc 创建已删除条目 REQ-20260901-001 条目目录内的文档 `agent-team-board/data/requirements/REQ-20260901-001/note.md`（条目文档按路径判定、不看扩展名——BUG-20261209-005 落定、BUG-20261209-008 保留的口径；原示例 `docs/note.md` 在条目目录外、不属于条目文档，2026-12-09 经用户确认按此修订）→ M 混合提交（改 lib.js + 改同一文档，主题同属已删除条目）→ 条目 A 的提交 P 依赖 M 改 lib.js。
- 入口操作：同页面合并入口。
- 预期：合并成功（M 的冲突只落在条目目录内的文档上，不阻断）；main 上没有该条目目录文档（已删除条目的文档不带入）；depsIncluded 不含纯文档提交 E_doc、含混合提交 M；lib.js 为完整叠加内容。
- 独立观测：Git 读 main 树核对文档文件缺失与代码内容；读版本计划核对 depsIncluded。
