# 测试报告 — REQ-20261201-004 发布模块的版本号要针对 nodejs 技术栈的，要回写到 package.json 中。并且支持在版本发布中发布本地版本包（npm pack）

- 时间：2026-12-01T10:09:23.743Z
- 执行者：zcode-batch-20261201-165-1
- 测试框架：node:test + playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004
- 上报时工作区 HEAD：5268a7f36c1528f0ff31c8f58067477944accbc7

版本发布步骤：有 package.json 的项目检查阶段只读展示版本（npm 发布 / 本地版本包），确认后回写 package.json 与 package-lock.json 的 version（保留原格式）、npm pack 到发布运行目录并核对产物；本地模式不上传、结果显示产物路径；带仓库沿用上传恰好一次；回写/打包/核对失败按环节反馈且运行置为失败。lint 通过；本单 11 例红转绿，关联既有 15 例通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T10:09:27.146Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004 · 5268a7f36c1528f0ff31c8f58067477944accbc7 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T10:10:28.603Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-004 · 5268a7f36c1528f0ff31c8f58067477944accbc7 · `node --test --test-name-pattern ^(?:SC-VP-01 本地项目检查显示版本且不改文件|SC-VP-11 已配置仓库回写后打包并上传|SC-VP-02 取消确认不改文件不打包|SC-VP-03 本地项目确认后回写并打包|SC-VP-04 没有 lock 文件时只改 package\.json|SC-VP-06 发行号不合法检查不通过|SC-VP-07 清单不可用检查不通过|SC-VP-08 回写失败发布失败|SC-VP-09 打包失败保留回写|SC-VP-10 产物校验失败|SC-VP-05 版本已一致时照常发布)$ scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-VP-01 本地项目检查显示版本且不改文件
ok 2 - SC-VP-02 取消确认不改文件不打包
ok 3 - SC-VP-03 本地项目确认后回写并打包
ok 4 - SC-VP-04 没有 lock 文件时只改 package.json
ok 5 - SC-VP-05 版本已一致时照常发布
ok 6 - SC-VP-06 发行号不合法检查不通过
ok 7 - SC-VP-07 清单不可用检查不通过
ok 8 - SC-VP-08 回写失败发布失败
ok 9 - SC-VP-09 打包失败保留回写
ok 10 - SC-VP-10 产物校验失败
ok 11 - SC-VP-11 已配置仓库回写后打包并上传
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T10:10:34.916Z · /Users/adichou/Documents/src/agent-team-board · 5d6b532c068096916c2d430bf89d14f58b14e556 · `node --test --test-name-pattern ^(?:SC-VP-01 本地项目检查显示版本且不改文件|SC-VP-11 已配置仓库回写后打包并上传|SC-VP-02 取消确认不改文件不打包|SC-VP-03 本地项目确认后回写并打包|SC-VP-04 没有 lock 文件时只改 package\.json|SC-VP-06 发行号不合法检查不通过|SC-VP-07 清单不可用检查不通过|SC-VP-08 回写失败发布失败|SC-VP-09 打包失败保留回写|SC-VP-10 产物校验失败|SC-VP-05 版本已一致时照常发布)$ scripts/tests/ui/build/publish-version-req-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-VP-01 本地项目检查显示版本且不改文件
ok 2 - SC-VP-02 取消确认不改文件不打包
ok 3 - SC-VP-03 本地项目确认后回写并打包
ok 4 - SC-VP-04 没有 lock 文件时只改 package.json
ok 5 - SC-VP-05 版本已一致时照常发布
ok 6 - SC-VP-06 发行号不合法检查不通过
ok 7 - SC-VP-07 清单不可用检查不通过
ok 8 - SC-VP-08 回写失败发布失败
ok 9 - SC-VP-09 打包失败保留回写
ok 10 - SC-VP-10 产物校验失败
ok 11 - SC-VP-11 已配置仓库回写后打包并上传
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-004/1796119767061-5201a9ed`。
