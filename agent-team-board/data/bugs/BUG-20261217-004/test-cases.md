# 用例 — BUG-20261217-004 修订识别规则改版后 4 处过期断言

> 本单无新增红灯用例：全部改动是把 4 处既有用例的过期断言修订到 REQ-20261216-018 SPEC-09 已实现的新口径，修订后即绿（红绿实测记录见用例统计）。按 v2 规范以 --no-red-tests 声明交人工核对，本文档按规范不写 code-ref-js / code-ref-swift 引用块；4 例均已在源条目（BUG-20261216-018、REQ-20261216-016）的用例文档登记，本单沿用原方法名，登记引用仍可解析。

## 用例统计

- 总数：修订既有用例 4 例（新增 0 / 删除 0；护栏用例不登记、不写进本文档）。
- 受影响用例清单（修订依据：REQ-20261216-018 SPEC-09 删除写死路径表）：
  1. `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` SC-01（方法 `testReleaseDiffListsCodexPluginConfig`）：旧断言要求插件清单改动被写死白名单自动列入配置变更。修订为：补充前不进任何分组、留在 extra 候选；手动补充为配置变更后列入该分组且不串组。
  2. 同文件 SC-02（方法 `testReleaseDiffListsPluginSkillsDocs`）：旧断言要求 plugin/skills 与根 skills 技能文档自动列入产品文档变更。修订为：补充前留在 extra 候选；手动补充为产品文档变更后列入（A + M 共 3 行）且不串组。
  3. 同文件 SC-03（方法 `testReleaseDiffListsApiBinDocsInApiGroup`）：旧断言要求根目录 API-bin 文档自动列入公开接口变更。修订为：补充前留在 extra 候选；手动补充为公开接口变更后列入且不串组。
  4. `scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` SC-01（方法 `testDiffSplitLayoutAndBadges`）：旧夹具把 commands/release.md 计入公开接口分组的左栏数量与徽标断言。修订为：左栏恰好列出默认归类的 4 个文件、commands/release.md 不在左栏；带目录路径的目录段淡色断言改由夹具新增的子包可执行目标文件 subpkg/Sources/app/main.swift 承担，其余布局与徽标断言不变。
- 反查记录（按被改动的入口反查全部调用方，不只改已看到的文件）：识别规则入口 scripts/lib/release-inspect.mjs（f_classifyPath / i_releaseDiffOfVersion）的测试调用文件逐一核查——release-diff-req-20261215-004.test.mjs 已由 REQ-20261216-018 开发阶段按新口径修订（本轮复测 2 例全绿，不受影响）；release-diff-rules-req-20261216-018.test.mjs（13 例，其 SC-13 即「旧白名单路径不再默认归类」）与 release-diff-add-files-req-20261216-018.test.mjs（5 例）本就按新口径编写（复测全绿）；release-diff-prompt-req-20261216-017 与 prompt-ui 两文件不依赖路径归类（2026-12-16 全量测试在案通过）。受影响的只有上列 4 例，与全量测试处置明细（agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z-disposition.md「已知用例债 4 例」）一致。
- 红灯与绿灯记录（真实执行）：
  - 修订前（2026-12-17）：`node --test scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` → 0 过 3 败，SC-01 / SC-02 / SC-03 均为断言失败（对应分组「实得：[]」空列表）；`node --test scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` → 3 过 1 败，SC-01 失败（「四类变更应共列出 4 个文件」，实得 3）。无加载错误、无跳过。
  - 修订后（2026-12-17）：两文件同口径复跑 → 7 过 0 败（release-diff-bug 3 例、release-diff-layout 4 例；SC-02 ～ SC-04 与 package.json、产品文档分组交互，未受夹具调整影响，同轮全绿）。
- 关联复测：release-diff-req-20261215-004（2 例）、release-diff-rules-req-20261216-018（13 例）、release-diff-add-files-req-20261216-018（5 例）同轮全绿，无连带影响。
- 验证范围记录：对两份修订文件执行 `npx eslint <两文件> --max-warnings 0` → 0 错误 0 警告；按 v2 只跑 lint 与本单关联用例，未跑全量。
- 为什么没有红灯用例：本单不引入新行为——新识别口径已由 REQ-20261216-018 实现并有自有用例覆盖（旧白名单不再默认归类见其 SC-13）；本单全部改动是把过期断言修订到已实现口径，修订完成即绿，无可登记的红灯用例。

## 场景登记

- SCEN-01 插件清单改动补充前不进任何分组、补充后列入配置变更（对应：EXPECT-01 SC-1）
- SCEN-02 技能文档改动补充前留在候选、补充后列入产品文档变更（对应：EXPECT-02 SC-2）
- SCEN-03 根目录接口文档改动补充前留在候选、补充后列入公开接口变更（对应：EXPECT-03 SC-3）
- SCEN-04 commands/ 不再默认归类，左栏只列默认归类文件、目录淡色布局断言不变（对应：EXPECT-04 SC-4）

## 具体用例

### EXPECT-01 插件清单改动不再默认归类，手动补充后列入配置变更分组

`.codex-plugin/plugin.json`、`.zcode-plugin/plugin.json` 的改动在未手动补充时不进三类分组、留在 extra 候选；经补充接口手动补充为「配置变更」后列入配置变更分组，且不串入产品文档或公开接口分组。

##### SC-1 插件清单改动经手动补充列入配置变更

