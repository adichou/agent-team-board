# 测试报告 — BUG-20261027-002 confirms-verify 用例 continueCommitsAndResolves 环境收口失败：确认任务归属探测的 process.kill / spawnSync ps 未在用例环境声明

- 时间：2026-11-04T02:58:59.030Z
- 执行者：zcode-batch-127-1
- 测试框架：node:test+playwright(lite链黑盒)
- 覆盖率：0%（本单零生产代码改动：无新增/修改的生产函数，源码分支覆盖门槛不适用）

## 总结

核实生产代码无缺陷：历史未声明调用已随 VM→lite 迁移在页面链路消解（process.kill 走内存登记表、ps 走 mgr 命令系统可声明可观测）。补齐冲突路径归属探测 5 个页面用例（存活409/退化409/退出恢复闭环/复用恢复/legacy零探测），更正 verify-async 失实头注；confirm-multi-instance 10/10、verify-async 2/2 绿。零生产代码改动，未跑全量（按批次指示）。

## 明细

### 证据口径（REQ-20261021-011：套件内断言 + 退出码）

按批次指示未执行 `npm test` 全量；本单证据为新增/修改测试文件的套件内断言与退出码：

| 命令 | 结果 |
| ---- | ---- |
| `node --test scripts/tests/blackbox/tasks/confirm-multi-instance.test.mjs` | 10/10 通过，退出码 0（新增 5 例 + 既有 5 例无回归） |
| `node --test scripts/tests/blackbox/tasks/verify-async.test.mjs` | 2/2 通过，退出码 0（头注更正后回归） |

### 核实结论与改动

历史失败（`process.kill [4242,0]` / `spawnSync ["ps",["-p","4242","-o","lstart="]]` 未声明，
现场 `runtime/dispatch/runs/run-20261027-457/skipcheck-full.log:143`）随 VM→lite 测试链迁移
（`confirms-verify.mjs` 已退役；迁移场景见 confirms.test.mjs SC-CONFIRM-19 等）在页面链路
（浏览器管线 → 虚拟 node 运行时 handler）已结构性消解：`process.kill(pid, 0)` 经进程替身转
`liteChildProcess.pkg_signal`（内存登记表，信号 0 仅存在性检查，绝不向真实进程发信号）；
`spawnSync('ps', …)` 经 lite 门面派发 mgr（测试可声明回包；未声明按 ENOENT 失败、探测退化
存在性判定，与生产「宁可漏恢复，不误伤」一致），全程入 `liteChildProcess.calls()` 观测账本。
**生产代码零改动**，剩余影响为冲突路径覆盖缺口，本单补齐：

- `confirm-multi-instance.test.mjs` 新增 5 例：① 存活·时间匹配（ps 声明哨兵与播种
  ownerStartedAt 配对）→ 保持互斥 409 + 探测恰一次入账且参数 `['-p', pid, '-o', 'lstart=']`；
  ② 存活·探测不可用 → 退化存在性判定保持 409 + 未声明 ps 调用仍入账；③ 归属已退出 →
  先恢复（task-interrupted 事件）再接受新任务，补交（src/feature.js 入库）+ npm 测试 +
  resolved 闭环，存在性先行（ps 零调用）——历史 continueCommitsAndResolves 冲突路径闭环；
  ④ PID 复用·时间不匹配 → 先恢复再接受 + 时间比对分支在声明世界执行；⑤ legacy 无归属 →
  保持互斥 409 且零探测（短路不触达进程探测）。全部页面链路驱动（播种 running 任务后页面
  互斥按设计禁用按钮，`dispatchEvent('click')` 程序化触发验证服务端 409 防线，SC-CONFIRM-12
  同法），不向真实 ATB 进程发信号、不启动真实服务进程；身份取值动态（page fetch
  `/api/health`），ps 哨兵与本地时区解析配对。
- `verify-async.test.mjs` 头注更正：原「lite 拓扑下归属 pid 结构性判已退出、409 不可复现」
  与当前拓扑不符（实测 409 可复现、身份存活），改为指向本单新增用例。

### 跑红历程（如实，均为用例构造问题，非生产缺陷）

1. 种子 API 误用（`writeTextFile` → `writeFileSync`，lite-board seedApi 为 node:fs 风格）；
2. 对已死子进程补挂 `waitForClose` 永久悬挂（close 事件已发射）——改为播种时即 kill、
   面板就绪后同步覆写归属；
3. `seedDevelopConfirm is not defined`（显式 seed 选项覆盖默认种子，需显式导入）+ 孤儿存活
   子进程未在失败路径回收（ref 定时器扣住测试进程不退）——补导入 + t.after 前置孤儿守护；
4. 新用例原排在原 test 5 之后遭 CONNECTION_REFUSED：原 test 5 的 `liteProcess.kill(ownerPid)`
   杀掉的正是引导服务实例的虚拟子进程（带动真实 socket 关闭），基线中它是末例故从未暴露；
   新用例块移至文件前部（顺序耦合留注释）；
5. 播种 running 任务后页面互斥按设计禁用确认按钮，普通 click 30s 超时——改
   `dispatchEvent('click')`；
6. 逐路径补交断言过严（.gitignore/package.json 已在 run 快照声明、非补交候选，实际补交 =
   .gitignore + src/feature.js，与 SC-CONFIRM-07 候选扫描差集口径一致）——收敛为「补交发生
   且指纹声明路径入库」。

行为断言（409 保持 / 退化 / 恢复接管 / 复用恢复 / legacy 零探测）在构造问题清除后对当前
代码库直接落绿，与核实结论一致：迁移已承接，本单为覆盖补证。用例对行为差异保持敏感
（声明哨兵 vs 真实时间可区分、声明/不声明 ps 走不同分支、legacy 短路零探测），非恒真断言。

### 遗留边界（已记录，另立条目处理）

测试装置直调 HTTP 面（`environment.http.request`）不经浏览器管线，落在宿主进程上下文，
该上下文内归属探测以真实只读形态访问宿主（信号 0 仅存在性检查、ps 只读，无破坏性）但绕过
观测账本——属 litenvi-node 装置层形态，修复需上游能力（「与生产同构的常驻实例身份」）。
本单用例全部走页面链路（生产等价链路）。
