# BUG-20261214-003 REQ-20261214-003/004 合回后全量测试 6 例既有用例确定性失败（创建 409 拦截与 V1 提示文案断言过时）

- 状态：submitted（待人工接受）
- 归属：独立 Bug
- 引入来源：REQ-20261214-003（创建 409 拦截类，5 例）、REQ-20261214-004（V1 提示文案断言类，1 例）——两个编号已经 `atb show` 核验真实存在
- 创建：2026-12-14T00:47:19.506Z

## 问题现象

REQ-20261214-003（定时任务创建检测 package.json 脚本）与 REQ-20261214-004（设置模块 V1/V2 模式开关）合回 dev 后，dev 全量测试（`npm test`）不再全绿，阻塞以全量结果作为收口与发布门槛的可信基线。以下均为已复现事实（两遍全量 + 两遍单文件复测），错误信息为原文摘录。

**确定性失败 6 例**（两遍全量全部复现），分两类：

1. 创建 409 拦截类（5 例）——REQ-20261214-003 在创建定时任务接口落任务前检测项目 package.json 的 lint 与 test:coverage 脚本，既有用例的内存卷项目没有预置这两份脚本，创建被 409 拒绝，报错「创建任务接口应成功：409」或页面断言「保存后列表应即时出现新任务」失败：
   - `scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs` 3 例：「没有任务到点与错过跳过的检查各留一行」「延后判定留一行并带下次尝试时刻」「检查自身抛错也留一行且循环继续」（同文件的例 1、例 5 因已预置脚本而通过）；
   - `scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` SC-CT-01、SC-CT-04（保存后列表不出现新任务）。
2. 文案断言类（1 例）——REQ-20261214-004 起，用例登记检查按「生效模式」装配，清单未声明 litenvi-node 的项目生效 V1，试运行提示改为「本项目 litenvi 生效模式为 V1，不做用例登记检查」，旧断言 `/litenvi-node/` 不再命中：`scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` SC-15。

**偶发失败 2 例**（两遍全量都出现，但单文件复跑两遍均绿，不计入本 Bug 修复范围）：`cron-create-script-setup-req-20261214-003` SC-CS-09（全量下新建按钮超时，疑全量状态干扰）、`scheduled-release-skip-reason` 1113（全量下 atb serve 版本检测自动重启偶发占用预算）。

受影响用例本身与本次合入的业务改动无关：6 例失败的根因都是既有用例的 fixture 种子与文案断言未跟上源单新行为，业务源码无需改动。

## 复现步骤

