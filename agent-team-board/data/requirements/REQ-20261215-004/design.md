# 设计 — REQ-20261215-004 发布模块整体流程优化：版本计划按版本号组织，稳定性驱动发布检查，清单对比后一键发布

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布模块原流程是「候选 → 选择条目与提交 → 合并 → 文档 → Beta → 发布」多阶段机器，版本计划带名称字段、
范围靠手选，发布前有一整套预检与二次确认弹窗。本单把它改成「版本计划按版本号组织：看板稳定性驱动
发布检查需求，清单对比确认后一键执行十三步发布动作清单」。

## 方案

### 模块与影响面

| 模块 | 改动 |
| ---- | ---- |
| `scripts/lib/release-stability.mjs`（新建） | 稳定性判定与发布检查需求的事实源：`i_mergedScope`（当前已合入条目，与发布候选「待测试且关联提交已合回 dev」口径同源）、`i_evaluateVersionStability`（判定 + 落盘 version.json `stability` + 从不稳定变稳定时自动创建「<版本号> 发布检查第 X 次」）、`i_backfillVersionStability` / `i_sweepVersionStability`（兜底与批量）、`i_assertDevClean`（一键发布第 4 步：无进行中条目、无在途 AI 任务） |
| `scripts/lib/release-inspect.mjs`（新建） | 清单对比与变更记录：main..dev 三类分组（配置变更 / 公开接口变更 / 产品文档变更，边界：commands/**、atb.mjs、根 API*.md 归接口；根发布文档与 skills/** 归文档；package.json / lock / .mcp.json / hooks.json / 插件清单归配置）、单文件行内差异、CHANGELOG 按版本号取段 |
| `scripts/lib/build-store.mjs` | 版本计划只剩版本号：`i_createVersion` 的 name 可缺省、items 可缺省（未发布版本范围动态装配）；删除旧候选 / 手选范围 / 合并账本一族的死代码 |
| `scripts/lib/build-publish.mjs` | 整体重写为十三步动作清单（version-check → deps-check → remote-version → dev-clean → dev-test → dev-pack → merge → main-test → main-pack → tag → push → released → publish）：draft 可发起、失败即停、从失败步重试（同一次运行续跑）、已成功 / 已跳过步骤越过；dev-test 失败先按失败用例名重跑一次留痕；npm 上传仅在有 registry 配置时执行，OTP / 网页验证沿用 |
| `scripts/lib/build-dep-versions.mjs` | 只保留 `i_changedDeps` / `i_specKind` 纯判定；明细文案机器随旧预检删除 |
| 删除 `scripts/lib/build-local-deps.mjs` | 本地依赖守护随旧合并机器退场（新流程不查询、不报告本地声明） |
| `scripts/lib/build-git.mjs` | 删除隔离合并机器（`i_precheckMerge` / `i_analyzePublishIsolation` / `i_findMislabeledCommits` / `i_docsMergeManaged` / `i_mergeIsolatedIntoMain` 及只被它们使用的私有助手）；保留 dev 前置、文档提交重放入 main、推送、分支读取、官网证据 |
| `scripts/server.mjs` | 版本路由收敛为创建（只收 version，范围 = 已合入条目，创建即判定稳定性）与 state（未发布动态装配、已发布读 items.json 固化结果）；新增 `/api/build/changelog` 与 `/api/build/release-diff`；稳定性判定挂钩条目状态流转、新建条目、版本创建、state 首读兜底、服务启动 sweep、定时发布创建后 sweep |
| `scripts/web/build.js` + `scripts/web/actions/build.mjs` | 四页签界面：基本信息（创建时间 / 版本计划状态 / 版本稳定性 + CHANGELOG 引用）、清单对比（三类分组 + 行内差异）、发布（十三步进度 + 失败重试 + OTP）、需求和 Bug（自动列已合入条目 / 已发布读固化结果）；新建版本只填版本号；分支浏览沿用 |
| `scripts/web/i18n.js` | 新增词条中英同步（页签与字段名、稳定性红绿文案、十三步与重试等） |

### 稳定性判定的事件边界（SPEC-10）

判定触发面为服务端事件：网页条目状态流转、新建条目、新建版本计划、服务启动后首次读取 state、
定时发布创建版本后的 sweep。**CLI 侧**（`atb claim` / `atb report` 等命令）造成的条目状态变化不经
这些事件，由下一次任意事件或服务启动 sweep 兜底重新判定——界面读的是 version.json 落盘结果，
最坏情况是落盘稍晚，不影响正确性。

### 已确认口径的关键取舍

- 发布检查需求是普通 submitted 需求（`i_createItem` by `release-check`），序号按看板标题扫描最大 +1；
  第 2 次起只依据上一条检查需求创建之后新建的 Bug；说明正文留痕第几次、依据清单、CHANGELOG 与
  MIT 缺省协议。创建时的留痕提交失败不阻断需求创建本身。
- 「已合入」判定与发布候选同源（git-flow 的 `i_itemMergedIntoDev`），版本范围不再独立维护一套。
- 一键发布的「dev 是干净的」检查复用稳定性原因清单 + 在途 AI 任务探测（与 scheduled-release 同口径）。
- 重试 = 对同一次运行 start 续跑，已 done / skipped 的步骤越过。
- 旧流程测试（build-publish / build-merge / build-docs / build-beta 等历史用例）随旧机制删除而失效，
  已在 test-cases.md 声明由本单按删除事实淘汰，不在本单修复范围。

**开源选型（REQ-20260909-015）**：本单未引入新的开源库（全部基于既有依赖与 Node 内置能力），不创建 licenses.md。

## 实施记录（2026-12-16 复工轮）

### 第二轮合回冲突（旧机制用例文件的 dev 并行修订）

上报后合回 dev 又在两个已淘汰文件上产生 modify/delete 冲突——dev 在并行期修订了这两个文件，
而修订对象都是本单按已确认规格删除的旧界面：

- `build-publish.test.mjs`（BUG-20261216-003）：把「检查在途」用例断言适配 BUG-20261215-009 后的
  旧弹窗 DOM（过渡态占位按钮禁用、`#bldRelGo` 终态才渲染）。弹窗随 SPEC-20 整体删除，修订后的
  用例无法运行；其守护的业务保障「在途防重复发起（请求只创建一次）」在新流程存活（发布按钮
  busyStart 禁用 + 运行中拒绝重复发起），新登记携带用例 SC-06（release-info-tabs
  `testPublishStartBusyGuard`）钉在新页面形态上；dev 侧修订的 DOM 断言随弹窗淘汰。文件维持删除。
- `build-i18n-bug-20261208-001.test.mjs`（BUG-20261216-002）：SC-07 锚点改用旧「文档与翻译」页签
  的提交门禁行（`.bld-docs-gate`）修用例竞态，纯用例内部修订、不携带产品行为，锚点节点随页签
  删除不存在于新结构，无可移植内容；新构建视图英文文案按仓库 i18n 词条中英同步硬约束守护
  （本单已确认口径：页面用例以中文断言）。文件维持删除。

处置逐条登记在 test-cases.md「与 dev 并行修订的合回冲突解决」节；本单用例统计 22 → 23 例。

### 与 dev 新提交的同步冲突解决（第一轮）

本单实现完成后，dev 在并行期合入了多笔修复与特性（BUG-20261215-006 / 009 / 010 / 012 / 013、
REQ-20261215-003「已合入独立状态」、REQ-20261216-003 并发度等），认领时同步 dev 在 6 个文件产生
内容冲突。解决原则：**本单重写版本为这些文件的未来形态，冲突取本单侧；dev 侧改动按「目标代码
是否在新流程里存活」分三处理**——

- **随旧机制删除而失效**（目标代码已删）：BUG-20261215-006 合并警告落账（i_finishMerge / 合并执行
  路由 / 合并面板展示）、BUG-20261215-012 写回插件清单（写回步随 SPEC-23 删除，范围要求改由
  SPEC-13 的发布检查需求承载）、REQ-20261215-003 的候选口径（候选 / 添加条目面板随 SPEC-03 删除）。
- **目标代码存活，原样移植**：BUG-20261215-010 的 script 启动失败分流与 stdio 修复（移植进新
  i_startNpmWebAuth）；BUG-20261215-009 的凭证失效定性（E401 / ENEEDAUTH 直接定性、404 补一次
  whoami 查询后才定性，authRequired 标记 + 原始 stderr 留痕，移植进新 publish 步，步骤键按新清单
  为 publish）；REQ-20261215-003 的发布自动完成只认已合入（f_autoCompleteVersionItems 按
  status === 'merged' 流转）。
- **未携带、留待后续**：BUG-20261215-009 的「看板内 npm 登录」面板（EXPECT-03）——旧发布页签的
  登录入口 / 登录面板 / 登录轮询随旧页签删除，新发布页签按本单已确认规格只含十三步进度、失败
  重试与 OTP，未含登录面板；未携带不影响定性本身（凭证失效仍明确提示并引导终端登录后点重试）。
  该能力的界面层需要按新发布页签形态重新实现并改编其原用例，超出本单规格，留待人工决定是否
  另立条目补回。services 侧 login / login-cancel / login-state 三个路由同样未携带。

REQ-20261215-003 的「已合入」独立状态与判定衔接：i_mergedScope 与稳定性原因清单同时接受两种
形态——状态 merged（新世界合回即置），或存量旧形态（开发中且已上报，关联提交已合回 dev）。
本单 README 依赖节口径（REQ-20261215-003 未上线前沿用旧判定）据此落地；存量数据由 REQ-20261215-003
的存量迁移在服务读取时归位，过渡期两形态并存不漏判。

### 旧机制测试的淘汰（按 test-cases.md 声明执行）

test-cases.md「用例影响」声明：旧机制（手选条目、按条目合并、发布前检查+二次确认、发布时写回
版本号）随 SPEC-03 / SPEC-19 / SPEC-20 / SPEC-23 删除，其历史用例由本单开发阶段按删除事实淘汰。
执行口径：**用例文件整体驱动已删除机制 / 旧五步页签 UI 的，随删除事实删除文件**（不修不迁，
避免把他单已确认用例改成新形态）；**混合文件只删依附已删机制的用例、保留存活契约用例**
（build-service-contract 删 SC-BUILD-STORE-01 ～ 05、07，保留分支日志 / 静态资源 / 版本删除）；
驱动存活行为的部分由本单新增用例承接（见 test-cases.md「携带行为用例」节）。共删除 58 个旧
机制用例文件（scripts/tests/ui/build/ 下）与 3 个只被它们使用的测试辅助（lite-build-util 的
i_selectVersion / i_openDocuments、mock-apple-connect-store.mjs）。

**跨模块连带淘汰**（同一删除事实波及 ui/requirements/ 下三个文件，按用例粒度修剪）：

- feature-flag-req（REQ-20261211-007）SC-4-01 / SC-4-02 / SC-5-01：依附「创建版本计划面板特性
  开关提示区」——提示区随候选面板整体删除（SPEC-03）。特性开关机制本身保留：详情抽屉「增加
  特性开关」创建开关单（SC-1 / SC-2）、登记与合回落账（feature-flag-ledger SC-3-01）经实跑
  确认存活。
- feature-flag-ledger SC-6-01：「勾选开关生成去掉单」的入口随候选面板删除，用例随之淘汰；登记
  落账机制保留。**功能连带**：「去掉开关需求单」的界面创建入口随面板缺失，需人工决定是否另立
  条目补回（与 BUG-20261215-009 看板内登录面板同类）。
- search-panel（REQ-20261207-002）SP-05：按版本名称「v1.0」断言命中——SPEC-01 起版本以
  「编号 · 版本号」为标识、不再有名称字段（searchHits 改为按编号 / 版本号 / 关联条目匹配），
  名称命中断言随名称字段淘汰；搜索面板其余 10 例实跑存活。

连带淘汰后经实跑核验：ui/build 12 文件 37 例全绿；ui/requirements 上述三文件 14 例全绿；
ui/project + ui/site 3 文件 45 例全绿（构建视图与站点布局集成不受影响）。

## 风险与边界

- 已发布版本的条目清单与稳定性随 `items.json` / released 标记固化，重判定不再改动。
- 十三步的 merge 步在临时 worktree 检出 main 执行 `--ff-only` / `--no-ff`，不触碰当前工作树；
  测试环境（lite-cmd-git）下用 worktree add 分支检出形态保证 ref 更新。
- 版本页签点击后必须经 actions 层 render（含 reconcileLifecycle）触发按版本数据加载；
  视图层裸 render 只重画 DOM（开发中修复的一处缺陷）。
- 页面存在「加载发布模块…」loading 态（既有契约）；就绪标记为 `.rel-detail`，立即读取型断言
  （count / evaluateAll）前须等待就绪——本单页面用例的等待缺失属用例侧问题，走 return-analysis 处理。
