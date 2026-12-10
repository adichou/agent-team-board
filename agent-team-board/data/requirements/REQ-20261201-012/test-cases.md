# 测试用例 — REQ-20261201-012 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本单一共登记 40 条新行为用例（SC-01～SC-40），全部是真实黑盒用例。SC-01～SC-10 在首轮分析时登记、当时为红灯；SC-11～SC-15 是开发核查后补写的「终止本轮」专用用例（见「待补用例」），登记时为红灯并暴露出实现与规格不符，r3 开发修正实现后转绿；SC-16～SC-20 是第三轮分析补写的回归用例，守住「与批次无关的登记条目、初始化看板入口照常可用」（见下方「第三轮分析：登记与初始化入口回归」），登记时为红灯（开发提交 `26c602fe` 的一处真实回归），r4 开发补回被误删的导入后转绿；SC-21～SC-26 是按规格映射要求补登记的六条专用用例（2026-12-04 落库），登记时五绿一红——SC-26 实测出「重复启动未被拒绝」（SPEC-03-2 未实现），r5 开发补上拦截后转绿。SC-27～SC-40 是 AI 测试（QA，run-20261206-121720-95d7，2026-12-06）对照规格与头脑风暴补写的 14 条路径分支用例，登记时实测 10 绿 4 红（SC-35、SC-37、SC-38、SC-39 红，现象见各用例说明），r6 开发补齐四处实现后 40 条全部转绿（见「运行命令与当前结果」r6 行）。规格共 27 项（含父项与子项），其中 23 项有专用用例，4 项没有专用用例、复用已登记的用例引用或由既有绿灯用例间接覆盖（见各规格条目下的说明与「待补用例」）。

| 维度 | 用例 | 数量 | 文件 |
| --- | --- | --- | --- |
| 开发 loop 领取 / 队列（SPEC-01、03、04、05、08） | SC-01、SC-02、SC-03、SC-04、SC-07、SC-09 | 6 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs |
| 批次入口下线与提示词（SPEC-06、07） | SC-05、SC-06 | 2 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs |
| 分析 loop 领取（SPEC-02） | SC-08 | 1 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs |
| 终止本轮——命令行（SPEC-03-4） | SC-11、SC-12 | 2 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs |
| 面板 loop 视图（SPEC-06-2） | SC-10 | 1 | scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs |
| 终止本轮——面板二次确认与再开一轮（SPEC-03-4） | SC-13、SC-14、SC-15 | 3 | scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs |
| 与批次无关的既有入口——命令行（SPEC-05-2） | SC-16、SC-17、SC-18 | 3 | scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs |
| 与批次无关的既有入口——页面（SPEC-05-2） | SC-19、SC-20 | 2 | scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs |
| 旧批次账本 / 在途 / 分析挂起不重复领取——命令行（SPEC-11-1、01-3、02-1） | SC-21、SC-22、SC-24 | 3 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs |
| 其余旧 batch 子命令迁移提示（SPEC-06） | SC-23 | 1 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs |
| 队列空 / 重复启动被拒——面板（SPEC-03-1、03-2） | SC-25、SC-26 | 2 | scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs |
| 定时任务避让（SPEC-09）、合回互斥（SPEC-10）、存量数据（SPEC-11）、分析失败条目（SPEC-02-2） | 无专用用例 | 0 | 见各条目说明 |
| AI 测试补写——命令行（已认领跳过 / 损坏条目 / 失败再领 / 在途核对 / 重复终止 / 脏工作区 / 长队列 / 旧账本零变化 / 分析记录 / 新接受即领） | SC-27、SC-28、SC-29、SC-30、SC-31、SC-32、SC-33、SC-34、SC-35、SC-36 | 10 | scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs |
| AI 测试补写——面板（读取中 / 读取失败 / 复制调度提示词 / 分析分区） | SC-37、SC-38、SC-39、SC-40 | 4 | scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs |

**用例影响（人工已确认下线条目依赖）**：SC-04 保留 B 已计划、A 未验收与存量 dependsOn 装配。scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs 的原 test_SC_04_只剩依赖未验收条目时返回_stop_blocked 改为 test_SC_04_存量依赖不阻止领取，预期领取 B 并写入对应运行记录。随 SPEC-01 验证。执行 node --test --test-name-pattern=SC-04 scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs。

**用例影响（第三轮分析新增，2026-12-04）**：新增 SC-16～SC-20 五条回归用例，对应新增子规格 SPEC-05-2；SC-01～SC-15 未改动。既有用例本轮未删改，但实测有 9 个既有测试文件变红，其中 5 个确认完全由这次回归造成，其余 4 个的归因见下方「第三轮分析：登记与初始化入口回归」。

### 待补用例（2026-12-03 开发核查后登记，条目退回已计划后由 AI 分析补写）

下面的规格点目前没有专用用例，AI 分析按下表补写并登记 SC 编号；补写前这些点不算验证完成。

**已补（2026-12-03 第二轮分析，run-20261203-231318-c636）**：SPEC-03-4 终止本轮 → SC-11、SC-12（命令行）、SC-13、SC-14、SC-15（面板）。五条实测均为有效红灯，暴露的实现问题见下方「第二轮分析：终止本轮实测结果」。

**已补（2026-12-04 落库，2026-12-05 r5 开发复核）**：SPEC-01-3 → SC-22、SPEC-02-1 → SC-24、SPEC-03-1 → SC-25、SPEC-03-2 → SC-26、SPEC-06 其余旧子命令 → SC-23、SPEC-11-1 → SC-21。SC-26 登记时实测红灯（重复启动未被拒绝），其余五条登记时即为绿灯；r5 开发修复实现后六条全绿（见「运行命令与当前结果」）。下表「建议补」中对应行随之完成；SPEC-02-2 与「面板加载中 / 读取失败」仍未补。

**必须补（现在完全没有黑盒用例覆盖）**

| 规格点 | 要补的场景 | 前置条件 |
| --- | --- | --- |
| SPEC-10 合回前等待定时测试 | 定时测试运行中触发收口合回：合回等待、运行记录保持未收尾；定时测试结束后合回完成。对照一条：没有定时测试时合回不等待 | 需要同时装配条目工作区、上报和定时任务运行账本；可与 REQ-20261201-011 一并补 |
| SPEC-11 存量数据 | 磁盘上留有升级前的进行中批次账本和未回执运行记录：启动一轮后旧账本不参与调度、原样保留；未回执的运行记录可以继续用原运行编号交回执；记录页能看到这些记录 | 人工先确认存量处置口径（README 待确认第 3 条） |

**建议补（现在只靠其他用例间接覆盖，间接覆盖并不真正验证该点）**

| 规格点 | 要补的场景 | 说明 |
| --- | --- | --- |
| SPEC-11-1 旧批次不影响领取 | 磁盘上放一份旧的 `batch.json` 后执行 `loop next`：正常领取、回执无批次编号、旧文件未被改写 | 装配成本低，建议一并补 |
| SPEC-01-3 在途不重复派发 | A 有未回执运行、B 可领：`loop next` 领到 B 而不是 A；只剩 A 时返回 stop | 实施锁语义随批次账本取消后有回归风险 |
| SPEC-02-1 分析挂起 / 在途不重复领取 | 一条分析等人工确认、一条在途、一条可领：领到可领的；只剩前两类时返回 `stop: confirm` / `busy` 并逐项列出条目编号 | 既有用例装配依赖批次账本，改写后不一定还验证这点 |
| SPEC-02-2 分析失败条目不再领取 | 本轮 `refine fail` 过的条目不被再领，其余照常；人工再次接受后可被再领 | 口径待人工确认（README 待确认第 2 条），确认后补 |
| SPEC-03-1 队列已空时点「开始」 | 没有可领条目时点「开始」：提示「当前没有可领条目」，面板保持「未运行」，不产生运行记录 | 需要新按钮 id |
| SPEC-03-2 重复点「开始」被拒绝 | 已有一轮在运行时再点「开始」：提示「已有进行中的任务：同一时间只有一轮执行」，不产生新运行 | 需要新按钮 id |
| SPEC-06 其余旧子命令 | `batch pause / delete / summary / records / retry / continue` 逐条执行：退出码非零、输出含「loop」、账本无变化 | SC-05 只验证了 `batch create` 和 `batch next` |
| 面板加载中 / 读取失败 | 两种状态各一条 UI 用例（终止的二次确认弹层已由 SC-13 覆盖） | 等控件 id 定下后补 |

**可不补（行为不变且已有不依赖批次账本的绿灯用例）**

- SPEC-09 定时任务避让：由 cron-tasks-ui、cron-run-trigger、cron-dispatch-history 三个既有用例覆盖，本单不改判定逻辑。

### 运行命令与当前结果（开发阶段更新，REQ-20261201-012）

