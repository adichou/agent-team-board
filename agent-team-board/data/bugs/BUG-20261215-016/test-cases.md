# 测试用例 — BUG-20261215-016 Swift 技术栈指引去除 ut-swift 外部引用（3 条红灯用例）

## 用例统计

- **总数**：本单登记红灯用例 3 条（SC-01～SC-03），全部为本单新增的测试文件 `scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`（bin/agent 分区：SC-01/SC-02 经 mock agent 的宿主命令通道驱动真实 atb help 作入口证据，SC-03 经模拟 npm pack 的只读发布快照驱动）；无占位用例、无跳过。修复完成前 3 例全红（2026-12-15 实测，ERR_ASSERTION 断言红灯），开发完成后应全部转绿。
- **预期行为与数量**：

| 预期行为 | 用例 | 数量 | 文件/方法 |
| --- | --- | --- | --- |
| EXPECT-01 两份 Swift 技术栈指引全文不再出现 ut-swift 字样 | SC-01 | 1 | 同上文件 / `testSwiftGuidesDropUtSwiftReference` |
| EXPECT-02 删除引用后原句其余内容保留且读起来通顺 | SC-02 | 1 | 同上文件 / `testKeptSentencesSurviveWithoutReference` |
| EXPECT-03 插件发布包不再携带任何 ut-swift 引用 | SC-03 | 1 | 同上文件 / `testPublishedPackageHasNoUtSwiftReference` |

- **护栏用例（不登记、不计红灯）**：两份 swift.md 其余 Swift 测试边界与 tech/node.md 不受影响的守护——本单不新增护栏用例（护栏用例按分析流程不登记进条目用例），守护途径是收口 diff 评审（改动仅限三处引用句）加既有技能守护用例：`scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`（12 例，SC-02 断言两份 tech/swift.md 存在）、`scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs`（5 例，断言提示词给出 tech/swift.md 路径），登记时实测全绿（2026-12-15：12 pass + 5 pass）；开发完成后必须保持绿，不得借本单改动其余指引内容。
- **四道固定检查**：
  - 步骤一（影响通道）：已执行，见「场景登记」——受影响对象是「ut-swift 软引用」这句话本身，逐通道核对：① Agent 阅读两份 swift.md 指引（分析 / 开发两个消费场景）；② npm 发布包内容（所有装插件的使用者，SC-03 守护）；③ agent-team-board/data/ 历史条目文档（有 ut-swift 记载但不属分发内容，UC-03 交代不处理）。全仓检索确认引用在分发内容中仅两份 swift.md 三处命中，无其他通道。
  - 步骤二（按控件列用例清单）：不适用——本单不新增、不改动任何可点击控件；交付物是文档句子，用例核对的是文件内容与打包产物的事实。
  - 步骤三（测试数据用真实形状）：适用并已落实——用例直接读仓库真实文件全文（不用仿造文本片段），发布包用例用模拟 npm pack 的真实打包产物（package.json files 清单实际收集全部分发文件，逐文件检查内容）。
  - 步骤四（Bug 调用链）：适用——软引用的完整链路：REQ-20261031-001 引入（af9e3d59）→ REQ-20261211-010 技能重组原样搬迁（7759efc2）→ Agent 阅读指引时消费；同能力其他使用点反查（全仓 grep ut-swift 与 grep tech/swift scripts/tests/）仅命中两份 swift.md 与两处不断言 ut-swift 的既有用例，无其他调用点，不需扩大范围（细节见 design.md 根因分析）。
- **入口证据**：SC-01/SC-02 经 mock agent 宿主命令通道真实执行 atb help（bin 命令入口）；SC-03 经模拟 npm pack 生成只读发布快照（package.json files 清单真实收集）；文件内容均为独立读取（lite-fs 直通真实仓库文件），不以断言对象自身回显为准。
- **运行命令**（工作区根执行）：

```bash
# 本单登记红灯用例（登记时 3 例全红；修复后应全绿）
node --test scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs
# 既有守护（登记时全绿；修复后必须仍绿，开发不得回退断言）
node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
node --test scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs
# lint
npm run lint
```

### 用例影响（受影响既有用例反查与处置）

改动面（开发轮将修改的内容）是两份 swift.md 的三处引用句（纯技能文档内容变更，无代码接口变化）。按「谁直接断言这两份文件 / 谁引用 ut-swift」反查全部测试文件：`grep -rln "tech/swift" scripts/tests/` 与全仓 `grep -rln "ut-swift"`（2026-12-15 在本单工作区执行）——分发内容里 ut-swift 仅两份 swift.md 命中；测试文件命中 2 个（下表），其余 ui/bin/config/lib 测试不引用这两份文件或 ut-swift，无遗漏。逐项处置：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-02 目录结构与技术栈文件就位（REQ-20261211-010） | scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs | 无——只断言 skills/atb-refine 与 skills/atb-dev 的 tech/swift.md 存在，不断言内容 | 删引用句不影响文件存在性 | 保留不动：登记时实测 12 例全绿 | `node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`（12 pass） |
| Swift 清单选择与提示词路径（REQ-20261031-001） | scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs | 无——断言提示词含 tech/swift.md 路径文字，与 swift.md 内容无关 | 删引用句不影响路径提示 | 保留不动：登记时实测 5 例全绿 | `node --test scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs`（5 pass） |

