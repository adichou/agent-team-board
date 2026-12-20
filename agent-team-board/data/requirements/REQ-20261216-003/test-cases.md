# 测试用例 — REQ-20261216-003 AI 开发和 AI 分析的并发度支持在设置模块中设置。默认是 3，最高是 10，最低是 1

> v2（litenvi-node）分析登记：本单只登记新行为的红灯用例。实现前全部用例为有效断言红灯：
> SC-01～SC-05 红在任务设置无 `concurrency` 分区且设置页无并发度控件；SC-06 / SC-07 红在分析
> 并行上限仍是写死的常量 3（设置不生效）；SC-08 红在任务页在途展示分母写死 3；SC-09 / SC-10
> 红在开发并发度仍只读派发设置（任务设置不生效）。护栏用例不登记（见文末护栏说明）。
>
> 交回分析修订（2026-12-16，run-20261216-1073 交回）：SC-01 / SC-02 原用 `count()` 瞬时断言判
> 输入框存在，落在设置页两阶段渲染的「正在加载任务设置」骨架期读数恒 0，属用例写法缺陷；已改为
> `toHaveCount` 等待断言，断言意图、登记块与其余断言均不变。修订后本单 10 例复跑全绿（修订文件
> 隔离连跑 5 次稳定），下表「当前结果」列保留的是登记时的红灯依据。

## 用例统计

| # | 用例 | 对应规格 | 文件 / 方法 | 优先级 | 当前结果 |
| -- | ---- | ------ | ---- | ------ | ---- |
| SC-01 | 设置页出现并发度配置块且默认 3、范围 1～10 | SPEC-01 SPEC-02 | scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs / testConcurrencyPanelDefaults | P1 | 红灯（控件不存在） |
| SC-02 | 保存合法值落盘回显 | SPEC-03 | scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs / testConcurrencySavePersistsAndEchoes | P1 | 红灯（控件不存在） |
| SC-03 | 服务契约拒绝非法并发度且不落盘 | SPEC-03 | scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs / testConcurrencyInvalidRejectedByContract | P1 | 红灯（未知分区被忽略返回 200） |
| SC-04 | 局部提交一路另一路保値 | SPEC-03 | scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs / testConcurrencyPartialSaveKeepsOther | P2 | 红灯（未知分区被忽略不落盘） |
| SC-05 | 读取缺省 3/3、损坏形态回退 3/3 | SPEC-02 SPEC-07 | scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs / testConcurrencyLoadDefaultsAndCorruptFallback | P1 | 红灯（读取不透出 concurrency 分区） |
| SC-06 | 分析并发度 = 1 时第二个领取被拒、核对报等待 | SPEC-04 | scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs / testRefineConcurrencyOneMakesSecondClaimBusy | P1 | 红灯（上限仍是常量 3，第二领取成功） |
| SC-07 | 分析并发度 = 5 时五个在途第六个被拒 | SPEC-04 | scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs / testRefineConcurrencyFiveAllowsFive | P1 | 红灯（第 4 个领取已被常量 3 拒绝） |
| SC-08 | 任务页分析面板在途展示按设置值分母 | SPEC-04 | scripts/tests/ui/tasks/refine-concurrency-display-req-20261216-003.test.mjs / testRefinePanelActiveCountUsesConfiguredLimit | P2 | 红灯（展示分母写死 3，显示 2/3） |
| SC-09 | 开发并发度 = 10 时核对与提示词按 10 | SPEC-05 | scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs / testDevConcurrencyTenShowsInCheckAndPrompt | P1 | 红灯（提示仍按派发设置缺省 3） |
| SC-10 | 开发并发度 = 1 时串行领取且上报即合回 | SPEC-05 SPEC-06 | scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs / testDevConcurrencyOneSerialClaimAndAutoMerge | P1 | 红灯（任务设置不生效，第二领取成功） |

影响说明（改动入口的反查留痕）：本单把两路并发度的生效值接到任务设置 `concurrency` 分区（分析侧替换常量读取、开发侧替换派发设置直读），改动了既有入口的读取链。按被改入口反查全部调用方后的清单与核查依据：

- **交回分析修订（run-20261216-1073，只动用例写法，不动规格与实现）**：受影响用例 SC-01（testConcurrencyPanelDefaults）、SC-02（testConcurrencySavePersistsAndEchoes），文件 scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs——两例的存在性前置断言由 `locator.count()` 瞬时读改为 `expect(...).toHaveCount(1, { timeout: 3000 })` 等待断言。原因：设置页为两阶段渲染（REQ-20260909-001 确认口径，`#settings-flow` 先绘「正在加载任务设置…」骨架、阶段二串行请求完成后重绘真实表单，属已确认生产行为不能为用例改掉），面板可见即读 count() 恒为 0，任何正确实现下都无法通过（隔离 5 连跑稳定红灯）；同页既有用例与 SC-08 均为 auto-wait 形态。断言意图（两输入框存在且唯一）不变，登记块与其余断言不变。

