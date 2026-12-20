# 测试报告 — REQ-20261220-007 2.0.2 发布检查第 2 次

- 时间：2026-12-20T12:49:38.805Z
- 执行者：worker-a
- 测试框架：litenvi-node v2：npm run lint + 本单关联用例

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-007
- 上报时工作区 HEAD：36fec6f9b0dc68ae92944c65b56b07a57dac0ce6

2.0.2 发布检查第 2 次收口：版本号 2.0.2 已写入 package.json、package-lock.json 与三个宿主插件清单共 5 文件 6 处且各处一致；中英 CHANGELOG 均有 2.0.2 段落；根目录仅一份无扩展名 LICENSE（逐字照抄 litenvi-node MIT 正文，版权行 Copyright (c) 2026 adi chou），git ls-files 无 LICENSE.md，全仓检索 0 残留；六组中英发布文档已按 2.0.2 口径核对更新。上一轮许可证改名改动（含守卫豁免、打包清单、发布流水线、i18n 词条与夹具同步）已在工作分支，本轮复核 lint 0 错误 0 警告 + 本单关联用例 184 例全过（0 失败），三项留痕已写入 test-report.md。发布/推送/npm 上传由人工发起。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T13:44:32.298Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-007 · 880d6369dc5c80021353eb5076ceaf37aaa86877 · `npm run lint` · 通过（退出码 0）

## 合回后复验

- 2026-12-20T13:46:19.666Z · /Users/adichou/Documents/src/agent-team-board · ef587f578703f5f6677e3f85e3c643a10c6860ac · `npm install` · 通过（退出码 0）

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261220-007/1797773942058-6313c2c4`。
