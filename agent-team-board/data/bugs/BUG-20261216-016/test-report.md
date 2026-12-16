# 测试报告 — BUG-20261216-016 新建版本功能不可用

- 时间：2026-12-16T18:49:30.022Z
- 执行者：dev-conflict-2
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-016
- 上报时工作区 HEAD：1b0f3b1ae2213c49b1e3bf93421c1fd39bbaa0d4

合回冲突已解决并重报（dev-conflict-2，沿用 run-20261217-1154）：撤销指向旧 dev 点的过期合并后对当前 dev（f1ff466a2）重新合并，build.js 冲突按整合契约保留两侧——本单锁清单收窄（移出 #bldNewBtn/#bldCreateBtn/#bldNewVersion 三个全局新建控件）+ dev 侧 REQ-20261216-015 详情入口不进锁清单与 BUG-20261216-017 展示层改动，合并提交 daf41bfd2。验证全绿：npm run lint 0 错 0 警（--max-warnings 0 退出码 0）；本单 3 例 build-new-version-usable-bug-20261216-016 3/3 绿；同族 release-plan-create-req-20261215-004 2/2 绿；整合加验 017 用例 4/4、015 用例 3/3 无回退。详见条目 test-report.md 第 2 轮。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:59:09.675Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-016 · fca61889f54d4c87fed5b1716a7764ebb2d5dbad · `npm run lint` · 通过（退出码 0）
- 2026-12-16T19:00:33.628Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-016 · fca61889f54d4c87fed5b1716a7764ebb2d5dbad · `node --test --test-name-pattern ^(?:SC-01 已发布版本选中时新建版本按钮可点且面板可打开|SC-02 已发布版本选中时面板输入生效且回车可直接创建|SC-03 已发布版本选中时按建议版本号直接创建成功)$ scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本选中时新建版本按钮可点且面板可打开
ok 2 - SC-02 已发布版本选中时面板输入生效且回车可直接创建
ok 3 - SC-03 已发布版本选中时按建议版本号直接创建成功
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T19:00:35.638Z · /Users/adichou/Documents/src/agent-team-board · 24588ab809fd8918801882359439584070264c22 · `node --test --test-name-pattern ^(?:SC-01 已发布版本选中时新建版本按钮可点且面板可打开|SC-02 已发布版本选中时面板输入生效且回车可直接创建|SC-03 已发布版本选中时按建议版本号直接创建成功)$ scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本选中时新建版本按钮可点且面板可打开
ok 2 - SC-02 已发布版本选中时面板输入生效且回车可直接创建
ok 3 - SC-03 已发布版本选中时按建议版本号直接创建成功
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-016/1797447549570-465d317d`。