- **派发设置 `codex.devConcurrency` 直读链（`i_devConcurrency`）**：改读任务设置后必须保留「任务设置未保存时沿用派发设置旧值」的回退链（SPEC-07），否则以下既有用例会因并发口径变化而破坏——`scripts/tests/lib/batch-util.mjs`（f_openTask 为全部「AI 开发」面板用例种 `codex.devConcurrency: 1`，共 16 个文件引用 i_openDevelop：ui/tasks 7 个、ui/batch 5 个、ui/site 1 个等）与显式种派发设置的 bin 用例（`dev-loop-concurrency-req-20261212-001`、`dev-loop-fulltest-bug-20261212-010`、`dev-loop-fulltest-rerun-req-20261214-007`、`confirm-cancel-return-planned-bug-20261128-006`、`bin/agent` 下 8 个种 `devConcurrency: 1` 的收口/工作区用例）。核查依据：这些用例全部种值 1（串行），回退链保留后行为一字不变；本单新用例 SC-09 / SC-10 验证任务设置值优先生效，两组并存即覆盖回退链两侧。
- **分析常量 `i_REFINE_PARALLEL_LIMIT` 读取链**：`refine-loop-fix-bug-20261204-001`、`refine-loop-recovery-bug-20261204-003`、`refine-loop-reset-bug-20261204-002`、`refine-next-continuation-bug-20261129-005` 等分析 loop 用例的领取都在上限 3 以内串行进行，配置化后缺省仍 3，行为不变；核查依据同上（缺省回退 3）。
- **任务设置读写链（`i_loadTaskSettings` / `i_saveTaskSettings`）新增 `concurrency` 分区**：`ui/setting/settings.test.mjs`、`litenvi-mode-settings-req-20261214-004`、`scheduled-release-req-20261210-013`、`test-runner-selection-req-20261203-001` 等对 settings.json 的断言均为分区子对象 deepEqual（如 `saved.scheduledRelease`），新增分区不破坏；核查依据：这些断言不展开全对象。实现时须保持「未知分区忽略、合法分区落盘」口径不回归。

## 场景登记

- **SCEN-01** 从未保存并发度：设置页两输入框显示默认 3，任务设置读取透出缺省 3/3，门闸按 3 生效（现状行为不变）。（对应：SPEC-01 SPEC-02 SC-01 SC-05）
- **SCEN-02** 保存合法值（含边界 1 与 10）：保存成功、回显，两路门闸、提示文案与展示按新值生效。（对应：SPEC-03 SPEC-04 SPEC-05 SC-02 SC-06 SC-07 SC-08 SC-09 SC-10）
- **SCEN-03** 保存非法值（0 / 11 / 小数 / 字符串 / 缺一路）：整体拒绝不落盘，其他分区不受影响；只提交一路时另一路保値。（对应：SPEC-03 SC-03 SC-04）
- **SCEN-04** 设置值损坏（越界 / 非法形态）：读取回退默认 3，领取与展示不受影响。（对应：SPEC-02 SPEC-07 SC-05）
- **SCEN-05** 存量项目旧通道已存 `codex.devConcurrency`（1～3）：任务设置并发度未保存时维持现状。（处置：UC-02）
- **SCEN-06** codex 后台自动派发执行器（入口已隐藏）的执行并发。（处置：UC-01）

## 未覆盖范围

- **UC-01 codex 后台自动派发执行器**：服务级自动派发（入口已隐藏的存量机制）维持项目内串行执行（分析侧 refine.lock 互斥、开发侧 scheduler 全局闸固定 1），不受本设置影响。（结论：不做——本单约束的是 zcode 子代理 loop 的在途上限；后台执行器并行化属另一存量机制，当初口径即「维持并发 1」，入口已隐藏，如需放开另行登记）
- **UC-02 存量旧通道值兼容**：任务设置并发度未保存时沿用旧派发设置 `codex.devConcurrency` 的值。（结论：不做——存量兼容护栏行为，该行为今天就成立（现读链即如此），实现前后无可观测差异，无法形成有效红灯用例，不登记专项用例；由实现回退链与既有 dev-loop-concurrency-req-20261212-001 等用例守护）
- **UC-03 跨项目服务级并发**：多个项目同时跑批时的全服务并发上限。（结论：不做——不在本单范围，另行需求）

