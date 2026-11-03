# REQ-20261031-004 blackbox扩展：部分覆盖缺口场景补齐

- 状态：submitted（待人工接受）
- 创建：2026-10-31T08:30:25.032Z

## 描述

分析判定「部分覆盖」的 123 个顶层测试守护的页面级缺口（视觉/布局断言、文案与口径分支、build 文档编写/合并/发布中间态等），按主题归并为约 30 个 SC 场景补进 blackbox 对应模块文件；场景补齐并核验后，原顶层测试文件按「已覆盖」同口径退役。

## 验收标准

- [ ] 123 个「部分覆盖」顶层测试守护的缺口按主题归并补进 blackbox 对应模块（build/requirements/tasks/confirms/dispatch/setting/project/commands），每个新 SC 场景遵循现有注释格式（「场景：」一行 + 输入/预期标注）
- [ ] 缺口归并映射表（顶层文件 → 新增/扩展 SC）在 test-cases.md 留痕，无遗漏
- [ ] 场景补齐核验后，原顶层测试文件按「已覆盖」同口径退役，`npm test` 全量通过

## 缺口主题与归并方向

1. **视觉/布局断言**（约 40 条）：图标化呈现、排序/搜索平齐、侧拉面板形态、页签样式与位置、抽屉滚动/高度/遮罩——用 Playwright boundingBox / 计算样式断言补
2. **文案与口径分支**（约 30 条）：同步按钮文案、确认指引、门禁与审查口径、文案精简回归——并入现有场景或加独立文案场景
3. **build 文档/合并/发布中间态**（约 45 条）：校对建议滚动锚定与决断落库、二次编辑弹窗、五步阶段条/翻译门禁、发布锁回滚重试、已发布只读锁、gitgraph 拓扑图、分支浏览单支口径——扩展 SC-BUILD-DOC/EDIT/FLOW/PUBLISH/LOG 系列

## 范围清单：123 个「部分覆盖」顶层测试（按缺口补进的 blackbox 模块）

### 补进 build（49）

bug-20260920-002、bug-20260920-005、bug-20260921-006、bug-20260921-007、bug-20260921-008、bug-20260921-013、bug-20260925-001、bug-20260925-002、bug-20260925-004、bug-20260925-005、bug-20260925-006、bug-20260926-001、bug-20260926-002、bug-20260926-003、bug-20260926-004、bug-20260927-002、bug-20260928-001、bug-20260928-011、bug-20260928-015、bug-20260929-001、bug-branch-main-missing-20260914-003、bug-branch-main-no-push-20260914-012、bug-build-candidate-tips-title-20260913-002、bug-build-merge-click-feedback-20260920-006、bug-build-merge-scope-removal-20260921-014、bug-build-scope-dup-empty-20260914-008、bug-build-session-entry-20260913-005、bug-build-ver-card-acts-20260913-004、bug-build-ver-published-chip-20260917-001、bug-release-tab-inplace-20260915-014、bug-remote-empty-explain-20260914-006、bug-step-navigation-bug-20260921-003、bug-sync-btn-wording-20260914-005、bug-sync-fetch-push-20260914-011、bug-sync-main-release-note-20260914-017、build-publish-site-vite-20260916-004、build-release-card-items-search-20260915-003、build-snapshot-bug-20261026-003（已是黑盒形态，直接归组）、req-20260920-001、req-20260920-003、req-20260921-002、req-20260921-008、req-20260921-012、req-20260921-015、req-20260924-004、req-20260924-006、req-20260927-002、req-20260927-004、req-20260929-004

### 补进 requirements（34）

bug-drawer-picked-sync-20260915-011、bug-row-acts-icon-20260910-007、bug-select-icon-svg-20260910-019、bug-sort-search-flat-20260910-018、bug-sort-search-flat-recurrence-20260911-001、bug-standalone-origin、caption-toolbar-20260910-008、caption-toolbar-icons-20260910-026、caption-two-row-20260909-009、card-flag-dedup、detail-close-btn、dev-flow-20260911-009、doc-shot-size-20260909-018、drawer-actions-row、drawer-doc-scroll-20260910-003、drawer-height、edit-side-panel-20260911-001、item-demo-link、lane-quick-entry-commit-20260911-005、lane-quick-entry-precise-20260915-009、new-shot-preview-20260910-017、oss-reuse-20260909-015、pending-accept-inline、picked-row-hint-20260910-010、planned-chip-dedup、refresh-default-view、refresh-restore-20260910-001、render-req-20260921-001、req-20260919-002、req-20260923-003、req-20260930-006、search-module-20260910-009、sort-search-align-20260910-025、type-chip-removed

### 补进 tasks（16）

