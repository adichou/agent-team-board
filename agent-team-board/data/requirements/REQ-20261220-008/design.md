# 设计 — REQ-20261220-008 分支浏览界面去掉，代码删掉

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

分支浏览是构建模块的第二个页签（`scripts/web/build.js` 中 `TABS = [['versions','版本计划'],['branches','分支浏览']]`），前端渲染分支列表、提交记录（gitgraph 拓扑图 + 降级列表）、双模式搜索与同步 / 推送操作；服务端在 `scripts/server.mjs` 挂了 `/api/build/branches`、`/api/build/branch-log`、`/api/build/sync`、`/api/build/push` 四个端点，数据层在 `scripts/lib/build-git.mjs`。本单整链路退役该页签。

## 方案

（技术选型、接口设计、影响面）

纯删除，无新技术选型，不引入任何开源库（无需 licenses.md）。

**前端（scripts/web/）**

- `build.js`：`TABS` 去掉 `branches` 项；删除分支浏览整段（`renderBranchesPane`、提交树 / gitgraph 装配、`treeData`、`dualLogNames`、泳道配色、搜索与分页渲染、`remoteSyncedEmptyHint`、`renderPushConfirm`、分支相关事件绑定与 `state.branches / branchLog / logQuery / lastSync / pushConfirm` 等状态及 `actions/build.mjs` 中对应 action（分支列表拉取、日志拉取、同步、推送、upstream 判定））；子页签快照恢复处对未知 `branches` 值回落 `versions`（与旧快照步骤键归一同一口径）。
- `index.html`：删除 gitgraph script 标签与 vendor 注释（REQ-20260921-002 段）。
- 删除 `gitgraph.umd.min.js` 文件。
- `style.css`：删除提交树 / 降级列表 / 搜索 radio / 同步提示等分支浏览专属样式（REQ-20260921-002、REQ-20260914-002 标注段）。
- `i18n.js`：删除分支浏览专属文案键（页签名、分支列表、提交详情、搜索计数 / 空态 / 双模式、合并标签、同步与推送提示等），中英文（静态与 EN_DYNAMIC）同步删除；跑 i18n 相关测试。

**服务端（scripts/server.mjs）**

- 删除 4 个端点的路由分支及头部路由注释（1342–1343 段）。
- `/api/build/state` 与发布总览仍调用 `i_listBranches` 取 `isRepo / currentBranch / mainBranch / remotes`，该函数保留。

**数据层（scripts/lib/build-git.mjs）**

- 删除仅被分支浏览端点使用的导出：`i_branchLog`、`i_branchSearchLog`、`i_syncRemote`、`i_pushBranch`；及其专属私有函数（`f_parseLogLine`、`f_readCommitTags`、`f_fetchRemote`、`f_remoteNames`、`f_upstreamOf` 等）。
- `i_listBranches` 保留（state / 发布总览在用）；`f_assertRefName`、`i_isGitRepo` 等若仍被保留路径使用则保留——删后以 `npm run lint`（`no-unused-exports` / `no-unused-file-private-codes`）核残留，不以改名或虚假引用掩盖。

**历史记录不回改**：REQ-20260921-002 等历史条目目录下的 licenses.md / 文档是当时事实留痕，保持原样；本单以本条目文档记录退役事实。

## 影响面（受影响用例）

| 用例 | 文件 | 处置 |
| --- | --- | --- |
| SC-BUILD-LOG-01～05 | scripts/tests/ui/build/build-log.test.mjs | 整文件删除（全部验证分支浏览提交记录 / 提交树 / 同步） |
| SC-BUILD-BRH-01 | scripts/tests/ui/build/build-branch-hint.test.mjs | 整文件删除（分支列表展示） |
| SC-BUILD-API-01 | scripts/tests/ui/build/build-service-contract.test.mjs | 删除该用例（分支日志服务契约）；SC-BUILD-API-02（静态 build.js）、SC-BUILD-STORE-06（版本删除）保留 |
| SC-PROJECT-12 | scripts/tests/ui/project/project.test.mjs | 修订：branches 旧快照改为断言回落版本计划页签（SPEC-05） |

发布流程、版本计划、设置 Git 工作流的既有用例不受影响（保留范围回归由它们守护）。

## 风险与边界

- **误删共享能力**：`i_listBranches`、发布推送 `i_pushMainBranch`、`/api/git/branch-state`、`/api/git/init-dev` 名字相近但属保留范围，删除时逐个核对调用点（spec 以端点 / 页签为界，不以函数名为界）。
- **旧快照兼容**：存量 sessionStorage 快照带 `branches` 值，必须回落而不是报错（SPEC-05 有红灯用例）。
- **i18n 中英同步**：删键必须两侧同步，否则 i18n 测试红。
- **静态资源 404 口径**：沿用服务端静态资源未命中既有行为，不新增专属错误页。

## 实施记录（2026-12-21，开发阶段）

按方案逐文件落地，全部为删除或回落逻辑，无新增能力：

- **scripts/web/build.js**：`TABS` 只剩「版本计划」；删除提交树整段（泳道配色 / treeData / gitgraph 装配 / 降级列表 / 分页条 / markMatch）、`renderBranchesPane`、`renderPushConfirm`、`remoteSyncedEmptyHint`、`readPushRemote`、`selectLogRow` 及分支浏览事件绑定与 `mountTree` 调用；非 git 仓库空态文案去掉「分支浏览与同步」措辞。
- **scripts/web/actions/build.mjs**：删除分支浏览状态字段与全部 action（loadBranches / loadLog / selectBranch / 搜索 / 分页 / selectLogRow / branchHasUpstream / openPushConfirm / doSync / doPush）；`TABS` 缺省收敛为 `[['versions']]`；快照恢复遇 `branches` 页签值按「不在 TABS 内」口径不赋值，天然回落 `versions`（SPEC-05）；`snapshot` 不再记 `logBranch`。
- **scripts/web/index.html**：删除 `/gitgraph.umd.min.js` script 与 vendor 注释，更新构建模块加载注释。
- **scripts/web/gitgraph.umd.min.js**：整文件删除（vendored @gitgraph/js 1.4.0）。
- **scripts/web/style.css**：删除浅 / 深两套 `--git-lg0..5` 轨道调色板与「分支浏览」整段样式（分支列表 / 提交记录 / 分页 / 搜索 / 提交树 / 命中高亮 / 推送提示等）。
- **scripts/web/i18n.js**：删除分支浏览 / 提交树 / 搜索 / 同步 / 推送专属词条（静态 EN 27 条 + EN_DYNAMIC 10 条），中英同步。
- **scripts/server.mjs**：移除 4 个端点路由（`/api/build/branches`、`/api/build/branch-log`、`/api/build/sync`、`/api/build/push`）与路由注释；`/api/build/state` 与发布总览仍调 `i_listBranches`。
- **scripts/lib/build-git.mjs**：删除 `i_branchLog`、`i_branchSearchLog`、`i_syncRemote`、`i_pushBranch` 及专属私有函数（`f_assertRefName`、`f_parseLogLine`、`f_readCommitTags`、`f_fetchRemote`、`f_upstreamOf`）；保留 `i_listBranches`、`f_remoteNames`（state / 发布总览 / 主分支推送在用）。实施中曾误删 `f_remoteNames`，lint（no-undef）与关联用例失败即时暴露后已恢复。
- 历史条目文档（REQ-20260913-001 / REQ-20260921-002 等）不回改，本单文档留痕退役事实。
