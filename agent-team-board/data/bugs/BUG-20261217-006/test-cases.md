# 测试用例 — BUG-20261217-006 技术栈接入指南去除完整单号与 ut-swift 引用（2 条红灯用例 + 既有守护修订 3 例）

## 用例统计

- **总数**：本单登记红灯用例 2 条（SC-01～SC-02），全部为本单新增的测试文件 `scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs`（bin/commands 分区：经模拟 npm pack 的只读发布快照驱动，读交付原文断言）；无占位用例、无跳过。修复完成前 2 例全红（2026-12-17 实测，ERR_ASSERTION 断言红灯），开发完成后应全部转绿。
- **预期行为与数量**：

| 预期行为 | 用例 | 数量 | 文件/方法 |
| --- | --- | --- | --- |
| EXPECT-01 指南全文不含完整条目单号，接入知识保留 | SC-01 | 1 | 同上文件 / `testStackSupportDocHasNoCompleteItemIds` |
| EXPECT-02 指南全文不含未随插件分发的 ut-swift 技能字样，教训内容保留 | SC-02 | 1 | 同上文件 / `testStackSupportDocDropsUnpublishedSkillName` |

- **既有守护修订（非新增登记，不占红灯数）**：`scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs` 的 SC-06/SC-07/SC-08 原本断言指南正文必须出现完整单号，与本单规格（EXPECT-01）冲突，已在分析轮修订为断言教训与跟踪指向的内容本身保留；方法名未改，REQ-20261216-002 条目 test-cases.md 的登记引用仍逐字可解析。修订明细见下方「用例影响」。
- **护栏用例（不登记、不计红灯）**：指南其余内容（三层模型、接入清单、覆盖率、差距、场景表、流程约束、发布差异表）不受影响的守护——本单不新增护栏用例（护栏用例按分析流程不登记进条目用例），守护途径是既有 `stack-support-doc-req-20261216-002.test.mjs` 12 例（修订后 11 例绿）加收口 diff 评审（改动仅限单号与 ut-swift 相关措辞）。
- **四道固定检查**：
  - 步骤一（影响通道）：已执行，见「场景登记」——受影响对象是「指南正文里的单号与技能名」，逐通道核对：① npm 发布包内容（所有装插件的使用者，SC-01/SC-02 以打包产物为观测面）；② 仓库检出（Agent 与人读 dev 源码，与包内同一份正文，改写一处同时生效）；③ 根 AGENTS.md 入口链接与 agent-team-board/data/ 条目文档（不入包，不受单号约束，UC-03 交代）。全量扫描确认打包 skills 集合中完整单号仅 stack-support.md 一个文件命中、ut-swift 仅此 1 处命中，无其他通道。
  - 步骤二（按控件列用例清单）：不适用——本单不新增、不改动任何可点击控件；交付物是文档措辞与守护用例，用例核对的是交付原文与打包产物的事实。
  - 步骤三（测试数据用真实形状）：适用并已落实——用例不仿造文本片段，直接以模拟 npm pack 的真实打包产物逐文件解码检查（package.json files 清单实际收集全部分发文件）；单号检索沿用打包门禁的同一正则口径（完整编号、词边界、大小写敏感），不放松也不加严。
  - 步骤四（Bug 调用链）：适用——完整链路与守护通道反查见 design.md 根因分析；受影响守护用例已逐例列于「用例影响」并全部处置，无「只改已看到的那个文件」遗漏。
- **入口证据**：两例均经模拟 npm pack 生成只读发布快照（`scripts/tests/lib/npm-atb-snapshot.mjs` 经 lite-child_process 真实执行打包逻辑，bin 分区交付类入口）；helper 链为 `test → f_pack（本文件）→ i_packAtbSnapshot（tests/lib）→ spawnSync('npm','pack') → 快照解码`，入口证据沿真实调用链可静态确认；文件内容取自快照解码原文，不以断言对象自身回显为准。
- **静态检查接线**：项目经 `eslint.config.mjs` 接入 atb-eslint-plugin 公共工厂（全域受管、测试 scripts/tests、规则按模板启用、`requireItemNumberInTest` 要求用例紧邻注释带条目编号）；本单两份测试文件均按 `/** 场景：… 输入：… 预期：… 单号：BUG-20261217-006 */` 格式书写并带具名回调。测试文件命名沿用根 AGENTS.md 技术栈对照表的既有口径 `.test.mjs`（领取提示的 TypeScript 生成约定源自清单 typescript 依赖标注；本项目红灯核验链路按 `node --test` 直跑 .mjs，.ts 用例运行分支未接入本仓，故沿项目 418 个既有用例的 .mjs 形态，此取舍已在 design.md 说明）。
- **运行命令**（工作区根执行）：

