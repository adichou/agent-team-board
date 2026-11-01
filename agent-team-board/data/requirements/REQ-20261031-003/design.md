# 设计 — REQ-20261031-003 blackbox收编：隐藏模块顶层用例退役

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

marketing、discussion/oncall、release/产品发布、file-board 四个界面模块处于暂态隐藏，其顶层测试所断言的页面行为已不可达；隐藏态由 blackbox SC-PROJECT-05/08 承接。顶层用例随 blackbox 收编退役（本单），对应 blackbox 场景组本期不建设，模块恢复开放时另行立项重建。

## 方案

（技术选型、接口设计、影响面）

- 纯删除类需求：仅退役 `scripts/tests/<文件名>.test.mjs` 共 38 个（35 隐藏模块顶层 + 3 官网 lib 建议项，取舍说明见 test-report），不改模块源码、不改隐藏开关、不动 lib 模块。
- 台账唯一事实源：`scripts/tests/lib/retired-hidden-top-tests-req-20261031-003.json`（name/module/kind/item/gist，marketing 16=13+3、discussion 13、release 8、file-board 1），模块恢复开放时按台账重建场景组。
- 守卫（TDD 先红后绿）：`scripts/tests/blackbox-retire-req-20261031-003.test.mjs`——G1 台账完整性、G2 防回潮（38 文件必须不存在）、G3 隐藏态承接（SC-PROJECT-05/08 在场）、G4 存量解耦（action-completion 不再读 file-board.test.mjs）、EV 辅助模块 `lib/retire-guard-req-20261031-003.mjs` 全函数执行/分支 100%/SHA-256 一致套件内自证（REQ-20261021-011）。
- 存量交叉引用修复：action-completion 删除对 file-board.test.mjs 的读取断言；action-migration 退役感知台账并集并入本单清单（42 处 case.sources 改断言「必须已不存在」）。`web-actions/*-migration.mjs` 的来源标签保留作溯源。

**开源选型（REQ-20260909-015）**：本单为删除与既有测试基建复用（node:test、selfverify-hook 既有机制），未引入任何新依赖，无需 licenses.md。

## 风险与边界

- 不修改用户未提交改动：工作区已有 REQ-20261031-002 等条目的未提交改动（其 73 文件退役与退役感知改造），本单改动叠加其上，互不回退。
- 官网 lib 3 个建议项按文档现行建议随组退役，如人工确认保留可从 git 历史恢复 3 个测试文件并从台账移除条目（test-report 已留痕）。
- `web-actions/marketing-profile-migration.mjs` 为无引用孤儿助手，不在清单内，不动（test-report 遗留观察）。
- npm test 全量为本单最终验收门（R1），守卫随套件每轮自动复验防回潮。
