# 测试报告 — REQ-20261201-005 删除已隐藏的讨论（含条目讨论纪要）、文件、营销、发布、增长数据各模块的代码、文档和测试用例

- 时间：2026-12-02T00:52:40.406Z
- 执行者：zcode-exec-loop-1202
- 测试框架：node:test（litenvi lite 链 + 命令钩子；lint 零诊断）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-005
- 上报时工作区 HEAD：1cc04681cfa0c4e544882ec94615e1d0186581cc

四隐藏模块（讨论含讨论纪要、文件、营销、发布、增长数据）代码、路由、CLI、前端、使用文档删除完成：六域接口 404、atb oncall 与 disc 子命令未知命令报错、发布包白名单内 19 个模块文件不复存在、SKILL.md 布局树清理，本单 4 例红灯全部转绿；内测流程保留（release-store 与 release-apple 迁名 beta-store 与 beta-apple 并裁剪为内测消费面，SC-08 内测推送回归通过），共享设施（附件读取、搜索文件桶、官网仓库设置、块标注装饰）保留。修 4 个既有用例文件（删讨论引用三例、裁讨论形态分支，断言未放宽）；lint 触及 15 文件零诊断；关联回归 project 22 例、commands 14 例、site 6 例、drawer 与 tab 与 associations 20 例、SC-08 全绿。build-beta-boundary 套件在认领基线即失败，属 dev 既有问题非本单引入，未计入本单验证范围。未跑全量，未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T02:49:01.679Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-005 · a95598ec71599b890a21748ff92bbf22ec77e66d · `npm run lint` · 通过（退出码 0）
- 2026-12-02T02:49:58.924Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-005 · a95598ec71599b890a21748ff92bbf22ec77e66d · `node --test --test-name-pattern ^(?:SC-HIDDEN-API-01 发布模块接口删除返回404|SC-HIDDEN-API-02 讨论与工单接口删除返回404|SC-HIDDEN-API-03 营销与增长接口删除返回404)$ scripts/tests/ui/site/hidden-modules-req-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-HIDDEN-API-01 发布模块接口删除返回404
ok 2 - SC-HIDDEN-API-02 讨论与工单接口删除返回404
ok 3 - SC-HIDDEN-API-03 营销与增长接口删除返回404
````

- 2026-12-02T02:50:00.155Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-005 · a95598ec71599b890a21748ff92bbf22ec77e66d · `node --test --test-name-pattern ^(?:SC-HIDDEN-CLI-01 工单与讨论子命令及模块文件删除)$ scripts/tests/bin/commands/hidden-modules-req-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-HIDDEN-CLI-01 工单与讨论子命令及模块文件删除
````

- 2026-12-02T02:50:00.359Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-005 · a95598ec71599b890a21748ff92bbf22ec77e66d · `node --test --test-name-pattern ^(?:SC-HIDDEN-DOC-01 使用文档不再列已删除模块的运行时目录)$ scripts/tests/config/agent-team-board.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-HIDDEN-DOC-01 使用文档不再列已删除模块的运行时目录
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T02:57:57.886Z · /Users/adichou/Documents/src/agent-team-board · 983955f45f84a89c60f29013ea576c166fa3c77f · `npm run lint` · 通过（退出码 0）
- 2026-12-02T02:58:59.953Z · /Users/adichou/Documents/src/agent-team-board · 983955f45f84a89c60f29013ea576c166fa3c77f · `node --test --test-name-pattern ^(?:SC-HIDDEN-API-01 发布模块接口删除返回404|SC-HIDDEN-API-02 讨论与工单接口删除返回404|SC-HIDDEN-API-03 营销与增长接口删除返回404)$ scripts/tests/ui/site/hidden-modules-req-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-HIDDEN-API-01 发布模块接口删除返回404
ok 2 - SC-HIDDEN-API-02 讨论与工单接口删除返回404
ok 3 - SC-HIDDEN-API-03 营销与增长接口删除返回404
````

- 2026-12-02T02:59:01.106Z · /Users/adichou/Documents/src/agent-team-board · 983955f45f84a89c60f29013ea576c166fa3c77f · `node --test --test-name-pattern ^(?:SC-HIDDEN-CLI-01 工单与讨论子命令及模块文件删除)$ scripts/tests/bin/commands/hidden-modules-req-20261201-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-HIDDEN-CLI-01 工单与讨论子命令及模块文件删除
````

- 2026-12-02T02:59:01.318Z · /Users/adichou/Documents/src/agent-team-board · 983955f45f84a89c60f29013ea576c166fa3c77f · `node --test --test-name-pattern ^(?:SC-HIDDEN-DOC-01 使用文档不再列已删除模块的运行时目录)$ scripts/tests/config/agent-team-board.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-HIDDEN-DOC-01 使用文档不再列已删除模块的运行时目录
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-005/1796179741564-3818a021`。
