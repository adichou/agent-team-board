# BUG-20261227-004 测试夹具按「相对测试文件向上数四级」定位仓库 node_modules，在条目独立工作区内运行时链到不存在的路径，致 ESLint 无法启动、用例批量误报失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-27T02:45:22.453Z

## 现象

## 问题现象

在条目独立工作区（<仓库名>-worktrees/<条目编号>/）里运行部分测试文件时，用例以「无法核验：ESLint 无法启动：Cannot find module 'eslint/package.json'」失败；同一文件在主仓 dev 检出下全部正常。

实测一例：scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs 在 BUG-20261227-002 的条目工作区内运行，5 个「分析回执世界」用例因此失败；在主仓运行同一文件 24 例只有 1 例失败（那 1 例是 BUG-20261227-003 的红灯，与本单无关）。

## 复现步骤

1. 任选一条已接受/已计划的条目，经 atb refine next 或 atb claim 让系统检出条目工作区（确认工作区根目录下没有 node_modules——这是设计状态，见下）。
2. 在该工作区根执行：node --test scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs
3. 观察「分析回执世界」用例：失败原因为 ESLint 无法启动。
4. 在工作区根手工补一个指向主仓 node_modules 的软链后重跑：这些用例转为通过（本轮两个分析子代理均以此取得干净结果）。

## 预期行为

- 上述测试在条目工作区内与在主仓结果一致，不需要人工在工作区补软链。
- 具体验收：
  - EXPECT-01：在新建的条目工作区内直接运行受影响测试文件，依赖解析命中主仓 node_modules，不出现「ESLint 无法启动」。
  - EXPECT-02：主仓 dev 检出下受影响测试结果不变。
  - EXPECT-03：夹具定位依赖的方式不再依赖「测试文件位于仓库根下固定深度」这一假设（或明确兼容工作区布局）。

## 根因（已核实）

测试文件顶部用 new URL('../../../../node_modules', import.meta.url) 从测试文件位置向上数四级找仓库根的 node_modules，再 symlinkSync 进临时假世界。该写法假设测试文件永远在仓库根下运行。而 atb 自 BUG-20261212-011 起故意把 node_modules 软链建在工作区存放根（agent-team-board-worktrees/node_modules，供所有工作区共享），不建在工作区内（原因见 scripts/lib/worktree.mjs 第 373 行附近注释：建在工作区内的链接会被「上报前保存现场」收进分支、卡住合回）。于是测试在工作区内运行时，四级向上落在工作区根、该处没有 node_modules，链进假世界的是悬空链接。

## 影响范围

grep 统计 scripts/tests/ 下共 31 个测试文件使用同一写法 new URL('../../../../node_modules', import.meta.url)。影响面不止一例，且恰好落在 v2 模式分析与开发的主要工作场景（在条目工作区内跑本单关联用例）。建议修复时一并处理。

## 引入来源

未定位（排查过程：该写法与 BUG-20261212-011「软链移出工作区」的工作区布局变更相关——布局变更后夹具未同步；具体引入提交需在分析阶段用 git log -S 核实）。

## 复现步骤

1.

## 期望行为
