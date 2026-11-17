# 设计 — REQ-20261103-002 cli-actions 守卫用例迁移 lite 黑盒：协议级断言替换 vm 结构化裁决

> 由 Agent 在 /dev 开发前补充，人可随时批注。实施记录见下「实施记录」节。

## 背景

action.test.mjs 因 BUG-20261025-002（Node 22.12 vm modules 随机 SIGSEGV）将 cli-actions 六个守卫用例文件整体跳过，守卫决策矩阵在 npm test 中零执行。本单把守卫用例迁离 vm 后端：断言面从 guard-core 结构化 {decision, reason} 直调升级为真实 state-guard.mjs 薄壳的 PreToolUse 进程协议（stdin JSON → 退出码 0/2 + stderr），宿主为 litenvi-node lite 门面（lite-fs 内存卷 + lite-cmd-git 内存 git + lite-cmd-node 虚拟子进程）。

## 方案

（技术选型、接口设计、影响面）

```
宿主测试进程
├─ lite-fs 内存卷（黑名单排除：仓库根、litenvi 库目录）—— 世界数据面（看板/锁/git 工作区/文档/图片/版本记录）
├─ lite-cmd-git 内存 git（真实 git 命令产生分支/worktree/detached 形态）+ lite-cmd-os
├─ lite-cmd-node 虚拟子进程：spawn('node', [真薄壳副本, mode], { input: hook JSON })
│    └─ spawn 输入经 fd 0 管道型暂存 → 薄壳 fs.readFileSync(0) 同步读到 stdin
└─ 双视图：模块副本落真盘临时根（原生 import 加载；入口 litenviRun 序号破缓存，依赖共享缓存
   且 guard-core 计数跨用例累积），同路径数据面被卷接管（加载器看真盘字节、门面看卷内数据）
```

关键装配决策（scripts/tests/cli-actions/utils.mjs，自持实现，不依赖 web-actions/utils.mjs）：

1. **临时根先 realpath**（macOS /var → /private/var 软链会使薄壳 import.meta.url 与卷内路径漂移）。
2. **模块副本闭包**：state-guard.mjs + guard-core.mjs（预插桩）+ testing-hook/testing-freeze/testing-command/commit-store/publish-flow（相对导入闭包）+ node_modules 符号链（裸 specifier litenvi-node）。
3. **卷复位隔离**：每夹具 liteFs.unmock/mock + liteChildProcess.reset（账本清零）+ 骨架重播种；/mock-cmd 系统卷随 lite-fs 持久根机制跨卷存活。
4. **插桩副本**：istanbul-lib-instrument 预插桩 guard-core（coverageVariable=ATB_GUARD_COV），末尾登记插桩源码 SHA-256；虚拟命令与宿主共享全局语义 → 计数宿主直读，无需子进程转储。
5. **spawn cwd 可控**：guardFixture 的 guard(mode, input, {cwd}) 显式给 cwd 才进 payload（缺省形态保留薄壳 hook.cwd 缺失 → liteProcess.cwd() 生产分支）。

覆盖率自证（REQ-20261021-011 口径）：guard-coverage-selfverify-req-20261103-002.mjs 动态顺序重放六个决策文件（同一聚合进程内插桩计数合并），断言 guard-core 全文件分支/函数 100% + 插桩登记 SHA-256 与磁盘生产源码一致。真盘临时根在进程 exit 钩子统一清理（runCases 不删，保证聚合重放期间共享世界存活）。

**开源选型（REQ-20260909-015）**：不新增依赖——istanbul-lib-instrument / istanbul-lib-coverage 为仓库既有依赖（原守卫套件与 selfverify-hook 同款），litenvi-node 为既有 file: 依赖；未复制任何开源库源码，licenses.md 不创建。

### litenvi-node 同批扩展（跨仓库改动，经用户确认口径，先例 REQ-20261024-001 q1）

| 扩展 | 动因 | 内容 |
| ---- | ---- | ---- |
| lite-cmd-node fd 0 暂存 | 薄壳 `fs.readFileSync(0)` 同步读 stdin；原门面下 fd 0 被当路径解析（未登记 fd 透传宿主真 stdin） | 运行期 `pkg_stageStdin(ctx.input ?? ctx.options.input)` 暂存快照、dispose 释放；lite-fs readFileSync/readSync 整型分支消费管道型记录，写侧 EBADF |
| lite-fs utimesSync | 过期锁（24h）场景无时钟注入面、无 mtime 回写 API | 文件 mtimeMs 回写（Date/毫秒/日期字符串），目录 no-op，缺失 ENOENT |
| lite-fs realpathSync 软链解析 | 守卫别名防护（BUG-20260907-008）依赖原生 realpath 语义；原实现只做词法解析 | 逐段解析符号链接链（含中间目录段，40 层 ELOOP 上限），缺失 ENOENT |

另确认的边界：node 命令无同步实现（`pkg_runSync` 明确拒绝，import 天然异步）→ 驱动面统一走异步 spawn + waitForClose（退出码经 ProcessExitError 映射）。litenvi 侧新增自有测试 5 例（lite-fs utimes/fd0 暂存 2 + lite-cmd-node stdin 读面/跨运行隔离 2 + realpath 软链 1），litenvi 全量 27 个测试文件全绿。

## 影响面

