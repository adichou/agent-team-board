# 用例 — BUG-20261217-005 全量测试红灯：atb serve 装配超时类用例 44 例持续失败

## 用例统计

- 总用例数：3（均为本轮新增的红灯行为用例；当前全部红灯，随修复转绿）。
- 按预期行为分组：EXPECT-01（装配等待按真实时间兜底）→ SC-02、SC-03 共 2 例；EXPECT-02（启动轮询放弃判定带真实时间预算）→ SC-01 共 1 例；EXPECT-03（放弃后不外溢真实世界）→ 豁免专用用例（理由见该预期节）。
- 涉及测试文件与方法：
  - `scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs`：`testSlowGuardLoadStillBoots`（SC-01）。
  - `scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs`：`testSlowCliLoadStillAssembles`（SC-02）。
  - `scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs`：`testSlowCliLoadOpenBoardCompletes`（SC-03）。
- 执行命令（限本单范围）：
  - `node --test scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs`
  - `node --test scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs`
  - `node --test scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs`
  - `npm run lint`
- 用例影响与变更说明（本轮新增，无既有用例修改/删除）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 testSlowGuardLoadStillBoots | bin/tasks/serve-guard-slow-load-…test.mjs | EXPECT-02 | 守护 server.mjs 慢加载（4000 次事件循环轮转注入）下 serve 应 code 0 退出 | 新增：现状装配等待以固定拍数预算放弃（实测「装配失败（未在虚拟时钟驱动预算内退出）」），修复需同时覆盖驱动与轮询两处放弃判据 | `node --test scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs` |
| SC-02 testSlowCliLoadStillAssembles | 同上 | EXPECT-01 | atb CLI 入口慢加载（同法注入）下装配等待应继续驱动到 serve 退出 | 新增：现状 60 拍驱动预算在 CLI 加载完成前耗尽即抛装配失败 | 同上 |
| SC-03 testSlowCliLoadOpenBoardCompletes | ui/board/serve-assembly-slow-load-…test.mjs | EXPECT-01 | lite-board 侧开板等待（独立于 serve-clock 的第二份实现）同场景不放弃 | 新增：全量红灯的主力形态在页面装配面，需钉住 lite-board 侧预算同样按真实时间兜底 | `node --test scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs` |

- **受修复影响的既有用例反查**（按被改动入口 `serve-clock.mjs` / `lite-board.mjs` / `atb.mjs f_serveCmd` 反查全部调用方；修复时逐个核对，不得只改已看到的文件）：

| 测试文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| scripts/tests/bin/tasks/serve-boot-frozen-clock-bug-20261211-009.test.mjs | 受影响（须保持绿） | 直接调用 `i_waitForServeClose`（经本单 SC 同款装配）；修复后冷启动仍应 code 0 完成、等待仍走 lite-timer 检测路径——EXPECT-01 边界已列名 |
| scripts/tests/bin/tasks/cron-shutdown-paths-bug-20261204-006.test.mjs | 受影响（须保持绿） | `f_openBoard` 调用 `i_waitForServeClose`；修复只改放弃判据，冻结时钟驱动语义不变，其 code 0 / 端口重绑断言不受影响 |
| scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs | 受影响（须保持绿） | 自带 250ms×60 拍驱动循环（复用 `i_driveServeTicks`）；驱动预算改真实时间上限后其 60 拍内完成不了的极端场景被真实预算兜住，既有断言语义不变 |
| scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs | 受影响（须保持绿） | 直接调用 `i_driveServeTicks`；驱动循环语义（排空→推进→排空）不变，仅放弃条件变化 |
| scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs | 受影响（须保持绿） | 同上（直接调用 `i_driveServeTicks`） |
| scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs | 边界内（不得回归） | 钉住「探活失败 → 明确报端口已有监听」路径（`f_confirmProbe` 分支）；EXPECT-02 明确该分支不在本单改动范围，修复不得波及 |
| scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs | 受影响（须保持绿） | lite-board 侧开板等待的护栏（与 SC-03 同装配面）；修复后其冻结时钟首开/重开断言不变 |
| scripts/tests/lib/lite-board.mjs | 受影响（装配基建本体） | `f_waitForServeClose` 是被改对象之一；其导出面（`i_openBoard` 等）签名不变，消费方无感 |

- **未覆盖范围**：EXPECT-03（放弃后不外溢真实世界）无专用用例——豁免理由见 README 该预期节（真实世界否定面不可内存观测、依赖修复形态；由 EXPECT-01/02 修复一并消除主触发路径，辅以人工 8888 端口归属抽查）。「装配等待真实预算的具体取值」「守护真死场景的真实预算上限行为」依赖开发定夺的旋钮设计，本轮不预设断言值。

