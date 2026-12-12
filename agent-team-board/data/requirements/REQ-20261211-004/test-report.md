# 测试报告 — REQ-20261211-004 定时任务的用例耗时告警支持登记例外：分析清楚的用例在登记的上限内不告警

- 时间：2026-12-12T01:06:31.308Z
- 执行者：zcode-dev-loop1212
- 测试框架：Node.js Test Runner

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004
- 上报时工作区 HEAD：742f8a597d6bacb67c90b747d1babd0f75105e31

复工轮复验收口：实现与用例已在工作区就绪（合并 dev 后基线 f052ec8e），本轮零改动复验。npm run lint 退出 0。本单 5 文件 16 用例逐文件串行全绿；受影响既有用例（A 节 argv 修订 13 文件、文案修订 3 文件）串行复跑除在册 5 项无关 dev 失败（tasks-result SC-01、run-now SC-MR-01、two-step-order SC-2S-01、stage-marker SC-08、stage-run SC-01，与 D 节逐一对照同断言同形态）外全部通过。E 节并存结论复核：cron-truncated-output 两侧修订并存跑绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T01:07:12.719Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `npm run lint` · 通过（退出码 0）
- 2026-12-12T01:08:42.653Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:SC-01 sidecar 事件落位且耗时元素带文件|SC-02 事件文件缺失时回退 TAP 解析)$ scripts/tests/ui/tasks/cron-slow-case-file-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 sidecar 事件落位且耗时元素带文件
ok 2 - SC-02 事件文件缺失时回退 TAP 解析
````

- 2026-12-12T01:08:43.852Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:SC-DU-01 用例超过 2 秒时告警|SC-DU-04 失败重跑通过后仍按首轮统计耗时|SC-DU-05 失败用例自身超时也应计入耗时告警)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DU-01 用例超过 2 秒时告警
ok 2 - SC-DU-04 失败重跑通过后仍按首轮统计耗时
ok 3 - SC-DU-05 失败用例自身超时也应计入耗时告警
````

- 2026-12-12T01:08:45.066Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准|QA-DU-08 刚超过 2 秒与多条超时用例逐条告警|QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块)$ scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准
ok 2 - QA-DU-08 刚超过 2 秒与多条超时用例逐条告警
ok 3 - QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块
````

- 2026-12-12T01:08:46.721Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:SC-03 登记成功落清单并留痕提交|SC-04 上限预填可改|SC-05 重复登记不创建重复条目)$ scripts/tests/ui/tasks/cron-slow-case-register-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 登记成功落清单并留痕提交
ok 2 - SC-04 上限预填可改
ok 3 - SC-05 重复登记不创建重复条目
````

- 2026-12-12T01:08:48.320Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:SC-06 未登记用例严格大于 2000ms 照常告警|SC-07 已登记例外在合理耗时内不告警且能看到|SC-08 已登记例外超上限照常告警并注明|SC-09 同名用例按「文件 \+ 用例名」精确命中)$ scripts/tests/ui/tasks/cron-slow-case-verdict-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 未登记用例严格大于 2000ms 照常告警
ok 2 - SC-07 已登记例外在合理耗时内不告警且能看到
ok 3 - SC-08 已登记例外超上限照常告警并注明
ok 4 - SC-09 同名用例按「文件 + 用例名」精确命中
````

- 2026-12-12T01:08:49.916Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:SC-10 清单查看与修改并留痕|SC-11 撤销登记留痕且下一轮回到 2000 判定|SC-12 非 git 仓库登记不阻断)$ scripts/tests/ui/tasks/cron-slow-case-manage-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 清单查看与修改并留痕
ok 2 - SC-11 撤销登记留痕且下一轮回到 2000 判定
ok 3 - SC-12 非 git 仓库登记不阻断
````

