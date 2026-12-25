# 测试报告 — REQ-20261224-003 受保护目录应该合并到项目目录的配置中

- 时间：2026-12-24T19:26:53.198Z
- 执行者：agent-team-board-dev-3
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261224-003
- 上报时工作区 HEAD：544798943586e9036569c690d390507938b61553

设置页新增「项目目录」面板（settings-dirs，七类分区、插在任务流程之后），受保护路径只读分区自任务流程面板整体迁入并保持展示与恰一次读取（设置两阶段渲染下只在就绪阶段发起读取）；任务流程面板原分区移除；i18n 两语言同步（项目目录 / Project directories 及面板说明句）。lint 0 错误 0 警告；本单用例 4/4 绿（SC-01~04），修订既有用例 protected-paths 4/4、homepage-offline 3/3、settings-layout 4/4，i18n 用例 7/7 绿；稳定性复核：新用例单跑循环 5 遍全过、与同族 3 文件并行一次 15/15 全过。

## 明细

（v2 口径：litenvi 开启，证据 = lint 退出码 + 本单关联用例退出码；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 验证环境

- 工作区：`/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261224-003`（分支 `atb/REQ-20261224-003`，含 dev 同步合并）
- 本单改动：`scripts/web/app.js`（新增「项目目录」面板与 `f_projectDirsPanelHtml`，受保护路径分区迁入、任务流程面板原分区移除，读取只在设置就绪阶段发起）、`scripts/web/i18n.js`（新增「项目目录 / Project directories」与面板说明句两语言词条）
- 用例：新用例 4 条已在分析阶段登记（`scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs`，test-cases.md SC-01～SC-04）；开发阶段零新增用例，按规格直接修订的 3 个既有用例文件随上一轮登记提交落盘

### 验证结果（已验证）

| 命令 | 范围 | 退出码 | 结果 |
| --- | --- | --- | --- |
| `npm run lint`（eslint . --max-warnings 0） | 全仓静态扫描（实现定稿后复跑） | 0 | 0 错误 0 警告 |
| `node --test scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs` | 本单 SC-01～SC-04 | 0 | 4/4 通过 |
| `node --test scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs` | 修订用例（BUG-20261224-004 四形态随迁移） | 0 | 4/4 通过 |
| `node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs` | 修订用例（七类导航 + Project directories） | 0 | 3/3 通过 |
| `node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` | 修订用例（面板切换草稿保留、计数 7） | 0 | 4/4 通过 |
| `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` + `node --test scripts/tests/ui/setting/i18n-toast.test.mjs` | i18n 接线与文案（词条改动回归） | 0 | 4/4 + 3/3 通过 |

开发中发现并修复一处实现问题后复测：设置渲染分两阶段（加载骨架 → 就绪重绘），分区迁入面板后若两阶段都发起读取会变成 2 次请求（SC-02/03/04 红灯暴露「2 !== 1」）；已按迁移前口径改为只在就绪阶段发起读取（`deferFetch`），复测四例全绿。

### 稳定性复核（新增界面用例，两种跑法均通过）

- 单跑循环：`node --test scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs` 连续 5 遍全部通过（每遍 4/4）。
- 同族并行：与本单修订的相邻同族 3 个文件（protected-paths-settings-render、settings-homepage-offline、settings-layout）合并一次运行，15/15 全部通过。

### 未验证 / 阻塞项

- 无阻塞。UC-01（清单损坏 / 读取失败形态）与 UC-02（收口拦截与清单存储）按 test-cases.md 声明分别由修订后的 BUG-20261224-004 用例与 REQ-20261220-004 既有用例回归保障，本轮随修订用例跑绿；本单未触碰数据面（`scripts/lib/protected-paths.mjs` 未改动）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T23:17:58.691Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261224-003 · 40dabcb0e9ca2091efcbfa2c8256be4be3078f7c · `npm run lint` · 通过（退出码 0）
- 2026-12-24T23:37:23.902Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261224-003 · 40dabcb0e9ca2091efcbfa2c8256be4be3078f7c · `node --test --test-name-pattern ^(?:SC-01 设置导航新增项目目录面板且默认面板不变|SC-02 受保护路径分类在项目目录面板展示清单与模式|SC-03 任务流程面板不再渲染受保护路径分区|SC-04 项目目录面板内未配置提示与只读形态)$ scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置导航新增项目目录面板且默认面板不变
ok 2 - SC-02 受保护路径分类在项目目录面板展示清单与模式
ok 3 - SC-03 任务流程面板不再渲染受保护路径分区
ok 4 - SC-04 项目目录面板内未配置提示与只读形态
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T02:12:52.786Z · /Users/adichou/Documents/src/agent-team-board · 4800e74ec8c22faab3cf720e489fe9420ecdf739 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T02:16:49.667Z · /Users/adichou/Documents/src/agent-team-board · 4800e74ec8c22faab3cf720e489fe9420ecdf739 · `node --test --test-name-pattern ^(?:SC-01 设置导航新增项目目录面板且默认面板不变|SC-02 受保护路径分类在项目目录面板展示清单与模式|SC-03 任务流程面板不再渲染受保护路径分区|SC-04 项目目录面板内未配置提示与只读形态)$ scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置导航新增项目目录面板且默认面板不变
ok 2 - SC-02 受保护路径分类在项目目录面板展示清单与模式
ok 3 - SC-03 任务流程面板不再渲染受保护路径分区
ok 4 - SC-04 项目目录面板内未配置提示与只读形态
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261224-003/1798154277942-c611c1a2`。
