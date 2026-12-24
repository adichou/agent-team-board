# BUG-20261224-007 Swift 合回摘要误报编译失败且未列出零匹配用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-24T15:53:19.186Z

## 现象

litenvi-swift REQ-20261215-002 的合回前验证中，原始筛选结果为 zero-match，待人工确认及收口摘要却称编译失败并截断筛选标识。按真实结果区分失败阶段，并在收口摘要及待人工确认详情中列出全部零匹配用例的完整标识。

## 复现步骤

1.

## 期望行为

## 验收标准

- 收口命令读取本轮所有验证记录。对于筛选结果明确为 `zero-match` 的记录，收口摘要和「待人工确认」详情均归类为「筛选零匹配」。真实索引或编译失败仍显示「编译失败」。
- 收口 CLI 输出及「待人工确认」详情列出所有零匹配用例。每条显示完整 target、suite 和方法名。相同标识在同一阶段重复出现时只列一次。列表预览空间不足时显示总数，完整列表仍可在详情查看。
- 混合失败按真实类型分别列出。首条编译失败或输出中的 `Building for debugging` 不得掩盖后续零匹配；仅有构建开始信息不能作为编译失败证据。
- 继续阻断真实零匹配的合回。已执行却被补记为零匹配的核验问题由 REQ-20261224-005 跟踪。本单负责如实展示已有判定及记录来源。

## 待人工确认详情示例

沿用现有详情。在原因区显示分类和完整清单：

```text
合回前验证未通过
筛选零匹配（2 条）
  LiteFileManagerTests.LiteFileManagerTests/testInjectWaitCancelsPendingCopy
  LiteFileManagerTests.LiteFileManagerTests/testReplaceItemAtPublishesStagedFile
```
