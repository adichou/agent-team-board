# 测试报告 — REQ-20261201-004 发布模块的版本号要针对 nodejs 技术栈的，要回写到 package.json 中。并且支持在版本发布中发布本地版本包（npm pack）

- 时间：2026-12-06T06:29:43.718Z
- 执行者：zcode-loop-1206
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004
- 上报时工作区 HEAD：1b2f70e4165cbf699984aa36917e34cf6ba85c51

复工轮修复 QA 报告两问题：①发布入口不再剥发行号 v 前缀，v1.2.3/1.2.3-beta.01 按登记口径判不通过、1.2.3+build.1 通过（SC-24 红→绿，README SPEC-08 补示例）；②修复 f_jsonValueSpans 截断 lock 死循环（QA run-20261206-120558-caab 缺陷），新增 SC-32 回归。本单用例 32/32 绿，lint 0 错 0 警，相邻发布用例无回归（SC-22 红属 BUG-20261203-010 既有问题，HEAD 复测确认与本轮无关）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T06:29:50.663Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004 · 798189e2c42261c60c86821606bc7b3f7ac86235 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T06:31:12.037Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004 · 798189e2c42261c60c86821606bc7b3f7ac86235 · `node --test --test-name-pattern ^(?:SC-01 本地项目检查显示版本且不改文件|SC-11 已配置仓库回写后打包并上传|SC-16 scoped 包名产物文件名转换|SC-02 取消确认不改文件不打包|SC-30 无锁文件确认窗写明不涉及且发布计划顺序正确|SC-03 本地项目确认后回写并打包|SC-04 没有 lock 文件时只改 package\.json|SC-19 回写只替换 version 字面量并保留其余字节|SC-31 连点两次确认只打包一次|SC-17 带仓库上传失败保留回写与已发布|SC-28 带仓库项目打包失败时不上传也不置为已发布|SC-12 预发布号合法而一节两段不合法|SC-06 发行号不合法检查不通过|SC-24 构建号合法而 v 前缀与预发布前导零不合法|SC-13 清单读不到时检查不通过|SC-14 清单缺包名时检查不通过|SC-07 清单不可用检查不通过|SC-25 清单不是对象或缺版本号时检查不通过|SC-18 遮罩关闭取消不改文件|SC-29 带仓库项目取消确认不回写不上传|SC-08 回写失败发布失败|SC-21 锁文件写失败时 package\.json 不部分落盘|SC-22 回写失败排除故障后可再次发布|SC-23 锁文件不是合法 JSON 时回写失败不落盘|SC-32 锁文件被截断或末尾多逗号时回写快速失败不卡死|SC-15 打包失败后重试成功|SC-09 打包失败保留回写|SC-10 产物校验失败|SC-26 pack 输出不是 JSON 时产物校验失败|SC-27 运行目录里找不到产物时校验失败|SC-05 版本已一致时照常发布|SC-20 清单已一致而锁文件落后时只同步锁文件)$ scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` · 通过（退出码 0）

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
ok 19 - SC-19 回写只替换 version 字面量并保留其余字节
ok 20 - SC-20 清单已一致而锁文件落后时只同步锁文件
ok 21 - SC-21 锁文件写失败时 package.json 不部分落盘
ok 22 - SC-22 回写失败排除故障后可再次发布
ok 23 - SC-23 锁文件不是合法 JSON 时回写失败不落盘
ok 24 - SC-32 锁文件被截断或末尾多逗号时回写快速失败不卡死
ok 25 - SC-24 构建号合法而 v 前缀与预发布前导零不合法
ok 26 - SC-25 清单不是对象或缺版本号时检查不通过
ok 27 - SC-26 pack 输出不是 JSON 时产物校验失败
ok 28 - SC-27 运行目录里找不到产物时校验失败
ok 29 - SC-28 带仓库项目打包失败时不上传也不置为已发布
ok 30 - SC-29 带仓库项目取消确认不回写不上传
ok 31 - SC-30 无锁文件确认窗写明不涉及且发布计划顺序正确
ok 32 - SC-31 连点两次确认只打包一次
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-004/1796538590402-bbc0cc59`。
