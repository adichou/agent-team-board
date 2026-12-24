# 测试用例 — REQ-20261221-002 atb 每次 serve 命令增加打印当前版本

> v2 模式（已引入 litenvi-node）：本单三条新行为红灯用例已登记（code-ref-js 引用），实现前为红灯，开发跑绿后收口。

## 用例统计

- 总用例数：3（全部为真实行为红灯用例，无占位）。
- 规格维度与编号：SPEC-01（SC-01，1 例）、SPEC-02（SC-02，1 例）、SPEC-03（SC-03，1 例）。
- 测试文件与方法：`scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs` —— `testFreshStartPrintsVersion` / `testReusePrintsRunningInstanceVersion` / `testReuseLegacyInstanceShowsUnknownVersion`（node:test 具名回调）。
- 执行命令（限定本单范围）：
  - lint：`npm run lint`
  - 单跑：`node --test scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs`
- 当前红绿结果：三条用例红灯（基线 serve 输出不含版本行，断言「输出应含『版本：<期望值>』」失败）；开发实现 SPEC-01～SPEC-03 后应全绿。
- 用例影响（既有用例核查）：本单为纯新增输出行为，无既有用例需修订。核查范围与依据：检索 `scripts/tests/` 中对 serve 输出的全部断言（`复用现有实例`、`已后台启动`、`看板服务版本过旧`、stdout/stderr 相关关键字）——既有断言均为「包含」型（`includes` / `assert.match`），无 stdout 全等断言，新增一行版本输出不改变既有断言结果；serve-single-instance / serve-probe-recovery / serve-boot-frozen-clock / serve-command-module-mode / serve-assembly-slow-load / serve-guard-slow-load / serve-beta-mode / serve-project-scope 等既有 serve 用例不触碰本单新增断言面（版本行），均不受影响。

## 场景登记

- SCEN-01 端口空闲全新启动成功后，从命令输出看到当前版本（对应：SPEC-01 SC-01）。
- SCEN-02 端口已有健康实例复用时，从命令输出看到该运行实例的版本（对应：SPEC-02 SC-02）。
- SCEN-03 旧实例健康载荷无 version 字段，复用不受阻、版本显示「未知」（对应：SPEC-03 SC-03）。
- SCEN-04 版本过旧自动重启成功后的版本展示（处置：UC-02）。
- SCEN-05 `atb serve --help` 与失败退出路径不要求版本行（处置：UC-01）。

## 具体用例

### SPEC-01 冷启动成功输出当前版本

冷启动成功输出当前版本：前置条件：目标端口没有可用实例（无登记、健康探测连接拒绝）。操作：执行 `atb serve [端口参数]`。结果：看板服务后台启动成功（健康检查通过）后，命令输出包含版本行「版本：<当前版本>」，值为本次启动构建自身 package.json 的 `version`。版本过旧自动重启成功后走同一「已后台启动」输出出口，随本条一并满足。数据结果：无写入变化（守护进程既有登记行为不变）。

#### 正常流程

##### SC-01 冷启动成功输出当前版本

- 对应规格：SPEC-01（场景 SCEN-01）。
- 前置数据：内存卷项目 `/mock/project`（含 agent-team-board/data 骨架与项目注册表），实例登记路径指向内存卷；目标端口为真实空闲端口。
- 真实入口操作：经安装的 `atb` 命令执行 `atb serve`（bin/atb 包装器，lite-child_process 内存世界；守护进程真实拉起 `scripts/server.mjs`）。
- 预期：退出码 0；端口健康接口可用（服务真的起来了）；stdout 含「版本：<构建自身 package.json 的 version>」（期望值从该 package.json 文件直接读取——与 `/api/health` 的 version 同源，独立事实源）。
- 实际文件/方法：`scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs` › `testFreshStartPrintsVersion`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs",
  "method": "testFreshStartPrintsVersion"
}
```

#### 异常流程

构建自身 package.json 读不到时按「未知」占位、不阻断启动：属 SPEC-01 的异常分支，文件级 mock 世界无法制造该读取失败（真实仓库根在文件模拟白名单内，不可删除），不单独立用例，记入未覆盖范围 UC-03；自动重启成功路径见 SCEN-04 / UC-02。

### SPEC-02 复用已有实例输出运行实例版本

复用已有实例输出运行实例版本：前置条件：目标端口已有健康且版本不过旧的实例（健康接口 200 且 `startedAt` 新于磁盘服务代码）。操作：执行 `atb serve [端口参数]`。结果：复用现有实例（既有提示与行为不变），输出包含版本行「版本：<当前版本>」，值为该运行实例健康载荷的 `version` 字段——即正在运行的看板版本，而不是本次命令所在构建的版本。数据结果：无写入变化（不覆盖登记、不替换实例）。

#### 正常流程

##### SC-02 复用已有实例输出运行实例版本

- 对应规格：SPEC-02（场景 SCEN-02）。
- 前置数据：真实空闲端口上挂假看板（lite-server 虚拟服务），`/api/health` 返回 200，载荷为真实形状（`ok` / `port` / `pid` / `startedAt` 当前时间（非过旧）/ `mode`）并带 `version: '9.9.9-rc1'` 特值——刻意取与本地构建版本不同的值，隔离「打印本地构建版本」的错误实现。
- 真实入口操作：经安装的 `atb` 命令对同端口执行 `atb serve`（既有探活 → 复用分支）。
- 预期：退出码 0；stdout 含既有「复用现有实例」提示；stdout 含「版本：9.9.9-rc1」（证明打印的是运行实例版本而非本地构建版本）；复用后假看板健康接口仍可用（实例未被替换）。
- 实际文件/方法：`scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs` › `testReusePrintsRunningInstanceVersion`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs",
  "method": "testReusePrintsRunningInstanceVersion"
}
```

