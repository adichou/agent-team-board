# 测试报告 — BUG-20261213-002 批量开发合回后全量测试有 22 项失败

- 时间：2026-12-13T08:56:08.863Z
- 执行者：zcode-dev-1213-b
- 测试框架：Node.js test + ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-002
- 上报时工作区 HEAD：b6d5abaa9da68dc438a97fa23998383c1f928ae2

复工核验通过：lint 退出 0（0 错误 0 警告）；两份关联测试定向复测 14 项全部通过（atb-test-retire 8 项、skill-reorg 6 项）。复工同步 dev 在 skill-reorg 用例文件冲突：两侧为同语义已确认修订（按 REQ-20261211-011 迁出后布局断言），dev 侧 BUG-20261212-008（eb15c255）断言为超集，按 dev 版本解决（合并 41aa282a），无断言丢失；TEST-RETIRED-01 无编号修订随本单合回。引入来源未定位到单一源单，分类台账见 design.md。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T08:56:15.943Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-002 · b6d5abaa9da68dc438a97fa23998383c1f928ae2 · `npm run lint` · 通过（退出码 0）
- 2026-12-13T08:59:43.223Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-002 · b6d5abaa9da68dc438a97fa23998383c1f928ae2 · `node --test --test-name-pattern ^(?:TEST-RETIRED-01 atb test next给出下线说明且零副作用)$ scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - TEST-RETIRED-01 atb test next给出下线说明且零副作用
````

- 2026-12-13T08:59:43.608Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261213-002 · b6d5abaa9da68dc438a97fa23998383c1f928ae2 · `node --test --test-name-pattern ^(?:SC-02 目录结构与技术栈文件就位|SC-05 references 条件表述与测试规范抽取)$ scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 目录结构与技术栈文件就位
ok 2 - SC-05 references 条件表述与测试规范抽取
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T08:59:44.663Z · /Users/adichou/Documents/src/agent-team-board · e14a1b1fe8e6b939ccb3d3f494cf28777772f849 · `node --test --test-name-pattern ^(?:TEST-RETIRED-01 atb test next给出下线说明且零副作用)$ scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - TEST-RETIRED-01 atb test next给出下线说明且零副作用
````

- 2026-12-13T08:59:45.018Z · /Users/adichou/Documents/src/agent-team-board · e14a1b1fe8e6b939ccb3d3f494cf28777772f849 · `node --test --test-name-pattern ^(?:SC-02 目录结构与技术栈文件就位|SC-05 references 条件表述与测试规范抽取)$ scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 目录结构与技术栈文件就位
ok 2 - SC-05 references 条件表述与测试规范抽取
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261213-002/1797152175792-81c4135d`。
