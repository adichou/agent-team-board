# 设计 — BUG-20261222-019 source-fixture 夹具的临时源码根在条目工作区布局报 ERR_MODULE_NOT_FOUND（litenvi-node）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261125-005（条目独立工作区，`atb list` 核验真实存在。工作区布局下依赖由存放根 `node_modules` 链接提供；本缺陷在该布局的隔离安装夹具装配下暴露，2026-12-22 由 BUG-20261222-008 修复开发期实测发现——同一用例主仓布局通过、条目工作区布局报 `ERR_MODULE_NOT_FOUND`，失败签名与该单的「依赖未准备」不同，排除清单接线救不了它，故另行登记）

## 根因分析

初步定位（开发期实测，2026-12-22）：

- `scripts/tests/lib/source-fixture.mjs` 的 `i_openSourceFixture(t)` 为隔离安装场景建独立源码根：真实盘 `mkdtemp` 临时目录 → `liteFs.t_mock({ exclude: [f_REPO] })` → 在 mock 世界内 `fs.copyFileSync` 复制启动器、`fs.symlinkSync` 把仓库 `scripts/lib` 与 `node_modules` 链接进临时根（这两个链接写在 lite-fs 内存卷）。
- 依赖准备检查（lite-cmd-node 内置 npm）走 lite-fs 门面：`<tmp>/node_modules` 请求路径虽不在排除清单，但内存卷里有链接条目，命中链接目标（仓库 `node_modules`，在 `f_REPO` 排除范围内）透传真实盘——检查通过。
- 随后 mock agent 的命令边界拉起真实 node 子进程加载 `<tmp>/scripts/atb.mjs`：真实子进程的 node 模块解析按真实盘找 `<tmp>/node_modules`——真实盘临时目录没有链接（只写在内存卷），解析悬空报 `Cannot find package 'litenvi-node'`（ERR_MODULE_NOT_FOUND）。
- 主仓布局同装配通过（实测 1/1），差异点待分析确认（两种布局下夹具装配代码相同，差异只能在依赖解析路径的形态——如 litenvi-node 的可解析位置不同）。

与 BUG-20261222-008 的边界：该单修「lite-fs 排除清单遮住依赖检查」（lite-fs 门面内），本单是「内存卷 symlink 不落真实盘、真实子进程模块解析悬空」（真实盘视角），与 BUG-20261222-007（自建守卫夹具链接悬空）同族。

## 方案

> 待分析阶段确认根因后补全；修复方向（供参考）：链接落到真实盘（t_mock 之前建）或夹具改用真实盘装配，保持「隔离的可安装源码根」语义不变，不放宽 lite-fs 内存隔离。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
