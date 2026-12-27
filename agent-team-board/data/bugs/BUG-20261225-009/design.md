# 设计 — BUG-20261225-009 检视归类先走项目目录 catalog 配置默认行，看板数据目录附件 JSON 重新漏进配置变更

> 由 Agent 在 /dev 开发前补充，人可随时批注。本单分析轮已对照真实代码逐条核实并补红灯用例，实施要点见文末「修复落点」。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（状态 merged，经 `atb list` 核验存在；既定边界的两个来源 REQ-20261213-005 / REQ-20261218-017 状态 done，同样核验存在）。

引入提交：`4a31c4a9b`（feat: 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取 REQ-20261221-004，2026-12-25 12:28 +0800）。`git show 4a31c4a9b -- scripts/lib/case-dev-changes.mjs` 显示：归类从 `declares[p]?.category === 'config'`（release-declares-store 显式声明，release-declares-store.mjs 在本提交被删）改为 `const categoryHit = f_catalogHit(p)`（i_projectDirsCatalog + i_matchProjectDir），聚合与逐笔两条路径都把 catalogHit 分支插在既有自动规则之前；同批测试提交 8b662d95e 未新增看板数据旁支用例。

### 证据链（本单分析轮按工作区真实代码复核，行号基线 54b53a7d5）

1. **谓词命中任意目录 .json（口径缺口）**：`scripts/lib/project-dirs-store.mjs` f_configDefaultPredicate（约 253-268 行）的兜底分支 `if (f_isSharedConfigLoose(p)) return true;` → config-scope.mjs `i_isSharedConfigPath`（REQ-20261213-005 口径：JSON/YAML/TOML 等共享扩展名不限目录、排除模式只防密钥文件名）。`agent-team-board/data/...` 下的 .json/.yaml 命中。同文件 f_SKIP_DIRS（约 237 行）是默认行**枚举**（f_defaultFileEntries → f_scan，约 316 行）的跳过目录，含 `agent-team-board`——枚举清单不含看板文件，但 i_matchProjectDir 的 `f_fileHit(defaults)` 第二段循环对**未被枚举的路径**同样调 `g.match(p)`（约 375-378 行），谓词照常命中。同一模块内「枚举跳过、匹配命中」两个口径不一致，是缺口的根源。
2. **顺序缺口（逐笔路径）**：`scripts/lib/case-dev-changes.mjs` 逐笔 timeline 循环（约 596 行起）在头部（约 624 行）调 `const categoryHit = f_catalogHit(p)`，`categoryHit === 'config'` 即 `entry.config.push(...)` 并 `continue`（约 629-632 行），先于既有排除行——条目目录其余文件排除在第 670 行 `if (itemRel && p.startsWith(\`${itemRel}/\`)) continue;`，共享扩展名配置分支更在第 675 行。看板附件命中 config 即 continue，两条排除行永远轮不到。旧代码（4a31c4a9b^）逐笔 config 只认显式 declares 与固定文件名 / 共享扩展名规则，且共享扩展名分支排在 itemRel 排除之后，当前条目目录内的附件被排除行天然兜底。
3. **聚合路径不受影响（诊断修正）**：聚合分类虽同样把 catalogHit 分支排在 itemRel 排除（约 518 行）之前，但聚合的 byPath 层有看板数据过滤（第 341 行 `if (file.path.startsWith('agent-team-board/') && !f_isItemDoc(file.path)) continue;`）——看板数据（除条目 README 外）根本进不了聚合分类。实测佐证：SC-04 红灯用例里「汇总清单不含附件」的断言（第 274 行）通过，「逐笔清单」断言（第 280 行）失败。诊断原始描述「聚合与逐笔两条路径都漏」据此修正为「仅逐笔这条线漏」。
4. **泄漏向三处用户可见结果传导**：落盘 dev-changes.md「配置变更」小节按 timeline 写出（f_reportText，约 1039-1058 行）；摘要区「配置变更」行计数对新报告按逐笔统计（web/app.js 约 9979 行 `perCommit.config`）；「详情」弹层逐笔数据同源。聚合清单（payload.config）与概览「开发变更文件」计数走 byPath，不受影响。
5. **其他条目目录旁支（原「未验证项」，已用例验证）**：逐笔路径的 itemRel 排除只覆盖当前条目目录，其他条目 / BUG 目录的共享扩展名文件在旧代码就会落到第 675 行 i_isSharedConfigPath 归进 config；4a31c4a9b 后 catalog 谓词捷径把同一结果提前坐实。本单新增红灯用例实跑证实（actual 含另一需求 attachments/notes.json 与另一 BUG attachments/extra.yml）。另核实非配置扩展名的看板 .md（handbook.md）不会借 docs 默认谓词漏进产品文档分类（docs 默认行只匹配仓库根第一层 .md 与 skills/ 例外，agent-team-board 子路径不命中），落「其它代码变更」不出现在检视区——旁支泄漏面就是配置这一类。
6. **对照先例（清单对比不受影响）**：`scripts/lib/release-inspect.mjs` f_releaseDiff 在 i_matchProjectDir 之前显式 `if (f_isBoardDataPath(p)) continue;`（第 101-102 行，f_isBoardDataPath 判 `agent-team-board/data` 及其子路径，REQ-20261218-017 SPEC-01）——发布清单对比不受本缺口影响，检视路径（case-dev-changes）没有对应前置排除。
7. **失败事实**：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 7296（`not ok 1349`）actual 含附件路径；主仓单跑 2 遍稳定复现；本单工作区（atb/BUG-20261225-009，基线 54b53a7d5）复跑 4 例中恰 SC-04 一例红。上一轮全量（04-25 轮，合回前）无此失败。
8. **定性为产品回归**：REQ-20261213-005 SPEC-03（看板数据目录与未提交文件不进配置变更）与 REQ-20261218-017 SPEC-01 是已验收边界；project-dirs-store 注释自述「条目数据不属项目源码面，不进配置 / 文档默认行」。既有用例 SC-04 断言与既定规格一致，不应用例迁就实现。

