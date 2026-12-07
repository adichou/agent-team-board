# 设计 — BUG-20261207-006 命令行接口文档初稿把 bin 命令文件内容当 JS 执行，shell 包装脚本（bin/atb）取不到 --help

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-006（文档与翻译增加 API 文档检测：Node 项目自动生成 API-bin 与 API-export 初稿），提交 `47e44b87`。该单新增了 `scripts/lib/api-docs-store.mjs` 里的初稿生成，取 `--help` 的实现从这一版开始就是把命令文件内容交给 `node -e` 执行。
- 与源单分析的出入：源单 README「代码现状核对」里写的是「`bin/atb` 不消费 `--help` 参数而是透传给 `atb.mjs`……执行 `--help` 取输出对本仓可行」，没有说要当成 JS 求值；实现与这句分析对不上。
- 源单状态（登记时）：in-progress，Agent 已完成、等待人工确认。是否驳回该单的完成、改在本单修复，由人工决定。

## 根因分析

登记时已定位到的线索（修复阶段复核）：

- 取 help 的代码在 `scripts/lib/api-docs-store.mjs` 的 `f_binHelp`（约 203–234 行）。它读出 bin 文件内容后执行 `child.spawn('node', ['-e', source, '--', '--help'])`。
- 代码注释写明这样做是为了在 litenvi 虚拟命令集里也能拿到结果（虚拟 node 不能直接启动 node 脚本文件）。这个理由只对 JS 写的命令文件成立。
- `bin/atb` 是 POSIX sh 脚本，Node 把它当 JS 解析就报语法错误、退出码 1，于是落入「未获取到 help」分支。

## 方案

（待修复阶段补充。登记时的方向性建议，供参考：按文件路径把它当程序启动——依据文件首行的声明行选择解释器（如 `sh bin/atb --help`），JS 文件沿用现有 `node -e` 方式；需要兼顾注释里提到的 litenvi 虚拟命令集约束。）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 修复时不能破坏 SPEC-03-1（单个命令 help 失败时标注原因、不中断整体流程）。
- 修复只影响「生成初稿」这一步；已经生成并定稿的 API-bin.md 不会自动更新。
