# 测试报告 — REQ-20261216-003 AI 开发和 AI 分析的并发度支持在设置模块中设置。默认是 3，最高是 10，最低是 1

- 时间：2026-12-15T23:56:52.458Z
- 执行者：dev-v1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-003
- 上报时工作区 HEAD：a639265746f3c4bd96e4f43ee874cbe25dc9abc6

撤单重排后再次复工核验通过：实现维持前轮已入库现场零改动，工作区与 dev 同步。npm run lint 0 错 0 警；本单关联用例 SC-01～SC-10（4 个测试文件）全部通过；护栏 dev-loop-concurrency-req-20261212-001（开发侧缺省回退链）与 refine-loop-reset-bug-20261204-002（分析侧缺省门闸）复跑 6 例全过。无新问题。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:26:45.417Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-003 · 3e469f27fb1fa777677c06f03d438c6ff6f16ab2 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:28:26.571Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-003 · 3e469f27fb1fa777677c06f03d438c6ff6f16ab2 · `node --test --test-name-pattern ^(?:SC-01 设置页并发度配置块与默认值|SC-05 读取缺省与损坏形态回退三|SC-02 保存并发度并持久化回显|SC-03 服务契约拒绝非法并发度且不落盘|SC-04 局部提交一路另一路保値)$ scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页并发度配置块与默认值
ok 2 - SC-02 保存并发度并持久化回显
ok 3 - SC-03 服务契约拒绝非法并发度且不落盘
ok 4 - SC-04 局部提交一路另一路保値
ok 5 - SC-05 读取缺省与损坏形态回退三
````

- 2026-12-16T00:28:28.485Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-003 · 3e469f27fb1fa777677c06f03d438c6ff6f16ab2 · `node --test --test-name-pattern ^(?:SC-06 分析并发度为一时第二个领取被拒且核对报等待|SC-07 分析并发度为五时五个在途第六个被拒)$ scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 分析并发度为一时第二个领取被拒且核对报等待
ok 2 - SC-07 分析并发度为五时五个在途第六个被拒
````

- 2026-12-16T00:28:29.468Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-003 · 3e469f27fb1fa777677c06f03d438c6ff6f16ab2 · `node --test --test-name-pattern ^(?:SC-08 分析面板在途展示按设置值分母)$ scripts/tests/ui/tasks/refine-concurrency-display-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 分析面板在途展示按设置值分母
````

- 2026-12-16T00:28:30.578Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-003 · 3e469f27fb1fa777677c06f03d438c6ff6f16ab2 · `node --test --test-name-pattern ^(?:SC-09 开发并发度为十时核对与提示词按十|SC-10 开发并发度为一时串行领取且上报即合回)$ scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 开发并发度为十时核对与提示词按十
ok 2 - SC-10 开发并发度为一时串行领取且上报即合回
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:28:31.463Z · /Users/adichou/Documents/src/agent-team-board · 8f6d715376704d8f91c81d34c44c8e4dcb24f853 · `node --test --test-name-pattern ^(?:SC-01 设置页并发度配置块与默认值|SC-05 读取缺省与损坏形态回退三|SC-02 保存并发度并持久化回显|SC-03 服务契约拒绝非法并发度且不落盘|SC-04 局部提交一路另一路保値)$ scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页并发度配置块与默认值
ok 2 - SC-02 保存并发度并持久化回显
ok 3 - SC-03 服务契约拒绝非法并发度且不落盘
ok 4 - SC-04 局部提交一路另一路保値
ok 5 - SC-05 读取缺省与损坏形态回退三
````

- 2026-12-16T00:28:33.185Z · /Users/adichou/Documents/src/agent-team-board · 8f6d715376704d8f91c81d34c44c8e4dcb24f853 · `node --test --test-name-pattern ^(?:SC-06 分析并发度为一时第二个领取被拒且核对报等待|SC-07 分析并发度为五时五个在途第六个被拒)$ scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 分析并发度为一时第二个领取被拒且核对报等待
ok 2 - SC-07 分析并发度为五时五个在途第六个被拒
````

- 2026-12-16T00:28:34.155Z · /Users/adichou/Documents/src/agent-team-board · 8f6d715376704d8f91c81d34c44c8e4dcb24f853 · `node --test --test-name-pattern ^(?:SC-08 分析面板在途展示按设置值分母)$ scripts/tests/ui/tasks/refine-concurrency-display-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 分析面板在途展示按设置值分母
````

- 2026-12-16T00:28:35.225Z · /Users/adichou/Documents/src/agent-team-board · 8f6d715376704d8f91c81d34c44c8e4dcb24f853 · `node --test --test-name-pattern ^(?:SC-09 开发并发度为十时核对与提示词按十|SC-10 开发并发度为一时串行领取且上报即合回)$ scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 开发并发度为十时核对与提示词按十
ok 2 - SC-10 开发并发度为一时串行领取且上报即合回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-003/1797380805225-b5ef2178`。
