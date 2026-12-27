# 测试报告 — BUG-20261225-004 设置模块中的模块开关改为特性开关

- 时间：2026-12-25T06:01:05.211Z
- 执行者：worker-7kq2xm
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-004
- 上报时工作区 HEAD：7cfe2baa504105e8989b906a9f252a3c9b6f53aa

设置页分区入口与面板标题文案「模块开关」改为「特性开关」，英文复用既有词条 Feature flags 并删除死键 Module flags，内部标识（面板 id/开关选择器/存储键 atb.moduleFlags.build）与行为零改动；引入来源 REQ-20261219-004（d4c23af2b 照其 SPEC-04 字面落地造成同屏术语分叉）。验证：npm run lint 0 错误 0 警告；关联用例 19/19 绿（新增文案用例 2、受影响既有 5 文件 17 例中含 REQ 自有 6 例），settings.test.mjs 15/15 交叉；新增界面用例单跑 5 轮与同族并行 28/28 均绿

## 明细

（过程证据口径：已引入 litenvi-node，按 v2 只跑 lint 静态扫描与本单关联用例，退出码即证据；
覆盖率不在此自报，统一以「npm run test:coverage」（node --test --experimental-test-coverage）
内置报告与「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证（工作区实测，2026-12-25，均在条目工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-004 执行）

- 静态扫描：`npm run lint`（eslint . --max-warnings 0）退出码 0，0 错误 0 警告。
- 本单新增文案用例：`node --test scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs` 退出码 0，2/2 通过（SC-01 中文入口与面板标题逐字「特性开关」、旧名清零；SC-02 英文 Feature flags、Module flags 清零）。
- 受影响既有用例（断言旧文案的 5 个文件，随文案修订后转绿，断言本身不放宽）：
  - `node --test scripts/tests/ui/build/build-flag-beta-req-20261219-004.test.mjs` 退出码 0，2/2（EXPECT-03 回归守护）；
  - `node --test scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs` 退出码 0，4/4（SC-04 即本单 EXPECT-03 复现回归：经「特性开关」入口驱动开关切换即时生效）；
  - `node --test scripts/tests/ui/setting/project-dirs-panel-req-20261224-003.test.mjs` 退出码 0，4/4；
  - `node --test scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs` 退出码 0，3/3；
  - `node --test scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` 退出码 0，4/4。
- 存储键契约交叉验证：`node --test scripts/tests/ui/setting/settings.test.mjs` 退出码 0，15/15——以 `atb.moduleFlags.build` 为种子的既有用例全部通过，证明内部标识零改动。
- 新增界面用例稳定性复核（litenvi v2 要求）：单跑循环 5 轮每轮 2/2 全绿；与 ui/setting 同族 4 文件（project-dirs-panel / settings-homepage-offline / settings-layout / settings.test.mjs）并行一次 28/28 全绿。

### 未验证 / 未覆盖

- 全量 `npm test` 未跑（litenvi v2 口径只跑 lint 与本单关联用例）；合回落账前后系统会用同步后的代码复测本单关联用例并写进条目详情「自测报告」。
- 浏览器人工目验未做：两处文案改动经真实页面用例（SC-01 / SC-02）在真实页面 DOM 断言覆盖，等价于目验口径；如需目验可打开条目目录 `ui-demo.html` 或真实设置页核对。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T06:13:00.312Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-004 · 255db85a00c7bd4eee49fbb140293423f6d05c33 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T06:14:47.524Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-004 · 255db85a00c7bd4eee49fbb140293423f6d05c33 · `node --test --test-name-pattern ^(?:SC-01 设置页分区入口与面板标题为特性开关|SC-02 英文界面分区入口为 Feature flags)$ scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页分区入口与面板标题为特性开关
ok 2 - SC-02 英文界面分区入口为 Feature flags
````

- 2026-12-25T06:14:49.141Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-004 · 255db85a00c7bd4eee49fbb140293423f6d05c33 · `node --test --test-name-pattern ^(?:SC-04 设置页特性开关分区与切换立即生效)$ scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 设置页特性开关分区与切换立即生效
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T06:14:51.026Z · /Users/adichou/Documents/src/agent-team-board · f09e4a48840f7a12805003e2430caa9d4e63c7c4 · `node --test --test-name-pattern ^(?:SC-01 设置页分区入口与面板标题为特性开关|SC-02 英文界面分区入口为 Feature flags)$ scripts/tests/ui/setting/feature-flag-copy-bug-20261225-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页分区入口与面板标题为特性开关
ok 2 - SC-02 英文界面分区入口为 Feature flags
````

- 2026-12-25T06:14:52.735Z · /Users/adichou/Documents/src/agent-team-board · f09e4a48840f7a12805003e2430caa9d4e63c7c4 · `node --test --test-name-pattern ^(?:SC-04 设置页特性开关分区与切换立即生效)$ scripts/tests/ui/build/build-flag-default-req-20261219-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 设置页特性开关分区与切换立即生效
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-004/1798179180150-0b91a048`。
