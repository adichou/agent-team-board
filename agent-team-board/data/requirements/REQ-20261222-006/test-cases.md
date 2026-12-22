# 测试用例 — REQ-20261222-006 看板服务只允许一个实例运行：启动时发现另一端口的实例直接报错

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- 总数：8 条（SC-01 ～ SC-08），全部为本单新增；文件 `scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs`（bin/tasks 分区，命名随既有 serve 用例）。
- 分区与入口：bin 分区。SC-01 ～ SC-07 经安装得到的 atb 命令（bin/atb 包装器）执行 `atb serve`；SC-08 经宿主终端工具边界直接 `node scripts/server.mjs`（开发者在终端敲同款命令）。
- helper 链：`scripts/tests/lib/installed-atb.mjs`（i_installedAtbEnv 安装环境 + i_dependencyExcludeRoots 工作区依赖排除，BUG-20261221-012）、`scripts/tests/lib/mock-agent.mjs`（i_createMockAgent，仅 SC-08 的宿主终端边界）；两链均无断言逻辑。
- 用例影响：`scripts/lib/server-instance.mjs`（新增实例登记与闸门）、`scripts/atb.mjs` serve 命令（启动闸门）、`scripts/server.mjs`（启动闸门 / 登记 / 清除）、`package.json`（ATB_SERVER_REGISTRY 声明）。
- 环境隔离：登记文件经 ATB_SERVER_REGISTRY 指到内存卷（/mock/instance/server.json），全部健康探测走 lite-http 内存世界，假看板经 lite-server 虚拟服务挂在真实空闲端口——不触开发机在用的真实看板服务（7777 / 8888），不读写用户真实 ~/.agent-team-board/server.json。
- 红灯记录（实现前实跑 dev 基线：# tests 8 / # pass 1 / # fail 7）：SC-01 / SC-06 / SC-08 红在「应报错退出，实际退出码 0（闸门不存在）」；SC-03 红在「登记文件从未写入」；SC-04 红在「两个 serve 退出码均 0（双实例并存，A=0 B=0）」；SC-05 红在「残留登记未被覆盖（登记 pid 仍为残留值 4201，新实例 4206）」；SC-07 红在「启动后登记文件未在场（前置基线即失败，清除断言随之必红）」；SC-02 为既有同端口复用行为的回归守卫，基线即绿（预期，不属红灯缺口）。换本单实现后 8 例全绿。
- 验收标准对应：SC-01 ↔ 验收 1（异端口报错）；SC-02 ↔ 验收 2（同端口行为不变）；SC-03 ↔ 验收 3（无实例启动写入登记）；SC-04 ↔ 验收 4（并发只留一个）；SC-05 ↔ 验收 5（残留登记覆盖）；SC-06 ↔ 验收 6（僵死进程报错）；SC-07 ↔ 验收 7（正常退出清除）；SC-08 ↔ 验收 8（两种启动方式都受约束）。README 未使用带编号规格，故按验收标准编号对齐（上报核对按「无编号规格」口径豁免映射核对）。

### 既有用例装配修订（2026-12-22 分析轮：单实例闸门 ×「同一测试世界的第二实例」冲突处置）

开发轮交回分析的原因：单实例闸门（`scripts/lib/server-instance.mjs`）落地后，一批既有已确认用例里「同一测试世界内启动第二个看板实例」的场景被闸门拒绝——文件级内存世界里先启动的实例把登记写进缺省路径（`~/.agent-team-board/server.json` 的内存卷映射），后续 serve 读到存活异端口实例即报错退出。这些用例验证的是 beta/default 模式、项目范围、页签标题、确认任务跨实例归属等既有行为，不是多实例本身；按条目 README「检测方式」的环境变量覆盖项，给每次 serve 启动各指定独立的 `ATB_SERVER_REGISTRY` 登记路径（内存卷），闸门各自看到「没有实例」后走原有启动流程。**断言与验证意图零改动**（git diff 全量核对：改动面只有环境装配、登记路径与注释描述文字；四要素注释齐全，「输入」描述仅在装配变化的用例如实补记装配说明）。修订在停放工作区完成；验证在主仓布局的临时克隆（dev 基线 23b7576ac 与本单实现 fc498a3b7 各一份，含 node_modules）实跑对比，避开工作区布局下与本单无关的依赖遮蔽失败群（缺 `i_dependencyExcludeRoots` 的 cron-parser 误报，dev 36 例基线失败群同源，不在本单修订范围）。

**第二批（全量对比补充）**：开发轮冲突表只覆盖了单跑发现的 6 个文件；本轮补跑开发轮未做的「全量两次对比」后，发现另有 3 个文件的同类冲突（同样机理：文件级世界多次真启动共用缺省登记路径），按同一方向与同一原则一并修订，共 9 个文件。

