# BUG-20261210-003 发布前 main 全量测试失败（v2.0.0，1 个用例）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-10T12:15:12.482Z

## 现象

- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）
- 版本：v2.0.0
发布版本 v2.0.0 前在本地 main 的隔离工作树里跑全量测试未通过，由看板自动登记；发布已停止，版本保持未发布。

- 失败用例：SC-BUILD-FLOW-13 轮询随进出收敛
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-23ba26d2-0906-45d2-bebb-8dc190320b28/scripts/tests/ui/build/build-workflows.test.mjs
- 错误信息：空闲停留不产生叠加轮询——以全局 /api/board 两个轮询周期为可观察时钟，build/state 增量仍 ≤ 3：boardPolls

空闲停留不产生叠加轮询——以全局 /api/board 两个轮询周期为可观察时钟，build/state 增量仍 ≤ 3：boardPolls

expect(received).toBeGreaterThanOrEqual(expected)

Expected: >= 3
Received:    2

Call Log:
- Timeout 15000ms exceeded while waiting on the predicate

- 发布运行：BPUB-23ba26d2-0906-45d2-bebb-8dc190320b28

引入来源：未定位（发布前 main 全量测试发现，排查过程见发布运行记录）。

## 复现步骤

1.

## 期望行为

## 追加失败记录 2026-12-10T12:52:19.286Z

- 发布运行：BPUB-23ba26d2-0906-45d2-bebb-8dc190320b28
- 失败用例：SC-BUILD-FLOW-13 轮询随进出收敛
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-23ba26d2-0906-45d2-bebb-8dc190320b28/scripts/tests/ui/build/build-workflows.test.mjs
- 错误信息：离开后读取停增——以全局 /api/board 轮询推进为可观察时钟：boardPollsAfterLeave

离开后读取停增——以全局 /api/board 轮询推进为可观察时钟：boardPollsAfterLeave

expect(received).toBeGreaterThan(expected)

Expected: > 5
Received:   5

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：testBoardPollSkipsWhileListRequestInFlight
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-23ba26d2-0906-45d2-bebb-8dc190320b28/scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs
- 错误信息：注入闸门后应有一条 /api/board 请求被挂起

注入闸门后应有一条 /api/board 请求被挂起

expect(received).toBeGreaterThan(expected)

Expected: > 4
Received:   4

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
- 失败用例：testBoardPollResumesNormalRhythmAfterSlowPeriod
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-23ba26d2-0906-45d2-bebb-8dc190320b28/scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs
- 错误信息：注入闸门后应有一条 /api/board 请求被挂起

注入闸门后应有一条 /api/board 请求被挂起

expect(received).toBeGreaterThan(expected)

Expected: > 1
Received:   1

Call Log:
- Timeout 10000ms exceeded while waiting on the predicate
