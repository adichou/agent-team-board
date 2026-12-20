# 测试用例 — REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言

> 本文件先给统计，再按规格逐项列用例。用例验证的是「清单里写明语言后，ATB 各入口按声明的语言路由」，规格与用例说明块的文字与 README 逐字一致。

## 用例统计

- 总数：本单登记 20 例用例（SC-01 ～ SC-20），其中 **18 例为新行为红灯用例、2 例为回归守护用例（SC-15、SC-16，实现前后都应为绿，按人工 u2 答复登记，理由见各说明块）**；另有 1 项护栏豁免（SC-00，不登记）；无未实现占位。
- 各规格用例数：SPEC-01 → SC-01、SC-02；SPEC-02 → SC-03、SC-04；SPEC-03 → SC-00（豁免）；SPEC-04 → SC-05、SC-06；SPEC-05 → SC-07；SPEC-06 → SC-08；SPEC-07 → SC-09 ～ SC-12、SC-17 ～ SC-19；SPEC-08 → SC-15；SPEC-09 → SC-13、SC-14；SPEC-10 → SC-16；SPEC-11 → SC-20。
- 测试文件五个，统一为 .test.mjs（内容为纯 JavaScript 语法、沿 tech/node.md 的 node:test 形态，由 `npm test` 自动发现）。本单不保留 .test.ts：分析轮产出的五个同名 .test.ts 副本已按人工决定在合回前删除（本仓 Node 22.12 不加载 .ts，也没有配置 TypeScript 测试命令），各用例说明处只保留指向 .test.mjs 的引用块：
  - `scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs`（语言路由侧，SC-01 ～ SC-08，bin 分区）
  - `scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs`（设置页技术栈识别、来源提示与中英文案，SC-09 ～ SC-12、SC-17 ～ SC-19，ui 分区）
  - `scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs`（定时任务，SC-13、SC-14，ui 分区）
  - `scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs`（条目覆盖率提取与发布栈解析，SC-15、SC-16，ui 分区）
  - `scripts/tests/config/package.test.mjs`（本仓清单声明守护，SC-20，config 分区；config 分区只认约定守护名 package.test.*，故与既有 package.test.mjs 同名并存）
- 为什么定时任务用例单独成文件：用例用 `t_defineUserCommand` 给 npm / node 命令替身，该接口没有逐例卸载的公开入口，放在同一文件会盖住后续用例的命令装配，所以不与覆盖率 / 发布用例混放。
- 分区、入口与 helper 链（按最终生效的 eslint.config.mjs），`testDir` = scripts/tests：
  - bin 文件：`bin/` 分区；入口为 package.json `bin.atb`（`bin/atb` → `scripts/atb.mjs`），用例经 `i_createMockAgent`（scripts/tests/lib/mock-agent.mjs）用宿主终端工具完整执行 `atb refine next` / `atb refine done`，另用 `i_gitFace`（scripts/tests/lib/atb-git-proxy.mjs）建 Git 沙盒。
  - ui 文件：`ui/` 分区；用例经 `i_openBoard` / `i_openSettings`（scripts/tests/lib/lite-board.mjs、setting_util.mjs）实际执行 `atb serve` 启动命令，并经 lite-browser 导航到 127.0.0.1 的看板首页；定时任务用例另经 `i_runPollCycle` 推进页面轮询；SC-19 经 `i_pageI18n`（scripts/tests/lib/i18n-page-script.mjs）导入页面加载的同一份词典；发布用例经 `i_createPublishRemote` / `i_installPublishRemote`（scripts/tests/lib/publish-remote.mjs）挂测试远端。
  - config 文件：`config/` 分区；守护已登记的 packageJsonPath（仓库 package.json），经 lite-fs 门面真实读取清单并断言字段。