| 文件（scripts/tests/bin/tasks/） | dev 基线 | 加闸门未修订（实测） | 装配修订内容 | 修订后（实测） |
| --- | --- | --- | --- | --- |
| serve-beta-mode-req-20261206-002.test.mjs | 9/9 | 1/9 | 装配 helper `f_betaServe` / `f_defaultServe` 每次调用经 `f_nextServerRegistry()` 生成独立登记路径（`/mock/req-20261206-002/server-instance/server-<n>.json`），两种启动方式（源码 / 安装命令）、带端口与缺省端口档全部覆盖 | 9/9 |
| confirm-multi-instance.test.mjs | 13/13 | 12/13 | 5 条含 serve spawn 的用例共 6 处 `atb serve` 各指定独立登记路径（`/mock/server-instance/confirm-multi/<语义名>.json`）；「独立 / 共享」的验证口径仍是项目注册表 `ATB_REGISTRY`，跨实例任务归属意图不变；仅「输入」注释补装配描述 | 13/13 |
| serve-project-title-req-20261216-010.test.mjs | 4/4 | 1/4 | `f_betaServe` 每次启动独立登记路径（`/mock/req-20261216-010/server-instance/server-<n>.json`） | 4/4 |
| serve-beta-title-req-20261210-007.test.mjs | 3/3 | 0/3 | `f_betaServe` / `f_defaultServe` 每次启动独立登记路径（`/mock/req-20261210-007/server-instance/server-<n>.json`） | 3/3 |
| serve-project-scope-bug-20261211-002.test.mjs | 2/2 | 1/2 | `f_betaServe` / `f_defaultServe` 每次启动独立登记路径（`/mock/bug-20261211-002/server-instance/server-<n>.json`） | 2/2 |
| serve-command-module-mode-bug-20261209-003.test.mjs | 4/4 | 1/4 | 看板自身的 `f_betaServe` / `f_defaultServe` 每次启动独立登记路径（`/mock/bug-20261209-003/server-instance/server-<n>.json`）；命令模块下发的 serve 子进程不带 env 覆盖（EXPECT-05 既有断言），其环境走世界单轨读缺省登记路径——该文件无人写缺省路径（看板守护登记随各自独立路径、下发的守护 spawn 一律被拦截不真启动），闸门放行，下发的 serve 仍验证原有意图（模式判定 / 端口档 / 回执 CLI 路径） | 4/4 |
| beta-board-ui-bug-20261211-002.test.mjs（第二批） | 3/3 | 1/3（SC-BUG-20261211-002-06 / -07 红） | `f_betaServe` 每次启动独立登记路径（`/mock/bug-20261211-002-ui/server-instance/server-<n>.json`）；文件级世界 3 次真启动，第 2 / 3 次被第 1 次的缺省登记拒绝 | 3/3 |
| serve-project-scope-bug-20261212-004.test.mjs（第二批） | 3/3 | 1/3（SC-BUG-20261212-004-02 / -03 红） | `f_defaultServe` 每次启动独立登记路径（`/mock/bug-20261212-004/server-instance/server-<n>.json`）；同上机理 | 3/3 |
| serve-dispatch-scheduler-startup-bug-20261218-001.test.mjs（第二批） | 3/3 | 1/3（SC-BUG-20261218-001-02 / -03 红） | `f_serve` 每次启动独立登记路径（`/mock/atb-bug-20261218-001/server-instance/server-<n>.json`）；文件级世界 3 次真启动，第 2 / 3 次被第 1 次的缺省登记拒绝 | 3/3 |

- 冲突机理（修订前实测，与本单实现）：被拒 serve 报「✗ 本机已有看板服务实例在运行…」并点名缺省登记文件；confirm-multi-instance 的失败点为「第二实例启动失败」（隔离实例登记后同用例内共享项目根 serve 被拒）。
- 实测对比（第一批 6 文件）：dev 基线克隆 35/35；本单实现未修订 16/35（失败分布与开发轮冲突表逐条一致）；修订后 35/35，恢复基线。执行命令：`node --test scripts/tests/bin/tasks/<六个文件>`（临时克隆内实跑）。
- 实测对比（第二批 3 文件）：dev 基线克隆 9/9；本单实现未修订 3/9（每文件 2 例被缺省登记拒绝）；修订后 9/9。第二批冲突由「全量两次对比」发现（开发轮未跑该项，其冲突表「不受影响的面」把这三文件误归入不受影响类）。
- 本单新增用例文件的一处收尾修订（分析轮，全量对比发现）：`f_alivePid` 的收尾钩子原只容忍 ESRCH——全量并行负载下世界先于该钩子复位时，kill 落到真实 pid 空间，命中无权信号的真实进程报 EPERM，收尾钩子随机失败（第二次全量实跑 SC-01 / SC-02 / SC-06 / SC-08 四例 hookFailed，均为该收尾，断言未失败）。修订：EPERM 与 ESRCH 同语义（清理目标已随世界复位不可达，视为清理完成），不改用例断言；修订后单文件复跑 8/8、lint 0/0，第三次全量实跑本单文件零失败（EPERM 面消除）。
- 全量对比中的 2 例与本单无关的偶发失败（如实记录，未动）：① release-skipped-npm-bug-20261218-019.test.mjs「SC-03 缺失版本如实提示不再提供补传」——Playwright strict mode 选择器冲突（「发布」按钮解析到 2 个元素，页面状态竞态；第 2 / 3 次全量实跑出现）；② detail-perf-logging-bug-20261203-005.test.mjs `testServiceBlockageLoggedWhenEventLoopStalls`——请求耗时恰落在 200ms 阈值边界写入了 perf 记录（负载下的计时敏感断言；第 3 次全量实跑出现）。两例均与本单闸门无机制关联（本单改动面是实例登记装配），dev 基线克隆全量实跑与本单第 1 次全量实跑均绿，两文件合并单跑复跑 6/6 全绿——属临时克隆负载环境下的既有偶发面，不在本单修订范围。

