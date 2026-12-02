# 测试报告 — REQ-20261201-008 发布文档默认增加 GUIDE.md 教程（中英文），随文档与翻译编写审核

- 时间：2026-12-02T10:37:02.933Z
- 执行者：zcode-batch-168-dev1
- 测试框架：node:test + @playwright/test（litenvi-node lite 链）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-008
- 上报时工作区 HEAD：d37eeac91dd3b8deb3a74ca7659ae7259a2421cb

发布文档默认增加 GUIDE.md 教程：新建版本计划写入 v.guide 标记，文档清单 README 后插入 GUIDE 随语言集展开（SPEC-01）；总结/翻译/校对提示词纳入 GUIDE 清单行、README 互链与教程写法四句（SPEC-02/03-2/04）；审核门禁、提交 pathspec、范围指纹计入 GUIDE（SPEC-03-1/03-3）；守卫静态放行根 GUIDE.md/GUIDE_<lang>.md（SPEC-03-4）；GUIDE 入保留名正则与错误文案，存量计划清单与提示词逐字不变（SPEC-05/06/07）。本单 7 用例全绿（6 页面 + 守卫 S5c），护栏 build-docs/build-docs-prompt/i18n/关联 007/004 共 79 例通过；eslint 0 错 0 警。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T10:37:05.270Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-008 · d37eeac91dd3b8deb3a74ca7659ae7259a2421cb · `npm run lint` · 通过（退出码 0）
- 2026-12-02T10:38:02.334Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-008 · d37eeac91dd3b8deb3a74ca7659ae7259a2421cb · `node --test --test-name-pattern ^(?:SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开|SC-GUIDE-02 总结提示词纳入教程写法与 README 互链|SC-GUIDE-03 审核门禁计入 GUIDE|SC-GUIDE-04 翻译与校对提示词纳入 GUIDE|SC-GUIDE-05 文档提交包含 GUIDE\.md|SC-GUIDE-06 GUIDE 保留名拒绝自定义文档)$ scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开
ok 2 - SC-GUIDE-02 总结提示词纳入教程写法与 README 互链
ok 3 - SC-GUIDE-03 审核门禁计入 GUIDE
ok 4 - SC-GUIDE-04 翻译与校对提示词纳入 GUIDE
ok 5 - SC-GUIDE-05 文档提交包含 GUIDE.md
ok 6 - SC-GUIDE-06 GUIDE 保留名拒绝自定义文档
````

- 2026-12-02T10:38:12.782Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-008 · d37eeac91dd3b8deb3a74ca7659ae7259a2421cb · `node --test --test-name-pattern ^(?:S5c Agent Write 根第一层 GUIDE 教程文档无锁放行)$ scripts/tests/bin/agent/hooks.test.mjs` · 通过（退出码 0）

````text
ok 1 - S5c Agent Write 根第一层 GUIDE 教程文档无锁放行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T18:12:23.684Z · /Users/adichou/Documents/src/agent-team-board · 26581b8491486e096488cd0afe4b916f7c7cd89b · `npm run lint` · 通过（退出码 0）
- 2026-12-02T18:13:19.752Z · /Users/adichou/Documents/src/agent-team-board · 26581b8491486e096488cd0afe4b916f7c7cd89b · `node --test --test-name-pattern ^(?:SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开|SC-GUIDE-02 总结提示词纳入教程写法与 README 互链|SC-GUIDE-03 审核门禁计入 GUIDE|SC-GUIDE-04 翻译与校对提示词纳入 GUIDE|SC-GUIDE-05 文档提交包含 GUIDE\.md|SC-GUIDE-06 GUIDE 保留名拒绝自定义文档)$ scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开
ok 2 - SC-GUIDE-02 总结提示词纳入教程写法与 README 互链
ok 3 - SC-GUIDE-03 审核门禁计入 GUIDE
ok 4 - SC-GUIDE-04 翻译与校对提示词纳入 GUIDE
ok 5 - SC-GUIDE-05 文档提交包含 GUIDE.md
ok 6 - SC-GUIDE-06 GUIDE 保留名拒绝自定义文档
````

- 2026-12-02T18:13:29.761Z · /Users/adichou/Documents/src/agent-team-board · 26581b8491486e096488cd0afe4b916f7c7cd89b · `node --test --test-name-pattern ^(?:S5c Agent Write 根第一层 GUIDE 教程文档无锁放行)$ scripts/tests/bin/agent/hooks.test.mjs` · 通过（退出码 0）

````text
ok 1 - S5c Agent Write 根第一层 GUIDE 教程文档无锁放行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-008/1796207825155-734b4df6`。
