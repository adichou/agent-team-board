# REQ-20261127-003 测试用例

## 用例统计

本轮新增 5 个浏览器行为用例，按下方规格登记。既有发布用例 `scripts/tests/ui/build/build-publish.test.mjs` 的 SC-BUILD-PUBLISH-01 至 06 使用未配置 npm 的版本，覆盖通用发布、失败和只读行为，输入及预期不变。新用例以同类真实发布数据加 npm 包清单驱动，不修改旧用例。

运行：`node --test scripts/tests/ui/build/build-publish.test.mjs scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs`。既有 10 项预期通过，新增用例预期在 npm 发布行为断言处报红。

## 具体用例

### SPEC-01–02 SC-NPM-01 二次确认才提交到仓库

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testConfirmNpm"}
```

### SPEC-03 SC-NPM-02 取消确认不提交

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testCancelNpm"}
```

### SPEC-03 SC-NPM-03 仓库拒绝后保持未发布

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testRejectNpm"}
```

### SPEC-04 SC-NPM-04 响应超时后查询已提交版本

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testReconcileNpm"}
```

### SPEC-04 SC-NPM-05 查询失败时维持待核对

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testQueryFailureNpm"}
```