### 红灯与执行事实（2026-12-15 分析轮，工作区分支 atb/BUG-20261215-016）

- 三例红灯实测（`node --test scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs`，退出码 1，3 fail / 0 pass，均为 ERR_ASSERTION 断言红灯、非装配失败）：
  - SC-01：`skills/atb-refine/tech/swift.md 不应再引用未随插件分发的 ut-swift 技能`（doesNotMatch 命中现有引用）；
  - SC-02：`分析侧保留「关键边界如下」的行不应再与 ut-swift 引用同句`（当前第 3 行保留短语与引用同句）；
  - SC-03：`发布包文件 skills/atb-dev/tech/swift.md 不应包含 ut-swift 引用`——true !== false（发布产物随包携带引用）。
- 既有守护实测全绿：skill-reorg 12 例（12 pass / 0 fail）、litenvi 提示词 5 例（5 pass / 0 fail）。
- lint：`npx eslint scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs --max-warnings 0` 退出码 0（0 错误 0 警告）；`npm run lint` 全仓退出码 0（0 错误 0 警告）。

### 未覆盖范围

- UC-01 两份 swift.md 其余 Swift 测试边界与 tech/node.md 保持不变（结论：不做——护栏要求，护栏用例按流程不登记；由收口 diff 评审（改动仅限三处引用句）与既有技能守护用例（skill-reorg 12 例、litenvi 5 例，登记时实测全绿）承担，开发完成后必须保持绿）。
- UC-02 指引改写后整节行文通顺（结论：部分由用例承载——保留短语完整存在、引用从所在行移除、无残句三个可判定边界由 SC-02 断言；整体行文是否通顺机器不可全判，由人工评审兜底，见 README EXPECT-02 验收条件）。
- UC-03 agent-team-board/data/ 下条目文档（REQ-20261031-001 design.md、本条目 README/design）中的 ut-swift 历史记载（结论：不处理——历史条目文档是对当时的如实记录、不随插件分发，不在本单分发内容规格内；本条目 README/design 对 ut-swift 的提及是缺陷描述本身）。
- UC-04 未安装 ut-swift 的真实机器上人工走一遍 Swift 条目分析（结论：不做——端到端行为依赖作者环境与宿主技能装配，无法在自动化用例中稳定复现；SC-01～SC-03 已从文件内容与发布产物两个独立观测面锁定「指引不再引用不存在技能」，引用移除后 Agent 不可能再被引向该技能，人工复核由验收者按需执行）。

## 场景登记

影响通道核对（步骤一）：受影响对象是「ut-swift 软引用」这句话，它经两条通道到达使用者——Agent 阅读两份随插件分发的 swift.md 指引（分析 / 开发两个消费场景），以及 npm 发布包把引用带进每个使用者的安装目录（SC-03 守护）；data/ 条目文档的历史记载是第三条可见路径但不属分发内容（UC-03 交代）。共用存储核对：两份 swift.md 同时被 Agent 阅读路径、打包清单收集、既有守护用例（文件存在性）三方读写，删引用句对后两者的预期（存在性不变、内容不含引用）已在规格边界写明。逐场景登记如下：

- SCEN-01 使用者在没有 ut-swift 的机器上按指引做 Swift 条目分析或开发，指引不再让 Agent 找一个不存在的技能：两份 swift.md 全文不含 ut-swift，也无「环境有 … skill … 先读」式条件引用残句（处置：UC-02）。
- SCEN-02 删除引用不吞掉同句的有效内容：分析侧「关键边界如下，不依赖另一台开发机的安装路径」、开发侧「遵循已有的执行授权」及其后真实 UI 自动化约束仍完整存在，且与引用不再同句（处置：UC-02）。
- SCEN-03 使用者经 npm 安装插件：发布包文件清单与全部文件内容不含 ut-swift 引用（处置：UC-04）。
- SCEN-04 修复不误伤其余内容：两份 swift.md 其余 Swift 测试边界与 tech/node.md 保持不变，既有守护用例保持全绿（处置：UC-01）。

## 具体用例

