## 用例统计

- 用例总数：12
- 通过：12
- 失败：0
- 取消：0
- 跳过：0

## 覆盖率

- 本单新增行覆盖：529/565（93.63%）

````text
# file                         | uncovered lines
#                              | -------------------------------------
# scripts/atb.mjs              | 282 1137-1145
# scripts/lib/git-flow.mjs     | 87-88 108-110 596-600 840-841 862-869
# scripts/lib/refine-store.mjs | 1151 1156-1160
````

## 标准错误输出

````text
Error in the js-debug bootloader, please report to https://aka.ms/js-dbg-issue: This Environment was initialized without a V8::Inspector
(node:30819) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
Debugger attached.
Waiting for the debugger to disconnect...
(node:30819) ExperimentalWarning: glob is an experimental feature and might change at any time

````
