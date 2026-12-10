# 测试报告 — BUG-20261126-006 独立工作区守卫漏拦：cd 进工作区后用相对路径写源码，无认领锁也放行

- 时间：2026-11-27T19:51:49.889Z
- 执行者：zcode-batch-137-7
- 测试框架：node:test
- 覆盖率：100%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-006
- 上报时工作区 HEAD：39f9e71a4d5712d2c6a9f24ab88d3fdacfbacfe8

修复独立工作区守卫漏拦：Bash 相对写目标按命令实际执行目录归一（宿主 workdir + cd/pushd/popd 逐段跟踪），落点不可知时命令文本提及本仓库工作区即保守拦。本单 4 用例修复前 4/4 红、修复后 4/4 绿；受影响既有守卫用例 58 例全绿；npm run lint 全仓通过。引入来源 REQ-20261125-005（882e8bd6 引入 f_tokenAbsOf/f_denyIfWorktreeLocked，git log -S 核对）。留痕 docs/agent-team-board/dispatch/runs/run-20261128-523/。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T01:56:49.278Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-006 · e49f7f8d23fda5f86e6cacdf8db66e51d6f9c49e · `npm run lint` · 通过（退出码 0）
- 2026-11-28T01:56:56.446Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-006 · e49f7f8d23fda5f86e6cacdf8db66e51d6f9c49e · `node --test --test-name-pattern ^(?:SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截|SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截|SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截|SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截)$ scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截
ok 2 - SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截
ok 3 - SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截
ok 4 - SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261126-006/1795831009196-f365ceef`。
