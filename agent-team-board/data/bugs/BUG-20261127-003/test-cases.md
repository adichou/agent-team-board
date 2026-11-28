## 用例统计

登记 1 条真实页面用例：EXPECT-01 对应 SC-01，验证「复制」「查看代码」两按钮并排成组靠右。EXPECT-02（无未覆盖行时「复制」仍贴右缘）是既有行为的保持项，由同文件护栏用例守护，按护栏口径不登记、不列入下方清单。测试文件为一份 UI 分区测试，两个方法均具名。

| 用例 | 方法 | 对应预期行为 | 影响 |
| --- | --- | --- | --- |
| SC-01 有未覆盖行时块头按钮成组靠右 | testCoverageHeadButtonsAlignRight | EXPECT-01 | 上一轮新增（当时红灯）；本轮按交回分析修订断言 |

**用例影响与修订记录（2026-11-28 交回分析）**：开发实现并排成组布局后交回分析，指出 SC-01 原断言 1「两按钮右缘坐标差 ≤ 2px」几何错误——并排成组时右缘差 = 右侧按钮宽度 + 组内间距（实测 78px = 查看代码宽 70px + 间距 8px），只有按钮垂直堆叠或重叠才可能为 0，与项目横向按钮组惯例冲突（同一实现曾以此口径两次交回分析，见条目状态历史 run-20261128-531）。修订：断言 1 改为「左按钮右缘与右按钮左缘的水平间距 ≥ 0 且 ≤ 20px（设计值 8px 放宽容差）」，并补「两按钮顶/底缘差 ≤ 2px（同一行）」；README EXPECT-01 判定同步改写，code-ref-js 引用块 path/method 不变。该断言在缺陷形态下（「复制」悬在块头中部，间距数百像素）仍会红灯，保持对缺陷的辨别力。

既有用例核查（均不受本单影响，不修订）：`scripts/tests/ui/requirements/item-report.test.mjs` 断言块头标题与「复制」按钮文案、报告内容渲染，不涉及水平位置；`scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs` 按可访问名称定位「查看代码」并验证弹层行为，块头内包一层按钮组容器后按钮仍在块头子树内；`scripts/tests/ui/requirements/req-detail-testcase.test.mjs` 验证「复制」按钮的复制行为本身，与布局无关。

UI 从 `i_openReqBoard → i_openBoard` 启动真实 `scripts/atb.mjs serve` 进入首页，播种一条已接受条目及其 `coverage-report.md`，经详情「代码检视」页签读取真实文档端点渲染；坐标经 Playwright `boundingBox` 读取，断言用 node `assert`。环境装配沿用 litenvi 内存文件系统，无自研业务函数替身。

执行 `node --test scripts/tests/ui/requirements/coverage-copy-align-bug-20261127-003.test.mjs`。上一轮（修复前）红灯记录：SC-01 失败于旧断言「两按钮右缘差 ≤ 2px」，实测复制右缘 1028、查看代码右缘 1385。本轮修订后，对停放工作区内的并排成组实现（`f_renderCoveragePane` 块头加 `.block-actions` 组、`f_mountUncoveredViewer` 挂进组容器，见 design.md）实跑：SC-01 通过（组内间距 8px、两按钮同高同行、组贴右缘、标题贴左缘），SC-02 通过，共 2 pass 0 fail。当前工作区测试即绿；若回退停放实现（按钮直接放块头、三子项 space-between），SC-01 将红灯于「组内间距 ≤ 20px」断言。

## 具体用例

### EXPECT-01 块头操作按钮成组靠右对齐

#### 正常流程

##### SC-01 有未覆盖行时块头按钮成组靠右

播种含一行未覆盖清单（`scripts/demo.mjs | 2`）的检视报告，打开条目详情「代码检视」页签等覆盖率表渲染完成。块头应有「复制」「查看代码」两个按钮；断言两按钮水平并排不重叠、组内间距不大于 20px（设计值 8px）、两按钮顶/底缘差不超过 2px（同一行等高）、「查看代码」右缘与块头右缘差不超过 4px、标题左缘与块头左缘差不超过 4px。缺陷形态（按钮直接放块头、space-between 三子项）下「复制」悬在块头中部，间距断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-copy-align-bug-20261127-003.test.mjs","method":"testCoverageHeadButtonsAlignRight"}
```
