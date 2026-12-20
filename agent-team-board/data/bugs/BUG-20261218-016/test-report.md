# 测试报告 — BUG-20261218-016 发布流程 dev 全量测试步的依赖安装会冲掉本地调试链接且不恢复

- 时间：2026-12-18T19:37:39.260Z
- 执行者：dev-loop-32
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-016
- 上报时工作区 HEAD：df75f284ba15a17f7e8b3187e5af5b009edf0c29

复工续跑：dev 全量测试步接入调试依赖恢复（安装前 i_depDebugView 记录清单，本步全部 npm 命令结束后 i_applyDepDebug 单条恢复并回读校验；安装/测试失败路径同样恢复；恢复失败点名库并使该步失败不当作通过）。复核修订后用例：本单关联 4 例全通过（4 pass / 0 fail），lint 0 错 0 警；界面稳定性复核单跑循环 10 次全通过、与同族 release-run-steps 并行 7/7 通过。引入来源 REQ-20261215-004。

## 明细

本单为复工续做：实现此前已完成并停在本条目工作区（scripts/lib/build-publish.mjs 的 f_devTestStep 已接入 i_depDebugView / i_applyDepDebug），用例已由分析轮修订（夹具替身钩子改同步、顺序断言改单次快照内定位）。本轮按 v2 口径只跑 lint 静态扫描与本单关联用例复核转绿，未改实现与用例断言。已验证 / 未验证 / 阻塞项区分如下。

### 已验证（2026-12-19 实跑，工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-016）

1. 本单关联用例：`node --test scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs` → 4 tests / 4 pass / 0 fail（退出码 0）。四条用例与预期行为对应：SC-01（EXPECT-01 测试通过后自动恢复，恢复单条命令带齐两库且晚于最后一次 npm test）、SC-02（EXPECT-02 测试失败重跑仍失败时同样恢复、失败结论不变）、SC-04（EXPECT-02 安装失败（npm ci 非零）时同样恢复）、SC-03（EXPECT-03 恢复失败（开发目录缺失残链）时点名 demo-lib-a、该步不当作通过、之后步骤未执行）。
2. lint 静态扫描：`npx eslint scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs scripts/lib/build-publish.mjs --max-warnings 0` → 0 错 0 警（退出码 0）。
3. 界面用例稳定性复核（v2 口径，两种跑法均记录）：
   - 单跑循环：本单测试文件顺序单跑 10 遍，10/10 全部通过（退出码 0）。
   - 同族并行：与本单同目录同族发布流程用例 `release-run-steps-req-20261215-004.test.mjs` 同一 node --test 进程并行跑一次 → 7 tests / 7 pass / 0 fail（退出码 0，含本单 4 例与同族 3 例）。
   - 结论：单跑与并行两种跑法全部通过，无稳定性问题。
4. 用例登记人工核对（复工混线场景，report 提示需人工核对的项）：测试文件 4 个具名回调 testDevTestRestoresDebugLinksAfterPass / testRestoresDebugLinksWhenTestFails / testRestoreFailureFailsStepAndStopsPublish / testRestoresDebugLinksWhenInstallFails 与 test-cases.md 的 SC-01～SC-04 code-ref-js 登记逐条一致，无遗漏；文件内无 only / skip / todo 遗留。
5. README 无带编号规格（预期行为以 EXPECT-01～04 条目表述），report 按口径未做规格映射核对；test-cases.md 已按 EXPECT 编号逐条对应并登记用例引用，EXPECT-04 为护栏口径（豁免说明已写在用例文档）。

### 未验证

- 全量测试未跑（v2 口径：只跑 lint 与本单关联用例；合回前系统会自动复测本单关联用例）。
- 安装超时 / 测试超时形态未设用例（与对应非零退出走同一失败恢复分支，lite 命令边界造不出真实超时时序，见 test-cases.md「未覆盖范围」）。
- 覆盖率未自报（统一以 npm run test:coverage 内置报告与「代码检视」页为准）。

### 阻塞项

- 无。

（过程证据口径：本单验证以 lint 与本单关联用例退出码为证据；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:17:39.438Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-016 · fac62f309990777f96e705108822b26d762a367b · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:19:08.036Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-016 · fac62f309990777f96e705108822b26d762a367b · `node --test --test-name-pattern ^(?:SC-01 dev 全量测试通过后自动恢复调试链接且恢复在测试之后|SC-02 测试失败时同样恢复调试链接|SC-04 安装失败时同样恢复调试链接|SC-03 恢复失败时点名库且该步不当作通过)$ scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 dev 全量测试通过后自动恢复调试链接且恢复在测试之后
ok 2 - SC-02 测试失败时同样恢复调试链接
ok 3 - SC-03 恢复失败时点名库且该步不当作通过
ok 4 - SC-04 安装失败时同样恢复调试链接
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:19:09.923Z · /Users/adichou/Documents/src/agent-team-board · 40974b3e7a08d53456a92ab28be482eb84278d1f · `node --test --test-name-pattern ^(?:SC-01 dev 全量测试通过后自动恢复调试链接且恢复在测试之后|SC-02 测试失败时同样恢复调试链接|SC-04 安装失败时同样恢复调试链接|SC-03 恢复失败时点名库且该步不当作通过)$ scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 dev 全量测试通过后自动恢复调试链接且恢复在测试之后
ok 2 - SC-02 测试失败时同样恢复调试链接
ok 3 - SC-03 恢复失败时点名库且该步不当作通过
ok 4 - SC-04 安装失败时同样恢复调试链接
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-016/1797625059278-6b50be47`。
