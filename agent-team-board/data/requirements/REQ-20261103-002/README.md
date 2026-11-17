# REQ-20261103-002 cli-actions 守卫用例迁移 lite 黑盒：协议级断言替换 vm 结构化裁决

- 状态：submitted（待人工接受）
- 创建：2026-11-03T08:54:42.477Z

## 描述

背景：action.test.mjs 因 vm SIGSEGV 整体跳过 cli-actions 六个守卫用例文件（skipUnstableVm），守卫决策矩阵当前零执行。目标：scripts/tests/cli-actions/ 六文件（guard-core/guard-branch/guard-commit-gate/guard-release-docs/guard-protocol/guard-edges）迁移 litenvi-node lite 门面（lite-fs 内存卷 + lite-cmd-git 内存 git + lite-cmd-node 虚拟子进程），断言面从 guard-core 结构化 {decision,reason} 升级为真实 state-guard.mjs 薄壳的 PreToolUse 进程协议（stdin JSON → 退出码 0/2 + stderr）。约束（用户定界）：不使用真实文件系统与真实 git；不依赖 web-actions/utils.mjs（cli-actions 工具集自持）；覆盖率自证改 istanbul 预插桩 + 探针转储方案（口径不变：套内断言分支覆盖 100%）。guard-edges 拆分口径待源码核对后定（装配注入口边界 vs 外部世界边界）。配套：action.test.mjs 将 cli-actions 摘出 vm 跳过名单恢复执行。

实施中经用户确认追加的跨仓库改动（litenvi-node 同批实施，先例 REQ-20261024-001 q1）：lite-cmd-node spawn 输入经 fd 0 管道型暂存（stdin 协议同步读面）、lite-fs 补 utimesSync（过期锁播种）、lite-fs realpathSync 补软链解析（别名防护语义依赖原生 realpath 语义）。node 命令无同步实现（import 天然异步）→ 驱动面走异步 spawn + waitForClose。

## 验收标准

- [x] scripts/tests/cli-actions/ 七文件（六决策文件 + 覆盖率聚合自证文件）全部运行在 litenvi-node lite 门面之上，不使用真实文件系统与真实 git，不依赖 web-actions/utils.mjs。
- [x] 断言面为真实 state-guard.mjs 薄壳的进程协议：stdin JSON 喂入（虚拟子进程 fd 0 暂存）、放行退出码 0 且 stderr 静默、拦截退出码 2 且 stderr 命中原因正则；不再断言 guard-core 结构化 {decision, reason}。
- [x] guard-edges 拆分落定：外部世界边界（损坏 HEAD/gitdir 指针、token 骨架、冻结账本、cwd 缺省等）全部协议化；生产不可达纯 DI 面（createGuardCore 无参缺省、pluginRoot 缺省派生、hookTestingWriteReason 注入缺省、裸 cmd 归一右支）经内核直调补齐并在用例注释中说明协议不可达原因。
- [x] 覆盖率套内自证通过：guard-core.mjs 全文件 651/651 分支、76/76 函数（100%），含插桩副本登记 SHA-256 与磁盘生产源码一致性核验（REQ-20261021-011 口径）；聚合自证文件顺序重放六个决策文件后断言，取代原手动报告工具 scripts/lib/guard-coverage-report.mjs（已随本单退役删除）。
- [x] action.test.mjs 仅对 web-actions 维持 vm 跳过；cli-actions 七文件常态执行（7 文件 103 用例全绿、网络隔离审计通过）。另修正 run-all 内容标记误伤：聚合器源码注释残留 vm 字样被 REQ-20261024-001 排除标记命中而整体跳过（npm test 原本根本不执行守卫套件），注释改为如实表述后恢复纳入。
- [x] litenvi-node 自有测试全绿（27 文件，含本轮新增 5 例）。
- [ ] npm test 全量：**本单相关面全绿（cli-actions 七文件 + 聚合器 + 6 个常规测试文件），但 blackbox.test.mjs 失败——属分支既有在途状态，非本单引入**：未跟踪新目录 `scripts/tests/blackbox/serve/`（serve-stale 黑盒版）4 例全过后进程不退出（事件循环句柄泄漏 → 聚合器 spawnSync ETIMEDOUT），该目录为本分支未提交的在途工作；另有 SC-CONFIRM-31（BUG-20261102-008）与 SC-DISPATCH-21～26 为测试内 todo 标记的已知在途项。本单改动（cli-actions + action.test.mjs + 两个 lib 退役 + litenvi 三扩展）不触及该失败面。
- [x] 退役清理：scripts/tests/lib/guard-coverage-report.mjs 与 scripts/tests/lib/guard-protocol-runner.mjs（vm 时代工具，无残余引用）删除。
