# 测试用例 — REQ-20261214-004 设置模块中提供 ATB V1 和 V2 模式开关

## 用例统计

- 总数：13 个可执行用例（全部为本单新行为的红灯用例，实现前应失败；护栏断言并入各用例，不单独登记）。
- 规格维度与用例：
  - SPEC-01 模式默认按项目依赖推导，读取设置时带出：SC-01。
  - SPEC-02 设置页「任务流程」面板提供模式分区与说明：SC-02。
  - SPEC-03 保存人工指定模式并可改回跟随：SC-03、SC-04、SC-05。
  - SPEC-04 切换模式自动创建配套代办需求：SC-06、SC-07、SC-08、SC-09、SC-10。
  - SPEC-05 生效模式驱动 AI 任务装配与门槛：SC-11、SC-12、SC-13。
- 涉及文件与方法：
  - `scripts/tests/ui/setting/litenvi-mode-settings-req-20261214-004.test.mjs`：`test_SC_01_模式默认按项目依赖推导并随读取带出`（SC-01）、`test_SC_02_任务流程面板渲染模式分区说明与生效标注`（SC-02）、`test_SC_03_保存人工指定V2落盘并刷新回显`（SC-03）、`test_SC_04_非法litenvi载荷整体拒绝不落半截配置`（SC-04）、`test_SC_05_人工指定后改回跟随依赖恢复清单推导`（SC-05）。
  - `scripts/tests/ui/setting/litenvi-mode-requirement-req-20261214-004.test.mjs`：`test_SC_06_无依赖项目切V2自动创建引入代办`（SC-06）、`test_SC_07_有依赖项目切V1自动创建移除代办`（SC-07）、`test_SC_08_一致时保存不创建且打开页面零创建`（SC-08）、`test_SC_09_代办创建失败反馈原因且模式已保存可重试`（SC-09）、`test_SC_10_混合技术栈项目的引入代办判定覆盖两栈`（SC-10）。
  - `scripts/tests/ui/setting/litenvi-mode-prompt-req-20261214-004.test.mjs`：`test_SC_11_无依赖项目指定V2后分析提示词按v2装配`（SC-11）、`test_SC_12_有依赖项目指定V1后分析提示词按v1装配`（SC-12）、`test_SC_13_无依赖项目指定V2后分析领取创建工作区`（SC-13）。
- 入口与分区：UI 分区（`uiTest.startup` 为 `atb serve`，首页 `/`）。三个文件均经 `scripts/tests/lib/lite-board.mjs`（`i_openBoard` / `i_openSettings`，见 `scripts/tests/lib/setting_util.mjs`）打开真实看板与设置页：页面行为从设置页「任务流程」面板真实控件触发；接口形态经任务页同一 HTTP 通道（`GET/POST /api/tasks/settings`、`POST /api/new`、`POST /api/refine/create`）触发；领取装配经模拟 Agent（`scripts/tests/lib/mock-agent.mjs`）走真实 CLI `refine next`。独立观测面：内存卷 `<板根>/runtime/tasks/settings.json`（模式落盘）、`data/requirements/` 条目目录与 `runtime/status/<单号>.json`（代办落盘）、`fixture.requests` 请求账本（创建与保存请求）。
- 单号生成口径：代办需求的生产单号按运行当天日期与按日计数器生成，用例先从页面反馈捕获真实单号再断言落盘事实，不硬断言具体编号。
- 用例影响及变更说明（保留 / 修改 / 新增 / 删除）：
  - 新增 13 个红灯用例（上表 SC-01～SC-13，一一对应具名方法）。
  - 保留（既有用例核查）：本单为加法——未人工指定时「清单推导」口径与现行 `i_litenviEnabledFromManifest` 完全一致；任务设置此前把 litenvi 键按未知分区忽略，新增分区不改变既有分区的读取、保存与归一口径。已核查的既有用例范围：`ui/setting/` 全部设置用例（settings.test.mjs、settings-layout-req-20261031-001、settings-layout-retry、scheduled-release-req-20261210-013、settings-release-target-*、settings-target-project-isolation、litenvi-req/litenvi-bug-doc/litenvi-test-scope-req-20261031-001）与 `ui/tasks/refine-agent.test.mjs`——既有用例均按字段断言而非整份 settings 对象比对（`scheduled-release` 用例的 deepEqual 只针对 `scheduledRelease` 分区对象），设置页布局用例计数的是左栏导航面板数（5 个，本单在「任务流程」面板内部加分区、不加导航面板）；litenvi-req 的 SC-LITENVI-01～06 断言的是「无人工指定」时的清单推导行为，与本单默认口径一致。结论：既有用例全部保留、无需修订。

## 场景登记

