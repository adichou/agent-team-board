# 测试报告 — REQ-20261216-016 清单对比改为左文件列表、右差异详情布局，并去掉行内冗余文字

- 时间：2026-12-16T10:56:05.687Z
- 执行者：dev-5
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-016
- 上报时工作区 HEAD：fedddce4179394349acebeed1e2390875b18ca7c

清单对比改为左文件列表+右差异详情分栏：文件行只带 A/M/D 徽标（去行内冗余文字），路径目录淡色、文件名正常色；右栏未选文件显示提示、读取失败可重试，成功后接 diff-view.js 语义渲染（行号/增删着色/字符级高亮/+N−N 统计）；左栏约 24% 宽（200–320px）可折叠分组，窄屏堆叠；文案中英同步。开发新增 4 例界面用例已登记 test-cases.md，npm run lint 0 错 0 警，新用例单跑 5 轮全过、与同族 build 用例并行 22/22 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:26:17.730Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-016 · d76a164842b6dc02f4d55869523fafa66c8e4bbd · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:28:12.562Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-016 · d76a164842b6dc02f4d55869523fafa66c8e4bbd · `node --test --test-name-pattern ^(?:SC-02 点选文件右栏语义渲染差异|SC-01 左列表右详情布局、徽标去行内文字与目录淡色|SC-03 分组折叠与切换选中文件|SC-04 差异读取失败显示错误与重试恢复)$ scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 左列表右详情布局、徽标去行内文字与目录淡色
ok 2 - SC-02 点选文件右栏语义渲染差异
ok 3 - SC-03 分组折叠与切换选中文件
ok 4 - SC-04 差异读取失败显示错误与重试恢复
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T12:28:15.864Z · /Users/adichou/Documents/src/agent-team-board · 8957ce32367bf7c3ce60b066f2bc970864a362c2 · `node --test --test-name-pattern ^(?:SC-02 点选文件右栏语义渲染差异|SC-01 左列表右详情布局、徽标去行内文字与目录淡色|SC-03 分组折叠与切换选中文件|SC-04 差异读取失败显示错误与重试恢复)$ scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 左列表右详情布局、徽标去行内文字与目录淡色
ok 2 - SC-02 点选文件右栏语义渲染差异
ok 3 - SC-03 分组折叠与切换选中文件
ok 4 - SC-04 差异读取失败显示错误与重试恢复
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-016/1797423977580-7adbd743`。
