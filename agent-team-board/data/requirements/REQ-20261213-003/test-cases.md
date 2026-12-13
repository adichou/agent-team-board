# 测试用例 — REQ-20261213-003 允许条目开发的根目录 Markdown 随独立工作区收口

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。用例经 mock agent 在内存 Git 世界里跑真实
> atb 命令（loop next → claim → report --run → run receipt → run autocommit），收口合回走生产
> 分组提交代码；环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-cmd-git 虚拟 Git）。

## 用例统计

- 总数：5 例，全部为登记红灯用例（本单新行为），当前 0 通过 / 5 红灯。
- 规格维度与用例分布：
  - SPEC-01 登记生效：SC-01、SC-02（2 例）。
  - SPEC-02 登记为唯一开关：SC-03（1 例）。
  - SPEC-03 归属与冲突边界：SC-04、SC-05（2 例）。
- 测试文件与方法：全部在 `scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs`——
  `testRegisteredDocAndSourceRideCloseout`（SC-01）、`testDocOnlyChangeRidesCloseout`（SC-02）、
  `testUnregisteredPathsUnaffected`（SC-03）、`testSyncedDocContentNotAttributed`（SC-04）、
  `testConflictFailsThenRetryLandsDocCommit`（SC-05）。
- 用例影响（本批新增 5 例，无既有用例需修改）：
  - 新增依据：登记标记行与「登记文档随收口文档组提交」均为本单新行为；当前实现把根第一层文档
    一律带回主工作区（git-flow.mjs `f_isRootLevelDoc` 归入 ignoredDocs、worktree.mjs
    `f_groupChangedPaths` 归入 rootDocs），不随收口提交，五例的首个新行为断言因此全部红灯。
  - 既有用例核对范围：`worktree-lifecycle-req-20261125-005` 的收口分组与 SC-13（主仓未提交改动
    不被覆盖）、`dev-loop-concurrency-req-20261212-001` 的合回编排、`deferred-mergeback-server-timer-req-20261211-009`
    的延迟合回等用例验证的既有行为在本单下不变，继续作为护栏（护栏用例不登记、不写入本条目用例）。
- 执行命令：`npm run lint`；`node --test scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs`。
- 当前红绿（2026-12-13，实现前）：lint 0 错误 0 警告；用例 5 跑 5 红，红灯均为有效断言失败
  （ERR_ASSERTION，失败于「dev 应有触及 FEATURES.md 的文档提交」及 SC-05 重试后的同款断言），
  非缺依赖、解析失败或环境穿透。
- 装配说明（影响数据形状，不影响断言口径）：测试世界使用 litenvi-node 的虚拟 Git
  （lite-cmd-git），同一文档两侧同时修改时一律按内容冲突处理、不做局部合并；因此 SC-04 的
  dev 侧改动落在另一份登记文档（GUIDE.md）上，仍验证「同步自 dev 的文档内容不计入本单文档提交」。
- 未覆盖范围说明（非登记项）：开发并发度大于 1 的延迟合回（`atb loop mergeback`）与看板服务
  后台确认 / cron 空闲补做走的异步孪生 `i_mergeBackAsync`，与本批用例驱动的同步合回共用同一套
  分组提交实现，实现时须按「两体同步维护」惯例同步修改登记逻辑；本批未为异步孪生单独立例，
  由实现评审与既有看板合回用例兜底。验收条件的其余可观察行为已全部立例。

## 具体用例

### SPEC-01 登记生效：条目 README 标记行里列出的仓库根第一层 Markdown，其在工作区内的改动（含新增与删除）在开发收口合回时并入文档组提交（主题「doc: 标题 单号」）随快进进入 dev；收口完成后主工作区不再有这些文件的未提交遗留，atb commit log 能按条目编号查到该文档提交。

#### 正常流程

##### SC-01 登记文档与源码一起修改，收口后都进 dev

- 对应规格：SPEC-01（正常流程）。
- 前置数据：条目 README 独占一行登记标记 `<!-- atb:root-docs FEATURES.md -->`；dev 基线含 FEATURES.md。
- 真实入口操作：`atb loop next` → `atb claim --run` → 在工作区写 `src/feat.js` 并给 FEATURES.md
  追加本单小节 → `atb report --run` → `atb run receipt --result reported`。
- 明确预期与独立观测：回执自动收口 committed；dev 出现主题「doc: …」且触及 FEATURES.md 的提交
  （git log 按路径核对）；dev 提交树 FEATURES.md 含本单小节（git show）；`src/feat.js` 照常随
  业务提交进 dev；主仓 porcelain 无 FEATURES.md 未提交行；`atb commit log <ID>` 能查到该文档
  提交；dev 前进且工作区目录删除。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` 的
  `testRegisteredDocAndSourceRideCloseout`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs", "method": "testRegisteredDocAndSourceRideCloseout"}
```