- `npm run lint`（eslint 全仓）：0 错误 0 警告（r3 复核轮实测；r5 实测同）。
- `node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`：15 例全部通过（r5 实测；SC-01～SC-12、SC-21～SC-24）。
- `node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`：6 例全部通过（r5 实测；SC-10、SC-13～SC-15、SC-25、SC-26——SC-26 由红转绿，修复前实际回包 200 ≠ 期望 400）。
- `node --test scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs`：3 例全部通过（r5 实测；SC-16～SC-18）。
- `node --test scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs`：2 例全部通过（r5 实测；SC-19、SC-20）。
- `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs`：4 例通过（面板文案改动后的 i18n 接线回归，r3 复跑）。
- （第二轮分析，run-20261203-231318-c636）补写的 SC-11、SC-12（命令行）与 SC-13、SC-14、SC-15（面板）实测为有效红灯，暴露的出入见下表；r3 开发按用例修正实现后全部转绿，用例本身未改动。
- （第三轮分析，run-20261203-235513-b5b8）新登记的 SC-16、SC-17、SC-18（`node --test scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs`，退出码 1，3/3 红）与 SC-19、SC-20（`node --test scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs`，退出码 1，2/2 红）实测为有效断言红灯，原因与原始输出见「第三轮分析：登记与初始化入口回归」；两个新文件 lint 0 错误 0 警告。
- （AI 测试，run-20261204-231123-7942，2026-12-04）实测 SC-21～SC-26 六条：5 绿 1 红，SC-26 红（启动请求实际 200 ≠ 期望 400，服务器照常开出新一轮）——据此系统把条目退回已计划，r5 开发按此修复。
- （AI 测试，run-20261206-121720-95d7，2026-12-06）补写 SC-27～SC-40 共 14 条并登记。实测：`node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` 25 例 24 绿 1 红（SC-35 红）；`node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` 10 例 7 绿 3 红（SC-37、SC-38、SC-39 红）。四个红灯都是断言红灯（现象写在各用例说明里），未改业务实现、未改已有用例；两个文件 ESLint（`--max-warnings 0`）0 错误 0 警告。
- （r5 开发，run-20261205-765，2026-12-05）修复 `/api/batch/create` 的启动判定（详见 design.md 第 5 轮实施记录）后：上面四条本单用例文件全绿（26/26），`npm run lint` 0 错误 0 警告。改动只涉及业务实现（`scripts/lib/batch.mjs`、`scripts/server.mjs`），用例与 lint 配置零改动；改动前后对照 `scripts/tests/ui/tasks/tasks.test.mjs`（25 例，改动前后同为 3 绿 22 红——全部为既有迁移未完成的失败）与 `scripts/tests/ui/requirements/requirements-tasks.test.mjs`（7 例，改动前后同为 6 绿 1 红），无一条由绿变红。
- （r6 开发，run-20261206-817，2026-12-06）按 AI 测试红灯补齐四处实现（详见 design.md 第 6 轮实施记录）：SC-35 转绿（分析运行记录不再写批次编号字段）、SC-37/SC-38/SC-39 转绿（面板读取中 / 读取失败 / 复制按钮反馈）。四个本单用例文件 40/40 全绿：loop-next 25/25（含 SC-27～SC-36）、loop-panel 10/10、new-init-entry 3/3、new-form-entry 2/2；`npm run lint` 0 错误 0 警告。用例零改动；回归对照：`ui/tasks/tasks.test.mjs` 22/22 绿、`ui/batch` 全目录 28/28 绿、12 个 refine 相关套件 103/103 绿、force-closeout 7/7、i18n-wiring 4/4、board-poll-inflight 2/2、AI 测试与定时任务面板套件 29/29 绿；`dispatch-draft-poll-rebuild-bug-20261205-002` 的 SC-10 在工作区与 dev 基线（主仓，scripts 零改动）同为红、断言相同（`'' !== '草稿任务'`），属改动前既有失败，与本轮改动无关。

### 第二轮分析：终止本轮实测结果（run-20261203-231318-c636）

补写 SPEC-03-4 的五条用例后实测，全部是断言红灯（不是装配失败），说明已实现的「终止本轮」与规格有出入。开发按用例修正实现，不要改用例：

| 用例 | 实测到的现象 | 与规格的出入 |
| --- | --- | --- |
| SC-11 | 终止后 `loop next` 照样领走最早的一条，返回运行编号和条目 | 规格：应返回 `stop: aborted`、不派发 |
| SC-12 | 有在途时终止后 `loop next` 返回 `stop: busy` | 规格：应返回 `stop: aborted` |
| SC-13 | 确认框写「在途项标记人工终止并释放项目占用」；终止后「终止本轮」按钮仍在 | 规格：在途不受影响、实施锁保留；终止后按钮退场 |
| SC-14 | 终止后（在途未收尾、队列里还有待领条目）面板没有开新一轮的入口 | 规格：终止后可以再点「开始」开新一轮 |
| SC-15 | 终止后、在途已收尾、队列里还有待领条目时，面板没有开新一轮的入口 | 规格：同上 |

读代码看到的可能原因（供开发定位，未逐条实测验证）：`scripts/atb.mjs` 的 `loop next` 一进来先调用 `i_loopReset` 清掉终止标记，所以终止标记永远到不了 `i_loopNext`；面板的 `POST /api/batch/create` 在终止且无在途时会先判「没有可领条目」而拒绝；面板「启动新一轮」按钮只在队列已空时出现；确认框文案 `scripts/web/actions/tasks.mjs` 还是批次时代的说法。

### 第三轮分析：登记与初始化入口回归（2026-12-04，run-20261203-235513-b5b8）

**发生了什么**：r3 开发上报后，条目以「用例缺失：已确认用例未覆盖 atb new 入口」交回分析。实测发现，登记条目这个入口在新代码上根本不能用——这不是用例漏写的小缺口，而是一处真实的回归。开发提交 `26c602fe` 在 `scripts/lib/core.mjs` 里清理批次相关代码时，把对一个「取当天日期」的内部函数（`i_localDateStamp`）的导入和再导出一并删掉了，而同一个文件里还有两处在调用它：

- 初始化看板时写计数器文件的日期（终端 `atb init` 和看板页面「初始化」都走这里）；
- 生成条目编号时取「今天」（终端 `atb new req` / `atb new bug` 和看板页面「新建」表单的服务端建单都走这里）。

一执行到这两处就报 `i_localDateStamp is not defined`。lint 拦不住它：项目的 ESLint 配置没有启用「使用未定义变量」这类规则；按约束，本轮不修改任何 lint 规则或配置。

**影响哪些入口**（2026-12-04 00:01–00:04，在全新临时目录里用真实进程实测）：

| 入口 | 实测结果 | 留下的现场 |
| --- | --- | --- |
| 终端 `atb init`（全新项目） | 输出 `✗ i_localDateStamp is not defined`，退出码 1 | 半成品：`agent-team-board/data/{requirements,bugs}`、`runtime/{status,.locks}` 目录和 dev 分支已建好，但计数器文件 `runtime/config.json`、`runtime/README.md` 和 `.gitignore` 忽略规则没写。重跑 `atb init` 报 `✗ 已初始化` 被拒绝，靠重跑恢复不了 |
| 终端 `atb new req "<标题>" --desc "<描述>"` | 同上报错，退出码 1；加 `--json` 也一样 | 条目没有创建，计数器没被消耗，`atb list` 仍为空 |
| 终端 `atb new bug "<标题>" --desc "<描述>"` | 同上 | 同上 |
| 看板页面「新建需求 / 新建 Bug」表单（服务端 `POST /api/new`） | HTTP 500，回包 `{"error":"i_localDateStamp is not defined"}` | 条目没有创建 |
| 看板页面「初始化」按钮（服务端 `POST /api/init`） | HTTP 500，回包同上 | 半成品目录同终端 `atb init` |

**本轮登记的回归用例**（对应新增子规格 SPEC-05-2）：

| 用例 | 覆盖的入口 | 文件 |
| --- | --- | --- |
| SC-16 | 终端 `atb new req "<标题>" --desc "<描述>"` | scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs |
| SC-17 | 终端 `atb new bug "<标题>" --desc "<描述>"` | 同上 |
| SC-18 | 终端 `atb init`（全新项目），并含初始化后的第一条 `new req` 与重复 `init` 被拒 | 同上 |
| SC-19 | 看板页面「新建」表单（需求与 Bug 两种类型） | scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs |
| SC-20 | 看板页面「初始化」按钮 | 同上 |

**当前实测红灯**（当前代码，2026-12-04）：

- `node --test scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs`：退出码 1，3/3 红，失败类型都是 `ERR_ASSERTION`：
  - SC-16：`atb new req 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`（实际 1，期望 0）
  - SC-17：`atb new bug 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`（实际 1，期望 0）
  - SC-18：`atb init 应成功（退出码应为 0）：✗ i_localDateStamp is not defined`（实际 1，期望 0）
- `node --test scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs`：退出码 1，2/2 红，失败类型都是 `ERR_ASSERTION`：
  - SC-19：`新建需求应创建成功（服务器回包：{"error":"i_localDateStamp is not defined"}）`（实际 500，期望 201）
  - SC-20：`页面初始化应成功（服务器回包：{"error":"i_localDateStamp is not defined"}）`（实际 500，期望 200）
- 两次运行的 stderr 都为空；两个新文件按核验器同款命令跑 ESLint（`--max-warnings 0`）：0 错误 0 警告。
- 确认不是用例自身写错：在 /tmp 的一次性副本里，只把 `scripts/lib/core.mjs` 缺的那两行导入与再导出补回去，五条用例全部转绿（副本已删除；工作区与主仓的业务源码没有改动）。

**哪些既有测试文件因此变红**（在当前代码的工作区里实跑；只是运行，没有改这些文件）：静态盘点出 11 个会走到建单或初始化的既有测试文件，其中 9 个变红、2 个全绿（`ui/project/project.test.mjs`、`ui/requirements/requirements-races.test.mjs`）。为了确认原因，在同一个一次性副本里（补回导入后）把变红的文件又跑了一遍：

| 既有测试文件 | 当前代码 | 补回导入后 | 结论 |
| --- | --- | --- | --- |
| bin/commands/new-id-collision-bug-20261128-003.test.mjs | 4/4 红，失败信息直接带 `i_localDateStamp` | 4/4 绿 | 完全是这次回归造成的 |
| ui/requirements/new-id-collision-bug-20261128-003.test.mjs | 2/2 红（提交后面板不关闭） | 2/2 绿 | 完全是这次回归造成的 |
| ui/project/project-init.test.mjs | 1/3 红（SC-PROJECT-15：初始化后缺 `runtime/README.md`） | 3/3 绿 | 完全是这次回归造成的 |
| ui/requirements/requirements-create.test.mjs | 11/16 红（提交后面板不关闭） | 16/16 绿 | 完全是这次回归造成的 |
| ui/requirements/requirements-lifecycle.test.mjs | 4/4 红（提交后面板不关闭） | 4/4 绿 | 完全是这次回归造成的 |
| ui/requirements/requirements-resilience.test.mjs | 2/9 红（SC-REQ-ROBUST-05、SC-REQ-ROBUST-08） | 副本复核没有跑完：05 已转绿，08 未确认 | 05 确认是这次回归造成的；08 待定 |
| bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs | 3/3 红，失败信息直接带 `i_localDateStamp` | 1/3 绿；SC-02、SC-03 仍红，因为它们调用已下线的 `atb batch create` | 回归只是原因之一；这两条同时属于下方「受影响的既有用例」B 类改写范围 |
| bin/agent/codex.test.mjs | 2/2 红 | 1/2 绿；另一条失败在 Codex 命令钩子的拦截断言，与本次回归无关 | 回归只是原因之一，另有无关失败 |
| bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs | 8/18 红（其中 2 条失败信息带 `i_localDateStamp`） | 12/18 绿；仍红的 6 条失败在守卫拦截断言，与本次回归无关 | 回归只是原因之一，另有无关失败 |

