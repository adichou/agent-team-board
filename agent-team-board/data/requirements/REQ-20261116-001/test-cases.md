# 测试用例 — REQ-20261116-001

## 用例统计

登记 4 个 SPEC-02 新行为用例：SC-CLIBIN-02/03/04 和 SC-CMD-09。分析轮（2026-11-24/25）登记为红灯交付物，开发轮（2026-11-25，run-20261125-505）实现 SPEC-02 后全部转绿——四例断言零改动，绿灯全部来自业务实现（旧 cli 入口退役桩、help 指引改写、命令目录组移除）。SPEC-01 的目录安装、跨目录运行、卸载失效与安装失败边界由 SC-CLIBIN-01/05/06 三例真实执行覆盖，全部通过（绿灯）——它们验证的是既有 bin.atb 声明加上 npm 标准目录安装这条已存在的行为，属于验收基线而不是本单新增行为，因此不登记为红灯引用（规则同护栏：绿灯不登记 code-ref-js）。既有 package 配置 2 例护栏通过，不登记。没有占位、跳过或待办。

上一轮（2026-11-24）SPEC-01 因模拟 npm 的两个环境缺口（命令入口注册、实际清单依赖检查）受阻无法生成用例；2026-11-25 复验：缺口已由本项目实际解析的 litenvi-node 依赖补齐——依赖经 package.json `file:../litenvi-node` 符号链接解析到本地源码（版本 0.1.0），npm 目录安装与 bin 分派能力位于该仓库工作区 2026-11-25 的更新（上游尚未提交/发布，可在 litenvi-node 仓库 git 状态复核；上游提交或发版号待确认）。本轮用真实 ATB 清单完整跑通：目录安装 → 跨目录 help → 临时项目业务命令 → 卸载 → 命令失效，SPEC-01 不再受阻。

### 规格分布与入口

| 规格 | 用例 | 结果 | 文件与实际方法 |
|---|---|---|---|
| SPEC-01 标准目录安装（正常） | SC-CLIBIN-01 | 绿灯 | bin/commands/cli-bin-req-20261116-001.test.mjs · test_SC_CLIBIN_01_目录安装生成atb命令并跨目录执行真实源码 |
| SPEC-01 卸载失效与数据保持 | SC-CLIBIN-05 | 绿灯 | 同文件 · test_SC_CLIBIN_05_卸载后命令失效且源码与项目数据保持不变 |
| SPEC-01 安装失败边界（异常） | SC-CLIBIN-06 | 绿灯 | 同文件 · test_SC_CLIBIN_06_依赖未准备或目标不可写的安装明确失败且零副作用 |
| SPEC-02 help 指引 | SC-CLIBIN-02 | 绿灯（分析轮红灯，实现后转绿） | bin/commands/cli-bin-req-20261116-001.test.mjs · test_SC_CLIBIN_02_用法不再宣传自研安装器并给出npm_install_g指引 |
| SPEC-02 旧入口退役 | SC-CLIBIN-03/04 | 绿灯×2（分析轮红灯，实现后转绿） | 同文件 · test_SC_CLIBIN_03_旧安装入口零副作用并给迁移指引 / test_SC_CLIBIN_04_卸载与状态旧入口同样退役且不碰无关文件 |
| SPEC-02 命令页目录 | SC-CMD-09 | 绿灯（分析轮红灯，实现后转绿） | ui/commands/commands.test.mjs · test_SC_CMD_09_终端命令禁用与serve影响提示 |
| SPEC-03 保持行为 | 配置护栏 2 例 | 绿灯 | config/package.test.mjs；bin 指向与 shebang 通过 |

CLI 用例两条入口：SPEC-02 从 f_setupWorld→i_createMockAgent→agent.run 完整执行 package.json 声明的 scripts/atb.mjs；SPEC-01 经模拟 npm 公共命令面安装真实源码根（lite-fs exclude 透传真实盘，前缀与临时项目落内存卷），再按命令名 spawn 由 bin 分派完整执行。页面用例经 i_openCommands→i_openBoard 执行 serve 后导航真实首页并点击命令页。环境为可解析的 litenvi-node 0.1.0、本地 file: 依赖、内存卷和共享浏览器；finally/teardown 逐例恢复。本轮实际执行：

