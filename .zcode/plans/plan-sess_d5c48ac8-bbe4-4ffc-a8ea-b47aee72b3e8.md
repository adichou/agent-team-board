# 23 个顶层旧测试收编 Blackbox（延续 REQ-20261031-002/-005 收编模式）

## Context

你要求把列表 23 个 `scripts/tests/` 顶层旧测试全部重写为 blackbox 用例。盘点结论（三代理并行探查 + 逐文件核实）：

- **12 个文件有真实页面等价面**（build 版本卡片/AI 完善/文档步/refine 面板/需求行内按钮/落地页/导航/ui-demo 演示页）
- **3 个 git 收口文件**可按 batch-autocommit、requirements-create 既有先例「页面动作 + `fixture.environment.git` 账本观测」收编
- **8 个纯内部契约文件无页面等价面**（你未逐文件确认，按推荐默认处置，可改）

**重要现场约束**：工作区有**另一个迁移任务并行进行**（盘点期间观察到 blackbox 文件实时增删）。本批只新建 blackbox 文件 + 删除/保留清单内 23 文件，**不追加修改任何既有 blackbox 文件**（避免撞车）；动手前和删除前逐文件 SHA 复核。

## 处置分组

**A 组：页面化收编并退役（15 个）**

| 旧文件 | 去向（新建 blackbox 文件） | SC 前缀 |
|---|---|---|
| root-index-webapp-entry-20260916-002 | site/root-index.test.mjs（file:// 真实浏览器：结构/自包含零外链/版本号/双语/文案/复制按钮交互；package.json 两断言留用例内 node 断言） | SC-SITE-07..09 |
| revert-ci-board | site/site-nav.test.mjs（导航顺序 status/build/runs/commands/settings、无 CI 页签/容器） | SC-SITE-10..11 |
| req-row-actions-inline | requirements/req-row-actions.test.mjs（正则断言改写为行内四按钮真实行为） | SC-REQ-ROW-01.. |
| req-20260921-013 | build/build-ver-card.test.mjs（五步页签/概况按钮/锁定禁用/编辑草稿/空态） | SC-BUILD-VC-01.. |
| req-20260921-016 | build/build-ver-card.test.mjs（同文件续号：卡片按钮/删除键/概况操作行） | SC-BUILD-VC-续 |
| req-20260922-006（页面部分） | build/build-ver-card.test.mjs（版本号显示/发布于时间/创建表单版本号） | SC-BUILD-VC-续 |
| req-20260921-007 | build/build-docs-entry.test.mjs（官网 AI 总结标题/提示词折叠/summary 页签） | SC-BUILD-DE-01.. |
| req-20260924-003 | build/build-docs-entry.test.mjs（完结弹窗不存在/校对入口保留） | SC-BUILD-DE-续 |
| req-20260930-002（C6a/C6b） | build/build-beta-page.test.mjs（一键修复按钮/错误指引/降级警告） | SC-BUILD-BP-01.. |
| req-main-branch-fallback-20260916-005（U3+U1/U2） | build/build-branch-hint.test.mjs（分支页 mainHint 两种形态/设置页职责句文案） | SC-BUILD-BRH-01.. |
| req-20260922-004（P8） | tasks/refine-panel.test.mjs（在途子代理卡片/统计联动/条目跳转） | SC-TASK-REFINE-01.. |
| req-20260928-002 | requirements/req-ui-demo.test.mjs（条目 ui-demo.html file:// 真实浏览器行为化 B1-B8） | SC-REQ-DEMO-01.. |
| req-20260923-002 | batch/closeout-ledger.test.mjs（收口 autoCommit：页面 report 动作 → git 账本/porcelain 观测；先对照 SC-BATCH-* 既有承接） | SC-BATCH-CO-01.. |
| req-20260927-001 | requirements/create-trace.test.mjs（创建留痕：页面创建 → `f.environment.git.log()` 断言 subject/pathspec；先对照 SC-REQ-CREATE-*) | SC-REQ-TRACE-01.. |
| req-20260918-003（R1/R2/R8） | 对照既有承接后并入 batch/closeout-ledger 或 requirements 侧；纯 CLI/lib 断言部分如实登记为无页面承接 | 按落点续号 |

