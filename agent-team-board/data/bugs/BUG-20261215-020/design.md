# 设计 — BUG-20261215-020 swift 项目的关键代码变更没有数据

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-002（经 `atb list` 核验真实存在，状态 in-progress）

归因说明：REQ-20261215-002「ATB 支持 Swift 技术栈优化」把 SwiftPM 项目纳入了看板 V2 流程——用例引用（code-ref-swift）、合回前后关联用例（swift test --filter）、合回后全量验证（swift test / atb-lintest，见 `scripts/lib/batch.mjs` 的按技术栈命令选择）都已按 Swift 项目形态支持。但该需求的规格范围没有覆盖「代码检视报告」（REQ-20261031-001 的 dev-changes.md 生成管线）：生成逻辑仍按 Node 项目形态写死文件分类，Swift 文件的变更落不进任何检视分类。Swift 项目一进入看板流程，检视报告「关键代码变更」块无数据的缺口随即暴露——属该需求支持范围的遗漏面。

## 根因分析

检视报告由 `i_runDevChanges`（`scripts/lib/case-dev-changes.mjs`）生成，三个入口共用：基本信息「代码检视」按钮（`scripts/lib/case-routes.mjs` 的 `/api/testing/case-report`）、开发收口合回时自动生成（`scripts/lib/worktree.mjs` 两处）。文件分类有三处 Node 形态写死，`.swift` 文件三处全部不匹配：

1. **配置分类**（聚合与逐笔两处）：只认 `eslint.config.mjs`、`.gitignore`、`hooks/`、`*.config.(mjs|js|cjs)` 与 REQ-20261213-005 扩展的 JSON/YAML/TOML 后缀——SwiftPM 清单 `Package.swift`、依赖锁 `Package.resolved` 不匹配。
2. **测试分类**：`i_isTestFilePath`（`scripts/lib/test-baseline.mjs`）只认 `scripts/tests/` 前缀，SwiftPM 惯例的 `Tests/` 目录不认。
3. **公开接口分类**：先经 `f_isProduction` 判生产代码（只认 `scripts/`、`hooks/`、`bin/` 与根级 `.mjs/.cjs`），再用 espree 解析 JavaScript 导出面——`Sources/*.swift` 既不算生产代码，也无法用 JS 语法树解析。

三处不匹配的结果一致：`.swift` 与 `Package.swift` 变更落到兜底的「其它代码变更」（`groups.other`），而其它代码变更按 REQ-20261031-001 用户口径不出现在报告正文（只计入概览「开发变更文件」计数）。于是 Swift 项目检视报告的配置 / 测试 / 公开接口三节全部「本轮无」，界面「关键代码变更」块没有数据。

调用链同类使用点核查（四道固定检查步骤四）：

- 覆盖率报告（`scripts/lib/case-coverage.mjs`）：运行机制是 `node --test --experimental-test-coverage` 加 code-ref-js 引用解析，与 Swift 项目的 swift test 运行机制是两套体系，属于「覆盖率对 Swift 项目的支持」这一独立缺口，与本单「检视报告分类」不同源——**不在本单修，建议单独登记**。
- 开发基线（`scripts/lib/test-baseline.mjs` 的 `i_isTestFilePath`）：同样只认 `scripts/tests/`，Swift 测试目录的基线留存会缺——REQ-20261208-004 已把检视报告的基线口径移除，该函数还服务上报拦截等其他场景，**不在本单修，建议单独登记**。
- 上报登记检查（`scripts/lib/case-registration.mjs`）与规格映射：REQ-20261215-002 SPEC-01 已覆盖 Swift 引用识别，无缺口。

## 方案

按「项目根有 `Package.swift` 即 SwiftPM 项目」识别技术栈（与 `f_fullTestCommand` 同一判定，不再引入新的清单字段）。SwiftPM 项目生成检视报告时，把既有三处分类判定补上 Swift 形态；非 SwiftPM 项目的判定路径保持原样，行为不变。

