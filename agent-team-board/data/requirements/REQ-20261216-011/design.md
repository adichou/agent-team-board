# 设计 — REQ-20261216-011 AI 开发主调度提示词改为并行补满在途，并说明合回期间不派发

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

开发调度提示词（`atb loop prompt`）原来只写「一次一个」的串行派发节奏，底层并发能力（任务设置「AI 开发并发度」> 1 时多子代理在途、上报只登记待合回、在途清零后一次 mergeback 串行合回加一次全量测试）没有讲出来，调度模型照字面串行派发；另外开启「完善完成后自动转入计划」时，分析提示词展示层把同一句系统流转说明展开了两遍。本单只改提示词文本与展示归一去重，不改领取门闸、并发位、延迟合回等行为本身。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为既有提示词文本与归一层逻辑的修改，未引入新的开源库（无 licenses.md 属预期）。

**改动一：开发调度提示词分态生成（SPEC-01～SPEC-05）** — `scripts/lib/batch.mjs` `f_generatePrompt`：

- 并发模式（N = `concurrency.develop` 生效值 > 1）：
  - SPEC-01 头部并行句作为提示词第一行（角色句之前）：「在当前项目的 Agent 会话中执行本提示词：可同时展开最多 N 个子代理并行开发，各自领取不同的已计划条目。」
  - SPEC-02 取单规则替换：「每轮新启动一个子代理…」与「实时取单：每完成一项…」两句删除，换成规格原文的「启动时一次派出 min(N, 已计划队列待处理数)…一次补派至在途满 N 或队列取空…」整句；`nextAction=continue` 分支并入该句后，原「nextAction=continue 时启动下一个新子代理；stop 时结束；」行改为「nextAction=stop 时结束；」。
  - SPEC-03 busy 处理说明紧跟取单规则行（子代理领取说明处）。
  - SPEC-04 合回批次说明加在并发分支 mergeback / fulltest 动作行区末尾（「留痕申报…」行之后）。
  - SPEC-05 四处句子的 N 全部按生效值插值，与既有「同一项目至多 N 个…」行同源。
- 串行模式（N = 1）：全部新增句不生成，原三句逐字保留——除把两句移入三元分支外无任何文本改动（护栏用例 `testDevPromptConcurrencyOneStaysSerial` 守护）。
- 展示归一层兼容性自查：新句不含「批次调度员 / 批量开发调度员 / 批量完善调度员 / 批次计数 / 本批」等归一替换键（SPEC-04 的「攒成一批」不命中任何键），不命中旧头行形态（`DEV_HEAD_LINE` 等），`i_normalizePromptForDisplay` 对新输出幂等。

**改动二：分析提示词约束段去重（SPEC-06）** — `scripts/lib/task-settings.mjs` `i_normalizePromptForDisplay` autoPlan=true 分支：

- 根因：调度员 ON 段首行（`i_REFINE_SCHEDULER_AUTO_PLAN_LINES[0]`）与 worker OFF 约束行（`f_REFINE_WORKER_KEEP_ACCEPTED_LINE`）文本完全相同；旧实现先展开调度员段、再用 worker OFF 单行规则命中刚展开的段首行，约束段 5 行膨胀成 9 行并混入 worker 口径。
- 修法（沿 README 交接锚点方向）：「先把手头 ON 段折叠回 OFF、再按命中形态各展开一次」——先按整段序列把调度员 ON 段折叠回调度员 OFF 行、worker ON 段折叠回 worker OFF 行，再先展开 worker OFF 单行、最后展开调度员 OFF 单行（worker 先展开，避免调度员段展开出的共享首行再被 worker 规则命中）。autoPlan=false 分支与既有 OFF 冻结账本归一契约不动。
- 幂等复核（UC-02 口径，实现复核不设用例）：对六种输入形态（生成层 ON / 生成层 OFF / worker 单独 OFF 行 / 冻结 worker ON 段 / 两种混合形态）逐一经真实函数验证——各 ON 段整段序列恰展开一次、重复归一结果不变，全部通过。

## 风险与边界

- **SC-TASK-25 用例冲突，交回分析修订**：`tasks.test.mjs` SC-TASK-25 断言开发提示词含「实时取单」+「最旧优先」。分析阶段影响说明判定它走串行分支（夹具种 `codex.devConcurrency: 1`），开发实测发现该用例实际走 `lite-board.mjs` `i_openBoard` 入口、不种并发设置，生效并发度落默认 3（并发模式）；SPEC-02 要求并发模式移除「最旧优先」串行旧句，故该断言在新实现下必红。用例保护检查确认其为认领时已存在的已确认用例，开发阶段不得直接修改——已把该用例恢复到认领时版本，按流程交回 AI 分析阶段按新口径修订（修订方向：取单句断言改为并发口径稳定片段「实时取单」+「启动时一次派出」，用例的静态前缀契约意图不变），修订后再继续开发收口。真正串行世界的面板用例（`batch-util.mjs` `i_openDevelop` 入口，如 `dispatch-prompt-facade-req-20261208-005`）零回归，实测通过。
  - **分析侧修订完成（2026-12-16，run-20261216-200200-eae2）**：SC-TASK-25 取单指令断言已按并发/串行双口径改写——「实时取单」两口径均在位照旧断言；提示词含「可同时展开最多」（并发模式）时断言含「启动时一次派出」且不含「最旧优先」，否则（串行模式）断言含「最旧优先」；角色句、loop check 锚点、静态前缀契约与两轮逐字一致断言不变。修订后单跑 3 轮全过，与相邻同族文件并行跑全过，`npm run lint` 0 错误 0 警告，本单关联用例（SC-01 / SC-02 / SC-03、护栏、dev-concurrency-setting、loop-next）全绿；实现未动，开发可继续收口。
- 领取门闸、并发位信号量、延迟合回、mergeback / fulltest 行为不动（UC-03，由 REQ-20261212-001 / REQ-20261216-003 既有用例守护）。
- 验证记录（v2 口径）：`npm run lint` 0 错误 0 警告；本单用例 SC-01 / SC-02 / SC-03 与护栏全绿；影响清单相邻用例（dev-concurrency-setting、loop-next、refine-concurrency、dispatch-prompt-facade、refine-concurrency-display、subagent-prompt-no-item-ids）全绿；SC-03 界面用例稳定性复核单跑 3 次全过、与相邻同族两文件并行跑 1 次全过。SPEC-06 幂等六形态复核（生成层 ON / OFF、worker 单独 OFF、冻结 worker ON、两种混合）各 ON 段恰展开一次、重复归一不变，全过。除 SC-TASK-25（恢复原样、待分析修订）外全部关联用例通过。
- 复工核验记录（2026-12-16，dev-26 复工收口）：分析侧修订后的 SC-TASK-25（并发/串行双口径断言）已在工作区生效（未提交差异），单跑通过（并发世界绿）；`npm run lint` 0 错误 0 警告复跑通过；本单关联用例复跑全绿——SC-01 / SC-02 / 护栏（testDevPromptConcurrencyOneStaysSerial）3 例、SC-03 单跑 3 次全过并与相邻同族（subagent-prompt-no-item-ids、refine-concurrency-display）并行 1 次全过、SC-TASK-25 1 例；相邻用例 dev-concurrency-setting / loop-next / refine-concurrency 29 例、dispatch-prompt-facade / subagent-prompt-no-item-ids / refine-concurrency-display 4 例全过。既有实现（batch.mjs 并发分态生成、task-settings.mjs autoPlan 去重）未做任何改动，直接收口。
