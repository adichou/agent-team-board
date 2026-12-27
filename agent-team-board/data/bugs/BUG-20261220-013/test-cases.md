# BUG-20261220-013 用例清单

本单验证一件事：清单对比的默认识别规则能顺着 `bin` 指向的 Shell 包装器（本仓 `bin/atb` 形态）读出真正的命令入口 `scripts/atb.mjs`，且不误伤其他形态的包。可执行用例从真实入口（看板服务 HTTP 接口，页面同源数据）驱动，实现前全部为红灯，作为 AI 开发的目标行为。

## 用例统计

- **总数**：本轮新登记可执行用例 3 个（SC-01 ～ SC-03，实现前预期全部红灯）；豁免专用用例 2 项（EXPECT-03、EXPECT-04，理由见对应条目——均为现行行为回归，护栏用例不登记红灯）。
- **预期行为 → 用例映射**：
  | 预期行为 | 用例 | 文件 / 方法 |
  | --- | --- | --- |
  | EXPECT-01 转发目标默认进公开接口 | SC-01 | scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs · testWrapperTargetListedByDefault |
  | EXPECT-02 不误伤其他包 | SC-02、SC-03 | 同文件 · testOnlyExecNodeTargetTaken、testUnresolvableTargetKeepsStatusQuoAndNotices |
  | EXPECT-03 手动补充仍优先且不重复 | 豁免（既有回归覆盖） | — |
  | EXPECT-04 现有清单对比结果不变 | 豁免（既有回归覆盖） | — |
- **用例影响（按被改动入口反查）**：改动入口是 `scripts/lib/release-inspect.mjs` 的 JS 默认规则（`f_jsRules` → `f_stackRules` → `f_releaseDiff`，私有链）。反查全部调用方结果如下，本轮均不修改既有用例、只新增用例文件：
  | 调用方（测试文件 / 生产模块） | 是否受影响 | 核查依据 |
  | --- | --- | --- |
  | scripts/tests/ui/build/ 下 15 个清单对比相关用例文件（release-diff-req-20261215-004、release-diff-rules-req-20261216-018、release-diff-add-files / bug / config-scope / entry-move / layout / scroll / released / prompt-* 等）与 ui/setting、ui/requirements 两个设置分区用例 | 不受影响 | 全部夹具的 `bin` 均为 node 直指形态（`bin/cli`、`bin/cli.js`、`bin/demo`，shebang 为 `#!/usr/bin/env node`），无 Shell 包装器；规则只对 Shell 声明行脚本新增识别，这些夹具的默认规则输出逐字不变 |
  | scripts/tests/bin/commands/cli-bin-req-20261116-001 / cli-bin-bug-20261127-001、scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006、scripts/tests/ui/tasks/test-runner-selection-req-20261203-001（测试里出现 Shell shebang 的 4 个文件） | 不受影响 | 它们测的是 `bin/atb` 运行行为、api-docs 解释器选择与测试运行器选择，不调用清单对比规则（不 import release-inspect） |
  | 生产消费方 scripts/server.mjs（清单对比 / 目录预览 / 设置分区 / 分析提示词接口）、scripts/lib/release-stability.mjs（发布检查读 `i_releaseDiffOfVersion`） | 行为变化即本单预期 | 同一 `f_releaseDiff` 分类链，规则命中后这些消费口如实多出 `scripts/atb.mjs`（EXPECT-01），无第二套口径需要同步改 |
- **分区与入口**：用例文件在 ui 分区（scripts/tests/ui/build/）；经 `i_openBoard`（scripts/tests/lib/lite-board.mjs）按 `uiTest.startup = "atb serve"` 启动生产服务并导航首页（`/?project=…`），业务断言经 HTTP 打生产接口 `/api/build/version`、`/api/build/release-diff`；Git / 文件夹具走 litenvi-node lite 门面（lite-fs 内存卷 + lite git + lite-child_process）。
- **本轮命令与红绿结果（2026-12-21，工作区 BUG-20261220-013）**：
  - 红灯验证：`node --test scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs` → 3 例全部 not ok（断言红灯，ERR_ASSERTION），实现后应转绿。
  - lint：`node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs` → 0 错误 0 警告。
  - 回归抽查：`node --test scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` → 13 例全绿（不受影响）。
  - 开发跑绿（实现后复跑同上测试命令）→ 3 例全部 pass；`npm run lint`（全仓 eslint --max-warnings 0）→ 0 错误 0 警告。
  - 稳定性复核：单跑循环 10 次全部通过；与相邻同族 4 个清单对比用例文件（rules / req-20261215-004 / add-files / config-scope）并行跑一次共 23 例全部通过。
  - 回归抽查补充：release-diff-req-20261215-004 / release-diff-add-files-req-20261216-018 / release-diff-released-bug-20261218-021 共 12 例全绿。