- 环境边界：看板数据与假项目落 lite-fs 内存卷；Git 用 lite-cmd-git 或内存 Git；外部 node / npm 命令与 git 推送在命令边界打桩，命令账本作观测面；定时任务用例另控制时钟边界（lite-timer）与页面周期定时（暂停时钟）。
- 关联用例命令：`node --test scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs scripts/tests/config/package.test.mjs`（项目声明了 TypeScript 测试命令时用该命令替换 `node --test`）；lint：`npm run lint`。
- 当前结果（2026-12-20，Node v22.12.0）：lint 0 错误 0 警告（当时的用例文件为 .test.ts，均受管并通过）。因 Node 22.12 不加载 .ts，无法直接执行 .test.ts，把同一内容临时复制为 .mjs 运行后删除副本：20 例中 18 例为预期的断言红灯（`ERR_ASSERTION`，实现未落地；SC-01 ～ SC-08 为上一轮实测，SC-09 ～ SC-20 为本轮实测），SC-15、SC-16 为预期的绿（回归守护）。按人工确认的口径，本单以 `--no-red-tests --reason` 声明完成分析。
- 开发后结果（2026-12-20，Node v22.12.0）：`npm run lint` 0 错误 0 警告；关联用例命令 31 例全部通过（本单 20 例转绿，其中 SC-15、SC-16 保持绿；既有 package.test.mjs 11 例保持绿）；与界面文案相关的 i18n 既有用例一并复跑通过。

### 用例影响（既有用例）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| BUG-20261217-017 两例（TS 项目登记 mjs 用例被拒） | scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs | SPEC-02 | 假项目清单无 atb 声明，走自动检测，预期不变 | 保留；开发后应保持绿灯 | `node --test scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` |
| REQ-20261216-009 TS 用例相关 | scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs | SPEC-03 | 无 atb 声明，自动检测不变 | 保留 | `node --test scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs` |
| REQ-20261218-001 SC-04 / SC-07（设置读取返回 TypeScript 技术栈、设置页显示 TypeScript 命令） | scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs | SPEC-07 | 假项目清单无 atb 声明，走自动检测，预期不变；提示行不写来源片段 | 保留；开发后应保持绿灯 | `node --test scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs` |
| BUG-20261219-016 SC-LN-01 / SC-LN-02（定时任务静态检查段经 npm run lint） | scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs | SPEC-09 | 假项目清单无 atb 声明，走自动检测（声明 typescript 依赖即 js + ts 两栈），预期不变 | 保留；开发后应保持绿灯 | `node --test scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs` |
| REQ-20261218-006 SC-01 ～ SC-04（覆盖率逐栈定向运行、定时覆盖率任务） | scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs | SPEC-08、SPEC-09 | 假项目清单无 atb 声明，走自动检测，预期不变 | 保留 | `node --test scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs` |
| REQ-20261218-007 SC-2（纯 SwiftPM 项目发布被拦） | scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs | SPEC-10 | 夹具无 package.json、无 atb 声明，预期不变 | 保留 | `node --test scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` |
| BUG-20261219-004 SC-01 ～ SC-03（npm 有效上架目标与发布上传） | scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs | SPEC-10 | 夹具清单无 atb 声明，走自动检测，预期不变 | 保留 | `node --test scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs` |
| ATB 清单守护（包名、命令入口、测试前置检查） | scripts/tests/config/package.test.mjs | SPEC-11 | 只读 name / bin / scripts，不断言 atb 字段；本单加 atb 声明不影响既有断言 | 保留；本单守护（SC-20）写进同一个 package.test.mjs | `node --test scripts/tests/config/package.test.mjs` |

核查范围（按被改动的入口反查）：在 scripts/tests 全量检索 `i_getLanguages`、`i_getLanguage`、`i_stackOf`、`f_detectTaskStacks`、`api/tasks/settings`、`/api/testing/case-coverage`、定时任务运行（立即运行 / `f_executeRun`）、`/api/build-publish` 启动、`typescript` 依赖清单与 refine 领取提示的断言，只有上述文件直接断言语言或技术栈识别结果、或驱动三处下游；其余用例的假项目清单都没有 atb 字段，按 SPEC-03 / SPEC-07 ～ SPEC-10 的「无声明沿用自动检测」行为不变。依赖库调试面板（scripts/lib/dep-debug.mjs）的 stacks 只区分 node / swiftpm 清单来源，不区分 js 与 ts，没有受影响用例。生产侧其余直接读清单的读取方已反查：`scripts/server.mjs` 的 `f_detectTaskStacks`（纳入 SPEC-07）与 `scripts/lib/litenvi-policy.mjs` 第 158 行（按路由结果映射标注名，不直接读清单），没有第三处各自读 typescript 依赖的入口。

### 场景登记

