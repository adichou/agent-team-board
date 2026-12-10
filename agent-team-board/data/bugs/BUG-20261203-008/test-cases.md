## 用例统计

共 3 例。更新 BUG-20261203-002 的 SC-01「测试详情的复制是标题行图标并与关闭同行」。
该用例原先验证代码差异区域的可见标题保留。输入仍为同时包含测试用例及装配差异的文件，预期改为整行隐藏，复制内容和其余断言保留。其他用例通过区域读屏名称或剪贴板内容验证差异，两者沿用现有约定。
QA 补充 SC-07 / SC-08：SC-07 验证隐藏行为不波及配置与文档详情（说明行保留）；SC-08 验证测试详情在同一弹层切换文件（含只改装配件、无用例标题变更的文件）后说明行保持隐藏。
UI 用例通过 f_review → i_openReqBoard 启动 ATB 服务并导航到看板首页，然后从报告摘要打开详情。

运行命令：`node --test --test-name-pattern=SC-01 scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs`。

## 具体用例

### EXPECT-01

有逐笔代码差异的测试文件已出现在代码检视报告中时，打开测试用例变更详情并选中文件，右栏直接显示差异，隐藏「代码变更（相对上一笔）」与增删行数所在的整行。

#### SC-01 右栏直接显示代码差异

生成含混合变更文件的检视报告，打开测试用例变更详情并选中该文件。先核对差异内容与复制行为，再检查代码差异区域顶部的标题和行数说明整行不可见。当前实现预期在最后一项断言失败。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testHeadCopyIconAlignsWithClose"}
```

#### SC-07 配置与文档详情的说明行保持显示

隐藏说明行只收窄测试文件详情：配置变更与需求说明文档变更详情右栏顶部的说明行仍然可见，带文件名、增删行数计数（配置详情还带逐笔提交标注）——防止隐藏行为波及非测试详情。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testConfigDocDetailKeepsHeaderRow"}
```

#### SC-08 切换测试文件后代码差异说明行保持隐藏

同一弹层里先选混合用例文件，再切到只改装配件、无用例标题变更的 fixture-data.mjs，再切回。三个时点的代码差异区域顶部说明行都不可见，差异内容随所选文件切换。

```code-ref-js
{"path":"scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs","method":"testHeaderHiddenAcrossFileSwitch"}
```
