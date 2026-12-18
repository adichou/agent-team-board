# 测试用例 — BUG-20261219-001

本文件对应 README 预期行为 EXPECT-01～04。用例经 lite 链黑盒驱动完整生产逻辑：`atb serve` 常驻服务 + mock agent 完整执行 `loop next` / `claim` / `report` / `run receipt` / `run autocommit` 真实 CLI 命令，观察面是 `/api/build/state` 接口返回与 `version.json` 落盘（独立事实源互相印证），不 Mock 自研业务函数。合回失败与判定失败分别经「注入一次 git commit 失败」「注入 version.json 读取错误」真实触发（与既有合回用例同一注入口径）。

## 用例统计

共 7 个可执行用例：**6 个本单新登记的红灯用例**（SC-01～SC-06，缺陷未修复，当前全部红灯）+ **1 个护栏用例**（SC-07，验证「判定一致时读取不改写落盘」，当前与修复后都应保持绿，按登记口径护栏不登记引用块）。没有占位用例，没有未实现占位。

| 预期行为 | 本单新用例 | 当前结果 |
| --- | --- | --- |
| EXPECT-01 合回成功后未发布版本按当前状态重判定落盘（普通合回 + 重试成功两路径；原因跟随剩余条目） | SC-01、SC-02、SC-03 | 红灯（合回落账后无任何重判定，落盘停留在旧未稳定判定） |
| EXPECT-02 稳定性判定/写入失败不改变合回结果，读取自愈 | SC-05 | 红灯（自愈半段：读取不补判定，旧判定永不更新；合回成功半段当前天然通过，修复后防止回归） |
| EXPECT-03 读取版本清单补判定自愈陈旧判定 | SC-06 | 红灯（读取兜底只在判定缺失时生效，陈旧判定原样跳过） |
| EXPECT-04 发布检查需求创建一次，重试与重复读取不重复创建 | SC-04 | 红灯（重判定从未触发，第 2 次发布检查需求不会创建） |
| 护栏：判定一致时读取不改写落盘（不登记） | SC-07 | 当前绿（现状读取不写盘），修复后必须保持绿 |

新用例文件：`scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs`。

执行命令：

```bash
node --test scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs
npx eslint scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs --max-warnings 0
```

### 用例影响（既有用例核查与处置）

按被改动的两个入口反查全部调用方：①`/api/build/state`（读取补判定语义变化）；②CLI 合回落账（新增重判定接线）。检索 `api/build/state`、`builds/versions`、`release-stability` 的全部测试文件，逐个核查结论如下，全部保留、不修改断言：

| 用例文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| `scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs`（SC-01～07） | 不受影响 | 其版本判定都由服务端入口（创建、状态流转）当场触发，落盘判定始终与当前状态一致——读取补判定的一致路径零写入，断言的落盘值与接口值不变 |
| `scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs` | 不受影响 | 断言界面展示文案；SC-04 用已发布版本（既有口径不参与判定），其余断言的是落盘渲染，不依赖重判定触发面 |
| `build-published-lock-bug-20261216-020`、`release-diff-*`、`release-run-steps-*`、`release-plan-create-*`、`release-publish-auth-*`、`release-items-detail-*`、`release-remote-links-*`、`release-stack-support-*`、`swift-release-maintest-*`、`build-service-contract`、`build-new-version-usable-*` | 不受影响 | 读取 `/api/build/state` 的响应形状不变；其版本计划要么已发布（不判定）、要么由创建入口当场判定（判定新鲜，一致路径不写盘） |
| `scheduled-release-*`（auto-create / skip / remind） | 不受影响 | 定时发布走既有 `i_sweepVersionStability` 全量判定，本单不改动该触发面；判定新鲜路径行为不变 |
| `scripts/tests/bin/tasks/`（mergeback-rerun、build-consistency 等合回用例） | 不受影响 | 断言合回结果、回执与留痕；本单接线在合回落账之后，失败只留警告，不改变合回返回值（EXPECT-02 口径） |

## 具体用例

### EXPECT-01 CLI 合回成功后未发布版本按当前条目状态重新判定并落盘

