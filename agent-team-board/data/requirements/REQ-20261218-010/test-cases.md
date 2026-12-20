# 测试用例 — REQ-20261218-010 技术栈单文件接入：更新接入指南、技能文档与随包分发清单

> 分析第 2 轮（litenvi v2，静态路由口径）：登记本单新行为的红灯用例；护栏用例不新登记。本单是文档与分发守护条目——接入指南重写（SPEC-01 / SPEC-05）登记红灯 2 例；分发自检与技能文档核对（SPEC-03 / SPEC-04 / SPEC-06）随上游 REQ-20261218-002 / 005 / 011 合回已转绿，作护栏沿用领取时登记（不再要求红灯），核对口径改为从实际栈目录推导。四例用例在第 1 轮登记时全部红灯（当时栈目录未合入、指南为旧结构）；本轮按静态路由口径修订断言面，处置逐条见下表。

## 用例统计

- 用例文件：`scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs`（bin/commands 分区）
- 分区依据：沿 `stack-support-doc-req-20261216-002` 先例——references 文档不在 config 分区登记范围（约定守护名只登记 `skills/<name>/SKILL.md`）；经模拟 npm pack 生成的真实分发包读取交付原文断言，构成 bin 入口证据（helper 链：`f_pack` → `i_resetHookWorld` / `liteProcess.t_mock` → `i_packAtbSnapshot` → lite npm pack）
- 本轮红灯用例：**2 例**（SC-02 指南结构、SC-03 必读规则——静态路由基线实测真实断言红灯 ERR_ASSERTION，lint 通过 0 错 0 警；引用块本轮按静态路由口径重新登记，要求红灯核验）
- 护栏用例：**2 例**（SC-01 分发自检、SC-04 技能文档核对）——第 1 轮登记时红灯（栈目录未合入）；上游合回后转绿，作护栏沿用领取时登记逐字保留（不再要求红灯）
- 关联用例命令：`node --test scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs`
- lint 命令：`npx eslint scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs`
- 当前红绿结果（静态路由基线，第 2 轮实测）：**2 红 2 绿**——SC-02 / SC-03 红（指南仍为旧结构），SC-01 / SC-04 绿（栈目录已合入、包内齐全）
- 待确认标注：语言 → 技术栈文档映射按现状断言（node.md 覆盖 Node 运行时的 js / ts，swift.md 覆盖 swift，映射常量 `f_LANGUAGE_DOC` 登记在用例内）；后续条目若另定映射（如 js.md / ts.md），按实际源码复核并回写本文件与映射常量。指南目标栈文件 roster（package-info / code-parser / lintest-info / release-info）按系列目标结构断言「指南提及文件类型名」，不断言文件已合入——已合入与否由 SC-01 按实际目录推导守护。

### 本单守护用例修订处置表（第 1 轮登记 → 第 2 轮静态路由口径）

| 用例 | 方法 | 修订内容 | 处置依据 |
| ---- | ---- | ---- | ---- |
| SC-01 分发自检（SPEC-04 / SPEC-06） | `testStackSupportFilesShipped` | 期望清单不再按第 1 轮人工作答的固定四文件基线硬编码（js/ts ×4、swift ×3），改为递归读取实际栈目录推导「全部实际文件 + 技术栈文档」逐项断言在包内，并补语言目录存在性断言 | 静态路由后实际目录 + lang-router 静态导入就是那张表：003 / 004 / 007 合回登记后自动纳入守护；固定未来基线在当前基线必假红（package-info 等尚未合回），属旧口径写死的期望，分析轮有权修订 |
| SC-02 指南结构（SPEC-01 / SPEC-02） | `testGuideDescribesStackDirStructure` | 新增静态路由口径断言：一行静态导入、一个 case、f_STACK_ROUTE_LANGUAGES 追加、i_ 前缀、裸名；语言目录与四类栈文件类型名断言保留 | 指南重写规格本身不变，断言面随静态路由口径扩充（原口径无这些提法）；登记红灯仍真实红 |
| SC-03 必读规则（SPEC-05） | `testGuideMandatoryRules` | 「加载校验」改为「启动门禁 + 静态核对」；契约测试补「不直接引用生产 i_ 导出、经路由返回的栈对象 / 命令行 / 接口入口断言」与「未识别处理」断言；接口版本号、可选 / 必选方法、不支持明示保留 | REQ-20261218-011 已合回：动态加载器与登记表删除，启动门禁在命令入口按路由表静态核对必选方法；契约测试口径按静态路由口径改写 |
| SC-04 技能文档核对（SPEC-03） | `testTechGuidesCoverRegisteredLanguages` | 语言清单不再按旧 f_STACK_FILES 键过滤，改为实际目录的语言目录推导（statSync isDirectory）；补语言 → 文档映射登记检查（新语言目录缺映射即失败） | 同 SC-01：清单从实际目录推导；语言目录即已登记语言，映射缺失是新语言接入漏环节，应失败 |