- SCEN-01 混合技术栈项目（Node 与 Swift 清单并存）的引入代办判定同时覆盖两栈依赖：SC-10 以保存响应的 litenviResult 草稿断言 litenvi-node、atb-eslint-plugin、litenvi-swift 三者齐备（对应：SPEC-04 SC-10）。
- SCEN-02 人工指定后改回「跟随项目依赖」：人工指定值被清除，生效模式与来源回到按清单推导，清单已声明依赖的项目恢复 V2（对应：SPEC-03 SC-05）。
- SCEN-03 人工指定 V2 后 AI 任务装配立即跟随生效值（无需等待清单变化）：SC-11 覆盖提示词装配、SC-13 覆盖领取创建条目工作区——两处共同证明生效模式（而非清单）是装配依据（对应：SPEC-05 SC-11、SC-13）。

## 未覆盖范围

- UC-01 AI 开发侧提示词（批量开发 loop）的 V1/V2 装配逐字断言：开发与分析提示词经同一装配函数按生效模式注入指引，SC-11／SC-12 已覆盖「生效值驱动装配」的行为事实；开发侧单独逐字断言属同源复述。（结论：不处理——装配入口同源，开发侧行为由实现评审与开发阶段用例把关，本单不重复设用例）
- UC-02 V2→V1 后已停放条目工作区的清理与复用策略：本单只决定「领取分析时是否新建工作区」，工作区生命周期（停放／合回／清理）沿 REQ-20261125-005 既有机制，本单不新增清理行为。（结论：不处理——既有机制已覆盖，另立条目才有行为变化）
- UC-03 同方向重复保存的代办去重：SPEC-04 口径为「每次保存按方向判定创建一条」，重复保存产生的重复条目用户可在看板删除；不做隐式去重以保持行为可预期。（结论：不处理——行为已在规格写明为不去重，如需去重另立条目）

## 具体用例

### SPEC-01 模式默认按项目依赖推导，读取设置时带出

模式默认按项目依赖推导，读取设置时带出：用户未人工指定模式时，ATB 按项目清单推导当前生效模式——清单已声明对应技术栈的 litenvi 家族依赖（Node 看 package.json 的 dependencies 或 devDependencies 是否含 litenvi-node，Swift 看 Package.swift 是否以 SwiftPM 声明 litenvi-swift，项目本身就是对应 litenvi 库时同样算已声明）即生效 V2，未声明或清单缺失、损坏时生效 V1，推导口径与现行一致；读取任务设置（GET /api/tasks/settings）的设置数据带出 litenvi 分区：enabled 为人工指定值（true=V2、false=V1、null=跟随依赖，从未人工指定即 null）、mode 为当前生效模式（v1 或 v2）、source 标注当前生效值来源（manifest=按项目依赖推导、manual=人工指定）。

##### SC-01 两种清单形态的默认模式随读取带出

前置数据：内存世界一 package.json 只声明普通依赖（express），世界二声明 litenvi-node。
真实入口：GET /api/tasks/settings（任务页同一 HTTP 通道）。
预期：两世界均返回 litenvi 分区且 enabled=null、source=manifest；世界一 mode=v1、世界二 mode=v2。当前红灯原因：任务设置没有 litenvi 分区，设置数据不带出模式三态。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-settings-req-20261214-004.test.mjs","method":"test_SC_01_模式默认按项目依赖推导并随读取带出"}
```

### SPEC-02 设置页「任务流程」面板提供模式分区与说明

设置页「任务流程」面板提供模式分区与说明：设置页「任务流程」面板在「测试运行器」分区之后新增「V1 / V2 模式」分区——三个单选项「跟随项目依赖（默认）」「V1（仅文档完善）」「V2（litenvi 测试驱动）」，以「当前生效：」标注当前生效模式与来源（如「当前生效：V1（按项目依赖推导）」），并提供「V1 / V2 模式说明」折叠说明，把两者的原理、差异与要求约束讲清楚：V1 的原理是 AI 分析只补条目文档、AI 开发先补用例跑红再实现，不要求项目引入任何 litenvi 依赖；V2 的原理是 AI 分析直接产出可执行红灯用例、AI 开发按已确认用例实现，验证以 lint 静态扫描加本单关联用例为准，要求项目已引入对应技术栈的 litenvi 家族依赖与 lint 规则库（Node 为 litenvi-node 与 atb-eslint-plugin，经 npm 安装）；未识别到 Node / Swift 技术栈的项目不在看板内自行安装依赖，按技能文件指引处理并明确报告。

##### SC-02 任务流程面板渲染模式分区、生效标注与说明折叠

前置数据：package.json 未声明 litenvi-node（清单推导 V1）。
真实入口：设置页「任务流程」面板（浏览器页面操作）。
预期：分区出现三个单选（follow/v1/v2）且默认选中跟随依赖；#lvEffective 标注「当前生效：V1（按项目依赖推导）」；说明折叠包含「只补条目文档」「红灯用例」「atb-eslint-plugin」事实词；#lvSave 与 #lvStatus 就位。当前红灯原因：面板没有模式分区。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-settings-req-20261214-004.test.mjs","method":"test_SC_02_任务流程面板渲染模式分区说明与生效标注"}
```

