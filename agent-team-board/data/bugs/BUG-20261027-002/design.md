# 设计 — BUG-20261027-002 confirms-verify 用例 continueCommitsAndResolves 环境收口失败：确认任务归属探测的 process.kill / spawnSync ps 未在用例环境声明

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：BUG-20261023-001（经 `atb list` 核验存在）。BUG-20261023-001 为确认/核验任务引入实例归属核对
（`scripts/lib/confirm-recovery.mjs` 的 `instanceAlive`：`process.kill(pid, 0)` 存在性检查 +
`spawnSync('ps', ['-p', pid, '-o', 'lstart='])` 启动时间比对），历史测试环境（litenvi VM 世界，
`confirms-verify.mjs#continueCommitsAndResolves`）未声明这两类调用，环境收口按未声明环境调用记账并判失败
（现场：`runtime/dispatch/runs/run-20261027-457/skipcheck-full.log` 第 143 行）。

## 根因分析

1. **历史形态（登记时）**：VM 世界的 `process.kill` / `spawnSync` 缺省 deny 并记账为未声明调用；
   BUG-20261023-001 新增的归属探测未被该用例环境声明，环境收口报告 `process.kill [4242,0]` 与
   `spawnSync ["ps",["-p","4242","-o","lstart="]]`，用例失败。属测试环境声明缺口，非生产逻辑缺陷。
2. **迁移后核实（本单开发阶段实测，探针留痕见报告）**：
   - 历史入口已退役：`scripts/tests/web-actions/confirms-verify.mjs` 不存在；`continueCommitsAndResolves` /
     `continueFailsWhenNpmTestFails` 的迁移场景为 `scripts/tests/blackbox/tasks/confirms.test.mjs`
     SC-CONFIRM-19（确认并继续真实补交与测试失败拒绝）等。
   - 现行 lite 链对页面链路（浏览器 → 页面轮询/动作 → 服务 handler，即生产等价链路）已**结构性安全承接**
     两类调用：handler 运行在虚拟 node 运行时内，`process.pid` 为 lite 登记的虚拟子进程 pid；
     `process.kill(pid, 0)` 经进程替身转 `liteChildProcess.pkg_signal`（内存登记表，信号 0 仅存在性检查，
     **绝不向真实进程发信号**）；`spawnSync('ps', …)` 经 lite 门面派发到 mgr 命令系统——测试用
     `defineUserCommand('ps', …)` 声明回包，未声明按 ENOENT 失败（不回落真实 ps，探测退化为存在性判定，
     与生产「探测不可用宁可漏恢复」口径一致），且调用全部入 `liteChildProcess.calls()` 观测账本。
   - 实测确认冲突路径（`startConfirmTask` 同条目互斥 → `recoverAbandonedConfirmTask` → `instanceAlive`）
     在页面链路的三种判定（存活→保持互斥 409、已退出→恢复后接受、PID 复用启动时间不匹配→恢复后接受）
     均可由测试确定性驱动，409 面可复现（verify-async.test.mjs 旧头注「409 不可复现」的判断与当前拓扑不符，
     本单一并更正）。
   - **已知边界（如实记录，不在本单处理）**：测试装置的直调 HTTP 面（`environment.http.request`）不经
     浏览器管线，落在宿主进程上下文——该上下文内归属探测会以真实 `process.kill` / 真实 `ps` 访问宿主
     （信号 0 只做存在性检查、ps 只读，无破坏性，但绕过观测账本）。该面是 litenvi-node 装置层形态，
     修复需改外部依赖，超出本单范围；本单用例全部走页面链路（生产等价链路），不使用直调面触发确认动作。
3. **结论**：生产代码（`confirm-recovery.mjs`）无需改动；历史缺陷已随 VM→lite 链迁移在页面链路消解，
   剩余影响 = 冲突路径归属探测的用例覆盖缺口（迁移时随旧文件退役，黑盒侧从未补齐）+ verify-async 头注
   对当前拓扑的失实记载。

## 方案

**开源选型（REQ-20260909-015）**：本单为测试覆盖与文档更正，不引入任何新依赖；探测原语沿用
`confirm-recovery.mjs` 既有自研实现（Node 内置 child_process，10–30 行进程/文件原语，引入成本高于自研的
理由不适用——无可复用的更小单元）。未使用开源库，不创建 licenses.md。

交付物：

1. `scripts/tests/blackbox/tasks/confirm-multi-instance.test.mjs` 新增页面驱动的冲突路径归属探测用例：
   - 存活·启动时间匹配 → 保持互斥 409（页面提示可重试、任务原样、记录 waiting、无中断事件；
     ps 以 `defineUserCommand` 声明哨兵时间且与播种 ownerStartedAt 匹配，`calls()` 断言探测入账且
     参数为 `['-p', pid, '-o', 'lstart=']`——证明时间匹配分支在声明世界执行）；
   - 存活·探测退化 → 保持互斥 409（不声明 ps，ENOENT → probe null → 退化存在性判定；账本仍留
     未声明命令的调用记录——未声明调用可观测）；
   - 归属已退出 → 先恢复再接受（ownerPid 为已 SIGKILL 退出的虚拟子进程 pid；ps 声明为匹配时间，
     证明存在性判定先行、时间不咨询；页面确认并继续走完补交 + npm 测试 + resolved 闭环，留下
     task-interrupted 事件——即历史 continueCommitsAndResolves 迁移场景的冲突路径闭环）；
   - PID 复用·启动时间不匹配 → 先恢复再接受（ownerPid 存活但 ps 实测时间与归属记录不符）；
   - 历史无归属（无 ownerPid）→ 保持互斥 409 且零探测调用（recoverAbandonedConfirmTask 对 legacy
     任务短路，账本无任何 ps 记录）。
   身份取值全部动态（页面 `fetch('/api/health')` 取 zone 世界 pid），不硬编码虚拟 pid。
2. `scripts/tests/blackbox/tasks/verify-async.test.mjs` 头注更正：运行中重复触发的 409 API 面已由
   上述用例补齐（指向新用例），删除与当前拓扑不符的「结构性判已退出、409 不可复现」挂起说明中
   已失实的部分（服务重启恢复面另见 confirm-multi-instance 既有用例）。
3. 条目文档：本设计（根因 / 方案 / 边界）与测试报告。

**TDD 跑红说明（如实）**：本单核实结论为「生产代码已正确、缺陷已随迁移消解」，新增用例是对已正确行为的
补证——按批次指示仅运行新增/修改测试文件：首跑即验证「现状已承接」预期（全绿 = 核实结论成立）；
若首跑出现红项即为发现真实缺陷，转入修复。用例对行为差异保持敏感（声明哨兵 vs 真实时间可区分、
声明/不声明 ps 走不同分支、legacy 短路零探测），不是恒真断言。

## 风险与边界

- 用例走页面链路，不向真实 ATB 进程发送信号、不启动真实服务进程（探测经内存登记表与 mgr 命令系统；
  虚拟子进程随用例收尾 SIGKILL 回收）。
- 直调 HTTP 面的宿主上下文逃逸保持原样（装置层边界，已如实记录）；后续如需收敛，应作为 litenvi-node
  上游能力（「与生产同构的常驻实例身份」）另立条目。
- 时区鲁棒性：ps 哨兵时间用本地时区字面量与 `new Date(y,m,d,…).toISOString()` 播种配对，
  `probeProcessStartTime` 的本地解析与播种值在同机同语境内恒等，不依赖具体时区。
- 全量回归未按批次指示执行（仅运行新增/修改测试文件）；上报如实记录，不宣称全量通过。
