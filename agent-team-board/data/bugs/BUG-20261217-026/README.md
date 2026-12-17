# BUG-20261217-026 看板验证子进程继承了 ATB_DIR 环境变量，带 ATB_DIR 上报时合回前验证误报关联用例失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T15:12:47.612Z
- 引入来源：环境继承由 REQ-20261127-002 引入（提交 622e9c841 新建 scripts/lib/worktree-verification.mjs 时即以 `{ ...process.env }` 原样继承并只清理 `NODE_TEST_CONTEXT`；异步版同款写法经 BUG-20261202-007 扩展）；`ATB_DIR` 短路为项目初建既有口径（初建大提交 6f2ead600 起存在于板根解析，现行 `i_dataDirFrom` 位置经 REQ-20261031-001 重构迁移落定）。两段各自无缺陷，组合后在「带 ATB_DIR 上报」场景暴露误报。

## 问题现象

合回前验证（scripts/lib/worktree-verification.mjs 的 `i_closeoutCommand` / `f_closeoutCommandAsync`）启动测试子进程时，用 `{ ...process.env }` 原样继承当前进程的全部环境变量，只删除了 `NODE_TEST_CONTEXT` 一项。

在独立工作区里执行 `atb report` 必须带 `ATB_DIR=<主仓>/agent-team-board`（工作区只有源码检出，没有本地看板数据目录，CLI 靠这个变量找到板根）。此时被测的项目 CLI / 看板服务在内存夹具世界里，板根解析入口 `i_dataDirFrom`（scripts/lib/core-base.mjs）首行对 `ATB_DIR` 无条件短路——只要环境里有 `ATB_DIR` 就把板根解析到它指向的目录。于是验证子进程继承到 `ATB_DIR` 后，把板根解析到主仓真实看板目录，夹具里播种的条目与运行账本全部不可见，关联用例因此失败（2026-12-17 REQ-20261212-004 收口实测：SC-CR-01 cron-run-trigger「运行账本应落盘」Expected 1 Received 0、SC-07 dev-loop-fulltest-rerun 装配断言「上报周期应成功」两条失败；去掉 `ATB_DIR` 即全绿）。同一处已有删除 `NODE_TEST_CONTEXT` 的同类清理，`ATB_DIR` 应一并清理。

已核实：经看板面板发起的合回重试不带该变量，不受影响；主仓真实看板数据未被污染（失败只发生在内存夹具世界内的用例断言，不产生对真实板根的业务写入）。

## 复现步骤

1. 准备环境：本仓库 dev 分支，Node 项目已引入 litenvi-node；AI 开发条目（如 REQ-20261212-004）已认领，工作区检出在 `<仓库上级目录>/agent-team-board-worktrees/<条目编号>/`（工作区无本地看板数据目录）。
2. 在工作区里带环境变量执行上报：`ATB_DIR=<主仓>/agent-team-board node scripts/atb.mjs report <条目ID> --framework "node --test" --summary "..." --by <会话> --run <RUN-ID>`（不带 `ATB_DIR` 时 report 会因找不到板根而失败，所以这一步必须带）。
3. 观察上报输出与条目 test-report.md：合回前验证阶段的登记关联用例失败（如 SC-CR-01「运行账本应落盘」Expected 1 Received 0、SC-07 装配断言「上报周期应成功」），失败原因不是用例本身有缺陷，而是被测 CLI 在验证子进程里把板根解析到了 `ATB_DIR` 指向的主仓真实看板目录，夹具条目与运行账本不可见。
4. 对照：同样步骤去掉 `ATB_DIR` 前缀（在其他具备板根解析条件的环境，如主仓目录或看板面板发起的合回重试）执行，全部用例通过——证明失败由继承的 `ATB_DIR` 引起。

## 预期行为

- **EXPECT-01** 同步入口（CLI report / loop mergeback）的验证子进程不继承 ATB_DIR：带 `ATB_DIR` 上报时，同步执行面组装的验证子进程环境不含该键；合回后复验走同一对函数一并覆盖；其他环境变量照常继承（如 `PATH`），`NODE_TEST_CONTEXT` 既有清理口径保持，验证命令参数与执行目录不变；修复后带 `ATB_DIR` 上报的合回前验证不再把被测世界解析到真实板根，登记关联用例按夹具世界正常执行、不再误报失败。
- **EXPECT-02** 异步入口（看板面板确认并继续 / 定时补做）同样不继承 ATB_DIR：即使服务进程环境带了该变量，`spawn` 执行面组装的验证子进程环境同样不含该键；其余继承与不变量同 EXPECT-01。
- **EXPECT-03** 不带 ATB_DIR 时行为不变：外层环境本就不带该变量时（看板面板正常发起的合回重试、主仓目录常规上报），验证子进程环境照旧不含该键，合回验证的行为与结果与现状一致。

### EXPECT-01 同步入口（CLI report / loop mergeback）的验证子进程不继承 ATB_DIR

带 `ATB_DIR` 上报时，`atb report` 收口合回（同步执行面 `i_closeoutCommand` → `spawnSync`）组装的验证子进程环境不含 `ATB_DIR`（与既有 `NODE_TEST_CONTEXT` 同类清理）；合回后复验走同一对函数，一并覆盖。其他环境变量照常继承（如 `PATH`），`NODE_TEST_CONTEXT` 的既有清理口径保持，验证命令的参数与执行目录不变。修复后，带 `ATB_DIR` 上报的合回前验证不再把被测世界解析到真实板根，登记关联用例按夹具世界正常执行、不再误报失败。

### EXPECT-02 异步入口（看板面板确认并继续 / 定时补做）同样不继承 ATB_DIR

经看板面板「确认并继续」重试合回（服务端后台执行面 `f_closeoutCommandAsync` → `spawn`）时，即使服务进程环境带了 `ATB_DIR`，组装的验证子进程环境同样不含 `ATB_DIR`；其余继承与不变量同 EXPECT-01。

### EXPECT-03 不带 ATB_DIR 时行为不变

外层环境本就不带 `ATB_DIR` 时（看板面板正常发起的合回重试、主仓目录常规上报），验证子进程环境照旧不含该键，合回验证的行为与结果与现状一致（清理一个不存在的键不产生任何副作用）。

### 界面展示

不涉及界面改动：本单只调整验证子进程的环境组装（scripts/lib/worktree-verification.mjs 两处命令组装的 `delete env.ATB_DIR`），不涉及任何界面改动；正文提到的「看板面板」「确认并继续」只是既有功能入口的名称，本单不改动它们的界面。
