# 测试报告 — BUG-20261204-005 定时测试失败：SC-01 留存时就不存在的文件条目不拦下上报 等 269 条用例

- 时间：2026-12-07T12:21:43.348Z
- 执行者：dev-loop-1207e
- 测试框架：node:test+playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005
- 上报时工作区 HEAD：f5ad04b75c763a200848dba7b2318a34d881edb1

续开发复验轮（实现前几轮已合回 dev 773f78ea）：本轮零改动，工作区 d0f2fcac 全量复验——lint 0 错 0 警；登记防线用例 7/7、bin/agent 245/245、bin/tasks 158/158、package 护栏 7/7 全绿；UI 抽验 117/117 绿（上架目标六例+SC-BATCH-COMMIT-01、tasks/refine-agent/dispatch/refine-hold-continue/item-delete、refine-verification、doc-ctx-menu），269 清单抽验零复现。EXPECT-05 讨论菜单清理裁定已被 BUG-20261204-009 恢复入口替代（行为由该单专属用例守护），上架目标桥接验收仍成立。范围外已知红：analysis SC-01/02/03 属 REQ-20261206-002 beta 模式回归，已归因不并入。引入来源：REQ-20261201-012、REQ-20261203-001、REQ-20261203-003。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T12:21:46.535Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · f5ad04b75c763a200848dba7b2318a34d881edb1 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T12:23:57.690Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · f5ad04b75c763a200848dba7b2318a34d881edb1 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-07T12:23:57.885Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-005 · f5ad04b75c763a200848dba7b2318a34d881edb1 · `node --test --test-name-pattern ^(?:守卫夹具清单条目在仓库存在且副本与源码一致|夹具副本内的相对导入含动态import都能在插件根解析到文件|宿主钩子配置调起的守卫脚本都在夹具拷贝清单内|状态文件未播种时新建状态文件被拦截且不落盘|卸载文件卷后重建夹具世界守卫仍拦截重复直写|夹具世界里执行拦截的是守卫副本而非仓库源码)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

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

- 2026-12-07T12:23:58.496Z · /Users/adichou/Documents/src/agent-team-board · af6eefb4197f9285cc413371a37dd9abb9488cd4 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-07T12:23:58.682Z · /Users/adichou/Documents/src/agent-team-board · af6eefb4197f9285cc413371a37dd9abb9488cd4 · `node --test --test-name-pattern ^(?:守卫夹具清单条目在仓库存在且副本与源码一致|夹具副本内的相对导入含动态import都能在插件根解析到文件|宿主钩子配置调起的守卫脚本都在夹具拷贝清单内|状态文件未播种时新建状态文件被拦截且不落盘|卸载文件卷后重建夹具世界守卫仍拦截重复直写|夹具世界里执行拦截的是守卫副本而非仓库源码)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具清单条目在仓库存在且副本与源码一致
ok 2 - 夹具副本内的相对导入含动态import都能在插件根解析到文件
ok 3 - 宿主钩子配置调起的守卫脚本都在夹具拷贝清单内
ok 4 - 状态文件未播种时新建状态文件被拦截且不落盘
ok 5 - 卸载文件卷后重建夹具世界守卫仍拦截重复直写
ok 6 - 夹具世界里执行拦截的是守卫副本而非仓库源码
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-005/1796646106441-0f43fa64`。
