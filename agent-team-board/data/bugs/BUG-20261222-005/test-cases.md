# 测试用例

用例统计：新增 2 条。

- 场景：Swift Testing 输出自定义显示名。
- 输入：收口执行同一登记方法，分别返回匹配和不匹配的标题。
- 预期：仅匹配登记标题时合回，保留零匹配拦截。
- 结果：基线匹配标题时误拒，修复后两种结果符合预期。

```code-ref-js
{"path":"scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs","method":"testMergebackRecognizesSwiftDisplayName"}
```

```code-ref-js
{"path":"scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs","method":"testMergebackRejectsOtherSwiftDisplayName"}
```