页面用例的失败信息里不带服务端错误文字（错误只显示在页面提示里），所以上表「当前代码」一列对页面文件写的是失败断言；归因以「补回导入后是否转绿」为准。

**给开发的提示**：

- 修复点在 `scripts/lib/core.mjs`：把 `i_localDateStamp` 加回从 `./core-base.mjs` 的导入列表和紧随其后的再导出列表（函数本身仍由 core-base.mjs 导出；`scripts/lib/batch.mjs` 直接从 core-base.mjs 导入，不受影响）。修好后 SC-16～SC-20 应全部转绿，上表前 5 个「完全是这次回归造成的」既有文件也应回到全绿；用例不需要改。
- `atb init` 失败会留下半成品目录：在含回归代码的版本上执行过 `atb init` 的项目，目录和 dev 分支已存在，但缺 `runtime/config.json` 与 `runtime/README.md`，重跑 init 会被「已初始化」拒绝。读代码看，生成编号时计数器文件缺失会按空计数处理，这类项目之后执行 `atb new` 应该仍能建单，但本轮没有实测；要不要补救请人工决定。

### 分析修订记录：SC-09 用例操作步修正（REQ-20261125-005 交回分析，run-20261203-191051-1e41）

开发核查结论成立：SC-09 原操作步「人工 `atb status C planned`」在 C 处于 submitted 时是非法流转（状态机只允许 submitted → accepted → planned）。本单规格（SPEC-03-3「把一条新条目移入已计划」）并未要求新增 submitted → planned 直连边，因此修订的是用例操作步而非状态机：人工改为先接受（`atb status C accepted`）、再移入计划（`atb status C planned`），预期不变（运行中被下一次 loop next 领到，新运行编号）。同步修订文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` 方法 `test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到`（新增人工接受一步及退出码断言）与本文档三处 SC-09 用例描述。修订后复跑 `node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，9 例全部通过。

### 测试入口与装配

- 四个文件都放在各自的入口分区：`bin/loop/…` 与 `bin/commands/…` 经 lite 虚拟 node 子进程执行真实 `atb` 命令（package.json 的 `bin.atb`，按 npm 目录安装后的命令，用 `--dir` 指向内存卷里的临时项目）；`ui/tasks/…` 与 `ui/requirements/…` 执行 `scripts/atb.mjs serve` 并用浏览器进入首页——前者点「任务」页签，后者直接操作首页的「新建」表单与「初始化」按钮。
- `bin` 用例调用的 helper 链：`scripts/tests/lib/atb-git-proxy.mjs`（内存 Git）、`scripts/tests/lib/mock-agent.mjs`（`i_createMockAgent` / `i_createHumanTerminal`，内部经 `scripts/tests/lib/installed-atb.mjs` 把 atb 装进内存卷）。`ui` 用例调用 `scripts/tests/lib/lite-board.mjs`（`i_openBoard` / `i_openReqBoard` / `i_boardData` / `i_item` / `i_readItems` / `i_readState` / `i_itemDirectory`）与 `scripts/tests/lib/req-selectors.mjs`（`i_SEL` 选择器）。
- 环境控制只用 litenvi 门面：`lite-fs.t_mock` / `t_unmock`、`lite-child_process.t_mock` / `t_unmock`、`lite-cmd-git` / `lite-cmd-os` 的 `t_install`，命令钩子在 `t.after` 复位。没有 Mock 任何自研业务函数。

### 受影响的既有用例（一次性移除批次后必须删除或改写）

人工决定「一步到位、不分步」，所以批次机制的既有用例在本单开发时大面积失效。本轮**没有删除或改写任何既有用例**（功能尚未实现，它们现在仍是绿的）；下表是开发阶段的清单依据，每一条都对应规格里明确取消的行为。删除前请再确认一次它验证的行为确实随批次机制取消。

**A. 整文件随批次机制取消（验证的行为已被规格明确取消）**

| 文件 | 用例（方法名/标题） | 所属条目 | 取消的行为 | 替代验证 |
| --- | --- | --- | --- | --- |

| scripts/tests/ui/batch/batch-lifecycle.test.mjs | SC-BATCH-01 待启动任务时不渲染启动区；SC-BATCH-02 无候选时启动禁用并指引；SC-BATCH-03 全受阻建轮就地收尾；SC-BATCH-04 执行中不排队且无排队文案；SC-BATCH-05 暂停后续领取与恢复；SC-BATCH-06 终止任务与自然结束对照；SC-BATCH-07 已终止批次控制退场 | REQ-20260906-025 / REQ-20260908-020 等 | 批次创建、暂停/恢复、批次排队、批次卡片（SPEC-03、SPEC-06） | SC-03、SC-04、SC-10；暂停功能按规格取消无替代；终止改由 SPEC-03-4 新用例替代（待补） |
| scripts/tests/ui/batch/batch-run-view.test.mjs | SC-BATCH-08～12 | REQ-20260908-0xx | 批次卡片、计数、排队文案、开发人员字段 | SC-10（面板 loop 视图）；开发人员字段零透出无替代（字段早已移除） |
| scripts/tests/ui/batch/batch-wording.test.mjs | SC-BATCH-WORD-01～04 | REQ-20260910-027 | 批次文案、存量提示词归一、开发人员输入 | SC-06、SC-10 |
| scripts/tests/ui/batch/batch-agent.test.mjs | 创建参数和重复启动…；页面终止后 Agent 不能恢复终态批次；Agent 删除待启动批次后页面可重新启动；任务启动后新计划的需求进入 Agent 候选；创建新批次时清理超出上限的历史批次；删除存量队首后 Agent 从后位批次领取；页面暂停与恢复约束 Agent 领取；Agent 完成回执后页面展示记录并续派；Agent 释放预留后任务可再次领取；失败回执暂停批次…；Agent 顺序执行后记录和分页可查询；长标题在 Agent 自动收口提交中完整保留 | REQ-20260906-023 / 026、REQ-20260907-013 等 | 批次创建参数、批次删除、批次保留上限清理、队首排队、暂停/恢复 | 新计划进入队列→SC-09；回执后续派→SC-01/SC-02；长标题自动收口提交→保留该例改走 loop next；其余随批次取消 |
| scripts/tests/bin/batch/batch-receipt.test.mjs | SC-BATCH-47～51 | BUG-20260909-0xx | 终止后批次保持 finished、批次终止幂等自愈、队列接续、按 remaining 置 running/finished | 改写为 loop 口径：终止后回执照常落账（SPEC-03-4、SPEC-05）；批次自愈与队列接续随批次取消 |
| scripts/tests/bin/batch/batch-next-workdir-bug-20261201-007.test.mjs | SC-01、SC-02 | BUG-20261201-007 | `batch next` 命令名与 `batch create` 前置（工作区文档指向本身保留） | 改写为 `loop next`（去掉 batch create 步骤），断言不变；不得放宽 |

**B. 需要改写（验证的行为保留，但装配依赖批次账本 / `batch create` / `refine create`）**

| 文件 | 涉及用例 | 改写内容 | 依据 |
| --- | --- | --- | --- |
| scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs | SC-D01～SC-D10 | 去掉批次账本播种与 `refine/batch create`，改经 loop 入口；断言不变 | SPEC-04-2、SPEC-05（REQ-20261124-004 已改写其中 SC-D02/SC-D09，注意不要冲突） |
| scripts/tests/ui/batch/batch-autocommit.test.mjs | SC-BATCH-36～39 等 | 同上 | SPEC-05 |
| scripts/tests/ui/batch/receipt-usage.test.mjs | 页面启动后 Agent 可按回执提示修正缺失参数 | 启动入口从「创建批次」改为「开始」 | SPEC-03 |
| scripts/tests/ui/batch/batch-commit-retire.test.mjs | SC-BATCH-COMMIT-01～04 | 仅调整选择器/文案（与批次面板相关部分） | SPEC-06-2 |
| scripts/tests/ui/tasks/tasks.test.mjs（109 处 batch） | 任务页签批量任务相关全部用例 | 面板以 loop 为中心，选择器与文案同步 | SPEC-06-2 |
| scripts/tests/ui/tasks/refine-agent.test.mjs、refine-check-hold-bug-20261104-001.test.mjs、refine-hold-continue-req-20261129-001.test.mjs、refine-panel.test.mjs、refine-next-continuation-bug-20261129-005.test.mjs、refine-hold-lock-bug-20261127-005.test.mjs | 分析侧面板与领取用例 | 去掉 `#refineCreate` 建批次步骤与批次账本播种；领取直接 `refine next` | SPEC-02 |
| scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs、refine-autocommit-bug-20261125-001.test.mjs、refine-spec-baseline-req-20261201-001.test.mjs、case-registration-req-20261125-004.test.mjs、refine-existing-refs-bug-20261128-008.test.mjs、confirm-cancel-return-planned-bug-20261128-006.test.mjs、autoplan-doc-commit-bug-20261129-004.test.mjs | 经 `refine create` 取 batchId 再 `refine next` 的用例 | 去掉 `refine create`，`refine next` 直接领取；其他断言不变 | SPEC-02 |
| scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs、subagent-workdir-req-20261129-003.test.mjs、requeue-baseline-bug-20261128-007.test.mjs、receipt-dev-deleted-baseline-bug-20261129-002.test.mjs、baseline-stale-entries-bug-20261129-001.test.mjs、report-confirmed-cases-req-20261125-001.test.mjs、item-delete-tests-bug-20261124-002.test.mjs、delete-worktree-req-20261126-005.test.mjs | 经 `batch create` + `batch next` 驱动开发领取的用例 | 改为 `loop next`，断言不变 | SPEC-01、SPEC-08 |
| scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs、delete-worktree-req-20261126-005.test.mjs、requirements-batch.test.mjs、drawer-tabs-row.test.mjs、parked-flag-layout-bug-20261126-008.test.mjs | 需求页里与批量任务联动的用例 | 批次入口文案/选择器同步 | SPEC-06-2 |
| scripts/tests/ui/commands/commands.test.mjs、ui/site/disabled-controls.test.mjs、board-isolation-bug-20261117-001.test.mjs、ui/project/project.test.mjs（全局总览「批量任务」） | 命令帮助文案、全局总览 | 帮助文案去掉 batch 命令、加 loop；全局总览改按 loop 留痕统计 | SPEC-06、SPEC-08 |
| scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs、litenvi-test-scope-req-20261031-001.test.mjs、litenvi-bug-doc-req-20261031-001.test.mjs、settings.test.mjs、settings-layout-req-20261031-001.test.mjs | 提示词文案断言（batch check 字样等） | 提示词改为 loop check / next | SPEC-07 |