## 具体用例

### SPEC-01 设置入口与布局

**SPEC-01 设置入口与布局**：设置页「任务流程」面板的「批量任务设置」区（现有「完善完成后自动转入计划」开关所在区域）内，开关下方新增「并发度」配置块，含「AI 分析并发度」与「AI 开发并发度」两个数字输入框（aria-label 同名），两输入框与既有开关共用该分区「保存」按钮和就近状态文字，每个输入框旁有说明文字「同时在途的分析/开发子代理上限（1～10，默认 3）」；布局与交互形态见「界面展示」。

##### SC-01 设置页并发度配置块与默认值

- 对应规格：SPEC-01（入口与布局）、SPEC-02（默认值与范围）。
- 输入：已初始化看板（无种子条目），真实页面进入设置页「任务流程」面板（默认激活面板）。
- 操作：读取面板内两个并发度输入框的存在性、默认值与范围属性。
- 预期 1：「批量任务设置」区出现「AI 分析并发度」「AI 开发并发度」两个数字输入框（aria-label 同名，各 1 个）。
- 预期 2：两输入框默认值均为 3；min=1、max=10、step=1。
- 预期 3：输入框旁说明文字含「同时在途的分析子代理上限（1～10，默认 3）」与开发侧同型文案；保存按钮为该分区既有「保存」。
- 实际文件/方法：scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs · testConcurrencyPanelDefaults。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs",
  "method": "testConcurrencyPanelDefaults"
}
```

### SPEC-02 默认值与取值范围

**SPEC-02 默认值与取值范围**：两个并发度的默认值均为 3，取值为 1～10 的整数（最低 1、最高 10）；设置页输入框以数字形态呈现（min=1、max=10），任务设置读取时从未保存与异常形态均按默认 3 透出。

##### SC-05 读取缺省与损坏形态回退 3/3

- 对应规格：SPEC-02（默认值）、SPEC-07（异常回退）。
- 输入：①从未保存任务设置的看板；②种子写入损坏形态 `concurrency: { refine: 'x', develop: 99 }`（真实可能出现的脏数据形状：字符串与越界数）。
- 操作：分别 `GET /api/tasks/settings` 读取归一结果。
- 预期 1：从未保存时返回 `concurrency: { refine: 3, develop: 3 }`（缺省 3/3）。
- 预期 2：损坏形态时同样返回 `{ refine: 3, develop: 3 }`（回退默认，不透出脏值、不报错）。
- 实际文件/方法：scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs · testConcurrencyLoadDefaultsAndCorruptFallback。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs",
  "method": "testConcurrencyLoadDefaultsAndCorruptFallback"
}
```

### SPEC-03 保存、校验与回显

**SPEC-03 保存、校验与回显**：点「保存」时两个并发度一起提交任务设置（`POST /api/tasks/settings` 的 `concurrency` 分区，子键可局部提交——只提交一路时另一路保値）；任一路的值不是 1～10 的整数（含小数、字符串、0、11 等非法形态）时保存整体拒绝、不落盘（不产生半截配置，其他分区不受影响），并在保存按钮旁就近提示服务端原因、已填值保留可改后重试；保存成功后就近提示「已保存」，切走再切回设置页后按已保存值回显。

##### SC-02 保存合法值持久化并回显

- 对应规格：SPEC-03（保存与回显）。
- 输入：设置页「任务流程」面板；AI 分析并发度改为 1、AI 开发并发度改为 10（两边界值）。
- 操作：点该分区「保存」按钮；随后切到「定时发布」面板再切回（触发重渲染）。
- 预期 1：保存后就近状态文字出现「已保存」。
- 预期 2：`runtime/tasks/settings.json` 落盘 `concurrency: { refine: 1, develop: 10 }`。
- 预期 3：切回面板后两输入框回显 1 与 10。
- 实际文件/方法：scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs · testConcurrencySavePersistsAndEchoes。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs",
  "method": "testConcurrencySavePersistsAndEchoes"
}
```

##### SC-03 服务契约拒绝非法并发度且不落盘

- 对应规格：SPEC-03（校验与整体拒绝）。
- 输入：种子已存 `scheduledRelease: { enabled: true, intervalWeeks: 2 }` 的任务设置；服务契约直发 `POST /api/tasks/settings`，`concurrency: { refine: 11, develop: 3 }`（越界形态）。
- 操作：发起保存请求并读回设置文件。
- 预期 1：响应 400，错误说明含「并发度」与「1～10」口径。
- 预期 2：设置文件不出现 `concurrency` 键（不落半截配置），既有 `scheduledRelease` 分区原样保留。
- 实际文件/方法：scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs · testConcurrencyInvalidRejectedByContract。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs",
  "method": "testConcurrencyInvalidRejectedByContract"
}
```

