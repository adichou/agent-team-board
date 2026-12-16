# BUG-20261216-012 全量测试红灯：BUG-20261216-004 把自身单号写进 loop resume 用法行，帮助无单号回归 5 例命中且行数基准 110 未随新命令同步

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T06:07:47.185Z

## 现象

【现象】合回 BUG-20261216-002/003/004 后的全量测试（日志 agent-team-board/runtime/dispatch/fulltest-2026-12-16T05-59-17-544Z.log，被测提交 d6604d5）6 例确定性失败（重跑 2 轮仍红）：SC-02 子命令迁移提示报错与初始化输出全文没有条目编号（日志 1662）、SC-01 atb --help（1690）、SC-05 atb help 与 -h（1717）、SC-02 说明段落消失且共 110 行（1744，期望 110 实际 111）、SC-07 独立 loop 帮助（1780）、SC-08 loop/run 参数错误（1810）。前 5 例命中同一文本「atb loop resume --reason "核对结论" …（幂等；BUG-20261216-004）」。【复现】node scripts/atb.mjs --help 输出共 111 行，第 29 行含「BUG-20261216-004」；atb loop / atb loop bogus / atb run 等用法与报错输出同样命中。【原因】BUG-20261216-004 的 fix 提交 6da921aea 在 scripts/atb.mjs 的 USAGE（126 行）与 BATCH_USAGE（1906 行）新增 loop resume 用法行时，把自身单号写进括注「（幂等；BUG-20261216-004）」，违反 REQ-20261207-005 确立、BUG-20261213-003 修过一次的「CLI 帮助与用法输出不含条目编号」既有规则——产品代码缺陷，守护用例工作正常；同时这行新命令使用法总行数 110→111，scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs:155 的行数基准（110，注释「原基准 107 行加并发开发和复跑三行」）未随新命令同步——该子例属用例未同步。【期望】CLI 帮助与报错用法全文无条目编号；行数断言更新为 111。【修复评估】删 scripts/atb.mjs 两处「；BUG-20261216-004」括注（产品修复 2 行），并把上述用例期望行数 110→111 及注释同步（用例修订 1 行）；无业务取舍。来源单号 BUG-20261216-004、规则来源 REQ-20261207-005、同类先例 BUG-20261213-003 均经 atb show / git log 核验存在。登记前已 atb list --type bug 查重，无既有 Bug 覆盖本根因。

## 复现步骤

1. 准备环境：在含 BUG-20261216-004 修复的代码上（dev 分支，fix 提交 6da921aea 之后）执行 `npm ci` 安装依赖；以下命令均在仓库根目录运行，不依赖任何看板前置数据。
2. `node scripts/atb.mjs --help`：输出共 111 行，第 29 行为「atb loop resume --reason "核对结论"         人工核对失败遗留改动后解除项目暂停（幂等；BUG-20261216-004）」——帮助文本里出现条目编号。
3. `node scripts/atb.mjs loop --help`（`loop help`、不带参数的 `loop` 同样）：复跑说明附近的用法行含同一括注「（幂等；BUG-20261216-004）」。
4. `node scripts/atb.mjs loop bogus`、`node scripts/atb.mjs run`（`run receipt`、`run bogus demo` 同样）：标准错误的用法文本同样命中该括注。
5. `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`：SC-01、SC-02、SC-05、SC-07、SC-08 共 5 例失败——前述 4 例红在输出含条目编号，SC-02 另因行数基准 110 与实际 111 不符红（两条原因独立，SC-02 两条都犯）。
6. `node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs`：SC-02（子命令迁移提示报错与初始化输出全文没有条目编号）也失败——其中 `atb run receipt` 缺参数打印的用法块同样命中该括注（按被改入口 BATCH_USAGE 反查到的第二个守护文件）。

## 期望行为

### EXPECT-01 帮助与用法输出全文无条目编号

CLI 全部帮助与用法输出——总帮助三种入口（`--help` / `help` / `-h`，含未知命令回显的总帮助）、独立 loop 帮助三个入口（`loop --help` / `loop help` / `loop`）、loop 与 run 参数错误的用法输出——标准输出与标准错误合起来搜不到任何 REQ-/BUG- 完整条目编号（守护正则口径：`REQ-` / `BUG-` + 8 位日期 + 3 位序号）。修复方式是删掉 scripts/atb.mjs 第 126 行（USAGE）与第 1906 行（BATCH_USAGE）loop resume 用法行里的「；BUG-20261216-004」括注：只删括注文字，不删整行——命令行本身、参数说明、复跑说明等其余内容逐字保留（防止通过删整行「修复」）。

验收：守护用例 SC-01、SC-05、SC-07、SC-08 由红转绿；`node scripts/atb.mjs --help` 第 29 行不含编号。

### EXPECT-02 总帮助行数基准为 111 行

loop resume 用法行是合法的新命令行（问题只在行内括注带编号），修复后它保留，总帮助共 111 行。行数基准用例 SC-02 的断言与注释从 110 同步为 111（107 行旧基准 + 并发开发、复跑命令三行 + loop resume 用法一行），输出结构不变：第一行是标题、第三行是「用法：」、命令组之间恰好一个空行、末尾不留空行。

验收：修订后的 SC-02 通过；总帮助 `wc -l` 为 111 行。

### 范围说明

scripts/atb.mjs 第 2032 行的代码注释含 BUG-20261216-004 编号：注释不进 CLI 输出，不属于 REQ-20261207-005「帮助与用法输出不含条目编号」规则的约束范围，本单不改（保留作实施留痕）。除第 126、1906 行外，脚本可执行文本中已无其他完整条目编号（全文件按守护正则核查过）。本 Bug 不涉及看板网页界面改动。

## 界面展示

不涉及界面改动：本 Bug 只涉及 CLI 帮助与用法文本（终端 stdout/stderr 输出），不改动看板网页的任何页面、控件或交互，无需 ui-demo.html 演示。