## 场景登记

- SCEN-01 真仓形态（bin 指向 Shell 包装器）下 `scripts/atb.mjs` 有变更，默认出现在「公开接口变更」、无需手动补充、无「补充」标记（对应：EXPECT-01 SC-01）
- SCEN-02 包装器内除 exec 外还有普通 node 调用（自检脚本），只认 exec 转发目标，普通调用的目标不进公开接口、留在未归类候选（对应：EXPECT-02 SC-02）
- SCEN-03 包装器转发目标写的是运行时变量路径、静态解析不了：不猜测添加，公开接口保持只列 bin 文件本身，页面给出提到该 bin 文件的可见提示（对应：EXPECT-02 SC-03）
- SCEN-04 手动补充与默认识别同时命中同一路径：只列一行、分类以手动补充为准（现行口径不变）（处置：UC-01）
- SCEN-05 已发布版本按发布锚点还原清单对比：规则变更后重新计算会如实多出 `scripts/atb.mjs`，属修正不是数据丢失（BUG-20261218-021 机制不变）（处置：UC-02）

## 未覆盖范围

- UC-01 手动补充与默认识别同路径同时命中的合并行为，SCEN-04：本单不新增用例（结论：不做——沿用现行口径：合并逻辑为手动优先、单行不重复、跨版本沿用、移出失效，是 REQ-20261216-018 已确认并已上线的现行行为，release-diff-rules-req-20261216-018 的 SC-01 / SC-11 / SC-12 已回归覆盖；本单只新增识别来源、不改合并逻辑，按「护栏用例不登记红灯」口径豁免）
- UC-02 已发布版本按锚点还原的重新计算，SCEN-05：本单不新增用例（结论：不做——锚点还原机制已有 release-diff-released-bug-20261218-021 回归，还原后的分类走同一 f_releaseDiff、与 SC-01 同一识别路径；新识别生效后历史版本多出的行属如实修正，design.md「风险与边界」已注明，无新增行为需要单独验收）

## 具体用例

### EXPECT-01 真正的命令入口默认出现在「公开接口变更」

不改 `package.json` 的 `bin` 指向（即保留 `bin/atb` 这个 Shell 启动器）的前提下，`scripts/atb.mjs` 有变更时默认列在「公开接口变更」分组，不需要手动补充，行上不带「补充」标记。

判定：`bin` 指向的文件内容是 Shell 脚本（首行为 `#!/bin/sh`、`#!/usr/bin/env sh`、`#!/bin/bash` 等）时，规则顺着它读出转发目标（如 `exec node "$root/scripts/atb.mjs"` 里的 `scripts/atb.mjs`），把该路径按包根解析后当作公开接口；此时清单对比的「公开接口变更」里能看到该行、补充清单（`manual`）里没有它。

#### 正常流程

##### SC-01 包装器转发目标默认进公开接口

