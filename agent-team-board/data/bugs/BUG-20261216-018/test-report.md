# 测试报告 — BUG-20261216-018 清单对比：配置变更漏列 .codex-plugin/plugin.json，产品文档漏列 API-bin*.md 与 plugin/skills 文档

- 时间：2026-12-16T10:36:45.627Z
- 执行者：dev-4
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-018
- 上报时工作区 HEAD：3dec7babadd51d41d2dbf4100bf5f43c7e331bf1

清单对比白名单漏列已修复：f_isConfigPath 补 .codex-plugin/plugin.json、f_isDocsPath 补 plugin/skills/ 前缀；核实 API-bin*.md 已由公开接口白名单覆盖（SC-03 固定行为，不改码）。新增 3 个服务端契约用例，修复前 2 红 1 绿，修复后 3/3 绿、单跑 3 遍全绿、与同族 release-diff 用例并行 5/5 绿，npm run lint 0 错误 0 警告。引入来源：REQ-20261215-004（清单对比白名单未跟上 plugin/skills 与 .codex-plugin）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:24:24.335Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-018 · 423b800aff0a326782f693765eb3ea26be1ff7bc · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:26:12.638Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-018 · 423b800aff0a326782f693765eb3ea26be1ff7bc · `node --test --test-name-pattern ^(?:SC-01 配置变更列入 \.codex-plugin 插件清单|SC-02 产品文档变更列入 plugin/skills 与根 skills 技能文档|SC-03 公开接口变更列入根目录 API-bin 文档)$ scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 配置变更列入 .codex-plugin 插件清单
ok 2 - SC-02 产品文档变更列入 plugin/skills 与根 skills 技能文档
ok 3 - SC-03 公开接口变更列入根目录 API-bin 文档
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T12:26:14.546Z · /Users/adichou/Documents/src/agent-team-board · 6cba6b474e16c024bd6d0dc6ec6693eb761fce93 · `node --test --test-name-pattern ^(?:SC-01 配置变更列入 \.codex-plugin 插件清单|SC-02 产品文档变更列入 plugin/skills 与根 skills 技能文档|SC-03 公开接口变更列入根目录 API-bin 文档)$ scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 配置变更列入 .codex-plugin 插件清单
ok 2 - SC-02 产品文档变更列入 plugin/skills 与根 skills 技能文档
ok 3 - SC-03 公开接口变更列入根目录 API-bin 文档
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-018/1797423864221-2d610596`。