1. **配置分类**：SwiftPM 项目下把 `Package.swift`、`Package.resolved` 纳入配置变更（普通配置口径：净状态 + 行级差异，聚合与逐笔一致）。不做 package.json 式的依赖区块解析——Swift 清单是 Swift 源码，行级差异已能看清依赖增删。
2. **测试分类**：SwiftPM 项目下把 `Tests/` 目录下的 `.swift` 文件认作测试文件。用例级净增减复用既有 Swift 扫描基建（`scripts/lib/case-source.mjs` 的 `i_swiftTestMethods`：注释与字符串掩码后扫 `test` 前缀方法与 `@Test` 属性标注）；无可识别用例变化的文件按行级展示（与 Node 非 JS 测试文件同一处理形态）。
3. **公开接口分类**：SwiftPM 项目下把 `Sources/` 目录下的 `.swift` 文件认作生产代码，公开声明面按 Swift 的 `public` 声明扫描（同一掩码扫描思路，取声明名与声明片段，前后快照对比得出新增 / 删除 / 修改，片段对比口径与 Node 导出面一致）；扫描异常按空声明面处理，不阻塞报告。SwiftPM 项目没有 package.json 入口面，`external` 警示判定自然为否（现有入口集合逻辑不命中即不警示），无需新规则。
4. **报告与界面**：四类文件进入既有 timeline / payload / 落盘报告管线后，`dev-changes.md` 正文、摘要区分类行、详情弹层自动获得数据，界面零改动。

**开源选型（REQ-20260909-015）**：本单不引入新的开源依赖。Swift 语法解析没有可在 Node 服务端运行、且维护中的成熟 npm 库（SwiftSyntax / SwiftParser 属 Swift 生态，tree-sitter-swift 需原生绑定，引入成本远高于轻量结构扫描）；项目已有 `case-source.mjs` 的 Swift 掩码扫描基建（REQ-20261215-002 引入，本单复用其口径），自研扫描是当前成本最低的方案。

## 风险与边界

- **非 SwiftPM 项目行为不变**：`Package.swift` 不存在时三处判定走原路径，既有 Node 形态检视用例（REQ-20261201-002 逐笔检视、REQ-20261213-005 配置分类等）继续作为护栏，全部不应受影响。
- **边界保持（防过度实现）**：`Sources/` 下公开声明面无净变化的文件不进接口分类（只计概览数，与 Node 其它代码变更口径对称）；Swift 文件内容异常按空声明面处理不阻塞生成；两者是修复时必须保持的现状边界。
- **同类缺口另行登记**：覆盖率报告的 Swift 运行支持、`i_isTestFilePath` 对 Swift 测试目录的识别（影响开发基线留存），与本单分类逻辑不同源，建议各开单处理，不在本单扩大范围。
- **报告确定性**：Swift 分类的输出走既有确定性报告管线（无时间戳、重复生成内容一致），不新增非确定性来源；掩码扫描对同一输入结果确定。

## 实施记录（dev-23，2026-12-16）

按方案实施完成，改动两处源码（均在条目工作区）：