- 2026-12-12T01:08:51.600Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:SC-13 历史轮显示登记前的当时判定|SC-14 上限不大于 2000ms 拒绝保存|SC-15 理由为空拒绝保存|SC-16 英文界面显示对应英文文案)$ scripts/tests/ui/tasks/cron-slow-case-misc-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-13 历史轮显示登记前的当时判定
ok 2 - SC-14 上限不大于 2000ms 拒绝保存
ok 3 - SC-15 理由为空拒绝保存
ok 4 - SC-16 英文界面显示对应英文文案
````

- 2026-12-12T01:08:55.674Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-004 · 742f8a597d6bacb67c90b747d1babd0f75105e31 · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T01:09:02.056Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:SC-01 sidecar 事件落位且耗时元素带文件|SC-02 事件文件缺失时回退 TAP 解析)$ scripts/tests/ui/tasks/cron-slow-case-file-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 sidecar 事件落位且耗时元素带文件
ok 2 - SC-02 事件文件缺失时回退 TAP 解析
````

- 2026-12-12T01:09:03.073Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:SC-DU-01 用例超过 2 秒时告警|SC-DU-04 失败重跑通过后仍按首轮统计耗时|SC-DU-05 失败用例自身超时也应计入耗时告警)$ scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DU-01 用例超过 2 秒时告警
ok 2 - SC-DU-04 失败重跑通过后仍按首轮统计耗时
ok 3 - SC-DU-05 失败用例自身超时也应计入耗时告警
````

- 2026-12-12T01:09:04.350Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准|QA-DU-08 刚超过 2 秒与多条超时用例逐条告警|QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块)$ scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准
ok 2 - QA-DU-08 刚超过 2 秒与多条超时用例逐条告警
ok 3 - QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块
````

- 2026-12-12T01:09:05.969Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:SC-03 登记成功落清单并留痕提交|SC-04 上限预填可改|SC-05 重复登记不创建重复条目)$ scripts/tests/ui/tasks/cron-slow-case-register-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 登记成功落清单并留痕提交
ok 2 - SC-04 上限预填可改
ok 3 - SC-05 重复登记不创建重复条目
````

- 2026-12-12T01:09:07.553Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:SC-06 未登记用例严格大于 2000ms 照常告警|SC-07 已登记例外在合理耗时内不告警且能看到|SC-08 已登记例外超上限照常告警并注明|SC-09 同名用例按「文件 \+ 用例名」精确命中)$ scripts/tests/ui/tasks/cron-slow-case-verdict-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 未登记用例严格大于 2000ms 照常告警
ok 2 - SC-07 已登记例外在合理耗时内不告警且能看到
ok 3 - SC-08 已登记例外超上限照常告警并注明
ok 4 - SC-09 同名用例按「文件 + 用例名」精确命中
````

- 2026-12-12T01:09:09.129Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:SC-10 清单查看与修改并留痕|SC-11 撤销登记留痕且下一轮回到 2000 判定|SC-12 非 git 仓库登记不阻断)$ scripts/tests/ui/tasks/cron-slow-case-manage-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-10 清单查看与修改并留痕
ok 2 - SC-11 撤销登记留痕且下一轮回到 2000 判定
ok 3 - SC-12 非 git 仓库登记不阻断
````

- 2026-12-12T01:09:10.823Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:SC-13 历史轮显示登记前的当时判定|SC-14 上限不大于 2000ms 拒绝保存|SC-15 理由为空拒绝保存|SC-16 英文界面显示对应英文文案)$ scripts/tests/ui/tasks/cron-slow-case-misc-req-20261211-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-13 历史轮显示登记前的当时判定
ok 2 - SC-14 上限不大于 2000ms 拒绝保存
ok 3 - SC-15 理由为空拒绝保存
ok 4 - SC-16 英文界面显示对应英文文案
````

- 2026-12-12T01:09:14.887Z · /Users/adichou/Documents/src/agent-team-board · b67d05aa89dfe72286ad2c2d7b89a01e1d9096af · `node --test --test-name-pattern ^(?:SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件|SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新)$ scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件
ok 2 - SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261211-004/1797037632612-876ec69a`。