##### SC-04 局部提交一路另一路保値

- 对应规格：SPEC-03（子键局部提交）。
- 输入：种子已存 `concurrency: { refine: 1, develop: 10 }` 的任务设置；服务契约直发 `POST /api/tasks/settings`，只带 `concurrency: { refine: 5 }`（不带 develop）。
- 操作：发起保存请求并读回归一结果。
- 预期：返回 200，`concurrency` 为 `{ refine: 5, develop: 10 }`——提交的一路更新、未提交的一路保値不回退默认。
- 实际文件/方法：scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs · testConcurrencyPartialSaveKeepsOther。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs",
  "method": "testConcurrencyPartialSaveKeepsOther"
}
```

### SPEC-04 AI 分析并发度生效

**SPEC-04 AI 分析并发度生效**：AI 分析 loop 按生效的「AI 分析并发度」限制同时在途的分析子代理数——在途已达 N 时 `atb refine next` 返回等待回执提示（busy，提示含「在途已达 N」与在途条目清单）、`atb refine check` 对应给 needs_attention（提示同一口径）；在途未满时按现有候选顺序继续领取；任务页 AI 分析面板「在途子代理 X/Y」的分母按生效值展示（不再写死 3），悬停说明中的上限同步。

##### SC-06 分析并发度 = 1：第二个领取被拒、核对报等待

- 对应规格：SPEC-04（分析 loop 门闸）。
- 输入：内存看板世界，2 条已接受条目；种子任务设置 `concurrency: { refine: 1, develop: 3 }`。
- 操作：`atb refine next --by r1` 领取第一条（保持在途）；`atb refine next --by r2 --json` 再领取；`atb refine check --json` 核对。
- 预期 1：r1 领取成功（itemId 存在）。
- 预期 2：r2 不派发条目（无 itemId、stop=busy），提示含「在途已达 1」。
- 预期 3：check 的 nextAction 为 needs_attention（等待回执）。
- 实际文件/方法：scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs · testRefineConcurrencyOneMakesSecondClaimBusy。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs",
  "method": "testRefineConcurrencyOneMakesSecondClaimBusy"
}
```

##### SC-07 分析并发度 = 5：五在途第六被拒

- 对应规格：SPEC-04（分析 loop 门闸上限段）。
- 输入：6 条已接受条目；种子任务设置 `concurrency: { refine: 5, develop: 3 }`。
- 操作：r1～r5 依次 `refine next --json` 领取（均保持在途）；r6 再领取。
- 预期 1：r1～r5 全部领取成功且条目互不相同（上限 5 放行五个在途）。
- 预期 2：r6 不派发（stop=busy），提示含「在途已达 5」。
- 实际文件/方法：scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs · testRefineConcurrencyFiveAllowsFive。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs",
  "method": "testRefineConcurrencyFiveAllowsFive"
}
```

##### SC-08 任务页分析面板在途展示按设置值

- 对应规格：SPEC-04（展示通道：分母按生效值，不再写死 3）。
- 输入：真实页面任务模块「AI 分析」面板；项目为启用 litenvi 的内存 Git 世界（dev 基线），种子任务设置 `concurrency: { refine: 5, develop: 3 }`；点「开始」开出分析 loop 后经真实 CLI `atb refine next` 领取 2 条（保持在途）。
- 操作：重进任务页分析面板（真实渲染），读取在途展示。
- 预期 1：面板出现「在途子代理」展示，数值为 2/5（分母=设置值 5）。
- 预期 2：在途卡片 2 张（与在途数一致）。
- 实际文件/方法：scripts/tests/ui/tasks/refine-concurrency-display-req-20261216-003.test.mjs · testRefinePanelActiveCountUsesConfiguredLimit。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/refine-concurrency-display-req-20261216-003.test.mjs",
  "method": "testRefinePanelActiveCountUsesConfiguredLimit"
}
```

### SPEC-05 AI 开发并发度生效

**SPEC-05 AI 开发并发度生效**：AI 开发 loop 按生效的「AI 开发并发度」限制同时在途的开发子代理数（并发位信号量机制不变）——在途已达 N 时 `atb loop next` 拒绝领取并说明「并发已满（在途 X/并发度 N）」；`atb loop check` 的在途提示「在途 X/并发度 N」按生效值展示；`atb loop prompt` 生成的调度提示词中「同一项目至多 N 个开发子代理同时在途」按生效值生成（N=1 时该行按现行口径省略）。

