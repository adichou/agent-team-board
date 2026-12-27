# 设计 — REQ-20261222-006 看板服务只允许一个实例运行：启动时发现另一端口的实例直接报错

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

同一台机器上正式版（全局安装目录启动，缺省 8888）与 beta 版（源码目录启动，缺省 7777）的看板服务此前可以同时运行，各自登记同一批项目：调度执行入口的构建一致性检查靠探测端口决定「哪个服务承载本项目」，探测顺序一旦不对就把同源构建判成不一致（2026-12-22 实测：三个已上报条目挂在待人工确认）；用户在 A 实例看板上操作，实际执行合回的却是 B 实例。探测顺序问题由 REQ-20261222-005 修，本单管根因：本机只允许一个实例（规格与检测方式见条目 README，2026-12-22 人工定案）。

## 方案

（技术选型、接口设计、影响面）

- **新增叶子模块 `scripts/lib/server-instance.mjs`**：实例登记与单实例闸门的唯一实现，atb.mjs（serve 命令进程）与 server.mjs（守护进程）共用同一份判定与报错文案，两种启动方式的报错完全一致。不 import core / batch（与 build-consistency 同为叶子模块，避免依赖环）。
- **登记文件**：缺省 `~/.agent-team-board/server.json`（与项目注册表 projects.json 同级的既有本机数据目录，实例登记与它们同级）；**环境变量覆盖项 `ATB_SERVER_REGISTRY`**（命名与 ATB_REGISTRY 同类）把登记指到其他位置——测试用它指到临时目录，未设置时用缺省路径。登记内容六项：`pid`（进程号）、`port`（端口）、`buildRoot`（构建根）、`mode`（'beta' | 'default'）、`startedAt`（启动时间 ISO）、`healthUrl`（健康检查地址；恒写 127.0.0.1 回环——监听地址可能是 0.0.0.0，探测地址必须可回环访问）。落盘两空格缩进 + 尾换行，与既有 JSON 落盘风格一致。路径每次调用现取（不加载期固化，测试世界同进程多环境）。
- **启动闸门 `i_assertSingleInstance({ port })`**：读登记 → 裁决。无登记 / 内容损坏返回 null 按「没有实例」放行（损坏文件由下次启动覆盖自愈，读取失败不拖垮启动）；登记进程已死按残留登记放行（进程存活判定复用 confirm-recovery 的 `i_instanceAlive`：信号 0 存在性 + 进程启动时间辨识 pid 复用，不复制口径）；存活但不响应健康地址（1.5 秒超时，任何 HTTP 响应都算应答）按僵死拒绝；存活且应答、端口相同放行（serve 走既有复用 / 过旧重启分支，直接启动维持 EADDRINUSE 报错——「行为与现在完全一致」）；存活且应答、端口不同按冲突拒绝。报错文案 `i_instanceGateMessage`：冲突文案点名已有实例的端口、进程号、启动时间、构建根、模式（beta / 默认）与登记文件位置，给出处理办法（停掉它 kill <pid>，或改用它的端口 / 直接访问）；僵死文案点名进程号并说明它不响应请求、不视为端口空闲。
- **两个入口的接线**：atb serve 在解析端口后、探活前过闸门（`i_assertSingleInstance` → 不放行则 console.error 文案 + `liteProcess.exit(1)`，不 spawn 守护进程）；server.mjs 在 `server.listen` 前过同一闸门（模块顶层 await——求值链上的拒绝由 lite 运行时按退出码收场，不经由脱离求值链的回调抛出）。并发窗口的最终裁决在 listen 成功后的登记认领闸内重做。
- **登记与清除**：listen 回调（启动成功）里 `i_registerServerInstance` 写登记；优雅关停 `f_shutdownServer` 开头 `i_clearServerRegistration(SERVER_PID)` 清除（先于关停等待——紧随其后的 serve 过旧自动重启不致把本进程误判成僵死实例）。清除只删 pid 与自己一致的登记（防误删后起实例的登记）；实现内部不抛（ENOENT 视为已清除、其余失败留 warn 由下次启动自愈），关停路径不为它加错误分支。serve 的复用路径不写登记：登记生命周期归守护进程所有；旧版本实例（无登记）被复用时本单约束对它暂不生效，属发布过渡期的已知边界。
- **并发原子（规格 4）**：`i_registerServerInstance` 经认领闸串行化「重读登记 → 最终裁决 → 原子写入」：认领锁 `<登记文件>.lock` 用 O_EXCL 独占创建（core-base 的 `i_acquireLock`，锁载荷带持有者 pid，持有者死亡按过期锁接管——进程异常退出留下的锁不阻塞后续启动）；锁被并发持有则 100ms × 50 次退避重试（正常认领持锁仅毫秒级），耗尽按「拒绝启动」处理——宁可误拒、不可双实例。锁内写入用临时文件 + rename 原子替换（读方不会看到半截 JSON）。两个启动并发时只有先拿到锁的实例完成登记，后到者在锁下读到存活异端口实例即让位退出：最终只有一个实例在运行。
- **接口面**：新模块导出全部为 i_ 级（包内协作：atb.mjs / server.mjs 生产消费），无公开导出、无 t_；`f_readServerRegistration` / `f_verdictOf` / `f_probeResponds` 等为文件私有。不新增 / 修改既有模块的导出面；launch-mode、build-consistency 只读不改。package.json 的 atb.envVars 声明同步补 `ATB_SERVER_REGISTRY`（清单登记）。
- **假世界（lite）退出语义**：闸门拒绝与并发让位的退出分别落在模块顶层求值链（`process.exit` 的 ProcessExitError 随求值失败被 lite 运行时按退出码收场）与定时器边界（`setTimeout(() => process.exit(1), 0)`，listen 异步回调的退出意图不能以 rejecting promise 形式逸出）；登记让位后 return 跳过后续启动恢复步骤。
- **头注释即规格**：server.mjs 文件头、atb.mjs serve 段、新模块文件头均同步本单行为（登记位置、环境变量、判定口径、写入 / 清除时机、并发原子）；serve 的两处用法文案补「本机只允许一个实例」。

