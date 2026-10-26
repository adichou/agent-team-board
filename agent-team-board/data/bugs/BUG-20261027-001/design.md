# 设计 — BUG-20261027-001 主服务未重启时确认任务被误标为服务重启中断

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20260915-008（其启动恢复 recoverConfirmTasks 对 running 任务无属主核对——与
  BUG-20261023-001 同一根因；编号经 `atb list` 核验真实存在）。事发（2026-10-26T15:51:03Z）
  早于 BUG-20261023-001 修复落库（commit 1be307f，16:41:34Z）约 50 分钟，事故任务为无归属
  字段的历史形态；本单登记于修复落库前 40 分钟，登记时源码确无属主核对。

## 根因分析

1. **误中断机制（同 BUG-20261023-001）**：server.mjs onListening 对注册表各项目调用
   recoverConfirmTasks；修复前对所有 running 任务直接标 interrupted——共享注册表的任何第二
   实例启动都会把存活实例正在执行的任务误判为「服务重启中断」。主服务 pid/startedAt 不变、
   npm test 子进程仍存活，正是「中断标记与属主生命周期不一致」的表现。
2. **触发通道（本次定位）**：`scripts/tests/shutdown-forced-exit.test.mjs` 的 startServer
   拉起真实 server.mjs 时未传 ATB_REGISTRY，落回默认真实注册表
   （~/.agent-team-board/projects.json）——npm test 期间该测试实例启动即对真实项目执行启动
   恢复。BUG-20261023-001 的属主核对修复后「属主存活」误伤已被拦截，但该测试仍违背
   BUG-20261023-001 确立的隔离契约（测试服务必须使用独立注册表和临时项目，不得恢复真实用户
   任务），对真实注册表仍有启动恢复/派发核对的触碰面，属本单触发通道需关闭。
3. **既有契约保持**：历史无归属字段任务（修复前写入）无法核对属主，保持「启动恢复标
   interrupted」兼容口径（其过期写回已被 BUG-20260922-004 守卫拦截），不扩大改动。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

**实施口径**（属主核对已由 BUG-20261023-001 落库，本单不重复实现）：

1. **I1 事故形态防回归**：新增 `scripts/tests/bug-20261027-001.test.mjs`——共享注册表第二
   实例启动时，存活属主的 running 任务（含存活的 npm test 子进程形态）不得被中断、属主
   health 全程不变（独立注册表 + 临时项目夹具，不触碰真实数据）。
2. **I2 关闭触发通道**：shutdown-forced-exit.test.mjs 的 startServer 补独立 ATB_REGISTRY
   （临时文件，可用 env 覆盖），不再触碰真实注册表；T2/T3 关停行为断言语义不变。
3. **I2 契约防回归**：扫描 scripts/tests/**——凡真实拉起 server.mjs 进程（spawn
   process.execPath/node 与 server.mjs 近旁引用）的测试必须设置 ATB_REGISTRY，防止无隔离
   拉起再次引入。

自研说明：扫描与夹具均为 10–30 行 Node 内置 fs/child_process 原语，无合适开源库、无需引入。

## 风险与边界

- 历史无归属任务在实例启动时仍按既有契约标 interrupted（本单不改；属主无法核对，宁可保守）。
- 隔离契约扫描按「spawn 与 server.mjs 近旁引用（≤140 字符）」判定，只防真实进程拉起；仅
  readFileSync 源码做静态断言的文件不误报（bug-20260928-007 实测不误报）。
- 验证时黑盒 SC-CONFIRM-06 在套内负载下偶发超时红、单跑即绿（属工作区他单未提交加固的已知
  竞态面；本单零生产代码改动，详见条目 test-report.md 验证记录）。