范围口径（人工已确认）：即时刷新面向未发布版本计划（当前发布计划关联版本），已发布版本不参与；不做额外全量主动刷新，其余未发布版本由读取补判定兜底（EXPECT-03）。

#### 正常流程

##### SC-01 普通上报收口合回后重判定落盘

前置：已计划条目一枚，未发布版本计划落盘旧判定（未稳定、原因点名该条目）。经真实 CLI 完成 `loop next` → `claim` → 工作区实现 → `report` → `run receipt reported`（并发度 1 世界，回执当场合回）。预期：回执 `autoCommit.status` 为 committed、条目状态 merged、`version.json` 的 `stability` 变为稳定、原因清空、判定时间更新。实测合回落账成功但判定原样未动。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs","method":"testStabilityRejudgedAfterPlainMergeBack"}
```

#### 异常流程

##### SC-02 合回失败后 autocommit 重试成功同样重判（真实案例路径）

前置同 SC-01，但开发并发度为 3：上报收口只登记待合回（延迟合回）。随后注入 git commit 失败跑 `loop mergeback`（对应真实案例首轮合回失败形态），解除后用 `run autocommit` 重试（真实案例的处理入口）。预期：延迟登记与首轮合回失败都不触发重判定（条目保持开发中、落盘不变）；重试落账 committed、条目置为已合入后重判为稳定、原因清空。实测重试合回成功但判定原样未动。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs","method":"testStabilityRejudgedAfterAutocommitRetry"}
```

##### SC-03 仍有进行中条目时原因跟随剩余条目

前置：已计划条目 A（走合回流）+ 开发中条目 B（不动）。合回 A 后预期 `stable` 仍为 false，`reasons` 只含「B（开发中）」，已合回的 A 从原因里移除。实测原因仍停留在旧值「A（已接受）」。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs","method":"testStabilityReasonsTrackRemainingItems"}
```

### EXPECT-02 稳定性判定/写入失败不改变合回结果（异常流程，读取自愈出口见 EXPECT-03）

##### SC-05 判定失败合回仍成功，读取补判定自愈

前置同 SC-01；合回期间注入 `version.json` 读取错误（模拟稳定性判定或落盘写入失败），合回结束后解除。预期：合回仍 committed、条目置为已合入、旧判定原样遗留；下一次读取版本清单补判定为稳定并落盘、原因清空。实测合回成功（当前实现不做判定，天然通过）但读取不自愈——旧判定永不更新。不设专项重试入口，本用例同时守住人工确认的两条口径（合回结果不被展示层判定失败拖垮、读取自愈）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs","method":"testMergeBackSucceedsWhenStabilityJudgmentFails"}
```

### EXPECT-03 读取版本清单补判定自愈陈旧判定

#### 正常流程

##### SC-06 读取自愈陈旧的未稳定判定（真实案例核心形态）

前置：条目已合入（merged），版本计划落盘旧判定（未稳定、原因点名该已合入条目）——即真实案例合回后的数据形态。操作：读 `GET /api/build/state`（版本计划「基本信息」打开时的真实读取入口）。预期：接口返回稳定判定并落盘，原因清空、判定时间更新。实测读取兜底只在判定缺失时生效，陈旧判定原样跳过、旧值不变。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs","method":"testReadHealsStaleVerdictWithoutMerge"}
```

### EXPECT-04 发布检查需求创建一次，重试与重复读取不重复创建（幂等）

##### SC-04 变稳定创建第 2 次发布检查需求恰好一条

前置：已计划条目 + 已有第 1 次发布检查需求与 `checkReqs` 留痕的版本计划。合回使版本从不稳定变为稳定后，预期恰好创建一条「第 2 次」发布检查需求、`checkReqs` 留痕 [1, 2]；随后重跑 `run autocommit`（幂等跳过）与两次读取版本清单，仍只有一条。实测重判定从未触发，第 2 次需求不会创建（计数 0）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs","method":"testCheckRequirementCreatedOnceAcrossRetriesAndReads"}
```

护栏用例按登记口径不写进本文件：文件内另有护栏用例 `testReadKeepsFreshVerdictUntouched`（SC-07），守住「落盘判定与当前状态一致时读取不改写落盘」——防止把读取补判定实现成每次读取都写盘；当前实现与本单修复后的目标实现都应保持绿。
