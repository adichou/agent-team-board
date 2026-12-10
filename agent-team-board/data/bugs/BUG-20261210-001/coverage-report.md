## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：4
- 通过：4
- 失败：0

## 覆盖率

- 本单新增行覆盖：479/540（88.70%）

````text
# file                                  | uncovered lines
#                                       | -----------------------------------------------------------------------------------------------------------------------------------------------------
# scripts/lib/cron-tasks.mjs            | 577 1866
# scripts/lib/test-store.mjs            | 1106 1134 1275 1346
# scripts/lib/worktree.mjs              | 1588-1592 1615 1623-1624 1649-1650 1658-1663 1665-1666 1671-1672 1680-1682 1694 1713-1714 1734-1740 1748-1752 1763-1768 1771 1783-1784 1787 1789-1791
# scripts/tests/config/package.test.mjs | 246-249
````

## 标准错误输出

````text
(node:34827) ExperimentalWarning: glob is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)

````