**开源选型（REQ-20260909-015）**：本单不引入任何新依赖（自研理由：实例登记与启动互斥是本仓既有原语的组合——core-base 的 O_EXCL 锁与过期接管、confirm-recovery 的进程存活判定、lite 门面的文件 / HTTP / 进程边界，无现成开源库对应「本机单实例登记文件 + 原子认领」这一仓内约定）；未使用新的开源库、不创建 licenses.md。

## 风险与边界

- **端口相同但登记为僵死进程**：按验收口径报错退出（不区分端口）——「不视为端口空闲，不另起新实例」。同端口且健康应答才走既有复用 / 重启分支。
- **serve 过旧自动重启的衔接**：旧实例（新代码）收到 SIGTERM 后在关停开头清除登记，重启出的新实例闸门看到「无登记」正常启动；旧实例（老代码，无登记逻辑）被杀后登记残留或不存在，残留按「进程已死」自愈。SIGKILL 强杀同理（残留 → 下次启动覆盖）。
- **发布过渡期**：正在运行的老版本实例没有登记，本单约束拦不住「老实例在跑 + 新实例另一端口启动」——需重启老实例后生效；登记机制对老实例无侵入。
- **登记文件损坏或被手工删改**：必需字段（pid / port / healthUrl）不合法按「没有实例」放行并由下次启动覆盖，文件损坏不永久阻塞启动；`healthUrl` 指向的端口被无关进程占用且应答时按「已有实例」冲突处理（报错点名登记 pid 与端口，人工可从进程号甄别）。
- **认领锁残留**：持有者进程死亡即被接管（i_acquireLock 既有口径），锁文件年龄超过 10 秒同样按过期清理；残留不阻塞后续启动。
- **测试隔离**：全部用例经 ATB_SERVER_REGISTRY 把登记指到内存卷、端口取真实空闲口、健康探测走 lite-http 内存世界——不触开发机在用的真实看板服务（7777），不读写用户真实登记文件；「存活 / 已死进程」用挂起与已退出的虚拟子进程构造（与 BUG-20261217-011 用例同款构造）。

## 开发轮记录（2026-12-22，owner zcode-single-instance）

