# BUG-20261225-009 检视归类先走项目目录 catalog 配置默认行，看板数据目录附件 JSON 重新漏进配置变更

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261221-004（功能提交 4a31c4a9b 让代码检视归类先经 f_catalogHit 命中项目目录 catalog，config 默认谓词按共享扩展名命中任意目录 .json，且 catalogHit 分支先于看板数据目录排除执行；单号经 `atb list` 核验，状态 merged）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25（本轮全量诊断登记）

## 问题现象

**一句话**：代码检视报告把看板数据目录（agent-team-board/data）里的文件当成项目配置文件列进「配置变更」，REQ-20261213-005 与 REQ-20261218-017 确立的「看板数据不属项目源码面」边界被 REQ-20261221-004 合回打破，属产品回归。

dev 全量测试红灯之一（2026-12-25 13:06 轮）：`scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` 的「SC-04 看板数据目录与未提交文件不进配置变更」断言失败——一笔同时新增 `config/real.json` 与看板条目附件 `agent-team-board/data/requirements/REQ-20261001-001/attachments/extra.json` 的提交，逐笔配置清单应只含 `config/real.json`，实际把看板附件 JSON 也列为配置变更：`["agent-team-board/data/requirements/REQ-20261001-001/attachments/extra.json","config/real.json"]`。主仓单跑 2 遍稳定复现（3 pass / 1 fail）；本单工作区（基线 54b53a7d5）复跑同样恰 SC-04 一例红。

**已核实事实**（本单分析轮对照真实代码与用例逐条核实，证据链见 design.md）：

1. **泄漏面是「逐笔」这条线，聚合清单不受影响**：SC-04 的失败点在预期 2（逐笔清单 deepEqual，测试第 280 行）；预期 1（汇总清单不含附件，第 274 行）在红灯用例里是通过的。原因：聚合路径在 byPath 层有看板数据过滤（case-dev-changes.mjs 第 341 行 `agent-team-board/` 前缀过滤），逐笔 timeline 没有对应过滤。
2. **逐笔泄漏顺带污染三处用户可见结果**：落盘 dev-changes.md 的「配置变更」小节从逐笔数据写出（case-dev-changes.mjs f_reportText）；摘要区「配置变更」行的计数对新报告按逐笔数据统计（web/app.js `perCommit.config`）；「详情」弹层逐笔数据同源。看板附件每多一个，计数就多算一个「新增」。
3. **其他条目目录同样漏（原「未验证项」已验证）**：本单新增红灯用例实跑证实——一笔提交同时新增 `config/real.json`、另一需求附件 `agent-team-board/data/requirements/REQ-20260901-001/attachments/notes.json`、另一 BUG 附件 `agent-team-board/data/bugs/BUG-20260901-002/attachments/extra.yml`，逐笔配置清单实得三条（附件 JSON/YAML 全部漏进），摘要行多算两个「新增」。这条路径在 4a31c4a9b 之前也存在隐患（共享扩展名分支本身不看目录），catalog 捷径把它和当前条目目录的泄漏一起坐实。
4. **清单对比页不受影响**：release-inspect.mjs f_releaseDiff 在 i_matchProjectDir 之前显式 `if (f_isBoardDataPath(p)) continue;`（第 101 行，REQ-20261218-017 SPEC-01 先例），检视路径（case-dev-changes）没有对应前置排除。
5. 定性为产品回归而非用例过时：REQ-20261213-005 SPEC-03 与 REQ-20261218-017 SPEC-01 是已验收边界；project-dirs-store.mjs 自己的注释与 f_SKIP_DIRS 也把 `agent-team-board` 列为「条目数据不属项目源码面，不进配置 / 文档默认行」——默认行**枚举**时跳过看板目录，**谓词匹配**却不跳，同一模块内两个口径不一致。用例断言与既定规格一致，不应用例迁就实现。

## 复现步骤

1. 准备环境：含 4a31c4a9b（REQ-20261221-004 合回）及之后提交的仓库工作区，Node 依赖已安装（本单核验环境：Node v22.12.0，工作区基线 54b53a7d5）。
2. 从仓库根执行：

