# BUG-20261215-005 发布前 main 全量测试失败（v2.0.1，4 个用例）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T17:10:45.775Z

## 现象

- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）
- 版本：v2.0.1
发布版本 v2.0.1 前在本地 main 的隔离工作树里跑全量测试未通过，由看板自动登记；发布已停止，版本保持未发布。

- 失败用例：SC-01 三技能改名并同步引用
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-2fc79270-ed27-4ea0-96ed-ee37c48bf1de/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：旧技能目录 skills/agent-team-board 应已删除

true !== false
- 失败用例：SC-08 过时表述按现状修正
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-2fc79270-ed27-4ea0-96ed-ee37c48bf1de/scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
- 错误信息：AGENTS.md 应指向 skills/atb-req/SKILL.md
- 失败用例：SC-04 分发包无迁出断链且扩展文档链接在仓库内有效
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-2fc79270-ed27-4ea0-96ed-ee37c48bf1de/scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs
- 错误信息：包内 skills/agent-team-board/SKILL.md 不应有指向已迁出 atb-test-writing 的断链（当前：skills/agent-team-board/atb-test-writing.md）
+ actual - expected

+ [
+   'skills/agent-team-board/atb-test-writing.md'
+ ]
- []
- 失败用例：SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-2fc79270-ed27-4ea0-96ed-ee37c48bf1de/scripts/tests/config/package.test.mjs
- 错误信息：预期 1：按清单推导应恰打包四个 skills 目录
+ actual - expected

  [
+   'agent-team-board',
    'atb-dev',
    'atb-refine',
    'atb-req',
    'references'
  ]

- 发布运行：BPUB-2fc79270-ed27-4ea0-96ed-ee37c48bf1de

引入来源：未定位（发布前 main 全量测试发现，排查过程见发布运行记录）。

## 复现步骤

1.

## 期望行为
