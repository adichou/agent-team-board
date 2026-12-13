# BUG-20261214-002 dev 已提交的 project-scope-ui-bug-20261212-004 测试文件缺 document 全局声明，干净检出 npm run lint 报 no-undef

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-13T18:24:27.116Z

## 现象

问题现象：在全量静态检查（eslint . --max-warnings 0）下，scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs 第 115 行报 error 'document' is not defined（no-undef），退出码 1。复现步骤：1) 干净检出 dev（含 BUG-20261212-004 提交 ee88776d 的文件版本、无本地未提交改动）；2) 执行 npm run lint。预期行为：npm run lint 通过（0 错误 0 警告）。补充：主仓工作树当前有一份未提交的同文件本地修复（文件级 /* global document */ 声明，注释里写明沿用 BUG-20261212-009 登记口径），加上该改动后 lint 通过；该修复属他人进行中工作，本单未触碰。发现场景：REQ-20261214-002 在条目工作区（dev 同版本文件+同配置）开发收尾验证时发现。

## 复现步骤

1.

## 期望行为
