# 测试报告 — BUG-20261224-002 清单登记键多写 node-diff3 一行使「清单登记与真实依赖字段保持一致」用例在 dev 上失败

- 时间：2026-12-24T00:41:22.640Z
- 执行者：agent-team-board-BUG-20261224-002
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-002
- 上报时工作区 HEAD：1319dc70822b478f6496312a0d2b266189f1229c

删除 package.json「//」登记段多写的 node-diff3 一行，登记恢复恰两条；运行依赖与锁文件未动。关联用例修复前红后绿，同文件 12 例全过，本单文件 lint 0 诊断。全仓 lint 另有 22 个既有诊断，源自依赖库调试链接的未发布插件新规则，dev 同样存在（属 REQ-20261224-001 范围），与本单无关，详见 runs/run-20261224-1395/lint-full.log

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T05:15:51.239Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-002 · 762037a7b94a42f0aa7a01ec0d2bdd39bb68830c · `npm run lint` · 通过（退出码 0）
- 2026-12-24T05:17:45.316Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-002 · 762037a7b94a42f0aa7a01ec0d2bdd39bb68830c · `node --test --test-name-pattern ^(?:清单登记与真实依赖字段保持一致)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单登记与真实依赖字段保持一致
````


## 合回后复验

- 2026-12-24T05:17:46.013Z · /Users/adichou/Documents/src/agent-team-board · 6cb69114f01aaf49f71b55cd77ccb51a22d5ecab · `npm install` · 通过（退出码 0）

- 2026-12-24T05:17:47.077Z · /Users/adichou/Documents/src/agent-team-board · 6cb69114f01aaf49f71b55cd77ccb51a22d5ecab · `node --test --test-name-pattern ^(?:清单登记与真实依赖字段保持一致)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单登记与真实依赖字段保持一致
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261224-002/1798089350986-99f06c54`。
