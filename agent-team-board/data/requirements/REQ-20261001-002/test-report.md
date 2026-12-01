# 测试报告 — REQ-20261001-002 发送更新说明到 ASC 前，需要判断更新说明是否 markdown 格式，如果是，则转换为普通文本格式再发送。

- 时间：2026-12-01T15:21:12.737Z
- 执行者：zcode-dev-loop-1201
- 测试框架：node:test + playwright（lite 链黑盒：页面驱动生产前后端 + 模拟 ASC 服务观测）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261001-002
- 上报时工作区 HEAD：87051a59f84f6e3593cefc8546d4363c30d6e198

发送 ASC 前判定更新说明是否 Markdown 并转换为普通文本：beta-flow 新增判定/转换纯函数（十类构造规则表：标题/列表/引用/围栏/分割线/强调/行内代码/链接/图片；蛇形命名下划线不误伤；连续空行压缩；纯文本逐字节透传），同步链路在解析后转换、转换后按 4000 上限截断，解析不再预截断，板内账与 ASC 实收同一份转换后文本；missing/failed/重试语义不变。开源选型：strip-markdown@6 核验不一致（删代码块内容/丢链接地址/重排换行）不引入，按 design 自研理由执行。lint 零诊断；本单 6 例红转绿，boundary 25 例全绿（含修订断言 5 处）；build 分区回归唯一失败为 dev 既有失败（build-docs-prompt SC-03，与本单无关）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T15:21:13.053Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261001-002 · 87051a59f84f6e3593cefc8546d4363c30d6e198 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T15:23:07.556Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261001-002 · 87051a59f84f6e3593cefc8546d4363c30d6e198 · `node --test --test-name-pattern ^(?:SC-WN-03 既有本地化 PATCH 通路收到转换后文本|SC-WN-01 Markdown 小节转换为纯文本写入 ASC|SC-WN-04 转换后超长文本按 4000 上限截断|SC-WN-06 手动重试同步发送转换后文本)$ scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-WN-01 Markdown 小节转换为纯文本写入 ASC
ok 2 - SC-WN-03 既有本地化 PATCH 通路收到转换后文本
ok 3 - SC-WN-04 转换后超长文本按 4000 上限截断
ok 4 - SC-WN-06 手动重试同步发送转换后文本
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T15:23:11.341Z · /Users/adichou/Documents/src/agent-team-board · 14af14968a756000ecbbd95c60ac965c05f34f56 · `node --test --test-name-pattern ^(?:SC-WN-03 既有本地化 PATCH 通路收到转换后文本|SC-WN-01 Markdown 小节转换为纯文本写入 ASC|SC-WN-04 转换后超长文本按 4000 上限截断|SC-WN-06 手动重试同步发送转换后文本)$ scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-WN-01 Markdown 小节转换为纯文本写入 ASC
ok 2 - SC-WN-03 既有本地化 PATCH 通路收到转换后文本
ok 3 - SC-WN-04 转换后超长文本按 4000 上限截断
ok 4 - SC-WN-06 手动重试同步发送转换后文本
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261001-002/1796138472954-6b994531`。
