# 设计 — BUG-20261215-016 Swift 技术栈指引引用未随插件分发的 ut-swift 技能

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261031-001（引入了对个人技能 ut-swift 的「环境有则先读」软引用）

软引用最早出现在提交 `af9e3d59`（REQ-20261031-001）：当时写在 `skills/litenvi-refine/references/swift.md` 和 `skills/litenvi-dev/SKILL.md` 里。REQ-20261211-010（提交 `7759efc2`）做技能重组，把这两份内容拆成现在的 `skills/atb-refine/tech/swift.md` 和 `skills/atb-dev/tech/swift.md`，这句话原样带了过来，位置没有再变过。

两个条目都已用 `atb show` 核验存在。REQ-20261031-001 的设计文档里写明这是有意为之：「不假定 ut-swift 在所有机器可用；当前环境可用时先读取」。所以根因不是手误，而是当时按「作者本机可用」做的取舍没有随插件对外分发而调整。

## 根因分析

**直接原因**：三处「环境有则先读」把指引的前提建立在一份不随插件分发的个人技能上。REQ-20261031-001 引入时的取舍是「不假定 ut-swift 在所有机器可用；当前环境可用时先读取」（其设计文档原话）——插件只在作者本机使用时这个前提成立；插件作为产品对外分发后，对绝大多数使用者这个条件永远为假，引用句成为永不生效的死文字，还盖住了同句真正起作用的内容。

**结构原因**：面向所有使用者的分发指引，不应依赖插件无法保证存在或内容一致的插件外文件。两份 swift.md 本体已随插件携带了必要的 Swift 测试边界（依赖装配、异步生命周期、控件定位、导航覆盖边界、执行授权），个人技能只是作者本机的增量补充；把它写成指引前置条件，等于让交付质量依赖读者碰巧装了作者的东西。

**演进路径**：软引用最早在提交 `af9e3d59`（REQ-20261031-001）写入 `skills/litenvi-refine/references/swift.md` 和 `skills/litenvi-dev/SKILL.md`；REQ-20261211-010（提交 `7759efc2`）技能重组把内容拆成现在的 `skills/atb-refine/tech/swift.md` 与 `skills/atb-dev/tech/swift.md`，这句话原样带过来，位置再没变过。两个源单都经 `atb show` 核验真实存在。

**影响面反查（步骤四调用链）**：`ut-swift` 在随插件分发的内容里仅两份 swift.md 三处命中（`skills/` 其余文件、`commands/`、`scripts/`、`hooks/`、三份插件清单均无；`agent-team-board/data/` 的条目文档有历史记载但不进发布包）。引用这两份文件的既有用例两处——`litenvi-req-20261031-001` 只断言提示词给出 `tech/swift.md` 路径、`skill-reorg-req-20261211-010` SC-02 只断言文件存在——都不断言 ut-swift，删引用不影响它们；无其他使用点，不需扩大范围。

## 方案

**实际方案**：纯指引文档修订，不新增代码、不改依赖——

1. 分析侧 `skills/atb-refine/tech/swift.md`：删「若环境有 `ut-swift` skill，编写测试前先读；」，同句保留「关键边界如下，不依赖另一台开发机的安装路径」并顺句。
2. 开发侧 `skills/atb-dev/tech/swift.md` 第 3 行：删「环境有 `ut-swift` skill 时，编写测试前先读。」整句（该句除引用外无其余内容）。
3. 开发侧第 10 行：「遵循可用的 ut-swift 规则和已有的执行授权。」改为「遵循已有的执行授权。」，其后关于真实 UI 自动化的约束原样保留。
4. 两份文件的其余内容与 `tech/node.md` 一律不动；改写后的具体措辞由开发轮定，验收以 test-cases.md 登记的用例断言为准（保留短语完整存在、引用从所在行移除、无「环境有 … skill … 先读」残句）。



**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- **「开源选型」模板不适用**：本单是删三处引用句的文档修订，不引入任何开源库（licenses.md 不创建）。
- **行号会漂移**：修复会改变行文与行数，用例按全文检索和按行内容断言，不锁行号；README 复现步骤里的行号只是登记时的现场定位。
- **「通顺」机器不能全判**：用例断言锁定「保留短语存在且完整」「引用与保留内容不同句」「无『环境有 … skill … 先读』残句」三个可判定边界；整节行文是否通顺由人工评审兜底。其中残句断言的含义是：指引不再以任何「环境有某 skill 就先读」的条件引用形态指向插件外技能——这正是本单要固化的边界，不是过宽的误伤。
- **护栏**：两份 swift.md 其余内容与 tech/node.md 不变属护栏要求，护栏用例不登记；守护靠收口 diff 评审（改动仅限三处引用句）加既有技能守护用例（skill-reorg SC-02 等，登记时实测全绿），开发不得借本单改动其余内容。

## 实施记录（开发轮，2026-12-16）

按方案完成三处引用句删除，纯文档修订、未动任何代码：

1. 分析侧 `skills/atb-refine/tech/swift.md`：删除「若环境有 `ut-swift` skill，编写测试前先读；」，同句保留「关键边界如下，不依赖另一台开发机的安装路径」，衔接后全句为「…README/Tutorial。关键边界如下，不依赖另一台开发机的安装路径。」，读起来完整通顺。
2. 开发侧 `skills/atb-dev/tech/swift.md` 开头段：整句删除「环境有 `ut-swift` skill 时，编写测试前先读。」（该句除引用外无其余内容），保留分析侧链接指引。
3. 开发侧执行要点：删「可用的 ut-swift 规则和」，改为「遵循已有的执行授权。」，其后「未经授权不自动运行真实 UI 自动化（XCUIApplication）」等约束原样保留。

验证（工作区 atb/BUG-20261215-016 分支执行）：

- 登记红灯用例 `node --test scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`：修复前实测 3 fail / 0 pass（ERR_ASSERTION 断言红灯，与登记记录一致），修复后 3 pass / 0 fail，SC-01/SC-02/SC-03 全部转绿。
- 既有守护不回退：skill-reorg `skill-reorg-req-20261211-010.test.mjs` 12 pass / 0 fail，litenvi 提示词 `litenvi-req-20261031-001.test.mjs` 5 pass / 0 fail。
- `npm run lint`：0 错误 0 警告，未改任何 lint 规则、配置或忽略项。
- 护栏核对：改动 diff 仅限上述三处引用句，两份 swift.md 其余内容与 tech/node.md 原样未动。

### 复工复验记录（2026-12-16，owner dev-p1，run run-20261216-1093）

本单上一轮实施后被人工退回已计划撤单重排；复工复用原工作区（分支 atb/BUG-20261215-016 已同步 dev，合并提交 07cd1c70），未改动任何代码与文档，仅按同一口径复验：

- 本单关联用例 `swift-tech-refs-bug-20261215-016.test.mjs`：3 pass / 0 fail。
- 既有守护：skill-reorg 12 pass / 0 fail、litenvi 提示词 5 pass / 0 fail。
- `npm run lint`（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。
- 改动 diff 复核：仍仅限三处引用句（两份 swift.md），护栏内容原样未动。


