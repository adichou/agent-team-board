# 测试报告 — BUG-20261219-012 npm pack 产物校验误报：prepack 钩子往 stdout 打印时 --json 输出解析失败

- 时间：2026-12-19T16:14:25.055Z
- 执行者：sess_subagent_agent_5a2adc83-a4ac-4878-ad01-c4a808f87f60
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-012
- 上报时工作区 HEAD：abcc53b63529d5f5f3a78cdc9b2f23806e6dea86

f_packToRunDir 改为从 stdout 末尾提取 pack JSON 数组并回退整段解析，prepack 噪声不再误报；解析不到 JSON 时报「输出不是 JSON」并附 stdout 片段，与包名/版本不符区分。SC-01/SC-02 转绿，lint 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T16:37:00.454Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-012 · abcc53b63529d5f5f3a78cdc9b2f23806e6dea86 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T16:38:28.719Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-012 · abcc53b63529d5f5f3a78cdc9b2f23806e6dea86 · `node --test --test-name-pattern ^(?:SC-01 prepack 输出混入 stdout 时打包校验仍通过|SC-02 输出非 JSON 时失败原因可区分并保留输出片段)$ scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 prepack 输出混入 stdout 时打包校验仍通过
ok 2 - SC-02 输出非 JSON 时失败原因可区分并保留输出片段
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T16:38:30.230Z · /Users/adichou/Documents/src/agent-team-board · 10484fd5fda49e6b1a58563bcf814e41af7f9c36 · `node --test --test-name-pattern ^(?:SC-01 prepack 输出混入 stdout 时打包校验仍通过|SC-02 输出非 JSON 时失败原因可区分并保留输出片段)$ scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 prepack 输出混入 stdout 时打包校验仍通过
ok 2 - SC-02 输出非 JSON 时失败原因可区分并保留输出片段
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-012/1797698220387-b0a98a07`。
