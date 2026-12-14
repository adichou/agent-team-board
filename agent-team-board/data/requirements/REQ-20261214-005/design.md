# 设计 — REQ-20261214-005 版本计划中需要执行 npm test，也要提前检测项目中是否有相关的命令

> 由 Agent 在分析（refine）阶段先行补全实施要点，人可随时批注；开发阶段按此实施并回填实际改动。

## 背景

版本计划发布的动作清单第一步是「main 全量测试」（确认后在 main 隔离工作树跑 `npm test`，REQ-20261201-009 建步、REQ-20261212-005 定序）。执行步读 main 引用上的 `package.json` 判定 `scripts.test` 是否配置，没配置就跳过并在结果行注明——但用户在确认发布之前（发布前检查清单、二次确认弹窗）看不到这个状态，未配置的项目检查全绿、测试被静默跳过。本单在发布前检查中补一项「main 全量测试」检测，把「会不会真的跑测试」提前亮出来；执行步行为不变。

## 方案

**落点：`scripts/lib/build-publish.mjs` 的 `i_precheck`（发布自动检查），一个检查项，无新接口、无新表。**

- **插入位置**：在既有「main 本地依赖」检查块（REQ-20261116-003，约 line 699–709）之后追加一段同构的 `try/catch` 检查，紧随其后推入 `checks`——两者读同一份 main 清单，相邻放置便于对照。
- **读取复用**：直接调本模块既有私有函数 `f_mainManifestOf(root)`（git show `main:package.json`；无清单返回 null，JSON 解析失败抛 `i_AtbError`，文案「main 分支 package.json 解析失败：<原因>」）。该读取与执行步 `build-main-test.mjs i_runMainTest` 内的 `f_mainManifest` 同一形态，保证「检测看到的」与「执行要用的」是同一份清单；不新建读取函数，也不引入 cron-tasks 的读取（场景与目标文件不同，见边界）。
- **判定口径**：`typeof manifest.scripts?.test === 'string' && manifest.scripts.test.trim()` 非空 = 已配置——与执行步跳过判定（build-main-test line 91）、REQ-20261214-003 的脚本判定同一口径。四种形态的行文案（label / ok / advisory / detail）照 README「界面设计」表逐字实现：
  - 已配置：`{ label: 'main 全量测试', ok: true, detail: '已配置 test 脚本，发布时将先执行 main 全量测试' }`
  - 未配置：`{ label: 'main 全量测试', ok: true, advisory: true, detail: '未配置 test 脚本，发布时将跳过 main 全量测试；如需发布前跑全量测试，请在 package.json 的 scripts 里配置 test 并合入 main 后重新检查' }`
  - 无清单：`{ label: 'main 全量测试', ok: true, detail: '无 package.json（非 Node 项目），发布不执行全量测试' }`
  - 清单损坏：`{ label: 'main 全量测试', ok: false, detail: e.message }`（catch 分支，`e.message` 即 `f_mainManifestOf` 抛出的解析失败文案）
- **不改的部分**：`i_plan` / `mainTest.configured` / 执行链路（`i_start`、`f_mainTestStep`、`build-main-test.mjs`）一律不动；发布计划步骤文案与动作清单顺序不变；前端（`scripts/web/`）零改动——检查清单由既有 `checkItem` 渲染器按 `ok / advisory` 自动出 ✓ / △ / ✕，提醒态样式 `bld-check-adv` 已存在。
- **用例**：`scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs`（分析阶段已写好并保持红灯，开发落地后转绿；断言与 README 规格文字逐字对应，实现时不要改行文案，改文案须同步 README 与用例）。

**开源选型（REQ-20260909-015）**：无新增依赖——检测复用本模块既有读取函数与检查项模式，纯自研，理由：引用了哪些库（无新库）/ 无合适库的原因（这是本仓库既有检查清单模式的自然延伸，不是通用能力，开源库无可复用对应物）。

## 风险与边界

- **与 REQ-20261214-003（定时任务创建脚本检测）不共用代码**：那个在定时任务创建入口、查工作区 `package.json` 的 `lint` / `test:coverage` 并经确认自动写入；本单在发布预检、查 main 引用清单的 `scripts.test`、纯只读。判定口径（键存在且非空字符串）一致但各自复用所在链路已有函数，避免发布模块反向依赖 cron-tasks 的创建接口（`i_cronTaskScriptGaps` / `setup-scripts` 是定时任务场景专用，发布用它会把「写工作区文件」的语义带进发布链路）。
- **清单损坏时的重复提示**：既有「main 本地依赖」「依赖版本是否存在」两项在 main 清单损坏时已各自报不通过（同一解析异常），本项再加一行 ✕——有意保留：每个检查项对自身负责的口径自含报告（发布测试角度），与 REQ-20261213-004「file: 声明不重复报告」的取舍不同——那里两查同源（都查依赖声明），这里报告角度不同（跑不了测试 vs 依赖不可信），保留各自明细。
- **提醒不阻塞的取舍**：未配置 `test` 只提醒不加拦，理由：执行阶段跳过语义是 REQ-20261201-009 已确认行为（非 Node 项目、无测试项目也要能发布），检查环节加拦截会改变发布门槛、与 SPEC-06「既有执行行为不变」冲突；提醒 + 补配指引已满足「提前知晓」的诉求。若人工希望未配置就拦发布，需另行确认改规格（记入待确认，不自行实施）。
- **文案不带 i18n**：检查项 label / detail 为服务端生成结果文案，与既有检查项（「main 本地依赖」等）同口径，不进 `scripts/web/i18n.js` 文案表，无中英文同步负担。