##### SC-02 仅修改登记文档，收口照常并提交文档

- 对应规格：SPEC-01（正常流程，无源码改动形态）。
- 前置数据：同 SC-01 的登记标记与基线。
- 真实入口操作：领取后只给工作区 FEATURES.md 追加本单小节 → `atb report --run` → `atb run receipt`。
- 明确预期与独立观测：收口 committed；dev 出现触及 FEATURES.md 的文档提交且无业务提交；dev 提交
  树含本单小节；工作区删除。
- 实际文件/方法：同文件的 `testDocOnlyChangeRidesCloseout`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs", "method": "testDocOnlyChangeRidesCloseout"}
```

### SPEC-02 登记为唯一开关：标记行未列出的根目录 Markdown 改动不随收口提交，继续按现行约定带回主工作区保留为未提交差异；标记行里带目录分隔符等非根第一层形态的登记项按未登记处理，这些路径维持既有归组与提交行为。

#### 边界流程

##### SC-03 未登记路径与带目录分隔的登记项不受登记影响

- 对应规格：SPEC-02（边界）。
- 前置数据：登记标记为 `<!-- atb:root-docs FEATURES.md docs/notes.md -->`（后者带目录分隔，
  非根第一层形态）；dev 基线含 FEATURES.md、GUIDE.md、docs/notes.md。
- 真实入口操作：领取后在工作区同时改 `src/feat.js`、FEATURES.md（登记）、GUIDE.md（未登记）、
  docs/notes.md（登记项非法）→ `atb report --run` → `atb run receipt`。
- 明确预期与独立观测：FEATURES.md 进文档提交；GUIDE.md 不进任何本单提交、带回主仓保留为未提交
  差异（porcelain 且 dev 提交树保持基线内容）；docs/notes.md 维持既有业务归组随 feat 提交进 dev、
  不进文档提交；工作区删除。
- 实际文件/方法：同文件的 `testUnregisteredPathsUnaffected`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs", "method": "testUnregisteredPathsUnaffected"}
```

### SPEC-03 归属与冲突边界：随收口提交的只是本条目在工作区造成的差异，同步自 dev 的文档内容不计入本单文档提交；主工作区对同一登记文档的未提交改动与收口相遇时按现行合回失败流程处理——工作区保留、dev 不变，人工处理后重试收口，重试成功时登记文档的提交照常落实。

#### 归属边界

##### SC-04 同步自 dev 的文档内容不计入本单文档提交

- 对应规格：SPEC-03（归属边界）。
- 前置数据：登记 FEATURES.md 与 GUIDE.md；工作区只改 FEATURES.md 与 `src/feat.js`。
- 真实入口操作：领取后他人在 dev 提交 GUIDE.md 的维护说明行 → `atb report --run`（上报同步把
  dev 侧改动带进工作区，本单未改 GUIDE.md）→ `atb run receipt`。
- 明确预期与独立观测：dev 的 FEATURES.md 含本单小节、GUIDE.md 保留 dev 侧内容；文档提交（git
  show 全文）不含 GUIDE.md 的他人行，也不给未改动的登记文档单列提交（提交路径不含 GUIDE.md）；
  业务提交照常。
- 实际文件/方法：同文件的 `testSyncedDocContentNotAttributed`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs", "method": "testSyncedDocContentNotAttributed"}
```

#### 冲突与恢复

##### SC-05 主工作区同文档未提交改动使收口失败，处理后重试完成文档提交

- 对应规格：SPEC-03（冲突边界与恢复）。
- 前置数据：登记 FEATURES.md；主仓工作区把 FEATURES.md 改成人工版本（不提交）；工作区改
  `src/feat.js` 与 FEATURES.md。
- 真实入口操作：`atb report --run` → `atb run receipt`（收口失败）→ 人工核对后 `git checkout`
  丢弃主仓人工改动 → `atb run autocommit <RUN-ID>` 重试。
- 明确预期与独立观测：回执自动收口 failed 且回执挂起（suspended）、dev 不变、工作区保留并标
  合回失败（atb show 的 worktree.state）、主仓人工改动内容不被覆盖；重试后 committed，dev 出现
  触及 FEATURES.md 的文档提交且提交树含本单小节，工作区删除。
- 实际文件/方法：同文件的 `testConflictFailsThenRetryLandsDocCommit`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs", "method": "testConflictFailsThenRetryLandsDocCommit"}
```
