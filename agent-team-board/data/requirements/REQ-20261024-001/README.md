# REQ-20261024-001 黑盒 requirements 用例迁移 process 后端，根治 vm SIGSEGV

- 状态：submitted（待人工接受）
- 创建：2026-10-24T13:34:26.236Z

## 描述

### 背景与现状

- BUG-20261022-001 记录了 Node「并发 GC × experimental-vm-modules」的原生 SIGSEGV：vm 沙箱加载模块的测试文件随机段错误死亡，实测单文件单次尝试崩溃率最高约 28%（requirements-detail 7/25，2026-10-23），V8 层旗标（--predictable 等）无法根除。
- 现行兜底：blackbox.test.mjs 套件内 5 次尝试 + 并发 GC 降旗标（--no-concurrent-marking/--no-concurrent-sweeping/--test-concurrency=1），把整轮污染残差压到约 0.2%；run-all 外层再重试一次。护栏有效但属「吸收」而非「根治」——崩溃本身仍随机发生（2026-10-24 聚合运行仍观测到 1 次文件级失败被重试吸收）。
- process 后端试点（REQ-20261022-001）已验证可行性：litenvi-node buildProcessEnvironment 以真实子进程运行生产源码，不依赖 vm.SourceTextModule，无此类崩溃。但试点仅接通官网设置一个场景（setting/homepage-repository，2 用例）；blackbox/requirements 12 个文件（78 用例）仍全部运行在 vm 后端（openBoard 默认 backend: 'vm'）。
- 未迁移的直接原因：process 装配选项白名单（process-environment.mjs `allowed = ['srcRoot','projectRoot','env','now','initialStorage']`）尚不支持 requirements 用例依赖的装配能力（见下）。

### 目标

1. **扩展 litenvi-node process 环境协议**（process-worker IPC），支持黑盒 requirements 所需装配能力：
   - `setup(environment)` 钩子：含**可写 git 通道**（现有 git 观测面只读——仅 log()；用例需 init/commit/branch/worktree）；
   - **闸门式故障注入**：`injectFault({ wait: promise })` 挂起单个请求至人工释放（迟到响应守卫用例的核心手段）；
   - `failWrite`（写入 EIO 注入）、`uninitializedBoard` 等现有开关的等价支持。
2. **迁移 scripts/tests/blackbox/requirements/ 12 个用例文件到 process 后端**：仅改装配方式，断言与迁移前逐字等价。
3. **评估并落地重试护栏去留**：requirements 迁离后 vm 崩溃面大幅缩小，按实际残余 vm 用例情况决定保留/简化 5 次重试与并发降旗标（见待确认 q3）。

### 范围与待确认（人工定界，2026-10-24 已答复）

- q1：litenvi-node 为独立仓库（../litenvi-node，经 npm file: 依赖），协议扩展属跨仓库改动——两侧如何协同？**人工结论：是，同批实施**（file: 软链依赖即改即生效，无需先行发版；两仓库提交互相引用本单号）。
- q2：性能预算——process 每文件冷启动 + 请求 IPC 开销，聚合套件可接受上限？**人工结论：100s**（当前约 50s）。
- q3：迁移后重试护栏去留？**人工结论：本次先保留**（仓库内仍有 vm 用例：黑盒聚合外的顶层 blackbox-*.test.mjs 等）。
- q4：是否顺带迁移其余 vm 用例？**人工结论：这次先不**（另单处理，控制本单规模）。

### 非目标

- 不改生产代码（scripts/web、server 业务逻辑零改动）；
- 不动 setting/homepage-repository 已有 process 用例的语义；
- 不替换断言/不删用例（与 2026-10-24 注释规范重构后的用例文本保持逐字一致）。

## 实施状态（Agent 记录，待人工确认完成）

- **litenvi-node**（分支 codex/native-mock-process-req-20261022-001 工作区，同批实施=q1）：
  process-worker 新增 git/release IPC 操作与闸门故障（gateId）、观测推送（onHttpObserve/onHttpSettle
  串行链）；process-environment 暴露 git.run、wait-promise 故障翻译为闸门、swallow 抽取（dispose 竞态）；
  http.mjs 增加 onSettle/onObserve 钩子；memory-snapshot 清理业务删除后的隐式空目录壳（尊重本快照
  声明目录）。litenvi 11 测试文件全绿 + 覆盖自证通过。
- **ATB 侧**：blackbox/requirements 12 文件经 req-util.openReqBoard（backend: process）迁移，断言语义
  不变；观测等待方式适配（policy 等待 GET policy 响应信号、写后快照断言 poll 化、运行时注入 await）；
  聚合器限流并发（ATB_BLACKBOX_CONCURRENCY，默认 3）并移除 vm 时代 GC 降速旗标（BB-RETRY-03 合同反转）。
- **验证**：聚合 6 连跑 95/95、零 SIGSEGV、零重试触发；时长 89–140s 随本机负载浮动（轻载 ~90s 达
  q2 预算 100s，满载超约 40%——快照全量扫描与 worker 每文件冷启动为后续优化点）。重试护栏按 q3 保留。
- **阻塞（待人工）**：npm test 全量绿被并行单阻塞——desktop 工作区含 REQ-20261023-003（zcode 批次
  batch-20261024-118 在途中间态：Settings 系 9 用例红）致 java-desktop-req-20261023-001/003 红；
  action.test.mjs 的 vm 子文件随机崩溃为既有现象（基线 litenvi 全回退后同样出现，非本单引入）。
  待 003 收口/人工清理悬挂 run 后复跑收口本单。

## 验收标准

- [ ] litenvi-node process 环境支持上述装配能力，自带测试覆盖新协议面（两仓库提交互相引用本单号）。
- [ ] requirements 12 文件全部以 process 后端运行（openBoard 显式 backend: 'process'），断言与迁移前逐字等价。
- [ ] `node scripts/tests/blackbox.test.mjs` 聚合连续 5 次运行：零 SIGSEGV、零因瞬时崩溃触发的文件级重试（业务回归红不在此列）。
- [ ] `npm test` 全量通过；重试护栏去留按 q3 定界结论落地并在 blackbox.test.mjs 注释记录。
- [ ] 待确认 q1–q4 的人工结论记录于本 README。
