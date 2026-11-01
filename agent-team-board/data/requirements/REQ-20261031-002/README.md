# REQ-20261031-002 blackbox收编：已覆盖顶层用例退役并回填单号注释

- 状态：submitted（待人工接受）
- 创建：2026-10-31T08:30:14.322Z

## 描述

覆盖差距分析判定「已覆盖」的 73 个顶层测试文件退役删除；删除前逐条核验对应 SC 场景确已承接其页面断言，涉及 REQ-/BUG- 单号的文件将单号与来源信息补充到对应 blackbox 用例「场景」注释中；退役后 npm test 全量与 blackbox 聚合自检必须通过。

## 验收标准

- [ ] 73 个「已覆盖」顶层测试文件全部退役，`npm test` 全量通过（含 blackbox 聚合与目录扫描类自检）
- [ ] 涉及 REQ-/BUG- 单号的退役文件，单号与业务要点已回填到对应 blackbox SC 用例的「场景」注释（格式：`单号 REQ-…/BUG-…（来源 <文件名>）`）
- [ ] 回填后 blackbox 用例总数与注释一致性经抽查核验

## 范围清单：73 个「已覆盖」顶层测试（按对应模块）

### requirements（34）

accept-ui、accepted-batch-entry、bug-20260918-002、bug-commit-hash-display-20260912-003、commit-ui-20260910-014、confirm-lane、copy-id、create-accept-ui-20260910-015、drawer-nav、drawer-tabs-20260909-006、drawer-undo、edit-content、hold-20260911-007、item-attachment-serve、item-attachment-store、item-delete、item-shot-ui、lane-quick-entry-20260909-007、legacy-recovery-20260914-022、list-sort、new-item-nav、no-confirm-undo-20260910-011、plan-batch-move、planned-state、quick-entry-revert-20260914-005、rename-reject、req-20260917-001、req-20260923-004、req-20260927-003、req-filter-removed、selection-bar-merge、selection-lane-scope、shortcuts-20260910-007、sort-locate-group-20260910-016

### build（18）

bug-20260921-015、bug-20260922-002、bug-20260928-002、bug-20260928-004、bug-20260928-005、bug-20260928-012、bug-build-candidate-occupied-20260914-004、bug-build-candidates-done-only-20260913-001、bug-build-pick-all-render-20260914-002、build-answer-edit-20260913-006、build-plan-edit-req-20260921-014、build-publish-20260929-002、build-ui、req-20260921-010、req-20260921-011、req-20260922-003、req-20260924-001、req-20260926-002

### tasks（5）

impl-entry-ui、impl-scope、refine-ui、global-search-ui、req-20260924-002

### project（7）

hide-marketing-release-20260911-002、hide-modules-20260909-013、missing-dir-detect-20260910-010、multi-project、project-manage-20260910-005、project-preview-bug-20261026-001（已是黑盒形态，可直接归组）、side-entry-panel-20260910-014

### commands（3）

bug-20260921-009、bug-20260921-010、req-20260920-004

### setting（3）

homepage-controller-req-20261016-001、req-20260920-002、task-settings-simplify-20260909-001

### confirms（2）

bug-20260920-003、bug-confirm-panel-open-20260915-001

### dispatch（1）

codex-ui

> 以上均为 `scripts/tests/<文件名>.test.mjs`。对应 SC 映射逐条见会话分析报告（判定口径与 REQ-20261025-001 迁移台账 retainedReason 一致）；实施时逐条核验后删除，禁止先删后验。