场景：dev 相对 main 同时修改两份宿主插件清单，创建版本计划后先读一次清单对比，手动补充为配置变更后再读一次。
输入：两份插件清单各一处版本字段改动（M）；补充接口 paths 两项、category=config。
预期：补充前三类分组不含插件清单、extra 恰为两份清单路径；补充后配置变更 = 「M .codex-plugin/plugin.json」「M .zcode-plugin/plugin.json」两行，产品文档与公开接口分组不含插件清单。
用例位置：`scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 具名回调 `testReleaseDiffListsCodexPluginConfig`（显示名 SC-01 插件清单改动经手动补充列入配置变更）。
修订说明：原断言（BUG-20261216-018）要求写死白名单自动归类，2026-12-17 经本单按 REQ-20261216-018 SPEC-09 修订；实现依据 scripts/lib/release-inspect.mjs（SPEC-01 手动补充优先于默认规则）。

### EXPECT-02 技能文档改动不再默认归类，手动补充后列入产品文档变更分组

`plugin/skills/` 与根目录 `skills/` 的技能文档改动在未手动补充时不进三类分组、留在 extra 候选；手动补充为「产品文档变更」后列入产品文档变更分组（含新增 A 与修改 M 两类状态），且不串入配置或公开接口分组。

##### SC-2 技能文档改动经手动补充列入产品文档变更

场景：dev 相对 main 修改 plugin/skills/atb-req/SKILL.md 与 skills/atb-req/SKILL.md、新增 plugin/skills/atb-dev/SKILL.md，创建版本计划后先读一次清单对比，手动补充为产品文档变更后再读一次。
输入：两份技能文档修改（M）、一份新增（A）；补充接口 paths 三项、category=docs。
预期：补充前三类分组不含 SKILL.md、extra 恰为三份文档路径；补充后产品文档变更 = 「A plugin/skills/atb-dev/SKILL.md」「M plugin/skills/atb-req/SKILL.md」「M skills/atb-req/SKILL.md」三行，配置与公开接口分组不含技能文档。
用例位置：`scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 具名回调 `testReleaseDiffListsPluginSkillsDocs`（显示名 SC-02 技能文档改动经手动补充列入产品文档变更）。
修订说明：同 SC-1，2026-12-17 经本单按新口径修订。

### EXPECT-03 根目录接口文档改动不再默认归类，手动补充后列入公开接口变更分组

`API-bin.md`、`API-bin_en.md` 的改动在未手动补充时不进三类分组、留在 extra 候选；手动补充为「公开接口变更」后列入公开接口变更分组，且不串入产品文档或配置分组。

##### SC-3 接口文档改动经手动补充列入公开接口变更

场景：dev 相对 main 修改 API-bin.md 与 API-bin_en.md，创建版本计划后先读一次清单对比，手动补充为公开接口变更后再读一次。
输入：两份根目录接口文档各一处内容改动（M）；补充接口 paths 两项、category=api。
预期：补充前三类分组不含 API-bin、extra 恰为两份文档路径；补充后公开接口变更 = 「M API-bin.md」「M API-bin_en.md」两行，产品文档与配置分组不含接口文档。
用例位置：`scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 具名回调 `testReleaseDiffListsApiBinDocsInApiGroup`（显示名 SC-03 接口文档改动经手动补充列入公开接口变更）。
修订说明：同 SC-1，2026-12-17 经本单按新口径修订（原例为固定既有白名单行为，白名单删除后改走手动补充）。

### EXPECT-04 commands/ 不再默认归类，左栏只列默认归类文件且布局断言口径不变

`commands/release.md` 的改动不出现在清单对比左栏文件列表；默认归类的其余文件照常列出，文件行徽标（aria-label 新增 / 修改 / 删除、不带行内文字）、目录段淡色、左右分栏布局（左栏 200px～320px、右栏更宽）与英文空态翻译等断言口径不变；带目录路径的布局断言改由夹具中的子包可执行目标文件（SwiftPM 默认规则归公开接口变更）承担。

##### SC-4 左栏只列默认归类文件、commands/ 不入左栏、目录淡色断言不变

场景：dev 相对 main 改 package.json、改 README.md、删 CHANGELOG.md、新增子包可执行目标文件 subpkg/Sources/app/main.swift 与 commands/release.md，打开清单对比页签读分栏结构、文件行与右栏空态。
输入：默认归类的 4 个变更文件（配置 1、公开接口 1、产品文档 2）+ 不再默认归类的 commands/release.md。
预期：左栏恰好列出 4 个默认归类文件（data-diff-file 集合恰为 CHANGELOG.md、README.md、package.json、subpkg/Sources/app/main.swift），commands/release.md 计数为 0；subpkg/Sources/app/main.swift 徽标为「新增」且目录段颜色淡于文件名颜色，package.json 无目录段；其余布局与英文翻译断言与原例一致。
用例位置：`scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` 具名回调 `testDiffSplitLayoutAndBadges`（显示名 SC-01 左列表右详情布局、徽标去行内文字与目录淡色）。
修订说明：原例（REQ-20261216-016）把 commands/release.md 计入左栏数量与徽标断言，2026-12-17 经本单按新口径修订；夹具新增 SwiftPM 子包清单（REQ-20261216-018 SPEC-02 / SPEC-04），公开接口分组与带目录路径断言改由子包可执行目标文件承担，SC-02 ～ SC-04 交互对象不受影响（同轮复测全绿）。
