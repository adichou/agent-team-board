# 测试用例

## 用例统计

新增 4 条独立黑盒用例。保留既有发布、认证和重试用例。夹具播种已成功并跳过 npm 的历史运行，真实页面和 HTTP 入口驱动发布逻辑，只在 npm 命令边界提供仓库响应。

运行 `node --test scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`。预期红灯为历史运行缺少查询入口或服务以已发布拒绝查询。补传用例同时检查上传次数、原产物路径和写回结果。错误产物身份、重复点击及上传结果不明由规格约束，尚无独立自动化覆盖。

### EXPECT-01 发布页分别展示 Git 成功和 npm 已跳过及其原因；存在 npm 仓库和精确版本时，允许查询已结束的原运行。

##### SC-01 跳过上传的完成运行保留查询入口

打开已跳过 npm 的发布页，检查跳过原因与查询按钮。

```code-ref-js
{"path": "scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs", "method": "testSkippedShowsQuery"}
```

### EXPECT-02 查询使用原运行的包名、精确版本和仓库；查到版本时记录已存在，查询不触发上传或任何 Git 发布动作。

##### SC-02 旧运行精确查到版本且没有上传

输入仓库中已存在的精确版本，检查查询成功、对应命令以及上传次数。

```code-ref-js
{"path": "scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs", "method": "testCompletedRunCanQuery"}
```

### EXPECT-03 项目已补齐 NPM 目标且查询确认版本缺失时，可补传原运行已验证的产物，按包名和版本校验，成功后更新原运行且不重复 Git 发布。

##### SC-03 缺失版本可发起原运行补传

输入返回 E404 的仓库，检查查询成功后出现补传入口，点击后原运行的 npm 步骤完成，且仅上传一次原产物。

```code-ref-js
{"path": "scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs", "method": "testMissingVersionOffersUpload"}
```

### EXPECT-04 查询失败可以重新查询；无有效产物时阻止补传并提示原因；上传结果未知时需先复查，上传进行中不能重复提交。

##### SC-04 查询失败可以再次查询且不会上传

仓库首查超时，下一次成功，检查重试入口和无写操作。

```code-ref-js
{"path": "scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs", "method": "testQueryFailureCanRetry"}
```

## 实跑结果

修复后（同一条目内）全部通过，未改动任何已确认用例：

- `npm run lint`（工作区全量静态扫描）通过，退出码 0。
- `node --test scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`：4 条用例全部通过。
- 稳定性复核：同一文件单跑循环 10 次全部通过；与相邻同族（`scripts/tests/ui/build/` 全部 29 个文件、98 条用例）并行跑一次全部通过。
- 关联既有用例同轮复验：`scripts/tests/ui/i18n/`、`ui/site/i18n-dict-node-req-20261208-005`、`ui/setting/i18n-toast`（本单改了 i18n 词典）共 10 条全部通过。

开发中新增两条服务端防护，无独立自动化覆盖，由规格约束并经代码走查确认：产物缺失 / 身份不符时补传被拦下并提示原因；上传结果不明转对账后必须先查询（npmPending 期间补传入口收起、服务端拒绝再次提交）。
