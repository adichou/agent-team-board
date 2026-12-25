# 设计 — BUG-20261225-007 清单对比分组改四组后 release-diff-layout 存量用例仍断言旧三组标题

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（状态 merged，经 `atb list` 核验存在）。

引入提交：`4a31c4a9b`（功能，2026-12-25 12:28 +0800）。`git log -L334,334:scripts/lib/release-inspect.mjs` 定位到该提交把分组标题映射从 `const groupTitle = { config: '配置变更', api: '公开接口变更', docs: '产品文档变更' }` 改为 `const groupTitle = { skills: 'SKILLS 文件', config: '配置文件', docs: '产品使用文档', api: '对外接口文件' }`（REQ-20261221-004 把清单对比改为 SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件四组，release-inspect.mjs 文件头注释同口径）。

### 证据链

1. `scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs:95`：`assert.deepEqual(groupTitles.filter(...), ['配置变更', '公开接口变更', '产品文档变更'], '分组标题应为三类…')` —— 仍是旧三组口径；同批测试提交 8b662d95e 的 `--stat` 里没有这个文件（更新了 config-scope / prompt / scroll / check-diff-coverage 等其他 release-diff 用例，独漏本用例）。
2. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 6116（`not ok 1123`），actual 即四组新标题。
3. 主仓单跑 2 遍均稳定复现；上一轮（04-25 轮，合回前）无此失败。
4. 定性：分组改造是 REQ-20261221-004 的有意行为（新用例 project-dirs-release-diff-req-20261221-004.test.mjs 按四组断言），本用例属存量断言未同步，不是产品回归。

### 修复落点

只改测试：`release-diff-layout-req-20261216-016.test.mjs` 第 95 行附近的三组断言更新为四组新标题；顺带复核用例内其余相邻断言在新渲染下的事实口径。