```bash
# 既有回归用例（REQ-20261213-005 登记）：期望 4 例全过，实际 not ok 4 - SC-04
node --test scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs
# 本单新增红灯用例（其他条目目录旁支）：期望 1 例全过，实际 not ok 1 - SC-01
node --test scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs
```

3. 记录出现问题的位置及结果：SC-04 红在「预期 2：逐笔清单 deepEqual」（actual 多出看板附件路径）；新用例红在同位置（actual 多出另一需求附件 JSON 与另一 BUG 附件 YAML）。两例均为 ERR_ASSERTION 断言失败，非加载或等待错误。全量失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 7296（not ok 1349）。
4. 修复后同命令复跑：两文件应全绿（见预期行为验收）。

## 预期行为

正常流程在前：看板数据目录文件整体退出检视归类；不回退约束在后：修复不得影响既有归类能力。

- **EXPECT-01 当前条目目录内的看板数据不进检视配置归类（回归主症状）。** 看板数据目录（agent-team-board/data 及其子路径，含条目 attachments）的文件不出现在检视报告的逐笔配置清单（timeline[].config）、落盘「配置变更」小节、摘要行计数与详情弹层；汇总清单照旧不含（REQ-20261213-005 SPEC-03）；未提交文件照旧不进报告。验收：既有用例 `config-classify-req-20261213-005.test.mjs` 的 SC-04（testBoardDataAndUncommittedExcluded）恢复通过，4 例全绿。
- **EXPECT-02 其他条目目录的看板数据同口径排除（本单新行为）。** 不止当前检视条目自己的目录：其他需求条目的 attachments / 手册、BUG 条目的 attachments 等任意看板数据子路径的文件（.json/.yaml/.toml 等共享配置扩展名尤其）都不得进逐笔配置清单、任何分类清单、落盘小节与摘要计数；同笔提交里的合法项目配置（如 config/real.json）照常归入配置变更、计数不受看板文件干扰。验收：本单新登记用例 `config-classify-board-data-bug-20261225-009.test.mjs` 的 SC-01（testBoardDataOtherItemsStayOutOfConfig）通过。
- **EXPECT-03 修复不回退既有归类能力。** ① 条目 README（当前条目目录内的需求说明文档）照旧归「需求说明文档变更」——护栏：project-dirs-review-req-20261221-004 SC-12、item-report.test.mjs、product-docs-req-20261215-005.test.mjs；② 手动登记到「项目目录」的合法文件照常按条目归类（catalog 正向能力不受看板排除误伤）——护栏：project-dirs-review SC-12 / SC-13；③ 非看板路径的配置归类（固定文件名、hooks/、*.config.*、共享扩展名、Swift 清单）与依赖 / 入口字段检查全部保持——护栏：config-classify SC-01..SC-03、code-changes-config-scope-bug-20261217-024 SC-01/SC-02、dev-changes-protected-req-20261221-011；④ 修复落点建议（见 design.md）：case-dev-changes.mjs 在聚合与逐笔的 f_catalogHit 调用前先做看板数据排除（release-inspect f_releaseDiff 有现成先例），并对齐 project-dirs-store.mjs 默认谓词与 f_SKIP_DIRS 的口径；两处至少修其一、建议双管齐下，逐笔路径的排除须覆盖整个看板数据目录（不能只排除当前条目目录）且为条目 README 保留 docs 归类通道。验收：上述护栏用例随回归全绿，不弱化任何既有断言。

**验收说明**：本单是产品行为修复，修复由开发按本 README 与 design.md 实施；分析阶段已登记红灯用例（SC-01）并实测红灯有效，修复后以「SC-01 通过 + SC-04 恢复通过 + 护栏全绿 + lint 0 错 0 警」为机器验收口径，人工验收另核对：① 修复只收窄看板数据路径的归类结果，不弱化任何既有用例断言；② dev 全量测试不再出现 SC-04 红灯。

### 界面展示

不涉及界面改动。本单修复的是检视归类的数据口径：页面摘要行、详情弹层、落盘报告的结构、样式与交互全部保持现状，只是「配置变更」里的内容与计数不再包含看板数据文件。
