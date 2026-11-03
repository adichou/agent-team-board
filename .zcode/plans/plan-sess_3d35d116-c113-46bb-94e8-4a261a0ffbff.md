# bug-*.test.mjs 全量迁移 blackbox 方案（修订版）

## Context

`scripts/tests/` 根层 42 个 `bug-*.test.mjs` 全部迁出：行为场景按 A 类口径重写为 `blackbox/` 浏览器黑盒用例（页面入口触发、断言用户可见行为与真实落账，git 全走 mini-git、AI 零外呼）；lite-git 当前能力承载不了的（失败注入、真实锁、双进程语义）**本轮不扩展 lite-git**，源文件归 `scripts/tests/to-do/` 并清晰标注，待接口提供后再迁。B、C 类与 A 类同口径重写，不保留 lib 级旧写法。

已确认的基建事实：blackbox 聚合入口递归发现新 `.test.mjs`（预算自动扩容）；run-all 只扫根层（挪子目录即退出 npm test）；AI 出口安全（点 ①/③/④ 只写 run 账本+回显提示词）；总结/翻译提示词有 promptBox 展示、校对提示词经剪贴板可断言、官网提示词无界面展示点。

## 批次 0：仅 helper 上提（不改 lite-git / lite-board）

`blackbox/build/build-docs.test.mjs` 的 `openDocuments`（merged 版本+默认语言文档种子）上提到 `blackbox/build/lite-build-util.mjs` 共享，原文件改 import。**不做** mini-git 失败注入与分支改名建模。

## 批次 1：A 类前端行为（12 文件）

落地到既有 blackbox 文件，SC 编号取各文件下一空号，注释带 `单号 BUG-xxx（来源 bug-xxx.test.mjs）`；vm 结构守卫/EV 覆盖率组按既有模式丢弃。

| 源文件 | 落地 | 场景要点 |
|---|---|---|
| bug-20260921-004 | build/build-docs.test.mjs | 中文界面 docs 步文件名 `.bld-doc-fname` 字面 `README.md`/`README.en.md`，列表+审查对话框无「说明」误译 |
| bug-20260921-011 | project/project.test.mjs | `/api/health` wait 闸门：加载中 `#projectSel` 可见含「加载项目中…」宽度稳定→放行恢复；T5/T6 已由 SC-PROJECT-10 承接补来源标注 |
| bug-20260921-012、-017 | build/build-docs.test.mjs | 语言集行与操作区同排（boundingBox 同 y）；无旧文案/hint 节点；title 完整；应用挂起 disabled「保存中…」；非法值 role=alert |
| bug-20260921-016 | build/build-edit.test.mjs | 概况步无元信息标签/描述块；draft/merging/merged/released 按钮态矩阵；编辑表单让位与取消恢复 |
| bug-20260922-006 | build/build-workflows.test.mjs | `#bldNewName`/`#bldNewVersion` 位于候选行上方且唯一；候选请求挂起仍可填写 |
| bug-20260925-003 | commands/commands.test.mjs | `#btnLang` 切 EN → 命令分组名英文；词典级断言丢弃 |
| bug-20261031-002 | tasks/confirms.test.mjs | B1–B6 搬移：草稿提示驻留+同节点唯一、输入即清空、在途清空/放行驻留、重开清空、错误态不回旧成功文案 |
| bug-20261101-001 | tasks/dispatch.test.mjs | 已由 SC-DISPATCH-10 承接，仅补来源标注 |
| bug-20261102-001 | project/project.test.mjs | 已由 SC-PROJECT-14 承接，仅补来源标注 |
| bug-20261102-002 | build/build-snapshot.test.mjs | 点子页签 → `page.reload()` → 子页签保持（写路径缺口） |
| bug-20260921-001 | requirements/requirements-create.test.mjs | 新建条目 id=`REQ-<当日>-001` 且可继续状态操作；历史 id 半段丢弃 |

## 批次 2：B 类提示词契约（9 文件 → 新建 build/build-docs-prompt.test.mjs）

按 A 类口径重写：发布页 docs 步入口触发，断言界面提示词。新前缀 `SC-BUILD-DOC-PROMPT-XX`；每用例独立 openBoard（单运行锁一例只点一次 ①）；通道=总结/翻译 promptBox textarea（两个 `details.bld-docs-prompt-box` 区分）+ 校对剪贴板 `clipboard(f)`（先例 tasks.test.mjs:55）。复用 openDocuments、审查过审循环、`#bldDocLangs` 改写；页面链路不可达分支（runId 门控、`{commit,title}` 形态）裁剪。

