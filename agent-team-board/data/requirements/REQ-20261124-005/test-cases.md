# 测试用例 — REQ-20261124-005 需求说明和设计文档中待确认部分需要高亮显示

## 用例统计

共 3 个本单新增的行为用例。它们在真实需求详情中检查读者可见的高亮，并用文件内容和请求记录核对读文档的副作用。

| 规格 | 用例和数量 | 方法 |
| --- | --- | --- |
| SPEC-01 集中列出的问题 | SC-01（1 个） | `testHighlightPendingSection` |
| SPEC-02 单独标记的问题 | SC-02（1 个） | `testHighlightExplicitDesignQuestions` |
| SPEC-03 读取与切换 | SC-03（1 个） | `testHighlightAfterDocumentRecovery` |

文件为 `scripts/tests/ui/requirements/pending-highlight-req-20261124-005.test.mjs`，归入 `ui`。公开入口为 `scripts/atb.mjs serve` 和 `http://127.0.0.1:{port}/`。装配调用 `i_openReqBoard` → `i_openBoard`，通过 `i_openItem` 打开需求详情，再点击对应文档页签。沿用 `litenvi-node` 0.1.0，文档置于内存卷，使用真实共享浏览器与服务；单次读取故障只在 HTTP 边界注入。

影响核对查看了现有需求详情的文档加载、右键引用行号和富文档渲染。它们验证的页签、原文行号、加载反馈与图表功能都继续适用，其输入与预期无需修订。新用例使用新标记样本覆盖高亮本身。真实系统断网、自动停用和业务超时没有新增行为，故障用例覆盖本单相关的读失败、迟到返回和恢复。

在条目工作区先执行 `npm run lint`，再运行 `node --test scripts/tests/ui/requirements/pending-highlight-req-20261124-005.test.mjs`。本轮 lint 为 0 错误、0 警告。3 个用例均运行至高亮断言，并因相应区域缺少淡底和色条而失败。原有需求详情、文档规则和读取恢复用例共 32 个，均通过。

## 具体用例

### SPEC-01 集中列出的问题

#### SC-01 需求说明只高亮待确认小节

准备一条需求，说明里有独占一段的「待确认：」标签及相邻列表和普通段落，再列出「待确认事项」小节及其子标题和列表、后续同级小节。打开需求说明，检查正文已加载，两种写法标记的问题都有淡色背景和左边线，周围普通正文维持原样。核对原 Markdown 和写请求数。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/pending-highlight-req-20261124-005.test.mjs",
  "method": "testHighlightPendingSection"
}
```

### SPEC-02 单独标记的问题

#### SC-02 设计文档高亮显式标记的段落与列表项

设计文档含加粗的全角冒号前缀和列表里的半角冒号前缀，也含普通提及和代码示例。切到设计文档，两条显式问题都有淡底和左边线；普通段落和代码无提示样式，问题中的 Markdown 链接仍可打开文档小节。核对源文件和写请求数。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/pending-highlight-req-20261124-005.test.mjs",
  "method": "testHighlightExplicitDesignQuestions"
}
```

### SPEC-03 读取与切换

#### SC-03 文档读取失败并重读后只高亮当前页签的问题

准备各含不同待确认问题的说明和设计文档。挂起说明请求，切到设计文档，令该次读取返回 503 并释放旧请求。等旧请求有响应后，当前页仍保留失败结果。切回信息页再点设计文档，只有设计问题进入已加载的正文并显示高亮。核对两个文件和写请求数。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/pending-highlight-req-20261124-005.test.mjs",
  "method": "testHighlightAfterDocumentRecovery"
}
```
