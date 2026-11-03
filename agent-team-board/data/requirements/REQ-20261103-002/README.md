# REQ-20261103-002 cli-actions 守卫用例迁移 lite 黑盒：协议级断言替换 vm 结构化裁决

- 状态：submitted（待人工接受）
- 创建：2026-11-03T08:54:42.477Z

## 描述

背景：action.test.mjs 因 vm SIGSEGV 整体跳过 cli-actions 六个守卫用例文件（skipUnstableVm），守卫决策矩阵当前零执行。目标：scripts/tests/cli-actions/ 六文件（guard-core/guard-branch/guard-commit-gate/guard-release-docs/guard-protocol/guard-edges）迁移 litenvi-node lite 门面（lite-fs 内存卷 + lite-cmd-git 内存 git + lite-cmd-node 虚拟子进程），断言面从 guard-core 结构化 {decision,reason} 升级为真实 state-guard.mjs 薄壳的 PreToolUse 进程协议（stdin JSON → 退出码 0/2 + stderr）。约束（用户定界）：不使用真实文件系统与真实 git；不依赖 web-actions/utils.mjs（cli-actions 工具集自持）；覆盖率自证改 istanbul 预插桩 + 探针转储方案（口径不变：套内断言分支覆盖 100%）。guard-edges 拆分口径待源码核对后定（装配注入口边界 vs 外部世界边界）。配套：action.test.mjs 将 cli-actions 摘出 vm 跳过名单恢复执行。

## 验收标准

- [ ] （待补充）
