# BUG-20261104-001 checkRefineBatch 与 nextRefineItem 对「待人工确认分析」挂起的判定不一致

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-04T01:51:31.611Z

## 现象

同 BUG-20261025-001 的同构问题：完善（analyze）队列 checkRefineBatch 对「待人工确认分析」挂起只看 batch/refine 账本的 pauseRequested 标志，而 nextRefineItem 以确认账本 waitingAnalyzeConfirm 记录为准——人工在确认未闭环时「暂停→恢复」清掉标志后，check 误报可继续派发而 next 实际拦截，产生空派发。建议与 BUG-20261025-001 同法对齐：check 以账本 waiting 记录为权威事实源，新增独立挂起分支、notice 与 next 逐字一致、先于队列取空判定。见 REQ 侧 BUG-20261025-001 design.md「范围外已识别的同构隐患」。

## 复现步骤

1.

## 期望行为
