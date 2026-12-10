# 测试用例 — BUG-20261127-005

## 用例统计

新增 1 项，覆盖 EXPECT-01 和 EXPECT-02。实际通过看板作答并确认，再由代理入口领取。

| 既有用例 | 影响与处理 |
| --- | --- |
| BUG-20261104-001 SC-04，`refine-check-hold-bug-20261104-001.test.mjs`，`test_确认闭环后核对恢复且续跑携带答案` | 保留。现有场景验证确认和答案回传，新场景增加启用 litenvi 的 Git 工作区和条目锁。 |
| `confirm-runtime-traces.test.mjs`，`test_分析挂起到续跑完成的留痕保存在_runtime` | 保留。原场景继续验证确认留痕，本单验证带认领锁时的续跑。 |

执行 `node --test scripts/tests/ui/tasks/refine-hold-lock-bug-20261127-005.test.mjs`，确认已落账后续跑实际领取第二条（REQ-20261001-002），预期第一条（REQ-20261001-001），为有效断言红灯。

## 具体用例

### EXPECT-01 确认后立即续领原条目

#### SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目

```code-ref-js
{"path":"scripts/tests/ui/tasks/refine-hold-lock-bug-20261127-005.test.mjs","method":"testResumeHeldWorktree"}
```
