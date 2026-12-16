# 测试报告 — BUG-20261217-013 全量测试失败被记成通过：npm 项目按 TAP 失败清单判通过、不看退出码，pretest lint 失败时清单为空

- 时间：2026-12-16T23:21:11.564Z
- 执行者：dev-4
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-013
- 上报时工作区 HEAD：4fb66857f6d7e400e5f8d80d83b6ae0c01d82a92

修复引入来源 BUG-20261212-010（合回后自动全量测试与重跑核心）遗留的 npm 分支判定漏改：scripts/lib/batch.mjs f_runRoundFullTest 改为仅「发起过失败用例重跑且清单清空」按通过留痕，pretest 失败等无 TAP 输出的非 0 退出按失败留痕并保留日志原文，notice 与 fail 申报随之归正。验证：npm run lint 0 错误 0 警告；本单 2 条登记用例转绿（SC-01/SC-02）；回归护栏 12 条全绿（dev-loop-fulltest-bug-20261212-010 / rerun-req-20261214-007 / rerun-pass-bug-req-20261215-001，重跑转通过口径不变）。无新增用例，无 litenvi 能力缺口。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T23:56:53.583Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-013 · f4ab5992bfdec220c5fa5ea75edb6d05ce3549ce · `npm run lint` · 通过（退出码 0）
- 2026-12-16T23:58:20.241Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-013 · f4ab5992bfdec220c5fa5ea75edb6d05ce3549ce · `node --test --test-name-pattern ^(?:SC-01 无TAP输出的非0退出按失败留痕|SC-02 失败留痕写真实失败且fail申报可归档)$ scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 无TAP输出的非0退出按失败留痕
ok 2 - SC-02 失败留痕写真实失败且fail申报可归档
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T23:58:21.106Z · /Users/adichou/Documents/src/agent-team-board · 3fc2f33d834bd7b10678897c3c6df34a98af1a11 · `node --test --test-name-pattern ^(?:SC-01 无TAP输出的非0退出按失败留痕|SC-02 失败留痕写真实失败且fail申报可归档)$ scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 无TAP输出的非0退出按失败留痕
ok 2 - SC-02 失败留痕写真实失败且fail申报可归档
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-013/1797465413477-65c07f69`。
