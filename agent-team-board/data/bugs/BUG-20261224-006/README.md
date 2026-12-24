# BUG-20261224-006 确认并继续后合回重试再次被 ESLint 配置/受保护路径拦截挡回，确认记录不带受保护块，人工无确认合回入口

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-24T06:25:07.296Z

## 现象

## 问题现象

改动集含 ESLint 配置（如 eslint.config.mjs）的条目上报后，自动提交挂起为「待人工确认提交」。人工在看板弹窗点「重新核验」→ 通过，再点「确认并继续」→ 提示「确认未通过，保持挂起：合回重试失败：本次改动触及 ESLint 配置，须人工确认差异后才能合回」。无论重复多少次都回到同一条原因，条目永远合不回 dev；弹窗里也没有「确认合回」按钮或差异展示，人工没有任何入口表达「我已看过差异」。

现场：litenvi-node 项目 BUG-20261224-001（2026-12-24 14:16–14:21 实测），看板服务已重启为含 BUG-20261224-001 / BUG-20261224-003 的新进程。

## 原因（代码定位）

- scripts/lib/confirm-store.mjs:845 重试合回时按 `{ ...(rec.protectedBlock ? { allowProtected: true } : {}) }` 取放行标记，rec 是「确认记录」。
- scripts/lib/worktree.mjs 的 f_mergeBackAsync 把 protectedBlock 存进了「工作区记录」（rec.protectedBlock + f_saveWorktree）并随返回值 failed.protectedBlock 带回，但首次挂起原因是别的（lint 失败）时确认记录早已创建且不含该块；之后由「确认并继续」触发的重试在新一轮拦截处再次失败，只更新了工作区记录，确认记录的 protectedBlock 始终为空。
- 界面 scripts/web/app.js 约 3053 / 3147 / 3160 行只在确认记录带 protectedBlock 时才渲染受保护差异表与「确认合回」按钮，所以本例按钮文案仍是「确认并继续」。

## 期望行为

- 合回重试因受保护路径 / ESLint 配置拦截而失败时，确认记录同步写入 protectedBlock（files / others / listPath / unparsable / at），看板展示受保护文件差异摘要并把按钮换为「确认合回」。
- 人工点「确认合回」后以 allowProtected 重入，越过该拦截、其余核验照常，合回成功。
- 该路径不影响首次即因受保护拦截挂起的既有流程（REQ-20261220-004）。

## 影响

所有改 ESLint 配置的条目只要在拦截之前先经历过一次别的失败（lint、用例红灯等），就永久卡在待确认，只能人工改状态文件绕过。

## 复现步骤

1.

## 期望行为