### 影响说明（既有用例）

- **`scripts/tests/bin/commands/stack-support-doc-req-20261216-002.test.mjs`（受影响，需开发注意）**：SPEC-01 重写指南时，该文件断言的既有内容必须保留——标题与「每接入一门语言须同步更新」维护句（SC-01）、三层接入模型各句式（SC-02）、第③层接入清单各环节名与关键文件名（SC-03：识别与路由 / 用例引用与核验 / 登记与全量、六处围栏正则文件、case-source.mjs LANG_EXTS、栈目录 lintest-info.mjs 样板、不受保护）、覆盖率与 TS / Java / Swift 差距各节（SC-04 ～ SC-07）、教训三条（SC-08）、流程约束（SC-09）、AGENTS.md 链接（SC-10）、发布一节（SC-11）、≥15 条真实源码路径引用与符号核对（SC-12）。SPEC-01 说「按模块逐处修改清单改为历史参考」，落法是**保留原文、降级为「历史参考」章节**，正文先写新结构；全部旧断言文本继续可检索即不破坏该守护。静态路由口径补充两点：① SC-12 会提取指南里的 scripts/ / skills/ 路径并逐一核对存在——新结构正文只引用真实存在的路径（scripts/lib/stack-support/、lang-router.mjs、scripts/atb.mjs 等），未合入的栈文件（package-info 等）只写文件类型名、不写完整路径，防止该守护对未合回上游误报；② 现行指南已含 005 / 009 的更新（ts-cases 装配、栈目录 lintest-info.mjs 样板、Python 运行器下线），重写时按现行版本保留这些句式。
- **`scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs`（受影响，需开发注意）**：指南随包分发，重写后全文仍不得出现完整条目单号与 ut-swift 字样，且「每接入一门语言须同步更新」「技能与文档只引用随插件分发的内容」两句必须保留——新结构内容描述本单与上游条目进展时不写完整单号（写「已合入 / 待合回的接入条目」这类不带单号的说法）。
- **`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`（不受影响，核查依据）**：栈目录新文件落在既有 `scripts/lib` 通配内、技术栈文档落在 `skills` 通配内，该用例只做成员断言不做全等断言，清单扩充不影响。
- **`scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`（不受影响，核查依据）**：本单不改两份 swift.md 的正文。
- **REQ-20261218-011 修订过的用例（不涉及，核查依据）**：002 的 lang-router 用例与 005 的 lintest-info 用例已按静态路由口径修订 / 处置（见该条目 test-cases.md 处置表），本单不触碰；本单用例全部经目录清单、包快照与指南正文断言，不直接引用生产 i_ 导出。

## 场景登记

- SCEN-01 按指南新增一门语言后打包：栈目录全部实际文件与技术栈文档必须全部进分发包，缺任何一个打包后自检失败。（对应：SPEC-04 SC-01）
- SCEN-02 接入新语言时漏掉栈文件契约环节（接口版本号 / 启动门禁静态核对 / 契约测试 / 可选必选 / 不支持明示）：指南必读规则可检索，照指南接入不会漏。（对应：SPEC-05 SC-03）
- SCEN-03 新增语言后技能文档或映射缺席：栈语言清单与 refine / dev 两份技术栈文档及 SKILL.md 路由行互相核对，缺文档或缺映射即失败。（对应：SPEC-03 SC-04）
- SCEN-04 重写指南时丢弃旧结构内容：旧「按模块逐处修改」清单降级为历史参考保留，既有守护断言的文本继续可检索。（对应：SPEC-01 SC-02）

## 具体用例

### SPEC-01

重写接入指南：`skills/references/stack-support.md` 按静态路由新结构组织——先讲“新增一门语言或一个栈文件类型要新增哪些文件、每个文件必须提供什么”：①语言目录下的栈契约文件（全部模块导出统一 i_ 前缀、文件私有实现 f_、导出接口版本号常量 version）；②在 `lang-router.mjs` 为该语言或文件类型加一行静态导入，并在 i_stackOf 的 switch 加一个 case（栈对象按文件类型分组、方法名保持裸名）；③新语言还要在 `scripts/atb.mjs` 的启动门禁语言清单（f_STACK_ROUTE_LANGUAGES）追加；④新栈文件类型在同一机制下登记必选方法表（lintest-info 现行 testOne / testFile / testAll / lintestAll / lintestAllWithCoverage / parseResults 六个必选方法，lint 为可选方法）；不得出现运行时目录扫描、动态 require / import() 或语言登记表。再讲三层接入（只走 V1 / 能在看板跑测试 / 完整 V2）各自需要哪些文件。原来的“按模块逐处修改”清单降级为历史参考保留，不删除。

