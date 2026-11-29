## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：12
- 通过：12
- 失败：0

## 覆盖率

- 本单新增行覆盖：343/371（92.45%）

````text
# file                 | uncovered lines
#                      | -----------------------------
# scripts/lib/core.mjs | 696-714 716 720 783 1011-1012
# scripts/server.mjs   | 4489 4494 4497-4498
````

## 标准错误输出

````text
(node:8315) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:8315) ExperimentalWarning: glob is an experimental feature and might change at any time

````
