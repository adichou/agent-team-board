# BUG-20261220-020 用例说明

## 用例统计

本单是测试用例偶发失败（flaky）修复，全部 4 个用例集中在
`scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`（方法：`testSkippedShowsQuery`、`testCompletedRunCanQuery`、`testMissingVersionOffersUpload`、`testQueryFailureCanRetry`）。

- EXPECT-01（定位无歧义、确定通过）：对应 SC-01，修订既有用例 SC-03 的模块页签定位（原 106 行 `getByRole('button', { name: '发布', exact: true })` → `.view-tab[data-view="build"]`），产品断言不变。
- EXPECT-02（产品行为不变）：对应 SC-02（SC-01 ～ SC-04 整体），四个用例的断言、种子与 npm 桩全部保持原样，本单不新增、不删除、不弱化任何用例。

用例影响：修改 1 处（SC-03 定位语句，修订原因与依据见 README「定位结论」与 design.md 根因表）；保留 4 处（SC-01 ～ SC-04 断言不变）。修订后实跑命令与结果：`node --test scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs`，连续 4 轮每轮 4/4 通过；`npx eslint` 该文件 0 错误 0 警告。

无红灯用例声明：本单不引入任何产品新行为——修复对象是用例自身的定位器歧义，修订后的用例对现行产品代码即为确定绿灯，不存在可产出有效断言红灯的「本单新行为」，故不登记 code-ref-js 引用（护栏与回归都以既有用例承载，具体文件 / 方法已在上面与各用例说明中写明）。

## 具体用例

### EXPECT-01 用例对「发布」模块页签的定位无歧义且确定通过

对应 SC-03（方法 `testMissingVersionOffersUpload`，文件同上）。修订点只有重载后的模块页签点击一句：改按 `.view-tab[data-view="build"]` 属性定位，消除与发布启动按钮（`[data-rel-start]`，可访问名称同为「发布」）的角色歧义；补传路径的其余断言（确认缺失前只查询不上传、补传恰好一次、复用原运行产物）逐条保留。

#### 正常流程

##### SC-01 重载恢复后点模块页签不再偶发失败

- 前置数据：SC-03 原装配（已发布版本、Git 成功 + npm 跳过的历史运行、npm 桩先回 E404 再回成功）。
- 真实入口操作：缺失查询 → `page.reload()` → 点击 `.view-tab[data-view="build"]` → 选版本 → 进发布页签 → 点「补传 npm 包」。
- 明确预期：点击不再依赖恢复渲染时序，整条补传路径确定通过（验收：连续多轮实跑全绿，见统计）。

### EXPECT-02 被测产品行为不变

对应 SC-01 ～ SC-04 整体（方法见统计）。本单不修改产品源码，四个用例验证的行为——跳过运行保留查询入口（`testSkippedShowsQuery`）、精确查询不重复上传（`testCompletedRunCanQuery`）、缺失确认后的补传与产物复用（`testMissingVersionOffersUpload`）、查询超时可重试且不上传（`testQueryFailureCanRetry`）——断言与预期逐字保留，作为本单的回归护栏。

#### 正常流程

##### SC-02 修订后四个既有用例全部继续通过

- 前置数据与操作：与修订前完全一致（同文件、同装配、同断言）。
- 明确预期：实跑 4 轮均 4/4 通过，无新增失败、无跳过。

## 场景登记

- SCEN-01 重载恢复现场与点击的时序竞争不再影响 SC-03 结果（对应：EXPECT-01 SC-01）。
- SCEN-02 修订不触碰产品行为与既有断言（对应：EXPECT-02 SC-02）。
