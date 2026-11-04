# 设计 — BUG-20261027-003 action 聚合入口改经 test-case-spawn 后网络合同测试断言旧内联装配，全量确定性红

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261007-001（编号经 `atb list` 核验，状态 submitted）
- 排查过程：原网络合同 `action-network-req-20261007-001.test.mjs` 与 action 聚合入口
  （内联 `spawnSync` + `'--require', networkGuard` 装配）同批由 REQ-20261007-001 引入；
  后 BUG-20261024-001 把子用例装配收敛到统一 spawn 层 `scripts/tests/lib/test-case-spawn.mjs`，
  合同未跟随迁移，仍断言 `action.test.mjs` 内联写法 → 确定性红（REQ-20261025-001 全量验证
  run-20261027-460 发现）；REQ-20261031-004 迁移提交（2f52e8f）将原合同文件整体删除，
  红消失但合同覆盖一并消失。本单按登记现象归因到最初引入批次 REQ-20261007-001。

## 根因分析

1. **断言目标漂移**：合同用静态源码断言（`assert.match(source, /'--require',\s*networkGuard/)`）
   钉住「装配写在哪里」，而不是「守卫是否实际被加载」。装配点从 `action.test.mjs` 迁到
   `lib/test-case-spawn.mjs` 后，断言目标源文件中不再存在该内联写法，首跑与重试均红。
2. **退役即失守**：迁移期按「皮下重构收编」删除原合同文件，只移除了红，没有补等价合同——
   经排查（见 test-cases.md 前置结论），现工作区根层测试中无任何覆盖 action 聚合入口
   子用例启动路径网络守卫的用例；守卫装配、审计判读只剩 `action.test.mjs` 自身代码，
   无合同防回归。

## 方案

**开源选型（REQ-20260909-015）**：未引入新开源库——网络隔离守卫与统一 spawn 层均已存在
（`litenvi-node/network-guard.cjs` MIT，仓库既有依赖；`lib/test-case-spawn.mjs` 既有自研模块），
本单是合同测试重建，无新依赖需求，不创建 licenses.md。

修复口径：新增根层主链合同测试 `scripts/tests/bug-20261027-003.test.mjs`（run-all 自动扫描，
无 vm/process 内容标记，不落入排除名单），把合同从「写法位置」改为「实际行为」三面核验：

1. **静态合同指向真实出处**：守卫预载装配（`'--require', networkGuard` + `spawnSync`）断言
   `lib/test-case-spawn.mjs`；聚合入口接线（解析 `litenvi-node/network-guard.cjs`、
   `spawnTestCase({ testFile, networkGuard })`、`networkAudit?.attempts !== 0` 判读）断言
   `action.test.mjs`。不再固定检查旧文件内联写法。
2. **行为合同经统一路径实际加载守卫**：经 `spawnTestCase`（真实守卫）spawn 夹具子用例——
   零网络调用时审计行齐全、退出 0（正常隔离通过）；try/catch 吞掉的 9 类真实网络入口尝试
   （fetch / http / https / net / Socket / Server.listen，目标 loopback 已关闭端口）仍退出 1、
   `attempts=9` 且 channels 如实记录（违规必被识别）。
3. **守卫缺失双向可识别**：行为面——绕过统一层内联 spawnSync（不带守卫）时不拦截、不产出
   审计行（聚合入口「未执行网络审计」判失败的输入面）；合同面——守卫预载被移除的变异源码
   （内存字符串变异，不写真实文件）必须不匹配合同断言。

红绿路径：红阶段按历史写法断言 `action.test.mjs` 内联装配复现本 Bug 确定性红（C1 必红，
与登记现象一致）；绿阶段改指统一出处后全套例通过（记录见 test-report.md）。

## 风险与边界

- 本单为纯测试新增，零源码改动；`action.test.mjs` / `test-case-spawn.mjs` 行为不变。
- 原合同行为面 case 1（litenvi VM 世界 actionFixture 全流程）不可原样复活：夹具
  `lib/action-fixture.mjs` 已随 VM 世界退役，本单不硬凑；action 业务流程的隔离判定由
  聚合入口自身的逐文件审计（`NETWORK_MOCK_SUMMARY` 判读）继续承载，本单合同核验的是
  「该审计依赖的守卫装配真实存在且生效」。
- U2/U3a 夹具的网络尝试目标均为 `127.0.0.1:1`（loopback 已关闭端口）：守卫桩在连接前抛出；
  无守卫路径立即连接失败，不产生任何真实外联。
- 本轮按批次特别指示未执行 `npm test` 全量（聚合入口与全量联动行为无源码改动，不受影响）；
  全量核验留待人工/后续轮次。
