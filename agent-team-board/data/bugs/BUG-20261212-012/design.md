# 设计 — BUG-20261212-012 合回盘点按提交历史列出路径：中间加过又移除的软链接仍被卡，报「不是可安全回带的常规文件」

> 由 Agent 在 /dev 开发前补充，人可随时批注。2026-12-13 AI 分析（run-20261213-014955-80c1）补全根因、方案与风险。

## 引入来源（源单）

- 引入来源：BUG-20261203-006（修复「合回整理提交时漏掉业务组」时，改动路径的来源改为按提交历史逐个列出）

依据：在 ATB 仓库执行 `git log -S'f_branchChangePathsOf' -- scripts/lib`，最早出现于 2026-12-03 至 12-04 的三个提交（`2ec578db`、`a611646b`、`6cb80904`），都属于 BUG-20261203-006。

## 根因分析（已核实）

全部位于 `scripts/lib/worktree.mjs`（本工作区行号为领取时版本）：

- `f_verificationInput`（857 行）对 `f_changedPathsOf(工作区, dev)` 返回的每个路径调用 `f_cleanupFileHash` 取内容指纹，用于合回前验证的输入前后比对（1499/1501、1726/1728 两处，同步版与异步孪生各一对）。
- `f_changedPathsOf`（617 行）= 当前未提交路径（`f_porcelainPathsOf`，git status，忽略项不出现）∪ `f_branchChangePathsOf`（624 行，`git log --format=%H --name-only --no-renames <base>..HEAD`，**把每个提交碰过的路径都收进来，不比较最终差异**）。
- `f_cleanupFileHash`（780 行）用 `fs.lstatSync(file).isFile()` 判定，软链接和目录抛 `不是可安全回带的常规文件：<路径>`；ENOENT 视为缺失（返回 null）。
- 面板侧 `scripts/web/actions/confirms.mjs` 的 `f_classifySuspendReason`（128 行）对失败原因做归类，没有「不是可安全回带的常规文件」的规则，命中兜底分支显示「原因未知（未匹配已知失败归类）」。

四者叠加：一个最终已不在差异里的软链接，只要还留在磁盘上，就会让合回失败，且面板归不出原因。

实测佐证（真实 git 仓库，2026-12-13）：构造「提交软链接 → `git rm --cached` 移除并加入 .gitignore」的分支后，`git diff --name-only dev HEAD` 为空、`git status --porcelain -uall` 为空、`git log --name-only --no-renames dev..HEAD` 仍列出该软链接、磁盘上 `lstat().isFile()` 为 false——与上述代码链完全对应。

## 方案

核心口径：**合回盘点（验证输入名单 + 整理提交计划）都改为「最终差异 + 未提交改动」**，不再按提交历史逐个列出。

1. 验证输入名单（EXPECT-01/02）：`f_changedPathsOf` 的「历史路径」半边改为工作分支 HEAD 相对目标分支的**最终差异**——`git diff --name-only --no-renames <targetTip> HEAD`（`--no-renames` 沿用 BUG-20261202-006 口径：改名一律列旧 + 新两个路径），再并上 `f_porcelainPathsOf` 的未提交路径。草稿提交（书签停放现场）的内容变化都体现在最终差异里，不会漏；「加过又移除」的路径最终差异为空，自然剔除。
2. 整理提交计划（EXPECT-03）：`f_reportedChangeSet`（639 行）同样把 `f_branchChangePathsOf` 换成最终差异。只修第 1 处不够——整理提交按计划路径逐个 `git add`，真实 git 对已忽略且不在差异里的路径（如磁盘上的 node_modules 软链接）显式点名 add 会报「The following paths are ignored …」退出非零，整块 add 与逐路径兜底（`f_pathspecMatchable` / `fs.existsSync` 均判「存在」）都会重试同样命令再失败，合回改以「整理提交时 Git 写入失败」继续卡住（已在真实 git 仓库实测复现）。最终差异为空的路径没有任何可提交内容，从计划剔除不丢东西。
3. 失败归类（EXPECT-04）：`f_classifySuspendReason` 新增规则，正则识别 `不是可安全回带的常规文件：<路径>`（历史截断容错沿用现有写法），返回新类别 `non-regular-file`：结论点名路径（超长保留末段）、指引说明「人工移除该软链接/目录，或改为普通文件并提交后重新核验；直接重试无效」。`scripts/web/style.css` 把 `.confirm-classify.k-non-regular-file` 加入现行 k-permission / k-stale-lock 的红色警示规则组（重试无效、需处置，与可重试的琥珀条区分）；文案按 BUG-20260912-001 登记 i18n（静态词条 + 路径插值的 EN_DYNAMIC）。合回失败原因本身已含路径（`f_cleanupFileHash` 抛错文案），无需改 worktree.mjs 的报错。
4. 语义边界（不可放宽）：`f_cleanupFileHash` 对非常规文件的抛错保留——名单里真有软链接/目录时合回仍失败，由第 3 条负责把话说清；ENOENT 缺失计入比较的现行口径不变。

