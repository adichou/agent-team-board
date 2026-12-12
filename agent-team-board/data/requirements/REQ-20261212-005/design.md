# 设计 — REQ-20261212-005 发布流程改为 main 全量测试通过后再写回并提交版本号

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布带 `package.json` 的项目时，看板在确认发布后**第一步**就把 `package.json`、`package-lock.json` 的版本号改成发行号并打包，之后才跑 main 全量测试。2.0.1（BLD-20261211-001）的 main 全量测试失败，留下两个没提交的版本文件，挡住了 REQ-20261211-011 合回 dev，也留下了「Git 里是旧版本号、npm 上是新版本号」的不一致。需求与规格见 [README.md](./README.md)。

## 方案

### 现状（代码事实）

- 动作清单定义在 `scripts/lib/build-publish.mjs`：`f_STEP_KEYS = ['main-test', 'push-main', 'push-dev', 'released', 'npm']`，每行一个 `data-rel-step`，前端 `scripts/web/build.js` 的 `renderRelSteps` 只按运行记录里的 `steps` 渲染。
- 写回与打包不在清单里：`i_start` 在循环之前直接调用 `f_writeBackVersions` 与 `f_packToRunDir`（「回写与打包在动作清单开始前完成，只做一次」）。
- 合回冲突检查在 `scripts/lib/worktree.mjs`：合回前读看板目录 `git status --porcelain`，本次要合回的路径里有未提交改动就失败——写回留下的 `package.json` 正好命中。

### 改动点

1. **动作清单扩为七步**：`f_STEP_KEYS` 在 `main-test` 之后插入 `writeback`（写回版本号并提交）与 `pack`（打包）；标签与跳过文案在 `f_STEP_LABELS` 补充，`i_plan` 里给确认窗的计划文字（`steps.unshift(...)`）改成新顺序。`i_start` 把原来循环前的写回、打包两段挪进循环的这两个分支；重试规则不变——已成功 / 已跳过的步骤直接越过。
2. **写回并提交（dev）**：写回沿用 `f_writeBackVersions`（规则不变）。写回后用 `git-flow.mjs` 的 `i_commitPaths(root, ['package.json', 'package-lock.json'], subject)` 提交——它只提交指定路径（`git commit --only`），不会卷入看板目录里其他未提交改动。版本已一致（两个文件相对 HEAD 没有差异）时不提交。没有 `package.json` 的项目这一步按跳过处理。
3. **版本号进 main（方案 A）**：main 不是看板目录的检出分支，且 main 的历史由版本计划逐条重放形成（`build-git.mjs` 的 `i_mergeIsolatedIntoMain`），所以不能把 dev 的提交合并进 main。建议在 main 的临时工作树里把这一个提交重放上去（或直接在 main 工作树里改版本号并提交），提交主题与 dev 上保持一致，完成后清理工作树，全程不切换看板目录的分支。幂等：main 上的两个版本文件已经是发行号时跳过。这一步算在「写回版本号并提交」之内，成功后才轮到打包与推送 main。
4. **打包**：`f_packToRunDir` 原样移到 `pack` 分支；产物仍在时不重复打包（沿用现有重试口径）。
5. **失败口径**：写回、提交、进 main 任一环节出错，按现有的 `kind: 'writeback'` 把运行置为失败，并给 `writeback` 这一步写上失败原因；不打包、不推送。写一半失败时两个文件恢复原文（现有逻辑）。
6. **界面与文案**：`renderRelSteps` 不用改结构（按 `steps` 渲染）；`scripts/web/i18n.js` 补「写回版本号并提交」「打包」两个标签与跳过、说明文案的英文，并改发布说明里「依次执行 main 全量测试、推送 main 与 dev…」那一句的顺序；同步跑 i18n 相关测试。
7. **文档**：AGENTS.md、GUIDE.md 等根第一层发布文档里对发布动作顺序的描述（如「main 全量测试 → 推送 main 与 dev → 版本计划置为已发布 → 发布到 npm；有 package.json 的项目先写回并打包」）随实现同步，由人工按发布文档流程处理。

**开源选型（REQ-20260909-015）**：自研，不引入开源库。原因：改动只是调整现有模块内的执行顺序并复用仓库已有的 Git 提交函数（`i_commitPaths`）与隔离工作树做法，没有需要第三方库承担的新能力，不涉及 `package.json` / 锁文件变更，不创建 licenses.md。

### 提交主题

沿用仓库「类型: 描述 单号」规范，建议写成 `chore: 写回版本号 <发行号> <版本计划编号>`（例：`chore: 写回版本号 2.0.1 BLD-20261211-001`）。规格只约束「带发行号与版本计划编号、只含两个版本文件」，措辞开发可调整。

## 风险与边界

- **main 多一个未经本次全量测试的提交**：它只改两个文件里的版本号（方案 A 已接受的代价）。
- **重试时的预检**：预检的「挑选条目」只核对条目提交是否在 main 历史里，main 上多一个版本号提交不影响预检通过；「输入指纹」会随 main / dev 的提交变化而变化，重试本来就要重新检查并确认，行为不变。开发时请用 SC-08 核对。
- **版本号进 main 时冲突**（main 上的 `package.json` 与 dev 差异很大时可能发生）：按写回并提交失败处理，由人工处理后重试；是否需要更细的处理待确认。
- **已经挂着的 2.0.1 未提交改动**：本单不自动处理，需人工保留并提交或还原一次。
- **存量运行记录**：旧运行的 `steps` 里没有 `writeback` / `pack` 两行，读取时按「没有这一步」处理，不补造历史；界面只渲染记录里有的行。