- 对应预期：EXPECT-01（SCEN-01）。
- 前置数据：夹具项目 package.json 声明 `bin: { atb: 'bin/atb' }`；`bin/atb` 为真实形状 Shell 包装器（符号链接解析噪声在前，末尾 `exec node "$root/scripts/atb.mjs" --via-wrapper "$@"`）；`scripts/atb.mjs` 已入库。
- 操作（真实入口）：创建版本计划后请求生产接口 `GET /api/build/release-diff?id=…`（dev 相对 main 只改 `scripts/atb.mjs`）。
- 预期（独立观测）：「公开接口变更」恰为 `M scripts/atb.mjs`；它不在未归类候选 `extra` 里；补充清单 `manual` 不含该路径（页面无「补充」标记）；`stack.js = true`。
- 实际文件 / 方法：scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs · testWrapperTargetListedByDefault。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs",
  "method": "testWrapperTargetListedByDefault"
}
```

### EXPECT-02 不误伤其他包

规则对其他 npm 包不能产生大量误判：`bin` 直接指向 JS 文件的包（最常见形态）行为不变；`bin` 指向的脚本转发目标识别不出来时，保持现状（只列 `bin` 指向的文件本身），并在页面上如实提示，不静默。

判定：转发目标解析不了（脚本内容里读不出确定的包内路径）时不往公开接口里添加任何路径，`stack.notices` 至少给出一条提示且提到是哪个 `bin` 文件识别不了；`bin` 直接指向 JS 文件的形态不读内容、行为与现在完全一致。

#### 边界与异常反馈

##### SC-02 只认 exec node 的转发目标

- 对应预期：EXPECT-02（SCEN-02，建议口径：只取 `exec node` 的目标，且目标是包内存在的脚本）。
- 前置数据：`bin/atb` 内先有普通调用 `node "$root/scripts/doctor.mjs"`（无 exec，自检脚本），末尾才是 `exec node "$root/scripts/atb.mjs"`；两个目标脚本都已入库；dev 相对 main 同时改两个脚本。
- 操作（真实入口）：创建版本计划后请求 `GET /api/build/release-diff?id=…`。
- 预期（独立观测）：「公开接口变更」含 `M scripts/atb.mjs`、不含 `M scripts/doctor.mjs`；`scripts/doctor.mjs` 留在未归类候选 `extra`（普通 node 调用不是转发目标，不误伤）。
- 实际文件 / 方法：scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs · testOnlyExecNodeTargetTaken。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs",
  "method": "testOnlyExecNodeTargetTaken"
}
```

##### SC-03 解析不了转发目标时保持现状并提示

- 对应预期：EXPECT-02（SCEN-03）。
- 前置数据：`bin/atb` 的转发目标为运行时变量路径（`exec node "$root/scripts/$entry"`），静态读不出确定的包内路径；dev 相对 main 改 `bin/atb`（注释行）与 `scripts/app.mjs`。
- 操作（真实入口）：创建版本计划后请求 `GET /api/build/release-diff?id=…`。
- 预期（独立观测）：「公开接口变更」恰为 `M bin/atb`（保持现状，只列 bin 文件本身）；`scripts/app.mjs` 留在未归类候选；`stack.notices` 至少一条且文本提到 `bin/atb`（页面可见提示、能定位文件、不静默）。
- 实际文件 / 方法：scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs · testUnresolvableTargetKeepsStatusQuoAndNotices。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-wrapper-bin-bug-20261220-013.test.mjs",
  "method": "testUnresolvableTargetKeepsStatusQuoAndNotices"
}
```

「`bin` 直接指向 JS 文件的包行为不变」这半条为现行行为护栏：release-diff-rules-req-20261216-018 的 SC-02（bin/cli 为 node 脚本，识别与分组断言不变）已覆盖，规则实现要求对非 Shell 声明行的 bin 文件不读内容、输出不变，护栏用例不登记红灯。

### EXPECT-03 手动补充仍然优先且不重复

已有手动补充（`runtime/builds/release-diff-declares.json` 里的 `scripts/atb.mjs`）与默认规则同时命中时，只列一行，分类以手动补充为准（沿用现行口径）。

豁免专用用例：合并口径（手动优先、单行不重复、跨版本沿用、移出失效）是 REQ-20261216-018 已确认并已上线的现行行为，release-diff-rules-req-20261216-018 的 SC-01 / SC-11 / SC-12 已回归覆盖；本单只新增默认识别来源、不改合并逻辑，且该行为实现后即为绿灯，按「护栏用例不登记红灯」口径豁免。

### EXPECT-04 现有清单对比结果不变

除本条新增识别外，同一版本的清单对比三组结果、单文件差异、「复制分析提示词」的内容与修改前一致。

判定：`bin` 没有 Shell 包装器形态的项目（含全部既有用例夹具）修复前后逐字一致；本仓库修复后新出现的唯一差异就是 `scripts/atb.mjs` 按默认规则进入「公开接口变更」（含已发布版本按锚点还原后的如实修正），其余分组、差异与提示词结构不变。

豁免专用用例：本条即回归护栏——清单对比全部既有用例（用例统计「用例影响」表列出的 15 个调用方用例文件）全程保留运行，夹具 `bin` 均为 node 直指形态、断言不应也不允许变化；单文件差异与提示词同源分类已有 release-diff-prompt-* / release-diff-released-bug-20261218-021 覆盖。护栏用例不登记红灯，故豁免。
