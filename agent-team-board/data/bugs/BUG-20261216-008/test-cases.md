# BUG-20261216-008 用例说明

本单是纯测试修订：REQ-20261215-003 取消「待测试」（confirming）档后，product-docs 回归用例的公共步骤还点着已不存在的档位，四例等待超时。修复只把该步骤的档位键改成 developing，四例随即转绿。

## 用例统计

- **总数**：4 例，全部是 REQ-20261215-005 既有的回归用例（本单修订其公共步骤后转绿）；本单未新增、未删除用例。
- **按预期行为分布**：EXPECT-01 → SC-1～SC-4（对应四个既有用例，修订后全部通过）；EXPECT-02 → SC-5（全仓使用点核查记录，非自动化用例）。
- **涉及文件与方法**（都在 `scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`）：`testProductDocsClassifiedAsProductDocs`（SC-01）、`testProductDocModifyAndDelete`（SC-02）、`testProductDocBoundaries`（SC-03）、`testProductDocsEmptyRowShowsNoChange`（SC-04）；四例共用的私有步骤 `f_review`（修订点，75 行）。
- **入口与装配**：文件属 ui 分区（eslint.config.mjs `uiTest.startup: 'atb serve'`，首页 `/`，testDir 缺省 scripts/tests）；经 lite-board 夹具（`i_openReqBoard`）在内存卷装配真实看板页与真实「代码检视」生成管线，档位点击走 req-selectors.mjs 的 `i_lane`（本单未改该共享 helper）。
- **用例影响**（修订依据：README EXPECT-01 / EXPECT-02）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 根目录文档与 SKILL 文档新增进产品文档变更 | 同上文件 `testProductDocsClassifiedAsProductDocs` | EXPECT-01：选档口径 confirming → developing | 输入不变（种子 in-progress 条目 + 一笔产品文档提交）；只有「切档」这步公共操作失效 | 75 行档位键改 developing（含相邻注释）；种子条目在新口径 f_laneOf 正落 developing 档 | `node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs` |
| SC-02 根目录文档修改与 SKILL 文档删除同进产品文档变更 | 同上文件 `testProductDocModifyAndDelete` | 同上 | 同上 | 同上 | 同上 |
| SC-03 分类边界：既有归属不变且子目录文档不进产品文档 | 同上文件 `testProductDocBoundaries` | 同上 | 同上 | 同上 | 同上 |
| SC-04 无产品文档提交时摘要行显示无变更 | 同上文件 `testProductDocsEmptyRowShowsNoChange` | 同上 | 同上 | 同上 | 同上 |

- **红灯说明**：本单没有可登记的红灯用例——修复是修订既有用例的档位引用，不引入任何新的产品行为；修复前四例的失败形态是 Playwright 30 秒等待超时（TimeoutError），不是断言红灯（ERR_ASSERTION），不满足登记门槛。分析阶段已按 v2「规格影响既有用例时直接修订」的要求完成修订并实测转绿，随回执以 `--no-red-tests` 声明、无 code-ref 引用块，由人工核对。

## 具体用例

### EXPECT-01 用例按新档位口径选档，四例全部转绿

product-docs-req-20261215-005.test.mjs 四例共用的 f_review 步骤把档位键 confirming 改为 developing：用例种子是 in-progress 条目，REQ-20261215-003 新口径下 in-progress 归 developing（开发中）档（scripts/web/actions/board.mjs f_laneOf），与同批修订提交 2318f9b32 的 5 个用例文件口径一致；本单不改产品代码，无业务取舍。

验收条件（可观察）：在含 REQ-20261215-003 的代码上执行 `node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`，4 例全部通过（pass 4 / fail 0，无超时）；npm run lint 0 错误 0 警告；下一轮 dev 全量测试不再出现这 4 例的 not ok。本单工作区已按此验收实测通过。

#### 正常流程

##### SC-1 SC-01 根目录文档与 SKILL 文档新增进产品文档变更（既有用例，修订后通过）

- 对应预期行为：EXPECT-01（修订点在共用步骤 f_review）。
- 前置数据：内存卷种子 package.json；一笔含单号提交新增 README.md、GUIDE_en.md、skills/atb-req/SKILL.md、skills/references/plain-language.md（真实多行文档形状）。
- 真实入口操作：真实看板页切到 developing 档（修订点）→ 打开条目详情 → 点「代码检视」生成报告。
- 明确预期与独立观测：摘要区「产品文档变更」行计数「新增 4 · 修改 0 · 删除 0」；落盘 dev-changes.md「产品文档变更」小节含四条路径与行级差异；详情弹层可看到四条路径；概览「开发变更文件」计数 4。观测面为页面载荷（dev-changes-json 围栏）、内存卷落盘报告与内存 Git 提交树三方交叉。
- 实际文件/方法：`scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs` 的 `testProductDocsClassifiedAsProductDocs`。
- 本轮结果：通过（修订前在 fulltest-2026-12-16T03-22-05-440Z.log 7612 行 TimeoutError 转红，修订后转绿）。

##### SC-2 SC-02 根目录文档修改与 SKILL 文档删除同进产品文档变更（既有用例，修订后通过）

