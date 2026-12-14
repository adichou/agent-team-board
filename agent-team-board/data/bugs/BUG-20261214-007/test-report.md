# 测试报告 — BUG-20261214-007 全量测试回归：REQ-20261214-006 合回后 SC-PACK-01 失败（三份打包 skills 文档新增行写了完整单号）

- 时间：2026-12-14T06:52:23.437Z
- 执行者：BUG-20261214-007
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-007
- 上报时工作区 HEAD：2f79799c44d4cc08c1ddf6a23ae25161c9728e42

三份打包 skills 文档的三处括注已去单号（atb-dev/v2.md、atb-refine/v2.md、references/test-writing.md 各改一行，按 design.md 定稿词句，实质内容与规范锚点词句保留）。未新增、未修改任何测试与源码。验证：npm run lint 通过；node --test scripts/tests/config/package.test.mjs 退出码 0（9 例全过，SC-PACK-01 由红转绿）；含义守护 atb-dev 2 例、atb-refine 13 例、test-writing 2 例全绿；四个打包 skills 目录全文扫描完整单号零命中。引入来源：REQ-20261214-006（随该单合回的三条规范说明括注引用了先例与教训完整单号，触碰 BUG-20261212-009 打包面单号卫生规则）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-14T07:02:21.095Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-007 · ec99b50d4a3972c2b62c386e4ae049f7dc9f700a · `npm run lint` · 通过（退出码 0）
- 2026-12-14T07:04:06.912Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-007 · ec99b50d4a3972c2b62c386e4ae049f7dc9f700a · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-14T07:04:07.468Z · /Users/adichou/Documents/src/agent-team-board · 49d9a164e7726b5981ef9cbe2c9c2499d46e0e27 · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261214-007/1797231740984-fa50fc94`。
