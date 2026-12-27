# 测试报告 — REQ-20261219-004 增加发布模块的特性开关，标准模式默认为关，调试模式默认为开

- 时间：2026-12-25T02:36:38.246Z
- 执行者：worker-k4t7
- 测试框架：Node.js（node:test + litenvi-node 假环境 + Playwright 真实页面）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261219-004
- 上报时工作区 HEAD：35f4441f9eea24188067230c12a027b17e68d0d2

复工解决 dev 同步合并冲突（scripts/web/app.js 设置分区演进注释两侧归并：项目目录第七类在先、模块开关第八类在后，并补分区演进总注释），实现与用例现场沿用已确认口径零改动；npm run lint 0 错误 0 警告，本单 6 例 node --test 6/6 通过，受影响既有用例 12 文件 86/86 通过（含合并 dev 后新增的项目目录分区共存场景）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 本轮（2026-12-25 复工轮 run-20261225-1417）已验证

本轮在认领时系统同步 dev 到工作区触发 `scripts/web/app.js` 一处合并冲突，解决方式为两侧注释归并（见总结）；实现与用例现场相对已确认口径（test-cases.md「分析确认记录（2026-12-25）」）零改动。以下验证均在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261219-004` 执行：

| 验证项 | 命令 | 范围 | 退出码 / 结果 |
| --- | --- | --- | --- |
| 静态检查 | `npm run lint`（`eslint . --max-warnings 0`） | 全项目（含同步并入 dev 后新增的项目目录分区相关改动） | 退出码 0，0 错误 0 警告 |
| 本单关联用例 | `node --test scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs` | SC-01～SC-06 共 6 例 | 退出码 0，6/6 通过 |
| 受影响既有用例 | `node --test`（test-cases.md 影响说明表 12 个文件一次并行） | 86 例（含合并冲突解决后的 `project.test.mjs` 22 例与 `site-nav.test.mjs`） | 退出码 0，86/86 通过 |

说明：本单 6 例引用块与登记逐字一致，本轮未新增用例、未改规格；稳定性复核沿用 2026-12-25 既有记录（单跑循环 + 同族并行全部通过），本轮无新增界面用例故不重复复核。

### 收尾状态（上报后核验）

- 上报：`atb report` 成功（run-20261225-1417），`agentCompletedAt` 已落账；回执 `run receipt --result reported` 核验通过（规格映射核对通过：README 5 项规格均有对应用例）。
- 合回：收口为「并发模式下延迟合回」——上报核验通过但本轮不立即提交，条目保持**开发中（in-progress）**；在途条目清零后由 `atb loop mergeback` 串行合回 dev，届时产生 doc / test / 业务分组提交并把条目自动置为已合入。提交 hash 待合回落账后经 `atb commit log REQ-20261219-004` 可查（当前仅条目创建 doc 提交 cc12719428）。
- 已验证 / 未验证 / 阻塞：实现与用例结果均已验证（上表）；「代码合回 dev + 状态置为已合入 + 分组提交 hash」未完成（延迟合回待调度串行执行，非本单阻塞项）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T02:50:01.256Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261219-004 · 35f4441f9eea24188067230c12a027b17e68d0d2 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T02:54:18.970Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261219-004 · 35f4441f9eea24188067230c12a027b17e68d0d2 · `node --test --test-name-pattern ^(?:SC-01 标准模式默认关：导航无发布页签|SC-03 开关关闭时 view=build 深链回落需求模块|SC-04 设置页模块开关分区与切换立即生效|SC-05 显式开启持久化：刷新后仍生效)$ scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 标准模式默认关：导航无发布页签
ok 2 - SC-03 开关关闭时 view=build 深链回落需求模块
ok 3 - SC-04 设置页模块开关分区与切换立即生效
ok 4 - SC-05 显式开启持久化：刷新后仍生效
````

- 2026-12-25T02:54:22.541Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261219-004 · 35f4441f9eea24188067230c12a027b17e68d0d2 · `node --test --test-name-pattern ^(?:SC-02 调试模式默认开：页签在位且开关默认勾选|SC-06 调试模式显式关闭：立即生效且刷新后持久)$ scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 调试模式默认开：页签在位且开关默认勾选
ok 2 - SC-06 调试模式显式关闭：立即生效且刷新后持久
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T02:54:57.339Z · /Users/adichou/Documents/src/agent-team-board · d4c23af2b96ddc46323a0e4359494e251114ac67 · `node --test --test-name-pattern ^(?:SC-01 标准模式默认关：导航无发布页签|SC-03 开关关闭时 view=build 深链回落需求模块|SC-04 设置页模块开关分区与切换立即生效|SC-05 显式开启持久化：刷新后仍生效)$ scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 标准模式默认关：导航无发布页签
ok 2 - SC-03 开关关闭时 view=build 深链回落需求模块
ok 3 - SC-04 设置页模块开关分区与切换立即生效
ok 4 - SC-05 显式开启持久化：刷新后仍生效
````

- 2026-12-25T02:55:03.846Z · /Users/adichou/Documents/src/agent-team-board · d4c23af2b96ddc46323a0e4359494e251114ac67 · `node --test --test-name-pattern ^(?:SC-02 调试模式默认开：页签在位且开关默认勾选|SC-06 调试模式显式关闭：立即生效且刷新后持久)$ scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 调试模式默认开：页签在位且开关默认勾选
ok 2 - SC-06 调试模式显式关闭：立即生效且刷新后持久
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261219-004/1798167000944-c7ce2539`。
