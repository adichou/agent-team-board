# 设计 — BUG-20261225-002 设置页新增模块开关分区后三个存量分区计数用例仍断言恰七个入口，全量测试稳定红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261219-004（增加发布模块的特性开关，标准模式默认为关，调试模式默认为开；状态 merged，经 `atb list` 核验存在）。

引入提交：`d4c23af2b`（feat: 增加发布模块的特性开关…REQ-20261219-004，2026-12-25 10:54 +0800）。该提交在 `scripts/web/app.js` 的 `f_paintSettingsView` 左栏导航末尾（「数据布局」之后）新增了无条件渲染的第八个入口按钮 `<button … data-panel="settings-modules">模块开关</button>`，这是其自身规格 SPEC-04 的设计内行为（「任何模式下，设置页左栏新增『模块开关』分区」），实现本身没有问题。

问题出在用例同步：同单的测试提交 `74b998dc5`（test: … REQ-20261219-004）修订了 settings.test.mjs、site-nav.test.mjs、site-layout.test.mjs、project.test.mjs、layout-req-20261124-001 等一批导航 / 分区计数用例，但漏掉了断言「设置分区恰好七个」的三个文件——`project-dirs-panel-req-20261224-003.test.mjs`（REQ-20261224-003 用例，ef102ddee 起断言七入口）、`settings-homepage-offline-req-20261210-006.test.mjs`（REQ-20261210-006 用例）、`settings-layout-req-20261031-001.test.mjs`（REQ-20261031-001 用例）。

### 证据链

1. `git show d4c23af2b -- scripts/web/app.js`：`f_paintSettingsView` 的左栏 nav 在 `data-panel="settings-layout"`（数据布局）按钮之后新增 `data-panel="settings-modules"`（模块开关）按钮；该提交 stat 只含 scripts/web/ 六个文件，不含任何测试文件。
2. 三个失败用例文件最后一次改动均为 `ef102ddee`（test: 受保护目录应该合并到项目目录的配置中 REQ-20261224-003，2026-12-25 07:37），早于 d4c23af2b（10:54），断言停留在七入口。
3. 因果实证（git worktree 只读比对，未动主仓）：
   - `d4c23af2b^`（= 74b998dc5）上单跑三个文件：11 例全部 ok；
   - dev 顶部（含 d4c23af2b）单跑同三个文件：恰 3 例 not ok，断言 `8 !== 7`，实际清单末尾为「模块开关」。
4. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T03-09-38-348Z.log` 行 9697 / 9836 / 9867 三例 `8 !== 7`；重跑 2 轮结论一致，失败稳定、非并发时序问题。

## 根因分析

REQ-20261219-004 落地时只把「模块开关」当作顶栏「发布」页签的开关来修订导航用例，漏盘点「设置页左栏分区数」这组精确计数断言的存量用例；实现按 SPEC-04 无条件渲染第八分区后，三个用例的 `assert.equal(names.length, 7)` / `assert.equal(…, 7)` 立即失配。属于「实现按新规格变化、存量用例未随单修订」的回归，不是业务功能缺陷。

## 方案

修订三个用例的分区计数断言：七入口 → 八入口，清单按实现顺序补「模块开关」（任务流程 / 项目目录 / 定时发布 / 依赖库调试 / 上架目标 / Git 工作流 / 数据布局 / 模块开关），与 74b998dc5 修订其他导航计数用例同一口径；不改动 `scripts/web/app.js` 实现（其行为符合 REQ-20261219-004 SPEC-04）。顺带核对三个文件内其余依赖入口清单的断言（如英文界面 Project directories、默认面板等）是否需要同步。

**开源选型（REQ-20260909-015）**：本单为用例断言修订，不引入任何依赖，不涉及开源库。

## 风险与边界

- 只动测试断言，不动实现；修复后需确认 REQ-20261219-004 自己的两条用例（build-flag-beta / build-flag-default）与设置页相关其余用例仍绿。
- 若后续有「分区计数」被多处复制的模式，建议开发时顺带评估把「设置分区清单」收敛为单一事实源常量（属可选优化，不在本单必做范围）。
