# 测试用例 — BUG-20261218-023

## 用例统计

共两条用例（SC-01、SC-02），分析轮登记为红灯，开发轮在 `scripts/lib/confirm-states.mjs` 与 `scripts/lib/core.mjs` 实现关闭逻辑后全部跑绿；用例文件本身未改动。两条都用真实分析领取、挂起及看板删除入口，分别覆盖已确认续跑和未作答记录；SC-02 的存量未作答现场用账本种子模拟（现行流程已有防呆，真实入口造不出这种状态）。使用已有 litenvi-node 看板装配。移入已计划时关闭已确认记录的既有测试属于另一入口，复核仍全部通过。删除失败、其他条目与存量孤立记录不在两条新用例中直接验证。

验证记录（开发轮 2026-12-19）：

- 本单用例：`node --test scripts/tests/ui/tasks/confirm-delete-item-bug-20261218-023.test.mjs`，2 条全过。
- 静态扫描：`npm run lint`，通过（0 警告）。
- 同族既有用例无回归：删除族 3 个文件与确认 / 决策族 2 个文件（合计 33 条）全部通过。
- 稳定性复核：本单用例单跑循环 10 遍全部通过；与同族文件 confirm-close-on-plan-bug-20261128-004 并行跑一次全过（合计 15 条）。

执行 `node --test scripts/tests/ui/tasks/confirm-delete-item-bug-20261218-023.test.mjs`。

### SPEC-01 已确认续跑的记录

**SPEC-01 已确认续跑的记录**：成功删除条目后，关闭它名下已确认续跑的确认记录。看板与 CLI 的活动列表不再计入该记录，历史仍保留原问题与答案，并说明「条目已删除」。

##### SC-01 删除已确认续跑条目

条目答复成功并驳回到待接受后，通过看板删除入口删除。活动列表移除该记录，历史保留答复及删除原因。实测其他条目可继续领取，但 CLI 活动列表仍显示已删除条目的记录。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-delete-item-bug-20261218-023.test.mjs","method":"testDeleteConfirmedRecord"}
```

### SPEC-02 尚未作答的记录

**SPEC-02 尚未作答的记录**：成功删除条目后，尚待作答的确认记录也离开活动列表；保留问题与未作答状态，并记录关闭原因。

##### SC-02 删除未作答条目

模拟存量待接受条目仍有未作答确认，通过看板删除。活动列表应移除该记录，留痕说明条目删除并保留原问题。实测删除成功后仍计入活动列表。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-delete-item-bug-20261218-023.test.mjs","method":"testDeleteWaitingRecord"}
```
