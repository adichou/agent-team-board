# 测试报告 — BUG-20261219-001 CLI 合回后版本计划仍显示旧的未稳定判定

- 时间：2026-12-18T19:46:51.777Z
- 执行者：dev-loop-33
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-001
- 上报时工作区 HEAD：3b7d04c0a6d03f6b3d4743b08b7710932522fcd4

修复 CLI 合回后版本稳定性旧判定不刷新：①合回落账（worktree.f_writeMergeLedger 与 git-flow.f_writeAutoCommitLedger 完整落账分支）在条目真实置为已合入后，经 merged-status 新增的合回后钩子通道触发 release-stability 登记的刷新（未发布版本全量重判，失败只留警告不改变合回结果，合回失败/幂等跳过不触发）；atb.mjs 与 server.mjs 两入口登记，覆盖上报收口合回、loop mergeback、run autocommit 重试、确认补交与 cron 空闲补做。采用注册注入避免 release-stability 与 git-flow 循环依赖。②读取自愈：/api/build/state 的 i_backfillVersionStability 从仅缺判定才补改为缺失或与当前条目状态不一致（陈旧）即重判落盘，一致时零写入（护栏 SC-07 守住）。③顺带修复本单验收路径既有缺口（README EXPECT-04 预期）：run autocommit 对已合回并删除工作区（state=merged）的运行不再误报「工作区不存在或已失效」失败，改走快照归因幂等跳过（batch.mjs i_retryAutoCommit）。④发布检查需求沿用 checkReqs 幂等留痕，同一不稳定变稳定只创建一条。归因引入来源：REQ-20261215-004（重判定触发面未覆盖 CLI 合回落账通路）+ REQ-20261215-003（合回落账改 CLI 侧直接置状态），均已核实存在。验证：npm run lint 全量通过；本单用例 7/7 绿（SC-01~SC-07，红灯 6 条全部转绿）；既有关联用例 83 个全绿（release-stability-req、scheduled-release 三件、build/service/展示、合回与并发任务用例）；稳定性复核：单跑循环 10 遍全绿，与同族 4 路并行 19 用例全绿。

## 明细

按 v2 模式（项目已引入 litenvi）只跑 lint 静态扫描与本单关联用例，未跑全量。所有命令都在本单工作区
（/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-001）执行，退出码均为 0。

### 已验证

| 验证项 | 命令 | 范围 | 结果 |
| --- | --- | --- | --- |
| lint 静态扫描（全项目） | `npm run lint`（eslint . --max-warnings 0） | 全仓库 | 通过，无诊断 |
| 本单用例（先红后绿） | `node --test scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs` | SC-01～SC-07 共 7 个用例 | 修复前 6 红 1 绿（SC-07 护栏绿）；修复后 7/7 绿 |
| 既有关联用例第 1 批 | `node --test` release-stability-req-20261215-004、release-info-layout-bug-20261216-017、build-service-contract | 15 个用例（稳定性触发面、展示、接口形状） | 全绿 |
| 既有关联用例第 2 批 | `node --test` scheduled-release 三件、build-published-lock、build-new-version-usable | 13 个用例（定时发布 sweep、发布锁） | 全绿 |
| 既有关联用例第 3 批 | `node --test` mergeback-rerun-failed、mergeback-depdebug-restore、mergeback-env-atbdir（同步/异步）、deferred-mergeback-server-timer、build-consistency、refine-autocommit | 30 个用例（合回落账、重试、确认补交、构建一致性） | 全绿 |
| 既有关联用例第 4 批 | `node --test` dev-loop-concurrency、dev-loop-fulltest-autocommit、release-plan-create、release-run-steps、release-items-detail、release-publish-auth、release-diff、release-info-tabs | 25 个用例（并发合回、版本计划创建面） | 全绿 |
| 稳定性复核（单跑循环） | 本单用例文件连续单跑 10 遍 | 7 个用例 × 10 遍 | 每一遍都 7/7 绿，无偶发失败 |
| 稳定性复核（同族并行） | `node --test --test-concurrency=4` 本单文件 + release-stability-req + release-info-layout | 19 个用例并行 | 全绿 |

### 用例登记说明

开发只改实现、未新增用例（本单用例均由分析轮登记红灯）；护栏用例 SC-07（testReadKeepsFreshVerdictUntouched）按条目 test-cases.md 登记口径有意不登记引用块，上报核对确认与登记一致。

### 未验证 / 阻塞项

无阻塞。网页「版本计划 → 基本信息」的最终展示效果属既有展示用例覆盖（release-info-layout-bug-20261216-017 已跑绿），未做浏览器人工点击验证；条目状态与合回落账以看板为准。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:52:10.951Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-001 · a9d3cfcec2c4e5af923bb3c7e06316d7387c5611 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:53:40.643Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-001 · a9d3cfcec2c4e5af923bb3c7e06316d7387c5611 · `node --test --test-name-pattern ^(?:SC-01 普通上报收口合回后版本按当前条目状态重新判定落盘|SC-02 合回失败后 autocommit 重试成功同样重新判定落盘|SC-03 合回后仍有进行中条目时原因跟随剩余条目|SC-05 稳定性判定失败不影响合回结果，读取补判定自愈|SC-06 读取版本清单补判定自愈陈旧的未稳定判定|SC-04 变稳定创建发布检查需求一次，重试与重复读取不重复创建)$ scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 普通上报收口合回后版本按当前条目状态重新判定落盘
ok 2 - SC-02 合回失败后 autocommit 重试成功同样重新判定落盘
ok 3 - SC-03 合回后仍有进行中条目时原因跟随剩余条目
ok 4 - SC-04 变稳定创建发布检查需求一次，重试与重复读取不重复创建
ok 5 - SC-05 稳定性判定失败不影响合回结果，读取补判定自愈
ok 6 - SC-06 读取版本清单补判定自愈陈旧的未稳定判定
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:53:42.768Z · /Users/adichou/Documents/src/agent-team-board · 8cf0a1088ca7cb437d7438f51ecf6cdcf3f0205f · `node --test --test-name-pattern ^(?:SC-01 普通上报收口合回后版本按当前条目状态重新判定落盘|SC-02 合回失败后 autocommit 重试成功同样重新判定落盘|SC-03 合回后仍有进行中条目时原因跟随剩余条目|SC-05 稳定性判定失败不影响合回结果，读取补判定自愈|SC-06 读取版本清单补判定自愈陈旧的未稳定判定|SC-04 变稳定创建发布检查需求一次，重试与重复读取不重复创建)$ scripts/tests/ui/build/release-stability-mergeback-bug-20261219-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 普通上报收口合回后版本按当前条目状态重新判定落盘
ok 2 - SC-02 合回失败后 autocommit 重试成功同样重新判定落盘
ok 3 - SC-03 合回后仍有进行中条目时原因跟随剩余条目
ok 4 - SC-04 变稳定创建发布检查需求一次，重试与重复读取不重复创建
ok 5 - SC-05 稳定性判定失败不影响合回结果，读取补判定自愈
ok 6 - SC-06 读取版本清单补判定自愈陈旧的未稳定判定
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-001/1797627130811-206f00e4`。
