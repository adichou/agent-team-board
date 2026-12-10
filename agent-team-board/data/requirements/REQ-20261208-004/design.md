# 设计 — REQ-20261208-004 开发代码变更报告去掉用例对照：测试用例变更只列本条目相关提交记录

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

条目上报生成的「开发代码变更报告」（dev-changes.md 与详情摘要行）原来依赖认领时刻的测试文件快照
（开发基线）计算「开发新增 / 修改 / 删除用例」。基线经常缺失（退回重领、历史条目），摘要行只剩
「缺少开发基线，无法统计」；基线可用时的对照数字也不是人工检视想看的内容。本单把「测试用例变更」
改为只按本条目相关提交逐笔列出，不再做基线对照。

## 方案

（技术选型、接口设计、影响面）

无新增依赖，全部用既有能力实现（不涉及开源选型，未创建 licenses.md）：

- `scripts/lib/case-dev-changes.mjs`（报告生成）
  - 移除开发基线读取与「基线可用 / 基线缺失」双口径：不再调 `i_loadTestBaseline`，删除基线聚合
    分支、`f_pushBaselineTest`、未入库关联测试脚本（pendingPaths）补列逻辑，及只为基线服务的
    `f_worktreeText` / `f_associatedTestPaths` / `f_caseRefPaths` 内部函数（认领侧基线快照与收口
    核验 `case-registration.mjs` 不动，SPEC-07）。
  - 聚合 `tests` 行只保留文件净状态与用例标题净增减（`{ path, status, added, removed, lines }`），
    载荷不再有 `testBaseline`、`testCases.added/modified/removed/unknownFiles`（SPEC-01）；
    `testCases` 只保留登记口径 `{ total, invalidRefs }`（SPEC-05）。
  - md「测试用例变更」节：删去两条「统计口径：…」与「AI 开发后变更：…」行；文件行改为
    「`路径`（新增文件/修改文件/删除文件）：行 +N −M」，不再出现用例增删改明细（SPEC-02/04）；
    用例总数行保留「用例总数：N（test-cases.md 登记引用解析到的现存用例）」，无登记引用时仍如实
    说明「无法统计」（BUG-20261126-001 口径不变），失效登记引用逐条注明不变。
  - 逐笔 `timeline` 的每笔用例配对字段（added/removed/modified/unchanged/harness/unknown，相对
    该笔父版本）保留——弹层「用例明细」与复制内容仍按提交展示（testCopyCaseAndDiffDetails 豁免
    口径：该笔相对父版本的配对不是「开发前 → 开发后」对照）。
- `scripts/web/app.js`（页面展示）
  - `f_testsSummary` 删去基线分支：摘要行恒为「文件新增 X · 修改 Y · 删除 Z（逐笔每文件各算一次，
    与弹层文件行同源）· 已登记用例共 N 条（取不到省略）」，不再出现「缺少开发基线，无法统计」
    （SPEC-03）。
  - `f_testsNotices`（另有 N 个文件无法按用例区分提示）与 `testsByBaseline`（旧报告聚合弹层的用例
    分栏）保留：新报告载荷没有 `testBaseline`/`unknownFiles`，两者只剩渲染历史旧报告时可能命中，
    历史报告展示口径不变。
- `scripts/web/i18n.js`（文案）：删除已无产出方的两条基线词条
  「· 缺少开发基线，无法统计」「· 缺少开发基线，无法统计 · 已登记用例共 ◇ 条」，中英文同步清理；
  「· 文件新增 ◇ · 修改 ◇ · 删除 ◇（· 已登记用例共 ◇ 条）」既有词条继续使用。

## 验证（2026-12-09 开发轮）

- 关联用例 7 个文件逐文件 `node --test <文件>`：实现前红灯 10 例（修订用例全部红），实现后除
  `item-report.test.mjs` SC-ITEM-REPORT-01 外全部绿灯；`npm run lint` 通过。
- item-report 的红灯是分析修订的预期本身有误（见下），按铁律交回分析，开发不自行改用例。

## 风险与边界

- 历史报告（旧 dev-changes.md）不重写；页面对旧载荷的渲染路径（聚合弹层、基线字段）保留兼容。
- 无认领基线的条目（历史条目、退回重领）与基线可用条目口径完全一致：都按关联提交逐笔统计，
  不再有任何「开发新增用例」数字（SPEC-01/02，验收标准第 1、2 条）。
- 收口核验（新增用例登记、已确认用例未改动）不在本单改动范围，仍由 case-registration.mjs 原逻辑
  执行（SPEC-07）。
- **交回分析（用例修订请求，2026-12-09 开发轮）**：`item-report.test.mjs` SC-ITEM-REPORT-01 被分析
  轮修订的摘要行预期「文件新增 1 · 修改 1 · 删除 0」与事实不符——夹具 `feat: 开发变更样本` 一笔提交
  动了 4 个测试文件（extra.test.mjs 新增、demo.test.mjs 与 muted-helper.mjs 修改、gone-helper.mjs
  删除），同一用例的弹层断言就要求这 4 个文件行（A=1/M=2/D=1）齐全，tests-row-timeline 的
  「摘要行数字 = 弹层文件行按状态分组数量」同源不变量（SC-BUG-05-03）也据此锁定；按 SPEC-02/03
  口径摘要行应为「文件新增 1 · 修改 2 · 删除 1 · 已登记用例共 1 条」（当前实现的真实产出）。
  该行预期不在本条目 test-cases.md 影响清单内、属分析轮修订笔误，需分析修订后开发再收口。

