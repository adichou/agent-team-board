# 测试报告 — REQ-20261106-003 版本发布时，针对jis 项目，在 main 分支将 package.json 中的依赖引用从本地改为 npm 版本

- 时间：2026-11-28T11:43:44.657Z
- 执行者：zcode-batch-138-4
- 测试框架：未填写
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261106-003
- 上报时工作区 HEAD：70f7b2b4eec94474d3ffb416c1c0ca2d763b9de8

给 package.json 顶层加 npm 会忽略的 "//" 登记键：登记 atb-eslint-plugin、litenvi-node 两种依赖写法（开发态 file:../<包名>，发布态 0.1.0）、切换到发布态的五步操作与出错处置；仅改 package.json 一行，真实依赖分组与锁文件未变。本单 3 例由红转绿，同文件既有 2 例保持绿；npm run lint 退出 0。未新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T11:43:49.921Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261106-003 · 70f7b2b4eec94474d3ffb416c1c0ca2d763b9de8 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T11:43:56.846Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261106-003 · 70f7b2b4eec94474d3ffb416c1c0ca2d763b9de8 · `node --test --test-name-pattern ^(?:清单登记键预置生态依赖的开发态与发布态写法|清单登记与真实依赖字段保持一致|清单登记键含切换到发布态的操作步骤)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单登记键预置生态依赖的开发态与发布态写法
ok 2 - 清单登记键含切换到发布态的操作步骤
ok 3 - 清单登记与真实依赖字段保持一致
````


## 合回后复验

- 2026-11-28T11:43:57.178Z · /Users/adichou/Documents/src/agent-team-board · 7d97b7d18bb5567b8ce73dca7e6b7fba476110ec · `npm install` · 通过（退出码 0）

- 2026-11-28T11:43:57.614Z · /Users/adichou/Documents/src/agent-team-board · 7d97b7d18bb5567b8ce73dca7e6b7fba476110ec · `node --test --test-name-pattern ^(?:清单登记键预置生态依赖的开发态与发布态写法|清单登记与真实依赖字段保持一致|清单登记键含切换到发布态的操作步骤)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单登记键预置生态依赖的开发态与发布态写法
ok 2 - 清单登记键含切换到发布态的操作步骤
ok 3 - 清单登记与真实依赖字段保持一致
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261106-003/1795866229865-5c5aee58`。
