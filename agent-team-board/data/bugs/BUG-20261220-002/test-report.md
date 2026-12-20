# 测试报告 — BUG-20261220-002 全量测试 50 个用例红灯：项目识别为 TypeScript 后，分析回执的技术栈一致性检查拒绝了本仓库的 .mjs 夹具用例

- 时间：2026-12-20T07:26:04.862Z
- 执行者：sess_subagent_agent_66be1ad4-1c9e-4ae5-b936-1d38ceabc8b0
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-002
- 上报时工作区 HEAD：9af235b247b9cdd498420abdcde16bff49f0c1a1

夹具语言不继承宿主仓声明：三个夹具装配（stack-aware-prompts 与 lang-router 的 f_seedWorld、lint-hint-stack 的 f_manifest）复制本仓清单后 delete manifest.atb 并注明原因（本仓清单自 REQ-20261218-014 起显式声明 atb.language=js，夹具语言只由夹具参数决定），断言一字不改。引入来源 REQ-20261218-014。lint（3 文件 --max-warnings 0）通过；关联用例 17/17 通过，6 个红灯用例（stack-aware-prompts SC-01/02/03、lang-router SC-02-01/SC-02-03、lint-hint-stack SC-02）全部转绿，三文件其余用例无回归。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T08:00:45.130Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-002 · db981c5fbc499f575f19a24244185cc1ca38a1aa · `npm run lint` · 通过（退出码 0）
- 2026-12-20T08:02:23.851Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-002 · db981c5fbc499f575f19a24244185cc1ca38a1aa · `node --test --test-name-pattern ^(?:SC-01 TS项目分析领取提示标注TypeScript并写明生成约定|SC-02 TS项目开发调度提示词写明同一生成约定|SC-03 混合栈项目技术栈标注并存且生成约定并存)$ scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 TS项目分析领取提示标注TypeScript并写明生成约定
ok 2 - SC-02 TS项目开发调度提示词写明同一生成约定
ok 3 - SC-03 混合栈项目技术栈标注并存且生成约定并存
````

- 2026-12-20T08:02:24.218Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-002 · db981c5fbc499f575f19a24244185cc1ca38a1aa · `node --test --test-name-pattern ^(?:SC-02-01 TS项目命中js与ts且主栈为ts|SC-02-03 混合项目全部命中且主栈为swift)$ scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02-01 TS项目命中js与ts且主栈为ts
ok 2 - SC-02-03 混合项目全部命中且主栈为swift
````

- 2026-12-20T08:02:24.542Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-002 · db981c5fbc499f575f19a24244185cc1ca38a1aa · `node --test --test-name-pattern ^(?:SC-02 TS项目提示语言显示名与配置按栈取值)$ scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 TS项目提示语言显示名与配置按栈取值
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T08:02:25.300Z · /Users/adichou/Documents/src/agent-team-board · 843441745110a16aa392291a7b2ef8e1a207873d · `node --test --test-name-pattern ^(?:SC-01 TS项目分析领取提示标注TypeScript并写明生成约定|SC-02 TS项目开发调度提示词写明同一生成约定|SC-03 混合栈项目技术栈标注并存且生成约定并存)$ scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 TS项目分析领取提示标注TypeScript并写明生成约定
ok 2 - SC-02 TS项目开发调度提示词写明同一生成约定
ok 3 - SC-03 混合栈项目技术栈标注并存且生成约定并存
````

- 2026-12-20T08:02:25.659Z · /Users/adichou/Documents/src/agent-team-board · 843441745110a16aa392291a7b2ef8e1a207873d · `node --test --test-name-pattern ^(?:SC-02-01 TS项目命中js与ts且主栈为ts|SC-02-03 混合项目全部命中且主栈为swift)$ scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02-01 TS项目命中js与ts且主栈为ts
ok 2 - SC-02-03 混合项目全部命中且主栈为swift
````

- 2026-12-20T08:02:25.987Z · /Users/adichou/Documents/src/agent-team-board · 843441745110a16aa392291a7b2ef8e1a207873d · `node --test --test-name-pattern ^(?:SC-02 TS项目提示语言显示名与配置按栈取值)$ scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 TS项目提示语言显示名与配置按栈取值
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-002/1797753644978-e954a2c7`。
