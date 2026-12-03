## 用例统计

共 1 例。更新 BUG-20261203-002 的 SC-01「测试详情的复制是标题行图标并与关闭同行」。
该用例原先验证代码差异区域的可见标题保留。输入仍为同时包含测试用例及装配差异的文件，预期改为整行隐藏，复制内容和其余断言保留。其他用例通过区域读屏名称或剪贴板内容验证差异，两者沿用现有约定。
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
