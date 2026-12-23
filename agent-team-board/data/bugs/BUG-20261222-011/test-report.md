# 测试报告 — BUG-20261222-011 dev 全量测试存在 36 例既有失败：守卫夹具/hooks/mock-agent 集群、skills 打包文档、AGENTS 约定文本等

- 时间：2026-12-22T15:01:41.124Z
- 执行者：dev-atb-16
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011
- 上报时工作区 HEAD：1290456f8940378bb1f0029715849b186f12f4ea

复工复核（交回分析后基线重落再复工）：未重做修复、未回退工作区改动，按已确认用例复核停放现场。验证：npm run lint 0错0警（eslint . --max-warnings 0，exit 0）；本单关联15文件并发复跑2轮均136例/0失败（/tmp/bug-011-resume-r1.log、r2.log）。七簇修复沿上轮与分析轮基线：A夹具补code-scan.mjs、B根文档删除随收口对齐BUG-20261221-008、C自有追加清单补stack-api-manifest-consistency、D skills文档去5处完整单号、E第⑬步对齐manual-upload（BUG-20261221-003）、F轮询对齐限频预算（BUG-20261220-019）、G负载加固4项（含SC-18夹具逐轮累积）。引入来源：BUG-20261221-011（主簇），其余逐簇见design.md根因分析。全量0失败总验收由合回dev后承接。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T01:38:19.531Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `npm run lint` · 通过（退出码 0）
- 2026-12-23T01:40:47.823Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-23T01:40:48.000Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:夹具副本内的相对导入含动态import都能在插件根解析到文件|状态文件未播种时新建状态文件被拦截且不落盘)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 夹具副本内的相对导入含动态import都能在插件根解析到文件
ok 2 - 状态文件未播种时新建状态文件被拦截且不落盘
````

- 2026-12-23T01:40:48.177Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:S6 Agent Bash 流程外裸 git commit 被拦截|S7 Agent exec_command 流程外裸 git commit 等价拦截|S8 Agent exec_command atb status accepted（人工专属）被拦截|S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）)$ scripts/tests/bin/agent/hooks.test.mjs` · 通过（退出码 0）

````text
ok 1 - S6 Agent Bash 流程外裸 git commit 被拦截
ok 2 - S7 Agent exec_command 流程外裸 git commit 等价拦截
ok 3 - S8 Agent exec_command atb status accepted（人工专属）被拦截
ok 4 - S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）
````

- 2026-12-23T01:40:48.363Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:Codex 宿主按 command 型配置拦截状态补丁|Codex 宿主的命令型工具按守卫结论拦截或放行)$ scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - Codex 宿主按 command 型配置拦截状态补丁
ok 2 - Codex 宿主的命令型工具按守卫结论拦截或放行
````

- 2026-12-23T01:40:48.788Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:SPEC-17-01 Agent 执行 atb status merged 被守卫拦截|SPEC-17-02 Agent 调状态接口置已合入被守卫拦截)$ scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-17-01 Agent 执行 atb status merged 被守卫拦截
ok 2 - SPEC-17-02 Agent 调状态接口置已合入被守卫拦截
````

- 2026-12-23T01:40:48.965Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行|SC-07 Agent Edit 直写条目状态文件等价拦截|SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截|SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘)$ scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行
ok 2 - SC-07 Agent Edit 直写条目状态文件等价拦截
ok 3 - SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截
ok 4 - SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘
````

- 2026-12-23T01:40:49.463Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:SC-01 删除随文档组进 dev，收口一次完成|SC-02 复验失败时文档组提交不回滚，现场保留可重试|SC-03 重试收口幂等复验通过并完成清理|SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理)$ scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 删除随文档组进 dev，收口一次完成
ok 2 - SC-02 复验失败时文档组提交不回滚，现场保留可重试
ok 3 - SC-03 重试收口幂等复验通过并完成清理
ok 4 - SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理
````

- 2026-12-23T01:40:50.330Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:BUG-20261222-011 公共接口清单一致性接线块范围守护)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261222-011 公共接口清单一致性接线块范围守护
````

- 2026-12-23T01:40:51.006Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-011 · 1bd4d3517bd3616e4f409b07f417f35b8b19d206 · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T01:40:51.972Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-23T01:40:52.436Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:夹具副本内的相对导入含动态import都能在插件根解析到文件|状态文件未播种时新建状态文件被拦截且不落盘)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 夹具副本内的相对导入含动态import都能在插件根解析到文件
ok 2 - 状态文件未播种时新建状态文件被拦截且不落盘
````

- 2026-12-23T01:40:52.819Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:S6 Agent Bash 流程外裸 git commit 被拦截|S7 Agent exec_command 流程外裸 git commit 等价拦截|S8 Agent exec_command atb status accepted（人工专属）被拦截|S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）)$ scripts/tests/bin/agent/hooks.test.mjs` · 通过（退出码 0）

````text
ok 1 - S6 Agent Bash 流程外裸 git commit 被拦截
ok 2 - S7 Agent exec_command 流程外裸 git commit 等价拦截
ok 3 - S8 Agent exec_command atb status accepted（人工专属）被拦截
ok 4 - S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）
````

- 2026-12-23T01:40:53.133Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:Codex 宿主按 command 型配置拦截状态补丁|Codex 宿主的命令型工具按守卫结论拦截或放行)$ scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - Codex 宿主按 command 型配置拦截状态补丁
ok 2 - Codex 宿主的命令型工具按守卫结论拦截或放行
````

- 2026-12-23T01:40:53.834Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:SPEC-17-01 Agent 执行 atb status merged 被守卫拦截|SPEC-17-02 Agent 调状态接口置已合入被守卫拦截)$ scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-17-01 Agent 执行 atb status merged 被守卫拦截
ok 2 - SPEC-17-02 Agent 调状态接口置已合入被守卫拦截
````

- 2026-12-23T01:40:54.166Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行|SC-07 Agent Edit 直写条目状态文件等价拦截|SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截|SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘)$ scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行
ok 2 - SC-07 Agent Edit 直写条目状态文件等价拦截
ok 3 - SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截
ok 4 - SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘
````

- 2026-12-23T01:40:55.034Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:SC-01 删除随文档组进 dev，收口一次完成|SC-02 复验失败时文档组提交不回滚，现场保留可重试|SC-03 重试收口幂等复验通过并完成清理|SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理)$ scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 删除随文档组进 dev，收口一次完成
ok 2 - SC-02 复验失败时文档组提交不回滚，现场保留可重试
ok 3 - SC-03 重试收口幂等复验通过并完成清理
ok 4 - SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理
````

- 2026-12-23T01:41:03.933Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:BUG-20261222-011 公共接口清单一致性接线块范围守护)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261222-011 公共接口清单一致性接线块范围守护
````

- 2026-12-23T01:41:04.686Z · /Users/adichou/Documents/src/agent-team-board · 6dc6d8cbece42ba669067a38c0a223a355c72069 · `node --test --test-name-pattern ^(?:SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-011/1797989899324-7bc95ee1`。