- scripts/tests/cli-actions/：utils.mjs 重写 + 六决策文件协议化重写 + 新增覆盖率聚合自证文件（黑盒迁移后守卫矩阵恢复常态执行）。
- scripts/tests/action.test.mjs：仅 web-actions 维持 vm 跳过，cli-actions 恢复执行；另发现 run-all 的 vm/process 内容标记（REQ-20261024-001 皮下重构口径）因聚合器注释残留 vm 字样而把 action.test.mjs 整体排除（npm test 原本不执行守卫套件）——注释改为如实表述（lite 门面进程内执行）后恢复纳入，执行行为不变。
- scripts/tests/lib/guard-coverage-report.mjs、guard-protocol-runner.mjs：vm 时代工具退役删除（无残余引用）。
- ../litenvi-node（独立仓库）：lite-fs.mjs、lite-cmd-node.mjs 三处加法扩展 + 自有测试；不改既有语义。
- 产品源码零改动（guard-core.mjs / state-guard.mjs 未动）。

## 风险与边界

- 覆盖率自证依赖「聚合文件重放六个决策文件」的进程内计数合并；单文件各自行时各自持计数（设计如此），100% 断言只在聚合文件成立。
- 聚合重放使守卫套件整体执行两次（独立 + 重放），实测单轮约十余秒，可接受；action.test.mjs 的用例计数会把重放的子文件汇总一并计入（cases 数大于各文件独立用例和），全绿语义不受影响。
- 内核直调 DI 例依赖宿主侧 mock 圈定 cwd（liteProcess.mock），避免读宿主真实仓库的冻结标记；用例内 try/finally 还原。
- guard-core.mjs:33 pluginRoot 缺省派生注释称「上跳三层」而实现为两层——生产薄壳恒传 pluginRoot 未触达，本单不改产品代码仅留痕，后续清理 DI 死分支另行立单。

## 实施记录（2026-11-03）

1. 源码核对：guard-core.mjs 1059 行逐段核对分支可达性；确认 createGuardCore 生产唯一调用方为薄壳，deps.fs/now/cwd 缺省生产可达，pluginRoot/hookTestingWriteReason 缺省与冻结 throw 为纯 DI 面。
2. litenvi-node 三扩展落地 + 自有测试；全量 27 文件回归全绿。
3. utils.mjs 自持装配（双视图 + fd 0 暂存 + 插桩副本 + 协议断言 + utimes 过期锁 + lite-git 夹具）。
4. 六决策文件协议化重写（原 83 例语义逐例保留，部分按黑盒口径改写播种方式）；迭代修复：worktree 主仓分支名笔误、payload cwd 丢失、`-C/proj` 旧世界残留路径、相对形态 cwd 漏传、version.json 目录播种顺序、B09 的 cwd 必须真实存在（黑盒 cwd 校验，与原 VM 虚拟路径不同）。
5. 覆盖率迭代到清零：651/651 分支、76/76 函数（聚合自证输出）。
6. action.test.mjs 跳过名单收窄 + 聚合器全绿（7 文件、网络隔离审计通过）；修正 run-all 内容标记对聚合器的误伤后，守卫套件恢复进入 npm test 执行集。npm test 在 blackbox.test.mjs 失败：未跟踪在途新目录 blackbox/serve/（4 例全过后进程不退出句柄泄漏）+ todo 标记的已知在途项（SC-CONFIRM-31 / SC-DISPATCH-21～26）——均为分支既有状态非本单引入，本单相关面（cli-actions 七文件、其余常规测试文件）全绿。
7. 退役两个 vm 时代 lib 工具。


## guard-core 接入统一 Blackbox（2026-11-04）

按本轮用户要求，将 `scripts/tests/cli-actions/guard-core-req-20260901-003.mjs` 的 22 个场景迁入 `scripts/tests/blackbox/agent/`：

- `guard-core-req-20261103-002.test.mjs` 直接定义 22 个 `test(场景名, async () => { … })`，完整场景体和四要素中文注释均在该文件内；不使用共享用例数组、注册转接层或自定义运行器。由 `blackbox.test.mjs` 自动发现并汇入 Node 官方测试统计。每例结束卸载 lite 文件系统与子进程门面，断言失败由 Node 报告。
- 场景继续通过真实 `state-guard.mjs` 的 stdin JSON、退出码及 stderr 进行断言，不直接调用守卫内部业务函数。过期锁在独立夹具的 seed 阶段回拨 mtime，观测阶段不改写夹具。
- 原 cli-actions 文件及中转场景文件删除；覆盖率自证直接动态导入原生测试文件，并等待该文件通过 Node 的 after 生命周期导出的完成信号，确认全部场景及插桩计数完成后再读取覆盖率；保留 guard-core 全文件 100% 分支/函数和 SHA-256 一致性断言。
- 本轮仅迁移 guard-core，继续复用现有 `cli-actions/utils.mjs` 环境装配；其余守卫文件和产品源码不调整。不新增依赖。

验证：22 个场景已全部改为原生 node:test；单文件 22/22 通过。删除中转文件后覆盖率入口先因旧导入报 ERR_MODULE_NOT_FOUND，改为直接导入测试文件后守卫聚合入口通过，覆盖率套内自证仍为 651/651 分支、76/76 函数。聚合参数下曾复现顶层逐例 await test 导致第 2 例取消（Promise resolution is still pending but the event loop has already resolved），改成直接注册 test 并用 after 生命周期完成信号等待后，以聚合器同一 vm flag、force-exit 与官方报告器参数验证 22/22 通过、0 取消。修正后的全量 `npm test` exit=0：两个聚合入口均通过，Blackbox 754 例，749 通过、0 失败、0 取消、3 跳过、2 TODO，耗时 523.80 秒。SC-GUARD-01～22 全部通过，无跳过、无 TODO。

看板条目仍为 submitted，本轮使用特性分支免锁规则修改；未代替人工接受、移入计划或验收。report 收口须在人工流程完成后继续。