```bash
# 本单登记红灯用例（登记时 2 例全红；修复后应全绿）
node --test scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs
# 既有打包门禁（登记时因本单目标文件红灯；修复后必须转绿）
node --test --test-name-pattern 'SC-PACK-01' scripts/tests/config/package.test.mjs
node --test --test-name-pattern 'SC-03' scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs
# 受影响既有守护（SC-06/07/08 已修订；除 SC-10 工作区根文档现象外应保持绿）
node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs
# lint
npm run lint
```

### 用例影响（受影响既有用例反查与处置）

改动面（开发轮将修改的内容）是 `skills/references/stack-support.md` 的单号与技能名措辞（纯文档内容变更，无代码接口变化）。按「谁直接断言这份文件 / 谁引用其中的单号与 ut-swift」反查全部测试与分发内容：`grep -rln "stack-support" scripts/ commands/ skills/ hooks/ bin/`（2026-12-17 在本单工作区执行）——源码与测试侧仅命中守护文件 `stack-support-doc-req-20261216-002.test.mjs` 一个；打包门禁两文件按目录全量扫描不点名本文件但覆盖它。逐项处置：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单（BUG-20261212-009） | scripts/tests/config/package.test.mjs / `test_打包skills文档全文无单号且扫描覆盖发布清单` | 无规格变化——本单修复目标就是让它转绿 | 命中面为 stack-support.md 12 行；断言与扫描面本身不变 | 保留不动（本单检测者与验收口径）：登记时实测红（ERR_ASSERTION，命中 12 行），修复后应绿 | `node --test --test-name-pattern 'SC-PACK-01' scripts/tests/config/package.test.mjs`（not ok，命中 12 行） |
| SC-03 发布包不含 ut-swift 引用（BUG-20261215-016） | scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs / `testPublishedPackageHasNoUtSwiftReference` | 无规格变化——同上 | 命中文件为 stack-support.md 第 155 行；断言与扫描面不变 | 保留不动（检测者与验收口径）：登记时实测红（true !== false），修复后应绿 | `node --test --test-name-pattern 'SC-03' scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`（not ok） |
| SC-06 指南以 TS 说明测试目录与运行器的区别（REQ-20261216-002） | scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs / `testStackSupportExplainsTsDirectoryVsRunner` | 规格变化：指南随包分发不得出现完整单号（EXPECT-01），原「引用 REQ-20261216-009」断言与之冲突 | 预期 4 原断言 `/REQ-20261216-009/` 要求正文出现单号；修复后必红 | 已修订（分析轮）：改为断言「TypeScript 执行链路」跟踪指向保留 + 仓库侧该条目 README 存在；方法名不变、原条目登记引用仍可解析；修订后实测绿 | `node --test scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs`（SC-06 ok） |
| SC-07 指南提供 Swift 测试场景清单（REQ-20261216-002） | 同上文件 / `testStackSupportHasSwiftScenarioChecklist` | 规格变化：同上 | 预期 2 原断言 `/REQ-20261216-012/` 要求正文出现单号 | 已修订（分析轮）：改为断言「Swift 全链路」跟踪指向保留 + 仓库侧该条目 README 存在；方法名不变；修订后实测绿 | 同上（SC-07 ok） |
| SC-08 指南沉淀 Swift 接入教训（REQ-20261216-002） | 同上文件 / `testStackSupportRecordsSwiftLessons` | 规格变化：教训不再以单号标注（EXPECT-01/02），原「教训句 200 字内出现 BUG- 单号」断言与之冲突 | 三条断言均要求教训句附近出现完整单号；修复后必红 | 已修订（分析轮）：改为断言三条教训标题（先用真实工具链核对命令语义 / 清单解析别用宽正则 / 技能里别引用没随插件分发的技能）保留；方法名不变；修订后实测绿 | 同上（SC-08 ok） |
| SC-01～SC-05、SC-09、SC-11、SC-12（REQ-20261216-002） | 同上文件各方法 | 无 | 断言不涉及单号与 ut-swift（SC-11 的 stack-remediation.md 文件名不含单号段，保留） | 保留不动：修订后实测全部绿 | 同上（7 例 ok） |
| SC-10 AGENTS.md 对照表有指南入口链接（REQ-20261216-002） | 同上文件 / `testAgentsTechTableLinksStackSupport` | 无 | 工作区检出的根 AGENTS.md 未带指南链接（根第一层文档不随收口提交，主仓工作副本已有人工补写的链接），工作区实测红——与本单改动无关的既有现象 | 保留不动：本单不处理根文档；验收按主仓工作副本口径（主仓实测该断言可通过），开发与评审不因本单改动其结果 | 同上（工作区 not ok；主仓工作副本绿——2026-12-17 核对 AGENTS.md 第 21 行链接在主仓在、工作区无） |
| skill-reorg（REQ-20261211-010）技能目录守护 | scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs | 无 | 只断言技能目录结构与 tech 文件存在，不读 stack-support.md | 保留不动（反查无交集）；登记时实测 12 例全绿 | `node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`（12 pass） |
| litenvi 提示词路径（REQ-20261031-001） | scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs | 无 | 断言任务提示词给出 tech/swift.md 路径文字，与 stack-support.md 内容无关 | 保留不动（反查无交集，未执行——grep 证明不引用本文件，且为 ui 分区浏览器用例，与本单改动面无交集） | 反查依据：`grep -rln "stack-support" scripts/tests/` 仅命中守护文件 |