**C. 公共测试辅助**：`scripts/tests/lib/batch-util.mjs`（`i_seedBatch` / `i_readBatchLedger` / `i_openDevelop` 等）与 `scripts/tests/lib/dispatch-world.mjs` 的批次相关部分随批次账本取消；`req-selectors.mjs` 里批次相关选择器同步。REQ-20261124-004 已改写 `req-selectors.mjs`、`dispatch-world.mjs`，BUG-20261201-007 新建了 `batch-next-workdir-bug-20261201-007.test.mjs`，开发时注意合并冲突。

**不受影响（已核对）**：`scripts/tests/bin/agent/hooks.test.mjs`、`scripts/tests/config/*`、发布模块 `ui/build/*`、`bin/commands/*` 不依赖批次账本（仅文案提及）。

## 具体用例

### SPEC-01 AI 开发 loop 的队列成员只由条目状态决定：前置环境是项目里有一批条目、没有在途实施；用户或调度会话执行 `atb loop next`；预期结果是同时满足「已计划、未被认领、没有在途运行」的条目按创建时间从旧到新被领到，领取回执带运行编号、条目编号、条目目录、文档清单、执行规范路径和工作区（有则带），没有「本轮已有终态记录就跳过」的判定，也没有 `retryItems` 或「重新执行」按钮，条目回到可领状态就自动回队。

#### 正常流程

##### SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次

前置：三条已计划、未认领、无依赖的条目，磁盘上没有批次账本。操作：直接 `atb loop next --by w1 --json`（不执行任何 create）。预期：领到创建时间最早的 REQ-20261201-081；回执含 runId、itemDir、docs、workerSpec、不含 batchId；运行记录无 batchId；不新建 batches 目录。

- 对应规格：SPEC-01；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_01_没有批次时_loop_next_领到最早条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_01_没有批次时_loop_next_领到最早条目且不带批次"}
```

#### 正常流程

##### SC-09 运行中新移入计划的条目被下一次 loop next 领到

前置：A 已计划、C 起初是已提交。操作：loop next 领到 A 并交受阻回执；人工先 `atb status C accepted` 接受、再 `atb status C planned` 移入计划（状态机无 submitted → planned 直连边）；再次 loop next。预期：领到 C，新运行编号。

- 对应规格：SPEC-01；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到"}
```

##### SC-04 存量依赖不阻止领取

前置：B 依赖 A，A 未 done，B 已计划。操作：`atb loop next --json`。预期：领取 B，B 仍为 planned，独立运行记录指向 B。

- 对应规格：SPEC-01；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_04_存量依赖不阻止领取`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_04_存量依赖不阻止领取"}
```

##### SC-27 已认领的已计划条目不被领取且不阻断后面的条目

前置：A 已计划但 owner 为 w0（已被认领，如手工 /dev），B、C 已计划未认领。操作：`atb loop next --by w1 --json`。预期：领到 B，跳过已认领的 A；运行记录指向 B；A 的归属不被改写，也没有为 A 产生运行记录。

- 对应规格：SPEC-01；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_27_已认领的已计划条目不被领取且不阻断后面的条目`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_27_已认领的已计划条目不被领取且不阻断后面的条目"}
```

##### SC-28 状态文件损坏的条目被跳过且不阻断领取

前置：A 的状态文件不是合法 JSON，B、C 正常已计划。操作：`atb loop next --by w1 --json`，再 `atb loop check --json`。预期：两条命令退出码 0，领到 B（坏条目被跳过）；不为 A 写运行记录；核对输出不含 batchId。

- 对应规格：SPEC-01；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_28_状态文件损坏的条目被跳过且不阻断领取`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_28_状态文件损坏的条目被跳过且不阻断领取"}
```

##### SC-32 主仓工作区脏不影响领取且快照写入运行记录

前置：基线提交之后主仓留有一个未跟踪文件和一处已跟踪文件改动。操作：`atb loop next --by w1 --json`。预期：照常领到 A；运行记录含工作区快照、没有 batchId；未提交改动原样保留，不被领取流程提交或清除。

- 对应规格：SPEC-01；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_32_主仓工作区脏不影响领取且快照写入运行记录`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_32_主仓工作区脏不影响领取且快照写入运行记录"}
```

### SPEC-01-1 人工退回已计划后无需额外操作即可再领：前置环境是某条目在本轮里已交过受阻或失败回执，人工随后把它退回「已计划」；操作是执行 `atb loop next`；预期结果是这条条目被领到（新的运行编号），不需要点「重新执行」，上一条运行记录仍可在记录里看到。

#### 正常流程

##### SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领

前置：A 被领取、认领并交了受阻回执。操作：人工 `atb status A planned`，再 `atb loop next --by w2 --json`。预期：再次领到 A、运行编号是新的；上一条受阻记录仍是 blocked。这就是痛点第 3、4 步的回归用例。

- 对应规格：SPEC-01-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_02_退回已计划的受阻条目可被_loop_next_再领`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_02_退回已计划的受阻条目可被_loop_next_再领"}
```

#### 正常流程

##### SC-09 运行中新移入计划的条目被下一次 loop next 领到

前置：A 已计划、C 起初是已提交。操作：loop next 领到 A 并交受阻回执；人工先 `atb status C accepted` 接受、再 `atb status C planned` 移入计划（状态机无 submitted → planned 直连边）；再次 loop next。预期：领到 C，新运行编号。

- 对应规格：SPEC-01-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到"}
```

##### SC-29 退回已计划的失败条目可被 loop next 再领

前置：A 被领取、认领并交了失败回执（`run receipt --result failed`）。操作：人工 `atb status A planned`，再 `atb loop next --by w2 --json`。预期：再次领到 A、运行编号是新的；上一条失败记录仍是 failed、未被改写或删除。这是 SC-02 的失败回执变体。

- 对应规格：SPEC-01-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_29_退回已计划的失败条目可被_loop_next_再领`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_29_退回已计划的失败条目可被_loop_next_再领"}
```

### SPEC-02 AI 分析 loop 的队列是「已接受且未完善」的条目：前置环境是没有分析批次、有已接受的条目；操作是子代理执行 `atb refine next`；预期结果是直接领到一条（不需要先建批次），回执带运行编号、条目编号、条目目录、文档清单和工作区（有则带），回执里没有批次编号，磁盘上不产生批次账本；运行中新接受的条目立即可领。

#### 正常流程

##### SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次

前置：一条已接受条目，没有分析批次。操作：`atb refine next --by refine-1 --json`。预期：领到该条目、带 runId、不含 batchId；不创建 runtime/refine/batches。

- 对应规格：SPEC-02；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次"}
```

### SPEC-03 启动即开一轮，不手动建批次：前置环境是项目里没有在途实施；用户在任务面板点「开始 AI 开发 loop」或「开始 AI 分析 loop」，或把调度提示词粘贴进 Agent 会话后由子代理执行 `atb loop next` / `atb refine next`；预期结果是系统自动开始一轮，不需要创建、命名、挑选条目，面板显示「运行中」和当前条目。

#### 正常流程

##### SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次

前置：三条已计划、未认领、无依赖的条目，磁盘上没有批次账本。操作：直接 `atb loop next --by w1 --json`（不执行任何 create）。预期：领到创建时间最早的 REQ-20261201-081；回执含 runId、itemDir、docs、workerSpec、不含 batchId；运行记录无 batchId；不新建 batches 目录。

- 对应规格：SPEC-03；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_01_没有批次时_loop_next_领到最早条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_01_没有批次时_loop_next_领到最早条目且不带批次"}
```

#### 正常流程

##### SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次

前置：一条已接受条目，没有分析批次。操作：`atb refine next --by refine-1 --json`。预期：领到该条目、带 runId、不含 batchId；不创建 runtime/refine/batches。

- 对应规格：SPEC-03；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次"}
```

#### 异常流程

##### SC-10 任务面板以 loop 为中心且不再出现批次入口

前置：一条已计划条目。操作：打开「任务」页签的 AI 开发分区，等面板就绪后读面板文本。预期：含「AI 开发 loop」；不含「创建批次」、没有「重新执行」按钮；有「开始」与「复制调度提示词」按钮。

- 对应规格：SPEC-03；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_10_任务面板以_loop_为中心且不再出现批次入口`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_10_任务面板以_loop_为中心且不再出现批次入口"}
```

### SPEC-03-3 新进入可领状态的条目在运行中被领到：前置环境是一轮正在运行；操作是在它运行期间把一条新条目移入「已计划」（分析侧是新接受一条）；预期结果是下一次 `loop next` / `refine next` 能领到它，不需要任何并入操作。

#### 正常流程

##### SC-09 运行中新移入计划的条目被下一次 loop next 领到

前置：A 已计划、C 起初是已提交。操作：loop next 领到 A 并交受阻回执；人工先 `atb status C accepted` 接受、再 `atb status C planned` 移入计划（状态机无 submitted → planned 直连边）；再次 loop next。预期：领到 C，新运行编号。