| 场景 | 来源与用户可见结果 | 去处 |
| --- | --- | --- |
| SCEN-01 声明 js 且有 typescript 依赖 | refine next 领取提示不再带 TypeScript | （对应：SPEC-01 SC-01） |
| SCEN-02 声明 js | refine done 接受新登记的 .mjs 用例 | （对应：SPEC-01 SC-02） |
| SCEN-03 声明 ts 且无 typescript 依赖 | refine next 领取提示带 TypeScript 生成约定 | （对应：SPEC-02 SC-03） |
| SCEN-04 声明 ts | refine done 拒绝新登记的 .mjs 用例并提示 .test.ts | （对应：SPEC-02 SC-04） |
| SCEN-05 语言值非法 | refine next 提示字段路径与允许值，回落自动检测 | （对应：SPEC-04 SC-05） |
| SCEN-06 atb 不是对象 | refine next 提示字段路径与允许值，回落自动检测 | （对应：SPEC-04 SC-06） |
| SCEN-07 声明 js 的 Swift 混合项目 | 技术栈标注仍含 Swift、不含 TypeScript | （对应：SPEC-05 SC-07） |
| SCEN-08 技术栈接入指南 | 写明两种声明写法 | （对应：SPEC-06 SC-08） |
| SCEN-09 无声明 | 自动检测结果不变 | （对应：SPEC-03 SC-00） |
| SCEN-10 非法声明后的 refine done | 回执侧回落自动检测，不拒绝、不提示（人工 u1） | （处置：UC-01） |
| SCEN-11 声明 js / ts 的项目生成条目覆盖率 | 不判不支持；按引用文件扩展名选栈，结果不变 | （对应：SPEC-08 SC-15） |
| SCEN-12 声明 js 且有 typescript 依赖、无 tsx 的项目跑定时任务 | 只按 JS 栈跑，运行成功 | （对应：SPEC-09 SC-13） |
| SCEN-13 声明 ts、无 typescript 依赖与 tsx 的项目跑定时任务 | 多跑 TS 栈，如实记「覆盖率测试未运行」、不提 Bug | （对应：SPEC-09 SC-14） |
| SCEN-14 声明 js / ts 的项目一键发布 | 解析出发布栈，走 npm 通道，结果不变 | （对应：SPEC-10 SC-16） |
| SCEN-15 设置页技术栈识别 | 接口 stacks 与「测试运行器」分区按声明显隐 | （对应：SPEC-07 SC-09 ～ SC-12） |
| SCEN-16 设置页提示行写明来源 | 两种声明都写「来自 package.json 显式声明」，英文界面有对应文案 | （对应：SPEC-07 SC-17 ～ SC-19） |
| SCEN-17 设置页遇到非法声明 | 回落自动检测、不报错、不写来源片段 | （处置：UC-03） |
| SCEN-18 本仓自身 | 清单加声明后按 JS 路由本仓 | （对应：SPEC-11 SC-20） |

## 具体用例

### 正常流程

### SPEC-01 显式声明 js

前置环境：Node.js 项目根 package.json 写有 `"atb": { "language": "js" }`（dependencies / devDependencies 是否声明 typescript 均可）。用户操作或系统触发：任何读取项目语言的入口——AI 分析领取（`atb refine next`）与回执核验（`atb refine done`）、AI 开发派发提示与上报核验、语言能力路由。预期结果：语言路由只命中 js（不再因 typescript 依赖同时命中 ts），项目按 JS 路由——领取与派发提示的技术栈只标注 Node.js，不出现「TypeScript 生成约定」与 .test.ts 命名提示；本轮新登记的 .js / .mjs / .cjs 用例不再被「项目识别为 TypeScript」拒绝；定时任务只按 JS 栈跑（SPEC-09）。

##### SC-01 显式 js 时领取提示不再带 TypeScript

前置数据：清单声明 litenvi-node 与 typescript 依赖、`atb.language` 为 "js"。操作：模拟 Agent 执行 `atb refine next --by refine-1 --json`。预期：输出不含「TypeScript 生成约定」；技术栈标注不含 TypeScript。独立观测：命令输出全文。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitJsRoutesAsNodeOnly"}
```

##### SC-02 显式 js 时新登记 mjs 用例被 refine done 接受

前置数据：同 SC-01，另有具名红灯样例 scripts/tests/bin/tasks/sample.test.mjs，条目 test-cases.md 用 code-ref-js 引用它。操作：写文档后 `atb refine done`（node --test 在命令边界回答断言失败 TAP，ESLint 用仓库真实配置检查样例）。预期：退出码 0；输出不含样例文件的技术栈不一致报错。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitJsAcceptsMjsCases"}
```

