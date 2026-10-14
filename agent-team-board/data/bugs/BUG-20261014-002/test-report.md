# 测试报告 — BUG-20261014-002 项目初始化被 git init 环境性失败整体阻断

- 时间：2026-10-14T14:27:49.624Z
- 执行者：atb-1014-75d7
- 测试框架：node:test + istanbul（testing-coverage.mjs 变更函数口径）
- 覆盖率：未统计

## 总结

git init 环境性失败不再阻断看板初始化：core.initData 降级放行（onGitWorkflowError 回调显式上报，真实 fs 失败仍抛出），前端经既有 branch-state 复核就绪态并以「⚠ Git 工作流未就绪」指引恢复（检查写权限/杀软拦截，或手动 git init 后设置页启用）；/api/init 与 handleApi 零改动。新增 init-git-resilience 测试 11 例全绿（真实 git 阻断模拟 + fetch 桩分支矩阵），npm test 全量通过。istanbul 实测真实变更函数分支 100%（initData 8/8、gitReadinessOf 11/11、gitWorkflowReview 无分支已执行、runProjInit 4/4）；createAppActions 巨函数容器口径限制已在 test-report 如实记录。归因说明：app.mjs/project.mjs/i18n.js 为两单共享文件，其全部改动（含本单 runProjInit 接线与 ⚠ 动态键）已随 BUG-20261014-001 收口提交入库（33906355b0/da299a343b），本单提交收 core.mjs 与本单测试。引入来源：REQ-20260911-009。

## 明细

（可粘贴命令输出、失败用例说明等）
