## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：4
- 通过：4
- 失败：0

## 覆盖率

- 本单新增行覆盖：110/502（21.91%）

````text
# file                          | uncovered lines
#                               | ------------------------------------------------------------------------------------------------------------------------------------------------------------------
# scripts/lib/confirm-store.mjs | 323 492 503-519 600-606 608-615 617-619 625-630 632 753-773 856-873 902-903 905
# scripts/lib/git-flow.mjs      | 87-88 96-116 119-124 459-462 490-493 495 499-501 515 610-625 662-668 670 672 678 724 736 747-758 788 813 834-848 852-869 873-881 885-898 901-904 914-982 1141 1474
# scripts/server.mjs            | 643 3373 3375-3400 3476-3482 4188-4202 4491 4493-4496 4498-4501 4515-4522 4525-4527 4563 4590-4607 4715-4716
````

## 标准错误输出

````text
(node:89352) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
(node:89352) ExperimentalWarning: glob is an experimental feature and might change at any time

````