##### SC-09 开发并发度 = 10：核对与调度提示词按 10

- 对应规格：SPEC-05（开发 loop 门闸与提示）。
- 输入：内存 Git 世界 4 条已计划条目；种子任务设置 `concurrency: { refine: 3, develop: 10 }`（无派发设置旧值——任务设置优先生效）。
- 操作：w1、w2 依次 `atb loop next --json` 预留并认领（保持在途运行态）；`atb loop check --json` 核对；`atb loop prompt` 读取调度提示词。
- 预期 1：w1 / w2 均领取成功且条目不同。
- 预期 2：check 提示含「在途 2/并发度 10」。
- 预期 3：提示词含「同一项目至多 10 个开发子代理同时在途」。
- 实际文件/方法：scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs · testDevConcurrencyTenShowsInCheckAndPrompt。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs",
  "method": "testDevConcurrencyTenShowsInCheckAndPrompt"
}
```

##### SC-10 开发并发度 = 1：串行领取且上报即合回

- 对应规格：SPEC-05（开发 loop 门闸低段）、SPEC-06（=1 串行口径：上报即合回）。
- 输入：内存 Git 世界 2 条已计划条目；种子任务设置 `concurrency: { refine: 3, develop: 1 }`。
- 操作：w1 `loop next` 领取；w2 `loop next` 再领取；w1 走完整上报周期（claim → 工作区写实现文件 → report → run receipt reported）；比对 dev HEAD 与待合回计数。
- 预期 1：w1 领取成功。
- 预期 2：w2 领取被拒（并发已满/实施互斥占用，无条目可领）。
- 预期 3：w1 上报回执后 dev HEAD 前进（上报即自动合回），待合回计数为 0。
- 实际文件/方法：scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs · testDevConcurrencyOneSerialClaimAndAutoMerge。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs",
  "method": "testDevConcurrencyOneSerialClaimAndAutoMerge"
}
```

### SPEC-06 开发并发度 = 1 的串行口径

**SPEC-06 开发并发度 = 1 的串行口径**：AI 开发并发度设为 1 时回到 REQ-20261212-001 之前的串行口径——同一时间只允许一个开发子代理在途（第二个领取被拒），且上报即自动合回 dev（不进入「延迟合回」），与并发 >1 时「上报只登记待合回、由合回子代理串行合回」相区分。

豁免专用用例：SC-10（见 SPEC-05 条目）在并发度 = 1 的同一条运行序列里同时断言「第二个领取被拒」与「上报即自动合回 dev、待合回清零」两个结果面——门闸低段与串行合回口径是同一场景不可拆分的两个断言，两规格共用一条用例，统计只计一次。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs",
  "method": "testDevConcurrencyOneSerialClaimAndAutoMerge"
}
```

### SPEC-07 缺省与异常回退

**SPEC-07 缺省与异常回退**：从未保存并发度时两路均按默认 3 生效（存量项目行为不变）；任务设置里并发度分区损坏（形态非法或越界，如字符串、0、99）时读取按默认 3 回退，领取与展示不受影响、不报错；存量派发设置里的旧 `codex.devConcurrency`（1～3）在任务设置并发度未保存时继续生效（维持现状），两处都未设置按 3；实现需同步放宽旧通道的开发并发度校验上限至 10，避免设置模块保存的 4～10 被旧校验拒绝或回退。

豁免专用用例：缺省 3/3 与损坏形态回退由 SC-05（见 SPEC-02 条目）一并覆盖——SC-05 的两个断言面（从未保存透出缺省、脏形态回退缺省）即本规格前两段的直接核验，统计只计一次；旧派发设置值兼容段为存量护栏行为（UC-02），今日行为即成立、无可观测新行为差异，不登记红灯用例。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs",
  "method": "testConcurrencyLoadDefaultsAndCorruptFallback"
}
```

## 护栏用例（不登记，实现时不得回归）

- 缺省门闸 3/3：开发侧由 `scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs` SC-01（无任何设置时 3 在途 / 第 4 个拒绝）守护；分析侧缺省 3 由既有分析 loop 用例族守护。
- 存量派发设置旧值兼容（UC-02）：`scripts/tests/lib/batch-util.mjs` f_openTask 为 16 个「AI 开发」面板用例种 `codex.devConcurrency: 1`，`bin/agent` 8 个收口用例显式种 1——回退链（任务设置缺省 → 派发设置旧值 → 3）保留后这些用例必须原样通过；实现若丢回退链会立即大面积红灯。
