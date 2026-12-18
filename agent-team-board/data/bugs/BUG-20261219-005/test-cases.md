# 测试用例 — BUG-20261219-005

## 用例统计

新增两条黑盒用例，复用已有 litenvi-node 1.2.0 的看板装配。通过 Git 构造 55 个真实变更文件，并用浏览器读取左栏实际滚动位置。已有 REQ-20261216-016 的 SC-02 点选差异与 SC-04 失败重试的输入和预期仍然成立；本轮补测长列表位置，无需改动原用例。

执行 `node --test scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs`。

### SPEC-01 点选文件保留左栏位置

**SPEC-01 点选文件保留左栏位置**：在清单内容未变的情况下，点击左栏当前可见文件，左栏保留点击前的滚动位置，所选文件保持高亮。右栏加载并显示所选文件差异。

##### SC-01 点选中段文件

进入有 55 个变更文件的清单对比，滚动到中段并点击文件。右栏显示所选文件差异且左栏保持原位置。实测右栏加载成功，左栏从 887 像素跳到 0。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs","method":"testKeepsScrollOnSelection"}
```

### SPEC-02 读取失败与重试保留左栏位置

**SPEC-02 读取失败与重试保留左栏位置**：差异读取失败时，右栏显示错误与重试入口。重试读取当前文件，左栏位置在失败反馈及重试完成后均保持。

##### SC-02 失败后重试

进入相同长列表，滚到中段，点选文件时注入一次文件差异读取失败。错误出现及重试成功后，左栏均保持点选前的位置。实测错误反馈出现时左栏从 887 像素跳到 0。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs","method":"testKeepsScrollOnErrorAndRetry"}
```
