# 设计 — BUG-20261225-008 检视报告摘要新增 SKILLS 文件变更第六分类后 item-report 与 per-commit 存量用例仍断言五行

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（状态 merged，经 `atb list` 核验存在）。

引入提交：`4a31c4a9b`（功能，2026-12-25 12:28 +0800）。`scripts/web/app.js` 检视报告摘要 rows 数组在「需求说明文档变更」与「产品文档变更」之间插入第六分类行（注释标注 REQ-20261221-004 SPEC-07）：`...(!timeline ? [] : [{ ...f_cat('SKILLS 文件变更', perCommit.skills.length ? f_statusSummary(perCommit.skills) : '无变更', []), split: f_timelineSplit('skills') }])`；聚合 groups 同步新增 `skills: []`，case-dev-changes.mjs 逐笔 entry 同步新增 `skills` 键。

### 证据链

1. `scripts/tests/ui/requirements/item-report.test.mjs:167`：`assert.equal(await changes.locator('.report-row').count(), 5, '报告应摘要显示配置、测试、公开接口、需求说明与产品文档五类')` —— 旧五分类口径（注释还引用 REQ-20261215-005 第五分类加入时的「共五行」表述）；本轮失败 actual = 6。
2. `scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs:76`：`await expect(locator('#reportSummary .report-row')).toHaveCount(5)`（「检视应提供五个分类」）；Playwright 轮询 14 次均 6 elements。
3. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 7939（`not ok 1473`）与行 8135（`not ok 1509`）。
4. 主仓单跑各 2 遍均稳定复现；上一轮（04-25 轮，合回前）无此两例失败。
5. 定性：第六分类是 REQ-20261221-004 SPEC-07 的有意行为（同批新用例 project-dirs-review-req-20261221-004.test.mjs 已按新口径断言），本两用例属存量断言未同步，不是产品回归。

### 修复落点

只改测试：item-report.test.mjs 与 per-commit-req-20261201-002.test.mjs 的五行断言更新为六分类口径，并补 SKILLS 行空态断言；复核同用例内按位置/索引取行的相邻断言。