- **红灯**：8 条新增用例在 dev 版实现上实跑（`git` 基线未含本单改动）：# tests 8 / # pass 1 / # fail 7——SC-01 / SC-06 / SC-08 红在退出码 0（无闸门）、SC-03 红在登记文件不存在、SC-04 红在 A=B=0 双实例并存、SC-05 红在登记未被覆盖（pid 4201 ≠ 新实例 4206）、SC-07 红在前置基线「启动后登记在场」即失败；SC-02（同端口复用回归守卫）基线即绿，属预期。换本单实现后同一份用例代码 8 例全绿。
- **实现**：新增 `scripts/lib/server-instance.mjs`（登记读写 / 闸门 / 认领闸 / 清除，i_ 级导出 5 个：i_serverRegistryPath、i_assertSingleInstance、i_instanceGateMessage、i_registerServerInstance、i_clearServerRegistration）；`scripts/atb.mjs` serve 命令接入闸门（探活前）+ 两处用法文案；`scripts/server.mjs` 接入闸门（listen 前，模块顶层 await）+ listen 回调登记 + 优雅关停清除 + 文件头规格；`package.json` envVars 补 ATB_SERVER_REGISTRY。
- **测试**：新增 `scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs`（SC-01 ～ SC-08，四要素注释、具名回调、断言带中文诊断；ATB_SERVER_REGISTRY 指到内存卷，不触真实 7777 / 8888 与用户真实登记）。既有 serve 相关用例（serve-probe-recovery-bug-20261127-002、serve-beta-mode-req-20261206-002、serve-command-module-mode-bug-20261209-003 等）不修订——同端口复用与冷启动行为面未变。
- **CHANGELOG**：按仓库既有约定不逐条目更新——CHANGELOG 仅随版本发布流程编写（REQ-20261222-005 design.md 记录的同款惯例，本单照此处理，版本收录时由发布检查需求统一整理）。

### 全量测试对比（如实记录）

- 本单工作区全量 `npm test`：见下方「验证」小节的实测数字；dev 基线（`git stash` 还原本单改动后同工作区实跑）对比，失败清单逐例比对，证明 0 新增失败、失败清单与本单用例零交集。已知 dev 基线有 36 例既有失败（守卫夹具 / hooks / mock-agent 集群、skills 打包文档、AGENTS.md 约定文本等，与本单无关）。

### 与既有看板用例的冲突（交回分析的事实依据，2026-12-22 实测）

单实例闸门按规格生效后，既有测试里「同一测试世界内启动第二个看板实例」的场景会被拒绝——这正是本规格要禁止的生产行为，但一批既有用例以该场景为前提（它们验证的是 beta/default 模式、项目范围、确认任务跨实例归属等，不是多实例本身）。开发侧受「已确认用例保护」约束不得改用例正文，逐例修订（第二实例各自经 ATB_SERVER_REGISTRY 独立登记路径，规格「检测方式」自带的测试覆盖项）需在分析轮完成。实测证据（主仓布局 + 本单实现，临时克隆验证；主仓 dev 基线同文件全绿）：

| 文件（scripts/tests/bin/tasks/） | 主仓 dev 基线 | 加本单闸门后 | 冲突机理 |
| --- | --- | --- | --- |
| serve-beta-mode-req-20261206-002.test.mjs | 9/9 绿 | 1/9 绿（SC-02 起连续被拒） | 文件级世界不逐例复位：SC-01 起每次真启动的守护进程都登记在缺省路径，后续用例的 serve（新端口）被前一例的登记拒绝（报错文案见 SC-02 输出「✗ 本机已有看板服务实例在运行…」）；SC-03 / SC-BUG-20261204-005-01 / SC-REQ-20261211-001-01 的 serve 命令在 spawn 守护前就命中登记退出，拦截观测断言随之失败 |
| confirm-multi-instance.test.mjs | 13/13 绿 | 12/13 绿 | 用例「原实例退出后第二实例提示确认任务已中断」：隔离实例启动后覆盖残留登记（规格要求的自愈），同用例内第三个 serve（共享项目根）被隔离实例的登记拒绝（「第二实例启动失败」）；该用例需三个实例两两并存，属规格明令禁止的形态 |
| serve-project-title-req-20261216-010.test.mjs | 4/4 绿 | 1/4 绿 | 同 serve-beta-mode：文件级世界 + 多次真启动，第二例起被前例登记拒绝 |
| serve-beta-title-req-20261210-007.test.mjs | 3/3 绿 | 0/3 绿 | 同上 |
| serve-project-scope-bug-20261211-002.test.mjs | 2/2 绿 | 1/2 绿 | 同上 |
| serve-command-module-mode-bug-20261209-003.test.mjs | 4/4 绿 | 1/4 绿 | 同上 |

不受影响的面（已核对）：逐例独立世界（t_mock/unmock 随例装配）的用例——serve-probe-recovery-bug-20261127-002、cron-shutdown 系列、deferred-mergeback-server-timer；lite-board 骨架的页面用例（每例卷复位，登记随卷清空）；守护 spawn 被拦截记录（不真启动、不登记）的用例。

