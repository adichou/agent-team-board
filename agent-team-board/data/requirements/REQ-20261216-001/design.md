# 设计 — REQ-20261216-001 允许 Agent 在 AI 开发过程中修改和提交根目录下的产品文档

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

REQ-20261215-004 把产品文档的维护挪进 AI 开发阶段，但仓库现行三层限制（修改豁免名单不含
DESIGN/LICENSE/语言变体、独立工作区内根文档提交无放行通道、收口只认登记标记）让这类文档改动
改不了、提交不了、收口带不进 dev。规格与用例见 README 与 test-cases.md（v2 红灯用例 7 例）。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为守卫与收口的纯行为调整，无引入第三方库需求——
判定逻辑是对既有名单/通道判定的形态扩展，无可复用的开源库承担「本项目自定义守卫合同」，
故自研（原因：无合适库）。未使用开源库，不创建 licenses.md。

改动集中在两处，均是对既有判定函数的最小扩展：

1. **`scripts/state-guard.mjs`（修改放行 + 提交通道）**
   - 新增产品文档名单形态 `PRODUCT_ROOT_DOC_RE`：七类标准键
     （README/GUIDE/FEATURES/CHANGELOG/AGENTS/DESIGN/LICENSE）+ 语言变体
     `<KEY>_<lang>.md`（下划线 + 2–3 字母语言码，点号命名不算）。`f_isExemptRootDocName`
     并入该形态（GUIDE 形态是其既有子集，判定合一）——主仓无锁写（`f_pluginSourceHitAbsOf`）、
     工作区无锁写（`f_worktreeSourceHit`）、主仓提交通道②（`f_isPluginRootExemptDoc`）三处
     入口自动跟随扩容（SPEC-01 / SPEC-02 / SPEC-03 主仓面）。
   - 引用图片名单跟随：`f_referencedImageRelSet` 扫描范围在静态豁免名单之外，再扫插件根
     第一层形态命中的产品文档（语言变体按实际存在的文件扫描）；`f_localImageRefRel` 增加
     基准根参数，供工作区侧复用（BUG-20260927-001 既有机制随名单自动生效）。
   - 工作区提交新通道（SPEC-03）：`f_pathspecIsWorktreeProductDoc`（pathspec 归一后须为该
     工作区第一层产品文档或其引用图片，magic/glob 沿用同一静态预检）+
     `f_worktreeCommitLockIssue`（须持该工作区所属条目的未过期认领锁，工作区无法归属条目
     时保守拦截）+ `f_worktreeReferencedImageRelSetOf`（工作区文档引用图片集合，按工作区根
     缓存）。bash 模式提交通道判定在通道①②之外新增通道③：命令工作目录落在条目工作区
     （`f_worktreeHitOf(base)`）且主题合规、pathspec 全为工作区第一层产品文档/引用图片、
     该条目认领锁在效、无 -a/--amend/-F 等形态（parseCommitArgs 既有拦截）四条件同时满足
     放行；锁不在效时拦截原因点名需该条目认领锁（SPEC-06）。
   - `COMMIT_SCOPE_HINT` 同步更新为五通道口径（含工作区通道与认领锁要求），不含完整单号
     （BUG-20261212-009 口径保持）。
2. **`scripts/lib/worktree.mjs`（收口归组，SPEC-04 / SPEC-05）**
   - 新增 `f_isProductRootDocName`（与守卫同一份形态）与 `f_committedRootDocsOf`：
     判定「工作分支上已提交」的根文档路径。关键点是区分两类「已提交」——上报时
     `i_report` 会先把工作区未提交改动收编为「chore: 上报前保存现场」提交，这些路径到合回
     时也在分支上，但不属于 Agent 的合规提交；因此只有出现在**非现场保存提交**（按提交
     主题精确匹配 `chore: 上报前保存现场 <单号>` 排除）里的根文档才算「已提交」。
   - `f_groupChangedPaths` 增加第 5 参 `committedRootDocs`：根第一层文档在「登记标记」之外，
     新增一条 doc 组路径——产品文档且已提交 → 随收口 doc 组进 dev（提交即视同已登记）；
     未提交的照旧按登记标记决定；非产品文档照旧带回（REQ-20261213-003 / REQ-20260923-002
     既有行为不变）。同步与异步孪生（f_mergeBack / f_mergeBackAsync）两处调用点同改。

## 风险与边界

- 点号命名变体与清单外根文档（如 NOTES.md）不匹配产品文档形态，照旧按受保护源码处理
  （SPEC-07，SC-01/SC-05 边界段覆盖）。
- 工作区提交通道按 git --only 语义放行，pathspec 限定提交无源码夹带面；子目录路径与逃逸
  工作区（../ 前缀）的 pathspec 不放行。
- 只在场景保存提交里出现的根文档改动，合回时照旧按登记标记决定，不会因「提交即视同已登记」
  被误收进 dev（SC-07 覆盖）。

## 实施记录（2026-12-16，AI 开发轮 dev-29）

- 验证：`npm run lint` 通过（0 错误 0 警告）；本单用例 7 跑 **6 绿 1 红**——SC-01/SC-03/
  SC-04/SC-05/SC-06/SC-07 全部通过；分析确认受影响的既有用例全部复跑通过
  （hooks 20 + worktree-guard 等，合计 103 例 0 失败）。
- **SC-02 红灯为用例自身缺陷，不是实现问题**：SC-02（`testWorktreeWriteExpansion`）在
  test-cases.md 的登记说明写明「放行后由用例施加写入并直读文件核对」，但用例体只对
  GUIDE_zh.md 施加了写入，DESIGN.md 的 Edit 效果从未施加（对比 SC-01 有对应的
  `fs.writeFileSync(design, …replace(…))` 行）。守卫是 PreToolUse 裁决器、只判不写，
  该末行断言（DESIGN.md 含「本单更新的设计说明。」）无任何实现可满足。已按流程
  `run receipt --result returned` 交回分析修订用例；工作区停放保留现场，本单实现改动
  （state-guard.mjs + worktree.mjs）原样保留，用例修订后可直接复用。
- SC-07 首跑暴露的判别问题与修正：最初实现把「最终差异里有、合回时快照里没有」一律当作
  「已提交」，但上报时系统现场收编提交（chore: 上报前保存现场）也会把未提交改动带上分支，
  导致 SC-07 中未提交未登记的 GUIDE.md 被误进 doc 组。修正为按提交主题排除现场收编提交后
  再判「已提交」（见 f_committedRootDocsOf），修正后 SC-06/SC-07 及
  root-doc-closeout-req-20261213-003 全部通过。

## 实施记录（2026-12-16，AI 开发轮 dev-32，复工复跑收口）

- 本轮为交回分析修订用例后的复工轮：实现改动（state-guard.mjs + worktree.mjs）沿用 dev-29
  停放在工作区的现场，未再改动；分析轮修订后的 SC-02 用例体（放行后对 GUIDE_zh.md 与
  DESIGN.md 都施加写入并直读核对）以工作区未提交改动形式在场，随本轮收口一并合回。
- 验证：`npm run lint` 通过（0 错误 0 警告）；本单用例 7 跑 **7 绿**（SC-02 修订后可满足）；
  分析确认受影响的既有用例复跑 6 个文件合计 **99 例 0 失败**（hooks、worktree-guard、
  commit-guard-hint、root-doc-closeout-req-20261213-003、worktree-lifecycle、
  worktree-deps-link）。无新增用例（用例修订属交回分析轮，test-cases.md 登记与引用块逐字未变）。
