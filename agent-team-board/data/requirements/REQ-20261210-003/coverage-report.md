## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：7
- 通过：7
- 失败：0

## 覆盖率

- 本单新增行覆盖：262/333（78.68%）

````text
# file                          | uncovered lines
#                               | -------------------------------------------------------------------------------------------------------------------------
# scripts/lib/build-publish.mjs | 527-529 532-534
# scripts/lib/core.mjs          | 794-799 802 1066-1070 1074-1076 1082 1084 1086-1088 1098 1112 1117-1129 1137-1145 1339-1340 1353-1354 1357-1362 1373-1374
# scripts/server.mjs            | 4049-4051 4085 4091 4093-4096
````

## 标准错误输出

````text
(node:18492) ExperimentalWarning: glob is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)

````
