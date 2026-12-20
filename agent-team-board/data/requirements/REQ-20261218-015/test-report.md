# 测试报告 — REQ-20261218-015 发布模块中的变更记录的内容要根据 ATB 是中文还是英文自动切换，除非没有对应的语言版本的文件

- 时间：2026-12-18T19:18:26.169Z
- 执行者：dev-loop-22
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-015
- 上报时工作区 HEAD：2b876a3096bd219fa82d2a2c281a75c8411912e7

变更记录按界面语言读取与回退已落地：服务端 i_changelogSection 对应语言文件不存在才回退另一语言文件、文件在缺当前版本段不回退（返回 missing），成功响应带实际来源 file 字段；前端 ensureChangelog 携带 lang、缓存按版本+语言归属，i18n 切换语言派发 atb:lang-change，发布模块正在看基本信息即重取（沿用加载态）；区块标题来源文件名跟随实际展示文件，词条入 i18n 动态词典中英同步。验证：本单 7 用例全过（登记 5 转绿+护栏 2）、受影响既有用例 4 过、i18n 相关 10 过、npm run lint 通过；界面用例单跑 5 轮全过、与同族两文件并行（3 并发）11 用例全过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:08:07.361Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-015 · 170b06cd3092c1171ee9ac1c449b5b5554d55bbc · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:09:36.626Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-015 · 170b06cd3092c1171ee9ac1c449b5b5554d55bbc · `node --test --test-name-pattern ^(?:SC-01 英文界面变更记录显示 CHANGELOG_en\.md 内容且请求带 lang=en|SC-02 英文请求且 CHANGELOG_en\.md 缺失时回退读 CHANGELOG\.md|SC-03 中文请求且 CHANGELOG\.md 缺失时回退读 CHANGELOG_en\.md|SC-05 英文界面且英文文件缺当前版本段时显示未生成不回退中文内容|SC-04 界面语言切换后变更记录内容即时跟随)$ scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 英文界面变更记录显示 CHANGELOG_en.md 内容且请求带 lang=en
ok 2 - SC-02 英文请求且 CHANGELOG_en.md 缺失时回退读 CHANGELOG.md
ok 3 - SC-03 中文请求且 CHANGELOG.md 缺失时回退读 CHANGELOG_en.md
ok 4 - SC-04 界面语言切换后变更记录内容即时跟随
ok 5 - SC-05 英文界面且英文文件缺当前版本段时显示未生成不回退中文内容
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:09:39.089Z · /Users/adichou/Documents/src/agent-team-board · b2f129c5be24c56b224c390f56c985047c3e6785 · `node --test --test-name-pattern ^(?:SC-01 英文界面变更记录显示 CHANGELOG_en\.md 内容且请求带 lang=en|SC-02 英文请求且 CHANGELOG_en\.md 缺失时回退读 CHANGELOG\.md|SC-03 中文请求且 CHANGELOG\.md 缺失时回退读 CHANGELOG_en\.md|SC-05 英文界面且英文文件缺当前版本段时显示未生成不回退中文内容|SC-04 界面语言切换后变更记录内容即时跟随)$ scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 英文界面变更记录显示 CHANGELOG_en.md 内容且请求带 lang=en
ok 2 - SC-02 英文请求且 CHANGELOG_en.md 缺失时回退读 CHANGELOG.md
ok 3 - SC-03 中文请求且 CHANGELOG.md 缺失时回退读 CHANGELOG_en.md
ok 4 - SC-04 界面语言切换后变更记录内容即时跟随
ok 5 - SC-05 英文界面且英文文件缺当前版本段时显示未生成不回退中文内容
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-015/1797624487213-bbc1a970`。
