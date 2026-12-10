## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：3
- 通过：3
- 失败：0

## 覆盖率

- 本单新增行覆盖：237/242（97.93%）

````text
# file                                                               | uncovered lines
#                                                                    | ---------------
# scripts/tests/bin/agent/baseline-presync-bug-20261201-006.test.mjs | 83-84 90-91 99
````

## 标准错误输出

````text
(node:90376) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:90376) ExperimentalWarning: glob is an experimental feature and might change at any time

````
