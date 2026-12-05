# 测试用例 — REQ-20261204-008 AI 测试上报状态为已测试、测试中

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

**总数：8 条，全部为本轮新登记的红灯用例（已真实执行，8 红 0 绿 0 跳过）。** 本条目此前没有任何用例（登记模板），没有受影响的既有用例，无需修订清单。

| 规格 | 用例 | 文件 · 方法 |
| ---- | ---- | ---- |
| SPEC-01 状态标记下发 | SC-01、SC-02、SC-03 | scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs（3 个具名 test） |
| SPEC-02 看板卡片徽标 | SC-04 | 同上 |
| SPEC-03 详情徽标三态 | SC-05 | 同上 |
| SPEC-04 详情提示条三态 | SC-06、SC-08 | 同上 |
| SPEC-05 已测试条目过滤 | SC-07 | scripts/tests/ui/tasks/test-state-filter-req-20261204-008.test.mjs |

- 测试入口（ui 分区）：两份用例都经 lite-board 装配真实启动命令（`atb serve`，bin 声明 scripts/atb.mjs）并导航到业务首页 `http://127.0.0.1:<动态端口>/`；helper 链：scripts/tests/lib/lite-board.mjs（litenvi 四门面内存卷 + CLI 装配）→ req-selectors.mjs（档位与抽屉操作）；SC-07 另经 litenvi-node/lite-child_process.mjs 以虚拟子进程执行真实 atb CLI（与调度会话同边界）。端口来自装配预检，不硬编码。
- 运行命令（本条目用例，限定范围）：`node --test scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs scripts/tests/ui/tasks/test-state-filter-req-20261204-008.test.mjs`。当前结果：8 条全部红灯（失败点均为本单未实现行为：testState 字段不下发、徽标恒为「待测试」、提示条恒为上报文案、词典无新词条）。
- lint 命令：`npx eslint scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs scripts/tests/ui/tasks/test-state-filter-req-20261204-008.test.mjs`（项目 eslint.config.mjs 真实规则，当前 0 错误 0 警告，已实际执行）。
- 用例影响：全新登记，无保留 / 修改 / 删除的既有用例。
- 护栏说明（不登记口径）：以下行为在当前实现下已经成立，登记即绿、违反「只登记新行为红灯」门槛，护栏不单独登记——testState 缺省（无运行记录、failed / interrupted 运行、重新上报后不带字段，SPEC-01 推导规则的其余分支）；账本缺失或 run.json 损坏时按无记录降级；非 Git 项目 done 的 merge=skipped 形态（与 committed 同分支）；队列既有过滤原因文案与指定领取拒绝文案（atb test next / check 既有行为，SC-07 已作为绿色断言段守护）。这些由开发实现后随 AI 测试轮或人工核对覆盖。
- 未覆盖范围：merge=deferred（定时测试运行中合回延后）形态未单独用例（与 merge=failed 同为「done 且非 committed/skipped → testing」分支，SC-02 覆盖该分支的 failed 形态）；英文词条的逐一核对只覆盖徽标与提示条两处新文案（SC-08），其余新增悬停 title 的英文未断言；ui-demo.html 是界面设计演示，不参与断言。

## 具体用例

### SPEC-01 状态标记下发（服务端）：前置为看板服务已运行且项目里有条目；系统在处理 GET /api/board 与 GET /api/item/<编号> 时，按 AI 测试运行账本（runtime/test/runs 下该条目最新一条运行记录）给「开发中且已上报」的条目装配 testState 字段——最新运行在途（phase 为 reserved），或已核验但合回未完成（phase 为 done 且 merge.status 不是 committed 或 skipped），且运行的上报时间与条目当前上报时间一致，此时 testState 为 testing；最新运行已完成合回（phase 为 done 且 merge.status 为 committed 或 skipped）且上报时间一致，此时 testState 为 tested；条目没有运行记录、最新运行已失败（failed）或已释放（interrupted）、上报时间已变化（人工重新上报）、或条目不在待测试家族（状态不是开发中或没有上报标记）时，响应里不带 testState 字段；详情接口的下属 bugs 数组按同样规则逐项装配 testState。

规格推导：testState 是前端三态展示的数据契约，与队列过滤（f_holdReason）读同一份运行账本事实，二者不能分叉。观测点为公开只读接口载荷本身；运行账本作为输入边界按初始数据播种（与既有面板用例同口径），不预置接口结果。

