# 测试用例 — BUG-20261218-007 合回后全量测试红灯：lint 配置归类例外、断言校准与技能文档残留单号

## 用例统计

本单登记 **4 条红灯用例**，全部为**既有已确认用例的红灯引用登记**：登记轮不新增用例文件、不新增用例方法、不改任何用例与业务源码（红灯如实保留，作为开发修复的输入）。按预期行为分组：EXPECT-01（1 条）、EXPECT-02（2 条，其中 SC-01 为分析轮新发现的同根因红灯）、EXPECT-03（1 条）。

**交回分析轮修订动作（2026-12-18）**：把 EXPECT-02 校准点 1（SC-13）的期望校准作为本单用例修订落到用例文件（修改 1 处用例正文，不新增用例；核对与验证见下文「交回分析轮的修订落地」）；校准点 2（SC-01）的修复经人工在接受时另派 BUG-20261218-006 承接（已由该单分析轮落地），本单保留其引用登记与红灯记录、不再执行修复；EXPECT-01 / EXPECT-03 的修复是业务源码动作（release-inspect.mjs 例外、skills 三文档去单号），属开发轮内容，不改用例。

| 预期行为 | 用例 | 实际文件/方法 | 登记轮实测（条目工作区） |
| ---- | ---- | ---- | ---- |
| EXPECT-01 未声明 atb-lintest 时 lint 配置不进配置变更 | SC-07 | scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs `testNoLintestDepKeepsConfigsOut` | 红（断言红灯） |
| EXPECT-02 旧白名单路径用例按已确认口径校准 | SC-13 | scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs `testLegacyWhitelistGone` | 红（断言红灯） |
| EXPECT-02 旧白名单路径用例按已确认口径校准 | SC-01（插件清单，登记轮新发现） | scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs `testReleaseDiffListsCodexPluginConfig` | 红（断言红灯） |
| EXPECT-03 打包 skills 文档全文无完整单号 | SC-PACK-01 | scripts/tests/config/package.test.mjs `test_打包skills文档全文无单号且扫描覆盖发布清单` | 红（断言红灯） |

### 用例影响与修订清单

