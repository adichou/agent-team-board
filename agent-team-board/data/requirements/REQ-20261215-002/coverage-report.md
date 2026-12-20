## 用例统计

统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。

- 用例总数：9
- 通过：9
- 失败：0

## 覆盖率

- 本单新增行覆盖：574/659（87.10%）

````text
# file                                                          | uncovered lines
#                                                               | ---------------------------------------
# scripts/lib/batch.mjs                                         | 1441-1442 1454 1466
# scripts/lib/case-registration.mjs                             | 48-49 53-60 62 88 93-94 156-159 170 234
# scripts/lib/case-source.mjs                                   | 102-108
# scripts/lib/litenvi-policy.mjs                                | 147
# scripts/lib/refine-spec-mapping.mjs                           | 205
# scripts/lib/refine-verification.mjs                           | 160 166-167 202-203 214 232
# scripts/lib/swift-cases.mjs                                   | 16-20 32-33
# scripts/lib/worktree-verification.mjs                         | 41-47 194 251 254-260
# scripts/lib/worktree.mjs                                      | 1011 1778 1807-1809
# scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs | 117-122 124-130 143 153-155
````

## 标准错误输出

````text
(node:4332) ExperimentalWarning: glob is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)

````
