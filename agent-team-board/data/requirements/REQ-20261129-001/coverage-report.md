## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：18
- 通过：18
- 失败：0

## 覆盖率

- 本单新增行覆盖：560/654（85.63%）

````text
# file                         | uncovered lines
#                              | -----------------------------------------------------------------------------------------------------------
# scripts/atb.mjs              | 220-225 525-526 529 531-536 545 576 604-607 733 1220-1227 1233-1236 1241 1251-1254 1793-1805 2104-2111 2116
# scripts/lib/batch.mjs        | 976 1275-1276 1325-1329 1343-1350 1433
# scripts/lib/refine-store.mjs | 532 1145-1146 1515 1563 1674-1680 1683-1684 1689 1811
````

## 标准错误输出

````text
(node:73169) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:73169) ExperimentalWarning: glob is an experimental feature and might change at any time

````
