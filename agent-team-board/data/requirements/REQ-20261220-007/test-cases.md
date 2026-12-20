# 测试用例 — REQ-20261220-007 2.0.2 发布检查第 2 次

## 用例统计

### 本单性质与验收方式

本单是看板自动创建的发布检查记录单（创建方标记 release-check，标题「2.0.2 发布检查第 2 次」），不是功能需求：README「发布检查」节列出的写版本号并提交、逐份核对发布文档、处理结论留痕，都是发布执行动作，以人工检查为验收方式——AI 开发按 README 动作清单执行后把处理结论写进本单 test-report.md，人工对照 README「验收标准」逐条核对。看板创建发布检查单、版本稳定性判定与依据 Bug 收集的机制本身，由实现这些机制的来源条目的既有用例覆盖，不在本单重复登记。

- 发布检查动作：自动化用例总数 0 条。发布检查类条目没有可产出红灯用例的本单新行为，分析回执按人工检查口径以无红灯用例声明（`--no-red-tests`）提交，交人工核对后移入计划。

### 追加改动的用例影响（SPEC-01 许可证文件名改为 LICENSE）

2026-12-20 人工指定追加改动（详见 README SPEC-01 与 design.md「追加改动」节）影响了一批既有用例：夹具与断言里的许可证文件名 `LICENSE.md` → `LICENSE`。上一轮开发在工作区直接修改后被「已确认用例保护」拦下合回（REQ-20261125-001 机制：已确认用例的修改须经分析轮正式修订），已交回分析。本节按 atb-refine v2「规格影响先说明，再直接修订用例」登记影响与修订，修订已在工作区完成并复测。

**修订依据**：许可证文件名的既定事实已由人工指定变为无扩展名 `LICENSE`（不做旧名兼容，内容逐字照抄 litenvi-node 的 LICENSE）；该口径承接 BUG-20261219-002（版本发布检查需求应明确只保留一份许可证正文，已核验存在、状态 merged）确立的「只保留一份许可证正文」检查项，扩展名取舍为人工本轮指定。用例预期随之更新，**只改夹具与断言里的文件名字面，未放宽任何断言意图**（放行/收录/排除/拦截的判定逻辑与对照物全部保持）。

**逐例影响与修订**（受影响用例全部修订；命令均在工作区根目录执行）：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261216-001 SC-01 主仓无锁修改新增产品文档放行 | `scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` / `testMainRepoWriteExpansion` | SPEC-01：豁免名单成员 `LICENSE.md` → `LICENSE` | 夹具根文档基线 `LICENSE.md` → `LICENSE`；写目标与放行断言的文件名同步 | 修改（已确认用例正式修订）：文件名字面更新，放行+写入生效断言与边界段（`README.en.md`/`NOTES.md` 照旧拦截）保持原样 | `node --test scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs`（5 例全绿） |
| REQ-20261126-001 SC-NPM-01 单包收录用户文件并排除开发文件 | `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` / `testNpmPackageFiles` | SPEC-01：打包 files 清单成员 `LICENSE.md` → `LICENSE` | 必需文件清单断言 `LICENSE.md` → `LICENSE` | 修改（已确认用例正式修订）：文件名字面更新，收录/排除断言集合的其余成员与排除逻辑保持原样 | `node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`（12 例全绿） |

**同批夹具同步（归属其他条目的既有用例，夹具文件名随 SPEC-01 同步、断言意图不变，已复测通过，不逐条登记）**：`scripts/tests/ui/build/` 下 13 个发布用例文件与 `scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs` 的 `f_DOCS` 夹具清单、`scripts/web/i18n.js` 相关词条用例（13 处中英文词条键值同步）。上一轮合计复测 185 例（守卫 5、发布 12、package 清单 12、合并态文档 4、f_DOCS 夹具族 45、manifest 下游 2、i18n 族 29、hooks/eslint 配置 37、release-diff 27、release-stability 20 等，0 失败）；本轮抽验两个直接修订文件 17 例全绿。全仓 `grep "LICENSE\.md"`（排除 node_modules / .git / agent-team-board/）0 残留。

