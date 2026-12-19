# BUG-20261220-002 全量测试 50 个用例红灯：项目识别为 TypeScript 后，分析回执的技术栈一致性检查拒绝了本仓库的 .mjs 夹具用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T23:38:12.786Z

## 现象

dev 全量测试 npm test 失败（2380 例中 50 例红灯，重跑 2 轮仍红），被测提交 d3d64ea09，日志 agent-team-board/runtime/dispatch/fulltest-2026-12-19T23-37-02-840Z.log。
统一报错：✗ 测试引用核验未通过：测试文件 scripts/tests/**/sample.test.mjs（ledger-sample.test.mjs 等）与项目源码技术栈不一致：项目识别为 TypeScript，测试用例应使用 .ts 扩展名（.test.ts 命名）。
涉及夹具文件所在用例：refine-autocommit-bug-20261125-001、refine-verification-req-20261124-002、analysis-test-result-req-20261124-007 等（bin/tasks 与 ui/requirements 分区）。
与本次合回的 BUG-20261219-010 无关：该单只改了条目文档；报错来自 BUG-20261217-017 引入的技术栈一致性检查（提交 b31300c60），dev 上在合回前即已存在。另有一例 SC-07 已有报告时摘要区无重复按钮 首轮失败、重跑第 1 轮通过（偶发）。

## 复现步骤

1.

## 期望行为