### 既有用例反查（按被改动入口全量反查留档）

被改动入口：检视归类管线（case-dev-changes 聚合 / 逐笔分类顺序）与项目目录 catalog 匹配（project-dirs-store i_matchProjectDir / config 默认谓词）。反查结论：把 `agent-team-board/` 路径写进检视关联提交或断言检视分类的用例共两类——① config-classify-req-20261213-005 的 SC-04（受影响，本 Bug 症状本身，当前红灯）；② 当前条目 README 类用例（project-dirs-review SC-12、item-report、product-docs-req-20261215-005，不受影响但修复须保留条目 README 的 docs 通道，护栏基线 3/3 绿）。逐文件清单与逐用例核对表见 test-cases.md「用例影响及变更说明」节（反查留档以该处为准）。

### 修复落点

`scripts/lib/case-dev-changes.mjs`（逐笔路径必改；聚合路径已有 byPath 过滤，按同一口径对齐即可）或 `scripts/lib/project-dirs-store.mjs`（i_matchProjectDir / config 默认谓词）二选一或双管齐下，恢复「看板数据目录排除先于 catalogHit 与共享扩展名分支」：

1. **首选（对齐 release-inspect 先例）**：case-dev-changes.mjs 在聚合与逐笔的 f_catalogHit 调用前先做看板数据目录排除（等价 f_isBoardDataPath 口径，判 `agent-team-board/data` 及其子路径；条目 README 除外，继续走 f_isItemDoc 归 docs），确保逐笔排除覆盖整个看板数据目录而非仅当前条目目录——同时关掉当前条目与旁支两条泄漏线。
2. **建议并行做口径对齐**：project-dirs-store.mjs 的 config 默认谓词（f_configDefaultPredicate / f_isSharedConfigLoose）在 match 判定内排除看板数据目录，与 f_SKIP_DIRS 枚举口径一致，连带修复 catalog 匹配的其他潜在消费方。
3. **保留通道**：修复不得影响条目 README → 需求说明文档变更、手动登记条目归类（catalog 正向能力）、未提交文件排除与既有固定规则归类。

验收：`node --test scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs`（4 例全绿）+ `node --test scripts/tests/ui/requirements/config-classify-board-data-bug-20261225-009.test.mjs`（1 例转绿）+ project-dirs-review-req-20261221-004（3/3 绿，不误伤手动登记条目）+ npm run lint 0 错 0 警。

## 实施记录（开发轮，2026-12-25）

按「修复落点」双管齐下实施，两处改动均只收窄看板数据路径的归类结果：

1. **`scripts/lib/case-dev-changes.mjs`（逐笔路径必改）**：新增文件私有 `f_isBoardDataPath`（与 release-inspect 同口径，判 `agent-team-board/data` 及其子路径），在逐笔 timeline 文件循环的最前部（`f_catalogHit` 调用之前）加排除 `if (f_isBoardDataPath(p) && !f_isItemDoc(p)) continue;`——排除覆盖整个看板数据目录（当前条目与其他条目两条泄漏线同时关闭），条目 README 因 `f_isItemDoc` 为真不排除、继续走既有 docs 分支归「需求说明文档变更」。聚合路径不改代码：byPath 层既有看板过滤（`agent-team-board/` 前缀 + 条目 README 例外）已保证看板数据进不了聚合分类，口径一致。
2. **`scripts/lib/project-dirs-store.mjs`（口径对齐）**：新增同口径文件私有 `f_isBoardDataPath`，`f_configDefaultPredicate` 返回的谓词在首行加 `if (f_isBoardDataPath(p)) return false;`——config 默认谓词的匹配口径与 `f_SKIP_DIRS` 枚举口径一致（枚举跳过、匹配也不命中）。手动条目匹配在 `i_matchProjectDir` 里先于默认谓词，不受影响；docs 默认谓词只匹配根第一层文件，看板子路径本就不命中，不改。

**验证结果**（工作区，Node v22.12.0）：`npm run lint` 退出码 0（0 错 0 警）；本单红灯用例 SC-01 转绿（1/1）；既有回归 `config-classify-req-20261213-005` 4/4 全绿（SC-04 恢复）；护栏 project-dirs-review 3/3、code-changes-config-scope 2/2、dev-changes-protected 3/3、product-docs-req-20261215-005 4/4 全绿；新增界面用例稳定性复核单跑循环 5 遍全过、与同族 3 文件 4 路并行 10/10 全过。**既有红灯说明**：`item-report.test.mjs` SC-ITEM-REPORT-01（摘要行数断言 5≠6，REQ-20261221-004 新增 SKILLS 摘要行未同步该用例）在本单修复前后同样红灯、与本次改动无关，已由 BUG-20261225-008 登记跟踪，本单不修。