agent-generic-20260909-011、batch-search-filter-20260910-009、batch-ui、bug-20260916-003、bug-refine-done-notice-dup-20260914-001、global-board-20260910-003、global-entry-panel-20260910-004、global-kind-fallback-20260911-007、global-panel-head-compact-20260910-015、model-follow-session-20260909-005、next-batch-entry、realtime-round-20260913-003、retry-blocked-continue-20260916-002、tasks-panel-26、tasks-refine、tasks-retry

### 补进 confirms（7）

bug-20260917-003、bug-confirm-btn-guide-20260915-005、bug-confirm-panel-close-20260923-001、bug-confirm-panel-scope-20260915-003、bug-confirm-reason-classify-20260915-004、confirm-analyze-20260914-001、confirm-block-20260914-001

### 补进 dispatch（1）

codex-model-dispatch

### 补进 setting（13）

bug-20260920-001、bug-git-status-i18n-20260912-001、git-workflow-desc-20260912-001、layout-migration-20260916-007、refine-auto-plan-20260909-010、settings-copy-simplify-20260909-016、settings-runparams-removed-20260909-011、settings-simplify-20260909-002、settings-title-removed、task-settings-quality-devtesting-req-20261007-001、view-tabs-right、view-tabs-style、workbench-layout

### 补进 project（2）

init-git-resilience-bug-20261014-002、win-path-form-bug-20261014-001

### 补进 commands（1）

req-20260922-001

> 以上均为 `scripts/tests/<文件名>.test.mjs`。多数为静态契约或数据层测试形态，补 SC 时以「页面等价行为」重写断言，不照搬源码正则。

## 2026-11-01 追加范围：旧浏览器装配清理

用户授权继续归入本单：整理原断言承接清单、补充当前 lite 黑盒覆盖、清理旧入口与历史后端专属脚本。

- 静态约束集中到 `scripts/tests/static-constraints-req-20261031-004.test.mjs`，保留有效检查；
  旧入口专属断言直接退役，本轮不引入 ESLint、不做静态规则整改。
- litenvi-node 通用浏览器场景集中到
  `scripts/tests/library-capabilities-req-20261031-004.test.mjs`，保留原测试正文与既有 VM 排除口径，
  本轮不迁入库仓库、不整改实现，不把排除记为通过。
- 空页面、播种顺序、需求/Bug 文档与官网配置重读由当前 `blackbox/` 页面测试承接；
  旧 `utils.mjs`、`baord-data.mjs`、旧 process 场景及专属覆盖率脚本移除。

逐项去向见 [test-cases.md](./test-cases.md) 的追加承接清单；实施边界见 [design.md](./design.md)。

## web-actions 页面迁移追加交付

用户确认只迁可见页面场景，其余隐藏模块、内部矩阵、工厂与时钟契约分类保留。
上轮处理的 373 项分为 29 项页面替换、16 项静态集中、328 项暂时保留；新增 6 条真实页面用例，
保留文件统一用 contract- 文件名标记，未恢复隐藏功能与旧契约整体执行。

完整复核与逐项去向见 [web-actions-audit.md](./web-actions-audit.md)。

2026-11-02 继续分析发现，上轮「非页面契约」分类过宽：328 项不能据此认定无法页面化。
新的 [contract 迁移再分析](./contract-blackbox-reassessment.md) 覆盖 80 文件的复核方向，
并逐项展开 app/application 的 46 条；区分页面候选、混合拆分、夹具缺口与隐藏/内部合同。
本轮只修正分析文档，未改测试代码、机器迁移台账及执行排除设置。

## web-actions 全量迁移方案（2026-11-02）

按用户最新要求，所有剩余用例均提供 Blackbox 迁移方案，不再以隐藏、内部合同或夹具缺口作为永久保留理由。
当前台账尚余 240 条 contract；源码注册另发现两条已标 blackbox 但旧例仍在，实际为 58 文件、242 条。

- [全量迁移方案](./web-actions-full-migration-plan.md)：产品页面、隔离模块、组件公开接口和真实协议四类入口，以及各项前置改造。
- [242 条逐例清单](./web-actions-case-migration-plan.md)：原用例逐条对应目标、数据、操作、验收与依赖，无缺项。

本轮为方案交付，未实施新测试宿主、未改测试代码，也未将机器台账改记为已迁移。
前文再分析及审计保留为历史记录，后续范围以本次全量方案为准。

## 最新范围：统一 P，隐藏页面排除

用户进一步明确：本次整改全部使用正式产品页面 P；隐藏页面只通过文件名标记，不恢复产品入口、不参与整改。原 H/C/A 测试宿主方案撤销。

已将17个纯隐藏文件标为 contract-hidden-*，9个混合文件标为 contract-mixed-hidden-*，正文不因分类改变；混合文件的可见部分仍需整改。
现有 Blackbox 四处绕过页面的 API 检查已改为页面操作，另核对两个已承接旧例并移除重复注册。
当前源码剩239条：145条可见、4条混合、90条隐藏；149条可见/混合仍待逐项迁移，不把本轮分类和方案更新记为全部完成。

