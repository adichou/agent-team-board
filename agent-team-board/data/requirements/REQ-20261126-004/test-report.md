# 测试报告 — REQ-20261126-004 ATB 测试改用 litenvi-node 的 lite-ai-agent

- 时间：2026-11-28T17:26:50.500Z
- 执行者：zcode-batch-20261129-143-1
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-004
- 上报时工作区 HEAD：853e4f16daee67aa2c22658c5525a2f624f5a558

测试夹具改用 litenvi-node 的 lite-ai-agent：工具调用边界由该依赖按真实 hooks.json/codex.json 调起守卫，ATB 夹具只保留 CLI 包装与场景装配。6 例登记用例绿灯；codex 既有例改经宿主管线；hooks.test.mjs 补 S12 护栏例解决 lint 入口追踪。验证：三个文件 22 例全绿、agent 分组 108 例全绿、npx eslint . --max-warnings 0 退出码 0；已解决 README.md 与 dev 的合并冲突并完结合并后复跑通过。未测量覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T17:26:53.805Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-004 · 853e4f16daee67aa2c22658c5525a2f624f5a558 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T17:27:01.631Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-004 · 853e4f16daee67aa2c22658c5525a2f624f5a558 · `node --test --test-name-pattern ^(?:ZCode 宿主经 lite-ai-agent 调起守卫并返回完整判定结果|ZCode 宿主未命中条目的工具直接放行|Codex 宿主按 command 型配置拦截状态补丁|Codex 宿主的命令型工具按守卫结论拦截或放行|Codex 宿主未命中条目的工具直接放行|未登记的宿主协议在创建时明确报错)$ scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - ZCode 宿主经 lite-ai-agent 调起守卫并返回完整判定结果
ok 2 - ZCode 宿主未命中条目的工具直接放行
ok 3 - Codex 宿主按 command 型配置拦截状态补丁
ok 4 - Codex 宿主的命令型工具按守卫结论拦截或放行
ok 5 - Codex 宿主未命中条目的工具直接放行
ok 6 - 未登记的宿主协议在创建时明确报错
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-28T17:27:02.104Z · /Users/adichou/Documents/src/agent-team-board · 5d9344be294a02d816d18404507d1bf57a04df9d · `node --test --test-name-pattern ^(?:ZCode 宿主经 lite-ai-agent 调起守卫并返回完整判定结果|ZCode 宿主未命中条目的工具直接放行|Codex 宿主按 command 型配置拦截状态补丁|Codex 宿主的命令型工具按守卫结论拦截或放行|Codex 宿主未命中条目的工具直接放行|未登记的宿主协议在创建时明确报错)$ scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - ZCode 宿主经 lite-ai-agent 调起守卫并返回完整判定结果
ok 2 - ZCode 宿主未命中条目的工具直接放行
ok 3 - Codex 宿主按 command 型配置拦截状态补丁
ok 4 - Codex 宿主的命令型工具按守卫结论拦截或放行
ok 5 - Codex 宿主未命中条目的工具直接放行
ok 6 - 未登记的宿主协议在创建时明确报错
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261126-004/1795886813720-ad69baeb`。
