# 设计 — BUG-20261225-006 eslint 镜像基线清单仍引用 6 个已删除测试文件，REQ-20261215-007 SC-03 用 ENOENT 崩溃

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（设置新增「项目目录」分区统一管理分类路径；状态 merged，2026-12-25 经 `atb list` 核验存在）。

引入提交：`8b662d95e`（test: 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取 REQ-20261221-004，2026-12-25 12:28 +0800，与功能提交 4a31c4a9b 同批合回）。`git show 8b662d95e --diff-filter=D --name-only` 显示该提交删除了 **7** 个测试文件（诊断登记时漏计第 6 条 requirements 下的文件，分析已修正）：

1. `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`（-99 行）
2. `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`（-233 行）
3. `scripts/tests/ui/build/release-diff-entry-move-req-20261220-009.test.mjs`（-63 行）
4. `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`（-578 行）
5. `scripts/tests/ui/requirements/declare-config-review-req-20261220-009.test.mjs`（-129 行）※诊断漏计，分析补齐
6. `scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs`（-216 行）
7. `scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs`（-203 行）

同提交还新增了 4 个 project-dirs 测试文件（build 1 个、requirements 1 个、setting 2 个），与引入无冲突，见下方「分析核实结论」。

### 证据链

1. `scripts/tests/config/eslint.config.test.mjs:1322` 起的 `f_AFFECTED_FILES` 数组现存 201 条，其中 7 条逐字包含上述 7 个已删除路径（现文件第 1389、1390、1392、1399、1400、1423、1463 行）；工作区内 `fs.existsSync` 逐条核对：7 条全部不存在、其余 194 条全部存在、无重复条目。
2. SC-03 用例（同文件 1609 行起，`test_SC_03_受影响文件用例注释全部四段式`）对 `f_AFFECTED_FILES` 逐个 `liteFs.readFileSync` 后跑四要素扫描——第一个缺失文件（按数组顺序为 release-diff-add-files-req-20261216-018）即抛 ENOENT，用例以 testCodeFailure 崩溃；工作区与主仓单跑均复现。
3. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 5491（`not ok 1002`），错误消息与堆栈指向 SC-03 的 readFileSync。
4. 主仓单跑 2 遍：均 `not ok 39 - REQ-20261215-007 SC-03 …`（40 pass / 1 fail），失败稳定。
5. 时间线：上一轮（fulltest-2026-12-25T04-25-32-634Z.log，8b662d95e 合回前）全量无此失败；8b662d95e 合回后本轮出现。
6. 排除项：4a31c4a9b（同批功能提交）不动该清单与这 7 个文件之外的测试文件；BUG-20261225-001/002/003 三个合回不触及 eslint.config.test.mjs（`git show --stat` 核对）。

### 分析核实结论（2026-12-25 refine，回答原「未验证项」）

- 清单陈旧条目全集：除 8b662d95e 删除清单对应的 7 条外，**没有**其他指向缺失文件的条目（201 条逐条 existsSync 核对），也无重复条目——原「未验证项」第 1 点已闭合，且证明诊断的「6 条」漏了 1 条。
- 清理后 SC-03 是否零缺项：按 f_fourElementScanRule 同语义（ESLint Linter.verify + 内联同构规则）复刻扫描清单现存 194 个文件，四要素缺项诊断为 **0**——删掉 7 条陈旧条目后 SC-03 即转绿，原「未验证项」第 2 点已闭合。
- REQ-20261221-004 新增的 4 个测试文件是否并入镜像基线：同口径扫描四要素缺项均为 0（本就合规）。该清单登记口径是「2026-12-22 镜像扫描中四要素缺项所在的测试文件」的整改清单，不是全量文件清单——合规新文件无需并入。是否另有口径由人工定，但不影响本单修复。

### 修复落点

1. （必要）`scripts/tests/config/eslint.config.test.mjs` 的 f_AFFECTED_FILES 删除 7 条陈旧条目（第 1389、1390、1392、1399、1400、1423、1463 行指向的路径）。
2. （已就位）本单红灯用例「BUG-20261225-006 受影响文件清单条目全部真实存在」已按分析红灯登记写入同文件（SC-03 用例之后，见条目 test-cases.md 的 code-ref）：逐条 existsSync、deepEqual 空数组断言、失败时点名全部缺失路径——删除第 1 点的 7 条后转绿；今后清单内文件被删而未清清单时，该用例红灯点名，不再由 SC-03 的 ENOENT 崩溃暴露。
3. （可选加固，非必要）给 SC-03 的清单循环加「条目文件存在」前置断言；守护用例已提供可读点名失败，此项由开发按需取舍，不做不阻塞收口。

### 开发验证环境提示

主仓 node_modules 的 atb-eslint-plugin / litenvi-node 是本地链接（未发布新版）；条目工作区 `npm ci` 装的是 npm 1.3.0。同文件 REQ-20261215-007 SC-01 / SC-02 在工作区红（探针被 config 入口规则拒绝）、主仓绿——与本单无关的环境差异。本单关联用例（守护用例 + SC-03）不依赖插件版本，修复后在两边均应为绿；开发按本单口径跑 lint 加关联用例即可，无需处理 SC-01 / SC-02。

## 实施记录（2026-12-25 开发）

1. 按修复落点第 1 点，从 `scripts/tests/config/eslint.config.test.mjs` 的 f_AFFECTED_FILES 删除 design「引入来源（源单）」列出的全部 7 条陈旧条目（201 → 194 条）。用 Node 解析数组复核：现存 194 条、无重复、全部真实存在（existsSync 逐条通过）；未新增、未弱化任何断言与清单口径，改动仅 7 行删除（git diff --stat：1 file, 7 deletions）。
2. 修复落点第 3 点（给 SC-03 循环加存在性前置断言）未做：守护用例已提供可读点名失败，按 design「可选加固，非必要」取舍省略，不阻塞收口。
3. 验证（工作区内执行）：`npm run lint` 退出码 0（0 错误 0 警告）；`node --test scripts/tests/config/eslint.config.test.mjs` 42 例全部通过（0 失败）——认领时系统自动同步依赖后，分析阶段记录的 SC-01 / SC-02 工作区环境差异已消除，全文件在工作区即为绿；`--test-name-pattern` 单跑本单两例（守护用例 + REQ-20261215-007 SC-03）均 ok。未跑全量（litenvi v2 口径，只跑 lint 与本单关联用例）。
4. 未遇到同步冲突；未发现清单口径争议之外的新问题。REQ-20261221-004 新增 4 个 project-dirs 文件按清单口径不并入（README 已说明，属人工可选事项，本单不动）。
