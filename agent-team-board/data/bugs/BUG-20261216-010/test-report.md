# 测试报告 — BUG-20261216-010 全量测试红灯：REQ-20261215-003 文档更新把完整单号写回打包 skills 文档，SC-PACK-01 扫描命中 3 文件 6 处

- 时间：2026-12-16T07:56:55.617Z
- 执行者：dev-c5
- 测试框架：Node.js 内置测试（node --test）+ ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-010
- 上报时工作区 HEAD：85af7c0fcba1ec78a6d1099115d58ec7a96ee3b9

修复完成：skills/atb-req 三个文档（SKILL.md、batch.md、closeout.md）共 6 处完整单号改为不带编号表述，语义保持不变；未改测试与 scripts/。引入来源：REQ-20261215-003（更新「已合入」状态机文档时把自身单号写回正文，触发 BUG-20261212-009 登记的守护用例红灯）。验证：node --test scripts/tests/config/package.test.mjs 9 例全过、退出码 0（SC-PACK-01 扫描覆盖发布清单全部打包 skills 文件、完整单号命中清零）；npm run lint（--max-warnings 0）通过。按 litenvi v2 口径只跑 lint 与本单关联用例，未跑全量；本轮未新增用例，无需登记。

## 明细

本单按 litenvi v2 口径验证：只跑 lint 静态扫描与本单关联用例，不跑全量。已验证 / 未验证区分如下。

### 已验证

1. **修复前红灯复现**（工作区，修复前代码）：`node --test scripts/tests/config/package.test.mjs` —— 9 例中 8 过 1 败，退出码 1。失败的 SC-PACK-01 断言 `assert.deepEqual(failures, [])` 报出 3 个文件 6 处完整单号命中（全部为 REQ-20261215-003：skills/atb-req/SKILL.md 第 54、64、68 行，batch.md 第 65 行，closeout.md 第 3、11 行），与全量测试日志和 README 所列一致。
2. **修复后主验收判据（EXPECT-01）**：`node --test scripts/tests/config/package.test.mjs` —— 9 例全过（pass 9 / fail 0）、退出码 0。SC-PACK-01 扫描覆盖发布清单全部打包 skills 文件（不少于 22 个）、完整单号命中清零（failures 为空）；同文件其余 8 例不受影响。修复后又复跑一遍并留存输出（9/9 过、退出码 0），结果一致。
3. **lint 静态扫描**：`npm run lint`（eslint . --max-warnings 0）—— 退出码 0，无错误无警告。
4. **改动范围核对（EXPECT-02）**：`git status --short` 与 `git diff --stat` 显示改动恰为 skills/atb-req/SKILL.md、batch.md、closeout.md 三个文件共 6 行（6 insertions / 6 deletions），无任何测试文件与 scripts/ 改动。逐处核对 diff：6 处均为删除括号内的单号或改写为「「已合入」状态机」等不带编号表述，句子通顺、规则语义完整，未涉及 Markdown 链接与锚点。
5. **不引入新问题的机械部分（EXPECT-03）**：SC-PACK-01 本身按发布清单逐文件扫描全部打包 skills 目录（atb-dev / atb-refine / atb-req / references），转绿即证明其余 skills 文件仍无命中、清单携带与排除断言照常通过。

### 未验证 / 边界说明

- **全量 `npm test` 本轮未跑**：按本仓库 litenvi v2 验证口径（只跑 lint 与本单关联用例，无需全量）执行；本单只改 3 个 markdown 文档，未触碰任何测试与源码。全量回到通过基线的判定依据是：本轮唯一失败例即 SC-PACK-01，现已转绿，且其余用例的输入面未被本单改动触及。全量验证随发布流程（main 全量测试）把关。

### 证据留存

- 修复后关联用例最终复跑输出：`agent-team-board/runtime/dispatch/runs/run-20261216-1117/verify-associated-test.log`（应用数据，本地留存）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T08:05:03.609Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-010 · ea2e496f56fb3f0de606a3e414fb02c6d2ff7401 · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-010/1797408303503-2d7d6dd4`。
