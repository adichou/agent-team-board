# 测试用例

## 用例统计

本轮登记 3 个新行为用例。真实页面通过 `i_openReqBoard` → `i_openBoard` → `atb serve` 从看板首页进入条目详情，再点击「代码检视」。复用项目已锁定的 litenvi-node 0.1.0。

| 规格 | 用例 | 实际文件与方法 | 影响及理由 |
| --- | --- | --- | --- |
| SPEC-01 到 SPEC-05 | SC-ITEM-REPORT-01 | scripts/tests/ui/requirements/item-report.test.mjs / testItemReportGeneration | 保留分类内详情、覆盖率和留痕断言。分类改为四行，已有分析轮 README 应在新增分类可查看，取消该分析提交必须被排除的预期。 |
| SPEC-05 | SC-CASES-TAB-06 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs / testCoverageReportGenerationAndCommit | 原先仅凭概览的分析轮排除计数核对重复生成。改为独立读取报告，核对第一轮纯报告留痕的两个提交编号不进入正文。 |
| SPEC-01 到 SPEC-05 | SC-PER-COMMIT-01 | scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs / testPerCommitReview | 新增多笔真实历史和留痕混合提交，核对落盘及页面。 |
| SPEC-06 | SC-PER-COMMIT-02 | scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs / testMissingCommitDoesNotHideNeighbors | 只注入一笔 Git 树读取失败，验证其他记录仍可查看。 |

运行 `npx eslint scripts/tests/ui/requirements/{item-report,req-detail-testcase,per-commit-req-20261201-002}.test.mjs --max-warnings 0`，再用 `node --test --test-name-pattern='SC-ITEM-REPORT-01|SC-CASES-TAB-06|SC-PER-COMMIT-0[12]' scripts/tests/ui/requirements/{item-report,req-detail-testcase,per-commit-req-20261201-002}.test.mjs` 核对新增行为的红灯。不可读历史通过 lite-cmd-mgr 的 Git 命令边界注入。初次实跑三例分别红在只有三个分类、报告缺少三笔历史编号、没有标明不可读的提交。修订后的纯报告留痕用例通过。

## 具体用例

### SPEC-01 到 SPEC-04 按提交查看分类

#### SC-ITEM-REPORT-01 原报告增加需求说明分类

点击代码检视后，四类均出现。已有分析提交写入的 README 行应能从该类详情读到，落盘报告记录该提交，原开发输出仍可查。

```code-ref-js
{"path":"scripts/tests/ui/requirements/item-report.test.mjs","method":"testItemReportGeneration"}
```

#### SC-PER-COMMIT-01 临时测试与混合留痕均可追溯

准备三笔历史，依次新增、修改和删除临时测试，其中第一笔同时改条目 README、配置和公开接口，第三笔同时改报告留痕。再加一笔纯留痕。点击代码检视后，测试详情与落盘均保有三笔的顺序与历史差异；只剔除纯留痕提交和混合提交中的报告文件。

```code-ref-js
{"path":"scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs","method":"testPerCommitReview"}
```

### SPEC-06 读取失败与分类空态

#### SC-PER-COMMIT-02 无法读取一笔时保留其余记录

第一笔关联提交的文件清单读取返回 Git 错误，后一笔正常。页面与落盘报告应显示无法读取的提交号，报告仍记录后一笔的编号与测试差异。需求说明分类没有文件变更，应显示空态。

```code-ref-js
{"path":"scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs","method":"testMissingCommitDoesNotHideNeighbors"}
```
