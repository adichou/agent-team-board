# BUG-20261222-006 mock-agent 钩子夹具守卫副本清单缺 code-scan.mjs：守卫导入失败按放行处理，dev 现状 14 例拦截用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:31:03.584Z

## 现象

scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 未随 swift/lintest-info.mjs 新增的 ../../code-scan.mjs 导入同步，钩子夹具内守卫模块副本相对导入解析不到文件，守卫进程启动即失败、宿主按「钩子运行失败」放行；主仓 dev 现状 hooks.test.mjs 7 例、guard-fixture-closure-bug-20261204-005 1 例、guard-fixture-closure-branches-bug-20261204-005 6 例红灯（BUG-20261221-012 开发期发现，主仓与工作区布局同样复现）。

## 复现步骤

1.

## 期望行为