### SPEC-03 保存人工指定模式并可改回跟随

保存人工指定模式并可改回跟随：在分区中选择 V1、V2 或「跟随项目依赖」后点「保存」，服务端沿用任务设置既有 litenvi 分区形态持久化人工指定值（enabled：true=V2、false=V1、null=跟随依赖；litenvi 分区缺省时保値，enabled 非布尔值时整体拒绝、不产生半截配置，其他分区不受影响），保存响应带出归一后的设置；保存成功后再次读取按人工指定值回显与生效，选择「跟随项目依赖」即清除人工指定、回到按清单推导；草稿变更时状态区提示「有未保存的更改」，保存成功就近反馈「已保存」。

##### SC-03 保存人工指定 V2：载荷、落盘、回读与刷新回显

前置数据：package.json 未声明 litenvi-node。
真实入口：设置页点选 V2 → 状态区提示未保存 → 点 #lvSave → 刷新页面。
预期：恰一次 POST /api/tasks/settings 且载荷为 `{litenvi:{enabled:true}}`；settings.json 的 litenvi.enabled=true；回读 source=manual、mode=v2；刷新后回显 V2。当前红灯原因：服务端忽略 litenvi 键、面板无分区。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-settings-req-20261214-004.test.mjs","method":"test_SC_03_保存人工指定V2落盘并刷新回显"}
```

##### SC-04 非法 litenvi 载荷整体拒绝不落半截配置

前置数据：package.json 未声明 litenvi-node。
真实入口：POST /api/tasks/settings 携带 `{litenvi:{enabled:'yes'}}`，随后 GET 回读。
预期：保存请求返回 400；回读 litenvi 分区 enabled 仍为 null（未写入半截值）。当前红灯原因：服务端忽略 litenvi 键返回 200。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-settings-req-20261214-004.test.mjs","method":"test_SC_04_非法litenvi载荷整体拒绝不落半截配置"}
```

##### SC-05 人工指定后改回跟随依赖恢复清单推导

前置数据：package.json 已声明 litenvi-node（清单推导 V2），先 POST 保存 enabled=false。
真实入口：POST /api/tasks/settings 保存 `{litenvi:{enabled:null}}`（跟随依赖）。
预期：改回后 enabled=null、mode 回到 v2、source 回到 manifest。当前红灯原因：服务端忽略 litenvi 键，保存响应不带出分区。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-settings-req-20261214-004.test.mjs","method":"test_SC_05_人工指定后改回跟随依赖恢复清单推导"}
```

### SPEC-04 切换模式自动创建配套代办需求

切换模式自动创建配套代办需求：保存后按方向判定需要代办时，保存响应带出 litenviResult（needsRequirement 为 add、remove 或 null，requirementDraft 含 title 与 description），看板随即经既有公开创建通道（POST /api/new，与「新建需求」表单同接口）自动创建对应需求条目，无需用户另行操作——需引入时创建「引入 litenvi 测试基建」需求（内容按检测到的技术栈写明要添加的依赖：Node 栈为 litenvi-node 与 atb-eslint-plugin、按 npm 最新正式版本引入，Swift 栈为 litenvi-swift、按 SwiftPM 引入，混合栈两者都写明），需移除时创建「移除 litenvi 测试基建」需求（内容按技术栈写明要移除的依赖）；生效模式与清单一致时 needsRequirement 为 null、不创建；代办只在保存时判定，打开设置页或读取设置不产生任何创建；创建结果在分区内就近展示（成功显示「已创建需求条目 <单号>」，失败显示「创建失败：<原因>」并出现「重试创建」按钮，点击按上次判定再次发起创建）；创建失败不回滚已保存的模式。

##### SC-06 无依赖项目切 V2 自动创建引入代办并真实落盘

前置数据：package.json 未声明 litenvi-node，需求目录为空。
真实入口：设置页点选 V2 → 点 #lvSave → 等分区成功反馈并捕获真实单号。
预期：恰一次 POST /api/new（type=req，内容含 litenvi-node、atb-eslint-plugin 与「最新」）；以捕获单号核验条目目录恰一个、状态文件 submitted；settings.json enabled=true。当前红灯原因：面板无分区，保存与创建链路不存在。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-requirement-req-20261214-004.test.mjs","method":"test_SC_06_无依赖项目切V2自动创建引入代办"}
```

##### SC-07 有依赖项目切 V1 自动创建移除代办