1. `scripts/lib/case-source.mjs`：新增 `i_swiftPublicDeclarations(source)`——复用既有 Swift 注释与字符串掩码基建（REQ-20261215-002 的 `f_maskStructure`），扫 `public` 声明（类型与成员逐个计入，class/operator 修饰符形态消歧），返回声明名 → 声明片段映射；带体声明片段取到闭花括号（签名区白名单跳过、以下一个声明关键字为界），无体声明截到行尾；同一名字保第一处（与 JS 导出面同口径）；扫描异常按空声明面处理。
2. `scripts/lib/case-dev-changes.mjs`：`i_runDevChanges` 按「项目根有 `Package.swift`」（lite-fs `existsSync`，与 `f_fullTestCommand` 同一判定）识别 SwiftPM 项目后——
   - 配置分类（聚合与逐笔两处）：`Package.swift`、`Package.resolved` 归配置变更（净状态 + 行级差异）；
   - 测试分类：`f_isTestPath` 增加 `Tests/` 下 `.swift`；用例级净增减按 `i_swiftTestMethods`（聚合「首触前 → 末触后」、逐笔「父版本 → 该笔」），无可识别用例变化但有行级差异的文件仍入分类；
   - 公开接口分类：`f_isProduction` 增加 SwiftPM 项目下 `Sources/` 的 `.swift`；导出面用 `i_swiftPublicDeclarations`；Swift 文件的修改/删除接口不受 package.json 清单入口列举限制（SwiftPM 无清单入口面，public 声明即模块对外接口面，README EXPECT-01 第 3 条要求新增/删除/修改都进明细）；`external` 警示判定沿用现有入口集合逻辑（不命中即否），未新增警示规则。

验证（命令与退出码见 test-report 留痕于收口时生成；此处为开发实测）：

- `npm run lint`：通过（0 错误 0 警告）。
- `node --test scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`：SC-01 通过（三类分类 + 汇总/逐笔/落盘/摘要行四观测面全绿）；**SC-02 红灯**——红灯原因不是实现缺口，而是登记用例夹具缺陷，见下方「交回分析」。
- 护栏 `node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs`：6 例全部通过（非 SwiftPM 项目行为不变得到验证）。

### 交回分析（SC-02 用例夹具缺陷）

SC-02（`testSwiftTestCaseLevelChanges`）的夹具种子只写入了 `Tests/CheckTests/` 两个文件，**没有写入 `Package.swift`**。按已确认规格（README 预期行为：「按项目根有 `Package.swift` 即 SwiftPM 项目」识别；EXPECT-02 前置条件「同 EXPECT-01」即 SwiftPM 项目；EXPECT-03 第 3 条：项目根无 `Package.swift` 维持现有分类完全不变），该夹具环境不是 SwiftPM 项目，`Tests/` 分类不得生效，`payload.tests` 为空是**符合规格的正确行为**——登记断言「汇总测试清单应包含用例文件」在该夹具下永远无法转绿，与 EXPECT-03 第 3 条直接矛盾。夹具补一行 `Package.swift` 种子（如 SC-01 的 `f_PACKAGE_SWIFT_BEFORE`）即可满足自身前置条件。按「不得删改已确认用例」铁律，本单不改用例，交回分析修订夹具；实现已按方案完成并保留在工作区，SC-01 与全部护栏用例已验证通过，夹具修订后两例应直接转绿。

**续跑处置（refine-7，2026-12-16）**：确认为用例夹具缺陷修订（非实现问题、非删改断言换取通过）。已修订 SC-02 夹具补种 `Package.swift`（`f_PACKAGE_SWIFT_BEFORE`，一行种子 + 注释说明前置依据），断言与预期逐字未动；test-cases.md 同步登记修订原因与实测结果。修订后实测：本单两例全部转绿（`node --test scripts/tests/ui/requirements/swift-review-changes-bug-20261215-020.test.mjs`，2 通过 0 失败）；用例文件 ESLint 0 错误 0 警告；护栏 per-commit-req-20261201-002 + config-classify-req-20261213-005 共 6 例全部通过（非 SwiftPM 项目行为不变）。

**复核收口（dev-28，2026-12-16）**：认领后对停放现场做终验，未改任何源码与用例：`npm run lint` 通过（0 错误 0 警告）；本单两例 2/2 通过；护栏 6/6 通过；界面用例稳定性复核——本单用例单跑 5 次全部通过、与两份护栏同族文件并行跑 8/8 通过。实现（dev-23）+ 夹具修订（refine-7）现场按原样收口上报。

