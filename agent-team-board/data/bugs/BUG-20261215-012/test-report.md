# 测试报告 — BUG-20261215-012 发布写回版本号不更新插件清单 plugin.json：npm 包已是 2.0.1，ZCode 插件版本仍显示 2.0.0

- 时间：2026-12-15T23:36:04.209Z
- 执行者：dev-k1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-012
- 上报时工作区 HEAD：661499aa0008870a830ae460b4a542c7d3ee711c

复工复验通过：写回版本号覆盖存在的三份插件清单（写回/脏检查/提交pathspec/main写回共用版本文件全集）；异常清单跳过并在步骤说明列明；清单读取失败整体失败不写任何文件；发布自动检查新增清单版本不一致△提醒（非阻断）。引入来源：REQ-20261212-005（写回范围原只有 package.json 与 lock 两个文件）。lint 0 错误 0 警告；本单 4 用例 4 pass（红灯转绿）；受影响既有用例 9+4 pass。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:12:17.704Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-012 · 199f69677481b129e15e17e97fe0feb21a30bcd1 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:13:58.756Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-012 · 199f69677481b129e15e17e97fe0feb21a30bcd1 · `node --test --test-name-pattern ^(?:SC-01 写回版本号时插件清单与包一起改为发行号|SC-02 异常清单被跳过且在写回步骤说明列明|SC-03 清单读取失败时写回整体失败且不写任何文件|SC-04 清单版本落后时自动检查提醒列明且不阻断)$ scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 写回版本号时插件清单与包一起改为发行号
ok 2 - SC-02 异常清单被跳过且在写回步骤说明列明
ok 3 - SC-03 清单读取失败时写回整体失败且不写任何文件
ok 4 - SC-04 清单版本落后时自动检查提醒列明且不阻断
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:14:02.368Z · /Users/adichou/Documents/src/agent-team-board · ad6d779badb8826794cbda8f4326f5cd8e9a9638 · `node --test --test-name-pattern ^(?:SC-01 写回版本号时插件清单与包一起改为发行号|SC-02 异常清单被跳过且在写回步骤说明列明|SC-03 清单读取失败时写回整体失败且不写任何文件|SC-04 清单版本落后时自动检查提醒列明且不阻断)$ scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 写回版本号时插件清单与包一起改为发行号
ok 2 - SC-02 异常清单被跳过且在写回步骤说明列明
ok 3 - SC-03 清单读取失败时写回整体失败且不写任何文件
ok 4 - SC-04 清单版本落后时自动检查提醒列明且不阻断
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-012/1797379937515-8949f44f`。
