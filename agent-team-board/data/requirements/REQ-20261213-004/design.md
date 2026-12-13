# 设计 — REQ-20261213-004 发布自动检查：确认变更后的依赖版本在 npm 上存在，不存在时点名提示

> 由 Agent 在 /dev 开发前补充，人可随时批注。本节为分析轮交接的实现要点（接线位置与边界），
> 供开发直接接手；最终以 README 已确认规格为准。

## 背景

依赖版本写错或 npm 上没有该版本，现在要到发布前的 main 全量测试（安装依赖）才暴露；项目没配
`test` 脚本时甚至一路发布出去。README 已按四条现状核实并逐项确认口径。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：不引入新的开源依赖——复用本机 npm 命令行做存在性查询、
litenvi-node 既有门面（lite-fs / lite-child_process）做环境边界，无库新增，不创建 licenses.md。

**接线点（生产代码两处）**：

1. **合并侧（基线落账，SPEC-01）**：`scripts/lib/build-git.mjs` 的 `i_mergeIsolatedIntoMain`
   开头已计算「合并前 main 头」（`mainHeadBefore`，小写）。服务端合并接口（`scripts/server.mjs`
   挑选合并路由，`i_mergeIsolatedIntoMain` 调用点附近）在**第一次合并开始时**把它写入版本记录
   `merge.baselineMainSha`（字段已存在则不覆盖——重试与 merged 版本补入条目的增量合并都不得
   覆盖）。落账建议经 `scripts/lib/build-store.mjs` 新增小型保存函数（`i_readVersion` /
   `f_writeVersion` 同层），避免 server 直改版本对象。
2. **发布检查侧（新检查项，SPEC-01 ~ 06）**：`scripts/lib/build-publish.mjs` 的 `i_precheck`，
   在既有「main 本地依赖」检查块之后并列插入一个检查项，名称「依赖版本是否存在」，行结构与
   现有 `checks.push({ label, ok, detail })` 一致：
   - 基线读取：`i_readVersion(dataDir, run.bldId)` 取 `merge.baselineMainSha`；读不到版本记录
     或没有该字段时按「无基线」口径（确认 main 全部依赖 + 明细说明）。
   - 清单读取：main 现清单复用 `f_mainManifestOf(root)`；基线清单用同一形态按基线提交号
     `git show <sha>:package.json` 读取（读不到按无基线口径）。
   - 差集与形态判定建议落纯函数（参照 `scripts/lib/build-local-deps.mjs` 的纯函数 + 共用文案
     结构，便于真实 Git 与 lite Git 两态同口径）：新增 / 版本变化才查；被移除不查；`file:` /
     `link:` 交给既有检查项；只查精确版本（SemVer 2.0.0，可带预发布号）与 `^` / `~` 范围，
     其余列入「未校验」。
   - 查询执行：经 lite-child_process 的异步 execFile 门面（与 `f_npmExec` 同模式），命令
     `npm view <包名>@<版本声明> version`，cwd = 项目根，不带 `--registry`，每次查询超时
     默认 30000ms。退出 0 = 存在；非 0 且报错含 E404 / NOT_FOUND = 版本不存在（SPEC-04 文案）；
     其余失败 / 超时 = 无法确认（SPEC-05 文案）。文案（含处理指引三要点与镜像提示）放纯函数，
     中文文案随检查明细返回；界面弹窗渲染沿用 `checksHtml`，无前端结构改动，`#bldRelBack`
     「返回」与既有未通过弹窗一致。

**影响面**：`i_precheck` 只增一个检查项，既有检查项与发布计划内容不变；合并只多落一个只读
字段；不触碰 `package.json`、锁文件与任何引用（检查只读）。

## 实施记录（开发轮 run-20261213-1010，2026-12-13）

按上述方案实现完毕，生产代码三处 + 纯函数模块一个 + i18n 词条一组：

