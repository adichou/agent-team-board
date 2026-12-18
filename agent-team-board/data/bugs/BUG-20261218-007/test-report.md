# 测试报告 — BUG-20261218-007 合回后全量测试 3 处红灯：lint 配置归类例外、断言校准与技能文档残留单号

- 时间：2026-12-18T03:26:43.861Z
- 执行者：sess_subagent_agent_dd45ddf0-2bef-404d-aa98-401dba834e04
- 测试框架：Node（eslint + node --test）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-007
- 上报时工作区 HEAD：4b655d7541dc574b4461f9f92ad25dad741342c6

复工复核通过，未再改代码与用例：npm run lint 退出码 0（0 错误 0 警告）；release-diff-rules-req-20261216-018.test.mjs 13 过 0 败（SC-06/SC-07/SC-13 全绿，SPEC-04 例外与 SC-13 校准随认领基线生效）；package.test.mjs 9 过 0 败（SC-PACK-01 转绿，skills 三文档已无完整单号）。引入来源：BUG-20261217-024（行为改版未同步 3 个既有用例文件，第 1、2 处红灯）；BUG-20261217-023（收口文档回填完整单号进随包 skills 文档，第 3 处红灯）。修复内容：release-inspect.mjs 共享配置规则加 SPEC-04 例外；SC-13 按已确认口径校准；skills/atb-dev/core.md、skills/atb-req/SKILL.md、skills/atb-req/closeout.md 去单号保留规则表述。SC-01（release-diff-bug-20261216-018）属 BUG-20261218-006 分工，本单未触碰。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T03:38:48.550Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-007 · d6796f290075bab9dd4ae5cfce1a0a402da5f46b · `npm run lint` · 通过（退出码 0）
- 2026-12-18T03:41:01.296Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-007 · d6796f290075bab9dd4ae5cfce1a0a402da5f46b · `node --test --test-name-pattern ^(?:SC-07 未声明 atb-lintest 时 lint 配置不进配置变更|SC-13 旧白名单路径不再默认归类)$ scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 未声明 atb-lintest 时 lint 配置不进配置变更
ok 2 - SC-13 旧白名单路径不再默认归类
````

- 2026-12-18T03:41:02.527Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-007 · d6796f290075bab9dd4ae5cfce1a0a402da5f46b · `node --test --test-name-pattern ^(?:SC-01 插件清单改动经手动补充列入配置变更)$ scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 插件清单改动经手动补充列入配置变更
````

- 2026-12-18T03:41:03.603Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-007 · d6796f290075bab9dd4ae5cfce1a0a402da5f46b · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T03:41:04.485Z · /Users/adichou/Documents/src/agent-team-board · 654e92ab5f38f7f83e1102389ed49e84dbc20921 · `node --test --test-name-pattern ^(?:SC-07 未声明 atb-lintest 时 lint 配置不进配置变更|SC-13 旧白名单路径不再默认归类)$ scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 未声明 atb-lintest 时 lint 配置不进配置变更
ok 2 - SC-13 旧白名单路径不再默认归类
````

- 2026-12-18T03:41:06.615Z · /Users/adichou/Documents/src/agent-team-board · 654e92ab5f38f7f83e1102389ed49e84dbc20921 · `node --test --test-name-pattern ^(?:SC-01 插件清单改动经手动补充列入配置变更)$ scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 插件清单改动经手动补充列入配置变更
````

- 2026-12-18T03:41:07.616Z · /Users/adichou/Documents/src/agent-team-board · 654e92ab5f38f7f83e1102389ed49e84dbc20921 · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-007/1797565128465-0b755093`。
