# 测试用例 — REQ-20261209-003 删除以 Codex 后台自动派发为被测对象的测试用例（入口已隐藏），产品代码不动

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。规格文字与 [README.md](./README.md) 的规格清单一致。

## 用例统计

**总数：登记 1 例用例（SC-01，套件构成校验护栏）——第 1 次分析轮以红灯登记并实测红灯，删除被第 2 次分析轮采纳后转绿，本轮交回分析不新增登记用例；SPEC-02～SPEC-05 四项规格显式豁免专用用例（理由见各规格条目）。** 本单的交付物是「删除测试用例」本身，产品代码不动：唯一的新行为是删除结果，SC-01 从真实文件系统与真实 `node --test` 运行器两个公开边界断言删除是否按规格完成——登记时（删除未完成）实测红灯，删除采纳后转绿并退化为免启动的毫秒级构成护栏长期保留。保持现状类规格（SPEC-02、SPEC-03、SPEC-05）在领取时已成立，构造不出有效断言红灯；SPEC-04 的核对与登记由分析阶段直接完成（明细见下方影响清单），也不需要红灯。

| 规格 | 用例 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-01 删除范围 | SC-01（登记时红灯，删除采纳后转绿的构成护栏） | 1 | `scripts/tests/ui/tasks/req-20261209-003-dispatch-cases-removed.test.mjs` / `testCodexDispatchCasesRemovedPerReq` |
| SPEC-02 产品代码不动 | 豁免 | — | — |
| SPEC-03 不误删另一个 codex | 豁免 | — | — |
| SPEC-04 已有条目的用例文档同步 | 豁免（分析阶段直接完成） | — | — |
| SPEC-05 收尾干净 | 豁免 | — | — |

**SC-01 断言链与红灯预期**：操作前基线（8 个用例文件存在于 `scripts/tests/ui/tasks/`、保留文件仍登记 SC-07）→ 真实入口观察（只读真实文件系统；真实运行 `node --test --test-name-pattern "^SC-07" scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs` 枚举登记用例；红灯路径另经 `i_openBoard` 启动真实看板）→ 应有结果（8 个文件不存在、运行器枚举不到 SC-07 用例行）→ 独立最终事实（`fs.existsSync` 逐文件判定、TAP 输出逐行解析，不读源码内容、不数返回值字段）→ 不应发生的变化（保留文件 SC-06 与共享辅助 `dispatch-world.mjs` 不在断言删除之列；红灯路径的看板启动顺带证明产品不受影响）。红灯留证（2026-12-10 第 1 次分析轮登记时实测）：预期 1 红灯（8 个文件全部在列，`ERR_ASSERTION`，退出码 1），红灯路径经 `i_openBoard` 启动真实看板成功；预期 2 的运行器断言在红灯运行中排在预期 1 之后未被触达，登记时已手动运行同一枚举命令验证输入事实（`^SC-07` 当时真实执行 SC-07 且通过，TAP 给出用例行），断言语义成立。当前状态（2026-12-10 第 2 次分析轮采纳删除后）：两项预期均成立，SC-01 转绿并走免启动快路径（复跑 0.45 秒，见下方运行命令与当前结果），作为套件构成护栏长期保留。

**用例影响与跨条目文档登记（SPEC-04，分析阶段已直接完成）**：

45 条待删用例注释里的单号引用逐条核对（引用不等于归属），结论与动作如下；登记口径统一为「被测行为已无入口，2026-12-09 经人工决定删除（REQ-20261209-003）」：