### EXPECT-01 两份 Swift 技术栈指引全文不再出现 ut-swift 字样：【对象】随插件分发的 skills/atb-refine/tech/swift.md 与 skills/atb-dev/tech/swift.md 两份技术栈指引全文。【操作】删除全部三处对 ut-swift 的引用——分析侧「若环境有 ut-swift skill，编写测试前先读；」、开发侧「环境有 ut-swift skill 时，编写测试前先读。」与「遵循可用的 ut-swift 规则和」。【预期结果】两份文件全文逐文件检索不含 ut-swift，也不再以「环境有 … skill … 先读」的形态残留任何指向插件外技能的条件引用。【边界】不锁行号（内容随行文调整行号会漂移），以全文检索为准；agent-team-board/data/ 下条目文档中的历史记载不是分发内容，不在本规格内。

正常流程：修复后两份指引只依赖随插件分发的文件，任何使用者环境里 Agent 都不会被引向不存在的技能。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs",
  "method": "testSwiftGuidesDropUtSwiftReference"
}
```

#### 正常流程

##### SC-01 两份指引全文检索不含 ut-swift 字样

- 对应预期：EXPECT-01。
- 前置数据：工作区真实仓库文件（skills/atb-refine/tech/swift.md、skills/atb-dev/tech/swift.md），无需播种。
- 真实入口操作：经 mock agent 宿主命令通道真实执行 atb help（bin 入口证据），随后逐文件读取两份指引全文。
- 预期：两份文件都存在；逐文件全文检索不含 ut-swift 字样（登记时红灯：两份文件分别带 1 处和 2 处引用，分析侧断言首先失败）。
- 独立观测：文件内容经 lite-fs 直通真实磁盘独立读取，不以任何接口返回或文档自述为准。

### EXPECT-02 删除引用后原句其余内容保留且读起来通顺：【对象】两处被引用句的其余部分——分析侧「关键边界如下，不依赖另一台开发机的安装路径」；开发侧「遵循已有的执行授权」及其后关于真实 UI 自动化的约束（未经授权不自动运行真实 UI 自动化（XCUIApplication）、缺设备或权限时写清未验证、编译成功不等于测试通过）。【操作】删除引用时保留这些其余内容，必要时改写衔接使所在句子完整通顺。【预期结果】保留短语在两份文件中仍完整存在，所在行不再与 ut-swift 同句；全文不残留「若环境有 skill，编写测试前先读」这类失去指向的残句。【边界】改写后的具体措辞由开发定，用例只锁定保留短语的存在、完整与「引用已从所在行移除」，整节行文通顺由人工评审兜底。

正常流程：删引用不吞内容——同句的有效边界与约束原样保留，只把指向插件外技能的部分拿掉。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs",
  "method": "testKeptSentencesSurviveWithoutReference"
}
```

#### 正常流程

##### SC-02 保留短语完整存在且与引用不同句，无失去指向的残句

- 对应预期：EXPECT-02。
- 前置数据：同 SC-01（真实仓库文件）。
- 真实入口操作：经 mock agent 真实执行 atb help 后读取两份指引全文，按保留短语定位所在行。
- 预期：分析侧找到含「关键边界如下」的行且完整含「不依赖另一台开发机的安装路径」，该行不含 ut-swift；开发侧找到含「遵循已有的执行授权」的行且完整含「未经授权不自动运行真实 UI 自动化」约束，该行不含 ut-swift；两份文件全文都不匹配「环境有 … skill … 先读」残句形态（登记时红灯：分析侧保留短语当前与引用同句，预期 1 断言首先失败）。
- 独立观测：同 SC-01，文件内容独立读取；「所在行」按保留短语在真实文件中定位，不预设行号。

### EXPECT-03 插件发布包不再携带任何 ut-swift 引用：【对象】npm 发布包（package.json files 清单产出的打包文件集合）。【操作】在 EXPECT-01、EXPECT-02 完成后按发布清单打包，逐文件检查包内容。【预期结果】包内文件清单不含 ut-swift 命名的文件，包内任何文件的内容都不含 ut-swift 字样。【边界】以打包产物实测为准（模拟 npm pack 的只读快照），不从清单字段推导；条目文档不进发布包，其中 REQ-20261031-001 design.md 的历史记载不受本规格约束。

正常流程：使用者装上插件后，安装目录里任何分发文件都不出现这个引用。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/swift-tech-refs-bug-20261215-016.test.mjs",
  "method": "testPublishedPackageHasNoUtSwiftReference"
}
```

#### 正常流程

##### SC-03 发布包文件清单与内容均不含 ut-swift 引用

- 对应预期：EXPECT-03。
- 前置数据：工作区真实仓库（package.json files 清单与 skills/ 内容）；打包目标为独立输出目录。
- 真实入口操作：经模拟 npm pack 生成只读发布快照（真实执行打包逻辑、产物写入独立目录），取包内文件清单并逐文件解码内容。
- 预期：打包成功且清单非空；清单不含 ut-swift 命名的文件；包内每个文件的内容都不含 ut-swift 字样（登记时红灯：两份 swift.md 随包分发，开发侧文件内容断言失败 true !== false）。
- 独立观测：以打包产物（快照内实际文件集合与内容）为观测面，不从 files 清单字段推导、不读源目录充当包内容。