**B 组：保留顶层不迁（8 个，进台账 note 说明，不删）**：req-20260916-001（ui-demo 源码契约）、req-20260919-001（SKILL/AGENTS/hooks 文档契约）、req-20260921-006（提示词前缀契约）、req-20260929-001、req-20260930-001（发布 lib 内部）、req-20260930-002 内部（C1–C5 随 A 组退役部分以外的断言保留原文件？——**不**，30-002 整文件退役，其内部断言在台账 replacementNote 如实注明「ASC/lib 层断言随页面面退役」）、req-disc-serve、req-disc-store（讨论板 UI 隐藏中）、req-doc-entry-20260916-003（仓库清单）。

> 你在逐文件确认未答复时的默认：git 收口簇收编、发布 lib/文档契约/提示词+讨论板三簇保留顶层。若要改，批准时说明即可。

## 实施步骤

1. **现场复核**：`git status` 快照；对 23 文件逐一 `shasum` 与盘点基线比对，被并行任务动过的文件跳过并报告。
2. **逐文件写 blackbox 用例**（上表新建文件，一次一文件、写完单跑）。硬规范：
   - 每个用例上方紧邻注释 `/** 场景：…。单号 REQ-…（来源 <旧文件名>.test.mjs）。 */`（守卫 G4/G5 匹配口径）
   - 黑盒红线：不用 `fixture.evaluate`、`.route(`、`actionFixture`、web/actions 直调（web-actions 守卫正则会拦）
   - 页面驱动：`openBoard(t, …)` + playwright `expect`；git 观测用 `f.environment.git.log()/isCommitted()`（batch-autocommit.test.mjs:51,59 先例）；静态页用 `page.goto(file://…)`（lite-browser 已授剪贴板权限）
3. **台账**：`scripts/tests/lib/retired-top-tests-page-batch.json`，15 条 `{name, module, item, gist, scenarios[]}`，note 写明 B 组 8 文件保留顶层的去向口径。
4. **守卫**：`scripts/tests/to-do/blackbox-retire-page-batch.test.mjs`，复刻 -002 守卫 G1–G5（台账完整性/防回潮/SC 承接存在/回填注释/全量场景单号一致性），helper 仿 `lib/retire-guard-req-20261031-002.mjs`（放 to-do/ 与现状一致，npm test 不执行 to-do）。
5. **删除 15 个退役文件**（删前 sha 复核）。
6. **条目文档**：15 个退役文件对应原条目 `data/…/<单号>/test-cases.md` 的「测试文件」行改为新 blackbox 路径（data/ 编辑不受锁限制）。批次单号登记（`/req`）由你执行——条目创建会触发系统自动提交，我不代办；ledger 的 `requirement` 字段登记后回填。
7. **验证**：新文件逐个单跑 → `node scripts/tests/blackbox.test.mjs` 整套聚合（≤900s 预算）→ 新守卫单跑 → `npm test` 全量绿。
8. **不 commit**（收口提交由你/看板流程处理）；收尾报告附逐用例映射表（旧用例 → SC 编号），供建批次条目 test-cases.md 用。

## 诚实边界

- 实施中发现某「页面可测」用例实际无等价面时，该文件回退为 B 组保留顶层并在报告注明，不硬凑断言。
- 30-002、22-006、18-003 只收编页面/账本可观测部分，其余断言随文件退役并在台账 `replacementNote` 注明放弃范围——这是既有 legacy-recovery 先例的口径。
- 新增 blackbox 文件约 10 个，blackbox 聚合预算上限 900s 不变，预计增量 ~5 分钟内。