| 条目 | 归属的待删用例 | 文档动作（第 1 次分析轮及续跑已完成） |
| --- | --- | --- |
| REQ-20261025-001 | SC-DISPATCH-01/02/03/04/05/06/07/08/10（`dispatch.test.mjs`） | 其文档没有指向这批用例的 code-ref-js 引用块（只有历史归属表），无需改动；淘汰事实由本条目 README 的核对记录承载 |
| REQ-20260906-003 | SC-DISPATCH-02/06/07/10/20/21/22/23/24/25/26/27（`dispatch.test.mjs`、`dispatch-scheduling.test.mjs`、`dispatch-timeout.test.mjs`） | 同上，无引用块，无需改动 |
| REQ-20261031-004 | SC-DISPATCH-11/12/13/14/15/16/17/18/19、运行重试迟到矩阵 2 例、历史执行拒绝原因（`dispatch.test.mjs`、`dispatch-running.test.mjs`） | 同上，无引用块，无需改动 |
| REQ-20261124-004 | SC-DISPATCH-21、SC-11（登记用例）＋护栏 SC-DISPATCH-19、T1-lite | 移除 3 处指向 `dispatch-scheduling.test.mjs` 的引用块，新增「用例淘汰登记（2026-12-10，REQ-20261209-003）」小节，两处随批失效的行文注记更新；其余 13 例登记用例保留 |
| REQ-20261129-003 | SC-09（登记用例）＋改写过的 SC-DISPATCH-20 | 移除 SC-09 的引用块，新增「用例淘汰登记」小节并注记 SC-09 一节；其余 8 例登记用例保留 |
| BUG-20261129-006 | SC-07（登记用例） | 移除 SC-07 的引用块，新增「用例淘汰登记」小节并注记 SC-07 一节；SC-06 保留、其引用块继续有效；SC-08 引用块在本单之前已因 REQ-20261201-012 端点取消失效，不属本单范围、只如实注记 |
| BUG-20261205-002 | SC-01～SC-10（全部 10 个登记用例） | **按淘汰登记处理（2026-12-10 人工决定）**：删除会让该条目一条用例都不剩，曾按 README 异常流程第 2 条以 `refine hold` 交回人工；人工答复按淘汰登记处理、条目保留作历史记录后，已移除该条 test-cases.md 全部 10 处引用块、新增「用例淘汰登记（2026-12-10，REQ-20261209-003）」小节，统计与红灯留证保留作历史记录 |
| BUG-20260916-002、BUG-20261101-001、BUG-20261102-003、REQ-20260906-024、REQ-20260908-010、REQ-20260908-026、REQ-20260907-007、BUG-20260910-012 | 各 1～4 条（用例注释单号归属） | 各条文档均无指向这批用例的引用块，无需改动 |
| REQ-20260901-001、REQ-20260902-002、REQ-20260903-003、REQ-20260910-001、REQ-20261001-001、REQ-20261001-002、REQ-20261208-005、BUG-20261206-001 | 无（夹具种子数据、运行断言编号或行内背景注记，不拥有用例） | 核对后确认无需登记 |
| 已不存在看板的 6 个引用单号（README 原估 5 个，核对实为 6 个：BUG-20260901-001、BUG-20260906-006、BUG-20260906-008、REQ-20260901-002、REQ-20260904-004、REQ-19990101-999 占位编号） | BUG-20260906-006/008 名下各 1 条 | 按规格「不需要处理」 |

**用例修订登记（2026-12-10，本单第 2 次分析轮——开发交回分析）**：

开发轮按已确认规格完成全部删除且验证全绿后，`atb report` 被 REQ-20261125-001 已确认用例保护检查拦下：45 条被删用例都在第 1 次分析轮领取时留存的基线里，属「已确认用例」，开发侧删除一律拦截，该检查没有淘汰登记豁免通道。按拦截反馈的合法路径交回分析，由分析轮把删除登记成用例修订。本轮逐项复核开发轮已就位的删除改动（与 README 已确认规格 SPEC-01～05 逐项一致，复核与复跑记录见本条目 design.md 采纳记录），采纳为分析轮的用例修订结果：

- **删除范围（修订依据 SPEC-01）**：`scripts/tests/ui/tasks/` 下 8 个整文件随所在用例删除（合计 45 条、1916 行）——`dispatch.test.mjs`（19 例）、`dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs`（10 例）、`dispatch-scheduling.test.mjs`（8 例）、`dispatch-running.test.mjs`（2 例）、`dispatch-api-residual.test.mjs`（2 例）、`codex-workdir-req-20261129-003.test.mjs`（1 例）、`dispatch-timeout.test.mjs`（1 例）、`dispatch-model-api.test.mjs`（1 例）；`report-coverage-prompt-bug-20261129-006.test.mjs` 只删 SC-07（`testDispatchWorkerPromptOmitsCoverageFlag`）及其独占私有辅助（`f_openDispatch`、`f_runsOf`、`f_statusApi`、`f_reportCommandOf`）与独占导入，SC-06 用例体与文件头注释逐字未动。淘汰理由统一为：被测行为（Codex 后台自动派发）已无入口，2026-12-09 经人工决定直接删除、不改写。
- **配套清理（SPEC-05，不动产品代码——SPEC-02）**：全仓 ESLint `atb/no-unused-exports` 核出共享辅助 `scripts/tests/lib/dispatch-world.mjs` 有 7 个导出随删除失去全部消费方，按规则移除（`i_newDispatchRoot`、`i_seedDispatchSettings`、`i_seedPolicies`、`i_releaseHangs`、`i_defineWorker`、`i_runsRootOf`，`i_dataDirOf` 降为文件私有），连带专属内部件与导入；仍有消费方的 `i_installDispatchHook`（保留的 SC-06 使用）与 `i_seedLedgerItem`（`scripts/tests/bin/agent/` 12 组用例使用）按 SPEC-03 保留，`t_installNodeCommands()` 模块级安装副作用保留（bin/agent 用例的 atb spawn 链依赖它）。`batch-util.mjs` 一条指向已删文件的注释同步更新。Git 差异只落在 `scripts/tests/`，产品代码零改动。
- **替代验证与消费方复核（SPEC-03）**：被删用例的被测对象已无入口，无需替代验证（产品代码失去自动化守护是 README 声明的已知后果）；共享辅助的保留面经真实复跑确认——12 组 bin/agent 消费用例 46 例全绿、保留文件 SC-06 通过、SC-07 名称模式枚举已无用例行。
- **跨条目文档登记（SPEC-04）**：已在上表影响清单完成——REQ-20261124-004、REQ-20261129-003、BUG-20261129-006、BUG-20261205-002 四个条目移除悬空引用块并新增「用例淘汰登记」小节，其余条目核对后确无引用块可清。
- **本轮之后**：`refine done` 通过后系统以修订后的工作区版本重新留存基线，下一轮开发重新认领即可正常上报收口。SC-01 的引用块与领取记录逐字一致，按「领取时已有的登记」口径只解析不重跑；它当前为绿（删除已采纳）正是修订生效的结果，与登记时实测红灯不矛盾。