**修订建议（供分析轮参考）**：受影响用例的 serve 启动各自携带独立的 `ATB_SERVER_REGISTRY`（如文件内按调用序或按用例名生成 `/mock/.../server-<n>.json`；fixture 层能改的改 fixture，写在用例正文里的需正文修订）；修订后这些用例仍验证原有意图（模式判定 / 项目范围 / 跨实例任务归属经独立登记路径共存），断言不变。

### 分析修订记录（2026-12-22 分析轮，refine 领取 run-20261222-122957-a704）

- **修订口径**：按上表方向修订既有用例文件的**装配层**——每次 serve 启动各携带独立的 `ATB_SERVER_REGISTRY` 实例登记路径（内存卷），即规格「检测方式」自带的测试覆盖项；**断言与验证意图零改动**（git diff 全量核对：改动面只有环境装配、登记路径与注释描述文字，四要素注释保持齐全，「输入」描述仅在装配变化的用例如实补记）。README 规格 / 检测方式为人工定案，本轮不改规格，也无需人工裁决的规格变更。
- **第一批（开发轮冲突表 6 文件）**：
  - 五个 serve 系文件（serve-beta-mode-req-20261206-002、serve-project-title-req-20261216-010、serve-beta-title-req-20261210-007、serve-project-scope-bug-20261211-002、serve-command-module-mode-bug-20261209-003）：冲突根源是文件级 mock 世界多次真启动共用缺省登记路径（`~/.agent-team-board/server.json` 的内存卷映射），先启动实例留下存活登记、后续 serve 被闸门拒绝。处置：装配 helper（`f_betaServe` / `f_defaultServe`）按调用序生成独立登记路径（`/mock/<单号>/server-instance/server-<n>.json`）。其中 serve-command-module-mode 文件的命令模块下发 serve 子进程不带 env 覆盖（EXPECT-05 既有断言），环境走世界单轨读缺省路径——该文件无人写缺省路径（看板守护登记随各自独立路径、下发的守护 spawn 一律被拦截不真启动），闸门放行，下发的 serve 仍验证原有意图。
  - confirm-multi-instance：仅「原实例退出后第二实例提示确认任务已中断」一例转红（12/13）——同用例内隔离实例登记后，共享项目根 serve 被拒（实测报错「第二实例启动失败」）。处置：5 条含 serve spawn 的用例共 6 处 spawn 各指定独立登记路径（`/mock/server-instance/confirm-multi/<语义名>.json`）；「独立 / 共享」的验证口径仍是项目注册表 `ATB_REGISTRY`，跨实例任务归属意图不变。
- **第二批（全量对比新发现 3 文件，同机理同处置）**：补跑开发轮未做的「全量两次对比」后发现 beta-board-ui-bug-20261211-002、serve-project-scope-bug-20261212-004、serve-dispatch-scheduler-startup-bug-20261218-001 三个文件同样在文件级世界多次真启动（每文件 3 例、后 2 例被第 1 例的缺省登记拒绝，全量下共 6 例新增失败）——开发轮冲突表的「不受影响的面」对这三文件的归类有误。按同一方向修订各自装配 helper（`f_betaServe` / `f_defaultServe` / `f_serve`）携带独立登记路径，断言零改动；修订后各文件恢复 3/3。
- **本单新用例文件的一处收尾加固（全量对比发现）**：`f_alivePid` 收尾钩子原只容忍 ESRCH，全量并行负载下世界先复位时 kill 落到真实 pid 空间报 EPERM、钩子随机失败（第二次全量 4 例 hookFailed，均非断言失败）；修订为 EPERM 与 ESRCH 同视为「清理目标已随世界复位」，不改断言。另如实记录 1 例与本单无关的既有偶发失败（release-skipped-npm UI 用例的 strict mode 选择器冲突，两次基线/首次实跑均绿，未动）。
- **不在本单范围**（如实记录，未动）：工作区布局下测试文件因缺 `i_dependencyExcludeRoots` 触发的 cron-parser 依赖遮蔽误报，属 dev 36 例基线失败群（主仓布局无此失败）；验证因此改在主仓布局临时克隆实跑（见 test-cases.md 修订表的实测列）。

### 验证（2026-12-22 分析轮实测补记）

验证环境：主仓布局临时克隆两份（dev 基线 23b7576ac / 本单实现 fc498a3b7，各含 node_modules 主仓副本）——避开工作区布局的依赖遮蔽误报群（见「分析修订记录」末条）。实测数字（过程日志留存 /tmp/atb-req-20261222-006-verify/，本地临时目录）：

