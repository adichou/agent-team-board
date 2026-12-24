# 测试报告 — BUG-20261224-003 合回前验证暂换 package.json 时只保留依赖段，改动测试脚本或写法登记键的条目其登记用例必败而无法合回

- 时间：2026-12-24T05:13:10.587Z
- 执行者：agent-team-board-BUG-20261224-003-r2
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-003
- 上报时工作区 HEAD：d30d9d9003d0469b8b6aced42c6a05400bf10bd7

复工复核通过：实现维持停放提交07f2fa38f（合成基座反转：工作区整体+dev版lint/pretest守卫键），SC-3夹具为分析修订版。lint 0错0警；SC-1～SC-3全绿3/3；回归38文件198例——35文件175例全绿，4个worktree-guard/main-guard文件23例因工作区布局缺espree环境问题失败（与基线同败，非本单致红）。引入来源BUG-20261223-003。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T05:13:10.919Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-003 · d30d9d9003d0469b8b6aced42c6a05400bf10bd7 · `npm run lint` · 通过（退出码 0）
- 2026-12-24T05:14:58.771Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-003 · d30d9d9003d0469b8b6aced42c6a05400bf10bd7 · `node --test --test-name-pattern ^(?:SC-01 改测试脚本的条目验证期间按工作区 scripts 核对并自动合回|SC-02 改写法登记键的条目验证期间按工作区登记键核对并自动合回|SC-03 改松 lint 的条目验证期间仍按 dev 版 lint 声明核对且 scripts\.test 保留工作区版)$ scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 改测试脚本的条目验证期间按工作区 scripts 核对并自动合回
ok 2 - SC-02 改写法登记键的条目验证期间按工作区登记键核对并自动合回
ok 3 - SC-03 改松 lint 的条目验证期间仍按 dev 版 lint 声明核对且 scripts.test 保留工作区版
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-24T05:14:59.978Z · /Users/adichou/Documents/src/agent-team-board · a15d8746157a756c4e484f19d5f142c6b1878f4b · `node --test --test-name-pattern ^(?:SC-01 改测试脚本的条目验证期间按工作区 scripts 核对并自动合回|SC-02 改写法登记键的条目验证期间按工作区登记键核对并自动合回|SC-03 改松 lint 的条目验证期间仍按 dev 版 lint 声明核对且 scripts\.test 保留工作区版)$ scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261224-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 改测试脚本的条目验证期间按工作区 scripts 核对并自动合回
ok 2 - SC-02 改写法登记键的条目验证期间按工作区登记键核对并自动合回
ok 3 - SC-03 改松 lint 的条目验证期间仍按 dev 版 lint 声明核对且 scripts.test 保留工作区版
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261224-003/1798089190823-6d4ba054`。