调用方核查（design 阶段遗留问题已闭环）：`f_branchChangePathsOf` 全仓库仅两处调用——`f_changedPathsOf`（第 1 条）与 `f_reportedChangeSet`（第 2 条），均在 worktree.mjs 内、均为本单口径调整对象；`f_keptItemDocCommits` 独立解析提交、不受影响；无第三处「历史名单」依赖（漏提交检测由整理提交后的兜底闸 `f_porcelainPathsOf` 承担，口径不变）。

**开源选型（REQ-20260909-015）**：本单为既有自研流程的口径修正，不引入新依赖，不创建 licenses.md。

## 风险与边界

- **litenvi 环境缺口（GAP）**：`litenvi-node` 1.2.0 的虚拟 git 对 `diff --name-only` **恒返回空输出**（`lite-cmd-git.mjs` 的 `f_cmdDiff`：含 `--name-only` 一律 `f_ok('')`），且两提交形态 `git diff A B` 的 rev 解析取第一个非 flag 参数（丢第二个提交）。因此在本项目 lite 测试环境里，修复后的名单实际退化为「仅未提交改动」，用例能证明「污染分支恢复合回」（红灯可复现、修复后转绿），**证明不了「最终差异」这半边的语义**（例如「草稿提交成果仍进 dev」依赖差异路径正确）；`git rm --cached` 也不被虚拟 git 支持（实测 `unsupported rm option: --cached`），用例改用「`git rm` 后重建软链接」等效装配。建议向 litenvi-node 上游提需求：虚拟 git 支持两提交形态的 `diff --name-only --no-renames` 与 `rm --cached`；上游可用后应重新 refine 本单补强用例。
- **异步孪生同步维护**：合回前验证在 `f_mergeBack` 与 `f_mergeBackAsync` 各有一份（BUG-20261210-001 的既定两体维护约定），改 `f_changedPathsOf` / `f_reportedChangeSet` 是共享函数，天然两体一致；若实现时改到孪生体内的行内逻辑，必须两边同步。
- **失败归类仅在面板**：工作区记录与 CLI 输出里的失败原因维持原文（已含路径）；归类是确认面板展示层的翻译，两处口径不要互相改写。
- 修复后「验证期间变化检出」的覆盖面随名单变小而变窄（不再含最终差异之外的路径）——这正是本单口径：盘点只关心会落 dev 的内容；现行「验证期间条目工作区持续变化」停止合回的判定不变。

## 返工记录（交回分析定稿，2026-12-13，run-20261213-042940-673b）

### 交回原因（开发轮 run-20261213-990，证据见 runtime/dispatch/runs/run-20261213-990/sc01-litenvi-gap-evidence.md）

设计修复（「最终差异 + 未提交改动」盘点 + non-regular-file 面板归类）已在停放工作区完整实现：SC-02 转绿、lint 通过；SC-01 红灯从预期 2 移到预期 3（dev 不前进）。归因不是实现缺陷，而是验证环境能力缺口叠加：① litenvi-node 1.2.0 虚拟 Git 的两提交形态 `diff --name-only` 恒返空，修复后的提交计划在 lite 下退化为「仅未提交改动」；② 上报流程的现场收编（`i_saveWorktreeScene`）在上报阶段已把未提交的 fix.js 提进现场提交，于是草稿提交、现场提交、污染提交的全部内容（draft.js、fix.js、.gitignore）都成为兜底闸眼中的「计划外未提交遗留」，合回必停——EXPECT-02 明确兜底闸不放松，任何符合设计的实现都无法让原口径的 SC-01 在当前 lite 环境转绿。

