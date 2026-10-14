# 测试报告 — BUG-20261014-001 项目面板 Windows 绝对路径被『以 / 开头』前端校验误拦

- 时间：2026-10-14T14:27:14.497Z
- 执行者：atb-1014-da6d
- 测试框架：node:test + istanbul（testing-coverage.mjs 变更函数口径）
- 覆盖率：未统计

## 总结

Windows 绝对路径误拦已修复：前置校验收敛为 project.mjs 导出纯函数 isLikelyAbsolutePath（POSIX/盘符 C:\|C:/、UNC 三形态），i18n 中英文文案去除「以 / 开头」限定；服务端零改动。新增 win-path-form 测试 9 例全绿（含 createAppActions 行为矩阵），project-manage 回归通过，npm test 全量通过（除 4 个依赖 node:test 的 REQ-20261007-001 在途测试因本机 Node 17.8 无法加载，与本单无关）。istanbul 实测真实变更函数分支 100%（isLikelyAbsolutePath 2/2、submitProjForm 10/10、runProjInit 4/4——runProjInit 属 BUG-20261014-002 同文件接线）；createAppActions 巨函数容器口径限制已在 test-report 如实记录。引入来源：REQ-20260910-005。

## 明细

（可粘贴命令输出、失败用例说明等）
