# 设计 — BUG-20261023-002 npm test 全量偶发失败：web/cli-actions 子进程随机 SIGSEGV（Node v22.12.0），action.test.mjs 误报网络审计缺失

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261007-001（`atb list` 核验存在：View–Action 薄 UI 分层重构与控件入口 Mock TDD）。
  其引入的 action.test.mjs vm 子进程聚合模式（`--experimental-vm-modules` + 网络退出审计）首次
  暴露该随机 SIGSEGV，且其「无审计行即报网络隔离失败」的判定口径把崩溃误报成网络隔离缺失。
  SIGSEGV 本体在 Node v22.12 ESM SyntheticModule 求值路径（环境层，非仓库代码），根治另见
  REQ-20261024-001（黑盒用例迁移 process 后端）与 BUG-20261025-002（临时跳过）。

## 根因分析

- 崩溃：Node v22.12.0 在 `--require litenvi-node/network-guard.cjs --experimental-vm-modules`
  组合下，vm 子进程约 2-4%/spawn 随机 SIGSEGV（崩溃栈顶 `node::loader::ModuleWrap::
  SyntheticModuleEvaluationStepsCallback` ← `v8::internal::SyntheticModule::Evaluate`，vm modules
  机制内部，非仓库代码；`NODE_OPTIONS=--jitless` 下更差，排除 JIT 因素）。
- 误报链：`NETWORK_MOCK_SUMMARY` 由 network-guard 的 `process.on('exit')` 钩子输出
  （node_modules/litenvi-node/network-guard.cjs:26）。子进程被信号杀死时 exit 钩子不执行、
  stdout 截断为空 → action.test.mjs 找不到审计行 → `networkAudit?.attempts !== 0` 恒真 →
  报「网络隔离失败：未执行网络审计」+「文件级失败：未产出用例汇总」。真实原因是子进程崩溃，
  报错口径完全误导（本 Bug 的仓库侧问题）。
- 相关但不重叠：BUG-20261025-002 以 `skipUnstableVm=true` 整体跳过 vm 子用例（临时止血，
  当前循环不可达）；本 Bug 修复的是聚合入口的崩溃分类与重试能力，保证跳过解除或任意子进程
  因信号死亡时报告口径正确。

## 方案

**开源选型（REQ-20260909-015）**：无合适库——崩溃分类/有界重试为 ~30 行内聚纯逻辑，无维护中的
专用库可复用，引入依赖成本高于自研；未使用开源库，不创建 licenses.md。

- 新增 `scripts/tests/lib/child-crash.mjs`：
  - `childCrashSignal(result)`：spawnSync 结果 → 信号名。`result.signal` 直接返回（实测主形态）；
    退出码 128+N 按信号映射（139=SIGSEGV、134=SIGABRT、143=SIGTERM 等，兜底「信号N」）；
    status=null 无 signal 无 error → 'UNKNOWN'；含 `result.error`（spawn 失败如 ENOENT）→ null，
    保持既有 spawn 失败口径；status 0/1 等正常退出 → null。
  - `runChildWithCrashRetry({ spawnOnce, maxRetries = 1, log, onAttempt })`：崩溃即重试（默认 1 次，
    有界，确定性崩溃两次后如实上报），`onAttempt` 逐次透传结果供聚合入口留证输出。
- action.test.mjs 接线：子进程经重试包装执行；网络隔离判定加「非崩溃」前提（`!crashed && …`），
  崩溃文件改报「子进程崩溃：<信号>（重试 N 次后仍复现）」并计文件级失败占位；迁移登记核对与
  文件级失败兜底同样以非崩溃为前提（崩溃时无 MIGRATION_CASES / CASES_SUMMARY 输出是崩溃的
  后果，不按口径性失败误报）。
- Node 升级（22.12 后续版本）属环境层动作，不在本仓库改动范围；skipUnstableVm 解除归
  BUG-20261025-002 / REQ-20261024-001，本单不触碰。

## 风险与边界

- 分类不掩盖真实用例失败：status 1（用例失败）、exit 审计 attempts>0（真实网络调用）口径不变。
- 重试有界（默认 1 次）：偶发崩溃（~2-4%/spawn）被吸收为极小概率，确定性崩溃最多多跑 1 次。
- skipUnstableVm=true 期间聚合循环不可达，本修复为惰性能力（解除跳过或他因崩溃时生效）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