### 定稿决策与理由（三选一，选方案 1「修订 SC-01 至 lite 可验证口径」）

- 选修订不选挂起：SC-01 的断言可以干净拆成两半——lite 可验证半边（EXPECT-01 全部验收：污染分支恢复合回、dev 前进、工作区清理、全程无该报错；EXPECT-02 的「未提交改动照常进 dev」半边；EXPECT-03 的「最终差异之外不进提交计划」半边）与依赖真实 Git 语义的半边（草稿/现场成果随最终差异进 dev），拆分后用例在工作区全绿，不需要人工决策，也就无需 hold。
- 不放宽的边界（核对过）：业务源码本轮零改动（`scripts/lib/worktree.mjs` 等保持开发轮修复原样）；「最终差异 + 未提交改动」盘点口径不变；兜底闸语义不变（修订后场景里兜底闸无事可查，不构成放松）；EXPECT-02 草稿半边仍写进验收语义，只是明示「lite 不可验证」并给出真实 Git 人工验证步骤，上游可用后重新 refine 补强。
- 判别力复核（防止修订弱化用例）：把修订版用例原样放到修复前代码上执行（`git archive 43d6af13^` 展开到临时目录 + 复用 node_modules，验后已清理），仍红灯于预期 2、报「合回失败：不是可安全回带的常规文件：…/BUG-20261212-012/node_modules」——修订版对原始缺陷的检出能力与登记版一致。

### 修订前后差异（SC-01，文件与方法名不变，test-cases.md 引用块沿用）

- 输入侧：原「污染分支 + 草稿提交 src/draft.js + 未提交 src/fix.js」改为「净零污染分支 + 上报自身生成的未提交 test-report.md」。净零装配的原因是复核中发现第二个环境限制：虚拟 Git 的 `git add` 不能暂存被忽略路径（`-f` 也不豁免），忽略规则若在污染提交里才加，规则改动本身会在 lite 下成为计划外遗留触发兜底闸；故把 node_modules/ 忽略规则放到 dev 基线，污染按「暂撤忽略规则 → 提交软链接 → 移除并恢复忽略规则」三笔提交装配，终态与真实事故一致（历史含软链接、最终差异净零、磁盘链接被忽略）。前置断言新增「`git show HEAD:.gitignore` 与 dev 原文一致」证明净零。
- 断言侧：删去 fix.js/draft.js 进 dev 的两条断言（依赖真实 Git 两提交形态 `diff --name-only`，lite 恒空下不可能满足，保留即永远红灯）；新增「未提交 test-report.md 进 dev 提交」（EXPECT-02 未提交半边）与净零前置断言；保留上报完成、无报错、dev 前进、工作区删除、node_modules 不进提交与 dev 树等全部原有 lite 可验证断言。
- 结果：修复后 SC-01 绿（退出码 0）；SC-02 重跑绿；`npm run lint` 0 错 0 警。

### 遗留（上游能力建议，不在本项目补造）

向 litenvi-node 上游（REQ-20261212-001 方向）提需求，验收场景至少含：① 两提交形态 `git diff --name-only --no-renames <base> HEAD` 返回真实差异路径；② `git rm --cached`；③ 被忽略路径的强制暂存（`git add -f`）。上游可用后应重新 refine 本单：按 test-cases.md 统计节的明示口径补强 SC-01（恢复草稿/现场成果进 dev 的断言）并复跑人工验证步骤所述的真实 Git 场景。

### 续跑核验（2026-12-13）

人工已提供上游跟踪号 litenvi-node BUG-20261213-001。工作区实际链接到本地 litenvi-node 1.2.0。用该包的真实 Git 对照用例验证两提交净差异，结果为 1 条通过。内存 Git 与真实 Git 均返回 `src/fix.js`，并排除临时路径、暂存改动和工作区改动。执行命令为 `node --test --test-name-pattern='两提交净差异排除' node_modules/litenvi-node/scripts/tests/export/native-reference.test.mjs`。

人工第二轮确认 dev 使用本地链接，本轮直接用该环境。SC-01 恢复校验净差异包含草稿文件、现场内容进 dev、历史软链接不进分组提交。
