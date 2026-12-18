# 测试报告 — REQ-20261218-013 发布模块创建的发布检查需求默认要已接受

- 时间：2026-12-18T19:33:34.696Z
- 执行者：dev-loop-28
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-013
- 上报时工作区 HEAD：327988e92acf95e8738720d3f657e240ed752ea6

复工续做：实现已在停放提交完成（发布检查需求按标题识别、稳定性与 dev-clean 检查均排除、创建即 accepted 走既有创建并接受通路、说明正文与页面稳定性文案中英文同步）；本轮按交回裁决补 SC-03 预期值修订（ok→done）。npm run lint 通过；本单 5/5 通过；受影响既有用例 release-stability 8/8；SC-05 界面用例单跑 10 遍全过、与同族文件并行 13/13。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:46:28.998Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-013 · 2fc35466e282c9afdf5ae6cab372173d984eb4fa · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:48:36.006Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-013 · 2fc35466e282c9afdf5ae6cab372173d984eb4fa · `node --test --test-name-pattern ^(?:SC-01 发布检查需求创建即已接受|SC-02 已接受发布检查需求不使版本未稳定|SC-03 已接受发布检查需求不阻塞一键发布|SC-04 说明正文写自动接受留痕口径|SC-05 稳定性说明写明发布检查需求不计入)$ scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布检查需求创建即已接受
ok 2 - SC-02 已接受发布检查需求不使版本未稳定
ok 3 - SC-03 已接受发布检查需求不阻塞一键发布
ok 4 - SC-04 说明正文写自动接受留痕口径
ok 5 - SC-05 稳定性说明写明发布检查需求不计入
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:48:38.016Z · /Users/adichou/Documents/src/agent-team-board · 2b7e31e12d6609c1313d5fff9bc970323c031d21 · `node --test --test-name-pattern ^(?:SC-01 发布检查需求创建即已接受|SC-02 已接受发布检查需求不使版本未稳定|SC-03 已接受发布检查需求不阻塞一键发布|SC-04 说明正文写自动接受留痕口径|SC-05 稳定性说明写明发布检查需求不计入)$ scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布检查需求创建即已接受
ok 2 - SC-02 已接受发布检查需求不使版本未稳定
ok 3 - SC-03 已接受发布检查需求不阻塞一键发布
ok 4 - SC-04 说明正文写自动接受留痕口径
ok 5 - SC-05 稳定性说明写明发布检查需求不计入
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-013/1797626624335-638964db`。
