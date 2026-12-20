# 测试报告 — REQ-20261218-007 技术栈单文件接入：release-info 统一打包命令与上架目标

- 时间：2026-12-18T07:22:31.269Z
- 执行者：zcode-release-info
- 测试框架：Node.js（litenvi v2：ESLint 0 错 0 警 + node:test 关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-007
- 上报时工作区 HEAD：4d8049e777aba32107f80c84f9dfa242319761ea

重新上报（冲突解决）：scripts/atb.mjs 与 REQ-20261218-004 启动门禁冲突取并集——f_REQUIRED_STACK_METHODS 保留 release-info（pack/target）与 code-parser（locate/listMethods/extensions）两侧条目，登记注释合并；重跑 npm run lint 0 错 0 警，本单 SC-2 及发布回归四件套 11 例全绿，门禁相关用例 17 例、栈路由其余用例 61 例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

## 冲突解决说明（重新上报，2026-12-18）

首次上报（run-20261218-1225）合回主干 fix-timer 时，scripts/atb.mjs 与 REQ-20261218-004 的改动在两处冲突，均为 REQ-20261218-011 之后命令入口静态启动门禁（f_REQUIRED_STACK_METHODS）各自的增量：

1. 注释块（必选方法表登记说明）：本单写的是 release-info 已由 REQ-20261218-007 接入（pack / target，js / ts 提供，swift 本单不提供，组缺失不报错）；004 侧写的是 code-parser 由 REQ-20261218-004 接入（必选方法 locate / listMethods / extensions）。两侧是不同栈文件类型的接入说明，互斥不存在，取并集合并为一段。
2. f_REQUIRED_STACK_METHODS 表：本单新增 `'release-info': ['pack', 'target']`，004 侧新增 `'code-parser': ['locate', 'listMethods', 'extensions']`。键不同、无语义冲突，两行都保留（已核对工作区栈目录：js / ts 均有 release-info.mjs，三语言均有 code-parser.mjs，与登记一致）。

未删改任何一侧的门禁条目，无更严检查取舍，无重复条目；解决后文件无冲突标记，`node --check` 语法通过。重新验证（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-007）：

- `npm run lint`：0 错误 0 警告（--max-warnings 0）。
- 本单关联用例 + 既有发布回归四件套（`release-stack-support-req-20261218-007`、`release-run-steps-req-20261215-004`、`release-publish-auth-req-20261215-004`、`release-remote-links-req-20261214-013`、`swift-release-maintest-req-20261216-012`）：11 例全绿。
- scripts/atb.mjs 门禁相关用例（`code-parser-req-20261218-004`、`stack-support-doc-req-20261216-002`、`stack-support-doc-packaging-bug-20261217-006`）：17 例全绿。
- 其余引用栈路由的用例（eslint.config、package、build 两例、meit-retire、lint-hint-stack）：61 例全绿。合计 89 例 0 失败。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T07:25:19.450Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-007 · 4d8049e777aba32107f80c84f9dfa242319761ea · `npm run lint` · 通过（退出码 0）
- 2026-12-18T07:26:50.638Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-007 · 4d8049e777aba32107f80c84f9dfa242319761ea · `node --test --test-name-pattern ^(?:SC-2 纯 SwiftPM 项目发布在流程开始前被拦)$ scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-2 纯 SwiftPM 项目发布在流程开始前被拦
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T07:26:52.523Z · /Users/adichou/Documents/src/agent-team-board · 1683c33164106c711eb28982a90e55742b9ef5ce · `node --test --test-name-pattern ^(?:SC-2 纯 SwiftPM 项目发布在流程开始前被拦)$ scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-2 纯 SwiftPM 项目发布在流程开始前被拦
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-007/1797578719323-ec0a7326`。
