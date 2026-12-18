# 测试报告 — BUG-20261219-002 版本发布检查需求应明确只保留一份许可证正文

- 时间：2026-12-18T18:55:40.248Z
- 执行者：dev-loop-14
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-002
- 上报时工作区 HEAD：4f2cac8a3f5a43dfa14f1bea0632c5feb1929956

修复发布检查需求许可证文案：自动生成正文不再把 LICENSE.md 列入不存在即自动创建清单，改为只保留一份许可证正文的专门指引（先检查 LICENSE/LICENSE.md 等候选、已有合法许可沿用原许可与版权、重复副本保留主文件清理多余且条款冲突先人工确认、完全缺失才按项目声明许可或默认 MIT 准备）。引入来源 REQ-20261215-004 已核验。验证：npm run lint 通过；本单关联 scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs 9 条全过（含登记的 SC-01 与既有 SC-07 原断言），单跑循环 5 轮全过，与同族 release-diff/release-plan-create 并行复核 9/9 通过。无新增开发用例，未改已确认用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:04:53.737Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-002 · 8e7bcbd4afd678227a34a4513630137bed23060b · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:06:25.183Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-002 · 8e7bcbd4afd678227a34a4513630137bed23060b · `node --test --test-name-pattern ^(?:SC-01 发布检查需求区分许可文件场景)$ scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布检查需求区分许可文件场景
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:06:26.486Z · /Users/adichou/Documents/src/agent-team-board · 1f9525690afa2fc884e8495ecce5f0e0c7327a5a · `node --test --test-name-pattern ^(?:SC-01 发布检查需求区分许可文件场景)$ scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布检查需求区分许可文件场景
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-002/1797624293619-a0d638d0`。
