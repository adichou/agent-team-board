# 测试报告 — REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言

- 时间：2026-12-20T05:08:04.430Z
- 执行者：sess_subagent_agent_46157f89-ea87-47bf-b11d-63a839124ed1
- 测试框架：node:test + litenvi-node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-014
- 上报时工作区 HEAD：3ca7766d5f5c443401744a150a6eff8c50a3e6da

支持在 package.json 用 atb.language 显式声明 js/ts：语言路由、refine 领取与回执、设置页技术栈识别与来源提示（中英文案）、定时任务逐栈覆盖率、条目覆盖率提取与发布栈解析均认显式声明，无声明沿用自动检测；技术栈接入指南补两种写法，本仓 package.json 声明 js。lint 0 错 0 警，关联用例 31/31 通过（本单 20 例转绿，SC-15/16 守护保持绿），i18n 用例复跑通过。按人工答复恢复 5 个 .test.ts（与认领快照逐字一致，内容为 .test.mjs 的重复副本，npm test 不执行，待另开条目清理），.test.mjs 作为开发新增用例保留并在 test-cases.md 登记（.ts 副本另附引用块）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T05:29:03.093Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-014 · b51de2a10270594ad3017054e9a51a455d940583 · `npm run lint` · 通过（退出码 0）
- 2026-12-20T05:30:35.850Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-014 · b51de2a10270594ad3017054e9a51a455d940583 · `node --test --test-name-pattern ^(?:SC-01 显式 js 时领取提示不再带 TypeScript|SC-02 显式 js 时新登记 mjs 用例被 refine done 接受|SC-03 显式 ts 时领取提示带 TypeScript 生成约定|SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test\.ts|SC-05 语言值非法时领取提示字段路径与允许值|SC-06 atb 不是对象时领取提示字段路径与允许值|SC-07 显式 js 不影响 Swift 识别|SC-08 技术栈接入指南写明两种显式声明写法)$ scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 显式 js 时领取提示不再带 TypeScript
ok 2 - SC-02 显式 js 时新登记 mjs 用例被 refine done 接受
ok 3 - SC-03 显式 ts 时领取提示带 TypeScript 生成约定
ok 4 - SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test.ts
ok 5 - SC-05 语言值非法时领取提示字段路径与允许值
ok 6 - SC-06 atb 不是对象时领取提示字段路径与允许值
ok 7 - SC-07 显式 js 不影响 Swift 识别
ok 8 - SC-08 技术栈接入指南写明两种显式声明写法
````

- 2026-12-20T05:30:36.668Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-014 · b51de2a10270594ad3017054e9a51a455d940583 · `node --test --test-name-pattern ^(?:SC-09 显式 js 时设置读取不再识别 typescript|SC-10 显式 ts 时设置读取识别 typescript|SC-11 显式 js 时设置页不显示 TypeScript 测试命令|SC-12 显式 ts 时设置页显示 TypeScript 测试命令|SC-17 显式 js 时设置页提示行写明来自显式声明|SC-18 显式 ts 时设置页提示行写明来自显式声明|SC-19 来源提示的中英文案在界面词典同步)$ scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 显式 js 时设置读取不再识别 typescript
ok 2 - SC-10 显式 ts 时设置读取识别 typescript
ok 3 - SC-11 显式 js 时设置页不显示 TypeScript 测试命令
ok 4 - SC-12 显式 ts 时设置页显示 TypeScript 测试命令
ok 5 - SC-17 显式 js 时设置页提示行写明来自显式声明
ok 6 - SC-18 显式 ts 时设置页提示行写明来自显式声明
ok 7 - SC-19 来源提示的中英文案在界面词典同步
````

- 2026-12-20T05:30:39.044Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-014 · b51de2a10270594ad3017054e9a51a455d940583 · `node --test --test-name-pattern ^(?:SC-15 显式 js 的项目条目覆盖率照常生成且按引用文件选栈|SC-16 显式 ts 的项目发布栈解析照常走 npm 通道)$ scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-15 显式 js 的项目条目覆盖率照常生成且按引用文件选栈
ok 2 - SC-16 显式 ts 的项目发布栈解析照常走 npm 通道
````

- 2026-12-20T05:30:40.076Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-014 · b51de2a10270594ad3017054e9a51a455d940583 · `node --test --test-name-pattern ^(?:SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率|SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx)$ scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率
ok 2 - SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx
````

