# BUG-20261022-002 全量套件在默认 Node 22 下因探针合同硬依赖 Node 24 确定性失败并阻断条目核验

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-22T12:15:58.217Z

## 现象

面板服务与机器默认 node 为 v22.12.0,而 testing-probes-req-20261007-001 与 testing-probe-integrity-req-20261007-001 两个合同经 --require 预加载 scripts/testing-probes.cjs,后者依赖 Node 24 的 module.registerHooks——v22 下预加载崩溃,断言拿到版本页脚而非探针文案,两文件确定性红(重试无效),导致任务页「提交后内容验证」的 npm test 退出码恒 1,阻断 BUG-20261022-001 等条目的核验闭环(19:59 核验实录:失败集即且仅为此两文件)。修复方向:两个合同在无 registerHooks 的运行时显式按能力缺失跳过——stderr 醒目输出『需要 Node 24,当前 vX,探针合同不可执行(非通过)』并按 skipped 计,不伪装成功、不静默;Node 24 下行为不变全量执行。不采用 engines>=24 硬门禁:那会让 v22 服务端核验以另一种方式恒红,且机器基线为 v22。

## 复现步骤

1.

## 期望行为
