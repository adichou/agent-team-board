# 设计 — BUG-20261024-001 npm test 偶发红：action.test.mjs 聚合器子进程 stdout 超 spawnSync 默认上限被截断，网络审计/用例汇总行丢失按文件判红

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261007-001（action 层口径用例集与聚合入口 scripts/tests/action.test.mjs
  引入时 spawnSync 未设 maxBuffer；编号经 `atb list` 核验；本 Bug 于 REQ-20261023-003
  第 3 批实施期间发现）

## 根因分析

action.test.mjs 聚合入口内联 `spawnSync(...)` 收集子用例 stdout，未设 maxBuffer——Node
默认上限 1MiB。MIGRATION_CASES / CASES_SUMMARY 等大 JSON 行使部分子用例输出在 1MiB 边缘
波动：超限即 `result.error = ENOBUFS` + stdout 截断（实测确定性复现），NETWORK_MOCK_SUMMARY
与 CASES_SUMMARY 两行同时丢失 → 聚合入口按「网络隔离失败：未执行网络审计」+「文件级失败：
未产出用例汇总」判红。run-all 的单次重试对「每次都同文件超限」形态无效，故表现为偶发红
（逐轮不同文件，取决于该轮输出是否越过边界）；单独执行同文件输出更小，全部通过。

## 方案

新增统一 spawn 层 `scripts/tests/lib/test-case-spawn.mjs`：`spawnTestCase({ testFile,
networkGuard })` 把「子用例如何被 spawn」收敛为唯一出处——显式 `maxBuffer = 32MiB`
（实测大输出 ~1-2MiB，留 10 倍以上余量；spawnSync 缓冲按需增长，仅为封顶），并原样保留
聚合入口既有口径（网络 guard 预载 + `--experimental-vm-modules` + `TZ=Asia/Shanghai`）。
action.test.mjs 改经 spawnTestCase 执行并移除内联 spawnSync。备选方案（汇总行改走
stderr 末行/文件句柄）改动面更大（需同步改子用例 utils 与解析端），不采用；未引入开源库
（Node 内置能力即可，无合适库）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
