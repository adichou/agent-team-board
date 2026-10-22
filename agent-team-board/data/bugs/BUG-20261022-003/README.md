# BUG-20261022-003 action 聚合入口无单文件重试,同受原生竞态影响概率性整文件失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-22T12:39:55.728Z

## 现象

scripts/tests/action.test.mjs 是 web-actions+cli-actions 共 93 个子文件的聚合器,无单文件重试。子文件(build-edit-migration.mjs、guard-commit-gate-req-20260917-002.mjs 等)受 Node 并发 GC×experimental-vm-modules 原生竞态(BUG-20261022-001 同源)概率性崩溃:文件级『未产出用例汇总——导入错误/崩溃/spawn 失败』并连带『网络隔离失败:未执行网络审计』,单用例 0 失败但整文件红。实测 2026-10-22:19:59 核验通过、独立两轮全量红(run-all 重试两连败)——概率性,持续威胁任务页『提交后内容验证』闭环。修复方向:对齐 run-all BUG-20260922-005 D 与 blackbox 聚合入口(BUG-20261022-001)的既有语义,action 聚合器对子文件首败重试一次、重试通过显式留痕、真实回归两次仍失败照常报红。

## 复现步骤

1.

## 期望行为
