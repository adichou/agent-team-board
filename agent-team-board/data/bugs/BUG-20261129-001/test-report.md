# 测试报告 — BUG-20261129-001 用例对照基准把「留存时就不存在的测试文件」当成留存失败，且同步 dev 后不清理已删除的陈旧条目，导致上报被整体拦下

- 时间：2026-11-29T06:06:52.357Z
- 执行者：zcode-batch-144-3
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-001
- 上报时工作区 HEAD：6d34ef531c1cb07326fde9ee2778d7db3a84c6fe

上一轮停放的实现已在条目分支：留存时读不到且原因为 ENOENT 的条目按认领时无此文件对照，不再判基准不可用；重新认领同步 dev 时，目标分支已删除且工作区里也不存在的文件条目移出基准；内容对象丢失、非 ENOENT 留存失败、本单自删仍拦截。本轮未改代码、未新增用例；dev 上的登记稿与分析稿在 README/design 冲突，已在条目工作区按分析稿（后于登记稿、内容为其超集）解决并合入 dev 后复跑。lint 0 错 0 警；本单用例 9/9 及关联用例共 24/24 通过；case-registration-req-20261125-004 的 4 例失败在 dev 主工作区同样失败（atb/no-missing-test-comment 命中样例文件），与本单无关。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T06:17:13.704Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-001 · bf3e34baaf169d23936aabcdf74e7ea0d4b37b1f · `npm run lint` · 通过（退出码 0）
- 2026-11-29T06:17:20.964Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-001 · bf3e34baaf169d23936aabcdf74e7ea0d4b37b1f · `node --test --test-name-pattern ^(?:SC-01 留存时就不存在的文件条目不拦下上报|SC-04 留存时就不存在的文件后来出现时按新增用例对待|SC-05 留存内容对象丢失仍拦下上报|SC-06 留存失败不是文件不存在时仍按基准不可用拦下|SC-09 干净周期里留存时就不存在的条目不影响登记检查|SC-02 同步 dev 后清理已删除文件的陈旧条目|SC-03 陈旧条目清理不包庇本单改动的已确认用例|SC-07 同步清理不移除本单自己删除、目标分支仍保留的文件条目|SC-08 同步清理不移除只在本单工作分支上的用例文件条目)$ scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 留存时就不存在的文件条目不拦下上报
ok 2 - SC-02 同步 dev 后清理已删除文件的陈旧条目
ok 3 - SC-03 陈旧条目清理不包庇本单改动的已确认用例
ok 4 - SC-04 留存时就不存在的文件后来出现时按新增用例对待
ok 5 - SC-05 留存内容对象丢失仍拦下上报
ok 6 - SC-06 留存失败不是文件不存在时仍按基准不可用拦下
ok 7 - SC-07 同步清理不移除本单自己删除、目标分支仍保留的文件条目
ok 8 - SC-08 同步清理不移除只在本单工作分支上的用例文件条目
ok 9 - SC-09 干净周期里留存时就不存在的条目不影响登记检查
(node:5766) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T06:17:21.757Z · /Users/adichou/Documents/src/agent-team-board · be3e541443a7dae4200786821c48eeed30c71e32 · `node --test --test-name-pattern ^(?:SC-01 留存时就不存在的文件条目不拦下上报|SC-04 留存时就不存在的文件后来出现时按新增用例对待|SC-05 留存内容对象丢失仍拦下上报|SC-06 留存失败不是文件不存在时仍按基准不可用拦下|SC-09 干净周期里留存时就不存在的条目不影响登记检查|SC-02 同步 dev 后清理已删除文件的陈旧条目|SC-03 陈旧条目清理不包庇本单改动的已确认用例|SC-07 同步清理不移除本单自己删除、目标分支仍保留的文件条目|SC-08 同步清理不移除只在本单工作分支上的用例文件条目)$ scripts/tests/bin/agent/baseline-stale-entries-bug-20261129-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 留存时就不存在的文件条目不拦下上报
ok 2 - SC-02 同步 dev 后清理已删除文件的陈旧条目
ok 3 - SC-03 陈旧条目清理不包庇本单改动的已确认用例
ok 4 - SC-04 留存时就不存在的文件后来出现时按新增用例对待
ok 5 - SC-05 留存内容对象丢失仍拦下上报
ok 6 - SC-06 留存失败不是文件不存在时仍按基准不可用拦下
ok 7 - SC-07 同步清理不移除本单自己删除、目标分支仍保留的文件条目
ok 8 - SC-08 同步清理不移除只在本单工作分支上的用例文件条目
ok 9 - SC-09 干净周期里留存时就不存在的条目不影响登记检查
(node:5814) Warning: Using the inspector with --test forces running at a concurrency of 1. Use the inspectPort option to run with concurrency
(Use `node --trace-warnings ...` to show where the warning was created)
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261129-001/1795933033582-21b7e671`。
