## 用例统计

登记 1 例红灯，覆盖 EXPECT-01。测试从看板首页进入条目详情，复用该文件的 f_review（i_openReqBoard、i_createMockAgent）及 f_details（打开摘要区详情并点选文件）。运行命令为 `node --test --test-name-pattern='SC-01 右栏直接显示代码差异' scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs`。

| 受影响用例 | 文件与方法 | 修订依据 |
| --- | --- | --- |
| SC-01 右栏直接显示代码差异 | scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs · testCaseDetailsSections | 同一混合改动文件，改为验证右栏保留代码差异并移除重复摘要与名单 |
| 用例外代码判定护栏保留文件归类和计数 | scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs · testExistingOutsideCaseClassification | 右栏原提示随名单移除，前面的报告归类、计数和提示仍验证 |
| SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情 | scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs · testTestsRowReadsPerCommit | 移除左右切换时对右栏名单的断言，保留逐笔差异和切换验证 |

## 具体用例

### EXPECT-01 选择带逐行差异的测试文件后，右栏直接展示该文件的代码差异，移除顶部文件摘要及中间的用例明细名单。

#### 正常流程

##### SC-01 右栏直接显示代码差异

生成含混合改动的报告，从摘要打开测试用例详情，选择 mixed.test.mjs。右栏代码区域应显示 `const early = 11;`，左栏仍可找到所选文件，右栏顶部不再重复文件摘要，代码区域上方不出现「用例明细」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","method":"testCaseDetailsSections"}
```
