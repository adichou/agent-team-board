# BUG-20261210-004 发布到 npm 失败时，失败原因被截断成安装包文件清单，看不到 npm 的真实报错

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-10T14:11:38.034Z

## 现象

问题现象：2.0.0（版本计划 BLD-20261207-001）发布时，「发布到 npm」一步失败，发布页与全局任务提示只显示「npm 发布失败：npm notice 9.0kB scripts/lib/api-extract-core.mjs；npm notice 65.2kB scripts/li」——开头是安装包里的文件清单，末尾在一个文件名中间断掉，npm 真正的报错一个字都看不到。发布运行记录 runtime/builds/publish-runs/BPUB-23ba26d2-0906-45d2-bebb-8dc190320b28/run.json 里存的也是这同一段被截断的文字。真实的报错要到 ~/.npm/_logs/ 的 npm 调试日志里才找得到：error code EOTP——This operation requires a one-time password from your authenticator（npm 返回 401，要求一次性验证码）。当天 22:03 与 22:09 两次尝试都是这个错。\n\n复现步骤：1）项目 package.json 配置 publishConfig.registry，走发布流程到「发布到 npm」；2）让 npm publish 以非零退出码失败，且 stderr 前面有较长的输出（npm publish 会先把 Tarball Contents 逐文件打到 stderr，几十个文件就有几千字符）；3）看发布页该步骤的错误信息。实际对应：agent-team-board 2.0.0，包内有大量文件，npm 因需要验证码而失败。\n\n根因（读 scripts/lib/build-publish.mjs 确认，两处叠加）：① f_npmExec 在命令失败时取的是 stderr 的开头 1000 个字符（String(...).trim().slice(0,1000)）。npm 先打印文件清单、最后才打印错误，取开头正好把错误丢掉。② f_npmReason 在这段已被截掉的文字里取最后 2 行非空内容、再截到 300 字符，于是取到的是文件清单中段的两个半行。\n\n预期行为：发布失败时，提示里要能看到 npm 的真实报错（错误码与错误说明，例如 EOTP 及其说明），而不是文件清单。失败信息的提取要以「报错行」为准：优先取 npm 的错误行，取不到时再退回 stderr 的末尾内容，不应从开头截断。完整或更长的原始输出要有处可查（发布运行记录里保留足够定位问题的原文）。报错很长时截断要发生在末尾并标明已截断，不得在半行中间无声截断。不可改变的行为：「仓库明确拒绝」与「结果不明」的判定（f_NPM_UNKNOWN_RE 依据 stderr）不能因为提取方式变化而失效——这一点要有用例守住；成功路径、npm 查询版本与重试的行为不变。\n\n关联与待确认：同文件里 git 命令失败的信息也是从开头截断（第 29 行附近，slice(0,1000)），git 的错误同样在输出末尾，是否一并修由分析判断。本单不处理那次发布失败本身的原因（账号发布需要一次性验证码，看板无法交互输入），那属于另一个问题。

## 复现步骤

1.

## 期望行为
