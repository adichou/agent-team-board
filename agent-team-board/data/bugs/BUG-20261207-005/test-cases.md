# 测试用例 — BUG-20261207-005 待人工确认清单每 2 秒轮询都同步重跑历史处理证据的 git 验证

## 用例统计

### 开发轮实测（2026-12-07，全部通过）

- 实现落点：`scripts/lib/legacy-recovery.mjs` 的 `i_legacyRecoveryStatus` 增加进程内缓存——缓存键 =
  dataDir + runId + 当前 HEAD + 运行账本 / 运行记录 / 证据文件三份内容摘要；键未变化直接复用上次
  结论（零验证类 git 子进程），任一变化即重验；读取失败不读缓存走全量路径；人工核验 / 确认链路
  （i_recordLegacyRecovery）不经缓存。`rev-parse HEAD` 每轮一次（毫秒级），不属于验证调用面
  （过滤口径只计 merge-base / diff-tree / `rev-parse --verify`）。
- 本单 3 例：`node --test scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs` →
  **3 通过，0 失败**。SC-LEGACY-POLL-01 红灯转绿：首轮验证照常发生（6 次），第二轮零新增且清单
  逐字一致；护栏 G-01（HEAD 前进后重验）与 G-02（损坏→修复后重验、原因更新）保持通过。
- 回归：`node --test` 全部 confirm*/confirms*/board-confirm*/hold-panel-isolation 相关文件 →
  **100 通过，0 失败**；requirements-holds.test.mjs 13/13 通过。
- lint：`npx eslint scripts/lib/legacy-recovery.mjs scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs --max-warnings 0` → 0 错 0 警。

新增 3 条真实接口回归用例（1 条红灯 + 2 条护栏），全部在同一个新测试文件里，从公开 HTTP 接口
`GET /api/confirms` 驱动完整生产链路（服务端路由 → i_legacyConfirmViews → i_legacyRecoveryStatus →
f_validate 的真实 git 子进程调用）。历史部分提交账本与处理证据按应用数据真实落盘播种，git 通过
litenvi-node 内存仓库真实执行提交与验证；观测手段是 lite 子进程调用账本（t_calls）里「验证类 git
调用」的计数——legacy-recovery 的 git 调用不带 `--no-optional-locks` 前缀，与 git-flow 只读扫描
（带前缀）按首参即可精确区分。不打桩任何业务函数、不预置业务结论。

| 预期行为 | 用例/方法 | 输入与预期 | 红绿与依据 | 命令 |
| --- | --- | --- | --- | --- |
| EXPECT-01 无变化轮询不再重跑历史证据验证 | SC-LEGACY-POLL-01 / test_SC_LEGACY_POLL_01_无变化重复轮询不重跑历史证据git验证 | 两份历史运行 + 处理证据（一份有效、一份内容指纹失配）；连续两次 GET /api/confirms，中间零改动。首轮验证类 git 调用 > 0、清单呈现失效条目；第二轮新增验证类调用必须为 0 且清单逐字一致。 | **红灯**（实测首轮 6 次 → 第二轮 12 次，`12 !== 6`——现状每轮全量重跑，即本单要修的行为）。登记为本单红灯用例。 | `node --test scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs` |
| EXPECT-02 变化后必须重新验证 | G-01 / test_G01_HEAD变化后下一次清单读取重新验证 | 首轮读取后真实提交前进 HEAD，再读取一次；变化后必须新增验证调用、遗留条目照常呈现。 | 绿灯（现状始终全量重验，天然满足）。属「必须保住的不变量」，护栏用例不入条目用例账、不登记 code-ref-js。 | 同上（同文件） |
| EXPECT-03 失败/损坏结论不固化 | G-02 / test_G02_证据损坏如实呈现且修复后重新验证 | 运行乙证据为损坏 JSON，首轮如实呈现损坏原因；改写为合规内容后再读取，必须新增验证调用且原因按新证据更新。 | 绿灯（现状始终重读重验，天然满足）。护栏用例不入条目用例账、不登记 code-ref-js。 | 同上（同文件） |

