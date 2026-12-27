# 测试报告 — BUG-20261220-013 清单对比默认规则识别不到真正的命令入口 scripts/atb.mjs：bin/atb 只是 Shell 包装器，默认规则不会顺着它往下追

- 时间：2026-12-21T14:10:49.468Z
- 执行者：dev-5
- 测试框架：node:test + litenvi-node（lite-board 黑盒经生产 HTTP 接口）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-013
- 上报时工作区 HEAD：25a03a2544e8ee6fca67aa8827249bf188645086

清单对比默认规则（release-inspect.f_jsRules）新增 Shell 包装器转发目标识别：bin 文件首行为 sh/bash 等 Shell 声明行时只认 exec node 的目标，按 $root/\${root} 指向包根解析，须为包内真实存在的 .js/.cjs/.mjs 才计入公开接口；解析不了保持现状并经 stack.notices 提示是哪个 bin 文件（识别成功静默、失败可见，按 README 界面设计口径，路线 B 讨论记录与之冲突处已在 design.md 实施记录注明）。本单 3 例红灯转绿；npm run lint 0 错 0 警；回归抽查 rules 13 例、req/add-files/released 12 例、config-scope 全绿；稳定性复核单跑 10 次与同族并行 23 例全过；真仓 bin/atb 形状核对可识别。引入来源 REQ-20261216-018。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:02:02.958Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-013 · 9312c571c99ba2a30caf375d7a5099205f13a3db · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:04:03.984Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-013 · 9312c571c99ba2a30caf375d7a5099205f13a3db · `node --test --test-name-pattern ^(?:SC-01 包装器转发目标默认进公开接口|SC-02 只认 exec node 的转发目标|SC-03 解析不了转发目标时保持现状并提示)$ scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 包装器转发目标默认进公开接口
ok 2 - SC-02 只认 exec node 的转发目标
ok 3 - SC-03 解析不了转发目标时保持现状并提示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:04:05.934Z · /Users/adichou/Documents/src/agent-team-board · 6575d2f0d36fd9a88eaf706a4f385f9412482080 · `node --test --test-name-pattern ^(?:SC-01 包装器转发目标默认进公开接口|SC-02 只认 exec node 的转发目标|SC-03 解析不了转发目标时保持现状并提示)$ scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 包装器转发目标默认进公开接口
ok 2 - SC-02 只认 exec node 的转发目标
ok 3 - SC-03 解析不了转发目标时保持现状并提示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-013/1797868922786-f5fff156`。