- 20260921-005：summary 框 REQ 仅编号行无标题/无 hash、BUG 汇总句、路径规则在
- 20260923-003：translate 框无单号/无「关联范围」节、含「自行读取」与回执链
- 20260923-004：translate「链接文本保持基准原文」+ AGENTS 示例
- 20260928-003：translate 图片「一律改写」约束 + proofread 剪贴板语种核查段（L6 git 部分随文件归 to-do）
- 20260928-007：三提示词 `版本号 1.0.0`（VERSION 带 version）+ 回退派生（无 version 字段断 `版本号 20261008-001`）
- 20260928-008：translate「一律改写」措辞、无「不存在则保持」
- 20260928-009：多语言 cn,en,ja 三提示词语言切换行约束
- 20260929-002：单语言 cn 不生成切换行、要求移除旧行
- 20260928-006：官网提示词无界面点 → API 级用例（`seedHomepageData` + GET `/api/build/publish-plan` 断 `sitePrompt` 版本号，注释注明 API 级）

## 批次 3：C 类收口/确认/发布（11 文件，git 全走现有 mini-git 能力，零扩展）

**可迁（7 文件，页面/账本断言）**：

| 源文件 | 处置 |
|---|---|
| bug-20260918-003 | confirms.test.mjs 补 1 例（gitLedger 无 confirmations.md pathspec、详情 docs 页签不列留痕、迁移删除随 doc 组 `commit --only` 补交）+ requirements-holds.test.mjs 补 1 例（decisions 留痕不进 git） |
| bug-20260918-004 | confirms.test.mjs 补 1 例口径链：settings timeoutMin 种子 → 「重新核验」→ 回包 task.timeoutMs 随之变（npm `defineUserCommand` 闸门模式） |
| bug-20260921-018 | build 侧补 1 例 B4 UI 契约：合并步 `bld-iso-note`、title 含 itemIds、非 alert、EN 往返 |
| bug-20260922-004 | confirms.test.mjs 补 1-2 例：npm 闸门挂 test 阶段 → 期间直写 confirms.json 模拟另一入口 → 放行 → 断 state/events 不回退/合并写回/换轮拒绝 |
| bug-20260928-014 | build-publish.test.mjs 补 1 例：发布确认链 gitLedger 零 checkout/push、`branch --show-current` 仍 dev |
| bug-20260929-003 | build-publish.test.mjs 补 1 例：main 项目冻结链 `mainBranch=main`（P 侧）；master-only 世界需分支改名建模，随文件归 to-do |
| bug-20260918-001 | W2 增量：confirms 用例断 `liteChildProcess.calls()` 读命令首参 `--no-optional-locks`；W1/W5/W6 随文件归 to-do |

**不可承载（5 文件，整文件 to-do + 标注待接口）**：bug-20260917-002（依赖 lite-git 失败注入：add/commit 失败回包、pathspec fatal、index.lock）、bug-20260919-001（批次回执复活为 lib 级并发语义，浏览器终止面已由 batch-lifecycle 覆盖）、bug-20260930-006（真实 git 进程计数/range 语义）、bug-20261023-001 与 bug-20261027-001（双实例真实 pid 语义）。

## 批次 4：归档与收尾

- 42 个源文件全部挪 `scripts/tests/to-do/`（文件名不变），每个文件头部加统一标识注释：
  `// 【已退役】原 scripts/tests/<名> —— 处置：<已移植至 blackbox/…#SC-… / 部分移植 / 待迁移>`
  待接口文件额外标注：`// 待迁移原因：依赖 lite-git <失败注入/分支改名建模/真实锁语义> 接口，接口提供后按 A 类口径迁 blackbox`
- `scripts/tests/run-all.mjs` SKIP_LIST 移除 `'bug-20261024-001.test.mjs'`。
- 全量 `npm test` 验证。

## 验证

- 每批次内：`node --experimental-vm-modules --test scripts/tests/blackbox/<改动文件>.test.mjs` 逐文件跑绿。
- 批次 0 helper 上提后跑 build-docs 全文件回归。
- 收尾 `npm test` 全量绿。

## 规则与边界

- 当前分支 `subcutaneous-refact` 非 dev/main，特性分支免锁例外（REQ-20261008-001）覆盖写入；全程不 git commit / 不 push / 不碰 runtime/status / 不置条目状态。
- 只改 scripts/tests/**（测试与测试基建），生产源码零改动；本轮 lite-git-script.mjs、lite-board.mjs 均不改。
- 分 4 批交付，每批跑绿再进下一批。
