# BUG-20261023-002 npm test 全量偶发失败：web/cli-actions 子进程随机 SIGSEGV（Node v22.12.0），action.test.mjs 误报网络审计缺失

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-23T09:20:14.972Z

## 现象

现象：全量 npm test 中 action.test.mjs 必然失败，报「<文件> 网络隔离失败：未执行网络审计」+「文件级失败：未产出用例汇总」，每轮失败文件随机不同（实测 guard-commit-gate-req-20260917-002 / guard-protocol-req-20261014-001 / board-filter / marketing-profile-migration / confirms-verify / settings-factory-completion 等），单独重跑同名文件通过，run-all 单次重试后仍以不同文件再失败（2026-10-23 连续两轮全量失败）。

根因（2026-10-23 排查，证据可复现）：action.test.mjs spawnSync 的子进程随机死于 SIGSEGV（status=null、signal=SIGSEGV、stdout 完全为空或中途截断）——父进程因找不到 NETWORK_MOCK_SUMMARY / CASES_SUMMARY 行误报为网络审计缺失，真实原因是子进程段错误崩溃。

排查过程：1) 单文件循环 spawn board-filter.mjs 20 次零失败、vm-only / guard-only 各 300 次零失败、普通 node -e 空 spawn 500 次零失败；段错误需真实测试模块在 --require litenvi-node/network-guard.cjs --experimental-vm-modules 组合下执行才出现。2) 全量循环诊断脚本两轮分别捕获 1/93、3/93 个子进程 SIGSEGV（约 2-4%/spawn，随机文件）。3) 沙箱内/外行为一致，排除执行沙箱因素；内存空闲 45%、无 jetsam 记录。4) 环境：Node v22.12.0（/usr/local/bin/node）、macOS darwin 27.0.0 arm64。5) 该失败与 REQ-20261023-001（desktop/ Java 工程）改动无关：action.test.mjs 位于全量首文件，此时本单 mvn 门禁尚未运行；命中文件均未被本单触碰。

与 BUG-20260922-005（ECONNREFUSED 互杀）签名不同：本问题为子进程 SIGSEGV 崩溃，非 server 被杀；其单次重试缓解在本崩溃率（93 文件 × ~2-4%）下不足。

建议方向：升级 Node（22.12.0 后续版本含 vm modules 相关段错误修复）；action.test.mjs 对 result.signal 显式识别（SIGSEGV 报崩溃而非误导性的网络审计缺失）；必要时子进程级重试。

崩溃栈实锤（macOS 崩溃报告 ~/Library/Logs/DiagnosticReports/node-2026-10-23-*.ips，2026-10-23 多份）：EXC_BAD_ACCESS / SIGSEGV，触发线程栈顶为 `node::loader::ModuleWrap::SyntheticModuleEvaluationStepsCallback(v8::Local<v8::Context>, v8::Local<v8::Module>)` ← `v8::internal::SyntheticModule::Evaluate` ← `SourceTextModule::InnerModuleEvaluation` ← `node::loader::ModuleWrap::Evaluate`——崩溃点在 Node ESM SyntheticModule 求值路径（vm modules 机制内部），非仓库代码。补充排查：`NODE_OPTIONS=--jitless` 下更差（8/93 崩溃），排除 JIT 代码生成因素；本机无其他 Node 版本可对照（仅 /usr/local/bin/node v22.12.0）。

## 复现步骤

1.

## 期望行为