登记轮新增 0、修改 0、删除 0（红灯登记不执行修订）；交回分析轮修改 1 处用例正文（SC-13 校准落地，见下节）；其余行的「修订动作」按行内标注分别属开发轮业务修复或 BUG-20261218-006。修订依据须在用例注释与本文件留痕：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令（实测结果） |
| ---- | ---- | ---- | ---- | ---- | ---- |
| SC-07 未声明 atb-lintest 时 lint 配置不进配置变更 | release-diff-rules-req-20261216-018.test.mjs `testNoLintestDepKeepsConfigsOut` | EXPECT-01：恢复 REQ-20261216-018 SPEC-04 口径 | 输入不变（Package.swift 不含 atb-lintest、新增两个 lint 配置）；期望不变，是业务回归 | 开发在 release-inspect.mjs 共享配置规则加 SPEC-04 例外（业务修复，非改用例） | `node --test scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`（11 过 2 败，SC-07 红） |
| SC-13 旧白名单路径不再默认归类 | release-diff-rules-req-20261216-018.test.mjs `testLegacyWhitelistGone` | EXPECT-02：期望与 BUG-20261217-024 已确认口径冲突 | 预期变化：hooks/hooks.json 与 .claude-plugin/plugin.json 由「不进三组」改为「按 .json 扩展名进配置变更」；四个非配置扩展名路径断言不变 | 校准用例期望（改的是期望不是业务代码）；SPEC-09 主断言与 extra 断言按校准口径保留。**执行方式修订（2026-12-18）**：已确认用例的正文修订必须由**分析轮**落到用例文件并随新一轮认领刷新对照基线（用例保护检查会拦下开发侧改动；同 BUG-20261218-006 先例——其校准在分析轮完成并提交条目分支 9508ae102 后开发才上报）。**交回分析轮已落地**：校准正文由开发轮写入停放工作区用例文件（提交 b5db9f44b），分析轮按 BUG-20261217-024 已确认口径逐项核对采纳——.json 在 config-scope.mjs 共享配置扩展名清单内（第 21 行），024 用例 SC-03 即「按扩展名、任意子目录进配置分组」的已确认用例；四个非配置路径否定断言与 extra 精确清单断言原样保留，修订依据已写进用例注释 | 登记轮红（11 过 2 败，SC-13 红）；交回分析轮落地后同文件 13 过 0 败（SC-13 绿） |
| SC-01 插件清单改动经手动补充列入配置变更 | release-diff-bug-20261216-018.test.mjs `testReleaseDiffListsCodexPluginConfig` | EXPECT-02（登记轮新发现）：同 SC-13 口径 | 预期变化：.codex-plugin/plugin.json 与 .zcode-plugin/plugin.json 由「补充前不进任何分组」改为「补充前按 .json 扩展名进配置变更」；手动补充通路与不串组断言保留 | 修复执行改由 BUG-20261218-006 承接（人工在接受时改派，该单分析轮已落地校准并提交条目分支 9508ae102）；本单保留引用登记与红灯记录，工作区内该用例文件不改动，其红灯随 006 合回转绿 | `node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs`（登记轮 2 过 1 败，SC-01 红；红因归属 006） |
| SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单 | package.test.mjs `test_打包skills文档全文无单号且扫描覆盖发布清单` | EXPECT-03：扫描对象（skills 三文档）残留完整单号 | 扫描逻辑与覆盖前置不变；命中 skills/atb-dev/core.md 第 56 行、skills/atb-req/SKILL.md 第 76 行、skills/atb-req/closeout.md 第 8 行的「BUG-20261217-023」 | 开发改述三处措辞去单号，规则内容逐句保留 | `node --test scripts/tests/config/package.test.mjs`（8 过 1 败，SC-PACK-01 红） |

不受影响核查（登记轮实测绿，修复后必须保持绿）：

- SC-06 声明 atb-lintest 时 lint 配置计入配置变更（rules 文件）：走 Swift 精确规则，不依赖共享扩展名清单，实测绿——是 EXPECT-01 例外不得误伤声明通路的回归锚。
- release-diff-config-scope-bug-20261217-024.test.mjs 全部 3 例：BUG-20261217-024 本单用例，不播种两个 lint 配置文件名，实测 3 过 0 败。
- 其余 release-diff 接口调用方（按入口反查全量实跑）：release-diff-req-20261215-004（2 过）、release-diff-add-files-req-20261216-018（5 过）、release-diff-layout-req-20261216-016（4 过）、release-diff-prompt-req-20261216-017（2 过）、release-diff-prompt-ui-req-20261216-017（4 过）、build-published-lock-bug-20261216-020（4 过）、release-diff-bug-20261216-018 的 SC-02/SC-03（过）——核查依据：全测试目录检索，播种 .atb-lintest.yml / .swiftlint.yml 的只有 rules 文件，播种 .json 插件清单路径的只有 rules 与 bug-018 两个文件；其余文件的归类期望不涉及这两类路径。
- package.test.mjs 其余 8 例（只读清单与锁文件）与 stack-support-doc-packaging-bug-20261217-006.test.mjs SC-01/SC-02（只扫 skills/references/stack-support.md，不涉及三份被改文档）实测全绿。

### 交回分析轮的修订落地（2026-12-18）

开发轮因「已确认用例保护」交回分析：SC-13 校准相对认领基线属于已确认用例正文修订，系统上只能由分析轮落到用例文件并随新一轮认领刷新对照基线。本分析轮落地内容与核对结论：

