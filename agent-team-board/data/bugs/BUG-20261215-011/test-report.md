# 测试报告 — BUG-20261215-011 npm 两步验证面板形态下没有「查询版本」与「重试」入口：浏览器验证失败后无法向仓库核对收口，也无法重新发布

- 时间：2026-12-15T06:43:54.079Z
- 执行者：worker-zcode-20261215-1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-011
- 上报时工作区 HEAD：e629625b185b6792f49565f697fdda93527f989d

面板分支补「重试」/「查询版本」兜底操作区（纯渲染层，后端口径不变）；本单 5 例、lint、i18n 接线与构建页 i18n 用例全过；界面用例稳定性复核单跑 10 遍与同族并行 22/22 全过。SC-05 曾交回分析修订控件（#bldRelCancel）后复核绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-15T06:44:52.750Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-011 · e629625b185b6792f49565f697fdda93527f989d · `npm run lint` · 通过（退出码 0）
- 2026-12-15T06:46:28.418Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-011 · e629625b185b6792f49565f697fdda93527f989d · `node --test --test-name-pattern ^(?:SC-01 面板形态提供查询版本入口且查到即收口不重复上传|SC-02 面板形态查询失败转待核对并保留再次查询入口|SC-03 面板形态查询确认不存在时面板保留且标记不丢|SC-04 面板形态重试先查询并直接收口不再上传|SC-05 重试弹窗独占查询入口且取消后面板形态入口恢复)$ scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 面板形态提供查询版本入口且查到即收口不重复上传
ok 2 - SC-02 面板形态查询失败转待核对并保留再次查询入口
ok 3 - SC-03 面板形态查询确认不存在时面板保留且标记不丢
ok 4 - SC-04 面板形态重试先查询并直接收口不再上传
ok 5 - SC-05 重试弹窗独占查询入口且取消后面板形态入口恢复
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-15T06:46:42.750Z · /Users/adichou/Documents/src/agent-team-board · 1d19d3c37867fd8dc9d7ed08ff06db96039791ec · `node --test --test-name-pattern ^(?:SC-01 面板形态提供查询版本入口且查到即收口不重复上传|SC-02 面板形态查询失败转待核对并保留再次查询入口|SC-03 面板形态查询确认不存在时面板保留且标记不丢|SC-04 面板形态重试先查询并直接收口不再上传|SC-05 重试弹窗独占查询入口且取消后面板形态入口恢复)$ scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 面板形态提供查询版本入口且查到即收口不重复上传
ok 2 - SC-02 面板形态查询失败转待核对并保留再次查询入口
ok 3 - SC-03 面板形态查询确认不存在时面板保留且标记不丢
ok 4 - SC-04 面板形态重试先查询并直接收口不再上传
ok 5 - SC-05 重试弹窗独占查询入口且取消后面板形态入口恢复
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-011/1797317092669-7313abba`。
