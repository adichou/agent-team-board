# 测试报告 — BUG-20261216-004 AI 开发调度核对把已收尾的失败运行持续判为需人工处理，且没有出口

- 时间：2026-12-16T05:41:01.968Z
- 执行者：dev-main
- 测试框架：Node.js（node --test + ESLint）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-004
- 上报时工作区 HEAD：f34b9aa5372cf9fa937eedbf81a7b9139cecb41d

已修复：已收尾失败运行不再判为异常相位（f_loopAbnormalRuns 只留真未收尾相位）；新增 atb loop resume --reason 幂等解除项目暂停（谓词限 attention 非 confirm 无 batchId）；串行核对如实呈现暂停（needs_attention）；暂停/领取提示重写为定位来源运行并指路 loop resume，不再出现「批次 未知」「暂停→恢复」。引入来源 REQ-20261212-001（SPEC-08 异常判定把终态 failed+safeToContinue=false 永列异常、REQ-20261201-012 移除批次恢复入口后无解除通道）。验证：本单用例 5/5 绿（3 登记+2 护栏，登记用例由红转绿）；相邻关联用例 52/52 绿；npm run lint 0 错 0 警。

## 明细

（过程证据口径：本仓库已引入 litenvi-node，按 v2 只跑 lint 静态扫描与本单关联用例，
lint 与关联用例的退出码即交付证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证（全部在条目工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-004 执行）

| 验证项 | 命令 | 范围 | 退出码 | 结果 |
| --- | --- | --- | --- | --- |
| 本单登记用例 + 护栏 | `node --test scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs` | 5 例（SC-01~03 登记 + SC-G1/G2 护栏） | 0 | 5 pass / 0 fail：修复前 3 条登记用例红灯（3 fail / 2 pass），修复后全绿 |
| 相邻关联用例（并发核对与领取） | `node --test scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` | 共用改动面（`i_checkLoop`、失败收尾） | 0 | 31 pass / 0 fail |
| 相邻关联用例（强制收尾 UI） | `node --test scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs` | 收尾后核对 continue 的既有口径 | 0 | 7 pass / 0 fail |
| 相邻关联用例（合回后全量测试与并发设置） | `node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs` | 共用改动面（合回 / 全量留痕 / 并发度设置） | 0 | 14 pass / 0 fail |
| 静态检查 | `npm run lint`（eslint . --max-warnings 0，全仓口径） | 全仓 | 0 | 0 错误 0 警告 |

### 关键行为核验（对应用例断言，非仅看退出码）

- EXPECT-01：种入按真实事故账本形状（run-20261008-9001）的已收尾失败运行后，`atb loop check` 返回 `nextAction=continue`、提示无「异常相位」与 `atb run receipt` 字样；`atb loop next` 能领取队列条目；运行账本 phase=failed、safeToContinue=false 原样保留（SC-01）。
- EXPECT-02：串行项目失败回执后 impl.lock 带 `attention: true`（独立读锁文件核对）；`loop check` 如实 needs_attention，提示含来源运行编号与 `atb loop resume`、不含「暂停→恢复」「批次 未知」「atb run receipt」；`loop next` 被拒且错误说明给出同一出口（SC-02）。
- EXPECT-03：`atb loop resume --reason` 退出码 0、impl.lock 删除；核对离开 needs_attention；重复 resume 幂等（退出码 0、无暂停提示）；`loop next` 领到剩余条目；失败运行账本 phase/safeToContinue 逐字不变（SC-03）。
- 边界不变式：真未收尾相位（needs_attention，无回执）仍被判异常并建议 run receipt（SC-G1）；`failed --safe-to-continue` 不暂停、不列异常、队列照常领取（SC-G2）。

### 未验证 / 阻塞项

- 并发模式下失败回执的项目暂停标记实际从未生效（相邻缺陷，本单按设计不改其行为，README「边界与不变式」与 test-cases.md「未覆盖范围」有记录）：并发世界无可呈现的暂停现场，本单未在并发世界断言暂停提示。
- 任务面板渲染：本单无新增界面控件，面板按现行方式呈现 status 与 notice 文本，未做界面断言。
- 批次时代遗留暂停占用（带 batchId）：解除谓词明确不碰，未设用例。
- 用例稳定性复核：本单新增用例为 CLI 黑盒用例（经 mock agent 执行真实命令，无界面交互），不适用界面用例的「单跑循环 + 同族并行」稳定性复核口径；上表命令可随时复跑复核。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T05:50:40.237Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-004 · d8c529c906e26a1ce9ec93b43260f16f22606c5b · `npm run lint` · 通过（退出码 0）
- 2026-12-16T05:52:23.450Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-004 · d8c529c906e26a1ce9ec93b43260f16f22606c5b · `node --test --test-name-pattern ^(?:SC-01 已收尾失败运行不再判为异常相位且调度可继续|SC-02 项目暂停如实呈现并指向真实解除入口|SC-03 解除入口真实可执行并恢复调度)$ scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已收尾失败运行不再判为异常相位且调度可继续
ok 2 - SC-02 项目暂停如实呈现并指向真实解除入口
ok 3 - SC-03 解除入口真实可执行并恢复调度
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T05:52:24.121Z · /Users/adichou/Documents/src/agent-team-board · 6da921aeaa2c98a45742e44af1bc5e1848a517e4 · `node --test --test-name-pattern ^(?:SC-01 已收尾失败运行不再判为异常相位且调度可继续|SC-02 项目暂停如实呈现并指向真实解除入口|SC-03 解除入口真实可执行并恢复调度)$ scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已收尾失败运行不再判为异常相位且调度可继续
ok 2 - SC-02 项目暂停如实呈现并指向真实解除入口
ok 3 - SC-03 解除入口真实可执行并恢复调度
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-004/1797400240117-291fbfe0`。