- 对应规格：SPEC-03-3；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_09_运行中新移入计划的条目被下一次_loop_next_领到"}
```

##### SC-36 运行中新接受的条目被下一次 refine next 领到

前置：A、C 已接受，B 保持已计划（不进分析队列）。操作：`refine next` 领到 A → 在 A 的 README 末尾补一段分析内容 → `refine done` 回执 → 期间新出现一条已接受条目 D → `refine next` → `refine next`。预期：第一次领到 A；回执后领到 C；再一次领到新接受的 D（新运行编号）；全程不创建 runtime/refine/batches。

- 对应规格：SPEC-03-3、SPEC-02；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_36_运行中新接受的条目被下一次_refine_next_领到`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_36_运行中新接受的条目被下一次_refine_next_领到"}
```

### SPEC-04 取空即停：前置环境是一轮正在运行且队列里没有可领条目；系统触发是调度会话执行 `atb loop check` 或子代理执行 `atb loop next`；预期结果是返回 `stop`，调度会话据此收尾；只剩待人工决策、待人工确认的条目时，返回里如实逐项列出这些条目和原因并停止，不派空执行者。

#### 正常流程

##### SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁

前置：只有一条可领条目且已被领取认领。操作：再次 `atb loop next --json`。预期：stop 为 finished、不带 itemId；运行账本里只有第一条运行记录。

- 对应规格：SPEC-04；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_03_队列取空后返回_stop_finished_并释放实施锁`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_03_队列取空后返回_stop_finished_并释放实施锁"}
```

#### 异常流程


#### 正常流程

##### SC-07 loop check 返回 nextAction continue 且不带批次编号

前置：三条可领条目、无在途。操作：`atb loop check --json`。预期：nextAction 为 continue；无 batchId 字段；标准输出不超过 2048 字节。

- 对应规格：SPEC-04；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_07_loop_check_返回_nextAction_continue_且不带批次编号`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_07_loop_check_返回_nextAction_continue_且不带批次编号"}
```

### SPEC-04-1 全部完成后取空：前置环境是本轮所有可领条目都已回执；操作是执行 `atb loop next`；预期结果是返回 `stop: finished`，实施锁被释放，面板状态变为「已取空」。

#### 正常流程

##### SC-03 队列取空后 loop next 返回 stop finished 并释放实施锁

前置：只有一条可领条目且已被领取认领。操作：再次 `atb loop next --json`。预期：stop 为 finished、不带 itemId；运行账本里只有第一条运行记录。

- 对应规格：SPEC-04-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_03_队列取空后返回_stop_finished_并释放实施锁`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_03_队列取空后返回_stop_finished_并释放实施锁"}
```

### SPEC-05 保留与批次无关的既有能力：前置环境是任意一轮运行中；操作按原有方式交回执（`atb run receipt / release / autocommit`、`atb refine done / fail / hold / release`）；预期结果是运行编号与回执、到待测试的自动收口提交、实施互斥、认领锁、条目工作区、受阻/失败留痕、待人工决策聚合区全部沿用，行为与改动前一致，只是不再依赖批次。

#### 正常流程

##### SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次

前置：三条已计划、未认领、无依赖的条目，磁盘上没有批次账本。操作：直接 `atb loop next --by w1 --json`（不执行任何 create）。预期：领到创建时间最早的 REQ-20261201-081；回执含 runId、itemDir、docs、workerSpec、不含 batchId；运行记录无 batchId；不新建 batches 目录。

- 对应规格：SPEC-05；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_01_没有批次时_loop_next_领到最早条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_01_没有批次时_loop_next_领到最早条目且不带批次"}
```

#### 正常流程

##### SC-02 人工退回已计划的受阻条目无需重新执行即可被 loop next 再领

前置：A 被领取、认领并交了受阻回执。操作：人工 `atb status A planned`，再 `atb loop next --by w2 --json`。预期：再次领到 A、运行编号是新的；上一条受阻记录仍是 blocked。这就是痛点第 3、4 步的回归用例。

- 对应规格：SPEC-05；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_02_退回已计划的受阻条目可被_loop_next_再领`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_02_退回已计划的受阻条目可被_loop_next_再领"}
```

### SPEC-05-1 运行记录不再带批次：前置环境是任意一次领取；操作是 `loop next` 或 `refine next`；预期结果是磁盘上的运行记录没有批次编号字段，`runtime/dispatch/batches/` 与 `runtime/refine/batches/` 不再新建目录，回执流程照常可用。

#### 正常流程

##### SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次

前置：三条已计划、未认领、无依赖的条目，磁盘上没有批次账本。操作：直接 `atb loop next --by w1 --json`（不执行任何 create）。预期：领到创建时间最早的 REQ-20261201-081；回执含 runId、itemDir、docs、workerSpec、不含 batchId；运行记录无 batchId；不新建 batches 目录。

- 对应规格：SPEC-05-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_01_没有批次时_loop_next_领到最早条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_01_没有批次时_loop_next_领到最早条目且不带批次"}
```

#### 正常流程

##### SC-08 没有分析批次时 refine next 直接领到已接受条目且不带批次

前置：一条已接受条目，没有分析批次。操作：`atb refine next --by refine-1 --json`。预期：领到该条目、带 runId、不含 batchId；不创建 runtime/refine/batches。

- 对应规格：SPEC-05-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次"}
```

##### SC-35 分析运行记录不带批次编号且不新建分析批次目录

前置：A 已接受，没有分析批次。操作：`atb refine next --by refine-1 --json`。预期：回执带 runId、不含 batchId；磁盘上 `runtime/refine/runs/<runId>/run.json` 没有批次编号字段；`runtime/refine/batches` 不存在。

**AI 测试实测红灯（2026-12-06）**：分析运行记录里仍然写了 `batchId` 字段（值为 null），与本规格「运行记录没有批次编号字段」不符；开发侧运行记录（SC-01）没有这个字段，两侧口径不一致。只报告，未改实现。（r6 开发已按此修复：运行记录创建时不再写批次编号字段，现绿灯。）

- 对应规格：SPEC-05-1、SPEC-02；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_35_分析运行记录不带批次编号且不新建分析批次目录`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_35_分析运行记录不带批次编号且不新建分析批次目录"}
```

### SPEC-05-2 登记条目与初始化看板照常可用：前置环境是任意项目，与有没有一轮在运行无关；操作是在终端执行 `atb init`（全新项目）或 `atb new req|bug "<标题>" --desc "<描述>"`，或者在看板页面点「初始化」、在「新建」表单登记需求或 Bug；预期结果是这些入口的行为与去掉批次前完全一致——全新项目 `atb init` 成功，写好当日计数器（两类计数为 0）、运行目录说明、Git 忽略规则并停在 dev 分支，看板里没有条目，再次执行提示「已初始化」且不动已有数据；`atb new req|bug` 退出码为 0，输出含当日编号（`REQ-YYYYMMDD-NNN` 或 `BUG-YYYYMMDD-NNN`），条目目录生成 README 等登记文档，描述写进 README，状态为待接受（submitted），对应类别的当日计数加 1，并新增一笔只含该条目目录的创建提交，另一类条目目录保持不变；页面「新建」表单提交后服务器返回创建成功（201）、面板关闭、新条目出现在列表里，刷新后仍是同一条；页面「初始化」只发出一次初始化请求且成功（200）。

本项是 SPEC-05 的子规格，把「与批次无关的既有能力行为与改动前一致」这条承诺落到「登记条目」和「初始化看板」两组入口上（第三轮分析新增，背景见上文「第三轮分析：登记与初始化入口回归」）。下面五条用例当前都是红灯，原因相同：开发提交 `26c602fe` 删掉了 `scripts/lib/core.mjs` 对日期函数的导入。修好这一处后五条都应转绿，用例本身不需要改。

#### 正常流程

##### SC-16 全新看板 atb new req 成功创建首条需求且落盘为待接受

前置：一个刚初始化好的空看板（当日两类计数为 0），dev 分支上一笔基线提交。操作：执行真实命令 `atb new req "登记一条新需求" --desc "这是通过命令行登记的需求描述。"`（等同于在项目目录里执行 `node scripts/atb.mjs new req …`，用例里用 `--dir` 指向临时项目），再执行两次 `atb list --json`。预期：退出码 0，输出含 `REQ-<今天>-001` 形式的编号和「已创建」「状态 submitted」；状态文件为待接受、类型需求、无归属无认领；条目目录生成 README / design / test-cases，README「描述」节写入命令里的描述；需求计数变 1、Bug 计数仍为 0；恰好新增一笔只含该条目目录的留痕提交；bugs 目录仍为空、登记的条目只有这一条；两次读取结果一致，读取不改动文档、状态文件和计数器。

- 对应规格：SPEC-05-2；文件：`scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs`；方法：`test_SC_16_全新看板_new_req_成功创建首条需求`。

```code-ref-js
{"path":"scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs","method":"test_SC_16_全新看板_new_req_成功创建首条需求"}
```

##### SC-17 全新看板 atb new bug 成功创建首条缺陷且落盘为待接受

前置：同 SC-16。操作：执行真实命令 `atb new bug "登记一个新缺陷" --desc "打开列表后发生故障。"`，再执行两次 `atb list --json`。预期：退出码 0，输出含 `BUG-<今天>-001` 形式的编号；状态为待接受、类型 Bug、独立不归属任何条目；条目目录生成 README / design，README「现象」节写入命令里的描述；Bug 计数变 1、需求计数仍为 0；恰好新增一笔只含该条目目录的留痕提交；requirements 目录仍为空；两次读取结果一致，读取不改动任何文件。

- 对应规格：SPEC-05-2；文件：`scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs`；方法：`test_SC_17_全新看板_new_bug_成功创建首条缺陷`。

```code-ref-js
{"path":"scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs","method":"test_SC_17_全新看板_new_bug_成功创建首条缺陷"}
```

##### SC-18 全新项目 atb init 成功且初始化产物完整可用

前置：一个空的项目目录（没有看板，也不是 Git 仓库）。操作：人工终端执行 `atb init`；接着执行 `atb new req "初始化后的第一条需求" --desc "…"`；最后人工终端再次执行 `atb init`。预期：第一次 init 退出码 0、输出「已初始化看板数据目录」；生成 `data/requirements`、`data/bugs`、`runtime/status`、`runtime/.locks` 四个目录和一份说明 runtime 用途的 README，看板里没有条目；计数器文件记录当日日期、两类计数为 0；`.gitignore` 忽略 `agent-team-board/runtime/`，当前分支为 dev；随后 new req 成功拿到 `REQ-<今天>-001` 并落盘为待接受；再次 init 退出码非 0、提示「已初始化」，已有条目和计数器保持不变。

- 对应规格：SPEC-05-2；文件：`scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs`；方法：`test_SC_18_全新项目_init_成功且初始化产物完整可用`。

