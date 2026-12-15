# 测试报告 — BUG-20261215-001 看板目录下 dev 全量测试 140 例失败：收口合回报「整理提交后工作区仍有未提交改动」，同一代码在条目工作区全过

- 时间：2026-12-15T05:32:17.590Z
- 执行者：worker-zcode-glm-5.3-flash
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-001
- 上报时工作区 HEAD：a989726a59d5b43c6fedd0e41f47f8c4cc9c0234

不修业务代码：根因为看板目录滞留 litenvi-node 1.1.0（树差异命令静默返回空），上游 1.2.0 已修复，升级已由 REQ-20261214-014 合入。工作区 lint 通过，收口回归用例 bin 97+11、ui 19 全过，双目录一致性 20/20 对照一致

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-15T06:23:35.977Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-001 · 2aa37dba8e86b63fbf7c58d65df9ec0ba010cb30 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-001/1797315815885-685ff1af`。
