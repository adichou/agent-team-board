# REQ-20261106-002 测试栈皮下化收口：测试树扁平化路径锚点修正、electron 与 testing 采集域退役、依赖精简

- 状态：submitted（待人工接受）
- 创建：2026-11-05T17:16:53.881Z

## 描述

subcutaneous-refact 分支重构收口：blackbox/spec 扁平化至 scripts/tests 后修正全部向上路径锚点（26 文件）；退役 electron 壳与 testing 采集域模块；package.json 依赖精简（dev 仅留 @playwright/test 与 istanbul-lib-instrument）并重装出干净 lockfile；AGENTS 中英速查表与 .codex 测试编写 SKILL 对齐 node --test 新布局。全量 npm test 664/665（SC-CONFIRM-31 为既有偶发，单独复跑 4/4 通过）。

## 验收标准

- [ ] （待补充）