### SPEC-02 显式声明 ts

前置环境：Node.js 项目根 package.json 写有 `"atb": { "language": "ts" }`（未声明 typescript 依赖也可以）。用户操作或系统触发：同 SPEC-01 的各入口。预期结果：语言路由命中 js 与 ts 两个栈（与自动识别到 typescript 依赖时相同——TypeScript 项目同时是 Node.js 项目），项目按 TS 路由——提示的技术栈含 TypeScript 并附「TypeScript 生成约定」（测试用例 .test.ts 命名）；本轮新登记的 .js / .mjs / .cjs 用例被拒绝，错误点名该文件并提示改用 .test.ts；定时任务多跑一路 TS 栈（SPEC-09）。

##### SC-03 显式 ts 时领取提示带 TypeScript 生成约定

前置数据：清单声明 litenvi-node、去掉 typescript 依赖、`atb.language` 为 "ts"。操作：`atb refine next`。预期：输出含「TypeScript 生成约定」；技术栈标注含 TypeScript。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitTsRoutesAsTypeScript"}
```

##### SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test.ts

前置数据：同 SC-03 并登记 .mjs 样例引用。操作：`atb refine done`。预期：退出码非 0；错误点名 sample.test.mjs；错误含 .test.ts。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitTsRejectsMjsCases"}
```

### SPEC-03 无声明时沿用自动检测

前置环境：package.json 没有 atb 字段，或 atb 里没有 language。用户操作或系统触发：同 SPEC-01 的各入口。预期结果：与改动前完全一致——根目录有 package.json 识别为 JS，清单声明 typescript 依赖时同时识别为 TS，有 Package.swift / .xcodeproj / .xcworkspace 时识别为 Swift。

##### SC-00 无声明时沿用自动检测

豁免专用用例：无声明沿用既有自动检测，属护栏行为，不登记新红灯用例；现有用例 scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs 与 scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs 已锁定「清单声明 typescript 即识别为 TS」的自动检测结果，开发后应保持绿灯；无声明的项目设置页提示行不写来源片段（SPEC-07）、定时任务仍按自动识别的栈逐栈跑（SPEC-09），同属护栏。

### 异常流程

### SPEC-04 非法声明提示字段路径与允许值

前置环境：package.json 的 atb 不是对象，或 atb.language 不是 "js" / "ts"（大小写不同的写法、空串、数字、数组、对象都算非法）。用户操作或系统触发：`atb refine next`。预期结果：领取输出含一句提示，点名字段路径 atb.language 并写出允许值 js、ts（形如「允许值：js、ts」）；语言识别按「无声明」回落到原有自动检测，领取照常进行。提示只在 `atb refine next` 的领取输出里给出一次；`atb refine done` 回执侧对非法声明同样回落自动检测，不拒绝完成、也不重复提示（人工已确认）。设置页技术栈识别对非法声明同样回落自动检测、不报错、不写来源提示（SPEC-07）。

##### SC-05 语言值非法时领取提示字段路径与允许值

前置数据：清单声明 typescript 依赖，`atb.language` 为 "python"。操作：`atb refine next`。预期：输出含 atb.language；同一句提示写出允许值 js、ts。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testInvalidLanguageValueIsReported"}
```

##### SC-06 atb 不是对象时领取提示字段路径与允许值

前置数据：atb 为字符串 "js"。操作：`atb refine next`。预期：输出含 atb 或 atb.language；同一句提示写出允许值 js、ts。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testNonObjectAtbIsReported"}
```

### 其他约束

### SPEC-05 显式声明不影响 Swift 识别

前置环境：package.json 写有 `"atb": { "language": "js" }`，项目根另有 Package.swift（或 .xcodeproj / .xcworkspace）。用户操作或系统触发：`atb refine next`。预期结果：技术栈标注同时含 Node.js 与 Swift，不含 TypeScript，也不出现「TypeScript 生成约定」——声明只决定 Node.js 侧用 js 还是 ts。

##### SC-07 显式 js 不影响 Swift 识别