### 红灯与执行事实（2026-12-17 分析轮，工作区分支 atb/BUG-20261217-006）

- 本单两例红灯实测（`node --test scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs`，2 fail / 0 pass，均为 ERR_ASSERTION 断言红灯、非装配失败）：
  - SC-01：`指南全文不应出现完整条目单号（随包分发，与打包门禁同口径），命中 12 行`（逐行列出第 9、67、101、133、137、153、154、155、166、190、191、192 行命中）；
  - SC-02：`指南全文不应出现未随插件分发的 ut-swift 技能字样`（doesNotMatch /ut-swift/i 命中教训三正文）。
- 既有打包门禁实测红：SC-PACK-01（命中 1 个文件 12 行，与本单 SC-01 同口径互证）、swift-tech-refs SC-03（`发布包文件 skills/references/stack-support.md 不应包含 ut-swift 引用` true !== false）。
- 受影响守护修订后实测绿：`stack-support-doc-req-20261216-002.test.mjs` 12 例中 11 例 ok（SC-06/SC-07/SC-08 修订后转绿；SC-10 的红灯为工作区根文档未同步的既有现象，见影响表）；skill-reorg 12 例全绿。
- lint：`npx eslint --max-warnings 0 <两份测试文件>` 分别退出码 0（0 错误 0 警告）。全仓 `npm run lint` 未在本轮执行（开发轮 pretest 会跑），本轮改动仅两份测试文件，无其他源码改动。

### 未覆盖范围

- UC-01 指南其余内容保持不变（结论：不做——护栏要求，护栏用例按流程不登记；由既有 `stack-support-doc-req-20261216-002.test.mjs` 守护（修订后 11 例绿）与收口 diff 评审承担：改动仅限单号与 ut-swift 相关措辞，三层模型、接入清单、覆盖率、差距、场景表、流程约束、发布差异表不得动）。
- UC-02 改写后整节行文通顺（结论：部分由用例承载——维护规则句、三条教训标题、教训句、跟踪指向四个可判定边界由 SC-01/SC-02 与修订后守护断言；整体行文是否通顺机器不可全判，由人工评审兜底，见 README EXPECT-01/02 验收条件）。
- UC-03 不入包内容的单号约束（结论：不处理——测试文件、根 AGENTS.md 与 agent-team-board/data/ 条目文档不进发布包，单号在其中是正常记载；本条目 README/design 对单号的提及是缺陷描述本身）。
- UC-04 npm 安装后的端到端人工核验（结论：不做——本单两例与两道门禁都以模拟 npm pack 的真实打包产物为观测面，与使用者拿到的安装内容同源；装包后的人工复核由验收者按需执行）。

## 场景登记

影响通道核对（步骤一）：受影响对象是「指南正文里的完整单号与 ut-swift 名字」，它经两条通道到达使用者——npm 发布包把随包文件带进每个使用者的安装目录（SC-01/SC-02 以打包产物为观测面），仓库检出与包内是同一份正文（改写一处同时生效）；根 AGENTS.md 链接与条目文档是第三条可见路径但不入包（UC-03 交代）。共用存储核对：stack-support.md 同时被阅读路径、打包清单收集、既有守护用例（内容断言）三方读写，改写措辞对后两者的预期已在规格边界与守护修订中写明。逐场景登记如下：

