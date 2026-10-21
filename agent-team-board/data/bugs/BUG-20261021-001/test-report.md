# 测试报告 — BUG-20261021-001 需求列表刷新后排序选择器为空，未回显已记忆排序

- 时间：2026-10-21T16:21:22.953Z
- 执行者：zcode-batch-110-3
- 测试框架：node-test+playwright
- 覆盖率：100%

## 总结

刷新后排序选择器为空已修复：根因是 app.js 同步脚本先于 deferred action 桥执行，顶层赋值把 #reqSort 置空且 boot 恢复 localStorage 记忆后无人回写。修复为 syncReqSortVisibility 回写选择器值并删除桥就绪前的无效赋值；引入来源归因 REQ-20260908-002。SC-REQ-LIST-04 红转绿，requirements-list 8/8，blackbox 95 例 94 过（余 1 败为 BUG-20261021-002），排序相关单测全过

## 明细

（可粘贴命令输出、失败用例说明等）
