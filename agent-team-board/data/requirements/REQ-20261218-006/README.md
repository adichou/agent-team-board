# REQ-20261218-006 技术栈单文件接入：覆盖率运行与覆盖率表提取走栈目录

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:27.439Z

## 描述

lintest-info.mjs 增加 extractCoverageTable；条目覆盖率与定时覆盖率改为使用 lintestAllWithCoverage 和栈文件提供的覆盖率表提取，不再写死 package.json 脚本与 node:test 输出格式。

## 验收标准

- [ ] （待补充）
