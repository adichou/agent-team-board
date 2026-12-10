# BUG-20261209-010 用例清单

本单处理测试性能问题：`build-docs-prompt.test.mjs` 的用例「不同语言顺序的总结和校对提示覆盖页面与 Agent」因 414 个页面动作（其中逐文件审核做了两遍、185 次点击占 10.8 秒）单独运行近 15 秒。本文登记一条耗时门禁用例把它锁进 EXPECT-02 的 5 秒验收口径，并守住 EXPECT-01 的覆盖回归面。本文先给出用例统计，再按预期行为（EXPECT-01 ~ EXPECT-03）分组列出用例的准备数据、入口操作与预期结果。

## 用例统计

- **总数**：1 条真实行为用例（黑盒：在世界内经虚拟 node 命令集单独运行目标用例的独立 Worker 真实执行，读取真实 TAP 的逐用例通过状态与 duration_ms，不 Mock 业务函数、不预置业务结果），分析轮登记时红灯。
- **用例分组**：EXPECT-01 → SC-01；EXPECT-02 → SC-02（两条说明对应同一条门禁用例的两个断言面，统计只计 1 条）；EXPECT-03 无专用用例（豁免，理由见该条目）。
- **测试文件与方法**：`scripts/tests/ui/build/build-docs-prompt.test.mjs`：`test_SC_BUILD_DOC_PROMPT_11_慢用例单独运行5秒内且保持通过`（用例名「SC-BUILD-DOC-PROMPT-11 慢用例单独运行 5 秒内且保持通过」）。
- **环境与边界**：litenvi-node lite 链（项目已声明 litenvi-node 依赖，开发态 `file:../litenvi-node` 本地链接，未新增依赖）；外层经 `i_openDocuments` 世界装配（真实页面 + 内存后端 + 虚拟子进程门面）；内层 `spawn('node', ['--test', '--test-name-pattern=不同语言顺序', <本文件>])` 由虚拟 node 命令集在独立 Worker 用原生 node:test 真实执行——目标用例自己装配自己的世界（真实浏览器、真实前后端），TAP 与耗时是真实运行产物。45 秒看门狗（SIGKILL）防挂死；剥离 `NODE_TEST_CONTEXT` 保证内层是干净的独立运行，等价于 README 复现步骤的命令行单独运行。
- **文件分区与入口**：本文件属 `ui/` 分区——启动命令 `atb serve`（`uiTest.startup`，入口文件 scripts/atb.mjs ∈ package.json `bin` 声明），首页 `http://127.0.0.1:{port}/`（端口动态分配）；门禁用例的 helper 链：`i_openDocuments`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBuild` → `i_openBoard`（scripts/tests/lib/lite-board.mjs，世界装配内 spawn `atb serve` 并导航首页）→ `liteChildProcess.spawn`（litenvi-node/lite-child_process.mjs）；被单独运行的目标用例同属 ui 分区，世界装配自含。

### 用例影响（本轮变更及依据）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01/SC-02 慢用例单独运行 5 秒内且保持通过 | 本文件 `test_SC_BUILD_DOC_PROMPT_11_慢用例单独运行5秒内且保持通过` | 落实 EXPECT-01/02：优化后目标用例保持通过（覆盖回归面）且单独运行 < 5000ms | 输入为 `--test-name-pattern="不同语言顺序"` 的单独运行；预期内层 ok、`duration_ms < 5000`；登记时实测 15080~15535ms 故为红灯，修复后转绿（见「修订后的执行事实」） | 新增（红灯门禁）；对应 README 复现步骤的验收口径 | 见「运行命令」 |
| 「不同语言顺序的总结和校对提示覆盖页面与 Agent」（本文件既有已确认用例，修订登记） | 本文件 `test_不同语言顺序的总结和校对提示覆盖页面与_Agent` | 行为断言面不变（EXPECT-01）；EXPECT-02/03 落实为本用例的操作路径重排：耗时 < 5000ms 且不删组合、不削弱断言 | 输入不变（同 5 组语言顺序 + 自定义文档）；`cases` 组合清单与 `check()` 断言集逐字保留（分析续轮对照 HEAD 逐字节比对确认零删改）；变化只在动作路径——由「每组各走一遍页面 + Agent」改为「五组全部走不经过页面的 Agent 命令路径，仅代表组 en,ja,cn 额外走页面链路与 Agent 对照」，逐文件点击「通过审核」改用装配层既有能力预置已审核记录（`i_openDocuments` version 覆写，hash 按种子正文 sha256 计算；播种输入，不是预置被测结果） | 修订（第 1 次交回分析登记）：EXPECT-03 明确授权减少动作且具体办法由分析阶段决定（design.md「方案」），开发轮按方案实施；门禁用例 SC-BUILD-DOC-PROMPT-11 的名称、文件与断言未变，上方两条 code-ref-js 登记逐字沿用，本轮不新增登记引用 | 见「运行命令」 |

其余既有用例逐一核查、确认不受影响，依据如下：本单分析轮只新增门禁用例与文件头两行导入（`node:url`、`litenvi-node/lite-child_process.mjs`），未改动既有 15 条用例的任何断言、输入或装配；「不同语言顺序」用例本体的重排在开发轮按 design.md 方案实施，其提示词契约断言集是 EXPECT-01 明令保留的对象。已整文件实跑验证：15 条既有用例全部通过，仅新门禁红灯，stderr 为空。其余 build 提示词相关用例（`build-docs.test.mjs` 等）不依赖该用例的耗时或内部结构，不受影响。

**修订登记（第 1 次交回分析，2026-12-10）**：开发轮上报被已确认用例保护检查拦下——「不同语言顺序的总结和校对提示覆盖页面与 Agent」的操作路径部分相对认领基线有变动，按规则交回分析登记修订，本轮即完成该登记。修订依据：EXPECT-03 明确授权「减少动作的具体办法（例如页面路径只走有代表性的组合、其余组合走不经过页面的 Agent 路径，或把逐个点击合并）由分析阶段决定」，具体办法已在 design.md「方案」定案，开发轮照案实施，本轮只做核对与登记，不再改用例正文。核对结论：`cases` 五组组合清单与 `check()` 断言集对照 HEAD（91e22456）逐字节一致，EXPECT-01 覆盖不减（五组断言逐组保留、代表组两入口对照仍在）、EXPECT-03 不靠削弱换速度（速度来自动作收敛，不来自删断言）；页面侧单语言行为仍由既有用例 SC-BUILD-DOC-PROMPT-08（仅 cn）覆盖，与本用例的 Agent 单语言断言互补。

### 红灯与执行事实

- 真实执行 `node --test --test-name-pattern "SC-BUILD-DOC-PROMPT-11" scripts/tests/ui/build/build-docs-prompt.test.mjs`（三次）：均 1 条红灯，均为 `ERR_ASSERTION`（`failureType: 'testCodeFailure'`，非环境错误、非加载失败、非超时取消），红灯点为「预期 2」的耗时断言——内层目标用例自身 `# pass 1 / # fail 0`（覆盖未破坏），三次实测 `duration_ms` 分别 15079.8 / 15177.3 / 15535.2 毫秒，均超 5000 毫秒阈值，断言消息带实际值与内层 TAP 头部。这正是本单要修的行为：用例通过但慢。
- 基线对照：同一 Worker 机制单独运行「不同语言顺序」用例 15079.8 毫秒，与 README 登记口径（单独运行约 14.7 秒）一致，说明门禁的测量等价于复现步骤的真实单独运行。
- lint：`npx eslint --max-warnings 0 scripts/tests/ui/build/build-docs-prompt.test.mjs` → 0 错误 0 警告。
- 整文件回归：`node --test scripts/tests/ui/build/build-docs-prompt.test.mjs` → 15 条既有用例全绿、仅 SC-11 红灯、stderr 0 字节。
- 未覆盖范围（如实记录）：①「5 组组合与断言集未被删减」无法黑盒证明（唯一手段是源码字符串检查，被项目规则禁止），由开发阶段对照现版断言集逐组检视承担；②机器繁忙轮次（登记时的 29.9 秒）不在门禁场景内，门禁以单独运行为准。