- **修订范围只此一处**：SC-13 期望校准（本文件影响表「交回分析轮已落地」行）。校准正文由开发轮预先写入停放工作区用例文件（提交 b5db9f44b），分析轮逐项核对后原样采纳，不再改动用例文件。SC-01（校准点 2）属 BUG-20261218-006，已由该单分析轮落地，本单不触碰；release-inspect.mjs 的 SPEC-04 例外与 skills 三文档去单号是业务源码修复，属开发轮内容，分析轮不改（停放现场原样保留）。
- **修订依据（BUG-20261217-024 已确认口径）**：.json 配置文件按扩展名进入配置分组，任意目录都算——config-scope.mjs `i_isSharedConfigPath` 的共享扩展名清单含 .json（第 21 行），024 本单用例 SC-03 已确认 config/、conf/、resources/ 等任意子目录的共享扩展名文件都进配置变更分组；hooks/hooks.json 与 .claude-plugin/plugin.json 因此进配置变更，是扩展名判定的结果，不是旧路径白名单复活。
- **保留的断言意图**：SPEC-09 主断言不放松——commands/release.md、scripts/atb.mjs、skills/a/SKILL.md、API-bin.md 四个非配置扩展名路径的否定断言与 extra 精确清单断言（deepEqual）原样保留；若实现回退为按路径白名单归类，校准后的用例仍会红。
- **执行事实**：见下节「红灯与执行事实」交回分析轮小节（lint 0 错 0 警、rules 13 过 0 败、packaging 9 过 0 败、两个回归锚全绿）。
- **收口状态**：本分析轮未占 refine 运行（分析队列按最旧优先被两条等待人工的条目占据，不越位领取别的条目），上述落地以未提交改动留在停放工作区，条目分支提交随下一轮（新一轮分析 `refine done` 或开发复工后的系统收口）完成；认领即以工作区现状刷新对照基线，开发随后可直接上报。

### 分区、入口与 helper 链

- ui 分区：release-diff-rules-req-20261216-018.test.mjs 与 release-diff-bug-20261216-018.test.mjs——经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard`（spawn 真实 serve）+ 生产 HTTP 接口（GET /api/build/release-diff、POST /api/build/release-diff/declare）黑盒直驱，不开页面；helper 链 i_openBoard → i_boardData → lite 门面，沿真实调用链计入入口证据。
- config 分区：package.test.mjs——package.json 约定守护文件，SC-PACK-01 真实读取发布清单与 skills/ 四目录全文（`fs.t_mock({ exclude: [REAL_ROOT] })` 开真实仓库根），in-file helper（f_packagedSkillDirs / f_walkSkillFiles / f_skillIdHits）即入口。
- 环境与依赖：litenvi-node 1.2.0（lite-fs / lite-process / lite-child_process / lite-cmd-git 门面，业务数据落内存卷）；条目工作区依赖经 `npm ci` 装配，package.json 与 package-lock.json 零改动。lint 以项目真实配置执行（`npm run lint`，eslint . --max-warnings 0）。

### 场景登记

- SCEN-01 清单未声明 atb-lintest 依赖时，根目录新增 .atb-lintest.yml / .swiftlint.yml 被共享扩展名规则误归入配置变更（引入点 BUG-20261217-024；实测红）→（对应：EXPECT-01 SC-07）
- SCEN-02 边界通道：子目录同名 lint 配置（如 sub/.swiftlint.yml）与纯 JS 项目里的 lint 配置，按例外正则同样不得进配置变更、留 extra——无既有用例播种这些路径 →（处置：UC-01）
- SCEN-03 .json 插件清单（.codex-plugin / .zcode-plugin / .claude-plugin / hooks）进配置变更是共享扩展名清单的已确认口径；SPEC-09「旧白名单路径不再按路径默认归类」只约束非配置扩展名路径，两处既有用例期望过期（实测红）→（对应：EXPECT-02 SC-13、EXPECT-02 SC-01）
- SCEN-04 随包分发的 skills 文档正文残留完整单号时，打包守护全量扫描报红并逐文件逐行列出命中（引入点 BUG-20261217-023 收口内容；实测红；验证用例为既有守护用例 SC-PACK-01，编号带字母段不属 SC-数字形态，登记引用块见 EXPECT-03 节）→（对应：EXPECT-03）

## 具体用例

### EXPECT-01 未声明 atb-lintest 依赖时，lint 配置不进配置变更（恢复 REQ-20261216-018 SPEC-04 口径）

修复位置：scripts/lib/release-inspect.mjs 的 f_stackRules 共享配置扩展名规则（约 10 行）。正常流程：清单不含 atb-lintest 依赖时，dev 相对 main 新增的 .atb-lintest.yml 与 .swiftlint.yml 不进配置变更分组、留 extra 候选；清单声明 atb-lintest 依赖时仍由 Swift 精确规则计入（SC-06 行为不变）。异常与边界：共享扩展名清单对其他扩展名的归类不变、密钥排除优先级不变、子目录同名文件同样受例外约束；config-scope.mjs 另两个使用方（守卫、代码检视分类）行为不变。验收条件：SC-07 通过；SC-06 与 release-diff-config-scope-bug-20261217-024 三例保持绿。

#### 正常流程

##### SC-07 未声明 atb-lintest 时 lint 配置不进配置变更

- 对应预期：EXPECT-01（验收条件全部）。
- 前置数据：SwiftPM 最小清单（Package.swift 无 atb-lintest 依赖）。
- 真实入口操作：ui 分区——创建版本计划后请求生产接口 GET /api/build/release-diff。
- 预期（当前红灯原因即修复目标）：配置变更为空、两文件留 extra。当前实现把两文件归入配置变更，第一条断言红；开发加例外后转绿，期望文字不改。
- 独立观测：接口响应 groups.config 与 extra 的独立断言（不是只看请求成功）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs",
  "method": "testNoLintestDepKeepsConfigsOut"
}
```

