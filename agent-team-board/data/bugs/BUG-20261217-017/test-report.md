# 测试报告 — BUG-20261217-017 AI 分析创建用例时如果用例的技术栈和源码的技术栈不一致，ATB 需要检测并报错让 AI 更改

- 时间：2026-12-19T16:25:15.107Z
- 执行者：sess_subagent_agent_166ae132-756d-40d3-8ca1-1710487f5885
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-017
- 上报时工作区 HEAD：23f82f24a2ab03fee54c25ee17ab066d0b20ef34

修复 TS 项目登记 JS 扩展名用例 refine done 放行：i_verifyRefineTests 引用解析阶段按 lang-router 口径（i_getLanguages 含 ts 且 i_languageOfFilePath 归 js）拒绝新登记 .js/.mjs/.cjs 引用并提示改用 .test.ts，拒绝在 lint/红灯执行前发生、条目保持 accepted 可原 RUN-ID 重试；领取时已有引用沿既有豁免继承。lint 通过，本单 2 个关联用例全部通过。引入来源：REQ-20261216-008

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T16:40:08.812Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-017 · 8d45df0dd7076e3efb7489911eb4dd09e89a0240 · `npm run lint` · 通过（退出码 0）
- 2026-12-19T16:41:40.162Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-017 · 8d45df0dd7076e3efb7489911eb4dd09e89a0240 · `node --test --test-name-pattern ^(?:SC-01 TS 项目登记 mjs 用例 refine done 检测不一致并拒绝|SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试)$ scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 TS 项目登记 mjs 用例 refine done 检测不一致并拒绝
ok 2 - SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-19T16:41:41.326Z · /Users/adichou/Documents/src/agent-team-board · b31300c603318126f0254c82d8c4377fe4c38fad · `node --test --test-name-pattern ^(?:SC-01 TS 项目登记 mjs 用例 refine done 检测不一致并拒绝|SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试)$ scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 TS 项目登记 mjs 用例 refine done 检测不一致并拒绝
ok 2 - SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-017/1797698408702-1322f638`。
