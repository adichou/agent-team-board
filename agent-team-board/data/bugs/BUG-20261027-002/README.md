# BUG-20261027-002 confirms-verify 用例 continueCommitsAndResolves 环境收口失败：确认任务归属探测的 process.kill / spawnSync ps 未在用例环境声明

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-26T16:54:43.176Z

## 现象

验证 BUG-20261023-002 修复时临时解除 skipUnstableVm 跑全量 action 子用例发现：confirms-verify.mjs continueCommitsAndResolves 断言「环境收口：不得有未声明的环境调用：process.kill [4242,0]; spawnSync ["ps",["-p","4242","-o","lstart="]]」，单独重跑同文件同样失败，稳定复现、与聚合入口改动无关。归属探测来自确认任务「其他服务实例误标重启中断」修复新增的进程存活/归属检查（scripts/server.mjs 确认链路），vm 子用例环境未声明这两个探测调用。当前 skipUnstableVm=true 整体跳过 vm 子用例而不可见，解除跳过（BUG-20261025-002 / REQ-20261024-001）前必须收口，否则 88 文件套件必红。证据：runtime/dispatch/runs/run-20261027-457/skipcheck-full.log（114 行 SIGSEGV 重试吸收为偶发成功，与本失败独立）。

## 复现步骤

1.

## 期望行为
