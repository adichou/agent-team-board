# 测试用例 — REQ-20261217-011

## 用例统计

新行为用例 2 条，正常与异常各 1 条。既有短答复保存、空答复与保存失败用例的输入及预期仍成立，无须修订。加载答案沿用相同保存入口，文件回填与命令行入口未单独执行。用例复用现有 litenvi-node 1.2.0 的看板装配与内存账本。

运行命令为 `node --test scripts/tests/ui/requirements/hold-answer-limit-req-20261217-011.test.mjs`。

### SPEC-01 保存较长答复

**SPEC-01 保存较长答复**：待人工决策的单题答复去掉首尾空白后，最多允许 2000 个 Unicode 码点。面板手动输入或加载文件回填后，点击「保存决策」可完整保存，重新打开可见全文。部分答复仍按草稿处理。

#### 正常流程

##### SC-01 保存恰好 2000 字的决策答复

两题未答时，通过面板提交 1999 个汉字加 1 个扩展汉字作为第一题答复，第二题留空。预期面板提示草稿已保存，账本保存全文，第二题仍未答。实测红灯为当前系统按 200 字上限拒绝保存。

```code-ref-js
{"path":"scripts/tests/ui/requirements/hold-answer-limit-req-20261217-011.test.mjs","method":"testSaveExactAnswerLimit"}
```

### SPEC-02 拒绝超长答复

**SPEC-02 拒绝超长答复**：单题答复超过 2000 字时，保存失败并提示 2000 字上限。面板保留原输入供修改，已保存的决策和作答进度无变化。

#### 异常流程

##### SC-02 拒绝超过 2000 字的决策答复

面板第一题填 2001 字后保存。预期显示真实上限 2000 字，原输入保留、保存可重试，账本逐字不变。实测红灯为当前反馈仍显示 200 字。

```code-ref-js
{"path":"scripts/tests/ui/requirements/hold-answer-limit-req-20261217-011.test.mjs","method":"testRejectOverAnswerLimit"}
```