- 对应预期行为：EXPECT-01（修订点在共用步骤 f_review）。
- 前置数据：种子已有 README.md、CHANGELOG.md 与 skills/atb-req/closeout.md（基线提交内）；一笔提交修改 README.md、删除 closeout.md（CHANGELOG 未触达）。
- 真实入口操作：同 SC-1（developing 档 → 详情 → 生成检视报告）。
- 明确预期与独立观测：README.md 净状态「修改文件」、closeout.md「删除文件」，逐笔清单与落盘小节同口径，摘要行「新增 0 · 修改 1 · 删除 1」，未触达文件不进清单；观测面同 SC-1。
- 实际文件/方法：同文件的 `testProductDocModifyAndDelete`。
- 本轮结果：通过（修订前 7630 行 TimeoutError，修订后转绿）。

##### SC-3 SC-03 分类边界：既有归属不变且子目录文档不进产品文档（既有用例，修订后通过）

- 对应预期行为：EXPECT-01（修订点在共用步骤 f_review）。
- 前置数据：一笔提交同时新增根目录 AGENTS.md、skills/atb-dev/SKILL.md、范围外 guides/notes.md、hooks/extra.md，并修改条目 README。
- 真实入口操作：同 SC-1。
- 明确预期与独立观测：产品文档清单只含两份产品文档；guides/notes.md 不进产品文档也不进需求说明文档分类；hooks/extra.md 维持「配置变更」、条目 README 维持「需求说明文档变更」；三行摘要计数各自正确；观测面同 SC-1。
- 实际文件/方法：同文件的 `testProductDocBoundaries`。
- 本轮结果：通过（修订前 7648 行 TimeoutError，修订后转绿）。

##### SC-4 SC-04 无产品文档提交时摘要行显示无变更（既有用例，修订后通过）

- 对应预期行为：EXPECT-01（修订点在共用步骤 f_review）。
- 前置数据：唯一关联提交只新增 config/app-settings.json（不触产品文档）。
- 真实入口操作：同 SC-1。
- 明确预期与独立观测：摘要区「产品文档变更」行显示「无变更」（不显示 OK）；详情弹层左栏「本分类无变更」；观测面同 SC-1。
- 实际文件/方法：同文件的 `testProductDocsEmptyRowShowsNoChange`。
- 本轮结果：通过（修订前 7666 行 TimeoutError，修订后转绿）。

#### 异常流程

修订前四例的失败形态（TimeoutError 等待 `#filterBar [data-filter="confirming"]` 30 秒）即本单的回归输入，已由上表四例的「本轮结果」留痕；修复后无残留异常分支——f_review 只点存在的 developing 档。

### EXPECT-02 除该处外，测试里没有其他会踩空的 confirming 直点

修复只落在漏改的这一处，其余 confirming 出现点保持现状，不因本单扩大改动。全仓核对结论（`grep -rn confirming scripts/`）：其余出现点分两类，均为有意设计、当前不触发失败——① REQ-20261215-003 自己的用例（merged-status-board、merged-status-drawer）与 merge-state-req-20261210-002 用例按「档位存在才点」的条件式写法，用于新旧分栏双态兼容；② retire-batch-settings-req-20261124-004.test.mjs 74 行的条件分支 `status === 'in-progress' ? 'confirming' : 'accepted'`，现有两处调用都传默认 accepted，confirming 分支当前不可达、不影响结果（该行是否顺手统一由人工在核对本单时定夺，本单不改）。

验收条件（可观察）：全仓 grep confirming 的结果与本节列出的两类一致，没有新的无条件 `i_lane(f, 'confirming')`；EXPECT-01 的四例回归保持通过。

#### 正常流程

##### SC-5 全仓 confirming 使用点核查（核查记录）

- 对应预期行为：EXPECT-02。
- 核查方法：在条目工作区（含 REQ-20261215-003）执行 `grep -rn confirming scripts/ --include="*.mjs" --include="*.js"`（排除 node_modules），逐条归类：产品代码（scripts/web/actions/board.mjs 的档位表与 f_laneOf）无 confirming；测试侧仅剩 README 所列两类——条件式双态兼容三处（merged-status-board 50 行、merged-status-drawer 74 行、merge-state 55/62 行，均先 count() 判断档位存在才点）与 retire-batch-settings 74 行不可达分支（225、276 行两处调用均默认 accepted）。
- 明确预期：没有新的无条件 `i_lane(f, 'confirming')`；本单修订后 product-docs 四例（SC-1～SC-4）保持通过。
- 实际文件/方法：核查记录，不对应单一自动化用例（本条验证的是「全仓静态使用点清单不变」这一核查性事实，由 grep 与既有用例回归共同覆盖；为其新写自动化用例会把一次性核对固化成对测试源码的扫描检查，不属于用户可见业务规格，按测试与静态检查分工不落地为业务测试）。
- 豁免专用用例：本条为一次性全仓核查记录，结论已留痕于本块与 README EXPECT-02，无新增产品行为需要长期回归。
- 本轮结果：已核查，结论与 EXPECT-02 一致（2026-12-16，条目工作区）。
