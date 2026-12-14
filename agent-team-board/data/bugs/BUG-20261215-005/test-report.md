# 测试报告 — BUG-20261215-005 发布前 main 全量测试失败（v2.0.1，4 个用例）

- 时间：2026-12-14T22:56:39.778Z
- 执行者：zcode-loop-worker
- 测试框架：node:test（litenvi-node lite 链 + Playwright 页面驱动，v2 口径：lint + 本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-005
- 上报时工作区 HEAD：9a7559fa936cb672543e4f180fd4fc5b5b5c1d51

挑选合并托管豁免两处盲区已修复：build-git.mjs i_mergeIsolatedIntoMain 新增 f_managedExemptOf 逐文件豁免判据（main 当前内容≠该提交基线 且 提交未删除该文件才豁免），managedFiles 收敛为豁免文件后四条消费路径（纯托管短路、恢复+amend 清单、定向重放 skipExtra、冲突清单过滤）共同收敛——提交删除的托管文件不再被『保留 main 版本』吞掉（main=基线删除干净落盘、main 已改按隔离合并冲突点名旧路径），main=基线的纯托管提交不再短路记 via='docs-merge' 假已包含、照常重放落盘。验证（v2 口径，全部退出码 0）：npm run lint 0 错误 0 警告；本单 3 条登记红灯用例全部由红转绿；既有护栏 BUG-20261209-007 五例、BUG-20261209-008/009 九例不回退；发布门禁三文件（skill-reorg 12 例、test-spec 5 例、package 9 例）dev 全绿。界面用例稳定性复核：单跑循环 3 轮全绿、与同族 007 文件并行一次 8 ok/0 fail。开发轮未新增用例、未改动既有用例与 lint 配置。引入来源：BUG-20261209-007（归因见 design.md）。

## 明细

项目已引入 litenvi-node（v2 口径）：验证范围为 lint 静态扫描 + 本单关联用例，不跑全量。
以下命令均在本单工作区（分支 atb/BUG-20261215-005）根目录执行，2026-12-15 实测。

### 已验证

| 命令 | 范围 | 退出码 | 结果 |
| --- | --- | --- | --- |
| `npm run lint`（eslint . --max-warnings 0） | 全仓静态扫描 | 0 | 0 错误 0 警告 |
| `node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs` | 本单 3 条登记红灯用例（SC-01/SC-02/SC-03） | 0 | 3 pass / 0 fail，全部由红转绿 |
| `node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs` | 托管既有护栏（EXPECT-01/02/03 边界） | 0 | 5 pass / 0 fail，不回退 |
| `node --test scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs` | 重放跳过收窄 + 真实数据合并护栏 | 0 | 9 pass / 0 fail，不回退 |
| `node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs scripts/tests/config/package.test.mjs` | 发布门禁三文件（dev） | 0 | 26 pass / 0 fail（12+5+9） |

界面用例稳定性复核（本单 3 例经真实发布页与生产前后端驱动）：

- 单跑循环 3 轮：`node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs` 连续 3 次退出码 0（每轮 3 ok）。
- 与相邻同族文件并行一次：与本文件 + build-merge-docsmanaged-bug-20261209-007.test.mjs 同跑，8 ok / 0 fail、退出码 0。

### 修复行为核对（对应登记用例）

- SC-01：M（仅删除托管文件 DOC.md、main 与其基线一致）改走真实重放，删除落盘——main 树独立读取 `git show refs/heads/main:DOC.md` 为不存在，合入证据为真实重放行、不带 via='docs-merge'，后续提交 X 照常落盘。
- SC-02：M（删除 DOC.md + lib.js 改动、main 已把 D1 改写为 D1-MAIN）停在 failed 待重试，报错含「隔离合并冲突」并点名 DOC.md；失败合并不改动 main（DOC.md 保持 main 侧内容、lib.js 保持基线），条目 P 不标已合并。
- SC-03：D1（纯托管瘦身提交、main 与其基线一致）照常重放——main 的 AGENTS.md 为瘦身版内容，合入证据为真实重放行、不带 via='docs-merge'，条目 P 记录合并完成。

### 未验证 / 阻塞项

- 发布门禁四用例（REQ-20261211-010 的 SC-01/SC-08、REQ-20261130-003 的 SC-04、打包守护的 SC-PACK-01）在 main 上转绿：属发布流程人工动作——修复合入 dev 后由人工重试该版本合并与 main 全量测试复核（test-cases.md UC-05、README 验收条件第 4 条），本单不直接改 main 分支状态。
- mergeWarnings 被重放落账覆盖丢失（UC-06）：独立缺陷已建议单独登记，不在本单范围。
- 内存 Git 不支持 `commit --amend --no-edit`（UC-07，litenvi-node 上游能力缺口）：「混合提交 + main=基线删除」形态的恢复路径复活结果在本环境不可观察，由 SC-01 纯托管短路形态守护同一规则（design.md 已记录）。

### 引入来源

BUG-20261209-007（文档合并托管机制：豁免范围不分修改与删除、纯托管短路不核实文档合并确已携入新内容；编号经 atb list 核验真实存在，归因与排查见 design.md「引入来源（源单）」节）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-14T22:58:09.340Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-005 · 9a7559fa936cb672543e4f180fd4fc5b5b5c1d51 · `npm run lint` · 通过（退出码 0）
- 2026-12-14T22:59:52.391Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-005 · 9a7559fa936cb672543e4f180fd4fc5b5b5c1d51 · `node --test --test-name-pattern ^(?:SC-01 提交删除的托管文件不得被恢复回main|SC-02 提交删除且main已改托管文件时按真实冲突报错|SC-03 基线与main一致的纯托管提交照常重放落盘)$ scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 提交删除的托管文件不得被恢复回main
ok 2 - SC-02 提交删除且main已改托管文件时按真实冲突报错
ok 3 - SC-03 基线与main一致的纯托管提交照常重放落盘
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-14T22:59:54.808Z · /Users/adichou/Documents/src/agent-team-board · 082d58fe5019f0218ab62d7d76513afa2f308665 · `node --test --test-name-pattern ^(?:SC-01 提交删除的托管文件不得被恢复回main|SC-02 提交删除且main已改托管文件时按真实冲突报错|SC-03 基线与main一致的纯托管提交照常重放落盘)$ scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 提交删除的托管文件不得被恢复回main
ok 2 - SC-02 提交删除且main已改托管文件时按真实冲突报错
ok 3 - SC-03 基线与main一致的纯托管提交照常重放落盘
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-005/1797289089270-f3b4d434`。