## 具体用例

### SC-01 异端口已有实例时 serve 报错退出不另起（验收 1 · 规格 1/2）

输入：登记文件指向存活实例（pid 为存活虚拟进程，健康地址指向 P1 端口假看板）；atb serve 以另一空闲端口 P2 启动。
预期：serve 非 0 退出；报错点名已有实例端口、进程号、启动时间、构建根与 beta 模式，并给出处理办法；P2 上没有新实例，P1 假看板不受影响。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testDifferentPortInstanceBlocksServe"
}
```

### SC-02 同端口已有实例时 serve 复用行为不变（验收 2 · 规格 3）

输入：登记指向的实例与本次启动同端口（P1），假看板健康 200 且 startedAt 为当前时间（版本判定为新，走复用分支）。
预期：serve 退出码 0，输出「复用现有实例」，不谎报已后台启动；P1 假看板仍存活。本条是既有行为的回归守卫，实现前即绿。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testSamePortInstanceReuses"
}
```

### SC-03 无实例启动后登记写入本次实例信息（验收 3 · 检测方式：环境变量覆盖项）

输入：无登记文件，atb serve 以空闲端口 P 正常启动。
预期：退出码 0 且健康接口可用；ATB_SERVER_REGISTRY 指向的登记文件写入 pid / port / mode / startedAt / buildRoot / healthUrl 六项，逐项与健康接口载荷一致。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testFreshStartWritesRegistration"
}
```

### SC-04 并发启动最终只有一个实例运行（验收 4 · 规格 4）

输入：两个 atb serve 并发执行（Promise.all，端口 P1 / P2，同一 ATB_SERVER_REGISTRY，本机原本没有实例）。
预期：两个 serve 恰好一个退出码 0；胜者端口健康 200、另一端口连接失败；登记文件的 pid / port 与存活实例一致。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testConcurrentStartsYieldSingleInstance"
}
```

### SC-05 残留登记按无实例处理并覆盖（验收 5 · 检测方式：残留登记）

输入：登记文件的 pid 为已退出虚拟进程（信号 0 探测 ESRCH，与真实残留同构），atb serve 正常启动。
预期：退出码 0 且新实例健康可用；登记被覆盖为本次实例（pid / port 与健康接口一致，不再是残留值）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testStaleRegistrationOverwritten"
}
```

### SC-06 僵死进程登记报错退出并点名进程号（验收 6 · 检测方式：僵死进程）

输入：登记的 pid 存活（挂起的虚拟子进程）但健康地址上没有服务应答；atb serve 以另一空闲端口启动。
预期：serve 非 0 退出，报错含该进程号并说明「不响应」；不另起新实例，登记保持原样未被覆盖。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testZombieRegistrationBlocksServe"
}
```

### SC-07 正常退出后登记被清除（验收 7 · 检测方式：正常退出清除）

输入：atb serve 正常启动（登记已在场，前置基线）后，向健康接口返回的服务 pid 发 SIGTERM（既有优雅关停通道）。
预期：服务退出、端口释放；登记文件被清除（重新读取为不存在）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testGracefulExitClearsRegistration"
}
```

### SC-08 直接启动 server.mjs 同受单实例约束（验收 8 · 规格 2）

输入：登记指向 P1 存活实例（假看板应答健康检查）；开发者在终端直接以 node 拉起真实 scripts/server.mjs（ATB_PORT=P2 与登记端口不同；30 秒超时兜底闸门缺失时的常驻形态，超时按可观察失败路径接管）。
预期：进程非 0 退出（status failed），报错点名已有实例端口与进程号；P2 上没有新实例。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs",
  "method": "testDirectServerStartRespectsGate"
}
```
