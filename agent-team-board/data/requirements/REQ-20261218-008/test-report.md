# 测试报告 — REQ-20261218-008 lint 规则指引按技术栈通用化，不再写死 JS

- 时间：2026-12-18T06:41:50.193Z
- 执行者：zcode-lint-stack-guide
- 测试框架：Node（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-008
- 上报时工作区 HEAD：97259092cf5cf4dcdcbdda5a5faec92748c49528

lint 规则指引按栈通用化：eslint-policy.mjs 的 i_jsRuleInstructions 改名 i_lintRuleInstructions，经 lang-router 静态路由 i_getLanguage 取主栈、i_stackOf(语言)['package-info'].getLintConfigFile 取实际 lint 配置；无配置（含 Swift 主栈）或未识别栈不加指路行；litenvi-policy.mjs v1/v2 两分支改用新名。红灯 4（SC-01~04）转绿，本单 7 例全绿（三轮复跑）；lint 0 错 0 警；SC-LITENVI-04 所在文件 5/5、stack-aware-prompts 4/4 不回归。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T06:41:50.636Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-008 · 97259092cf5cf4dcdcbdda5a5faec92748c49528 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T06:43:23.173Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-008 · 97259092cf5cf4dcdcbdda5a5faec92748c49528 · `node --test --test-name-pattern ^(?:SC-02 TS项目提示语言显示名与配置按栈取值|SC-04 主栈Swift的混合项目不加指路行|SC-01 JS项目指向实际配置eslint\.config\.js|SC-03 无lint配置的JS项目不加指路行)$ scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 JS项目指向实际配置eslint.config.js
ok 2 - SC-02 TS项目提示语言显示名与配置按栈取值
ok 3 - SC-03 无lint配置的JS项目不加指路行
ok 4 - SC-04 主栈Swift的混合项目不加指路行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T06:43:24.035Z · /Users/adichou/Documents/src/agent-team-board · b2b22da16af75c47894dcbe003d86388f84308ca · `node --test --test-name-pattern ^(?:SC-02 TS项目提示语言显示名与配置按栈取值|SC-04 主栈Swift的混合项目不加指路行|SC-01 JS项目指向实际配置eslint\.config\.js|SC-03 无lint配置的JS项目不加指路行)$ scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 JS项目指向实际配置eslint.config.js
ok 2 - SC-02 TS项目提示语言显示名与配置按栈取值
ok 3 - SC-03 无lint配置的JS项目不加指路行
ok 4 - SC-04 主栈Swift的混合项目不加指路行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-008/1797576110465-a82700eb`。
