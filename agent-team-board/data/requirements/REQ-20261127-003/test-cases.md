# REQ-20261127-003 测试用例

## 用例统计

开发轮新增 5 个浏览器行为用例（SC-NPM-01 至 05），按下方规格登记。既有发布用例 `scripts/tests/ui/build/build-publish.test.mjs` 的 SC-BUILD-PUBLISH-01 至 06 使用未配置 npm 的版本，覆盖通用发布、失败和只读行为，输入及预期不变。新用例以同类真实发布数据加 npm 包清单驱动，不修改旧用例。

QA 轮（2026-12-04）头脑风暴补 4 个路径分支用例（SC-NPM-06 至 09，见文末）：预检不通过、查询确认不存在后重试、再次查询成功、重复确认只提交一次。全部用例登记在同一测试文件，共 9 个。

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

## QA 补充用例（头脑风暴路径分支）

### SPEC-01 SC-NPM-06 预检不通过不上传不进入确认

清单标记 `private:true`（带仓库）时，「npm 发布」检查项必须拦下：弹窗列出原因、不出现确认入口、不打包、不上传、版本保持未发布，可返回重新检查。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testPrecheckBlockedNpm"}
```

### SPEC-04 SC-NPM-07 查询确认不存在后重试上传成功

上传超时且仓库未实际接收时，自动向同一仓库查询一次：确认版本不存在（E404）后转明确失败并提示可重试，期间不重复提交；重试只重新上传一次并落盘已发布。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testRetryAfterMissingNpm"}
```

### SPEC-04 SC-NPM-08 查询失败后再次查询查到版本即完成

版本已实际接收但首次查询失败（EAI_AGAIN）时停留待核对并保留查询入口；再次查询查到该版本后落盘已发布，全程恰好一次上传、两次查询。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testQueryTwiceNpm"}
```

### SPEC-02 SC-NPM-09 重复点击确认只提交一次

确认弹窗里连点两次「确认发布」：确认后立即禁用按钮进入发布中，重复点击不产生第二次上传，最终恰好一次提交并落盘已发布（对应验收条件「重复点击确认只产生一次提交」）。

```code-ref-js
{"path":"scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs","method":"testDoubleClickNpm"}
```