**修订后的执行事实（开发轮实测 + 分析续轮复跑，2026-12-10）**：

- 开发轮实测（design.md 实施记录）：目标用例单独运行 1083 毫秒（基线 15080~15535）；门禁用例 SC-BUILD-DOC-PROMPT-11 三次单独运行 2053 / 2062 / 2130 毫秒全绿（内层 `# pass 1 / # fail 0`，阈值 5000 毫秒）；整文件 16 条全绿、stderr 0 字节；lint 0 错 0 警。
- 分析续轮登记前复跑（同一命令、同一工作区）：目标用例单独运行 1013 毫秒绿灯（`# pass 1 / # fail 0`，stderr 0 字节）；门禁用例单独运行 2116 毫秒绿灯（阈值断言通过）；整文件 `node --test scripts/tests/ui/build/build-docs-prompt.test.mjs` 16 条全绿（`# pass 16 / # fail 0`，stderr 0 字节）；`npx eslint --max-warnings 0 scripts/tests/ui/build/build-docs-prompt.test.mjs` 0 错误 0 警告。
- 上面两节不矛盾：红灯与执行事实一节记录的是修复前的基线（门禁红灯正是本单要修的行为），本节记录的是方案实施并登记修订后的状态——门禁已按 EXPECT-02 口径转绿，断言未放宽。