前置数据：`atb.language` 为 "js" 且保留 typescript 依赖，项目根另有 Package.swift。操作：`atb refine next`。预期：技术栈标注含 Swift；输出不含「TypeScript 生成约定」。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testExplicitJsKeepsSwift"}
```

### SPEC-06 文档化两种声明写法

前置环境：随仓库分发的技术栈接入指南 skills/references/stack-support.md。用户操作或系统触发：读取该指南（`atb refine next` 等命令入口会把它刷新到看板运行时技能目录 agent-team-board/runtime/skills/references/）。预期结果：指南同时写明 `"language": "js"` 与 `"language": "ts"` 两种写法，并说明不写时的自动检测规则。

##### SC-08 技术栈接入指南写明两种显式声明写法

前置数据：无 atb 声明，项目根带仓库 skills 目录。操作：`atb refine next`（命令入口先刷新运行时技能）后读取 agent-team-board/runtime/skills/references/stack-support.md。预期：文件已刷新；同时含 "language": "js" 与 "language": "ts"。

```code-ref-js
{"path": "scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs", "method": "testStackSupportGuideDocumentsDeclaration"}
```

### SPEC-07 设置页技术栈识别认显式声明并写明来源

前置环境：Node.js 项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }`，人工在看板打开设置页「任务流程」。用户操作或系统触发：页面读取任务设置（`GET /api/tasks/settings`，`scripts/server.mjs` 的 `f_detectTaskStacks` 现算返回 stacks）。预期结果：识别结果先看显式声明——声明 js 时 stacks 为 `["node"]`（即使声明了 typescript 依赖也不含 typescript），声明 ts 时为 `["node", "typescript"]`（即使没有 typescript 依赖）；Swift 工程文件的识别不变。设置页「测试运行器」分区按 stacks 显隐：声明 js 时不显示「TypeScript 测试命令」，提示行「已识别技术栈」只写 Node；声明 ts 时显示该命令，提示含 TypeScript。识别结果来自显式声明时，提示行在技术栈清单后追加固定片段「（来自 package.json 显式声明）」，英文界面显示「(declared in package.json)」——片段作为一条静态词条登记进 scripts/web/i18n.js，中英文同步。没有声明或声明非法时，沿用原来的「按 typescript 依赖识别」，提示行不写来源片段。

##### SC-09 显式 js 时设置读取不再识别 typescript

前置数据：/mock/project/package.json 声明 typescript 依赖、`atb.language` 为 "js"。操作：`GET /api/tasks/settings`。预期：状态 200；stacks 为 ["node"]。独立观测：接口响应。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitJsSettingsStacksOmitTypeScript"}
```

##### SC-10 显式 ts 时设置读取识别 typescript

前置数据：清单无 typescript 依赖、`atb.language` 为 "ts"。操作：`GET /api/tasks/settings`。预期：状态 200；stacks 为 ["node", "typescript"]。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitTsSettingsStacksIncludeTypeScript"}
```

##### SC-11 显式 js 时设置页不显示 TypeScript 测试命令

前置数据：同 SC-09。操作：打开设置页「任务流程」。预期：「测试运行器」分区可见；`#trtTsTestCommand` 不渲染；`#trtStackHint` 含「已识别技术栈」与 Node，不含 TypeScript。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitJsSettingsPageHidesTsCommand"}
```

##### SC-12 显式 ts 时设置页显示 TypeScript 测试命令

前置数据：同 SC-10。操作：打开设置页「任务流程」。预期：「测试运行器」分区可见；`#trtTsTestCommand` 可见；`#trtStackHint` 含「已识别技术栈」与 TypeScript。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitTsSettingsPageShowsTsCommand"}
```

##### SC-17 显式 js 时设置页提示行写明来自显式声明

前置数据：同 SC-09。操作：打开设置页「任务流程」。预期：`#trtStackHint` 含「已识别技术栈」与「来自 package.json 显式声明」，不含 TypeScript。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitJsSettingsHintNamesDeclarationSource"}
```

##### SC-18 显式 ts 时设置页提示行写明来自显式声明

前置数据：同 SC-10。操作：打开设置页「任务流程」。预期：`#trtStackHint` 含 TypeScript 与「来自 package.json 显式声明」。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testExplicitTsSettingsHintNamesDeclarationSource"}
```

##### SC-19 来源提示的中英文案在界面词典同步

前置数据：同 SC-09。操作：打开设置页「任务流程」后读取页面加载的界面词典（scripts/web/i18n.js 的静态英文词典）。预期：词典有词条「（来自 package.json 显式声明）」，译文与中文不同并写明 package.json。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs", "method": "testDeclarationSourceHintHasEnglishEntry"}
```

