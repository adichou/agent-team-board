# REQ-20261031-003 blackbox收编：隐藏模块顶层用例退役

- 状态：submitted（待人工接受）
- 创建：2026-10-31T08:30:17.847Z

## 描述

营销 marketing（13）、讨论 discussion/oncall（20，其中 oncall CLI 层 2）、发布 release/产品发布（13）、文件 file-board（1）四个界面暂态隐藏模块共 47 个顶层测试文件退役删除（另建议 3 个营销官网 lib 纯函数测试随组退役，见清单说明，可移出）；对应模块的 blackbox 场景组本期不建设，模块恢复开放时另行立项重建。

> 2026-11-02 追加：discussion 数据层/服务层/隔离层与提示词用例 7 个、release 数据层/服务层/Git/Apple 层与副标题用例 5 个随组退役（当时仅退 UI 层，本批补齐隐藏模块各层），台账与退役守卫计数同步扩为 50 条。

## 验收标准

- [ ] 47 个隐藏模块顶层测试文件全部退役（官网 lib 3 个按人工接受时的取舍执行），`npm test` 全量通过
- [ ] 退役清单与模块分组在 test-report 中留痕，模块恢复开放时可按清单重建场景组

## 范围清单：隐藏模块顶层测试

### marketing 营销（13）

marketing-board-store、marketing-board-serve、marketing-board-ui、marketing-growth-store、marketing-growth-serve、marketing-growth-ui、marketing-metrics-store、marketing-metrics-serve、marketing-metrics-ui、marketing-store、marketing-serve、marketing-ui、marketing-overview-tab-20260911-004

> 建议随组退役（营销官网 lib 纯函数，仅服务隐藏模块，可移出）：site-lang、site-materials、webapp-profile

### discussion / oncall 讨论（20）

oncall-ui、oncall-view-lean、oncall-question-optional、oncall-req-bind、discussion-rounds-20260910-018、discussion-shot-20260910-028、discussion-tabs-20260909-012、discussion-ui、doc-ctx-discuss-20260909-014、doc-ctx-discuss-bug-20260913-003、req-disc-ui、（oncall CLI 层）oncall-cli、oncall-dispatch、discussion-store、discussion-serve、oncall-store、oncall-serve、oncall-isolation、discussion-prompt-commit-20260914-003、doc-ctx-discuss-req-20260914-004

### release / 产品发布（13）

release-ui、release-electron、release-empty-new-btn-20260911-003、product-release-ui、req-20260922-002（LICENSE 编写门禁）、req-20260922-005（协议选择弹框）、req-20260930-003（内测 What's New）、req-20260930-004（内测重新上传）、release-store、release-serve、release-git、release-apple、release-sub-generic-20260911-002

### file-board 文件（1）

file-board

> 以上均为 `scripts/tests/<文件名>.test.mjs`。隐藏态本身已由 blackbox SC-PROJECT-05/08 覆盖；本单只删测试文件，不改模块源码与隐藏开关。
