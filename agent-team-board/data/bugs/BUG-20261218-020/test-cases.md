# BUG-20261218-020 用例说明

本单修的是发布落账的范围取数：落账那一刻要按「发布成功那一刻的有效范围」固化 `items.json` 并自动完成条目，而不是沿用创建时的两份旧清单。用例经发布运行 HTTP 接口驱动完整发布流程（内存 Git + 内存文件系统 + npm 命令边界打桩），读运行记录、`items.json` 与条目状态文件做独立观测。

## 用例统计

- 总数：2 个用例，全部为本轮新登记的红灯用例（实现前红灯），都在本单新文件 `scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs`。
- 预期行为对应：EXPECT-01 → SC-01；EXPECT-02 → SC-01；EXPECT-03 → SC-02；EXPECT-04 → SC-01（场景内混入计划内待接受条目 003 做排除断言）；EXPECT-05 → SC-01 与 SC-02 的已发布清单读取断言（「落账前失败不写 items.json」的既有护栏在 `release-stack-support-req-20261218-007.test.mjs`，属护栏用例不重复登记）。
- 执行命令与结果（2026-12-19，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-020`）：
  - `npm run lint` → 通过（0 错误 0 警告）。
  - `node --test scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs` → 实现前 2 个用例全部红灯，红灯位置正是本单待实现行为：
    - SC-01 红在「条目 002 应随发布自动完成」：实得 `merged` !== `done`（此前的发布成功、冻结基线、001 完成断言均通过，证明夹具链路正常、红在缺陷本身）。
    - SC-02 红在「固化清单应补记 004 与 005」：实得 `items.json` 只有 005（此前的发布成功、004/005 自动完成、autoDone 断言均通过）。
  - 开发按设计实现「落账重算有效范围」后两例转绿：同一命令重跑 → 2 通过 0 失败。
  - 稳定性复核：本文件单跑循环 5 轮全部通过（每轮 2 通过 0 失败）；与相邻同族文件 `release-run-steps-req-20261215-004.test.mjs` 并行跑一次全部通过（5 通过 0 失败）。
  - 受影响既有用例复核（按被改入口「落账取数」反查，同日全部通过）：`release-run-steps-req-20261215-004`、`release-stack-support-req-20261218-007`、`release-items-detail-req-20261216-015` 合跑 7 通过 0 失败；`release-info-tabs-req-20261215-004`、`release-publish-auth-req-20261215-004`、`release-remote-links-req-20261214-013`、`swift-release-maintest-req-20261216-012` 合跑 13 通过 0 失败。
- 用例影响（按被改入口「落账取数」反查全部发布用例，留档）：

| 既有用例文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| `scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs`（SC-01 断言 items.json 含其条目） | 不受影响，保持原断言 | 夹具唯一条目是存量旧形态（开发中且已上报、提交在 dev），按设计「有效范围的已合入形态沿用 i_mergedScope 判定（含旧形态）」口径，重算结果与现冻结清单相同，仍为 [REQ-20261001-001] |
| `scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs`（落账前失败不写 items.json） | 不受影响 | 写入时机不动，仍只在发布成功那一步写 |
| `scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs`、`release-remote-links-req-20261214-013.test.mjs`、`swift-release-maintest-req-20261216-012.test.mjs`、`release-info-tabs-req-20261215-004.test.mjs` | 不受影响 | 全程发布但不断言清单内容；夹具无计划外合入条目，有效范围与现状相同 |
| `scripts/tests/ui/build/release-items-detail-req-20261216-015.test.mjs` | 不受影响 | 只读已发布固化清单（种子直接写 items.json），读取路径不动 |

## 具体用例

### EXPECT-01 版本计划创建之后才合入 dev 的条目随发布自动完成

对应 README 预期行为：发布成功那一刻已合入、提交随版本上了发布标签的计划外条目（典型是发布检查需求），发布成功后自动变成「已完成」，`autoDone.completed` 包含它；判定依据是落账那一刻看板的实际合入状态，不是创建时清单快照。

#### 正常流程

##### SC-01 计划外合入的条目随发布自动完成并进固化清单

- 前置数据：版本计划 2.0.2 清单为条目 001（已合入、有提交）与条目 003（待接受）；发布运行创建后条目 002（发布检查需求形态）的提交才进入 dev。
- 真实入口操作：`POST /api/build-publish/from-build` 创建运行 → `git` 提交条目 002 → `POST /api/build-publish/run/<id>/start` 启动发布。
- 明确预期：发布成功；001、002 状态文件均为 `done`；`autoDone.completed` 含 002；条目 002 在固化清单里带真实提交号。
- 独立观测：运行记录 `run.json`、`runtime/status/<ID>.json`、版本计划目录 `items.json` 三个落盘事实互证，不只看 HTTP 响应。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs` · `testPostPlanMergeItemCompletesOnRelease`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs",
  "method": "testPostPlanMergeItemCompletesOnRelease"
}
```

### EXPECT-02 固化清单 items.json 按发布成功那一刻重算

对应 README 预期行为：`items.json` 内容是发布成功那一刻重新取的有效范围，不再沿用发布运行创建时冻结的 `frozen.items`；自动完成与 `items.json` 消费同一份范围解析。

#### 正常流程

##### SC-01 计划外合入的条目随发布自动完成并进固化清单（主分组 EXPECT-01）

同一条用例覆盖本预期：基线断言创建时冻结清单只有 001，落账后 `items.json` 与 `GET /api/build/state` 已发布版本清单都同时含 001 与 002、不含 003——固化内容 ≠ 冻结快照即为「按落账时刻重算」的直接证据。引用见 EXPECT-01 的 SC-01 代码引用块。

### EXPECT-03 计划清单内条目按「随版本实际发出」补记归属（人工已确认）

对应 README 预期行为：版本计划创建时清单里的条目，发布成功时处于已合入形态的都补记进本次 `items.json` 并自动完成——无关联提交的、提交已包含于上一版本标签的都算；不做独立补账机制。

#### 正常流程

##### SC-02 计划内无提交与提交在上一版本标签的条目补记固化清单

- 前置数据：版本计划 2.0.2 清单为条目 004（已合入、无关联提交）与条目 005（已合入、提交在上一版本标签 `v1.0.0` 上）。
- 真实入口操作：创建发布运行（基线断言冻结清单只有 005）→ 启动发布 → 等收尾。
- 明确预期：发布成功；004、005 状态均为 `done`，`autoDone.completed` 恰含两者；`items.json` 同时含 004 与 005。
- 独立观测：状态文件、运行记录 `autoDone`、`items.json` 与已发布版本清单读取互证。
- 实际文件/方法：`scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs` · `testPlanItemsBackfilledIntoItemsJson`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs",
  "method": "testPlanItemsBackfilledIntoItemsJson"
}
```

