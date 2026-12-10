## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：20
- 通过：20
- 失败：0

## 覆盖率

- 本单新增行覆盖：996/1059（94.05%）

````text
# file                                | uncovered lines
#                                     | ---------------------------------------------------------
# scripts/atb.mjs                     | 469-475 477-478 481 485
# scripts/lib/core.mjs                | 234-236 242-244 246-247 256-266 268-269 835 841 1070 1084
# scripts/lib/git-flow.mjs            | 662
# scripts/lib/item-delete-cleanup.mjs | 76-77 95-96 118-119 175 231-232 250-251
# scripts/server.mjs                  | 4188-4202
````

## 标准错误输出

````text
(node:15764) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:15764) ExperimentalWarning: glob is an experimental feature and might change at any time

````