#### 异常与边界（回归锚，非登记项）

- SC-06 声明 atb-lintest 时 lint 配置计入配置变更（同文件 `testAtbLintestDepAddsLintConfigs`）：既有已确认用例，实测绿；例外不得把它改红，开发实现后必须复跑确认。

### EXPECT-02 旧白名单路径用例按 BUG-20261217-024 已确认口径校准（两处，同一校准规则）

校准口径：.json 文件进配置变更分组是共享扩展名清单按扩展名判定的结果（BUG-20261217-023 确认、BUG-20261217-024 落地），不是旧路径白名单复活；REQ-20261216-018 SPEC-09「旧白名单路径不再按路径默认归类」的主断言保留——非配置扩展名的旧白名单路径仍不得进三组、留 extra。改的是用例期望，业务行为不改；验收条件：两处校准后 SC-13 与 SC-01 通过，断言意图不放松（否定断言、extra 断言、手动补充通路断言按校准口径保留，不得整体删除）。

#### 正常流程

##### SC-13 旧白名单路径不再默认归类（release-diff-rules 文件）

- 对应预期：EXPECT-02（校准点 1）。
- 前置数据：最小 JS 项目；dev 相对 main 新增六个旧白名单路径文件（hooks/hooks.json、commands/release.md、scripts/atb.mjs、skills/a/SKILL.md、.claude-plugin/plugin.json、API-bin.md）。
- 真实入口操作：ui 分区——创建版本计划后请求 GET /api/build/release-diff。
- 预期（校准后，已落地）：四个非配置扩展名路径不进三组、留 extra（SPEC-09 主断言保留）；hooks/hooks.json 与 .claude-plugin/plugin.json 按 .json 扩展名进配置变更，配置分组内容用 deepEqual 对精确清单（不用「非空」代替）。登记轮旧口径「六个文件全不进组」已由交回分析轮校准替换，不再使用。
- 独立观测：groups 三组与 extra 的独立断言（配置分组内容用 deepEqual 对明确清单，不用「非空」代替）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs",
  "method": "testLegacyWhitelistGone"
}
```

##### SC-01 插件清单改动经手动补充列入配置变更（release-diff-bug 文件，登记轮新发现）

- 对应预期：EXPECT-02（校准点 2，同 SC-13 口径；登记文修复清单未覆盖，主工作区带修复实测仍红）。**修复归属**：经人工在接受时改派 BUG-20261218-006 承接并已由其分析轮落地校准（条目分支提交 9508ae102）；本单保留此引用登记与红灯记录，工作区不改动该用例文件，SC-01 转绿随 006 合回实现。
- 前置数据：双分支基线含 .codex-plugin/plugin.json 与 .zcode-plugin/plugin.json；dev 相对 main 修改两份清单。
- 真实入口操作：ui 分区——先读一次 GET /api/build/release-diff，再经 POST /api/build/release-diff/declare 手动补充两份清单为 config 后重读。
- 预期（校准后）：补充前两份清单按 .json 扩展名进配置变更（当前用例断言「补充前不进任何分组」即红）；手动补充后仍列配置变更、不串到产品文档 / 公开接口（该半段断言保留）。
- 独立观测：两次接口响应的 groups 与 extra 独立断言，手动补充通路的行为不被默认规则吞掉。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs",
  "method": "testReleaseDiffListsCodexPluginConfig"
}
```

