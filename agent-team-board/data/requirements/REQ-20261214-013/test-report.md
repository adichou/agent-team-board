# 测试报告 — REQ-20261214-013 版本发布页签中，已推送和已发布需要带上相应的远端地址，方便用户直接查看

- 时间：2026-12-16T11:01:46.592Z
- 执行者：dev-8
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-013
- 上报时工作区 HEAD：9467833f02af3d25c5e0b480bf2fa24f706d8474

发布流程推送与发布步骤带远端地址链接：build-publish.mjs 新增 f_originWebBaseOf（origin 地址推导网页基址，https 直接取、git@ 与 ssh:// 换 https、其余降级）与 f_npmPackageUrlOf（npm 官方仓库映射 npmjs.com 包页、其他仓库按地址拼包名），push 步成功落盘 links 三条（dev/主分支/v标签），publish 步上传成功经 f_stepNpmPublished 落盘 links 一条（覆盖正常上传、验证码重试、网页验证三条成功路径；对账收口与跳过步不带链接），本地路径 origin 降级为说明文字附原始地址、不阻断发布；build.js relStepRow 把 links 渲染为步骤行内新标签页链接。验证：npm run lint 通过；本单关联用例 release-remote-links SC-01～SC-04 全绿 4/4，分析确认受影响的 release-run-steps 与 release-publish-auth 既有用例全绿（合计 9/9）；SC-04 界面用例单跑循环 3 次通过并与相邻同族文件并行通过。未引入开源库。开发未新增用例，用例文档不变。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:30:19.741Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-013 · d578c271d1e557d80504afb594ed58bd6a8beb9f · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:32:10.012Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261214-013 · d578c271d1e557d80504afb594ed58bd6a8beb9f · `node --test --test-name-pattern ^(?:SC-01 推送与发布步骤带远端地址链接|SC-02 SSH远端与自建仓库的地址推导|SC-04 发布页签渲染远端地址链接|SC-03 本地路径远端降级不阻断发布)$ scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 推送与发布步骤带远端地址链接
ok 2 - SC-02 SSH远端与自建仓库的地址推导
ok 3 - SC-03 本地路径远端降级不阻断发布
ok 4 - SC-04 发布页签渲染远端地址链接
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T12:32:12.167Z · /Users/adichou/Documents/src/agent-team-board · c319a6d8cd597184dfb3b55e2c64b243995237cc · `node --test --test-name-pattern ^(?:SC-01 推送与发布步骤带远端地址链接|SC-02 SSH远端与自建仓库的地址推导|SC-04 发布页签渲染远端地址链接|SC-03 本地路径远端降级不阻断发布)$ scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 推送与发布步骤带远端地址链接
ok 2 - SC-02 SSH远端与自建仓库的地址推导
ok 3 - SC-03 本地路径远端降级不阻断发布
ok 4 - SC-04 发布页签渲染远端地址链接
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261214-013/1797424219595-28d6dfb5`。