- SCEN-01 使用者安装插件后阅读指南：正文不再出现完整条目单号，来源与跟踪改为不带单号的说法（对应：EXPECT-01 SC-01）。
- SCEN-02 去单号不吞内容：维护规则句（每接入一门语言须同步更新）与三条教训标题保留，指南的接入知识不丢（对应：EXPECT-01 SC-01）。
- SCEN-03 使用者阅读「技能引用未分发」教训：正文不再出现 ut-swift 名字，教训内容（只引用随插件分发的内容）保留（对应：EXPECT-02 SC-02）。
- SCEN-04 修复后打包门禁恢复绿：SC-PACK-01 与 swift-tech-refs SC-03 对全部打包文件扫描零命中（处置：UC-01——门禁用例保留不动，修复后实测转绿为验收条件）。
- SCEN-05 修复不误伤既有守护：stack-support-doc 守护其余用例保持绿，SC-06/07/08 修订后与门禁口径一致（处置：UC-01）。

## 具体用例

### EXPECT-01 指南全文不含完整条目单号，接入知识保留：【对象】随 npm 包分发的 skills/references/stack-support.md 全文。【操作】把正文中全部完整单号（REQ-20261216-002、REQ-20261216-009、REQ-20261216-012、BUG-20261215-015、BUG-20261215-016、BUG-20261215-017、BUG-20260912-001）改为不带单号的说法——来源与跟踪指向用「随技术栈接入条目复核」「由后续条目跟踪」等表述，经验教训不再以单号标注。【预期结果】全文逐行检索不含完整条目单号（REQ-/BUG- + 8 位日期 + 3 位序号，与打包门禁同一口径）；「每接入一门语言须同步更新」的维护规则表述保留。【边界】不锁行号，以全文检索为准；测试文件、根 AGENTS.md 等不入包文档与 agent-team-board/data/ 条目文档不受此约束。

正常流程：修复后指南作为分发文档只携带不带单号的来源与跟踪说法，看板内部编号不进使用者的安装目录。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs",
  "method": "testStackSupportDocHasNoCompleteItemIds"
}
```

#### 正常流程

##### SC-01 指南全文逐行检索不含完整条目单号，维护规则保留

- 对应预期：EXPECT-01。
- 前置数据：工作区真实仓库经模拟 npm pack 生成的发布快照，无需播种。
- 真实入口操作：经 lite-child_process 真实执行打包逻辑生成只读发布快照（bin 分区交付类入口），解码包内 skills/references/stack-support.md 交付原文，逐行按门禁同口径正则检索。
- 预期：打包成功且包内指南存在；全文不含完整条目单号（登记时红灯：12 行命中，断言首先失败）；「每接入一门语言须同步更新」维护规则表述保留。
- 独立观测：文件内容取自打包产物解码原文（与使用者安装所得同源），不以仓库文件自述或接口返回为准。

### EXPECT-02 指南全文不含未随插件分发的 ut-swift 技能字样，教训内容保留：【对象】随 npm 包分发的 skills/references/stack-support.md 全文。【操作】转述「技能引用未分发」教训时删去 ut-swift 名字，改用「未随插件分发的个人技能」等不带名字的说法。【预期结果】全文大小写不敏感检索不含 ut-swift；「技能与文档只引用随插件分发的内容」的教训句保留。【边界】教训的事实内容（先用真实工具链核对命令语义、清单解析别用宽正则、只引用随插件分发内容）必须保留；改写后的具体措辞由开发定。

正常流程：指南转述教训时不再把那个不随插件分发的技能名带回分发内容，但教训本身完整保留。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs",
  "method": "testStackSupportDocDropsUnpublishedSkillName"
}
```

#### 正常流程

##### SC-02 指南全文不含 ut-swift 字样，技能分发教训句保留

- 对应预期：EXPECT-02。
- 前置数据：同 SC-01（模拟 npm pack 的发布快照）。
- 真实入口操作：解码包内指南交付原文，大小写不敏感检索 ut-swift。
- 预期：全文不含 ut-swift 字样（登记时红灯：教训三正文命中，断言首先失败）；「技能与文档只引用随插件分发的内容」教训句保留。
- 独立观测：同 SC-01，以打包产物解码原文为观测面。
