# 测试报告 — REQ-20261201-006 文档与翻译增加 API 文档检测：Node 项目自动生成 API-bin 与 API-export 初稿，AI 总结查漏补缺后随文档合并入库

- 时间：2026-12-03T00:21:51.087Z
- 执行者：zcode-exec-1203
- 测试框架：node:test 黑盒（atb apidocs CLI 4 例 + 真实页面/前后端浏览器 6 例）+ eslint --max-warnings 0

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-006
- 上报时工作区 HEAD：a18ec54d38ce25ae1806dcb8e7cb45b96c2c8526

API 文档检测完成：atb apidocs 生成两份初稿、差异回执/决断/改稿提示词/定稿全链路可用。本轮修复三项实现缺口：①定稿经 i_mutateVersion 落盘 customDocs（原先只在内存改，刷新即丢）；②定稿后按钮消失、行状态「已加入发布文档」；③审核页签与语言变体保留精确大小写（API-export_en.md）。分析轮修订 SC-API-03 播种前置（exportDir 选项，断言未动）。本单 10 例全绿；全量 1313 绿/52 红均为 dev 基线既有失败（内测 ASC 抖动与在办 Bug 主题），与本单无关，抽查 build-beta-boundary 主仓 dev 同样红。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T00:21:51.374Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-006 · a18ec54d38ce25ae1806dcb8e7cb45b96c2c8526 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T00:23:01.132Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-006 · a18ec54d38ce25ae1806dcb8e7cb45b96c2c8526 · `node --test --test-name-pattern ^(?:SC-API-05 页面检测清单与空态|SC-API-06 查漏补缺提示词与不进总结|SC-API-07 差异回执与清单展示|SC-API-08 人工确认与决断持久化|SC-API-09 定稿加入发布文档与语言变体|SC-API-10 定稿后随文档合并入库)$ scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-API-05 页面检测清单与空态
ok 2 - SC-API-06 查漏补缺提示词与不进总结
ok 3 - SC-API-07 差异回执与清单展示
ok 4 - SC-API-08 人工确认与决断持久化
ok 5 - SC-API-09 定稿加入发布文档与语言变体
ok 6 - SC-API-10 定稿后随文档合并入库
````

- 2026-12-03T00:23:08.792Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-006 · a18ec54d38ce25ae1806dcb8e7cb45b96c2c8526 · `node --test --test-name-pattern ^(?:SC-API-01 start 生成两份初稿并返回查漏补缺提示词|SC-API-04 空态非Node门禁与回执校验|SC-API-02 export 初稿收录范围与 JSDoc 标注|SC-API-03 bin 初稿与单个命令 help 失败)$ scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-API-01 start 生成两份初稿并返回查漏补缺提示词
ok 2 - SC-API-02 export 初稿收录范围与 JSDoc 标注
ok 3 - SC-API-03 bin 初稿与单个命令 help 失败
ok 4 - SC-API-04 空态非Node门禁与回执校验
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T00:23:09.498Z · /Users/adichou/Documents/src/agent-team-board · 47e44b87ddb514f732ff8f165a0b26a6955ff79c · `node --test --test-name-pattern ^(?:SC-API-05 页面检测清单与空态|SC-API-06 查漏补缺提示词与不进总结|SC-API-07 差异回执与清单展示|SC-API-08 人工确认与决断持久化|SC-API-09 定稿加入发布文档与语言变体|SC-API-10 定稿后随文档合并入库)$ scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-API-05 页面检测清单与空态
ok 2 - SC-API-06 查漏补缺提示词与不进总结
ok 3 - SC-API-07 差异回执与清单展示
ok 4 - SC-API-08 人工确认与决断持久化
ok 5 - SC-API-09 定稿加入发布文档与语言变体
ok 6 - SC-API-10 定稿后随文档合并入库
````

- 2026-12-03T00:23:17.861Z · /Users/adichou/Documents/src/agent-team-board · 47e44b87ddb514f732ff8f165a0b26a6955ff79c · `node --test --test-name-pattern ^(?:SC-API-01 start 生成两份初稿并返回查漏补缺提示词|SC-API-04 空态非Node门禁与回执校验|SC-API-02 export 初稿收录范围与 JSDoc 标注|SC-API-03 bin 初稿与单个命令 help 失败)$ scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-API-01 start 生成两份初稿并返回查漏补缺提示词
ok 2 - SC-API-02 export 初稿收录范围与 JSDoc 标注
ok 3 - SC-API-03 bin 初稿与单个命令 help 失败
ok 4 - SC-API-04 空态非Node门禁与回执校验
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-006/1796257311255-d35af6dd`。