### 运行命令

```bash
# 本单门禁用例（方案实施并登记修订后已转绿：分析续轮复跑 2116ms，低于 5000ms 阈值）
node --test --test-name-pattern "SC-BUILD-DOC-PROMPT-11" scripts/tests/ui/build/build-docs-prompt.test.mjs
# 基线复现（README 复现步骤）
node --test --test-reporter=tap --test-name-pattern="不同语言顺序" scripts/tests/ui/build/build-docs-prompt.test.mjs
# 同文件整文件回归（既有 15 条 + 门禁）
node --test scripts/tests/ui/build/build-docs-prompt.test.mjs
```

lint 命令（项目配置 `eslint.config.mjs`，不得改规则）：

```bash
npx eslint --max-warnings 0 scripts/tests/ui/build/build-docs-prompt.test.mjs
```

## 具体用例

### EXPECT-01 覆盖不减

前置条件：`build-docs-prompt.test.mjs` 处于当前提交形态（5 组语言顺序 × 双入口、提示词契约断言集完整）。修复后（测试内部重排操作路径）单独运行这条用例，它必须仍然通过——现版逐组断言（多语言切换行、单语言免切换行、自定义文档、链接示例等）全部成立的回归面。组合清单与断言集本身不得删改：黑盒运行观测不到「删了哪组」，由开发阶段对照现版用例逐组检视确认（见用例统计的未覆盖范围）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-prompt.test.mjs","method":"test_SC_BUILD_DOC_PROMPT_11_慢用例单独运行5秒内且保持通过"}
```

#### 正常流程

##### SC-01 单独运行目标用例保持通过（覆盖不减的回归面）

- 操作前基线：目标用例当前为绿灯（它慢但覆盖完整；分析期三次单独运行内层均 `# pass 1 / # fail 0`）。
- 真实入口操作：门禁用例在 mock 世界内执行 `spawn('node', ['--test', '--test-name-pattern=不同语言顺序', <本文件>])`，虚拟 node 命令集在独立 Worker 里单独运行目标用例（真实浏览器与生产前后端，无外呼）。
- 应有结果：内层退出码 0，TAP 恰好执行该用例并报告 `ok 1 - 不同语言顺序…`。
- 独立最终事实：读内层 TAP 文本（`ok 1 -` 行与 `# pass 1`），不是任何返回值字段的自证。
- 不应发生的变化：优化后若删组合、弱断言导致目标用例失败，本门禁立即红灯（断言消息带内层 TAP 头部，可定位是哪组断言塌了）。

### EXPECT-02 耗时明显下降

前置条件：同 EXPECT-01。修复后单独运行这条用例的耗时降到 5 秒以内；同文件其他用例不受影响、仍全部通过（由运行命令里的整文件回归与开发阶段关联范围运行确认）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-docs-prompt.test.mjs","method":"test_SC_BUILD_DOC_PROMPT_11_慢用例单独运行5秒内且保持通过"}
```

#### 正常流程

##### SC-02 单独运行耗时低于 5 秒

- 操作前基线：README 复现步骤单独运行 `duration_ms` 约 14700，分析期复测 15080~15535（三次）。
- 真实入口操作：同 SC-01 的单独运行（同一入口、同一观测）。
- 应有结果：该用例的逐用例 `duration_ms < 5000`。
- 独立最终事实：解析内层 TAP 逐用例诊断里的 `duration_ms` 数值断言（登记时红灯：`ERR_ASSERTION`，消息含实际毫秒值——分析期实测 15079.8 / 15177.3 / 15535.2；修复并登记修订后已转绿，见「红灯与执行事实」的修订后记录）。
- 不应发生的变化：门禁 45 秒看门狗（SIGKILL）防内层挂死；阈值 5000 毫秒即 EXPECT-02 的验收口径，不放宽。

### EXPECT-03 不靠削弱换速度

豁免专用用例：该预期是对修复方式的约束（不得删语言组合、不得减少或放宽断言），不是运行时可观测的新行为——黑盒无法区分「优化变快」与「删覆盖变快」，唯一观测手段是源码字符串检查而它被项目规则明令禁止。约束的落实由两处承担：SC-01/SC-02 的通过门禁保证「现版断言集逐组成立」这个结果面；删改与否由开发阶段与测试报告对照现版用例逐组检视承担（design.md「方案」已写明 5 组断言与 `check()` 原样保留的实施要求）。
