# 测试报告 — BUG-20261222-009 待人工决策问题文件的格式引导把长答复引向仅 200 字的补充说明，加载答案后保存失败

- 时间：2026-12-22T15:13:37.648Z
- 执行者：dev-atb-15
- 测试框架：node:test + @playwright/test（lite 链，v2 只跑 lint 与本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-009
- 上报时工作区 HEAD：22d15924930d2958934988336b47ba54e649596f

按已确认用例修复：两处复制提示词的书写格式行内写明各栏字数上限（决策面板答复≤2000字/补充说明≤200字并引导较长内容写在答复行；分析确认面板两栏各≤400字），保持单行、仍以格式行收尾（REQ-20261207-003 SC-02 / REQ-20261203-004 SC-AF-07 契约不变）；两面板「加载答案」回填后按服务端读取响应新增的 overruns 清单在面板反馈区即时提示超长处（题号+栏名+实际字数+上限，字数口径与保存校验同源 f_clipped 码点数，确认面板按答复优先/补充说明兜底的最终值判定），保存校验与回填口径不变。引入来源：REQ-20261207-003（提示词未告知字数上限，长内容被引向仅200字的补充说明）。改动文件：scripts/web/app.js、scripts/web/actions/holds.mjs、confirms.mjs、scripts/lib/hold-store.mjs、confirm-store.mjs、scripts/web/i18n.js（EN_DYNAMIC 新增三档词条，中英往返自检通过；反馈区改 innerText 写入使多行消息逐行可译）。验证：npm run lint 全仓 0错0警（exit 0）；本单 answer-file-limits-bug-20261222-009 4 例开发前 4 fail 转开发后 4 pass；回归 REQ-20261207-003（9例）/REQ-20261203-004/REQ-20261217-011/i18n-wiring 同族并行 28 例全过、requirements-holds 与 hold-panel-isolation 14 例全过；新用例稳定性复核单跑 5 遍全过、与同族并行通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T00:15:15.951Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-009 · 70c89495067af74246b7821e65d834f964fef1fd · `npm run lint` · 通过（退出码 0）
- 2026-12-23T00:17:01.552Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-009 · 70c89495067af74246b7821e65d834f964fef1fd · `node --test --test-name-pattern ^(?:SC-01 决策面板提示词写明两栏字数上限与长内容归属|SC-02 分析确认面板提示词写明两栏字数上限|SC-03 决策面板加载答案对超长栏即时提示|SC-04 分析确认面板加载答案对超长题即时提示)$ scripts/tests/ui/tasks/answer-file-limits-bug-20261222-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 决策面板提示词写明两栏字数上限与长内容归属
ok 2 - SC-02 分析确认面板提示词写明两栏字数上限
ok 3 - SC-03 决策面板加载答案对超长栏即时提示
ok 4 - SC-04 分析确认面板加载答案对超长题即时提示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T00:17:04.013Z · /Users/adichou/Documents/src/agent-team-board · 469cf5238923b1a66203cf792f50ed4e39e9b3bb · `node --test --test-name-pattern ^(?:SC-01 决策面板提示词写明两栏字数上限与长内容归属|SC-02 分析确认面板提示词写明两栏字数上限|SC-03 决策面板加载答案对超长栏即时提示|SC-04 分析确认面板加载答案对超长题即时提示)$ scripts/tests/ui/tasks/answer-file-limits-bug-20261222-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 决策面板提示词写明两栏字数上限与长内容归属
ok 2 - SC-02 分析确认面板提示词写明两栏字数上限
ok 3 - SC-03 决策面板加载答案对超长栏即时提示
ok 4 - SC-04 分析确认面板加载答案对超长题即时提示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-009/1797984398485-e09b507f`。