1. **合并侧落账**：`scripts/lib/build-store.mjs` 新增 `i_saveMergeBaseline(dataDir, id, sha)`——
   版本记录 `merge.baselineMainSha` 只在为空且提交号为 40 位十六进制时写入，已有基线原样返回
   （不覆盖）；`scripts/server.mjs` 合并路由（`/api/build/version/merge`）在 `i_beginMerge`
   之后、`i_mergeIsolatedIntoMain` 之前，经 `git rev-parse --verify refs/heads/<主分支>` 读
   合并前 main 头落账（主分支名 `i_resolveMainBranch(root) || 'main'`，与合并执行器同源），
   落账失败仅 console.warn 不阻塞合并。
2. **发布检查侧**：新模块 `scripts/lib/build-dep-versions.mjs`（纯函数：`i_changedDeps` 差集——
   基线传空对象即「无基线回退全部依赖」；`i_specKind` 形态三分类 queryable / local / unchecked；
   `i_depPassMessage` / `i_depMissingMessage` / `i_depUnverifiableMessage` 三种明细文案）；
   `scripts/lib/build-publish.mjs` 新增 `f_manifestAt`（`git show <sha>:package.json`，读不到
   或解析失败一律按无基线回退）、`f_npmView`（`exec('npm', ['view', '<名>@<声明>', 'version']`,
   cwd = 项目根、不带 --registry、timeout 30000ms）与 `f_checkDepVersions`（编排：无清单 →
   通过并标注；读基线 → 差集 → 分类 → 并行查询 → E404/NOT_FOUND 按 SPEC-04 抛错、其余失败按
   SPEC-05 抛错、通过返回明细）；`i_precheck` 在「main 本地依赖」块之后并列插入检查行
   「依赖版本是否存在」（结构与其他检查行一致）。
3. **i18n**：`scripts/web/i18n.js` 新增 EN 静态 4 条（检查项名称与无插值明细）与 EN_DYNAMIC
   8 条（计数 / 未校验清单 / 找不到点名与指引 / 无法确认，含「无基线说明；主体」的全部组合
   形态——明细是单个文本节点，全文匹配才替换）。

**验证结果**：`npm run lint` 全仓库通过（0 错误 0 警告）；`dep-baseline-req-20261213-004` 2 例
全绿；`dep-versions-req-20261213-004` 9 例中 7 绿 2 红——SC-05
（`testMissingBaselineChecksAllMainDepsWithNote`）与 SC-08（`testUnchangedDepsPassWithoutQuerying`）
**失败在夹具装配而非业务断言**：两例场景是「基线清单与 main 清单完全相同」，夹具 setup 的
`if (mainManifest)` 分支无条件把同一份清单再 `git add + commit` 一次作为「条目提交」，内容无
差异时内存 Git commit 返回非 0（`条目提交应实际创建 1 !== 0`），页面操作根本没开始，与本单
实现无关（失败点在 `i_openBoard` 的 setup 回调，早于任何页面交互）。开发按铁律不自行改用例，
已交回分析修订夹具（修法：mainManifest 与基线相同时跳过写入与提交、mainSha 保持基线头，版本
记录关联提交指向基线头即可）。其余 7 例业务断言全部通过，实现可按现状继续验证。

## 风险与边界

- 私有源 / 镜像上有而公网 npm 上没有的版本不在本单范围；配置镜像源时刚发布的版本可能因镜像
  延迟被报找不到，按 SPEC-04 提示稍后重新检查（README 边界已确认）。
- `package.json` 的 `overrides` 替换规则不参与判断。
- 合并这一步仍然不访问 npm：断网只影响发布检查，可反复「重新检查」（已确认口径）。
- 测试侧：两份红灯用例文件（`scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs`、
  `dep-versions-req-20261213-004.test.mjs`）的 npm 查询经 lite-cmd-node 命令集 `t_onRun` 打桩，
  不触网；实现后跑 `npm run lint` 加这两个文件即可，无需全量。