```code-ref-js
{"path":"scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs","method":"test_SC_18_全新项目_init_成功且初始化产物完整可用"}
```

##### SC-19 看板新建表单提交后需求与 Bug 均创建成功并显示在列表

前置：空看板。操作：点「新建」→ 标题「页面登记的需求」、描述「页面表单里填的描述」→ 点「创建」；再点「新建」→ 类型切「Bug」、标题「页面登记的缺陷」、描述「打开列表后发生故障。」→ 点「创建」；最后刷新页面。预期：两次提交服务器都回 201；每次提交后面板关闭、列表出现新条目；需求落盘为 `REQ-<今天>-001`、缺陷为 `BUG-<今天>-001`，状态均为待接受；需求 README 的「描述」节、缺陷 README 的「现象」节写入表单里填的文字；需求与 Bug 计数各为 1；每次创建各新增一笔只含该条目目录的留痕提交；新建请求恰好两次，刷新后仍是这两条，读取不改动任何文件。

- 对应规格：SPEC-05-2；文件：`scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs`；方法：`test_SC_19_看板新建表单提交后需求与_Bug_均创建成功`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs","method":"test_SC_19_看板新建表单提交后需求与_Bug_均创建成功"}
```

##### SC-20 全新项目页面初始化成功且看板产物完整

前置：一个还没有任何提交的空 main 仓库，首页显示初始化卡。操作：点「初始化」，之后刷新一次。预期：初始化请求成功（200）且只发出一次；初始化卡消失、「新建」按钮可用；生成四个看板目录和一份说明 runtime 用途的 README，看板里没有条目；计数器记录当日日期、两类计数为 0；`.gitignore` 忽略 runtime 目录，当前分支为 dev；刷新后仍是可用看板，没有条目，不重复初始化。

- 对应规格：SPEC-05-2；文件：`scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs`；方法：`test_SC_20_全新项目页面初始化成功且看板产物完整`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs","method":"test_SC_20_全新项目页面初始化成功且看板产物完整"}
```

### SPEC-06 去掉批次相关入口：前置环境是升级后的项目；操作是执行 `atb batch create / pause / delete / summary / records / retry / continue` 或打开任务面板；预期结果是命令以非零退出码给出迁移提示（指向 `atb loop check / next / abort` 与 `atb run receipt / release / autocommit`），不产生任何账本变化；面板上没有「创建批次」「重新执行」按钮，没有批次卡片和批次计数，也没有批次间排队；执行规范只有全局一份，每轮启动取最新内容。

#### 异常流程

##### SC-23 其余旧 batch 子命令都只给迁移提示

前置：三条可领条目。操作：`atb batch pause`、`atb batch pause --off`、`atb batch delete`、`atb batch summary`、`atb batch records`、`atb batch retry`、`atb batch continue` 逐条执行。预期：每条命令退出码都非零、输出含「loop」；逐条执行后磁盘上不出现批次目录。

- 对应规格：SPEC-06；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_23_其余旧_batch_子命令都只给迁移提示`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_23_其余旧_batch_子命令都只给迁移提示"}
```

##### SC-05 旧 batch 子命令只给迁移提示不再创建批次

前置：三条可领条目。操作：`atb batch create`、`atb batch next --json`。预期：两条命令退出码非零，输出含「loop」；磁盘上没有批次目录。

- 对应规格：SPEC-06；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_05_旧_batch_子命令只给迁移提示不再创建批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_05_旧_batch_子命令只给迁移提示不再创建批次"}
```

#### 异常流程

##### SC-10 任务面板以 loop 为中心且不再出现批次入口

前置：一条已计划条目。操作：打开「任务」页签的 AI 开发分区，等面板就绪后读面板文本。预期：含「AI 开发 loop」；不含「创建批次」、没有「重新执行」按钮；有「开始」与「复制调度提示词」按钮。

- 对应规格：SPEC-06；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_10_任务面板以_loop_为中心且不再出现批次入口`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_10_任务面板以_loop_为中心且不再出现批次入口"}
```

### SPEC-06-1 旧 `batch` 子命令只给迁移提示：前置环境是任意项目；操作是 `atb batch create`、`atb batch next`；预期结果是退出码非零，输出里含「loop」，磁盘上不出现新的批次账本。

#### 异常流程

##### SC-05 旧 batch 子命令只给迁移提示不再创建批次

前置：三条可领条目。操作：`atb batch create`、`atb batch next --json`。预期：两条命令退出码非零，输出含「loop」；磁盘上没有批次目录。

- 对应规格：SPEC-06-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_05_旧_batch_子命令只给迁移提示不再创建批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_05_旧_batch_子命令只给迁移提示不再创建批次"}
```

##### SC-34 旧 batch 子命令不改动磁盘上的旧批次账本与旧运行记录

前置：磁盘上留着升级前的进行中批次账本 batch-legacy 和一条带批次编号的旧运行记录。操作：`atb batch create / next / pause / pause --off / delete / summary / records / retry / continue` 逐条执行。预期：每条命令退出码非零、输出含「loop」；旧批次账本与旧运行记录逐字不变；不新建其他批次目录或运行记录。

