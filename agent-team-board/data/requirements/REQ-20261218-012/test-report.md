# 测试报告 — REQ-20261218-012 条目的黄色字体的状态详细说明需要在基本信息面板呈现

- 时间：2026-12-18T19:36:22.603Z
- 执行者：dev-loop-27
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-012
- 上报时工作区 HEAD：5fca3d4dbd8cffded6ece574c6dce1921675d0e7

复工续做：基本信息页签警示工作区状态（停放/合回失败/清理待处理）新增「工作区状态」整行——状态词与卡片一致、完整原因全文（重新进计划处理的交回停放不带原因）、完整路径可复制（目录失效仍显示），出现状态行时不再单独渲染「工作区」字段；i18n 同步英文。详情接口按 f_returnReplanned 同口径补附加 returnReplanned 结论字段。本单 9 用例通过、lint 通过、反查同族 41 条通过、SC-33 修订后随其文件 12/12 通过；稳定性复核单跑 20 轮全过、与同族两路并行 21/21。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

## 实测记录（2026-12-19 复工轮，dev-loop-27）

本单是复工条目：实现与用例文件由上一轮完成并随停放提交在工作区，本轮复工核验实现与规格一致、跑绿验证并补稳定性复核，未新增用例。工作区：`/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-012`（分支 `atb/REQ-20261218-012`）。

已验证（litenvi v2 口径：lint 静态扫描 + 本单关联用例，不跑全量）：

| 验证项 | 命令（工作区内执行） | 范围 | 结果 |
| --- | --- | --- | --- |
| 静态检查 | `npm run lint`（eslint . --max-warnings 0） | 全仓静态扫描 | 通过（退出码 0） |
| 本单用例 | `node --test scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs` | SC-01～SC-07 + 护栏 G1/G2，共 9 条 | 9/9 通过 |
| 反查同族（第一组） | `node --test` 一次带 4 个文件：worktree-drawer-req-20261125-005（12，含按本单口径修订的 SC-33）、merged-status-drawer-req-20261215-003（3）、worktree-records-refresh-bug-20261203-010（1）、worktree-records-req-20261125-005（4） | 20 条 | 20/20 通过 |
| 反查同族（第二组） | `node --test` 一次带 3 个文件：worktree-cleanup-release-bug-20261204-004（8）、parked-return-flag-bug-20261212-001（10）、parked-flag-layout-bug-20261126-008（3） | 21 条 | 21/21 通过 |
| 稳定性复核（单跑循环） | 本单文件 `node --test` 连续 20 轮 | 每轮 9 条 | 20 轮全部通过（0 失败） |
| 稳定性复核（同族并行） | `node --test --test-concurrency=2` 本单文件 + worktree-drawer-req-20261125-005 | 21 条 | 21/21 通过 |

已确认用例保持原样：本单 7 条登记用例与护栏用例内容未改动；受规格影响的既有用例仅 REQ-20261125-005 SC-33 一条，系分析轮按人工作答裁决修订（明细见该单 test-cases.md 文末「用例修订记录（2026-12-19）」与本文档上方工作区里的修订差异），本轮实测随其文件 12/12 通过。

未验证 / 阻塞项：无。卡片标注与顶部提示条的既有行为不改，由上述同族既有用例守护；全量回归按仓库流程由合回与发布前的自动验证承担。

上报核对：`atb report` 规格映射核对通过（README 6 项规格均有对应用例，其中 SPEC-04、SPEC-06 按条目用例文档登记的豁免行放行）；因复工轮缺少开发开始基线，系统提示人工核对开发新增用例登记——本单 7 条登记用例均在 test-cases.md 有 code-ref-js 引用块，G1/G2 为分析阶段明确「不登记」的护栏用例（见 test-cases.md 用例统计），非漏登。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:48:51.108Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-012 · 3c1270a8a60f0911e18ef9c3c1ec1f7955b4101d · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:50:24.243Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-012 · 3c1270a8a60f0911e18ef9c3c1ec1f7955b4101d · `node --test --test-name-pattern ^(?:SC-01 受阻停放的条目在基本信息显示「已停放」状态行|SC-02 合回失败的条目在基本信息显示「合回失败」状态行与完整原因|SC-03 清理待处理的条目在基本信息显示「已合回，清理待处理」状态行|SC-04 交回分析停放的条目在基本信息显示带原因的状态行|SC-05 重新进计划的交回停放状态行不带原因|SC-06 无原因且目录已失效的停放条目只显示状态词，路径可复制|SC-07 英文界面下「工作区状态」标签与状态词显示英文)$ scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 受阻停放的条目在基本信息显示「已停放」状态行
ok 2 - SC-02 合回失败的条目在基本信息显示「合回失败」状态行与完整原因
ok 3 - SC-03 清理待处理的条目在基本信息显示「已合回，清理待处理」状态行
ok 4 - SC-04 交回分析停放的条目在基本信息显示带原因的状态行
ok 5 - SC-05 重新进计划的交回停放状态行不带原因
ok 6 - SC-06 无原因且目录已失效的停放条目只显示状态词，路径可复制
ok 7 - SC-07 英文界面下「工作区状态」标签与状态词显示英文
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:50:27.807Z · /Users/adichou/Documents/src/agent-team-board · a6b224e6a5e91062850848c50e15216404b58f6f · `node --test --test-name-pattern ^(?:SC-01 受阻停放的条目在基本信息显示「已停放」状态行|SC-02 合回失败的条目在基本信息显示「合回失败」状态行与完整原因|SC-03 清理待处理的条目在基本信息显示「已合回，清理待处理」状态行|SC-04 交回分析停放的条目在基本信息显示带原因的状态行|SC-05 重新进计划的交回停放状态行不带原因|SC-06 无原因且目录已失效的停放条目只显示状态词，路径可复制|SC-07 英文界面下「工作区状态」标签与状态词显示英文)$ scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 受阻停放的条目在基本信息显示「已停放」状态行
ok 2 - SC-02 合回失败的条目在基本信息显示「合回失败」状态行与完整原因
ok 3 - SC-03 清理待处理的条目在基本信息显示「已合回，清理待处理」状态行
ok 4 - SC-04 交回分析停放的条目在基本信息显示带原因的状态行
ok 5 - SC-05 重新进计划的交回停放状态行不带原因
ok 6 - SC-06 无原因且目录已失效的停放条目只显示状态词，路径可复制
ok 7 - SC-07 英文界面下「工作区状态」标签与状态词显示英文
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-012/1797626800894-d1530df8`。
