# 测试用例

## 用例统计

新增两条交付契约用例，经 litenvi 的 npm 命令生成分发快照，观察 Agent 实际收到的收尾文档。共 2 条（SC-01 / SC-02），开发修复后全部通过。现有 Git 守卫和根文档收口用例验证实现，行为契约未变。

运行 `node --test scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs`。

### EXPECT-01 条目工作区持有本条目有效认领锁时，Agent 可用合规主题和显式限定路径提交根目录产品文档及允许的关联图片；提交随本单 doc 组进 dev，无需再次登记。

##### SC-01 合规产品文档提交可按条件放行并随 doc 组收口

取包内收尾文档，检查提交放行条件和已提交文档的合回去向。

```code-ref-js
{"path": "scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs", "method": "testCompliantRootDocsCommitGuidance"}
```

### EXPECT-02 未提交但经条目 README 的 atb:root-docs 登记的根目录产品文档随 doc 组合回；只有未提交且未登记的根目录文档差异带回主仓保留。

##### SC-02 区分已登记收口与未登记保留

取同一包内文档，检查登记入口、合回去向及未提交且未登记时的保留说明。

```code-ref-js
{"path": "scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs", "method": "testRootDocsRegistrationGuidance"}
```

## 实跑结果

发布包的正式收尾节可读取。修复前基线（旧第 4 条说明）：SC-01 在缺少有效认领锁的提交通道说明处报红，SC-02 在缺少根文档登记标记处报红。开发修复 closeout.md「正常收尾」第 4 条并同步 SKILL.md 入口注释后复跑（2026-12-19，工作区分支 atb/BUG-20261218-025）：`node --test scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` 连跑两次均通过（# tests 2 / # pass 2 / # fail 0）；`npm run lint` 通过（eslint . --max-warnings 0，无诊断）。