1. 准备环境与数据：dev 分支，Node 依赖已安装（`npm install`）；第一遍被测提交 83cfe9b4（全量日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-14T00-43-05-460Z.log`），第二遍 REQ-20261214-005 合回后被测提交 2138e455（日志 `fulltest-2026-12-14T01-22-02-431Z.log`）。
2. 全量复现：`npm test`——两遍分别 2300 例 / 2304 例中出现上节所列 8 例失败，两遍结果一致。
3. 单文件确定性复现（修订前口径，任一 dev 工作区）：
   - `node --test scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs` → 3 例失败，断言「创建任务接口应成功：409」（ERR_ASSERTION）；
   - `node --test scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` → SC-CT-01「保存后列表应即时出现新任务」与 SC-CT-04「新任务保存成功」失败：表单保存被 409 拒，界面出现「脚本设置」提示区而非新任务行；
   - `node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` → SC-15 失败：实际输出「= 本项目 litenvi 生效模式为 V1，不做用例登记检查。」，断言 `/litenvi-node/` 未命中。
4. 偶发问题触发条件（不计入修复范围）：两例仅在全量并发下失败，单文件复跑两遍均绿——SC-CS-09 全量下按钮超时、scheduled-release 1113 serve 装配失败，属全量环境的状态/时序敏感问题。
5. 修复后验证（本条目工作区修订后）：步骤 3 的三条命令分别 5/5、9/9、16/16 全部通过，三个文件 `npx eslint --max-warnings 0` 0 错误 0 警告；生产源码零改动。

## 预期行为

修复只动既有用例的 fixture 种子与断言文案，不改生产源码；以下各项验收条件均已在条目工作区复验通过（见复现步骤 5）。

### EXPECT-01 预置脚本的既有用例创建任务照旧成功（fixture 修订）

REQ-20261214-003 的创建检测（POST /api/cron-tasks 落任务前按运行时同口径检测 lint 与 test:coverage，缺脚本返回 409 与 missingScripts 详情、不落任务）是既有行为，保持不变。受影响既有用例的项目内存卷补齐 package.json 种子（lint 与 test:coverage 两键齐全，口径与 REQ-20261209-001 同族用例一致）后：

- `cron-tick-log-bug-20261211-005.test.mjs` 3 例创建应答 200/201，到点留痕、延后留痕、错误留痕断言按原预期通过，行为与源单合入前一致；
- `cron-tasks-ui-req-20261030-001.test.mjs` SC-CT-01、SC-CT-04 经新建表单保存成功：表单关闭、列表即时出现新任务行，tasks.json 落盘且字段正确（SC-CT-01 另验重启恢复）。

验收条件：上述 5 例修订后与其所在文件其余用例一并全绿（5/5、9/9）；409 拦截行为本身不因 fixture 修订而回退（见 EXPECT-03）。

### EXPECT-02 V1 生效模式试运行提示的断言更新（断言修订）

REQ-20261214-004 起，`atb report --dry-run` 的用例登记检查按「生效模式」装配（人工指定值优先，回落项目清单推导）；清单未声明 litenvi-node 即生效 V1，提示文案为「= 本项目 litenvi 生效模式为 V1，不做用例登记检查。」。SC-15 断言更新为匹配该文案；试运行行为不变：退出码 0、不写报告、不改条目状态、不释放认领锁。

验收条件：`case-registration-req-20261125-004.test.mjs` 16 例全绿；SC-15 原「不上报」副作用断言逐条保持。

### EXPECT-03 缺脚本拦截行为不回退（护栏，不登记）

本单修订不得改动或绕过 REQ-20261214-003 的创建检测：fixture 缺脚本时创建仍返回 409 与 missingScripts（每项 key/command/purpose），package.json 不可读时带 pkgUnavailable 标记；确认后走 setup-scripts 补写并创建。该行为由源单自有用例 `cron-create-script-setup-req-20261214-003.test.mjs`（11 例）守护，本单不修改、也不登记护栏用例（分析上报合同：护栏用例不登记）。

### 界面设计

本单不改动任何界面元素与样式：修复全部落在用例装配与断言，界面设计沿用生产实现（`scripts/web/app.js` 的定时任务表单与脚本设置提示区），两条反馈路径不变：

- 创建成功路径：定时任务页签 →「新建定时任务」表单（任务名称 / cron 表达式 / 保存）→ 保存成功关闭表单，任务列表即时出现新任务行（名称、cron 徽标、启停开关），配置落盘 runtime/cron/tasks.json——SC-CT-01/SC-CT-04 按此口径断言；
- 缺脚本路径（REQ-20261214-003 已有行为，本单不动）：保存被 409 拒后表单内出现「脚本设置」提示区，逐行列出「key（用途）：将写入 命令」，提供「添加脚本并创建任务」（提交中禁用）与「暂不设置」；package.json 不可读时只提示先准备文件、不提供确认写入按钮。演示按两条路径对照缺陷现象与修复后状态。

#### 界面展示

可交互演示见 [./ui-demo.html](./ui-demo.html)：可切换「fixture 缺脚本（缺陷现象）」与「fixture 预置脚本（修复后）」两种前置，模拟新建表单保存的真实反馈——缺脚本时展示 409 提示区（逐行缺失清单、确认/暂不按钮、任务不落盘），预置脚本后保存成功、任务行出现在列表；文案与布局取自生产界面同源结构，纯静态内联实现、无外网依赖。

## 交接说明

- 已修订文件（本条目工作区内，随开发收口合回）：`scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs`（新增 f_seedProjectPackage 种子 helper，例 2/3/4 接入）、`scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs`（新增 f_seedProjectPackage，SC-CT-01/04 接入）、`scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs`（SC-15 断言与注释更新）。
- 关联用例命令：见复现步骤 3 与 test-cases.md 用例统计；lint：`npx eslint --max-warnings 0 <三个文件>`。
- 当前红绿结果：三文件全绿（5/5、9/9、16/16），lint 0 错误 0 警告；生产源码零改动，无待实现行为。
- 偶发 2 例的全量稳定性排查不在本单范围（test-cases.md 未覆盖范围 UC-01）。