**测试入口与装配（atb/no-undeclared-entry-in-test）**：

- `scripts/tests/ui/tasks/req-20261209-003-dispatch-cases-removed.test.mjs`：ui 分区。经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）执行启动命令 `scripts/atb.mjs serve`（bin 声明入口）并用浏览器导航到 `http://127.0.0.1:{port}/`（首页 `/`，端口取自装配结果）——只在删除未完成的红灯路径执行；删除完成后走免启动的快路径（文件存在性已达标即直接护栏通过）。
- helper 链：`lite-board.mjs`（`i_openBoard`）→ `lite-browser`（共享浏览器与真实导航）；环境边界为 `litenvi-node` 的 `lite-fs`（只读真实仓库文件，未 t_mock）与 `lite-child_process`（真实子进程，只运行 `node --test` 枚举保留文件的登记用例，输出按 TAP 逐行解析）。
- `litenvi-node` 复用项目已有依赖（0.1.0，`package.json` 已声明），未新增依赖，无锁文件变更；未发现 litenvi 能力缺口。

**运行命令与当前结果**（在条目工作区根目录执行）：

```bash
node --test --test-name-pattern "^(REQ-20261209-003 Codex 自动派发用例按规格删除且保留面完整)$" scripts/tests/ui/tasks/req-20261209-003-dispatch-cases-removed.test.mjs
node --test --test-name-pattern "^SC-07" scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs
npx eslint --max-warnings 0 scripts/tests/ui/tasks/req-20261209-003-dispatch-cases-removed.test.mjs
```

- 登记用例（第一条命令）：**绿（2026-12-10 第 2 次分析轮采纳删除后复跑）**。免启动快路径 0.45 秒（8 个文件已不存在，不再启动看板），TAP `ok 1 - REQ-20261209-003 Codex 自动派发用例按规格删除且保留面完整`，退出码 0。登记时的红灯实测记录见上方「SC-01 断言链与红灯预期」。
- SC-07 枚举验证（第二条命令）：无匹配用例（TAP 只剩文件级行 `ok 1 - scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs`），SC-07 已不再登记。SC-06 单跑通过（约 1.3 秒）；SC-06 的持续保留由保留文件自身在全量套件的真实运行保证，不在本用例中重复执行，避免给全量测试添加本单正要削减的那类耗时。
- lint（第三条命令）：0 错误 0 警告。本轮另复跑全仓 `npm run lint` 同为 0 错误 0 警告；12 组 bin/agent 消费用例（`node --test scripts/tests/bin/agent/<12 个引用 dispatch-world.mjs 的文件>`）46 例全绿。

## 具体用例

### SPEC-01 删除范围

SPEC-01 删除范围。上表 45 条用例随所在文件删除；`report-coverage-prompt-bug-20261129-006.test.mjs` 只删 SC-07，保留 SC-06。

#### 正常流程

##### SC-01 规格点名的用例文件已删除且保留文件不再登记 SC-07