### SPEC-08 条目覆盖率提取随声明项目照常识别

前置环境：项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }`，条目 test-cases.md 登记了用例引用。用户操作或系统触发：在条目详情生成覆盖率（`POST /api/testing/case-coverage`）。预期结果：显式声明的项目被识别出技术栈，不判「本栈不支持覆盖率」；每个引用按被引文件的扩展名选栈运行（.mjs / .js 引用走 JS 栈，.ts 引用走 TS 栈），与声明无关；覆盖率表提取、报告生成与不声明时一致。说明：这一处只把路由结果用于「有没有识别出技术栈」这道门，路由结果变化后用户可见结果不变，专用用例是回归守护（实现前后都应为绿）。

##### SC-15 显式 js 的项目条目覆盖率照常生成且按引用文件选栈

前置数据：/mock/project/package.json 声明 typescript 与 tsx 依赖、`atb.language` 为 "js"，条目只登记一个 code-ref-js 引用（scripts/tests/demo.test.mjs 的 passCase）；node 覆盖率调用在命令边界装配为通过输出（TAP + 覆盖率表）。操作：`POST /api/testing/case-coverage`。预期：状态 200、coverage.ok 为 true；node 命令账本恰一次覆盖率调用，实参含被引 .mjs 文件且不带 tsx；coverage-report.md 落盘并保留覆盖率表。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs", "method": "testCoverageExtractionFollowsDeclaredProject"}
```

### SPEC-09 定时任务按声明的语言逐栈跑覆盖率

前置环境：项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }`，看板有一条启用的定时任务。用户操作或系统触发：任务页点「立即运行」（或定时到期自动运行），`scripts/lib/cron-tasks.mjs` 的 `f_executeRun` 经语言路由取 Node 系栈清单，逐栈取覆盖率运行方式并执行。预期结果：声明 js 时 Node 系栈只有 JS 一栈——静态检查段照常执行，覆盖率测试段只跑一次 JS 栈命令（不带 tsx），清单即使声明 typescript 依赖、没有 tsx 也不再出现「覆盖率测试未运行：缺少 tsx 加载器」，运行整体成功；声明 ts 时多跑一路 TS 栈——TS 栈按既有口径取运行器（任务设置的 TypeScript 测试命令优先，其次清单声明 tsx），都取不到时不拿 JS 栈顶替，运行按失败收尾，摘要为「覆盖率测试未运行：缺少 tsx 加载器…」，测试段记未执行，不自动提 Bug。

##### SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率

前置数据：一条启用的定时任务；/mock/project/package.json 带 lint 脚本、声明 typescript 依赖、`atb.language` 为 "js"，未声明 tsx、未配置 TypeScript 测试命令；npm 与 node 命令替身回应通过；时钟不推进。操作：任务行点「立即运行」，等运行落终态。预期：运行状态 ok；摘要不含「覆盖率测试未运行」；node 命令账本恰一次调用且实参不含 tsx；测试段记通过。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs", "method": "testCronExplicitJsRunsJsStackOnly"}
```

##### SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx

前置数据：一条启用的定时任务；清单带 lint 脚本、无 typescript 依赖、`atb.language` 为 "ts"，未声明 tsx、未配置 TypeScript 测试命令；命令替身与时钟同 SC-13。操作：任务行点「立即运行」，等运行落终态。预期：运行状态 failed；摘要含「覆盖率测试未运行」并点名 tsx；node 命令账本没有任何调用；不产生 Bug。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs", "method": "testCronExplicitTsRunsTsStack"}
```

### SPEC-10 发布栈解析不因声明丢失发布能力

前置环境：项目根 package.json 写有 `"atb": { "language": "js" }` 或 `"atb": { "language": "ts" }` 并配置了 npm 发布（name 与 publishConfig.registry）。用户操作或系统触发：从版本计划一键发布，`scripts/lib/build-publish.mjs` 的 `f_releaseStackOf` 取命中栈里第一个带发布能力的栈，供打包命令、上架目标与清单读取使用。预期结果：声明 js / ts 的项目都解析出发布栈，上架目标为 npm，不出现「当前技术栈未配置发布，无法发布」，十三步照常执行。说明：js 与 ts 两栈的打包命令（npm pack）、上架目标（npm）、清单读取完全相同，路由结果变化后用户可见结果不变，专用用例是回归守护（实现前后都应为绿）。

##### SC-16 显式 ts 的项目发布栈解析照常走 npm 通道

前置数据：清单带 publishConfig.registry 与 `atb.language` 为 "ts"（无 typescript 依赖）并提交进 main / dev，发布文档、版本计划草稿与已合入条目齐备；npm 与 git 推送在命令边界打桩。操作：创建发布运行并启动，等运行收尾。预期：错误信息不含「当前技术栈未配置发布」；动作清单至少一步已执行；运行状态 succeeded。

```code-ref-js
{"path": "scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs", "method": "testReleaseStackResolvesForDeclaredProject"}
```

### SPEC-11 本仓 package.json 显式声明 ATB 项目语言为 js

前置环境：本仓（agent-team-board）全部源码与用例都是 .mjs，清单因类型检查声明 typescript 依赖。用户操作或系统触发：本单开发时在本仓 package.json 加上 `"atb": { "language": "js" }`；之后任何读取本仓项目语言的入口（AI 分析领取与回执、AI 开发派发、设置页技术栈识别、定时任务）。预期结果：ATB 按 JS 路由本仓——`atb refine next` 不再带「TypeScript 生成约定」，新登记的 .mjs 用例不再被「项目识别为 TypeScript」拒绝，设置页「已识别技术栈」只写 Node 并写明来自显式声明；typescript 依赖保留不动（声明语言只影响 ATB 的路由，不影响类型检查）；定时任务不再多跑一路 TS 栈（本仓未声明 tsx）。本仓既有 .mjs 用例红灯的解除由 BUG-20261220-001 / BUG-20261220-002 验收，不在本单重复登记。

##### SC-20 本仓清单显式声明 ATB 项目语言为 js

前置数据：本仓 package.json。操作：读取清单的 atb 字段与依赖分组。预期：atb 是对象且 atb.language 为 "js"；dependencies / devDependencies 仍含 typescript。独立观测：清单文件内容。

```code-ref-js
{"path": "scripts/tests/config/package.test.mjs", "method": "test_本仓清单显式声明_ATB_项目语言为_js"}
```

## 未覆盖范围

- **UC-01 非法声明时 `atb refine done` 的提示**：SPEC-04 的红灯用例只登记了 `refine next` 一侧；回执侧对非法声明没有登记用例。（结论：人工 u1 答复——不提示；回执侧同样回落自动检测、不拒绝、不提示，维持现有设计，无需补用例；落实：README SPEC-04 已写明「提示只在领取输出里给出一次」，属护栏行为，不登记红灯用例）
- **UC-02 覆盖率提取、定时任务、发布栈解析**：上一轮以「经同一路由取结果」为由未单独设计行为。（结论：人工 u2 答复——要单独写用例；落实：已补 SPEC-08（条目覆盖率提取，SC-15）、SPEC-09（定时任务，SC-13、SC-14）、SPEC-10（发布栈解析，SC-16）。如实说明：三处里只有定时任务的用户可见结果随声明变化（声明 js 少跑一路 TS 栈、声明 ts 多跑一路 TS 栈），SC-13 / SC-14 为新行为红灯用例；覆盖率提取只把路由结果用于「是否识别出技术栈」这道门、发布栈解析在 js / ts 两栈上的结果相同，SC-15 / SC-16 是实现前后都应为绿的回归守护用例）
- **UC-03 设置页对非法声明与对声明来源的提示**：来源提示上一轮按不新增文案处理；非法声明回落自动检测属护栏。（结论：人工 u3 答复——写明来源；落实：已补 README SPEC-07 与 SC-17（声明 js）、SC-18（声明 ts）、SC-19（中英文案，scripts/web/i18n.js 两语言同步）。仍不登记用例的是护栏部分：非法声明时设置页回落自动检测、不报错、不写来源片段，与 REQ-20261218-001 的自动检测结果一致；无声明时提示行不写来源片段由 SC-00 豁免说明承接）
- **UC-04 更多非法值形态**：只登记了字符串非法值与非对象 atb 两种代表形态，其余非法形态共用同一条判定，不逐个罗列。（结论：已答复——人工确认非法声明按「提示并回落自动检测」处理、语言值大小写敏感、只接受小写 js / ts，符合预期；落实：README SPEC-04 已写明大小写敏感与回落口径，SC-05 / SC-06 按两种代表形态登记，其余非法形态共用同一判定、不逐个罗列）