**红绿情况与登记口径**：两个直接修订的已确认用例修订后为**绿灯**（实现源码已同步改为 `LICENSE`，断言真实通过），不属于「本单新行为的红灯」——修订已确认用例是让既有护栏跟随既定事实，不产生新行为。本轮曾按规格映射先例以 code-ref-js 引用围栏登记这两例并实测 `refine done` 常规核验，被确定性拒绝：「用例为绿灯；分析只登记新行为红灯，护栏用例不登记」（运行未收尾，原 RUN-ID 重试）。据此按核验合同定稿：本单以 `--no-red-tests` 声明无红灯用例（发布检查类条目按人工检查口径），test-cases.md 不保留 code-ref-js 引用围栏（该声明与引用块互斥），修订落点以文件路径与方法名给出（上表），供开发与人工直接定位复跑。README「规格」节相应按无编号形态登记（带编号规格会触发必须引用块的映射核验，与本声明互斥），本节按同一规格文字组织用例说明与 SC 编号。

## 具体用例

### 许可证文件名改为 LICENSE

对应 README「规格」节完整规格文字：仓库根只保留一份许可证正文，文件名为无扩展名的 `LICENSE`（原 `LICENSE.md` 删除，内容为 MIT 正文、版权行 `Copyright (c) 2026 adi chou`，逐字照抄 litenvi-node 的 LICENSE）；产品里所有写死许可证文件名的位置——根文档守卫豁免名单、package.json 打包 files 清单、发布文档流水线与发布检查提示、清单对比的产品文档归类、中英文界面词条、根文档与收口规则文字——一律按 `LICENSE` 单名判定，不做旧名 `LICENSE.md` 的兼容读取或回退。验收时根目录 `git ls-files` 中存在 `LICENSE`、不存在 `LICENSE.md`，全仓（排除 node_modules、.git 与看板目录）检索不到 `LICENSE.md` 残留。

修订落点（两个已确认用例，修订后全绿、断言意图未放宽；因本单按发布检查类口径声明无红灯，不附 code-ref-js 引用围栏，见「用例统计」节说明）：

#### 正常流程

##### SC-01 主仓无锁修改新增产品文档放行（许可证夹具为无扩展名 LICENSE）

- 对应规格：SPEC-01（豁免名单成员更名）；归属原条目 REQ-20261216-001 的已确认用例（其登记规格 SPEC-01/SPEC-02，边界段 SPEC-07）。
- 前置数据：真盘临时世界，根目录基线含 DESIGN.md / LICENSE / README.md / NOTES.md，无任何认领锁。
- 真实入口操作：mock Agent 经宿主 Write / Edit 工具（按 hooks.json 调起守卫副本裁决）依次写 DESIGN.md、LICENSE、README_zh.md（新建）。
- 明确预期：三份产品文档均无锁放行且写入生效；边界段 `README.en.md` 与 `NOTES.md` 照旧拦截且内容不变。
- 修订内容：夹具基线与写目标文件名 `LICENSE.md` → `LICENSE`，断言诊断消息同步；放行判定、写入生效核对与边界段全部保持原样。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` 的 `testMainRepoWriteExpansion`（refine done 实测：常规登记该用例被拒——「为绿灯；分析只登记新行为红灯，护栏用例不登记」，故本单不附引用围栏，按发布检查类口径声明）。

##### SC-02 用户包收录无扩展名 LICENSE

- 对应规格：SPEC-01（打包 files 清单成员更名）；归属原条目 REQ-20261126-001 的已确认用例（其登记规格 SPEC-01/SPEC-04）。
- 前置数据：模拟 npm 快照夹具与真实 `npm pack` 命令面。
- 真实入口操作：经模拟 npm 执行打包，读取包文件清单报告。
- 明确预期：用户包包含 package.json、scripts/atb.mjs、三份宿主插件清单、技能与命令文档、README.md 与 LICENSE；开发文件与看板数据照旧排除。
- 修订内容：必需文件清单断言中的 `LICENSE.md` → `LICENSE`，其余收录/排除成员与逻辑保持原样。
- 实际文件/方法：`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` 的 `testNpmPackageFiles`（同上，按发布检查类口径不附引用围栏）。
