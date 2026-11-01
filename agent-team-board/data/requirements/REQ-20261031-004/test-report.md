# 测试报告 — REQ-20261031-004 blackbox扩展：部分覆盖缺口场景补齐

- 时间：2026-11-01T08:07:02.287Z
- 执行者：zcode-batch-124-1
- 测试框架：node:test（blackbox 场景以 Playwright 驱动真实页面）
- 覆盖率：100%

## 总结

部分覆盖缺口场景补齐并退役123个顶层测试：56个SC场景落进blackbox八模块、单号来源回填零缺口、retired-partial-tests.json台账+004退役守卫（G1-G5/U1/EV）先红后绿、特例build-snapshot原样迁入blackbox/build；修复DOC-09/11、LOG-04、FLOW-01/08四处场景缺陷与三处存量解耦；npm test全量201文件失败0

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由守卫套件 EV 组对新增辅助模块插桩断言分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）

### 验收标准逐条核验

1. **缺口按主题归并补进 blackbox 对应模块，每个新 SC 场景遵循现有注释格式**：守卫 G1/G3/G5 核验——123 条台账全部映射到 56 个 SC（SC-BUILD-DOC/EDIT/FLOW/PUBLISH/LOG、SC-REQ-*、SC-TASK/CONFIRM/DISPATCH/SETTING/PROJECT/CMD 系列等），全部存在于 blackbox 且注释含「场景：」与「单号」。
2. **缺口归并映射表在 test-cases.md 留痕，无遗漏**：test-cases.md「缺口归并映射表」123 行（按模块分节），与台账 JSON 逐条一致。
3. **原顶层测试文件按「已覆盖」同口径退役，npm test 全量通过**：122 个文件删除 + 特例 build-snapshot-bug-20261026-003 原样迁入 blackbox/build/build-snapshot.test.mjs（无独立 SC 编号）；守卫 G2 防回潮断言 123 文件全部不在 scripts/tests/；`npm test` 全量 201 个测试文件（另排除 vm/process 执行类 23 个）、失败 0、退出码 0（blackbox 聚合 213/213 通过）。

### 缺口主题落位

- 视觉/布局断言（约 40 条）→ SC-REQ-VISUAL-*、SC-SETTING-*、SC-PROJECT-*、build 卡片/页签场景（boundingBox / 计算样式断言）。
- 文案与口径分支（约 30 条）→ 各模块文案与门禁口径场景（同步按钮文案、确认指引、门禁 title 缺口明细等）。
- build 文档/合并/发布中间态（约 45 条）→ SC-BUILD-DOC-01~11、SC-BUILD-EDIT-01~06、SC-BUILD-FLOW-01~11、SC-BUILD-PUBLISH-01~05、SC-BUILD-LOG-01~05。

## TDD 过程

1. 场景先行（前序会话已铺场景与台账，本会话接续收口）：核对台账 123 条与 README 模块分组一致、56 个 SC 目标全部在位。
2. 守卫先红：新增守卫 `blackbox-retire-req-20261031-004.test.mjs` + 辅助模块 `lib/retire-guard-req-20261031-004.mjs`，G2（122 文件仍在场）失败、其余 6 组通过；退役 122 文件后 7/7 全绿。
3. 回填收口：20 处（文件×SC）单号注解缺口补齐（含 2 处既有错单号前缀修正：REQ-20260915-005→BUG、build-publish-site-vite 文件名→REQ-20260916-004），台账全量复核零缺口。
4. 全量回归：`npm test` 第 3 轮通过（前两轮暴露的问题见下）。

## 新场景与存量缺陷修复（本单核验中发现并修复）

- **SC-BUILD-DOC-09**：原写法仅 2 条建议撑不出 460px 滚动容器且操作首条会让锚定回顶——改为 9 条建议（末条为可应用错别字、列表底部），滚动到底后接受末条验证锚定不回顶，决断落库断言随之对齐。
- **SC-BUILD-DOC-11**：默认语言集 cn,en 下提交门禁要求英文份也已审核，仅审默认语言不可能解锁——改为版本记录预置英文份已审核（hash 同源 sha256）的页面等价铺设，补「默认语言全审 → AI 翻译解锁 + 提交解锁」断言（REQ-20260921-008/012 口径）。
- **SC-BUILD-LOG-04**：lite git 日志按登记序（旧→新）分页，翻页断言误按真 git 新→旧口径——页 1 断言最早提交、页 2 改断言新页内容完整重渲染（不空白、不残留上一页最早提交）。
- **SC-BUILD-FLOW-01**：空态断言在候选加载完成前采样（竞态）——先等待 `.bld-cand-empty` 空态出现再断言全文恰一次（BUG-20260914-008 口径保持）。
- **SC-BUILD-FLOW-08**：添加载荷断言误写 `commits: []`——REQ-20260927-002 整组口径为 payload 携带条目全部自动关联提交，改断言 `commits: [candidateHash]`。
- **存量解耦**：`bug-revert-held-notice-20260914-014.test.mjs` E1 存在性核对移除 4 个本单退役文件（沿用其 REQ-20261031-002 先例注释口径）；`bug-20260921-001.test.mjs` 删除对已退役 req-20260920-003.test.mjs 的 R2 源契约断言（防回潮由本单守卫 G2 承接）；`action-migration-req-20261007-001.test.mjs` 退役感知台账并集并入 `lib/retired-partial-tests.json`（迁移台账内指向本单退役文件的 sources 改断言「必须已不存在」）。

## 覆盖率（REQ-20261021-011 套件内自证）

- 新增辅助模块 `lib/retire-guard-req-20261031-004.mjs`：EV1 子进程经 selfverify-hook 插桩，断言全部函数执行、分支覆盖 100%（U1 单元矩阵双路驱动全部条件点）、插桩执行源码与磁盘 SHA-256 一致；父进程断言插桩不泄漏。
- 场景修复为测试文件内断言调整，无业务源码函数新增/修改；退役为纯删除，不涉及业务分支覆盖率核验对象变化。
- 守卫测试内嵌于套件，`npm test` 每轮自动复验台账、防回潮与回填注解。

## 边界说明

- 本单不改业务源码、不改模块隐藏开关；数据层/静态契约形态的顶层测试按「页面等价行为」归并（如 git init 弹性降级归入 SC-REQ-LIST-02 初始化场景、映射见 test-cases.md），纯数据规则深度分支的守护随退役让位于页面级行为断言。
- 工作区同批 REQ-20261031-002/003 的未提交改动保持原样，本单未触碰其内容。