- `node --test scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs scripts/tests/config/package.test.mjs`：7 例，2 例护栏 + SC-CLIBIN-01/05/06 共 5 例通过；SC-CLIBIN-02/03/04 断言红灯。
- `node --test --test-name-pattern='SC-CMD-09' scripts/tests/ui/commands/commands.test.mjs`：1 例页面红灯（cli install 控件数量 1，预期 0）。
- `npm run lint`：退出 0（零错误零警告）。litenvi 已开启，只运行本单相关用例，不跑全量。

开发轮（2026-11-25，run-20261125-505）实现 SPEC-02 后复跑，全部转绿：

- `node --test scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs scripts/tests/config/package.test.mjs`：8 例全部通过（SC-CLIBIN-01～06 + 2 例护栏；SC-CLIBIN-02/03/04 断言零改动转绿）。
- `node --test scripts/tests/ui/commands/commands.test.mjs`：14 例全部通过（SC-CMD-09 转绿，同页其余 13 例无回归）。
- `node --test scripts/tests/ui/requirements/requirements-holds.test.mjs`：13 例全部通过（/api/cli/run 消费方无回归）。
- `npm run lint`：退出 0（零错误零警告）。

### 用例影响（先记录再改）

| 编号与名称 | 实际文件/方法 | 规格变化及输入/预期影响 | 本轮动作与原因 |
|---|---|---|---|
| SC-CLIBIN-01/05/06（SPEC-01，上轮标"受阻不登记"） | cli-bin-req-20261116-001.test.mjs · 三个具名回调 | 上游缺口解除后 SPEC-01 可验收：安装退出 0、符号链接挂源码、跨目录 help/show 真实输出、卸载后失效、失败边界零副作用 | 新增 3 例绿灯用例；与上轮设计中的最小场景口径一致，不改规格 |
| SC-CLIBIN-02 help 指引 | 同文件 · test_SC_CLIBIN_02_…npm_install_g指引 | 无新变化：上轮已按人工 q1/q3 把 npm link 指引改为本地目录 npm install -g | 保留原断言；本轮仅复跑确认红灯位置（仍因 help 宣传旧 cli 三条而失败） |
| SC-CLIBIN-03/04 旧入口退役 | 同文件 · 两个具名回调 | 无新变化：非零退出、迁移指引、零副作用预期不变 | 保留原断言；复跑确认红灯位置（旧 install/uninstall 仍退出 0） |
| SC-CMD-09 命令目录退场 | commands.test.mjs · test_SC_CMD_09_终端命令禁用与serve影响提示 | 预期不变（cli 三条计数 0、API 无 cli 组、serve 影响说明保留）；本轮把三条否定断言从 playwright toHaveCount 改为 DOM 计数观察 + node:assert 等价表达 | 断言机制修订：playwright 匹配器失败形态（ERR_TEST_FAILURE）不满足回执红灯核验对标准断言错误的要求，预期值与观测点均不变，用例仍为红灯 |
| 配置护栏 | config/package.test.mjs | bin/shebang 无规格变化 | 保留原用例，不为凑红灯改护栏 |
| SC-CLIBIN-02/03/04、SC-CMD-09（开发轮 2026-11-25） | 同上四例具名回调 | 规格与断言零变化：实现 SPEC-02 后复跑由红灯转绿 | 开发只改业务实现（旧 cli 入口退役桩、help 指引、命令目录组移除、文档迁移），四例文件与断言零改动 |

## 具体用例

### SPEC-01 标准目录安装

#### 正常流程

##### SC-CLIBIN-01 目录安装生成 atb 命令并跨目录执行真实源码（绿灯）

