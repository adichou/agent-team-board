# 设计 — BUG-20261216-012 全量测试红灯：BUG-20261216-004 把自身单号写进 loop resume 用法行，帮助无单号回归 5 例命中且行数基准 110 未随新命令同步

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261216-004（其 fix 提交 6da921aea 在 scripts/atb.mjs 的 USAGE（126 行）与 BATCH_USAGE（1906 行）新增 `atb loop resume` 用法行时，把自身单号写进行尾括注「（幂等；BUG-20261216-004）」，同时该新增行使总帮助 110 → 111 行而行数基准用例未同步。来源单号经 `atb show BUG-20261216-004` 核验存在）

## 根因分析

问题分两层，一条新增行同时踩中：

**产品层（主要根因）**：REQ-20261207-005 确立了「CLI 帮助与用法输出不含条目编号」的既有规则并建有守护用例（scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs），BUG-20261213-003 曾修过一次同类违反。BUG-20261216-004 新增 loop resume 用法行时把自身单号写进括注，属于产品代码缺陷——守护用例把它们抓住（5 例命中同一文本）恰说明守护工作正常，不是用例误报。

**用例层（次要根因）**：SC-02 的行数基准（110，注释「原基准 107 行加并发开发和复跑三行」）没有随新增命令行同步到 111。该子例是既有用例未跟上代码变化，属用例维护遗漏，不是产品缺陷。

**调用链核查（四道检查之步骤四）**：USAGE 用于 `--help` / `help` / `-h` 与未知命令回显（scripts/atb.mjs 275、878 行），BATCH_USAGE 用于 loop 与 run 的用法错误输出；REFINE/SUMMARY/TRANSLATE/DOCS_CHECK/SKILLS_CHECK/API_DOCS 等其他用法模板经全文件按守护正则（`REQ-|BUG-` + 8 位日期 + 3 位序号）核查均无完整编号，无其他使用点需要同样修复。第 2032 行的 BUG-20261216-004 是代码注释，不进 CLI 输出，不在规则约束范围内，保留。

## 方案

两处修改，无业务取舍，无开源引入：

1. **产品修复（开发侧执行）**：删 scripts/atb.mjs 第 126、1906 行 loop resume 用法行里的「；BUG-20261216-004」括注，共 2 行改动，其余内容逐字保留。
2. **用例修订（分析侧已完成）**：SC-02（`testProseRemovedAndCommandsIntact`）行数断言 110 → 111，场景注释、基准说明与单号注释同步（BUG-20261216-012 校准留痕）。修订后该例在当前代码上即为绿（111 行实际成立），修复括注后仍绿。

## 风险与边界

修复为纯文本删除，不影响任何命令行为与输出结构；行数基准修订后仍能防止「删整行」式修复（删行会使总帮助回到 110 行而红）。开源选型：本单为删除两处文本与同步一行断言，无自研算法、不引入任何依赖，不创建 licenses.md。

## 实施记录（开发侧，dev-21）

- 产品修复已执行：删 scripts/atb.mjs 第 126 行（USAGE）与第 1906 行（BATCH_USAGE）loop resume 用法行行尾「；BUG-20261216-004」括注，保留「（幂等）」与整行其余内容逐字不变，共 2 行改动（`git diff --stat` 核对仅此文件 2 处替换）。第 2032 行代码注释按要求保留。
- 用例修订核对：工作区用例文件已含分析侧修订——`scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` SC-02 断言为 111 行，场景注释、基准说明与单号注释同步（含「BUG-20261216-012 行数随 loop resume 用法行校准为 111」留痕），开发侧未再改动用例。本轮开发无新增用例，test-cases.md 无需变更。
- 验证（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-012，分支 atb/BUG-20261216-012）：
  - `npm run lint`：退出码 0，0 错误 0 警告。
  - `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`：8/8 通过（SC-01、SC-02、SC-03、SC-04、SC-05、SC-06、SC-07、SC-08 全绿，含登记的红灯 5 例转绿与 111 行基准）。
  - `node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs`：2/2 通过（SC-09 红灯转绿、SC-10 不受影响组保持绿）。
  - 直查输出：`node scripts/atb.mjs --help` 共 111 行，第 29 行为「…解除项目暂停（幂等）」，全文 grep 无 BUG-20261216-004 命中。
