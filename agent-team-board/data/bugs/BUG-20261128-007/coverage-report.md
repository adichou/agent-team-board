## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：3
- 通过：3
- 失败：0

## 覆盖率

- 本单新增行覆盖：211/216（97.69%）

````text
# file                                                               | uncovered lines
#                                                                    | ---------------
# scripts/tests/bin/agent/requeue-baseline-bug-20261128-007.test.mjs | 77-78 84-85 93
````

## 标准错误输出

````text
(node:87805) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:87805) ExperimentalWarning: glob is an experimental feature and might change at any time

````