基线：另一目录与播种的临时看板项目（条目 README + 状态数据），安装前按命令名寻址 atb 返回 ENOENT。操作：对真实源码根执行 `npm install -g <仓库根> --prefix /mock/atb-prefix`（模拟 npm 公共命令面，真实源码根经 exclude 透传只读）。预期并已断言：安装退出 0；`lib/node_modules/agent-team-board` 是直指源码根的符号链接、bin/atb 为符号链接（源码零复制零改写）；从另一目录按命令名运行 help 退出 0 且输出用法主体（`atb —— 智能体团队看板 CLI`、`atb show <ID>`）；在临时项目运行 `atb show REQ-20261116-101 --json` 返回播种条目的原始 id/标题/状态/文档清单——输出全部来自真实 scripts/atb.mjs 的完整执行，未 mock 任何自研业务步骤。

#### 异常流程

##### SC-CLIBIN-05 卸载后命令失效且源码与项目数据保持不变（绿灯）

前置安装成功并在前缀 bin 预置无关命令文件。操作：`npm uninstall -g agent-team-board`。预期并已断言：卸载退出 0；包目录与 atb 链接被清理；再次按命令名寻址返回 ENOENT（命令失效）；无关命令文件逐字节保持、真实源码仍在、临时项目状态数据原样。独立观测位置为内存卷文件系统与真实盘源码，不依赖安装命令自己的返回值下结论。

##### SC-CLIBIN-06 依赖未准备或目标不可写的安装明确失败且零副作用（绿灯）

播种一个声明缺失依赖（missing-dep）的本地包。预期并已断言：安装非零退出、错误输出保留缺失依赖名，不生成命令链接或包目录；目标前缀落在不可写域时同样非零、保留原始错误且零产物。对应规格"依赖未准备好或 npm 无写权限时应保留 npm 原始错误，不伪报成功，不自行删除无关命令"——模拟 npm 对不可写目标以"只允许写内存域"明确拒绝，是该边界在本环境的原始错误形态。

### SPEC-02 自研安装器退役

#### 正常流程

##### SC-CLIBIN-02 用法给出本地目录安装指引（红灯）

从声明 CLI 入口执行 help，应正常输出用法主体，不包含 cli install/uninstall/status，包含 npm install -g 指引。本轮在"仍宣传 cli install"断言处失败。

```code-ref-js
{"path":"scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs","method":"test_SC_CLIBIN_02_用法不再宣传自研安装器并给出npm_install_g指引"}
```

##### SC-CMD-09 命令页旧组退场（红灯）

真实页面载入完成后，旧 cli 三条在页面及命令目录 API 均不存在，serve 影响说明保留。本轮 cli install 实际渲染 1 个、预期 0，在 node:assert 计数断言处红灯；后续 API 与 serve 说明断言待实现后继续验证。断言形态说明：否定断言用 DOM 计数 + node:assert 表达（预期值与观测点不变），因回执红灯核验要求标准断言错误形态。

```code-ref-js
{"path":"scripts/tests/ui/commands/commands.test.mjs","method":"test_SC_CMD_09_终端命令禁用与serve影响提示"}
```

#### 异常流程

##### SC-CLIBIN-03 旧安装入口零副作用（红灯）

目标 /mock/legacy-atb-bin 起初不存在，执行 cli install --to 该目录，应非零退出并给目录安装指引，链接和副作用目录均不存在。本轮旧逻辑退出 0，在非零断言处失败，已不再是缺失 lstat 环境错误；后续副作用断言不冒充已执行。

```code-ref-js
{"path":"scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs","method":"test_SC_CLIBIN_03_旧安装入口零副作用并给迁移指引"}
```

##### SC-CLIBIN-04 旧卸载/状态入口不碰无关文件（红灯）

假 home 的 .local/bin 播种 unrelated-tool，执行 cli uninstall 和 status，应均非零并指引目录安装，无关文件逐字节保持且无 atb 链接。本轮 uninstall 退出 0，首条业务断言失败；status 及后续文件断言尚未执行，不宣称这几项已覆盖通过。

```code-ref-js
{"path":"scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs","method":"test_SC_CLIBIN_04_卸载与状态旧入口同样退役且不碰无关文件"}
```

### SPEC-03 保持业务行为

现有 bin 指向、入口存在性、shebang 配置护栏通过；不登记绿灯源码引用。其他业务回归按启用的 litenvi 策略执行本单影响范围，不要求本轮运行无关全量，也不宣称全量通过。