#### 正常流程

##### SC-01 看板接口按运行账本下发 testState

- 对应规格：SPEC-01（board 端点的三态判定）。
- 前置与输入：三条待测试条目——A 无运行记录、B 有在途运行（phase=reserved）、C 有已合回完成运行（phase=done 且 merge=committed），运行的上报时间与各自条目当前上报时间一致。
- 操作：打开看板页面后 GET /api/board。
- 预期：A 不带 testState 字段；B 的 testState 为 testing；C 的 testState 为 tested。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs","method":"test_spec01_sc01_看板接口按运行账本下发_testState"}
```

##### SC-03 详情接口下属 bugs 逐项装配 testState

- 对应规格：SPEC-01（item 端点的下属 bugs 数组同口径）。
- 前置与输入：需求 R（已上报、无运行）嵌套下属 Bug B1（已上报、有已合回完成运行）。
- 操作：GET /api/item/<R>。
- 预期：bugs 数组里 B1 的 testState 为 tested；B1 的 id、status 等既有字段保持原值。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs","method":"test_spec01_sc03_详情接口下属_bugs_逐项装配_testState"}
```

#### 异常流程

##### SC-02 合回未完成的条目仍是 testing

- 对应规格：SPEC-01（「已核验但合回未完成」分支，异常收尾不提前报已测试）。
- 前置与输入：条目 D 有 phase=done 且 merge.status=failed 的运行记录，上报时间与当前上报一致；对照条目 C 为 merge=committed。
- 操作：GET /api/board。
- 预期：D 的 testState 为 testing（与 C 的 tested 可区分）；该分支同时覆盖 merge=deferred / null 形态的判定口径。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs","method":"test_spec01_sc02_合回未完成的条目仍是_testing"}
```

### SPEC-02 看板卡片徽标（前端）：前置为看板列表已加载且条目在「待测试」档；前端按 /api/board 的 testState 渲染条目卡片——testState 为 testing 时显示「测试中」徽标（信息蓝胶囊，悬停说明 AI 测试进行中），为 tested 时显示「已测试」徽标（完成绿胶囊，悬停说明等待人工测试并确认完成），都没有时不显示徽标（「待测试」由档位名表达）；徽标随 2 秒轮询自动更新，不改变条目状态机的任何状态。

规格推导：徽标是纯展示派生，不改状态机；轮询更新经 SC-07 的「领取后不刷新页面出现徽标」验证。

#### 正常流程

##### SC-04 待测试档卡片按状态显示徽标

- 对应规格：SPEC-02（徽标显示、配色与悬停说明）。
- 前置与输入：A（无运行）、B（在途）、C（已合回）三条待测试条目；切到「待测试」档。
- 操作：观察三张卡片的徽标区，悬停查看说明。
- 预期：A 无徽标；B 显示「测试中」信息蓝胶囊（info-flag），悬停说明为「AI 测试进行中：AI 测试子代理正在对照规格补用例」；C 显示「已测试」胶囊，悬停说明为「AI 测试已完成：等待人工测试并确认完成」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs","method":"test_spec02_sc04_待测试档卡片按状态显示徽标"}
```

### SPEC-03 详情徽标三态（前端）：前置为打开条目详情抽屉；抽屉头部的「待测试」标记按 testState 显示「待测试」「测试中」「已测试」三种文案（紫 / 信息蓝 / 完成绿），下属 Bug 行的同款标记按每个 Bug 自己的 testState 显示同样三种文案，无 testState 时显示「待测试」。

规格推导：头部与 Bug 行的标记复用同一渲染出口（现 f_testFlagHtml 位置）；Bug 行逐 Bug 独立判断，不随父需求状态联动。

#### 正常流程

##### SC-05 详情头部与下属 Bug 行徽标三态