### EXPECT-04 没随版本发出的条目不自动完成、不进固化清单

对应 README 预期行为：发布成功时还不是已合入形态的条目保持原状态、不进 `items.json`（计划清单内有它也不例外）；落账那一刻提交不在发布标签上的条目不按「计划外合入」补记。

#### 正常流程

##### SC-01 计划外合入的条目随发布自动完成并进固化清单（主分组 EXPECT-01）

同一条用例覆盖本预期：场景内条目 003 在计划清单里但处于待接受，断言发布成功后仍是 `submitted`，`autoDone.completed` 与 `items.json` 都不含它——计划内成员身份不能替代已合入要求。SC-02 的基线断言（无提交条目 004 进不了创建时冻结清单）同时约束了「计划外集合按提交可达性判定」的取数前提。引用见 EXPECT-01 与 EXPECT-03 的代码引用块。

### EXPECT-05 已发布版本的既有口径不变

对应 README 预期行为：已发布版本条目清单仍读 `items.json`；发布在落账前失败不写 `items.json`。

#### 正常流程

##### SC-01 / SC-02 的已发布清单读取断言（主分组分别为 EXPECT-01 / EXPECT-03）

两条用例都在发布成功后调 `GET /api/build/state`，断言已发布版本 `released` 为真且条目清单与 `items.json` 同口径——读取路径不因本单改动而变化。「落账前失败不写 items.json」由既有护栏用例 `scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` 继续守护，护栏不登记、不重复建设。
