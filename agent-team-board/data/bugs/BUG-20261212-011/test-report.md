# 测试报告 — BUG-20261212-011 ATB 给条目工作区建的 node_modules 软链接未被忽略：会被提交进分支并卡住合回

- 时间：2026-12-12T20:37:41.920Z
- 执行者：zcode-dev-1213-14
- 测试框架：node:test + @playwright/test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-011
- 上报时工作区 HEAD：712ac7f0bba01756d881253f9d0d3b5b3d6ed5a1

复工单：复用停放工作区，实现已在开发轮（run-202613-989）落地——worktree.mjs 依赖链接移到工作区存放根（方案 B）、confirms.mjs 新增 non-regular-file 归类含 i18n 双语词条、style.css 红色警示组、源单 REQ-20261125-005 SPEC-01 与其 SC-01 同步修订为上一级链接口径。本轮验证：本单 CLI 用例 4/4 绿、SC-05 1/1 绿（定稿轮补 summary 展开读取后）、源单生命周期 69/69 绿、i18n 回归 33/33 绿、npm run lint 0 错 0 警告。护栏 SC-02/03/04 系分析轮（run-202613-014932-5255）编写、按「护栏用例不登记」口径有意不登记。引入来源：REQ-20261125-005（独立工作区在工作区内建 node_modules 软链接，未被带斜杠忽略规则匹配，被 git add -A 收编后卡住合回）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T20:37:46.430Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-011 · 712ac7f0bba01756d881253f9d0d3b5b3d6ed5a1 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T20:39:22.198Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-011 · 712ac7f0bba01756d881253f9d0d3b5b3d6ed5a1 · `node --test --test-name-pattern ^(?:SC-01 认领创建的依赖链接位于工作区上一级，工作区内不再出现 node_modules)$ scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 认领创建的依赖链接位于工作区上一级，工作区内不再出现 node_modules
````

- 2026-12-12T20:39:22.394Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-011 · 712ac7f0bba01756d881253f9d0d3b5b3d6ed5a1 · `node --test --test-name-pattern ^(?:SC-05 依赖软链接合回失败时面板归类给出恢复步骤)$ scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 依赖软链接合回失败时面板归类给出恢复步骤
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T20:39:24.101Z · /Users/adichou/Documents/src/agent-team-board · df86264405b8b6d480fef42b24f30ba9403b8e48 · `node --test --test-name-pattern ^(?:SC-01 认领创建的依赖链接位于工作区上一级，工作区内不再出现 node_modules)$ scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 认领创建的依赖链接位于工作区上一级，工作区内不再出现 node_modules
````

- 2026-12-12T20:39:24.286Z · /Users/adichou/Documents/src/agent-team-board · df86264405b8b6d480fef42b24f30ba9403b8e48 · `node --test --test-name-pattern ^(?:SC-05 依赖软链接合回失败时面板归类给出恢复步骤)$ scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 依赖软链接合回失败时面板归类给出恢复步骤
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-011/1797107866343-a1c0594a`。