- 对应规格：SPEC-01（删除范围）。
- 前置数据：无（观察对象是仓库测试套件本身的真实状态）。
- 入口操作：只读真实文件系统逐一判定 8 个文件的存在性；删除未完成时先经 `i_openBoard` 启动真实看板（ui 分区入口，顺带证明产品启动不受影响）；再以真实 `node --test --test-name-pattern "^SC-07"` 枚举保留文件登记的顶层用例。
- 预期：8 个文件（`dispatch.test.mjs`、`dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs`、`dispatch-scheduling.test.mjs`、`dispatch-running.test.mjs`、`dispatch-api-residual.test.mjs`、`codex-workdir-req-20261129-003.test.mjs`、`dispatch-timeout.test.mjs`、`dispatch-model-api.test.mjs`）全部不存在；保留文件的 TAP 枚举结果里没有以 `SC-07` 开头的用例行；删除未完成时（登记时的红灯路径）前两项必然失败，且看板应照常启动并给出页面。当前删除已被分析轮采纳，两项预期均成立，走免启动快路径。
- 独立观测：`lite-fs` 的 `existsSync` 逐文件布尔值；运行器 TAP 输出逐行解析出的顶层用例行名（不读文件内容、不做源码字符串比对）；看板装配返回的页面对象。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/req-20261209-003-dispatch-cases-removed.test.mjs","method":"testCodexDispatchCasesRemovedPerReq"}
```

#### 异常流程

- 删除范围没有适用的异常分支：本规格是对套件构成的一次性事实断言，无网络、异步或竞态边界；保留文件被误删（连 SC-06 一起删）属于实现偏离，由全量套件里该文件自身用例消失与人工检视兜底，不在本用例虚构断言。

### SPEC-02 产品代码不动

SPEC-02 产品代码不动。面板代码、`codex` 渲染分支、`/api/dispatch/*` 接口、调度器里与 Codex 派发有关的逻辑都保持现状，存量执行记录的深链照常可用。删除后这部分产品代码不再有自动化用例，这是已知的后果。

豁免专用用例：本规格是「保持现状」约束，领取时已成立，任何时点断言它都为绿灯，构造不出有效断言红灯；落点由三处共同保障——SC-01 红灯路径经 `i_openBoard` 真实启动看板实时证明产品可启动、开发收口的 Git 差异核对（改动只落在 `scripts/tests/`）以及全量测试通过。

### SPEC-03 不误删另一个 codex

SPEC-03 不误删另一个 codex。仓库里现役的执行 Agent 选项（新建会话链接 `data-new-session="codex"`）与认领者名字（如 `owner: 'codex'`）相关用例全部保留；共享的测试辅助 `scripts/tests/lib/dispatch-world.mjs` 也保留。

豁免专用用例：本规格同为「保持现状」约束，领取时已成立（保留面用例与辅助文件都在，且 `dispatch-world.mjs` 的使用方 `scripts/tests/bin/agent/` 各组 Agent 流程用例继续引用它），构造不出红灯；误删会在开发收口的全量测试与 lint（未使用导入）中直接暴露。

### SPEC-04 已有条目的用例文档同步

SPEC-04 已有条目的用例文档同步。23 个在看板条目逐条核对归属；对确属其中的用例，在该条目的 `test-cases.md` 里登记淘汰和理由，不留指向已删用例的引用块。

豁免专用用例：本规格由分析阶段直接完成（不属开发实现），当前工作区里登记与去引用已落地——REQ-20261124-004、REQ-20261129-003、BUG-20261129-006 三个条目的悬空引用块已移除并新增「用例淘汰登记（2026-12-10，REQ-20261209-003）」小节，其余条目经核对确无引用块可清（逐条明细见上方用例统计的影响清单），已成立的事实构造不出红灯；BUG-20261205-002 一例曾按异常流程交回人工决定，2026-12-10 人工答复按淘汰登记处理、条目保留作历史记录，其文档登记（移除 10 处引用块、新增「用例淘汰登记」小节）已随续跑一并补做。

### SPEC-05 收尾干净

SPEC-05 收尾干净。删除后 lint 通过、全量测试通过，不留下因此变成未使用的导入或文件。

豁免专用用例：「lint 通过」由 refine done 与开发收口对全仓测试文件的真实 ESLint（0 错误 0 警告）核验，「全量测试通过」由开发收口的 `npm test` 核验，两者都无法在一个用例内部再构造出有意义的断言红灯。收尾事实（比分析时预估多一步）：文件层面成立——被删的 8 个文件没有独占的测试辅助文件，共享辅助 `dispatch-world.mjs` 有保留方引用、文件保留；导出层面不成立——全仓 ESLint `atb/no-unused-exports` 核出该文件 7 个导出随删除失去全部消费方，开发轮已按规则清理（未动任何 lint 配置，明细见上方用例修订登记），本轮复跑 lint 0 错误 0 警告。