- 对应规格：SPEC-06、SPEC-06-1、SPEC-11；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_34_旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_34_旧_batch_子命令不改动磁盘上的旧批次账本与旧运行记录"}
```

### SPEC-07 调度提示词模板同步简化：前置环境是任意项目；操作是点「复制调度提示词」（或执行 `atb loop prompt`）；预期结果是提示词只保留「核对入口」和「启动下一项」两个动作及其必要纪律，不含任何批次编号，子代理会话仍按条目编号命名；分析侧提示词里的领取与回执命令保持 `refine next / done / fail / hold / release` 与 `refine check`。

#### 正常流程

##### SC-06 开发调度提示词不含批次号且含 loop check 核对入口

前置：任意项目。操作：`atb loop prompt --json`。预期：prompt 不含 `batch-` / `--batch`，含「loop check」与「会话命名统一为：<条目编号>」。

- 对应规格：SPEC-07；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_06_开发调度提示词不含批次号且含_loop_check_核对入口`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_06_开发调度提示词不含批次号且含_loop_check_核对入口"}
```

### SPEC-07-1 开发调度提示词不含批次号：前置环境是任意项目；操作是执行 `atb loop prompt --json`；预期结果是输出的 `prompt` 里不含 `batch-` 或 `--batch`，含核对入口 `loop check` 和「会话命名统一为：<条目编号>」。

#### 正常流程

##### SC-06 开发调度提示词不含批次号且含 loop check 核对入口

前置：任意项目。操作：`atb loop prompt --json`。预期：prompt 不含 `batch-` / `--batch`，含「loop check」与「会话命名统一为：<条目编号>」。

- 对应规格：SPEC-07-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_06_开发调度提示词不含批次号且含_loop_check_核对入口`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_06_开发调度提示词不含批次号且含_loop_check_核对入口"}
```

### SPEC-08 命令行入口：前置环境是任意项目；操作是执行 `atb loop check`（调度最小核对）或 `atb loop next`（领取一项）；预期结果是前者返回 `nextAction`（continue / stop / needs_attention）、当前条目与计数、输出不超过 2 KiB、不含批次编号；后者与 SPEC-01 描述的领取回执一致；`atb run receipt / release / autocommit` 不变；旧的 `batch` 子命令按 SPEC-06-1 处理。

#### 正常流程

##### SC-01 没有批次时 loop next 领到最早的已计划条目且不带批次

前置：三条已计划、未认领、无依赖的条目，磁盘上没有批次账本。操作：直接 `atb loop next --by w1 --json`（不执行任何 create）。预期：领到创建时间最早的 REQ-20261201-081；回执含 runId、itemDir、docs、workerSpec、不含 batchId；运行记录无 batchId；不新建 batches 目录。

- 对应规格：SPEC-08；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_01_没有批次时_loop_next_领到最早条目且不带批次`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_01_没有批次时_loop_next_领到最早条目且不带批次"}
```

#### 正常流程

##### SC-07 loop check 返回 nextAction continue 且不带批次编号

前置：三条可领条目、无在途。操作：`atb loop check --json`。预期：nextAction 为 continue；无 batchId 字段；标准输出不超过 2048 字节。

- 对应规格：SPEC-08；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_07_loop_check_返回_nextAction_continue_且不带批次编号`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_07_loop_check_返回_nextAction_continue_且不带批次编号"}
```

##### SC-33 队列有两百条可领条目时核对输出仍不超过两千字节

前置：200 条已计划、未认领条目，标题较长。操作：`atb loop check --json`。预期：退出码 0；nextAction 为 continue；remaining 如实为 200；无 batchId；标准输出不超过 2048 字节（边界：队列变长不应把条目清单塞进核对输出）。

- 对应规格：SPEC-08；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_33_队列有两百条可领条目时核对输出仍不超过两千字节`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_33_队列有两百条可领条目时核对输出仍不超过两千字节"}
```

### SPEC-08-1 `loop check` 返回最小核对信息：前置环境是有一条可领条目、没有在途运行；操作是 `atb loop check --json`；预期结果是返回对象含 `nextAction: "continue"`，不含 `batchId` 字段，标准输出不超过 2048 字节。

#### 正常流程

##### SC-07 loop check 返回 nextAction continue 且不带批次编号

前置：三条可领条目、无在途。操作：`atb loop check --json`。预期：nextAction 为 continue；无 batchId 字段；标准输出不超过 2048 字节。

- 对应规格：SPEC-08-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_07_loop_check_返回_nextAction_continue_且不带批次编号`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_07_loop_check_返回_nextAction_continue_且不带批次编号"}
```

### SPEC-09 定时任务的避让沿用：前置环境是定时任务到点；系统触发是启动前判断在途；预期结果是判定方式不变（读运行记录与待决账本），有在途的 AI 分析或 AI 开发运行时不启动、按小时顺延；手工 `/dev` 认领算在途由 REQ-20261201-011 处理，不在本单范围。

本项没有专用用例。

豁免专用用例：避让判定逻辑本单未改动，行为由既有绿灯用例覆盖（ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs、cron-run-trigger-req-20261030-001.test.mjs、cron-dispatch-history-bug-20261130-004.test.mjs），SC-01 佐证运行记录目录与形态不变（判定读取的仍是 runtime/dispatch/runs）。

复用红灯用例 SC-01（没有批次时 loop next 领到最早的已计划条目且不带批次，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_01_没有批次时_loop_next_领到最早条目且不带批次`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_01_没有批次时_loop_next_领到最早条目且不带批次"}
```

### SPEC-10 收口合回与定时测试互斥：前置环境是某条目 AI 开发收口要把工作区合回 dev，而定时测试正在运行；系统触发是合回；预期结果是合回先等定时测试结束再执行，等待期间运行记录保持未收尾状态，定时测试结束后合回照常完成；没有定时测试在运行时不等待。

本项没有专用用例。

豁免专用用例：合回前避让需要同时装配条目工作区、上报与定时任务运行账本，现场较重、本单未构造；收口链路由 SC-02 走到 run receipt 收口路径间接守护，已列入「待补用例」随 REQ-20261201-011 一并补，本单未改动合回与定时测试的互斥逻辑。

复用红灯用例 SC-02（人工退回已计划的受阻条目无需重新执行即可被 loop next 再领，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_02_退回已计划的受阻条目可被_loop_next_再领`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_02_退回已计划的受阻条目可被_loop_next_再领"}
```

### SPEC-11 存量数据：前置环境是升级前已有进行中的旧批次和运行记录；操作是升级后启动一轮或打开面板；预期结果是旧批次账本不再作为任何调度依据、原样保留只读，未回执的运行记录保留编号并可以继续用原运行编号交回执，记录页能看到这些记录，不丢记录（处置口径待人工确认，见修订说明）。

本项没有专用用例。

豁免专用用例：存量处置口径仍待人工确认（README 待确认第 3 条，处置口径确认后按「待补用例」补专用用例）；旧账本不参与调度与原样保留这部分已由 SC-21 落为专用用例，未回执运行记录可回执、不丢记录由 SC-02 的回执路径间接守护。

复用红灯用例 SC-02（人工退回已计划的受阻条目无需重新执行即可被 loop next 再领，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_02_退回已计划的受阻条目可被_loop_next_再领`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_02_退回已计划的受阻条目可被_loop_next_再领"}
```

### SPEC-11-1 升级后旧批次不再影响领取：前置环境是磁盘上留着一份旧的进行中批次账本及其受阻运行记录；操作是 `atb loop next`；预期结果是领取只看条目状态，不读取旧批次账本，回执里没有批次编号。

本项没有专用用例。旧批次账本不影响领取：SC-02 在现行实现里批次账本已存在，新实现下不读批次账本即可通过，属间接覆盖；专门的「磁盘留旧 batch.json」现场未构造。

复用红灯用例 SC-02（人工退回已计划的受阻条目无需重新执行即可被 loop next 再领，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_02_退回已计划的受阻条目可被_loop_next_再领`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_02_退回已计划的受阻条目可被_loop_next_再领"}
```

#### 正常流程

##### SC-21 磁盘上的旧批次账本不影响 loop next 领取且原样保留

前置：三条可领条目，磁盘上留有升级前的进行中批次账本 `batch-legacy` 及一条带批次编号、指向 REQ-20261201-081 的受阻运行记录。操作：`atb loop next --by w1 --json`。预期：领到 REQ-20261201-081，回执与新运行记录都没有 batchId；旧批次账本与旧运行记录逐字保留（只读、不丢记录）。

- 对应规格：SPEC-11-1、SPEC-11；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_21_旧批次账本不再影响_loop_next_领取`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_21_旧批次账本不再影响_loop_next_领取"}
```

### SPEC-01-3 有在途运行时不重复派发同一条目：前置环境是某条目已有一个未回执的运行；操作是执行 `atb loop next`；预期结果是这条不被再次领取，其他可领条目照常领取；同一时间全项目只存在一个实施任务（实施锁照旧生效）。

本项没有专用用例。在途不重复派发没有专用用例：SC-03 证明取空后不再产生第二条运行记录；实施锁与在途保护的既有绿灯用例见下表「受影响的既有用例」中 batch-receipt.test.mjs SC-BATCH-47～51，开发时按本规格改写后继续守护。

复用红灯用例 SC-03（队列取空后 loop next 返回 stop finished 并释放实施锁，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_03_队列取空后返回_stop_finished_并释放实施锁`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_03_队列取空后返回_stop_finished_并释放实施锁"}
```

#### 异常流程

##### SC-22 在途运行不被重复派发且不产生新运行记录

前置：A 被领取认领、运行在途未回执，B、C 可领。操作：再次 `atb loop next`；把 B、C 移出队列后第三次 `atb loop next`。预期：两次领取都不返回 A（在途条目不得被重复派发）；运行账本始终只有 A 这一条运行记录。

- 对应规格：SPEC-01-3；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_22_在途运行不被重复派发且不产生新运行记录`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_22_在途运行不被重复派发且不产生新运行记录"}
```

##### SC-30 在途未收尾时核对返回待关注且领取返回等待回执

前置：A 已被领取认领、运行在途，B、C 待领。操作：`atb loop check --json`，再 `atb loop next --by w2 --json`。预期：核对输出 nextAction 为 needs_attention、current 指向 A 的在途运行、无 batchId、不超过 2048 字节；领取返回带 stop（等待回执）、不带 itemId / runId、提示里写出在途运行编号；运行账本只有 A 这一条。

- 对应规格：SPEC-01-3、SPEC-04、SPEC-08；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_30_在途未收尾时核对返回待关注且领取返回等待回执`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_30_在途未收尾时核对返回待关注且领取返回等待回执"}
```

### SPEC-02-1 挂起待人工确认或在途的条目不重复领取：前置环境是某条目的分析正在等人工确认，或已有未回执的分析运行；操作是执行 `atb refine next`；预期结果是这条不被领取，后面的条目照常领取；只剩这类条目时返回 `stop: confirm`（或 `busy`），提示里逐项写出条目编号，不派空执行者。

本项没有专用用例。挂起待人工确认 / 在途不重复领取没有专用用例：SC-08 证明无批次时可直接领取；既有绿灯用例 refine-hold-continue-req-20261129-001.test.mjs、refine-panel.test.mjs（SC-TASK-REFINE-01）已覆盖在途与挂起口径，本单不改变该口径。

复用红灯用例 SC-08（没有分析批次时 refine next 直接领到已接受条目且不带批次，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次"}
```

#### 异常流程

##### SC-24 分析挂起与在途的条目不重复领取

前置：A、C 已接受（B 保持已计划，不进分析队列）。操作：`refine next` 领到 A → `refine hold` 挂起 A → `refine next` 领到 C → 再次 `refine next`。预期：第二次领到 C（挂起不阻塞后面的可领条目）；第三次不派发，提示「未派发：待人工确认分析：REQ-…-081」逐项列出挂起条目；运行账本里只有 A、C 两条运行记录。

- 对应规格：SPEC-02-1；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_24_分析挂起与在途的条目不重复领取`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_24_分析挂起与在途的条目不重复领取"}
```

### SPEC-02-2 本轮已回执失败的分析条目不再领取：前置环境是某条目在本轮已交过失败回执（`refine fail`）；操作是再次执行 `atb refine next`；预期结果是这条不再被领取，其余条目照常；人工「再次接受」这条条目后它可以被再领（待人工确认，见修订说明）。

本项没有专用用例。

豁免专用用例：「本轮失败条目不再领取、人工再次接受后可再领」的口径沿用现有实现且仍待人工确认（README 待确认第 2 条，口径确认后按「待补用例」补专用用例）；领取入口不再依赖批次账本这一点由 SC-08 守护。

复用红灯用例 SC-08（没有分析批次时 refine next 直接领到已接受条目且不带批次，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_08_没有分析批次时_refine_next_直接领到已接受条目且不带批次"}
```

### SPEC-03-1 队列已空时启动不进入运行态：前置环境是没有可领条目；操作是点「开始」；预期结果是提示「当前没有可领条目」，面板保持「未运行」，不产生运行记录。

本项没有专用用例。面板「当前没有可领条目」提示没有专用 UI 用例（需要新按钮 id）；命令行侧由 SC-03 间接覆盖（取空 → stop finished，不产生运行记录）。

复用红灯用例 SC-03（队列取空后 loop next 返回 stop finished 并释放实施锁，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_03_队列取空后返回_stop_finished_并释放实施锁`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_03_队列取空后返回_stop_finished_并释放实施锁"}
```

#### 异常流程

##### SC-25 队列已空时点开始不进入运行态

前置：没有已计划条目（仅一条已提交，不在队列）。操作：打开任务面板 AI 开发分区，观察「开始」按钮，并直接发起一次启动请求（`POST /api/batch/create`）。预期：「开始」按钮不可点且提示没有可领条目；启动请求被拒绝（400，提示「当前没有可领条目」）；不产生运行记录，面板保持未运行（无运行状态行、无「终止本轮」按钮）。

- 对应规格：SPEC-03-1；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_25_队列已空时点开始不进入运行态`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_25_队列已空时点开始不进入运行态"}
```

### SPEC-03-2 已有一轮在运行时重复启动被拒绝：前置环境是已有一轮 AI 开发 loop 在运行（有在途运行或还有可领条目）；操作是再点一次「开始」；预期结果是提示「已有进行中的任务：同一时间只有一轮执行」，不产生新的一轮。

本项没有专用用例。重复启动拒绝没有专用用例：SC-01 证明领取不建批次，重复启动的拦截逻辑不随本单改变；既有绿灯用例 batch-agent.test.mjs「创建参数和重复启动…」覆盖，开发时按本规格改写。

复用红灯用例 SC-01（没有批次时 loop next 领到最早的已计划条目且不带批次，`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`，`test_SC_01_没有批次时_loop_next_领到最早条目且不带批次`）的引用：

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_01_没有批次时_loop_next_领到最早条目且不带批次"}
```

#### 异常流程

##### SC-26 已有一轮在运行时重复启动被拒绝

前置：本轮已开始（`runtime/dispatch/loop.json` 有 startedAt）、无在途运行、一条已计划条目待领。操作：打开任务面板 AI 开发分区，再点一次「开始」。预期：启动请求被拒绝（提示「已有进行中的任务：同一时间只有一轮执行」）；本轮起点标记不被重置；不产生运行记录，条目仍留在队列里等待被领。

