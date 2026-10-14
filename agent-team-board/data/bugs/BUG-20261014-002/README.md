# BUG-20261014-002 项目初始化被 git init 环境性失败整体阻断

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-14T02:09:48.843Z

## 现象

现象（Windows 用户实测）：在非 git 项目根（D:\MINI-CRM）点「初始化」，整体失败 toast『git init失败：D:/MINI-CRM/.git: Permission denied』，看板完全不可用。

根因：core.initData 第一步即调 ensureDevWorkflow（REQ-20260911-009），非 git 仓库执行 git init -q -b main 失败即整体抛错（注释明确『不做静默降级』）。该 git 失败是环境性的（目录 ACL、杀毒软件/勒索防护拦截 git 写 .git 等，node 侧写文件不受影响），此时看板数据目录本可正常创建。而系统其余全部链路（autoCommitForRun/workingTreeSnapshot/captureManualTreeSnapshot）都已有『非 git 项目跳过』降级口径，唯独初始化硬门槛。

影响：Windows 受限环境用户无法开始使用看板；初始化失败无任何恢复指引。

期望：git 工作流失败不再阻断看板初始化（数据目录照常创建、错误原因与恢复指引显式呈现，非静默）；/api/init 响应携带 gitWorkflow 状态；CLI init 同口径提示；设置页『Git 工作流』与手动 git init 仍是恢复路径。

## 复现步骤

1.

## 期望行为
