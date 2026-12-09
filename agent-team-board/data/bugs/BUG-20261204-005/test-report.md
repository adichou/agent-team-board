# 测试报告 — BUG-20261204-005 定时测试失败：SC-01 留存时就不存在的文件条目不拦下上报 等 269 条用例

- 时间：2026-12-09T02:43:21.182Z
- 执行者：dev-worker
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005
- 上报时工作区 HEAD：89ad079af767b4c8e750315cef2b2c58eeafae16

EXPECT-06 落实（run-20261209-881）：serve-beta-mode 用例文件 f_betaServe/f_defaultServe 不传端口时从子进程环境剔除 ATB_PORT/ATB_MODE，SC-01~SC-07 与防线用例断言零改动，业务代码零改动。先红后绿：修复前 8 例 7 绿 1 红（红灯即登记的 SC-BUG-20261204-005-01，断言与登记逐字一致），修复后该文件 8/8 绿；ATB_PORT=7777 ATB_MODE=beta 与 ATB_PORT=8888 定时现场同款环境下 SC-03 复跑均绿；文件级 npx eslint 与全仓 npm run lint 均退出码 0。EXPECT-06c 归下次定时运行实证。归因：测试用例自身继承启动环境（REQ-20261206-002 验收用例，2026-12-09 经用户决定并入本单）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T02:43:51.978Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · 89ad079af767b4c8e750315cef2b2c58eeafae16 · `npm run lint` · 通过（退出码 0）
- 2026-12-09T02:45:22.891Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · 89ad079af767b4c8e750315cef2b2c58eeafae16 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-09T02:45:23.037Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · 89ad079af767b4c8e750315cef2b2c58eeafae16 · `node --test --test-name-pattern ^(?:SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT)$ scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT
````

- 2026-12-09T02:45:43.652Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · 89ad079af767b4c8e750315cef2b2c58eeafae16 · `node --test --test-name-pattern ^(?:守卫夹具清单条目在仓库存在且副本与源码一致|夹具副本内的相对导入含动态import都能在插件根解析到文件|宿主钩子配置调起的守卫脚本都在夹具拷贝清单内|状态文件未播种时新建状态文件被拦截且不落盘|卸载文件卷后重建夹具世界守卫仍拦截重复直写|夹具世界里执行拦截的是守卫副本而非仓库源码)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具清单条目在仓库存在且副本与源码一致
ok 2 - 夹具副本内的相对导入含动态import都能在插件根解析到文件
ok 3 - 宿主钩子配置调起的守卫脚本都在夹具拷贝清单内
ok 4 - 状态文件未播种时新建状态文件被拦截且不落盘
ok 5 - 卸载文件卷后重建夹具世界守卫仍拦截重复直写
ok 6 - 夹具世界里执行拦截的是守卫副本而非仓库源码
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T02:45:44.220Z · /Users/adichou/Documents/src/agent-team-board · a948f8a04414179448a514a776f30e3c8bbcdec3 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-09T02:45:44.355Z · /Users/adichou/Documents/src/agent-team-board · a948f8a04414179448a514a776f30e3c8bbcdec3 · `node --test --test-name-pattern ^(?:SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT)$ scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT
````

- 2026-12-09T02:46:04.959Z · /Users/adichou/Documents/src/agent-team-board · a948f8a04414179448a514a776f30e3c8bbcdec3 · `node --test --test-name-pattern ^(?:守卫夹具清单条目在仓库存在且副本与源码一致|夹具副本内的相对导入含动态import都能在插件根解析到文件|宿主钩子配置调起的守卫脚本都在夹具拷贝清单内|状态文件未播种时新建状态文件被拦截且不落盘|卸载文件卷后重建夹具世界守卫仍拦截重复直写|夹具世界里执行拦截的是守卫副本而非仓库源码)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具清单条目在仓库存在且副本与源码一致
ok 2 - 夹具副本内的相对导入含动态import都能在插件根解析到文件
ok 3 - 宿主钩子配置调起的守卫脚本都在夹具拷贝清单内
ok 4 - 状态文件未播种时新建状态文件被拦截且不落盘
ok 5 - 卸载文件卷后重建夹具世界守卫仍拦截重复直写
ok 6 - 夹具世界里执行拦截的是守卫副本而非仓库源码
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-005/1796784231900-eba60fe5`。
