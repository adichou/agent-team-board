## 用例统计

- 用例总数：40
- 通过：40
- 失败：0
- 取消：0
- 跳过：0

## 覆盖率

- 本单新增行覆盖：504/529（95.27%）

````text
# file                                  | uncovered lines
#                                       | -----------------------------------------------
# scripts/atb.mjs                       | 518
# scripts/lib/case-dev-changes.mjs      | 805
# scripts/lib/worktree-verification.mjs | 23-24 65-68
# scripts/lib/worktree.mjs              | 521-522 564-566 573 586 688-689 692-693 701-703
# scripts/server.mjs                    | 4465-4467
````

## 标准错误输出

````text
(node:98246) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:98246) ExperimentalWarning: glob is an experimental feature and might change at any time

````
