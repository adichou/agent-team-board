# 测试用例 — BUG-20261025-001 batch check 与 batch next 对「待人工确认提交」挂起的判定不一致

套件：`scripts/tests/bug-20261025-001.test.mjs`（独立可执行：`node scripts/tests/bug-20261025-001.test.mjs`；
临时 git 项目 + 独立账本，不触碰真实用户数据）。用例与断言以套件内为准，本文件为索引。

| # | 场景 | 输入 | 预期 |
| - | ---- | ---- | ---- |
| C1 | 核心口径对齐（红→绿） | 挂起记录 waiting + 人工「暂停→恢复」已清掉 pauseRequested + 有剩余可领取项 | `checkBatch` 返回 `stop`，notice 与 `nextItem` 挂起分支逐字一致（阻塞条目 + 原因 + Status Board「待人工确认」入口）；不改写批次状态。修复前误报 `continue`（空派发根因） |
| C2 | 挂起先于「队列取空」 | 挂起记录 waiting + 剩余 0 | 不提示「可启动新一轮」、不就地收尾误导；与 `next` 同报挂起 stop。修复前落入取空分支 |
| C3 | 确认闭环重算 | 记录置 resolved 后 | `checkBatch` 恢复 `continue`（无残留提示），`nextItem` 正常派发后续项——不误放行也不遗留永久阻塞 |
| C4 | 真实挂起声明现场 | `finishRun` 挂起（dirtyTouched → pendingManual）：pauseRequested=true + waiting 记录 | check 与 next 同报「队列挂起：…」文案（不再落 `pauseRequested` 分支旧双文案「队列已暂停：…核对差异并确认后继续」）；批次保持 paused |
| C5 | 纯人工暂停（无挂起记录） | pauseRequested=true、无 waiting 记录 | 单一人工暂停文案「已暂停后续领取（在途执行不受影响；立即停止请到 Zcode 原生任务界面操作）」（双文案收敛）；恢复后 `continue` 放行 |
| C6a | 在途执行优先 | 在途运行 + 挂起记录 | `needs_attention`（核对在途），不误报可继续领取 |
| C6b | 人工终止优先 | abortRequested=true + 挂起记录 | `stop` + 终止文案，不落挂起提示 |
| C6c | 任务待核对优先 | status=needs_attention + 挂起记录 | `needs_attention` + 核对文案 |

现场构造对齐 batch-20261025-120 报告场景（自动提交不完整挂起后人工恢复领取）。范围外同构隐患
（checkRefineBatch 分析队列同款分叉）已另行登记 BUG-20261104-001，不在本单修。