- 对应规格：SPEC-03（头部与下属 Bug 行三态）。
- 前置与输入：在途条目 B；已合回条目 C 嵌套两个 Bug——B1 在途、B2 已合回。
- 操作：依次打开 B、C 的详情抽屉。
- 预期：B 头部标记「测试中」；C 头部标记「已测试」；C 的下属 Bug 行分别显示「测试中」（B1）与「已测试」（B2）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs","method":"test_spec03_sc05_详情头部与下属_Bug_行徽标三态"}
```

### SPEC-04 详情提示条三态（前端）：前置为打开已上报且未完成的条目详情抽屉；提示条按 testState 区分——testing 显示「⚑ AI 测试进行中：AI 测试子代理正在对照规格补用例。」（信息蓝 notice），tested 显示「⚑ AI 测试已完成，请人工测试并确认完成。」（完成绿 notice），无 testState 维持现状「⚑ Agent 已上报完成，请人工测试。」。

规格推导：提示条是详情页第一眼信息，三态文案与徽标一致；新增中文文案必须配英文词条（README 界面设计的中英文对照表），SC-08 验证语言切换。

#### 正常流程

##### SC-06 详情提示条按状态切换文案

- 对应规格：SPEC-04（三种提示条文案与配色）。
- 前置与输入：A（无运行）、B（在途）、C（已合回）三条待测试条目。
- 操作：依次打开 A、B、C 的详情抽屉看提示条。
- 预期：A 维持「⚑ Agent 已上报完成，请人工测试。」；B 显示「⚑ AI 测试进行中：AI 测试子代理正在对照规格补用例。」且为 notice info；C 显示「⚑ AI 测试已完成，请人工测试并确认完成。」且为 notice ok。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs","method":"test_spec04_sc06_详情提示条按状态切换文案"}
```

##### SC-08 新增文案切换英文后有翻译

- 对应规格：SPEC-04（主分组：新增文案的中英文同步）；关联 SPEC-02 / SPEC-03 的徽标文案。
- 前置与输入：B（在途）、C（已合回）两条待测试条目；词典按 README 界面设计表补「测试中 → Testing、已测试 → Tested」及两条提示条英文。
- 操作：点顶栏语言按钮切换英文，看待测试档卡片徽标与 C 详情提示条。
- 预期：B 徽标显示 Testing、C 显示 Tested；C 提示条显示「⚑ AI testing finished: please test manually and confirm completion.」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-state-board-req-20261204-008.test.mjs","method":"test_spec04_sc08_新增文案切换英文后有翻译"}
```

### SPEC-05 已测试条目过滤（队列）：前置为项目里存在已完成 AI 测试或合回待处理的条目；系统执行 AI 测试领取与队列核对（atb test next 自动领取与指定领取、atb test check 的计数、看板 AI 测试面板的队列分区）时，已完成 AI 测试与合回待处理的条目不进可领队列——自动领取跳过它们并在暂不可领清单标注「本次上报已做过 AI 测试」（合回待处理的标注合回待处理原因），指定领取带编号与原因拒绝；同一时刻看板按 SPEC-02 与 SPEC-03 把它们呈现为「已测试」或「测试中」；人工重新上报（上报时间变化）后条目回到可领队列且徽标清除（回到「待测试」）。

规格推导：过滤本身是既有行为（test-store 的可领判定），本轮收编为规格并用绿色断言段守护；红的部分是「看板呈现与队列口径一致」——已测试条目显示「已测试」徽标、在途条目显示「测试中」且随轮询更新。

#### 正常流程

##### SC-07 领取跳过已测试条目且看板状态一致

- 对应规格：SPEC-05（过滤 + 呈现一致性）。
- 前置与输入：条目 T 有已合回完成运行（testState 应为 tested）、条目 U 无运行记录；T 上报早于 U。
- 操作：打开看板待测试档 → CLI `atb test check --json` 核对计数 → CLI `atb test next --by qa-refine-8 --json` 领取 → 不刷新页面观察徽标与接口。
- 预期：T 卡片显示「已测试」徽标、U 无徽标；check 计数为待测试 2、可领 1；next 领到 U 而非更早上报的 T；领取后 U 卡片经 2 秒轮询出现「测试中」徽标、T 保持「已测试」；/api/board 里 T 的 testState 为 tested、U 为 testing。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-state-filter-req-20261204-008.test.mjs","method":"test_spec05_sc07_领取跳过已测试条目且看板状态一致"}
```

#### 异常流程

异常分支不设独立登记用例：重新上报回退、failed / interrupted 回退与既有跳过原因文案在当前实现下已成立，登记即绿（护栏不登记口径，见用例统计），SC-07 的绿色断言段已实际执行守护计数与跳过领取。