前置数据：package.json 已声明 litenvi-node。
真实入口：设置页点选 V1 → 点 #lvSave → 等分区成功反馈并捕获真实单号。
预期：恰一次 POST /api/new（type=req，内容含「移除」与 litenvi-node、atb-eslint-plugin）；状态文件 submitted；settings.json enabled=false。当前红灯原因：面板无分区。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-requirement-req-20261214-004.test.mjs","method":"test_SC_07_有依赖项目切V1自动创建移除代办"}
```

##### SC-08 生效模式与清单一致时保存零创建；打开页面零创建

前置数据：package.json 已声明 litenvi-node（清单推导 V2）。
真实入口：打开设置页核验生效标注，再显式点选 V2 → 点 #lvSave。
预期：打开页面零创建请求；#lvEffective 标注「当前生效：V2（按项目依赖推导）」；一致保存后仍零创建；回读 source=manual、mode=v2。当前红灯原因：面板无分区、无生效标注。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-requirement-req-20261214-004.test.mjs","method":"test_SC_08_一致时保存不创建且打开页面零创建"}
```

##### SC-09 代办创建失败反馈原因且模式不回滚，重试创建成功

前置数据：package.json 未声明 litenvi-node；注入故障 POST /api/new 一次 400「标题不能为空」。
真实入口：设置页点选 V2 → 点 #lvSave → 等失败反馈 → 点 #lvRetry。
预期：失败反馈带服务端原因、需求目录不新增；settings.json enabled=true（模式不回滚）；重试后恰一个条目（与反馈单号一致）。当前红灯原因：面板无分区。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-requirement-req-20261214-004.test.mjs","method":"test_SC_09_代办创建失败反馈原因且模式已保存可重试"}
```

##### SC-10 混合技术栈项目的引入代办判定覆盖两栈（场景 SCEN-01）

前置数据：package.json（未声明 litenvi-node）与 Package.swift（未声明 litenvi-swift）并存。
真实入口：POST /api/tasks/settings 保存 `{litenvi:{enabled:true}}`。
预期：保存响应带出 litenviResult，needsRequirement='add'，requirementDraft 内容同时写明 litenvi-node、atb-eslint-plugin、litenvi-swift。当前红灯原因：保存响应无 litenviResult。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-requirement-req-20261214-004.test.mjs","method":"test_SC_10_混合技术栈项目的引入代办判定覆盖两栈"}
```

### SPEC-05 生效模式驱动 AI 任务装配与门槛

生效模式驱动 AI 任务装配与门槛：AI 分析与 AI 开发的提示词、领取指引及配套门槛按当前生效模式装配——生效 V2 时给出对应技能（atb-refine / atb-dev）的 v2 与技术栈文件路径等 litenvi 指引，分析领取创建条目独立工作区、完善回执按红灯用例核验；生效 V1 时给 v1 路径、不要求引入 litenvi 依赖，分析仅补条目文档、领取不创建工作区、完善回执不作红灯核验；人工指定模式后无需等待清单变化，下一次创建的分析 / 开发任务即按新生效模式装配。

##### SC-11 无依赖项目指定 V2 后分析提示词按 v2 装配

前置数据：package.json 未声明 litenvi-node，一条已接受需求；POST 保存 enabled=true。
真实入口：POST /api/refine/create（任务页同一公开入口）读调度提示词。
预期：提示词给出 atb-refine/v2.md 与 tech/node.md 路径，不残留「需求只补 README」。当前红灯原因：指定被忽略，提示词仍按清单 v1 装配。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-prompt-req-20261214-004.test.mjs","method":"test_SC_11_无依赖项目指定V2后分析提示词按v2装配"}
```

##### SC-12 有依赖项目指定 V1 后分析提示词按 v1 装配

前置数据：package.json 已声明 litenvi-node，一条已接受需求；POST 保存 enabled=false。
真实入口：POST /api/refine/create 读调度提示词。
预期：提示词给出 atb-refine/v1.md、不再给 v2.md 与 tech 路径，保留「需求只补 README」。当前红灯原因：指定被忽略，提示词仍按清单 v2 装配。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-prompt-req-20261214-004.test.mjs","method":"test_SC_12_有依赖项目指定V1后分析提示词按v1装配"}
```

##### SC-13 无依赖项目指定 V2 后分析领取创建工作区（场景 SCEN-03）

前置数据：package.json 未声明 litenvi-node，一条已接受需求；POST 保存 enabled=true 并开出分析一轮。
真实入口：模拟 Agent 经真实 CLI 执行 `refine next`。
预期：领取结果带条目工作区（worktree.path）且工作区目录真实创建。当前红灯原因：指定被忽略，按清单 v1 领取、无工作区。

```code-ref-js
{"path":"scripts/tests/ui/setting/litenvi-mode-prompt-req-20261214-004.test.mjs","method":"test_SC_13_无依赖项目指定V2后分析领取创建工作区"}
```
