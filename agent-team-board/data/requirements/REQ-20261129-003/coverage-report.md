## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：9
- 通过：9
- 失败：0

## 覆盖率

- 本单新增行覆盖：541/598（90.47%）

````text
# file                         | uncovered lines
#                              | ----------------------------------------------------------------
# scripts/atb.mjs              | 220-225 606-607 733 1233-1236 1241 1251-1254 1306 1793-1805 2116
# scripts/lib/batch.mjs        | 976
# scripts/lib/refine-store.mjs | 1218
# scripts/lib/scheduler.mjs    | 81 270-271 520 619-622 768 819-827 829 835
# scripts/lib/worktree.mjs     | 1180-1181
````

## 标准错误输出

````text
(node:81524) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:81524) ExperimentalWarning: glob is an experimental feature and might change at any time

````
