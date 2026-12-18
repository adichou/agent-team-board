# 设计 — BUG-20261218-020 版本计划创建后才合入 dev 的条目随版本发出了，但发布后停在「已合入」不自动完成

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（创建版本计划不再手选条目，未发布版本的范围改为「当前已合入条目」动态装配；发布成功时的自动完成没有跟着改成动态口径）。自动完成本身由 REQ-20261210-003 引入，它按版本计划记录里的 `items` 处理，在范围还是静态清单时两者一致。
- 核验依据：两个编号都经 `atb list` 核验存在；`scripts/server.mjs` 范围动态装配处的注释标明 REQ-20261215-004（SPEC-03 / SPEC-24），`scripts/lib/build-publish.mjs` 自动完成处的注释标明 REQ-20261210-003（SC-3）。

## 根因分析（登记时排查，修复阶段复核）

同一个「版本范围」现在有三份，取值时点各不相同：

1. **页面显示**：`server.mjs` 版本列表接口对未发布版本每次读取都调 `i_mergedScope(dataDir, root)` 动态重算，所以 REQ-20261218-002 合入后立刻显示在版本范围内。
2. **发布运行冻结**：`build-publish.mjs` 的 `i_create` 在创建运行时调一次 `i_mergedScope` 写进 `run.frozen.items`，之后不再更新。发布成功时 `f_writeItemsJson` 把这份清单固化成 `items.json`。
3. **自动完成**：`f_releasedStep` → `f_autoCompleteVersionItems` 遍历的是 `i_readVersion` 返回的 `version.items`，即创建版本计划时（`POST /api/build/version`）写入的那份清单。

REQ-20261218-002 在版本计划和发布运行都创建之后才合入，三份里只有第 1 份包含它，所以显示在范围内、提交随 dev 合并进了 main，却既不进 `items.json`，也不被自动完成。

## 方案

待分析阶段确定，登记时只记方向：

- 自动完成与 `items.json` 固化改用同一份「发布成功那一刻已合入」的范围（与页面显示同口径），不再读创建时快照。
- `items.json` 的写入时机不用改（已只在发布成功那一步写），要改的是 `f_writeItemsJson` 取的内容：现在取 `run.frozen.items`（发布运行创建时冻结、之后不更新），应在发布成功那一刻重新计算范围再写入。
- 需要确认合并方式：发布步骤是把 dev 快进到 main，所以范围应限定为「已合入且提交在 main 版本标签上」，避免把发布时还在途的条目算进去。
- 存量数据：已经发布、停在「已合入」的条目（如 atb-eslint-plugin 的 REQ-20261218-002）需要有补完成的办法。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
