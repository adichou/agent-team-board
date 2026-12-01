## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：2
- 通过：2
- 失败：0

## 覆盖率

- 本单新增行覆盖：151/160（94.38%）

````text
# file                  | uncovered lines
#                       | -------------------
# scripts/atb.mjs       | 2121-2122 2124-2127
# scripts/lib/batch.mjs | 1031 1059
# scripts/lib/core.mjs  | 579
````

## 标准错误输出

````text
(node:73501) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:73501) ExperimentalWarning: glob is an experimental feature and might change at any time

````
