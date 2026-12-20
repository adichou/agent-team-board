# 测试报告 — REQ-20261218-004 技术栈单文件接入：code-parser 统一用例源码解析，围栏名由 ATB 按语言拼接

- 时间：2026-12-18T05:01:43.991Z
- 执行者：zcode-parser-case-reg
- 测试框架：Node.js（litenvi v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-004
- 上报时工作区 HEAD：198e404fc9ed0e9c31cf3194dfc168add6651734

合回冲突处理轮：fix-timer（REQ-20261218-003）合入工作分支冲突已按并集解决——lang-router 保留 package-info 与 code-parser 两组静态导入与 i_stackOf 各语言装配，atb.mjs 必选方法表同时登记两栈文件，004 的 extensions 跨语言比对门禁保留（合并提交 3c50b6f47）。验证：npm run lint 0 错 0 警；本单关联用例 7/7（code-parser bin 3、case-ref-ts 3、ts-case-protection 1）；回归 31/31 全绿（lang-router/REQ-011 路由 6、stack-support-doc 守护 12、deps-consistency、package 守护）；冒烟 i_stackOf 三语言均含 lintest-info/code-parser/package-info。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T06:47:03.158Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-004 · 1291efebfaf42574b59c6850e5ed5fa93f467c3e · `npm run lint` · 通过（退出码 0）
- 2026-12-18T06:48:56.213Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-004 · 1291efebfaf42574b59c6850e5ed5fa93f467c3e · `node --test --test-name-pattern ^(?:SC-01 三栈 code-parser 经静态路由通过启动门禁|SC-02 code-ref-ts 登记引用经路由解析定位|SC-03 ts 测试文件未登记用例被逐条列出)$ scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 三栈 code-parser 经静态路由通过启动门禁
ok 2 - SC-02 code-ref-ts 登记引用经路由解析定位
ok 3 - SC-03 ts 测试文件未登记用例被逐条列出
````

- 2026-12-18T06:48:56.606Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-004 · 1291efebfaf42574b59c6850e5ed5fa93f467c3e · `node --test --test-name-pattern ^(?:SC-05 ts 围栏渲染为引用卡片|SC-06 ts 围栏方法缺失块级报错)$ scripts/tests/ui/requirements/case-ref-ts-req-20261218-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 ts 围栏渲染为引用卡片
ok 2 - SC-06 ts 围栏方法缺失块级报错
````

- 2026-12-18T06:48:58.054Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-004 · 1291efebfaf42574b59c6850e5ed5fa93f467c3e · `node --test --test-name-pattern ^(?:SC-07 TS 已确认用例被改动后上报被拦)$ scripts/tests/ui/requirements/ts-case-protection-req-20261218-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 TS 已确认用例被改动后上报被拦
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T06:48:59.764Z · /Users/adichou/Documents/src/agent-team-board · 3382a495a119ec38ccf89d6781c5dec1c483353c · `node --test --test-name-pattern ^(?:SC-01 三栈 code-parser 经静态路由通过启动门禁|SC-02 code-ref-ts 登记引用经路由解析定位|SC-03 ts 测试文件未登记用例被逐条列出)$ scripts/tests/bin/commands/code-parser-req-20261218-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 三栈 code-parser 经静态路由通过启动门禁
ok 2 - SC-02 code-ref-ts 登记引用经路由解析定位
ok 3 - SC-03 ts 测试文件未登记用例被逐条列出
````

- 2026-12-18T06:49:00.160Z · /Users/adichou/Documents/src/agent-team-board · 3382a495a119ec38ccf89d6781c5dec1c483353c · `node --test --test-name-pattern ^(?:SC-05 ts 围栏渲染为引用卡片|SC-06 ts 围栏方法缺失块级报错)$ scripts/tests/ui/requirements/case-ref-ts-req-20261218-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 ts 围栏渲染为引用卡片
ok 2 - SC-06 ts 围栏方法缺失块级报错
````

- 2026-12-18T06:49:01.559Z · /Users/adichou/Documents/src/agent-team-board · 3382a495a119ec38ccf89d6781c5dec1c483353c · `node --test --test-name-pattern ^(?:SC-07 TS 已确认用例被改动后上报被拦)$ scripts/tests/ui/requirements/ts-case-protection-req-20261218-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 TS 已确认用例被改动后上报被拦
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-004/1797576422995-73169978`。