- **lint**：`npm run lint`（eslint . --max-warnings 0）退出码 0——0 错误 0 警告（含全部 9 个修订文件与本单新用例文件的收尾加固）。
- **第一批 6 文件（单跑对比）**：dev 基线 35/35；本单实现未修订 16/35（失败分布与开发轮冲突表逐条一致：1/9、12/13、1/4、0/3、1/2、1/4）；修订后 35/35。
- **第二批 3 文件（单跑对比）**：dev 基线 9/9；本单实现未修订 3/9（每文件 2 例被缺省登记拒绝）；修订后 9/9。
- **本单关联用例**：serve-single-instance-req-20261222-006.test.mjs 修订前后均 8/8（SC-01 ～ SC-08 全绿）。
- **全量两次对比（并补第三次）**：dev 基线克隆 `npm test`（pretest lint + node --test）：2490 例 / 36 失败（与 dev 已知 36 例基线失败群同清单）；本单实现（含全部修订）第 3 次全量：2498 例 / 38 失败——失败清单对比：36 例基线失败完全一致，另有 2 例与本单无机制关联的负载偶发（release-skipped-npm 的选择器竞态、detail-perf-logging 的 200ms 阈值计时断言；两次基线/首跑均绿、单跑复绿，见 test-cases.md 如实记录），**闸门相关新增失败为 0**。过程数字：第 1 次全量（仅第一批修订）42 失败，暴露第二批 6 例闸门冲突 → 修订后第 2 次全量 41 失败（第二批清零；余 5 例中 4 例为本单文件收尾 EPERM 偶发、1 例为无关偶发）→ 收尾加固后第 3 次全量 38 失败（本单相关失败清零）。

## 第二轮复工记录（2026-12-22，owner zcode-single-instance-r2）

复工认领复用停放工作区（分支 atb/REQ-20261222-006），现场核对完整：分析轮修订的 9 个既有测试文件加本单用例文件的收尾加固共 10 处未提交改动原样在场，条目文档已随 43d8faf 提交；工作分支已同步 dev（40ce0cb 合并点，含 REQ-20261222-005 的 build-consistency 端口探测改动，与 dev 当前 tip 7291ed7 逐字节一致），无冲突、无现场丢失。本轮只做最终验证与文档核对，不改实现与断言。

- **文档同步核对（结论：已齐全，无需补）**：`scripts/lib/server-instance.mjs` 文件头、`scripts/atb.mjs` serve 段注释与两处用法文案、`scripts/server.mjs` 文件头均已如实描述单实例约束、登记文件缺省位置（`~/.agent-team-board/server.json`）与 `ATB_SERVER_REGISTRY` 覆盖项；`package.json` 的 `atb.envVars` 已声明 `ATB_SERVER_REGISTRY`。
- **本单新用例**：serve-single-instance-req-20261222-006.test.mjs 单跑 8/8（SC-01 ～ SC-08 全绿）。
- **被修订的 9 个文件逐个实跑**（主仓布局临时克隆内，命令 `node --test <文件…>`）：第一批 6 文件 35/35、第二批 3 文件 9/9——通过数与 dev 基线一致（35/35 与 9/9）。
- **lint**：`npm run lint`（eslint . --max-warnings 0）退出码 0——0 错误 0 警告。
- **全量对比（最终确认）**：主仓布局临时克隆两份重跑——dev 基线（当前 dev tip 7291ed7，含 005 与后续文档提交）2490 例 / 37 失败（36 例已知基线失败群 + release-skipped-npm SC-03 选择器竞态偶发 1 例，该例上一轮已单跑复绿过）；本单实现 2498 例（= 基线 2490 + 本单 8）/ 38 失败——36 例基线失败群清单完全一致，偶发 2 例均与本单闸门无机制关联并已单跑复绿（release-skipped-npm SC-03：Playwright「发布」按钮 strict mode 选择器冲突，本轮基线与实现两侧都偶发，单跑 4/4；feedback-channel SC-09：负载下事件循环阻塞超过 200ms 阈值给 perf 日志写入 block 记录、污染「复制不改 perf 原文」断言的计时敏感偶发，单跑 12/12）。失败清单筛查无任何 serve / 单实例 / confirm-multi / beta-board 用例，**闸门相关新增失败为 0**。过程日志留存 /tmp/atb-req-20261222-006-verify-r2/（本地临时目录）。
