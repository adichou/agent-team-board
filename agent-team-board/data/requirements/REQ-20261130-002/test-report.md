# 测试报告 — REQ-20261130-002 迁移 ATB Agent 测试至 lite-ai-agent 新宿主接口

- 时间：2026-11-30T06:10:22.560Z
- 执行者：zcode-batch-158-2
- 测试框架：node:test + litenvi-node lite-ai-agent initAdapter

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-002
- 上报时工作区 HEAD：483b14a81dfaa4f246d7e66303ca6e1d9fa5eff0

mock-agent 及全部消费方迁移至 initAdapter 新宿主接口（ZCode: Bash/Read/Write/Edit/apply_patch；Codex: exec_command/write_stdin/apply_patch），hooks 初始化时按宿主传入，Agent 的 atb 命令经宿主终端工具完整执行；守卫 file 模式新增识别 patch_text 载体；人工专属操作改走人工终端。验证（条目工作区）：本单 20 例全绿（node --test 两个本单文件，退出码 0）；npm run lint 全仓退出码 0；mock-agent 消费方 434 例通过 399、失败 35，失败全部落在 refine-verification/refine-autocommit/case-registration/analysis-test-result/test-change-details/worktree-records 六个本单未改动的文件，与分析确认的既有失败清单一致。未测量覆盖率。依赖为本地 file:../litenvi-node（含尚未提交的 initAdapter 改动）与本机 atb-eslint-plugin 规则增强，发布前需切换为已发布的正式版本。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-30T06:10:26.998Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-002 · 483b14a81dfaa4f246d7e66303ca6e1d9fa5eff0 · `npm run lint` · 通过（退出码 0）
- 2026-11-30T06:10:40.860Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-002 · 483b14a81dfaa4f246d7e66303ca6e1d9fa5eff0 · `node --test --test-name-pattern ^(?:ATB-AGENT-01 已安装的宿主可以加载 ATB Agent 测试装配)$ scripts/tests/bin/agent/host-loading-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - ATB-AGENT-01 已安装的宿主可以加载 ATB Agent 测试装配
````

- 2026-11-30T06:10:41.186Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261130-002 · 483b14a81dfaa4f246d7e66303ca6e1d9fa5eff0 · `node --test --test-name-pattern ^(?:SC-18 未登记的宿主协议在创建时明确报错|SC-02 Agent 命令经 ZCode Bash 工具执行并自动经过守卫|SC-03 Agent 命令经 Codex exec_command 工具执行并轮询会话|SC-04 Agent 认领与上报经终端工具真实执行并改变业务状态|SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行|SC-12 执行后拒绝保留已发生的副作用|SC-15 命令超时在工具返回值中标明|SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘|SC-19 Codex 终端工具在钩子中的规范名是 Bash|SC-16 Codex 执行会话可轮询并取消|SC-09 Edit 读取后替换成功，旧文本不匹配时工具失败|SC-20 Bash、exec_command 与补丁入口都保留守卫覆盖|SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截|SC-13 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分|SC-08 Write 覆盖已有文件前须经同一实例读取，外部改写后须重读|SC-17 读取状态与钩子配置按实例隔离|SC-06 Agent Write 直写条目状态文件被拦截且文件未变|SC-07 Agent Edit 直写条目状态文件等价拦截|SC-14 守卫异常退出时宿主继续执行工具)$ scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 Agent 命令经 ZCode Bash 工具执行并自动经过守卫
ok 2 - SC-03 Agent 命令经 Codex exec_command 工具执行并轮询会话
ok 3 - SC-04 Agent 认领与上报经终端工具真实执行并改变业务状态
ok 4 - SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行
ok 5 - SC-06 Agent Write 直写条目状态文件被拦截且文件未变
ok 6 - SC-07 Agent Edit 直写条目状态文件等价拦截
ok 7 - SC-08 Write 覆盖已有文件前须经同一实例读取，外部改写后须重读
ok 8 - SC-09 Edit 读取后替换成功，旧文本不匹配时工具失败
ok 9 - SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截
ok 10 - SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘
ok 11 - SC-12 执行后拒绝保留已发生的副作用
ok 12 - SC-13 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分
ok 13 - SC-14 守卫异常退出时宿主继续执行工具
ok 14 - SC-15 命令超时在工具返回值中标明
ok 15 - SC-16 Codex 执行会话可轮询并取消
ok 16 - SC-17 读取状态与钩子配置按实例隔离
ok 17 - SC-18 未登记的宿主协议在创建时明确报错
ok 18 - SC-19 Codex 终端工具在钩子中的规范名是 Bash
ok 19 - SC-20 Bash、exec_command 与补丁入口都保留守卫覆盖
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-30T06:10:42.405Z · /Users/adichou/Documents/src/agent-team-board · 26363e1eff4846d143b5da49d96b11ef77851fcf · `node --test --test-name-pattern ^(?:ATB-AGENT-01 已安装的宿主可以加载 ATB Agent 测试装配)$ scripts/tests/bin/agent/host-loading-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - ATB-AGENT-01 已安装的宿主可以加载 ATB Agent 测试装配
````

- 2026-11-30T06:10:42.799Z · /Users/adichou/Documents/src/agent-team-board · 26363e1eff4846d143b5da49d96b11ef77851fcf · `node --test --test-name-pattern ^(?:SC-18 未登记的宿主协议在创建时明确报错|SC-02 Agent 命令经 ZCode Bash 工具执行并自动经过守卫|SC-03 Agent 命令经 Codex exec_command 工具执行并轮询会话|SC-04 Agent 认领与上报经终端工具真实执行并改变业务状态|SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行|SC-12 执行后拒绝保留已发生的副作用|SC-15 命令超时在工具返回值中标明|SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘|SC-19 Codex 终端工具在钩子中的规范名是 Bash|SC-16 Codex 执行会话可轮询并取消|SC-09 Edit 读取后替换成功，旧文本不匹配时工具失败|SC-20 Bash、exec_command 与补丁入口都保留守卫覆盖|SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截|SC-13 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分|SC-08 Write 覆盖已有文件前须经同一实例读取，外部改写后须重读|SC-17 读取状态与钩子配置按实例隔离|SC-06 Agent Write 直写条目状态文件被拦截且文件未变|SC-07 Agent Edit 直写条目状态文件等价拦截|SC-14 守卫异常退出时宿主继续执行工具)$ scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 Agent 命令经 ZCode Bash 工具执行并自动经过守卫
ok 2 - SC-03 Agent 命令经 Codex exec_command 工具执行并轮询会话
ok 3 - SC-04 Agent 认领与上报经终端工具真实执行并改变业务状态
ok 4 - SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行
ok 5 - SC-06 Agent Write 直写条目状态文件被拦截且文件未变
ok 6 - SC-07 Agent Edit 直写条目状态文件等价拦截
ok 7 - SC-08 Write 覆盖已有文件前须经同一实例读取，外部改写后须重读
ok 8 - SC-09 Edit 读取后替换成功，旧文本不匹配时工具失败
ok 9 - SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截
ok 10 - SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘
ok 11 - SC-12 执行后拒绝保留已发生的副作用
ok 12 - SC-13 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分
ok 13 - SC-14 守卫异常退出时宿主继续执行工具
ok 14 - SC-15 命令超时在工具返回值中标明
ok 15 - SC-16 Codex 执行会话可轮询并取消
ok 16 - SC-17 读取状态与钩子配置按实例隔离
ok 17 - SC-18 未登记的宿主协议在创建时明确报错
ok 18 - SC-19 Codex 终端工具在钩子中的规范名是 Bash
ok 19 - SC-20 Bash、exec_command 与补丁入口都保留守卫覆盖
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261130-002/1796019026844-3896205d`。
