# BUG-20261025-001 batch check 与 batch next 对「待人工确认提交」挂起的判定不一致

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-25T01:41:26.267Z

## 现象

现象:存在活动「待人工确认提交」挂起(如 REQ-20261024-001 因自动提交不完整挂起)时,batch next 整队暂停派发并报批次级停止,而 batch check 的 nextAction 仍显示 continue——两者判定口径不一致,调度侧依据 check 输出会误判可继续。2026-10-25 批次 batch-20261025-120 调度轮次中两个子代理均核验到该不一致。期望:check 的 nextAction 纳入该挂起判定,与 next 行为一致(或明确提示整队暂停原因)。引入来源:未定位(排查方向:batch check 的 nextAction 计算未读取 confirms 挂起状态)。

## 复现步骤

1.

## 期望行为
