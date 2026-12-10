## 用例统计

- 用例总数：19
- 通过：15
- 失败：4
- 取消：0
- 跳过：0

## 覆盖率

- 本单新增行覆盖：773/822（94.04%）

````text
# file                                                                | uncovered lines
#                                                                     | -----------------------------------------
# scripts/atb.mjs                                                     | 465 513 518 522-523 526-536
# scripts/lib/batch.mjs                                               | 1059 1066-1067
# scripts/lib/case-registration.mjs                                   | 44-45 56-57 72-73 114-115 170-171 238-240
# scripts/lib/refine-store.mjs                                        | 665-666 693-694 850 856-862 864-866 1200
# scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs | 130
````

## 标准错误输出

````text
(node:11045) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:11045) ExperimentalWarning: glob is an experimental feature and might change at any time

````
