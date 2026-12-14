# 设计 — BUG-20261214-003 REQ-20261214-003/004 合回后全量测试 6 例既有用例确定性失败（创建 409 拦截与 V1 提示文案断言过时）

> 由 Agent 在分析阶段补充，人可随时批注。

## 引入来源（源单）

引入来源已定位并经 `atb show` 核验两个编号真实存在（2026-12-14 分析时核验）：

- **REQ-20261214-003 定时任务创建检测 package.json 脚本**（创建 409 拦截类，5 例）：该单给创建接口（POST /api/cron-tasks）新增「落任务前检测项目 lint 与 test:coverage 脚本、缺脚本返回 409」的行为（其 SPEC-02/SPEC-08），既有用例的项目内存卷没有预置这两份脚本，创建被新检测拦截。
- **REQ-20261214-004 设置模块 V1/V2 模式开关**（V1 提示文案断言类，1 例）：该单把用例登记检查的跳过前提从「清单是否声明 litenvi-node」改为按「生效模式」装配（人工指定优先、回落清单推导），清单未声明即生效 V1，试运行提示文案随之变化，SC-15 的旧文案断言失配。

## 根因分析

两类失败都是「既有用例没跟上源单新行为」，业务源码本身不需要改动。按调用链逐点核对过影响面：

**409 拦截类（5 例）**。检测链路：`scripts/server.mjs` 的 POST /api/cron-tasks 在 `i_validateCronTaskInput` 之后调用 `i_cronTaskScriptGaps(root)`（scripts/lib/cron-tasks.mjs）→ `f_missingCronScripts` → `f_readPackageScripts` 读项目根 package.json 的 scripts（判定口径「键存在且值为非空字符串」，文件缺失或损坏按两脚本全缺计）。`missingScripts` 非空即 409 返回缺失详情、不落任务。失败用例的内存卷 `/mock/project` 下没有 package.json 种子（`pkgUnavailable`，两脚本按缺失计），创建即被拦。同文件通过的两例（cron-tick-log 例 1、例 5）经 `f_setupNpm` 已预置种子——失败与通过的差异只在种子有无，证明判定链路正常、是 fixture 缺种子。调用链上其他使用点核对：任务创建入口只有两个端点——POST /api/cron-tasks（本类）与 POST /api/cron-tasks/setup-scripts（确认后补写并创建），后者按服务端实时缺失集合补写，两入口的检测行为均已由 REQ-20261214-003 自有用例（cron-create-script-setup-req-20261214-003.test.mjs，11 例）覆盖，无其他使用点受影响。

**文案断言类（1 例）**。检查链路：三个调用点（`atb report --dry-run`、`atb report`、批量 run receipt）统一传入 `litenviEnabled: i_effectiveLitenviEnabled(...)`（scripts/lib/litenvi-policy.mjs：人工指定值优先，未指定回落清单推导）；`i_checkCaseRegistration`（scripts/lib/case-registration.mjs）开头对 `litenviEnabled === false` 直接返回 V1 跳过提示「本项目 litenvi 生效模式为 V1，不做用例登记检查」，原「清单未声明 litenvi-node」分支（依赖 `f_litenviNodeEnabled` 现查清单）在这三个调用点上都被生效模式判定前置。SC-15 断言 `/litenvi-node/` 与新文案「litenvi 生效模式为 V1」失配。全仓断言核对：旧文案没有其他断言点（SC-15 是唯一一处），修订面收敛为一条断言。

## 方案

不引入任何开源库（纯既有用例修订，无新依赖，licenses.md 不创建）；不实现业务功能、不改生产源码：

1. **fixture 种子对齐同族口径**：cron-tick-log 文件提取文件级 `f_seedProjectPackage(fs)`（原 f_setupNpm 内联种子收敛为同一来源），例 2/3/4 经 `setup({ fs })` 接入；cron-tasks-ui 文件新增 `f_seedProjectPackage(f)`，SC-CT-01/SC-CT-04 在打开看板后调用。种子内容与 REQ-20261209-001 两段编排同族用例一致（name/version/scripts.lint/scripts.test:coverage），修订处均带「BUG-20261214-003 影响修订」注释说明因果。
2. **断言对齐生效模式文案**：SC-15 断言改为 `/litenvi 生效模式为 V1，不做用例登记检查/`，四要素注释补记修订因果（REQ-20261214-004 生效模式装配、旧文案作废），「不上报」副作用断言逐条保持不动。
3. **验证口径**：三个文件单文件运行全绿（5/5、9/9、16/16）+ `npx eslint --max-warnings 0` 三文件 0 错误 0 警告；护栏（缺脚本仍 409、V1 跳过不上报）由源单自有用例与未修订断言继续守护，本单不登记护栏用例。

## 风险与边界

- **不弱化断言**：所有修订只补前置种子与更新提示文案匹配，原有行为断言（留痕内容、落盘字段、重启恢复、不上报副作用）逐条保留；409 拦截与补写流程的行为断言完全交给 REQ-20261214-003 自有用例，本单不动它们。
- **不扩大范围**：偶发 2 例（SC-CS-09、scheduled-release 1113）属全量并发下的状态/时序敏感问题，登记时已明确不计入本 Bug（见 test-cases.md 未覆盖范围 UC-01），修复时顺带排查全量稳定性的建议留待独立单。
- **界面零改动**：本单不涉及界面调整，ui-demo.html 仅对照演示既有两条反馈路径（缺脚本 409 提示区 / 预置脚本后保存成功），供复核现象与修复后状态，不是新界面设计。
- 工作区基线：本单分析改动只落在三个测试文件与条目文档；dev 分支生产源码零改动。