#### 异常与边界

- 校准不可回退点：SPEC-09 对非配置扩展名路径的否定断言（commands/release.md、scripts/atb.mjs、skills/a/SKILL.md、API-bin.md 不得进三组）与手动补充通路断言不得删除或弱化；若实现回退到按路径白名单归类，校准后的用例必须仍能红。

### EXPECT-03 打包 skills 文档全文无完整单号（SC-PACK-01 守护恢复绿）

修复位置：skills/atb-dev/core.md（1 行）、skills/atb-req/SKILL.md（1 行）、skills/atb-req/closeout.md（2 行）——正文完整单号「BUG-20261217-023」改述为不带单号说明，规则内容逐句保留。验收条件：SC-PACK-01 通过（含扫描覆盖全部打包 skills 文件的前置断言）；随包四个 skills 目录全文无完整单号。

#### 正常流程

##### SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单

- 对应预期：EXPECT-03（验收条件全部）。
- 前置数据：仓库 package.json 发布清单与 skills/ 下全部文件（真实读取，排除模式不开启内存卷）。
- 真实入口操作：config 分区——先断言清单打包范围（携带 skills/、排除三个 -ext、恰推导四个目录），再对四个目录逐文件扫描全文完整单号（口径与 npm pack 实际打包一致：REQ-/BUG- + 8 位日期 + 3 位序号，占位写法不误伤）。
- 预期（当前红灯原因即修复目标）：任何打包文件搜不到完整单号，命中时逐文件逐行列出。当前命中 3 个文件 3 行（BUG-20261217-023）；三处措辞改述后转绿，扫描逻辑与覆盖前置（≥22 个文件）不动。
- 独立观测：被扫描文件即交付物本身；覆盖面不足按装配失败计。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "test_打包skills文档全文无单号且扫描覆盖发布清单"
}
```

## 未覆盖范围

- **UC-01 子目录同名 lint 配置与纯 JS 项目 lint 配置的边界用例**（结论：不处理——两个通道与根目录场景走同一条例外正则、按路径段匹配且不限清单类型，无独立行为分支；确认范围以人工登记的红灯清单为准，本轮不扩用例面，实现评审时核对正则路径段匹配即可。若人工后续要求补边界用例，开发阶段在 rules 文件按 SC-07 样式追加播种 sub/.swiftlint.yml 或纯 JS 项目 + .atb-lintest.yml、断言留 extra）。
- 本单登记的 4 条均为既有用例的引用登记，无未实现占位用例；「第 4 处修复是否纳入本单」待人工在接受时确认（见 README 问题现象第 4 条），若人工决定另立单，EXPECT-02 的 SC-01 登记相应移交。

## 红灯与执行事实（2026-12-18，条目工作区 atb/BUG-20261218-007，基线 dev 2e5ad3668）

- 登记的 4 条用例全部为**真实断言红灯**（ERR_ASSERTION，非装配失败、非跳过）：失败信息与命中位置逐条对应（SC-07 配置分组实测含两个 lint 配置；SC-13 配置分组实测含 hooks.json 与 plugin.json；SC-01 配置分组实测含 .codex-plugin/.zcode-plugin 两份清单；SC-PACK-01 命中 skills 三文档第 56/76/8 行）。
- `npm run lint`（eslint . --max-warnings 0）：0 错误 0 警告（全仓）；三个登记文件单独复跑亦 0 错 0 警。
- 全量 `npm test`（两次实跑）：2250 例，第一次 2245 过 5 败、第二次 2244 过 6 败——登记的 4 条红灯两次都在；第 5 处为既有无关失败（见「遗留与建议」第 1 条）；第 6 处（SC-REQ-LIST-04）经单跑复核实为并行负载下的偶发（见「遗留与建议」第 2 条），非真实红灯。
- 对照（修复有效性证据）：主工作区 fix-timer 分支带 5 文件修复未提交状态下，rules + package 两文件 22 过 0 败；同一状态下 release-diff-bug-20261216-018.test.mjs SC-01 仍红——既有修复有效但不完整，缺第 4 处校准。

### 交回分析轮复核（2026-12-18，停放现场 b5db9f44b：三处业务修复 + SC-13 校准）

- `npm run lint`（eslint . --max-warnings 0）：退出码 0，0 错误 0 警告。
- `node --test scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs`：13 过 0 败——SC-07（EXPECT-01）、SC-13（EXPECT-02 校准落地后）、SC-06（回归锚）全绿。
- `node --test scripts/tests/config/package.test.mjs`：9 过 0 败，SC-PACK-01（EXPECT-03）绿。
- 回归锚：release-diff-config-scope-bug-20261217-024.test.mjs 3 过 0 败；stack-support-doc-packaging-bug-20261217-006.test.mjs 2 过 0 败。
- 归属说明：SC-01 属 BUG-20261218-006（其分析轮已落地校准并提交条目分支 9508ae102），本单未触碰该文件。至此登记的 4 处红灯中，本单 3 处（SC-07、SC-13、SC-PACK-01）在停放现场全部转绿。

## 运行命令

```bash
# 装配（工作区根目录，不改清单与锁文件）
npm ci
# lint（全仓 0 错 0 警告）
npm run lint
# 本单登记红灯（逐文件）
node --test scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs
node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs
node --test scripts/tests/config/package.test.mjs
# 不受影响回归锚（修复后必须保持绿）
node --test scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs
node --test scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs
# 开发修复后复验（应全绿）
npm test
```

## 遗留与建议（供人工知悉，本单不修）

- **与本单无关的既有全量失败**：scripts/tests/ui/tasks/cron-idle-catchup-stop-bug-20261212-008.test.mjs 的「延后合回补做完成后补做定时器不再按固定节奏空转」在条目工作区（基线 dev 2e5ad3668）与主工作区（带本单 5 文件修复）同样红，失败形态为 `liteTimer.t_pendingCount is not a function`（TypeError，属测试对 litenvi liteTimer API 的依赖与当前 1.2.0 版本不匹配的装配问题，不是断言红灯）。归属单 BUG-20261212-008（状态：accepted，2026-12-13 人工交回分析复核中），应在复核该单时处理，不在本单范围。
- **并行负载偶发失败**：scripts/tests/ui/requirements/requirements-list.test.mjs 的 SC-REQ-LIST-04「排序与浏览器刷新记忆」在全量并行跑中出现过一次红，两个工作区分别单跑该文件均 17 过 0 败全绿——时序敏感用例在并行负载下的偶发，非本单引入；若后续全量复跑再现，建议归属方按假时钟/等待信号口径收敛其时序敏感性。
