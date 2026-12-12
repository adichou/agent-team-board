# 测试报告 — BUG-20261212-009 打包进插件的 skills 文档、AI 提示词、退回提示与界面文案不应出现需求/Bug 单号

- 时间：2026-12-12T19:55:02.102Z
- 执行者：zcode-dev-1213-10
- 测试框架：Node.js（node:test + litenvi-node 门面，UI 用例经 serve + 浏览器）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009
- 上报时工作区 HEAD：c8dd5b6b7b3d228dcedbd851a4fc502cb7771831

复工单：复用停放工作区，实现沿用开发轮已落地清理（打包 skills 四目录 66 处、AI 提示词 3 处、退回与拦截提示 4 处、i18n 词条 4 处中英同步、设置页代创建描述、atb.mjs 用法与报错），未重新实现。引入来源：未定位（多轮开发积累的写法，无法归因单一引入单）。分析轮定稿修订的 SC-03（代创建条目 README 剥除条目自身编号后不得命中出处单号）随本单收口合回。验证：本单 13 条登记用例全绿（config/bin 分区 17 例、ui 分区 6 例含既有用例全过），npm run lint 0 错误 0 警告。遗留：help-no-item-ids-req-20261207-005 SC-02 既有红灯（107!==109 行）与本单无关，见 design 遗留节。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T19:55:10.319Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T19:56:40.559Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````

- 2026-12-12T19:56:40.657Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-01 分析提示词除环境路径外全文没有条目编号且条款完整|SC-02 开发执行者提示词除条目号与环境路径外全文没有单号且步骤完整)$ scripts/tests/ui/tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析提示词除环境路径外全文没有条目编号且条款完整
ok 2 - SC-02 开发执行者提示词除条目号与环境路径外全文没有单号且步骤完整
````

- 2026-12-12T19:56:42.073Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-01 规格映射退回提示除条目号外全文没有单号且指明修法|SC-02 悬空待确认退回提示除条目号外全文没有单号且列出出路)$ scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 规格映射退回提示除条目号外全文没有单号且指明修法
ok 2 - SC-02 悬空待确认退回提示除条目号外全文没有单号且列出出路
````

- 2026-12-12T19:56:42.390Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-01 上报映射退回反馈除条目号外全文没有单号且指引完整)$ scripts/tests/bin/tasks/report-mapping-feedback-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 上报映射退回反馈除条目号外全文没有单号且指引完整
````

- 2026-12-12T19:56:42.658Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整)$ scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整
````

- 2026-12-12T19:56:42.777Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-01 atb refine 子命令用法全文没有条目编号|SC-02 子命令迁移提示报错与初始化输出全文没有条目编号)$ scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb refine 子命令用法全文没有条目编号
ok 2 - SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
````

- 2026-12-12T19:56:43.015Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-01 设置页代创建需求描述全文没有条目编号且指引完整)$ scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页代创建需求描述全文没有条目编号且指引完整
````

- 2026-12-12T19:56:44.167Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-01 决策账本头部说明除条目号外全文没有单号|SC-02 确认账本头部说明除条目号外全文没有单号)$ scripts/tests/bin/tasks/ledger-header-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 决策账本头部说明除条目号外全文没有单号
ok 2 - SC-02 确认账本头部说明除条目号外全文没有单号
````

- 2026-12-12T19:56:44.360Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-009 · c8dd5b6b7b3d228dcedbd851a4fc502cb7771831 · `node --test --test-name-pattern ^(?:SC-SETTING-21 界面词典中英双侧全文无单号)$ scripts/tests/ui/setting/i18n-toast.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTING-21 界面词典中英双侧全文无单号
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T19:56:45.746Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````

- 2026-12-12T19:56:45.842Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-01 分析提示词除环境路径外全文没有条目编号且条款完整|SC-02 开发执行者提示词除条目号与环境路径外全文没有单号且步骤完整)$ scripts/tests/ui/tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析提示词除环境路径外全文没有条目编号且条款完整
ok 2 - SC-02 开发执行者提示词除条目号与环境路径外全文没有单号且步骤完整
````

- 2026-12-12T19:56:47.067Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-01 规格映射退回提示除条目号外全文没有单号且指明修法|SC-02 悬空待确认退回提示除条目号外全文没有单号且列出出路)$ scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 规格映射退回提示除条目号外全文没有单号且指明修法
ok 2 - SC-02 悬空待确认退回提示除条目号外全文没有单号且列出出路
````

- 2026-12-12T19:56:47.397Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-01 上报映射退回反馈除条目号外全文没有单号且指引完整)$ scripts/tests/bin/tasks/report-mapping-feedback-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 上报映射退回反馈除条目号外全文没有单号且指引完整
````

- 2026-12-12T19:56:47.672Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整)$ scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整
````

- 2026-12-12T19:56:47.790Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-01 atb refine 子命令用法全文没有条目编号|SC-02 子命令迁移提示报错与初始化输出全文没有条目编号)$ scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 atb refine 子命令用法全文没有条目编号
ok 2 - SC-02 子命令迁移提示报错与初始化输出全文没有条目编号
````

- 2026-12-12T19:56:48.036Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-01 设置页代创建需求描述全文没有条目编号且指引完整)$ scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页代创建需求描述全文没有条目编号且指引完整
````

- 2026-12-12T19:56:49.163Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-01 决策账本头部说明除条目号外全文没有单号|SC-02 确认账本头部说明除条目号外全文没有单号)$ scripts/tests/bin/tasks/ledger-header-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 决策账本头部说明除条目号外全文没有单号
ok 2 - SC-02 确认账本头部说明除条目号外全文没有单号
````

- 2026-12-12T19:56:49.355Z · /Users/adichou/Documents/src/agent-team-board · 1a6a6cef95d2248bcde741506dc608a09e22b6c8 · `node --test --test-name-pattern ^(?:SC-SETTING-21 界面词典中英双侧全文无单号)$ scripts/tests/ui/setting/i18n-toast.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTING-21 界面词典中英双侧全文无单号
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261212-009/1797105310230-51da5b2f`。