#### 异常流程

既有复用行为回归（复用提示文案、不谎报已后台启动、实例不替换）由既有用例 serve-single-instance SC-02、serve-probe-recovery SC-01、serve-boot-frozen-clock EXPECT-02 继续守护，本单不重复登记护栏用例。

### SPEC-03 旧实例无版本信息按「未知」占位

旧实例无版本信息按「未知」占位：前置条件：同 SPEC-02，但运行实例的健康载荷没有 `version` 字段（早于 BUG-20261218-013 版本字段下发的旧服务）。操作：执行 `atb serve [端口参数]`。结果：复用行为与提示保持既有口径不变，版本行输出「版本：未知」；复用不因版本信息缺失受阻，不新增失败模式、不替换实例。数据结果：无写入变化。

#### 正常流程

##### SC-03 复用旧实例无版本字段按未知占位

- 对应规格：SPEC-03（场景 SCEN-03）。
- 前置数据：真实空闲端口上挂假看板，`/api/health` 返回 200，载荷为真实形状但**刻意不带 `version` 字段**（旧实例形态——前置数据混入应被占位规则命中的对象，保证占位逻辑真实触发）。
- 真实入口操作：经安装的 `atb` 命令对同端口执行 `atb serve`。
- 预期：退出码 0；stdout 含既有「复用现有实例」提示（复用不受阻）；stdout 含「版本：未知」占位；无新增报错（stderr 无失败输出），复用后假看板健康接口仍可用。
- 实际文件/方法：`scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs` › `testReuseLegacyInstanceShowsUnknownVersion`。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-version-print-req-20261221-002.test.mjs",
  "method": "testReuseLegacyInstanceShowsUnknownVersion"
}
```

#### 异常流程

复用行为本身不受版本信息缺失影响的回归由既有用例守护（同 SPEC-02 异常流程说明），本单不重复登记。

## 未覆盖范围

- UC-01：`atb serve --help` 帮助路径与失败退出路径（异端口实例报错、端口已有监听健康未通过、启动轮询耗尽、无法自动重启）的版本输出——规格明确不要求（范围决策，README 异常流程节），非测试障碍；失败路径既有报错行为由 serve-single-instance、serve-probe-recovery 等既有用例守护。（结论：不处理——帮助与失败路径不打印版本属本单规格范围决策，已写入 README 异常流程节；失败路径既有报错行为回归由既有 serve 用例守护，无需新增用例。）
- UC-02：版本过旧自动重启成功路径的版本输出（SCEN-04）——重启成功与冷启动成功共用同一「已后台启动」输出分支，SPEC-01 实现即覆盖其输出形态；直接驱动该路径需让真实盘服务代码 mtime 新于运行实例 `startedAt`，文件级 mock 世界不可制造（真实仓库根在白名单内），未单独立例。（结论：不处理——该路径与冷启动成功共用同一输出出口，SPEC-01 用例已覆盖其输出形态；单独驱动需操纵真实盘服务代码 mtime，测试装配不可制造，无需为此扩大装配。）
- UC-03：本地构建 package.json 读不到时「未知」占位分支——同因真实仓库根不可删除无法制造读取失败，未立例；实现口径与 SPEC-03 占位一致（交接备注已写明）。（结论：不处理——占位口径已并入 SPEC-01 规格与开发交接备注（复用 i_executingBuildIdentity，读不到按未知占位、不阻断启动）；文件级 mock 世界无法制造构建清单读取失败，无法立例。）
