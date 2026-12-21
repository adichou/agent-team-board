# BUG-20261222-008 自建 fs mock 排除清单的测试文件在条目工作区布局仍误报依赖缺失（约 45 文件 146 例）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:31:15.367Z

## 现象

BUG-20261221-012 只修复了共享装配（mock-agent i_resetHookWorld、lite-board f_excludeRoots）与分析点名的合回回归文件；其余测试文件用文件内常量自建 lite-fs.t_mock 排除清单，不含存放根 node_modules 链接，工作区布局下 npm 依赖检查把已装依赖误判缺失（scripts/tests/bin 下约 45 文件 146 例，主仓布局全部通过）。规格约束「调用方无需逐个测试文件添加该路径」，litenvi-node 也未提供装配期追加排除的入口；需要共享装配统一接线或经 litenvi 上游能力（如作用域判定识别符号链接）承接，登记后由人工安排。

## 复现步骤

1.

## 期望行为
