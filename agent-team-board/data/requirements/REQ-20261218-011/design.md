# 设计 — REQ-20261218-011 技术栈单文件接入：栈目录改为静态路由，取消动态加载

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

REQ-20261218-002 已合入的加载器 `loadStackSupport` 在运行时按登记表动态 `require` 栈目录文件，
为过静态检查与访问级别规则，主分支上积累三处人工批准的过渡安排（行内豁免、package.json exports
段、裸名导出），每接入一门语言都要再维护三处。人工决策（2026-12-18）：取消动态加载，改为路由
文件静态导入各语言栈文件并用 switch 固化分发。规格与用例处置见 README 与 test-cases.md
（分析轮已完成 18 例受影响用例的修订 / 作废 / 转移）。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单是仓库内模块装配方式的结构性重构，全部改动落在既有源码上，
未引入任何第三方库（无需 licenses.md）。

### 模块划分

- **`scripts/lib/stack-support/lang-router.mjs`（路由文件，重写）**：
  - 识别函数改 i_ 前缀：`i_getLanguages(projectRoot)` / `i_getLanguage(projectRoot)`，识别规则、
    主栈优先序（swift → ts → js）与返回值口径不变（SPEC-03 行为不变）；生产调用方 litenvi-policy。
  - 新增静态路由接口 `i_stackOf(language)`：文件头静态导入 js / ts / swift 三份
    `lintest-info.mjs` 的全部 i_ 契约导出（具名导入，逐个消费），按语言 switch 固化分发，返回
    按栈文件类型分组的栈对象（每组 = `version` + 该文件全部契约方法，方法名裸名）；未登记语言
    返回 null 不抛错（SPEC-01）。新增语言 = 栈目录加文件 + 一行静态导入 + 一个 case。
- **`scripts/atb.mjs`（命令入口，门禁）**：`f_ensureStackSupport` 改为经 `i_stackOf` 按静态路由表
  逐语言逐栈文件组核对 `version` 为 1、必选方法齐全（必选方法表 `f_REQUIRED_STACK_METHODS` 按
  栈文件类型登记：lintest-info 六个必选方法，lint 可选；语言清单 `f_STACK_ROUTE_LANGUAGES` 与
  i_stackOf 的 case 一一对应）——任一不合规非 0 退出并指出语言、栈文件类型与方法名
  （SPEC-04 / SPEC-07）。门禁循环放命令入口而不放 lib，是 i_stackOf 的生产消费方成立的前提
  （`atb/no-unused-exports` 要求包内 i_ 导出有跨文件消费方）。
- **`scripts/lib/litenvi-policy.mjs`**：引用同步调整——`f_detectStacks` 改调 `i_getLanguages`；
  未识别判定改按 `i_getLanguage` 返回空（002 SPEC-08 的口径：主栈为空 = 未识别），提示文字与
  行为完全不变。
- **三个 `lintest-info.mjs`（js / ts / swift）**：模块导出统一 i_ 前缀（`version` / `lint` /
  `testOne` / `testFile` / `testAll` / `lintestAll` / `lintestAllWithCoverage` / `parseResults`
  对应改 `i_`），文件私有 f_ 实现与既有 i_ 协作函数（`i_swiftModeOf` 等）不动；ts 复用 js 的
  `i_parseResults` 转出口径保持；swift `i_lintestAll` 内部改调 `i_testAll`；面向使用方的
  unavailable 提示文字（如「逐方法经 testOne 执行」）保持原文——栈对象方法名本就是裸名
  （SPEC-02）。
- **删除**：`load-stack-support.mjs`（含 2 行人工特批的 `atb/no-business-imports-in-lib` 行内
  豁免）与 `registry.mjs`（SPEC-05）。
- **`package.json`**：移除整个 exports 段（6 条 `./stack-support/...` 子路径），不新增 main 或
  其他入口面声明（SPEC-06，SC-06-01 守护转绿）。

### 影响面

- 其余现有调用方（case-run、confirm-store、batch、cron-tasks 等经既有 i_ 协作函数取用栈能力）
  不迁移、不改行为（SPEC-03）；改经路由栈对象由使用方接入条目（REQ-20261218-006 / 007 / 008）
  承担。
- 技术栈接入指南（skills/references/stack-support.md）未描述动态加载与登记表，本单无需修订；
  其守护用例抽核的符号（f_detectStacks、i_swiftTestTargetOf 等）全部仍存在。
- 验证范围（litenvi v2）：`npm run lint` 与本单关联用例（修订后的 lang-router 6 例、
  package.test.mjs 的 SC-06-01）；lintest-info 模板行为断言已按分析轮处置转 UC-01（待使用方
  接入条目承接），启动门禁失败路径不可注入转 UC-02。

## 风险与边界

- 门禁的语言清单（atb.mjs `f_STACK_ROUTE_LANGUAGES`）与 lang-router 的 switch case 是两处静态
  名单，已互相注明位置；新增语言漏追加门禁清单时表现为新语言不被门禁核对（不影响既有行为），
  由评审核对与「一行导入 + 一个 case」口径共同守护。
- 静态路由下门禁失败路径不可注入（UC-02）：坏栈目录由改动现场即时暴露——改坏任一契约文件，
  `npm run lint`（导出改动）或任一命令入口（方法缺失）立即失败，不虚构用例。
- 路由返回的栈对象暂无使用方接入条目之外的生产消费（调用方迁移在使用方条目），本单不硬凑
  可测入口（UC-01）。

## 实施记录（开发轮）

- 2026-12-18（zcode-static-stack-router）：按方案完成全部改动，均在条目工作区
  `atb/REQ-20261218-011`。验证结果：
  - `npm run lint`：0 错 0 警（含 atb/no-unused-exports / no-wrong-access-level /
    no-out-of-level-access / no-business-imports-in-lib 全部通过）。
  - `node --test scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs`：6/6 绿
    （经真实 `atb loop prompt` CLI 断言，附带跑通启动门禁通过路径）。
  - `node --test scripts/tests/config/package.test.mjs`：9 绿 1 红——SC-06-01 转绿（exports 段
    移除）；唯一红灯 SC-PACK-01（打包 skills 文档出现完整单号）为基线既有失败
    （BUG-20261218-003，与本单无关，分析轮已登记基线口径）。
- 与方案的唯一偏差：门禁核对循环的位置。方案原拟在 lang-router 内提供 `i_validateStackRoutes`，
  实测 `atb/no-unused-exports` 拦下（i_stackOf 仅文件内自用、无跨文件消费方）；改为命令入口
  f_ensureStackSupport 经 i_stackOf 逐语言核对（i_stackOf 由此成立生产消费方），核对逻辑、
  报错文案与规格要求不变。