##### SC-02 指南按静态路由结构先讲要新增哪些文件

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs",
  "method": "testGuideDescribesStackDirStructure"
}
```

- 对应规格：SPEC-01（新结构组织 + 新增方式 + 历史参考保留）。
- 输入：`skills/references/stack-support.md` 全文（仓库工作区原文，经 liteFs 门面读取）。
- 预期：点名 `scripts/lib/stack-support/` 与 `lang-router.mjs`；写明 js / ts / swift 三个语言目录与四类栈文件类型名（package-info.mjs、code-parser.mjs、lintest-info.mjs、release-info.mjs，类型名可检索、不断言已合入）；写明新增方式——加栈目录文件 + 路由加一行静态导入并在 i_stackOf 的 switch 加一个 case + 新语言在 scripts/atb.mjs 的 f_STACK_ROUTE_LANGUAGES 追加 + 契约导出统一 i_ 前缀、栈对象方法名保持裸名；正文以「新增哪些文件」开篇组织；旧「按模块逐处修改」清单保留为历史参考。
- 登记红灯原因（静态路由基线实测 ERR_ASSERTION）：现指南为旧结构，全文没有 lang-router.mjs、静态导入 / case 新增方式、i_ 前缀 / 裸名等提法。

### SPEC-02

根 AGENTS.md 说法核对：技术栈对照表前的说明与事实一致——现行文案已写明“只改这张表”只对 V1 成立、要让看板真实执行该语言的测试或走完整 V2 闭环须按技术栈接入指南改源码，本单复核确认不再改写；发现偏差时修订说法并同步其守护断言。根文档无需认领锁，随发布文档流程处理。

##### SC-05 三层边界说法随指南重写保留（复用 SC-02 用例）

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs",
  "method": "testGuideDescribesStackDirStructure"
}
```

- 对应规格：SPEC-02（根 AGENTS.md 说法与三层边界一致）。
- 输入：`skills/references/stack-support.md` 全文（同 SPEC-01 SC-02 用例）+ 仓库根 AGENTS.md（既有守护 `stack-support-doc-req-20261216-002` SC-10 核对对照表段落链接指南）。
- 预期：指南正文说明「只改对照表」只对 V1 成立、走看板测试或完整 V2 需按指南新增栈目录——根 AGENTS.md 的现行文案（已含 V1 边界说明）与指南保持一致。
- 登记红灯原因：同 SPEC-01 SC-02（现指南为旧结构，三层边界的新口径表述缺席）。
- 豁免说明：根 `AGENTS.md` 是根第一层发布文档，按仓库规则不随收口提交、走发布文档流程审核；其说法的实质行为（三层边界、V1/V2 判定）由指南内容守护用例（SC-02）覆盖，措辞审核由发布文档流程承担。

### SPEC-03

技能文档路由核对：栈目录语言清单（js / ts / swift）与 `skills/atb-refine/tech/`、`skills/atb-dev/tech/` 两边的技术栈文档及两边 SKILL.md 的路由行互相核对，缺的补上。现行映射：node.md 覆盖 Node 运行时的 js 与 ts，swift.md 覆盖 swift，两边路由行均已提到，本单守护该一致性（待确认：后续条目若把语言→文档映射另定，按实际源码复核回写本单用例与文档）。

##### SC-04 栈语言清单与两份技术栈技能文档互相核对

```code-ref-js
{"path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs", "method": "testTechGuidesCoverRegisteredLanguages"}
```

- 对应规格：SPEC-03（语言清单 ↔ 两边技术栈文档 ↔ SKILL.md 路由行互相核对）。
- 输入：仓库工作区栈目录的语言目录清单（从实际目录推导）、两份 tech 技能目录、refine / dev SKILL.md 路由行。
- 预期：栈目录存在且含至少一个语言目录；每种已登记语言在映射登记里都有对应技术栈文档且文档真实存在（node.md 覆盖 js / ts、swift.md 覆盖 swift；新增语言目录缺映射即失败）；两边 SKILL.md 路由行都提到这些文档。
- 处置说明：第 1 轮登记时红灯（栈目录未合入，readdir 失败）；上游 002 / 005 / 011 合回后转绿，作护栏沿用领取时登记（引用块逐字保留、不再要求红灯）；本轮修订为语言目录从实际目录推导 + 映射登记检查。

### SPEC-04