- 对应规格：SPEC-03-2；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_26_已有一轮在运行时重复启动被拒绝`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_26_已有一轮在运行时重复启动被拒绝"}
```

### SPEC-03-4 终止本轮：前置环境是一轮正在运行；操作是点「终止本轮」并二次确认（或执行 `atb loop abort`）；预期结果是之后 `loop next` 返回 `stop: aborted`、提示「任务已终止：不再派发后续项」，在途执行不受影响，实施锁保留给在途运行；终止后可以再点「开始」开新一轮。

#### 异常流程

##### SC-11 终止本轮后 loop next 返回 stop aborted 且不再派发

前置：三条可领条目，没有在途运行。操作：`atb loop abort --json`，再 `atb loop next --by w1 --json`，再 `atb loop check --json`。预期：终止回执 `aborted: true`、含「任务已终止」；`loop next` 返回 `stop: "aborted"`、不带 itemId 和 runId、提示「任务已终止：不再派发后续项」、`counts.remaining` 仍为 3；运行账本里没有运行记录；`loop check` 的 `status` 为 `aborted`、`nextAction` 为 `stop`。

- 对应规格：SPEC-03-4；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_11_终止本轮后_loop_next_返回_stop_aborted_且不再派发`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_11_终止本轮后_loop_next_返回_stop_aborted_且不再派发"}
```

##### SC-12 终止本轮不影响在途运行并保留实施锁

前置：`loop next` 领到 A 并 `claim`，B、C 待领。操作：`atb loop abort --json`，再 `atb loop next --by w2 --json`，最后对 A 的运行编号交 `run receipt --result blocked`。预期：`loop next` 返回 `stop: "aborted"`、不派发 B；A 的运行记录文件与终止前逐字相同；实施锁文件 `runtime/.locks/impl.lock` 仍存在且内容不变；运行账本里只有 A 这一条；终止后 A 仍能正常交回执，阶段变为 `blocked`。

- 对应规格：SPEC-03-4；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_12_终止本轮不影响在途运行并保留实施锁`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_12_终止本轮不影响在途运行并保留实施锁"}
```

##### SC-13 面板终止本轮需二次确认且不改写在途运行

前置：一轮运行中（A 在途、B 待领）。操作：点「终止本轮」→ 读确认框文字 → 点「取消」→ 再点「终止本轮」→ 点「终止任务」。预期：确认框说明「停止派发后续项」，且不说「在途项标记人工终止」「释放项目占用」（规格是在途不受影响、实施锁保留）；取消后终止请求数为 0、终止标记文件 `runtime/dispatch/loop.json` 不存在、在途运行仍为 `running`；确认后只发出 1 次终止请求并返回 200，`loop.json` 的 `aborted` 为 `true`；在途运行记录与终止前逐字相同；面板状态为「已终止」、显示「任务已人工终止」、不再有「终止本轮」按钮。

- 对应规格：SPEC-03-4；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_13_面板终止本轮需二次确认且不改写在途运行`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_13_面板终止本轮需二次确认且不改写在途运行"}
```

#### 正常流程

##### SC-14 终止本轮且在途未收尾时可以再开一轮

前置：同 SC-13。操作：经面板终止本轮（在途 A 还没收尾、B 还在队列里），再点开新一轮的按钮（「开始」或「启动新一轮」）。预期：终止后面板上有这个入口；点击后发出 1 次启动请求（`POST /api/batch/create`）并返回 200；`loop.json` 的 `aborted` 变回 `false`；面板不再显示「已终止」；在途运行记录自始至终不变。

- 对应规格：SPEC-03-4；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_14_终止本轮且在途未收尾时可以再开一轮`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_14_终止本轮且在途未收尾时可以再开一轮"}
```

##### SC-15 终止本轮且在途已收尾时可以再开一轮

前置：同 SC-13，经面板终止后，在途运行已经收尾（运行记录装配为已上报的形态；回执流程本身由 SC-12 守护）。操作：点开新一轮的按钮。预期：B 还在队列里，所以面板上有开新一轮的入口；点击后启动请求返回 200，不能被「当前没有可领条目」拒绝；`loop.json` 的 `aborted` 变回 `false`；B 的状态仍是已计划、等待被领。

- 对应规格：SPEC-03-4；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_15_终止本轮且在途已收尾时可以再开一轮`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_15_终止本轮且在途已收尾时可以再开一轮"}
```

##### SC-31 重复终止幂等且在途收尾后仍保持终止不派发

前置：`loop next` 领到 A 并 `claim`，B、C 待领。操作：`atb loop abort --json` 连续两次 → 对 A 交 `run receipt --result blocked` → `atb loop next --by w2 --json`。预期：两次终止回执都 aborted 为 true；在途收尾后 `loop next` 仍返回 stop aborted、不派发 B、不产生新运行记录；B 仍是已计划、留在队列里（终止态只能由人工「开始」新一轮解除）。

- 对应规格：SPEC-03-4；文件：`scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`；方法：`test_SC_31_重复终止幂等且在途收尾后仍保持终止不派发`。

```code-ref-js
{"path":"scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs","method":"test_SC_31_重复终止幂等且在途收尾后仍保持终止不派发"}
```


### SPEC-06-2 面板不再出现批次入口：前置环境是打开任务面板；操作是查看 AI 开发与 AI 分析两个分区；预期结果是面板里没有「创建批次」「重新执行」文案，标题为「AI 开发 loop」「AI 分析 loop」，有「开始」「终止本轮」「复制调度提示词」。

#### 异常流程

##### SC-10 任务面板以 loop 为中心且不再出现批次入口

前置：一条已计划条目。操作：打开「任务」页签的 AI 开发分区，等面板就绪后读面板文本。预期：含「AI 开发 loop」；不含「创建批次」、没有「重新执行」按钮；有「开始」与「复制调度提示词」按钮。

- 对应规格：SPEC-06-2；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_10_任务面板以_loop_为中心且不再出现批次入口`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_10_任务面板以_loop_为中心且不再出现批次入口"}
```

##### SC-40 分析分区以 loop 为中心且不再出现批次入口

前置：一条已接受条目（可完善）。操作：打开任务页签的 AI 分析分区，读面板文本。预期：含「AI 分析 loop」；不含「创建批次」、没有「重新执行」按钮；有「开始」按钮（SC-10 只验证了 AI 开发分区，本条补齐本规格点名的「两个分区」）。

- 对应规格：SPEC-06-2、SPEC-03；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_40_分析分区以_loop_为中心且不再出现批次入口`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_40_分析分区以_loop_为中心且不再出现批次入口"}
```

### 界面展示（README「界面展示」节，无编号规格）：加载中、读取失败、复制调度提示词

这一节对应 README「界面展示 · 控件与状态反馈」里的三条承诺，此前没有专用用例（「建议补」表里的「面板加载中 / 读取失败」两行）。

##### SC-37 面板读取期间显示读取中且按钮可见不可点

前置：一条已计划条目；读取 loop 状态的请求（GET /api/batch/current）被扣住不放行；打开任务页签的 AI 开发分区。预期：面板文字含「读取中」，不含「运行中」、没有「终止本轮」按钮；「开始」「复制调度提示词」按钮可见且「开始」不可点；放行后面板就绪、「开始」可点，期间没有发出启动请求。

**AI 测试实测红灯（2026-12-06）**：读取期间面板只显示「加载中…」而不是「读取中」，并且「开始」按钮处于可点状态（实测 isDisabled 为 false）——状态还没读到就能开一轮，与 README「按钮保持可见但不可点」不符。（r6 开发已按此修复：读取期间显示「读取中…」且「开始」不可点，现绿灯。）

- 对应规格：README「界面展示」节（控件与状态反馈，无编号规格）；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_37_面板读取期间显示读取中且按钮可见不可点`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_37_面板读取期间显示读取中且按钮可见不可点"}
```

##### SC-38 面板读取失败时显示原因与重试且不误显示运行中

前置：一条已计划条目；读取 loop 状态返回 503，原因「loop 状态暂不可读（用例注入）」；打开 AI 开发分区。预期：面板文字含「读取失败」与服务端给出的原因，并提供「重试」入口；不含「运行中」、没有「终止本轮」按钮；读取失败时不发启动请求；解除故障后点「重试」，面板就绪、「开始」可点，全程不产生运行记录。

**AI 测试实测红灯（2026-12-06）**：读取失败后面板一直停在「加载中…」，没有「读取失败：原因」也没有「重试」链接（15 秒内未出现）——与 README「读取失败」承诺不符。（r6 开发已按此修复：失败显示「读取失败：原因」与「重试」按钮，重试后恢复，现绿灯。）

- 对应规格：README「界面展示」节（控件与状态反馈，无编号规格）；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_38_面板读取失败时显示原因与重试且不误显示运行中`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_38_面板读取失败时显示原因与重试且不误显示运行中"}
```

##### SC-39 复制调度提示词后剪贴板无批次号且按钮短暂显示已复制

前置：一条已计划条目；打开 AI 开发分区，点「复制调度提示词」。预期：剪贴板文本含核对入口「loop check」、不含「batch-」「--batch」；点后按钮文字短暂变为「已复制」；只复制提示词，不发出启动请求、不产生运行记录。

**AI 测试实测红灯（2026-12-06）**：剪贴板内容三项断言都通过；但按钮文字始终是「复制调度提示词」，没有短暂显示「已复制」（当前实现只弹 toast），与 README「复制后按钮短暂显示「已复制」」不符。另记一个观察：面板复制出的提示词里只有 `loop check` 命令，没有字面的 `loop next`（「启动下一项」由执行规范说明），SPEC-07 / 07-1 未要求字面出现，故未作断言。（r6 开发已按此修复：复制成功后按钮短暂显示「已复制」再回弹，现绿灯。）

- 对应规格：README「界面展示」节、SPEC-07；文件：`scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs`；方法：`test_SC_39_复制调度提示词后剪贴板无批次号且按钮短暂显示已复制`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs","method":"test_SC_39_复制调度提示词后剪贴板无批次号且按钮短暂显示已复制"}
```

## 未覆盖范围

未覆盖的规格点与补写要求统一见上文「待补用例」，补写完成前不得视为验证完成。
