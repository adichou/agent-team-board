# 测试报告 — BUG-20261129-010 需求抽屉栏界面不需要展示git 提交号

- 时间：2026-11-29T15:47:12.914Z
- 执行者：zcode-batch-156-1
- 测试框架：node:test + Playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-010
- 上报时工作区 HEAD：0139d361b50b0a15b23e018b674f4dd7ac0c99dd

列表卡片不再展示 Git 短提交号：f_commitBadgeHtml 在名下有关联提交时返回空，卡片只保留「未提交」标记与重试按钮；详情抽屉「提交状态」行、服务端提交索引与轮询不变。修复前本单 5 例红灯，修复后本单+修订的 3 个文件共 18 例通过，守护用例 4 例通过；npm run lint 退出码 0。未测量覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T15:47:18.335Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-010 · 0139d361b50b0a15b23e018b674f4dd7ac0c99dd · `npm run lint` · 通过（退出码 0）
- 2026-11-29T15:47:33.212Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-010 · 0139d361b50b0a15b23e018b674f4dd7ac0c99dd · `node --test --test-name-pattern ^(?:SC-01 待测试档需求卡片不再出现提交号（多条关联提交）|SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交）|SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号|SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」|SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号)$ scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 待测试档需求卡片不再出现提交号（多条关联提交）
ok 2 - SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交）
ok 3 - SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号
ok 4 - SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」
ok 5 - SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号
````

- 2026-11-29T15:47:56.811Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-010 · 0139d361b50b0a15b23e018b674f4dd7ac0c99dd · `node --test --test-name-pattern ^(?:SC-REQ-ASSOC-02 关联 Git 提交号展示及复制)$ scripts/tests/ui/requirements/requirements-associations.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-ASSOC-02 关联 Git 提交号展示及复制
````

- 2026-11-29T15:47:58.044Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-010 · 0139d361b50b0a15b23e018b674f4dd7ac0c99dd · `node --test --test-name-pattern ^(?:SC-BATCH-COMMIT-04 已完成条目关联提交不在卡片直显短号)$ scripts/tests/ui/batch/batch-commit-retire.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BATCH-COMMIT-04 已完成条目关联提交不在卡片直显短号
````

- 2026-11-29T15:47:59.724Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-010 · 0139d361b50b0a15b23e018b674f4dd7ac0c99dd · `node --test --test-name-pattern ^(?:SC-PROJECT-24 提交索引轮询联动与签名剪枝)$ scripts/tests/ui/project/project-init.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-24 提交索引轮询联动与签名剪枝
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T15:48:03.769Z · /Users/adichou/Documents/src/agent-team-board · 3c2201655f826309da39199906c1a14784d3bce3 · `node --test --test-name-pattern ^(?:SC-01 待测试档需求卡片不再出现提交号（多条关联提交）|SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交）|SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号|SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」|SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号)$ scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 待测试档需求卡片不再出现提交号（多条关联提交）
ok 2 - SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交）
ok 3 - SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号
ok 4 - SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」
ok 5 - SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号
````

- 2026-11-29T15:48:27.134Z · /Users/adichou/Documents/src/agent-team-board · 3c2201655f826309da39199906c1a14784d3bce3 · `node --test --test-name-pattern ^(?:SC-REQ-ASSOC-02 关联 Git 提交号展示及复制)$ scripts/tests/ui/requirements/requirements-associations.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-ASSOC-02 关联 Git 提交号展示及复制
````

- 2026-11-29T15:48:28.262Z · /Users/adichou/Documents/src/agent-team-board · 3c2201655f826309da39199906c1a14784d3bce3 · `node --test --test-name-pattern ^(?:SC-BATCH-COMMIT-04 已完成条目关联提交不在卡片直显短号)$ scripts/tests/ui/batch/batch-commit-retire.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BATCH-COMMIT-04 已完成条目关联提交不在卡片直显短号
````

- 2026-11-29T15:48:29.352Z · /Users/adichou/Documents/src/agent-team-board · 3c2201655f826309da39199906c1a14784d3bce3 · `node --test --test-name-pattern ^(?:SC-PROJECT-24 提交索引轮询联动与签名剪枝)$ scripts/tests/ui/project/project-init.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-24 提交索引轮询联动与签名剪枝
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261129-010/1795967238229-099e7d44`。