- 2026-12-20T05:30:41.611Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-014 · b51de2a10270594ad3017054e9a51a455d940583 · `node --test --test-name-pattern ^(?:本仓清单显式声明 ATB 项目语言为 js)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 本仓清单显式声明 ATB 项目语言为 js
````


## 合回后复验

- 2026-12-20T05:30:42.571Z · /Users/adichou/Documents/src/agent-team-board · cf4122ebb9e30c5801666c6a9146a1484c043bfb · `npm install` · 通过（退出码 0）

- 2026-12-20T05:30:43.183Z · /Users/adichou/Documents/src/agent-team-board · cf4122ebb9e30c5801666c6a9146a1484c043bfb · `node --test --test-name-pattern ^(?:SC-01 显式 js 时领取提示不再带 TypeScript|SC-02 显式 js 时新登记 mjs 用例被 refine done 接受|SC-03 显式 ts 时领取提示带 TypeScript 生成约定|SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test\.ts|SC-05 语言值非法时领取提示字段路径与允许值|SC-06 atb 不是对象时领取提示字段路径与允许值|SC-07 显式 js 不影响 Swift 识别|SC-08 技术栈接入指南写明两种显式声明写法)$ scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 显式 js 时领取提示不再带 TypeScript
ok 2 - SC-02 显式 js 时新登记 mjs 用例被 refine done 接受
ok 3 - SC-03 显式 ts 时领取提示带 TypeScript 生成约定
ok 4 - SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test.ts
ok 5 - SC-05 语言值非法时领取提示字段路径与允许值
ok 6 - SC-06 atb 不是对象时领取提示字段路径与允许值
ok 7 - SC-07 显式 js 不影响 Swift 识别
ok 8 - SC-08 技术栈接入指南写明两种显式声明写法
````

- 2026-12-20T05:30:44.068Z · /Users/adichou/Documents/src/agent-team-board · cf4122ebb9e30c5801666c6a9146a1484c043bfb · `node --test --test-name-pattern ^(?:SC-09 显式 js 时设置读取不再识别 typescript|SC-10 显式 ts 时设置读取识别 typescript|SC-11 显式 js 时设置页不显示 TypeScript 测试命令|SC-12 显式 ts 时设置页显示 TypeScript 测试命令|SC-17 显式 js 时设置页提示行写明来自显式声明|SC-18 显式 ts 时设置页提示行写明来自显式声明|SC-19 来源提示的中英文案在界面词典同步)$ scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 显式 js 时设置读取不再识别 typescript
ok 2 - SC-10 显式 ts 时设置读取识别 typescript
ok 3 - SC-11 显式 js 时设置页不显示 TypeScript 测试命令
ok 4 - SC-12 显式 ts 时设置页显示 TypeScript 测试命令
ok 5 - SC-17 显式 js 时设置页提示行写明来自显式声明
ok 6 - SC-18 显式 ts 时设置页提示行写明来自显式声明
ok 7 - SC-19 来源提示的中英文案在界面词典同步
````

- 2026-12-20T05:30:47.120Z · /Users/adichou/Documents/src/agent-team-board · cf4122ebb9e30c5801666c6a9146a1484c043bfb · `node --test --test-name-pattern ^(?:SC-15 显式 js 的项目条目覆盖率照常生成且按引用文件选栈|SC-16 显式 ts 的项目发布栈解析照常走 npm 通道)$ scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-15 显式 js 的项目条目覆盖率照常生成且按引用文件选栈
ok 2 - SC-16 显式 ts 的项目发布栈解析照常走 npm 通道
````

- 2026-12-20T05:30:48.517Z · /Users/adichou/Documents/src/agent-team-board · cf4122ebb9e30c5801666c6a9146a1484c043bfb · `node --test --test-name-pattern ^(?:SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率|SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx)$ scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-13 显式 js 时定时任务只按 JS 栈跑覆盖率
ok 2 - SC-14 显式 ts 时定时任务按 TS 栈跑覆盖率并如实报缺 tsx
````

- 2026-12-20T05:30:50.385Z · /Users/adichou/Documents/src/agent-team-board · cf4122ebb9e30c5801666c6a9146a1484c043bfb · `node --test --test-name-pattern ^(?:本仓清单显式声明 ATB 项目语言为 js)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 本仓清单显式声明 ATB 项目语言为 js
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-014/1797744542917-8a123803`。