- 总数：3 条真实行为用例（1 红 2 绿）；无占位、无跳过；本轮登记的 code-ref-js 引用仅 SC-LEGACY-POLL-01 一条（红灯）。
- 既有用例影响：核查过 scripts/tests/ 全部现有用例（grep `legacyRecovery`、`i_legacyConfirmViews`、`api/confirms`），没有任何既有用例断言「历史证据验证的重复执行」或依赖 /api/confirms 的每轮 git 调用数——本单新增缓存不改变任何已登记用例的输入与预期，无受影响用例、无修订项。
- 环境与入口（Node 测试入口分区登记）：文件在 `scripts/tests/ui/tasks/`（ui 分区）；启动命令经
  `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ spawn `atb serve`（bin 声明入口，端口动态预检）→
  浏览器导航首页 `http://127.0.0.1:<port>/?project=/mock/project`；helper 链：lite-board.i_openBoard →
  litenvi-node 四门面（lite-fs / lite-http / lite-server / lite-child_process）+ lite-cmd-git 内存 git +
  atb-git-proxy（i_seedGitRepository / i_gitFace）。观测链：liteChildProcess.t_calls（litenvi-node
  0.1.0 公开测试接口）按首参过滤验证类 git 调用。依赖：项目既有 litenvi-node@0.1.0（dependencies，
  开发态 file:../litenvi-node），本单未引入新库、无需 licenses.md。
- 确定性说明：/api/confirms 的服务端处理是同步完成再回包，两次 HTTP 请求之间无异步竞态；页面在
  断言前停靠 `/api/health` 停掉前端 2 秒轮询，调用账本先 `t_reset()` 清零，计数只含用例自己的请求。
  无固定睡眠、无耗时阈值断言——「不再重跑」用调用次数这一确定性事实表达（性能症状的量化见 README
  问题现象节，内存世界不做时长断言）。

## 具体用例

### EXPECT-01 无变化轮询不再重跑历史证据验证（正常流程）

规格原文：项目 HEAD 与全部历史处理证据文件都未变化时，对 /api/confirms 的重复轮询不得重新执行历史证据的 git 验证；首次验证结果被复用（缓存命中）。首轮验证照常执行（首次与人工触发时才验证）；缓存命中轮询返回的清单与首次一致。

#### 正常流程

##### SC-01 无变化重复轮询不重跑历史证据git验证

从公开 HTTP 接口验证。播种两份 phase=reported 的历史运行（各带 pendingManual 路径与处理证据：运行甲
撤销口径有效、运行乙内容指纹失配），页面停靠健康页后连续两次 GET /api/confirms。断言：首轮验证类
git 调用多于 0（首次验证保留）；清单恰呈现运行乙条目且原因含「需重新核验」；第二轮（零改动）新增
验证类调用为 0；两轮清单条目与原因逐字一致。当前为红灯：第二轮从 6 次涨到 12 次，即每轮轮询全量
重跑的缺陷本体。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs","method":"test_SC_LEGACY_POLL_01_无变化重复轮询不重跑历史证据git验证"}
```

### EXPECT-02 状态变化后必须重新验证，不得沿用旧结论（异常/变化流程）

规格原文：HEAD 变化或任一处理证据文件被写入后，下一次读取必须重新执行验证并按新事实呈现；人工触发的核验与确认操作按既有口径始终真实执行验证，不读缓存。

豁免专用用例：本条是修复后必须保住的既有不变量（现状实现每轮全量重验、天然满足，登记的红灯核验过不了、护栏用例按纪律不入账）；同一测试文件内的护栏用例 G-01（test_G01_HEAD变化后下一次清单读取重新验证）已可执行验证——首轮读取后真实提交前进 HEAD，断言下一次读取新增验证类调用且遗留条目照常呈现；人工核验/确认链路（i_verifyCommitConfirm / i_confirmCommitContinue）不经缓存、由既有确认面板用例（confirms.test.mjs 等）继续守护。

### EXPECT-03 失败与损坏的验证结果不得被缓存固化（异常流程）

规格原文：证据缺失/损坏按既有口径如实呈现并保留原因；缓存不得把读取失败/损坏的结论固化，证据修复后下一次读取必须重新验证并恢复正确结论。

豁免专用用例：同 EXPECT-02 口径——现状实现始终重读重验、天然满足，登记的红灯核验过不了、护栏用例不入账；同一测试文件内的护栏用例 G-02（test_G02_证据损坏如实呈现且修复后重新验证）已可执行验证——损坏 JSON 先如实呈现「无法读取或格式损坏」，改写为合规证据后下一次读取新增验证调用、原因按新证据更新。
