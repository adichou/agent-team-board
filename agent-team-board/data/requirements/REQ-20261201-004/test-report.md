# 测试报告 — REQ-20261201-004 发布模块的版本号要针对 nodejs 技术栈的，要回写到 package.json 中。并且支持在版本发布中发布本地版本包（npm pack）

- 时间：2026-12-04T18:07:19.647Z
- 执行者：zcode-dev-1205-3
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004
- 上报时工作区 HEAD：296bc4cbeca528f2415964e8a4fddab22294714a

复工复核轮：实现未改（REQ-20261201-010 口径已在先轮合入），复跑本单关联用例 scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs 18/18 绿（含按 010 口径修订的 SC-17 保持已发布断言），ESLint 该文件 0 错误 0 警告；随收口把分析轮 SC-17 修订与 SC-01~18 改号测试文件合回 dev

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T18:07:21.955Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004 · 296bc4cbeca528f2415964e8a4fddab22294714a · `npm run lint` · 通过（退出码 0）
- 2026-12-04T18:08:32.070Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004 · 296bc4cbeca528f2415964e8a4fddab22294714a · `node --test --test-name-pattern ^(?:SC-01 本地项目检查显示版本且不改文件|SC-11 已配置仓库回写后打包并上传|SC-16 scoped 包名产物文件名转换|SC-02 取消确认不改文件不打包|SC-03 本地项目确认后回写并打包|SC-04 没有 lock 文件时只改 package\.json|SC-17 带仓库上传失败保留回写与已发布|SC-12 预发布号合法而一节两段不合法|SC-06 发行号不合法检查不通过|SC-13 清单读不到时检查不通过|SC-14 清单缺包名时检查不通过|SC-07 清单不可用检查不通过|SC-18 遮罩关闭取消不改文件|SC-08 回写失败发布失败|SC-15 打包失败后重试成功|SC-09 打包失败保留回写|SC-10 产物校验失败|SC-05 版本已一致时照常发布)$ scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 本地项目检查显示版本且不改文件
ok 2 - SC-02 取消确认不改文件不打包
ok 3 - SC-03 本地项目确认后回写并打包
ok 4 - SC-04 没有 lock 文件时只改 package.json
ok 5 - SC-05 版本已一致时照常发布
ok 6 - SC-06 发行号不合法检查不通过
ok 7 - SC-07 清单不可用检查不通过
ok 8 - SC-08 回写失败发布失败
ok 9 - SC-09 打包失败保留回写
ok 10 - SC-10 产物校验失败
ok 11 - SC-11 已配置仓库回写后打包并上传
ok 12 - SC-12 预发布号合法而一节两段不合法
ok 13 - SC-13 清单读不到时检查不通过
ok 14 - SC-14 清单缺包名时检查不通过
ok 15 - SC-15 打包失败后重试成功
ok 16 - SC-16 scoped 包名产物文件名转换
ok 17 - SC-17 带仓库上传失败保留回写与已发布
ok 18 - SC-18 遮罩关闭取消不改文件
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T18:08:41.372Z · /Users/adichou/Documents/src/agent-team-board · fc4bd13f6292636e0c785c7b37ebf6845e78238a · `node --test --test-name-pattern ^(?:SC-01 本地项目检查显示版本且不改文件|SC-11 已配置仓库回写后打包并上传|SC-16 scoped 包名产物文件名转换|SC-02 取消确认不改文件不打包|SC-03 本地项目确认后回写并打包|SC-04 没有 lock 文件时只改 package\.json|SC-17 带仓库上传失败保留回写与已发布|SC-12 预发布号合法而一节两段不合法|SC-06 发行号不合法检查不通过|SC-13 清单读不到时检查不通过|SC-14 清单缺包名时检查不通过|SC-07 清单不可用检查不通过|SC-18 遮罩关闭取消不改文件|SC-08 回写失败发布失败|SC-15 打包失败后重试成功|SC-09 打包失败保留回写|SC-10 产物校验失败|SC-05 版本已一致时照常发布)$ scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 本地项目检查显示版本且不改文件
ok 2 - SC-02 取消确认不改文件不打包
ok 3 - SC-03 本地项目确认后回写并打包
ok 4 - SC-04 没有 lock 文件时只改 package.json
ok 5 - SC-05 版本已一致时照常发布
ok 6 - SC-06 发行号不合法检查不通过
ok 7 - SC-07 清单不可用检查不通过
ok 8 - SC-08 回写失败发布失败
ok 9 - SC-09 打包失败保留回写
ok 10 - SC-10 产物校验失败
ok 11 - SC-11 已配置仓库回写后打包并上传
ok 12 - SC-12 预发布号合法而一节两段不合法
ok 13 - SC-13 清单读不到时检查不通过
ok 14 - SC-14 清单缺包名时检查不通过
ok 15 - SC-15 打包失败后重试成功
ok 16 - SC-16 scoped 包名产物文件名转换
ok 17 - SC-17 带仓库上传失败保留回写与已发布
ok 18 - SC-18 遮罩关闭取消不改文件
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-004/1796407641814-79479389`。
