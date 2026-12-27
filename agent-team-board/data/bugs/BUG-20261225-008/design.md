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

## 分析轮复核与修订记录（2026-12-25）

### 登记时「未验证项」的复核结论

1. **行序与索引**：摘要「详情」按钮的 `data-summary-tips` 索引按行位置生成（app.js 摘要渲染处 `${marks.tips}="${i}"`，rows.map 序号），第六行插在第 4 位（需求说明之后、产品文档之前），行序为 配置(0) → 测试(1) → 公开接口(2) → 需求说明(3) → SKILLS 文件(4) → 产品文档(5)。item-report 用例只点索引 0/1/2（配置、公开接口、测试弹层），全部位于插入点之前——**紧随行数断言之后的按索引断言不受影响**；按标签取行（filter hasText「需求说明文档变更」等）与统计口径文案断言同样不受影响，逐条复核通过。
2. **全仓反查无其他使用点**：检索全部引用 `.report-row` 的测试文件共 23 个，按「行数」断言摘要分类的只有本单两处；per-commit 同文件 SC-PER-COMMIT-02 按标签断言需求说明行空态，不受影响。其余文件取行方式均为按标签或按块定位，无按行数断言的使用点（清单与逐文件核对见 test-cases.md 影响说明表）。
3. **第六行空态口径核实**：SKILLS 行与产品文档行同构——夹具无项目目录 SKILLS 文件条目时 `perCommit.skills` 为空，计数段显示「无变更」（app.js：`perCommit.skills.length ? f_statusSummary(perCommit.skills) : '无变更'`）；SKILLS 非空场景由 REQ-20261221-004 同批用例 project-dirs-review-req-20261221-004.test.mjs 覆盖（3 例，本轮复跑 3/3 绿）。

### 已执行的修订（分析轮按 v2 合同直接修订用例）

- `scripts/tests/ui/requirements/item-report.test.mjs`：文件头注释 五类 → 六类（列出 SKILLS 文件，标注 REQ-20261221-004 与本单号）；行数断言处行注释同步六行口径、`assert.equal(…count(), 5…)` → `6`（诊断消息列六分类名）；紧随其后新增第六行空态断言（filter hasText「SKILLS 文件变更」containText「无变更」）。写法沿第五分类加入时的既有范式（提交 a8c1a1e31，REQ-20261215-005）。
- `scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs`：方法注释「五个分类」→「六个分类」（标注 REQ-20261215-005 / REQ-20261221-004 与本单号）；行注释同步、`toHaveCount(5)` → `toHaveCount(6)`；紧随其后新增同款空态断言。
- 两文件内其余断言与夹具零改动；生产代码零改动。

### 红绿证据（工作区 atb/BUG-20261225-008，基线 809917502，Node v22.12.0）

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 修订前基线 | `node --test scripts/tests/ui/requirements/item-report.test.mjs scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` | 4 例中恰 SC-ITEM-REPORT-01 与 SC-PER-COMMIT-01 两例红（红点均在五行断言，actual 6） |
| 修订后复跑 | 同上 | 4 例全绿（`# pass 4 / # fail 0`） |
| 修订文件 lint | `npx eslint <两文件> --max-warnings 0` | 0 错 0 警 |
| 全量 lint | `npm run lint` | 退出码 0 |
| 护栏回归 | `node --test scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs` | 3/3 绿 |

### 收尾口径

本单没有待实现的新行为（修复 = 存量断言同步，生产行为 REQ-20261221-004 已实现且正确），无红灯用例可登记：refine done 走 `--no-red-tests` 声明（理由：旧断言的红即本 Bug 症状本身，修订后用例在当前代码即为绿），条目不自动转入计划、待人工核对。开发阶段按 test-cases.md 执行命令复核红绿与 lint，收口提交由系统完成。
