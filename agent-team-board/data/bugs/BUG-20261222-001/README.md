# BUG-20261222-001 合回后全量测试守卫宿主拦截测试群失败：mock-agent apply_patch 报找不到补丁上下文（约 26 条）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:06:13.862Z

## 现象

dev@9075500d6 全量测试失败（npm test 退出码 1，重跑 2 轮仍失败）。守卫/宿主拦截类约 26 条用例集中失败，代表：Codex command hook 按配置执行守卫并拦截状态直写、S1 Agent Write 直写条目状态文件被拦截且文件未变、S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）、ZCode 宿主经 lite-ai-agent 调起守卫并拦截状态直写、守卫夹具清单条目在仓库存在且副本与源码一致等（scripts/tests/bin/agent/ 下）。直接错误：apply_patch：找不到补丁上下文（node_modules/litenvi-node/scripts/lib/i-ai-agent-patch.mjs f_find）。疑因：litenvi-node 依赖（node_modules 中 litenvi-node）补丁解析行为变化导致 mock-agent 补丁上下文不匹配。跨项目关联：litenvi-node。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-21T16-43-01-852Z.log

## 复现步骤

1.

## 期望行为
