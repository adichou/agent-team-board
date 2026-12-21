# BUG-20261220-019 用例清单

## 用例统计

- 总用例数：1（本轮新增：`scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs`
  的 `testCommitScanBudgetUnderLargeBoard`）。它在同一个大背景世界（300 条目 + 仓库历史 10 → 1000
  提交）连续流程里落两条断言：EXPECT-02 护栏断言（现状实现下为绿，按「护栏用例不登记红灯引用」
  口径豁免登记）与 EXPECT-03 红灯断言（现状实现下失败，本单登记的红灯用例）。两断言合并为一条
  用例是核验时限（单文件 60 秒）与千级造数成本（平方增长）下的取舍。
- 用例与预期行为对应：

| 预期行为 | 用例 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-02 提交状态查询的子进程总调用数不随提交数增长 | 护栏断言（豁免登记：现状实现下为绿，钉「逐提交调用」形态不回归；换回逐提交 merge-base 形态时本条变红） | 1（共用） | `scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs` · `testCommitScanBudgetUnderLargeBoard` |
| EXPECT-03 大背景下连续失效时全量扫描次数有上限 | SC-01（红灯，登记） | 1（共用） | `scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs` · `testCommitScanBudgetUnderLargeBoard` |
| EXPECT-01 既有两条用例大背景化（依赖 REQ-20261202-001，未交付） | 豁免专用用例：依赖 REQ-20261202-001 的用例大背景基础设施（状态 submitted 未交付）；本单不做，见 README「未覆盖范围」 | 0 | — |
| EXPECT-04 换回逐提交形态时本单用例至少一条变红 | 豁免专用用例：这是对 EXPECT-02 护栏断言的敏感性要求，不是独立用例；由开发实现 EXPECT-03 后按 design.md 步骤执行验证 | 0 | — |
| EXPECT-05 BUG-20261219-013 预期行为第三项说明更新 | 豁免专用用例：文档改动（该单 README 一句话），无可执行断言 | 0 | — |

- 用例影响（本单对既有用例的反查）：本单只新增测试文件，不修改任何既有用例。提交状态索引
  （`/api/commit/item-status`）的调用方测试按 BUG-20261219-013 用例文档已反查的 10 个文件复核
  （panel-light-refresh、cron-tab-load、view-poll-stop、detail-commit、commit-poll-by-lane、
  card-commit-hash、batch-commit-retire、site-layout、requirements-associations、perf-cmd-log）：
  本单断言的是调用次数预算，不改接口响应口径，均不受影响；开发实现 EXPECT-03 的重建预算后需
  复跑 `board-loop-block-bug-20261219-013.test.mjs` 两条既有用例确认仍绿（缓存复用与异步闸门
  语义不变，仅重建频率变化）。
- 执行命令（分析阶段实测口径；开发阶段同命令复跑）：
  - `node --test scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs`
    （实测 46 秒：护栏断言绿——10 提交窗口与 1000 提交窗口的调用增量相同；红灯断言失败——
    「基线 3 次后连续 3 拍各有新提交，全量 git log 增量 3 次（预期 ≤1）」，即本单登记的红灯）
  - `npx eslint scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs`（0 错误 0 警告）

## 具体用例

### EXPECT-03 大背景下连续失效时全量扫描次数有上限

#### 正常流程

##### SC-01 千级提交背景下每拍失效连续轮询，全量重扫有预算

- 对应预期行为：EXPECT-03（同用例的前半段 EXPECT-02 护栏断言先执行并通过，见上文统计）。
- 前置数据：300 个条目（1 条已合入承载轮询档位）的看板；仓库历史经小历史窗口观测（10 提交）后
  批量补到 1000 个提交（主题按真实仓库形态每 5 个提交混入 1 个关联单号）。
- 真实入口操作：停在「已合入」档（主刷新链每 2 秒一拍附带 `GET /api/commit/item-status`）→
  取全量 git log 基线 → 连续 3 轮「提交一个新提交 → 等下一拍查询发出并落定」。
- 明确预期（独立观测：litenvi 子进程调用账本按 git log 命令过滤，兼容 `--no-optional-locks`
  前缀形态）：3 次连续失效期间全量 git log 增量 ≤ 1 次——失效重建应有预算（限频或增量扫描），
  不因「每拍都有新提交」而每拍全量重扫。
- 现状红灯点：索引按 HEAD 变化失效、失效即全量重建，3 轮窗口增量 3 次，断言失败（实测红灯：
  「基线 3 次后连续 3 拍各有新提交，全量 git log 增量 3 次（预期 ≤1）」）。
- 实际文件/方法：`scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs` ·
  `testCommitScanBudgetUnderLargeBoard`（本用例后半段）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs",
  "method": "testCommitScanBudgetUnderLargeBoard"
}
```

#### 异常流程

豁免专用用例：git 子进程挂起 / 超时形态已由 BUG-20261219-013 的异步化消除（挂起只影响本请求、
失败降级为仅账本聚合并留痕 perf.log），本单不重复覆盖；限频方案下索引新鲜度延迟（秒级~分钟级）
属「徽标为参考信息」的既定口径，不设新鲜度断言。

### EXPECT-02 提交状态查询的子进程总调用数不随提交数增长

护栏断言（现状实现下为绿，按口径豁免红灯登记，不设 SC 块）：同一仓库 10 提交与补到 1000 提交
两个背景，用对称窗口口径各观测一次提交状态查询的 git 子进程调用增量（切「开发中」档暂停轮询
查询 → 提交制造失效 → 切回「已合入」档触发单次查询 → 等落定取增量），断言两次增量相同且大于
0。把提交状态查询换回「每条关联提交一次 merge-base --is-ancestor」的逐提交形态时，大历史窗口
的增量随关联提交数放大，断言变红（对应验收标准第 2、4 项）。实际文件/方法：与本用例前半段
共用 `scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs` ·
`testCommitScanBudgetUnderLargeBoard`（现状实测绿：10 提交窗口与 1000 提交窗口调用增量相同）。