**复工终验（dev-r1，2026-12-16）**：人工退回已计划后再次认领，复用原停放工作区（分支 `atb/BUG-20261215-020`，已含 dev 全部提交、无落后），未改任何源码与用例，仅按任务口径在 README 头部补 `- 引入来源：` 行。终验：`npm run lint` 通过（0 错误 0 警告）；本单两例 2/2 通过；护栏（per-commit-req-20261201-002 + config-classify-req-20261213-005）6/6 通过。实现（dev-23）+ 夹具修订（refine-7）现场按原样收口上报。

**冲突解决与终验（dev-main，2026-12-16）**：人工撤单重排后再次认领。上一轮收口把 dev 合入工作区分支时在 `scripts/lib/case-dev-changes.mjs` 留下 2 处未解决冲突——dev 侧 REQ-20261215-005 在分类区新增「产品文档变更」第五分类，与本单 Swift 分类改动落在聚合与逐笔同一区域。按「两边都保留」解决：两处均为 dev 的产品文档分支在前（`f_isProductDoc`，排在既有配置分支之后的原边界不变）、本单 Swift 生产代码分类在后（`f_isProduction(p, isSwiftPM)` 带 SwiftPM 参数的版本，public 声明扫描与 Swift 无清单入口面口径原样保留）。合并其余部分为自动合并且两侧改动行互不重叠（HEAD 独改的 `inManifest = isSwiftSource || …` 行 dev 未动，已核对 dev 版与合并基版）。上报前把被合并滞留挡住的三个测试文件（item-report、per-commit、req-detail）取 dev 最新版本，用例保护检查按「差异来自同步目标分支」通过；遗留合并由系统在上报时收编收尾并同步 dev 最新（aea576947）。在同步前旧档位模型（08479e24c）下验证全绿：`npm run lint` 0 错 0 警、本单 2/2（单跑 3 轮稳定）、护栏 per-commit + config-classify + dev 同族 product-docs 共 10/10、同族并行 12/12。

**交回分析（dev-main，2026-12-16，用例档位随 dev 演进过时）**：同步 dev 最新后复测发现本单两例红灯——导航步骤 `i_lane(f, 'confirming')` 依赖的「待测试」泳道已被 dev 最新移除（REQ-20261215-003 终版 46ac09064，2026-12-16 11:13 合入：已上报未合入条目一律归「开发中」档，`f_laneOf` 对 in-progress 不再分流），筛选 chip 不存在致 30 秒定位超时；该用例登记时（今日 01:35 分析轮）此泳道尚存在，属 dev 演进后用例过时，非实现缺口。按「不得删改已确认用例」交回分析修订用例档位（confirming → developing，`f_review` 一处；SC-01/SC-02 夹具 `status: 'in-progress' + agentCompletedAt` 在新模型下本就归 developing 档，夹具无需改），实现现场随工作区停放保留。同因受影响的还有 REQ-20261215-005 的 product-docs 用例 4 例（无条件 `i_lane(f, 'confirming')`，dev 最新同样失败），另登记 BUG 说明；REQ-20261215-003 自己的 merged-status 用例带 chip 存在性守卫不受影响。

**续跑处置（refine-14，2026-12-16）**：按 dev-main 交回诉求完成用例档位修订——`f_review` 导航 `i_lane(f, 'confirming')` → `i_lane(f, 'developing')`（与同族用例 case-count-consistency / commit-hash-facade 同口径；已核对 dev 最新 `scripts/web/actions/board.mjs`：六档 submitted/accepted/planned/developing/merged/done，confirming chip 已不存在且 REQ-20261215-003 守卫用例断言其计数为 0），文件头注释同步改写为当前事实，夹具与全部断言逐字未动，两例引用块保持领取时已登记原文。修订后实测：本单两例 2/2 通过；文件 ESLint 0 错 0 警；全量 `npm run lint` 通过；护栏 per-commit-req-20261201-002 + config-classify-req-20261213-005 共 6/6 通过。实现现场（dev-23 起）未改动。