分发清单：`scripts/lib/stack-support/` 下全部实际文件（lang-router.mjs 与各语言目录契约文件）与 `skills/` 下的技术栈文档都在 `package.json` 的 `files` 清单内。静态路由后核对清单从实际栈目录推导，不按固定未来基线断言——上游新栈文件（REQ-20261218-003 package-info 已实现待合回；REQ-20261218-004 code-parser、REQ-20261218-007 release-info 交回分析）合回登记进路由后自动纳入守护范围。

##### SC-01 分发包包含栈目录全部实际文件与技术栈文档

```code-ref-js
{"path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs", "method": "testStackSupportFilesShipped"}
```

- 对应规格：SPEC-04（全部实际文件 + 技术栈文档都在 files 清单内）。
- 输入：真实发布清单；模拟 npm pack；栈目录实际文件清单递归推导。
- 预期：包内存在栈目录下每个实际文件（含 lang-router.mjs 与各语言目录契约文件）与四份技术栈文档（refine / dev 两边 node.md、swift.md）——缺任何一个即失败。
- 处置说明：第 1 轮登记时按固定四文件基线断言、红灯（栈目录未合入，全部基线文件缺失）；静态路由后改为实际目录推导并已随上游合回转绿，作护栏沿用领取时登记（引用块逐字保留、不再要求红灯）——固定未来基线在当前基线必假红，修订依据见处置表。

### SPEC-05

指南里的必读规则：①接口版本号（栈文件导出接口版本号常量 version，启动门禁核对为 1）；②启动门禁静态核对（命令入口按静态路由表逐语言核对 version 与必选方法，不合规即命令中止；静态路由下坏目录不可注入，改坏契约文件 `npm run lint` 或任一命令入口立即失败）；③契约测试（栈文件契约方法要有用例，经路由返回的栈对象、命令行或接口入口断言，测试不直接引用生产 i_ 导出）；④可选与必选方法的区别（lintest-info 六个必选方法，lint 为可选方法——swift 栈文件无 lint 不报错）；⑤“不支持要明示”（未登记语言返回空，调用方按未识别处理、不抛错，不得静默当作识别成功）。

##### SC-03 指南写明栈文件契约必读规则

```code-ref-js
{
  "path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs",
  "method": "testGuideMandatoryRules"
}
```

- 对应规格：SPEC-05（五条必读规则各自可检索）。
- 输入：`skills/references/stack-support.md` 全文。
- 预期：五条必读规则各自可检索——接口版本号；启动门禁 + 静态核对；契约测试 + 不直接引用生产 i_ 导出；可选方法与必选方法的区别；「不支持要明示」+ 未识别处理。
- 登记红灯原因（静态路由基线实测 ERR_ASSERTION）：现指南全文均无这些提法（原「加载校验」口径已随动态加载取消，断言面改为启动门禁静态核对）。

### SPEC-06

分发自检：守护用例经模拟 npm 打包的真实分发包读取栈目录全部实际文件与技术栈文档，缺任何一个即失败；栈目录缺失、目录为空或清单漏收同样失败。静态路由下「必选方法缺失」不可从测试注入（契约文件在真实仓库内、静态导入不可替换），由启动门禁静态核对与开发改动现场即时暴露，不在本单虚构红灯。

##### SC-06 分发自检守护（复用 SC-01 用例）

```code-ref-js
{"path": "scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs", "method": "testStackSupportFilesShipped"}
```

- 对应规格：SPEC-06（分发自检本体：缺任何一个即失败）。
- 输入：真实发布清单；模拟 npm pack；栈目录实际文件清单递归推导。
- 预期：同 SPEC-04 SC-01——守护用例即分发自检本体；栈目录缺失、目录为空、清单漏收或文件漏出包都会失败。
- 处置说明：引用沿用领取时登记（逐字保留、不再要求红灯）；「必选方法缺失」的失败路径不可注入，见未覆盖范围 UC-02。

## 未覆盖范围

- UC-01 只走 V1（第①层）的接入路径实际行为：属既有能力而非本单新增行为；本单只守护文档与分发。上游 003 / 004 / 007 按静态路由口径完善并合回后，SC-01 的「实际目录推导」自动覆盖其栈文件分发，无需改用例。（结论：已答复——第 1 轮人工作答确认分发自检基线；第 2 轮按静态路由口径把「固定基线」改为「实际目录推导」，上游合回自动纳入）
- UC-02 启动门禁失败路径（缺 version / 缺必选方法时命令非 0 退出并指名）：静态路由下坏栈目录不可注入（契约文件在真实仓库内、静态导入不可替换），失败路径由启动门禁静态核对与开发改动现场即时暴露承接，本单不虚构红灯；该口径由已合回的 REQ-20261218-011 确立并承接，本单指南只如实写明。（结论：不做——坏目录不可注入是结构事实而非测试欠账）