执行标准与逐项去向以更新后的 [统一 P 实施方案](./web-actions-full-migration-plan.md) 和 [逐例 P 清单](./web-actions-case-migration-plan.md) 为准。

## 应用边界文件完成迁移（2026-11-02）

`contract-app-boundary-completion.mjs` 最后剩余的时间线与执行记录用例，分别由正式页面 SC-REQ-HOLD-09、SC-TASK-15 承接。补充账本不变、取消标签、执行次数和重试资格的断言后删除旧文件；原10条用例的页面映射仍保留在机器台账。web-actions 当前剩57个分类文件，本次未恢复隐藏页面。

## 批量任务用例双入口改造（2026-11-02）

原 8 个批量任务顶层测试（batch-core / batch-cli / batch-serve / batch-delete / batch-queue /
batch-abort-view / batch-title-removed / auto-commit-pre-dirty）按「测试只测用户可见业务规格、
双入口各自立用例」口径完成改造并删除旧文件：

- **页面入口（blackbox/batch/，SC-BATCH-01~13，全部跑绿）**：`batch-util.mjs` 脚手架 +
  `batch-lifecycle.test.mjs`（创建/校验/受阻收尾/暂停/终止/终态门控）+
  `batch-run-view.test.mjs`（进度记录/存量兼容/排队零透出/头部契约行为面/developer 零透出）。
  断言对象为面板控件、提示文案与真实落账；已知的产品行为——空转/受阻轮经 check 就地收尾、
  终止经确认弹层——在用例中按用户可见终态断言。
- **CLI 入口（scripts/tests/batch-cli.test.mjs，SC-BATCH-14~35，22 条已登记、执行挂起）**：
  CLI 场景的 mock 基础设施尚未建立，用例按真实 atb 子进程驱动书写并整体 skip（非静默，
  原因可见）；基建落定后翻转 `CLI_MOCK_READY` 并逐条校准。与页面重叠的能力（创建幂等/
  暂停/终止/终态门控/记录等）按双份用例保留——入口报错文案、返回载体、退出码规格不同。
- **收尾链页面面（blackbox/batch/batch-autocommit.test.mjs，SC-BATCH-36~39，全部跑绿）**：
  收尾结果的用户可见规格——「待人工确认提交」挂起卡片（原因/统计/查看并确认/重新核验）、
  队列阻塞横幅与暂停通知、确认并继续真实补交后记录 resolved 且挂起退场、保持挂起不解除队列、
  正常收尾无挂起面。确认记录种子复用 tasks 模块 confirm-data（真实收尾挂起落账形态）。
- **收尾链 git 归因层（batch-cli.test.mjs，SC-BATCH-40~46，已登记、随 CLI 挂起）**：
  快照识别/差集三态/待人工显式化/三组提交/全待人工 skipped/幂等人工闭环/长标题——依赖工作区
  哈希语义，blackbox 内存 git 模型无法页面驱动，按工人回执入口归入 batch-cli 同口径挂起；
  基建落定前该层覆盖暂停。
- **静态契约剥离**：batch-title-removed T3/T4 静态面、batch-delete D8、batch-queue Q5 源码面
  移出测试用例，待办记入 REQ-20261031-001 范围 R6（ESLint 规则承载，落地前存在覆盖真空）。
- 关联注释引用同步：mgt-auto-commit-20260914-007、bug-20260919-001 的「同款/同法」指向改指
  blackbox/batch/batch-autocommit.test.mjs。

### contract 用例逐条迁移（2026-11-02）

按正式页面入口逐项迁移 web-actions 的可见场景，逐例对应关系见 [web-actions 迁移清单](./web-actions-case-migration-plan.md)。242 个追踪项中 140 项已有页面黑盒承接，96 项属于隐藏范围并保留，6 项因已登记缺陷保留旧例。完整机器台账保留 379 个历史身份，56 个旧文件完成替换。缺陷 BUG-20261102-004 至 009 分别登记、单独排期；本轮未修改产品逻辑。验证结果以测试报告的实际执行结果为准。

### 纯隐藏用例退役（2026-11-02）

按用户决定删除 23 个纯 `contract-hidden-*` 文件，83 条剩余隐藏断言退役；13 条隐藏断言仍在混合文件中，6 条缺陷受阻旧例继续保留。机器台账区分退役与页面迁移，保留原身份。

### 混合文件处理（2026-11-02）

五个混合文件的 13 条单独登记隐藏用例退役，三份文件删除；另两份保留 BUG-20261102-006/007 受阻旧例及其原断言。对应页面用例已重写并复现缺陷，标记 todo，不计通过。