REQ-20261217-008 修订（2026-12-17，等待方式变更；本条三个用例文件不变、方法名不变，SC-01/SC-02/SC-03 的护栏意图保留）：本条此前的「真实时间预算兜底」生产改动被 REQ-20261217-008 回退（scripts/atb.mjs 恢复只按 25 次探测判定），等待改在共享解冻窗口内完成——拨动驱动、20 秒真实预算与守护竞赛一并退役，慢加载注入保留（等价于一段确定的额外加载耗时），装配等待等到 CLI/守护真实加载完成、退出码 0。断言变化：SC-01/SC-02 改为断言「解冻窗口内等到退出、code 0、时钟冻结回用例起点、健康 200」，SC-03 改为直接 await i_openBoard 并增加「开板后时钟冻结在用例起点」断言；防外溢围栏保留（已退出即零等待通过，兜底在途 serve 收场）。修订原因是 REQ-20261217-008 改了装配等待方式并回退本条留下的生产时间预算。

## 具体用例

### EXPECT-01 装配等待按真实时间兜底，不因固定虚拟拍数耗尽而放弃

#### 正常流程

##### SC-02 CLI 模块慢加载时装配等待按真实时间兜底而非固定拍数放弃

- 对应预期：EXPECT-01（README 预期行为清单）。
- 前置数据：bin 内存世界（lite 五门面 + lite-timer 全部 t_mock，冻结纪元 2026-11-25T10:00:30Z；内存卷板根骨架 + 注册表），与 serve-boot-frozen-clock-bug-20261211-009 同构装配。
- 真实入口操作：经 `i_installedAtbEnv` 安装链 spawn `atb serve`（命令入口黑盒）；装载钩子把 atb.mjs 真实装载先拖慢 4000 次事件循环轮转（超过 60 拍 × 约 25 轮转的驱动预算）再照常执行真实加载。
- 明确预期：装配等待不抛「atb serve 未在虚拟时钟驱动预算内退出」，按真实时间继续驱动到 CLI 完成加载、冷启动成功并以 code 0 退出；独立观测：健康接口 200（非仅等待返回）。
- 现状红灯形态（与全量日志一致）：`serve 装配失败（atb serve 未在虚拟时钟驱动预算内退出）：`（stderr 为空——CLI 加载未完成即被放弃）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-assembly-slow-load-bug-20261217-005.test.mjs",
  "method": "testSlowCliLoadStillAssembles"
}
```

#### 页面装配面（同预期的第二份实现）

##### SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪

- 对应预期：EXPECT-01（lite-board 侧 `f_waitForServeClose`——与 SC-02 不同的一份实现，全量红灯的主力形态）。
- 前置数据：liteTimer.t_mock 冻结时钟（先于开板，cron 系页面用例既有装配顺序）；`i_boardData` 播种一条 submitted 需求。
- 真实入口操作：`i_openBoard` 完整装配链（spawn `atb serve` 冷启动 + 卷复位 + 页面 goto）；装载钩子把 atb.mjs 装载拖慢 4000 次轮转。
- 明确预期：开板不抛「看板 CLI 装配失败（atb serve 未在虚拟时钟驱动预算内退出）」；独立观测：`#reqView` 可见、`#pollState` 标题离开「连接中…」（页面就绪，非仅装配返回）。
- 现状红灯形态：与全量日志 ui 面 44 例同文案。

```code-ref-js
{
  "path": "scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs",
  "method": "testSlowCliLoadOpenBoardCompletes"
}
```

### EXPECT-02 启动轮询的放弃判定带真实时间预算，不按虚拟拍耗尽误报「服务启动失败」

#### 正常流程

##### SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃

- 对应预期：EXPECT-02（README 预期行为清单）。
- 前置数据：同 SC-02 的 bin 内存世界。
- 真实入口操作：spawn `atb serve`；装载钩子把守护 server.mjs 装载拖慢 4000 次轮转（守护在 60 拍驱动预算内不可能完成加载并绑定端口）。
- 明确预期：serve 等到守护真正绑定端口后探测成功、以 code 0 退出——既不抛装配失败、也不按 25×200ms 虚拟轮询拍耗尽报「服务启动失败」；独立观测：健康接口 200 且返回服务 PID（守护真实就绪）。
- 现状红灯形态：装配等待在固定拍数预算内放弃（抛装配失败）；驱动预算单独修复后本用例仍红（守护就绪前虚拟轮询拍耗尽、serve 报「服务启动失败」退出 1）——本用例转绿要求两处放弃判据都带真实时间预算。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-guard-slow-load-bug-20261217-005.test.mjs",
  "method": "testSlowGuardLoadStillBoots"
}
```

### EXPECT-03 放弃后在途 serve 不得外溢真实世界

豁免专用用例：真实世界「没有发生什么」无法在内存世界内确定性地断言（需观测测试进程外的真实端口/进程，且外溢形态取决于真实 8888 看板是否存在与磁盘 mtime 对比，不可控）；SC-01/SC-02 落地后慢加载场景的放弃路径消失，残余放弃路径的外溢防护随修复实现交付，效果由全量测试期间的 8888 端口归属抽查（人工步骤）承接。理由详见 README「预期行为 → EXPECT-03」。
