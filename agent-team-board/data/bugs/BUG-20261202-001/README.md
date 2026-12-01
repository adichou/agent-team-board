# BUG-20261202-001 atb run autocommit 对手工开发运行（manual-单号，无批次号）重试收口提交时崩溃：path 参数为 null

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-01T23:32:46.261Z

## 现象

问题现象：
收口提交挂起后按提示执行 atb run autocommit manual-REQ-20261130-003，命令直接崩溃退出，输出：✗ The "path" argument must be of type string. Received null。没有完成重试，也没有给出人话原因，待人工确认记录保持原样。

出现条件：
手工 /dev 开发（atb report 不带 --run）产生的运行，runId 形如 manual-<单号>、batchId 为空，且该条目带独立工作区。

复现步骤：
1. 认领一个带独立工作区的条目并开发，report 后让收口提交不完整（例如主仓有会与合回结果冲突的遗留文件），条目进入「待人工确认」。
2. 执行 atb run autocommit manual-<单号>。
3. 观察命令输出与退出码。

原因线索（静态阅读，未实际调试）：
scripts/lib/batch.mjs 的 i_retryAutoCommit 一进来就执行 i_getBatch(dataDir, run.batchId)。手工运行的 batchId 是 null，取批次目录时路径拼接拿到 null 而报错。该函数后半段已经区分了「带工作区的运行走重试合回」，但取批次这一步在分支之前，对手工运行必然失败。

期望行为：
1. 手工运行的收口挂起也能用 atb run autocommit <runId> 重试，走与批量运行相同的重试合回流程，不再崩溃。
2. 即使不能重试，也要输出明确原因与处理入口（如到任务页「确认并继续」），退出码非 0，不抛出 Node 内部类型错误。
3. 批量运行（有批次号）的既有重试行为不变。

影响：
dev-closeout.md 与 report 输出都把 atb run autocommit 写成挂起后的重试入口，对手工开发这条路径实际不可用，人工只能走「确认并继续」或手工处理。

引入来源：REQ-20260911-009（atb run autocommit 重试入口）；与 REQ-20261125-005 独立工作区合回的衔接处出错，具体以修复时排查为准。

## 复现步骤

1.

## 期望行为
