# 测试用例 — REQ-20261225-005 「对外接口文件」默认行读取 package.json 入口清单

> 状态：AI 分析定稿（v2 红灯登记）；2026-12-25 交回分析修订。本单为「设置面板默认行 + 清单对比归组
> 读取 package.json 入口清单」，全部用例为真实入口黑盒（lite 装配：内存卷 + 内存 Git + 真实服务端，
> 经 `atb serve` 启动并进入首页 `/`）。登记时用例断言尚未实现的默认行条目 / 新说明句 / api 组归组，
> 首个失败点均为 ERR_ASSERTION（行渲染等待后的即时断言，非等待超时或加载错误）。开发实现后本单由
> 开发交回分析：SC-08 预期 4 的期望值与取值自相矛盾（详见用例统计的修订记录），修订后 11 条用例
> 全部实测通过。

## 用例统计

- 总数：11 个红灯用例（SC-01 ～ SC-11），分布在 4 个测试文件（2 个新建 + 2 个既有用例修订转登记）。
- 规格维度对应：
  - SPEC-01 读取入口清单：SC-01（`scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs`）。
  - SPEC-02 展开通配：SC-02（同上文件）。
  - SPEC-03 支持的扩展名与存在性：SC-03（同上文件）。
  - SPEC-04 设置面板默认行显示：SC-04（同上文件）。
  - SPEC-05 无入口说明句三态与手动添加：SC-05（同上文件）、SC-10（`scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs`，修订转登记）。
  - SPEC-06 清单对比按清单归组：SC-08、SC-09（`scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs`）、SC-11（`scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs`，修订转登记）。
  - SPEC-07 默认与手动重复只显示一次：SC-06（`scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs`）。
  - SPEC-08 文案中英文同步：SC-07（`scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs`）。
- 未实现占位：无。登记时全部为可执行断言红灯（默认清单功能与文案尚未实现）；开发实现后 11 条用例
  全部实测通过（2026-12-25 交回分析修订后复验，`npm run lint` 0 错误 0 警告）。
- 修订记录（2026-12-25，开发交回分析后的修订）：
  - **SC-08 预期 4 期望值修正**（`scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs`
    `testDiffGroupsEntryFilesViaManifest`）：候选 extra 的取值用 `row.path`（原始路径，不带状态前缀），
    期望值却写作带「M 」前缀的 `['M scripts/lib/inner.mjs']`——实现正确时该断言恒不可过。实现契约
    （`release-inspect.mjs` 中 extra 行为 `{ path, status }`，`path` 是原始路径）本身正确，不改实现，
    期望改为 `['scripts/lib/inner.mjs']`；修订后 SC-08 实测通过（开发交回证据：运行账本
    run-20261225-1426 的 returned-sc08-evidence.log）。
  - **同类取值 / 期望核对**：SC-09 的 extra 取值带「状态 + 路径」前缀且期望一致；SC-11 的 extra 取
    原始路径且期望一致；本单其余 10 条用例（SC-01 ～ SC-07、SC-09 ～ SC-11）逐条实测通过，无同类
    矛盾。相邻回归文件（017 / declares / 015 / 021 / 024 五份「不修订」清单内文件）复核全部通过。
- 界面文案（SPEC-08）：新说明句补英文词条、旧说明句词条移除随开发进 `scripts/web/i18n.js`；SC-07 经真实语言切换核对英文界面显示。
- 分区与入口：四份测试文件均为 ui 分区（eslint 配置 `uiTest.startup = 'atb serve'`，首页 `/`）；
  helper 链：`i_openSettings` / `i_openBoard`（`scripts/tests/lib/lite-board.mjs`、`setting_util.mjs`）
  → `i_seedGitRepository`（`atb-git-proxy.mjs`，内存 Git 基线）；业务断言全部在各用例体内。
- 本轮执行命令：
  - `node --test scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs`
  - `node --test scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs`
  - `node --test scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs`（SC-02）
  - `node --test scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs`（SC-09）
  - `npm run lint`（登记文件 0 错误 0 警告）
- 用例影响（既有用例反查与处置；反查范围 = `i_projectDirsCatalog` / `i_matchProjectDir` /
  `i_projectDirsView` 全部调用方的测试（清单对比、检视、面板）、说明句文案断言用例、api 组与
  extra 断言的清单对比用例、i18n 词典用例）：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 004 面板 SC-02 条目显示形态 | `scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` `testRowDisplayRules` | SPEC-05 说明句换新文案 | 旧断言「默认规则按代码符号自动判定，没有固定清单」在新文案下永不成立；种子 package.json 无入口字段 → 新说明句态 | 修订并转登记为本单红灯（SC-10）：断言改新说明句正则、改为行渲染后即时读取（避免等待超时冒充红灯） | `node --test scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` |
| 004 清单对比 SC-09 四组归组 | `scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` `testDiffTabFourGroups` | SPEC-06 入口文件进 api 组 | bin/cli.mjs（package.json bin 入口）由「留候选 extra」改归对外接口组，extra 只剩内部实现 | 修订并转登记为本单红灯（SC-11）：api 组期望加 bin/cli.mjs、extra 收窄为 scripts/lib/inner.mjs（004 用例文档留痕的「bin 入口留候选」口径被本单规格有意推翻） | `node --test scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` |
| 017 SC-01 提示词六要素 | `release-diff-prompt-req-20261216-017.test.mjs` `testReleaseDiffPromptContainsAnalysisBrief` | SPEC-06 api 默认清单新增 | 夹具 bin 值 `bin/cli` 无扩展名不进默认清单；exports 的 dist/index.js 已是手动条目 | 不修订（核查依据：api 组两文件均由手动条目命中，分组与提示词断言对象不变） | `node --test scripts/tests/ui/build/release-diff-prompt-req-20261216-017.test.mjs` |
| 001 SC-01/SC-02 提示词带声明 | `release-diff-prompt-declares-bug-20261221-001.test.mjs` `testPromptIncludesManuallyDeclaredFiles` / `testReleasedPromptIncludesManuallyDeclaredFiles` | SPEC-06 同上 | 种子 package.json 无入口字段 → 默认清单为空 | 不修订（核查依据：api 组仍由手动条目命中，api 期望不变） | `node --test scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs` |
| 015 SC-01/SC-03 发布检查说明 | `release-check-diff-coverage-bug-20261220-015.test.mjs` `testCheckReqDescriptionListsDiffItems` / `testCheckReqDescriptionNoDiffTruthful` | SPEC-06 同上 | bin 值 `bin/cli.js` 与手动条目是同一文件，归组结果不变 | 不修订（核查依据：api 组 bin/cli.js 由手动条目命中且同在默认清单，说明断言继续成立） | `node --test scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs` |
| 021 SC-01 ～ SC-08 已发布锚点 | `release-diff-released-bug-20261218-021.test.mjs`（SC-01 等） | SPEC-06 已发布按当时清单 | 基线 package.json 无入口字段 → api 组期望为空；锚点口径不变 | 不修订（核查依据：api 空期望在默认清单为空下继续成立） | `node --test scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs` |
| 024 SC-03 ～ SC-05 配置范围与排除 | `release-diff-config-scope-bug-20261217-024.test.mjs` `testReleaseDiffSharedConfigExtensions` / `testNoStackStillClassifiesSharedConfig` / `testExcludedPathsOverrideManualDeclare` | SPEC-06 同上 | 种子 package.json 无入口字段（含无清单场景）→ api 组为空 | 不修订（核查依据：含 groups.api 的聚合断言在 api 默认清单为空下不变） | `node --test scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs` |
| 004 面板 SC-01 / SC-03 ～ SC-06 其余用例 | `project-dirs-panel-req-20261221-004.test.mjs` | SPEC-04 / 05 / 07 显示与保存语义 | 除 SC-02 外的断言不涉 api 默认行与说明句 | 不修订（核查依据：逐条核对断言对象；本单新增的默认行展示、说明句态、显示去重分别由 SC-04 / SC-05 / SC-06 承接） | 随全量 |
| 004 清单对比 SC-10 / SC-11 | `project-dirs-release-diff-req-20261221-004.test.mjs` `testDiffMatchPrecedence` / `testSettingsSaveSyncsWithDiffTab` | SPEC-06 手动优先与移出 | 变更文件均由手动条目命中，不涉默认清单 | 不修订（核查依据：变更清单无 bin/exports 指向文件，手动优先断言不变） | `node --test scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs` |
| 检视分类既有用例 | `scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs` 等 | 影响通道：检视读 catalog | design 明确检视调用不传 api 默认条目，判定不变 | 不修订（核查依据：`i_projectDirsCatalog` 检视调用形态保持 api 默认行空；场景登记 SCEN-06 记处置） | 随全量 |
| i18n 词典用例 | `scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs` 等 | SPEC-08 词典增删 | 新说明句加词条、旧说明句词条移除 | 不修订（核查依据：词典审计用例不断言本单词条，旧词条移除后无消费方） | 随全量 |

## 场景登记

- SCEN-01 设置面板默认行随 package.json 四字段与通配展开变化、识别出入口后旧说明句下线（对应：SPEC-04 SC-04）
- SCEN-02 无 package.json / 清单为空 / Swift 项目三态显示新说明句，手动添加照常可用（对应：SPEC-05 SC-05）
- SCEN-03 旧说明句断言用例换新文案后随本单实现转绿（对应：SPEC-05 SC-10）
- SCEN-04 清单对比 api 组按入口清单归组、手动条目照旧优先、内部实现照旧留候选（对应：SPEC-06 SC-08）
- SCEN-05 已发布版本按版本标签侧「当时」清单归组，发布后工作区清单变化不影响还原（对应：SPEC-06 SC-09）
- SCEN-06 代码检视报告沿用现有入口判定，不因默认清单变化（处置：UC-01）
- SCEN-07 手动条目与默认清单重复时面板只显示一次、catalog 保留、保存不拒（对应：SPEC-07 SC-06）
- SCEN-08 英文界面下新说明句有英文词条、不残留中文（对应：SPEC-08 SC-07）
- SCEN-09 分析提示词与发布检查说明同源消费四组，入口文件进 api 组后随之列出（对应：SPEC-06 SC-08）

## 具体用例

### SPEC-01 读取入口清单：从 `package.json` 的 `exports`、`bin`、`main`、`types` 四个字段取指向的文件；值为字符串直接取，值为对象或数组时逐层取其中所有字符串值（含条件导出如 `import` / `require` / `default` 多层嵌套，逐层取到底，`null` 等非字符串值忽略）；`bin` 为对象时每个命令的目标都取

#### 正常流程

##### SC-01 四字段全形态识别入口清单

对应 SPEC-01。前置：package.json 同时含 main、types（.d.ts）、bin 对象两命令、exports 字符串值与 import/require/node.default 三层嵌套，全部指向存在的白名单扩展名文件。操作：打开设置 →「项目目录」面板读默认行。预期：默认行列出全部 9 个入口文件（排序后）、默认行条目不带 ×、手动行「+ 添加」照旧。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs",
  "method": "testApiDefaultsListAllManifestFields"
}
```

### SPEC-02 展开通配：值里含 `*` 的条目按项目实际文件展开成具体路径（如 `./scripts/rules/*.mjs` 展开为 `scripts/rules/` 下实际存在的 `.mjs` 文件，`*` 可跨路径段匹配到子目录文件）；展开后没有任何文件时该条目不产生条目

#### 正常流程

##### SC-02 通配按实际文件展开且空展开不产条目

对应 SPEC-02。前置：exports 值含 `./scripts/rules/*.mjs`（实际有 a.mjs、b.mjs 与子目录 sub/c.mjs）与 `./scripts/none/*.mjs`（目录不存在），bin 为字符串。预期：展开为实际存在的 3 个 .mjs（跨路径段命中子目录）、空展开条目不产生条目、bin 字符串直接计入，默认行共 4 条且无说明句。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs",
  "method": "testApiDefaultsExpandGlobsToRealFiles"
}
```

### SPEC-03 支持的扩展名与存在性：接受 `.mjs` / `.js` / `.cjs` / `.ts` / `.tsx` / `.jsx` 结尾的文件（不区分大小写）；指向的文件在项目里不存在时不列出；指向目录的条目不展开、不列出

#### 异常流程

##### SC-03 扩展名白名单存在性与目录条目过滤

对应 SPEC-03。前置：main 指向 .json、types 指向不存在的 .d.ts、bin 对象含存在的 .cjs（对照组）、exports 含指向目录（./lib 与 ./lib/）与不存在的 .js。预期：默认行恰为 bin/exists.cjs 一条，其余候选（不支持扩展名、不存在、目录）全部不列。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs",
  "method": "testApiDefaultsFilterExtensionsAndExistence"
}
```

### SPEC-04 设置面板默认行显示这份清单：「对外接口文件」行上方像「配置文件」一样显示只读的默认条目（不带 ×），下方仍是可增删的手动条目；有 `package.json` 且识别出入口时，不再显示「默认规则按代码符号自动判定，没有固定清单」

#### 正常流程

##### SC-04 默认行只读展示且旧说明句下线

对应 SPEC-04。前置：package.json exports 指向两个存在的文件；catalog 预置对外接口手动条目。预期：默认行两条（无 ×）、旧说明句文字与说明句元素都不出现、手动条目带 × 照旧、「+ 添加」保留。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs",
  "method": "testApiDefaultRowShowsReadonlyEntries"
}
```

### SPEC-05 没有 `package.json` 或清单为空时：默认行显示一句说明「未从 package.json 识别出对外接口入口，可手动添加」，手动添加照常可用；Swift 项目（只有 `Package.swift`）沿用这一句

#### 正常流程

##### SC-05 无入口三态说明句与手动添加照常可用

对应 SPEC-05。前置：三态项目——package.json 无入口字段、无 package.json、只有 Package.swift。操作与预期：三态说明句均为新文案；第一态手动按文件添加并保存后状态「已保存」、catalog 手动条目真实落盘。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs",
  "method": "testApiDefaultNoteStatesAndManualAddStillWorks"
}
```

#### 异常流程

##### SC-10 既有说明句断言换新文案

对应 SPEC-05（REQ-20261221-004 SC-02 随本单修订转登记）。前置：catalog 手动条目若干、package.json 无入口字段。预期：对外接口行显示「未从 package.json 识别出对外接口入口，可手动添加」；其余行显示规则不变。修订原因：旧说明句随本单下线，断言换新文案并改为行渲染后即时读取（见用例统计影响表）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs",
  "method": "testRowDisplayRules"
}
```

### SPEC-06 清单对比按这份清单归组：入口文件的变更进入「对外接口文件」组，不再落到未归类候选；手动条目照旧优先于默认清单；已发布版本的清单对比按当时 `package.json` 的内容识别入口——精确与近似锚点都读对比目标侧（版本标签指向提交）的清单，并按当时的实际文件展开通配，不用当前工作区的清单

#### 正常流程

##### SC-08 清单对比按入口清单归组且手动条目照旧优先

对应 SPEC-06（未发布版本 live 口径）。前置：package.json bin 指向 bin/cli.mjs、exports 含通配；catalog 手动条目含 dist 目录（配置文件）、scripts/rules/a.mjs（对外接口，与默认清单重复）、my-tests 目录（测试代码）；dev 一笔提交触碰入口文件、内部实现与测试。预期：api 组恰含三个入口文件（含通配展开的子目录文件）；dist/index.mjs 按手动目录条目归配置文件（手动优先）；测试代码整笔不进四组与候选；内部实现留候选；页签渲染 api 组且手动重复条目带「补充」标记；分析提示词同源列出 bin/cli.mjs（SCEN-09 发布检查说明同源，由本断言与既有 015-004 SC-01 共同守护）。

> 2026-12-25 交回分析修订：预期 4 的期望值原写作 `['M scripts/lib/inner.mjs']`，与取值 `row.path`
> （原始路径，不带状态前缀）自相矛盾、实现正确时恒不可过；按实现契约改为 `['scripts/lib/inner.mjs']`，
> 修订后实测通过（详见用例统计的修订记录）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs",
  "method": "testDiffGroupsEntryFilesViaManifest"
}
```

#### 已发布版本（边界与还原口径）

##### SC-09 已发布版本按版本标签侧当时清单归组

对应 SPEC-06（精确锚点）。前置：发布基线清单指向 dist/old.mjs；发布变更改清单（指向 dist/shipped.mjs 与 ./dist/rules/*.mjs）并新增 / 修改文件，main 快进合并、打标签 v2.0.2、播种发布运行账本；发布后 dev 把工作区清单改指向 dist/latest.mjs。预期：api 组按标签清单恰含 A dist/rules/r1.mjs 与 A dist/shipped.mjs；标签清单未列的 dist/old.mjs 留候选；发布后工作区清单不影响还原；精确锚点无提示标注；页签渲染两行。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-api-manifest-req-20261225-005.test.mjs",
  "method": "testReleasedDiffGroupsByTagManifest"
}
```

##### SC-11 既有四组归组用例随入口清单修订

对应 SPEC-06（REQ-20261221-004 SC-09 随本单修订转登记）。前置：catalog 手动条目（docs/api/skills/tests）+ package.json bin 指向 bin/cli.mjs；dev 触碰入口文件、内部实现与测试。预期：api 组含手动条目 api/iface.json 与 bin 入口 bin/cli.mjs；候选 extra 恰含 scripts/lib/inner.mjs。修订原因：004 当时「bin 入口留候选」的预期被本单 SPEC-06 有意推翻（见用例统计影响表）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/project-dirs-release-diff-req-20261221-004.test.mjs",
  "method": "testDiffTabFourGroups"
}
```

### SPEC-07 手动条目与默认清单重复时：同一文件同时出现在默认清单和手动条目里，保存校验照常拒绝完全相同的条目重复出现在两个分类，但同一分类内默认与手动重复不拒绝、对外接口文件行只显示一次（默认行展示，手动行不再重复列出同名文件条目）；catalog 里保存的手动条目保留，清单对比归组不受影响

#### 正常流程

##### SC-06 默认与手动重复面板只显示一次且保存不拒

对应 SPEC-07。前置：exports 指向 scripts/plugin.mjs 与 scripts/other.mjs，catalog 手动条目 scripts/plugin.mjs（与默认清单重复）。预期：默认行两条齐全；重复条目只在默认行显示、手动行不再列出；catalog 手动条目保留；追加手动条目保存成功且两条手动条目都在 catalog。跨分类重复拒绝由 REQ-20261221-004 既有 SC-06（testCrossCategoryDuplicateRejected）守护，本单不改其行为、不另设场景。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs",
  "method": "testApiDefaultManualDuplicateShowsOnce"
}
```

### SPEC-08 文案中英文同步：新增与修改的文案在 `scripts/web/i18n.js` 中英文同步（新说明句补英文词条，下线的旧说明句词条一并移除）

#### 正常流程

##### SC-07 英文界面说明句中英文同步

对应 SPEC-08。前置：无 package.json 项目（说明句态）。操作：打开面板后点顶栏语言按钮切英文，读说明句。预期：说明句显示英文词条（含 package.json 字样）、不残留中文原文；旧说明句词条随下线移除由「新说明句可译」间接守护（旧词条无消费方后不再出现）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/project-dirs-api-defaults-req-20261225-005.test.mjs",
  "method": "testApiDefaultNoteEnglishTranslation"
}
```

## 未覆盖范围

- UC-01 代码检视报告的入口判定不变（结论：不处理——README「不在本次范围」已明确检视判定不变、两套口径是否统一另行登记，不在本单代作决定；design 以检视调用不传 api 默认条目保证行为不变，护栏由既有检视用例在全量中守护，本单不登记、不新增护栏用例）：本条为范围外声明，不是待实现行为。
- 未发布版本的近似锚点（approx）形态：SC-09 只覆盖精确锚点（发布运行账本 + 版本标签），近似锚点
  （缺发布前 main 锚点、按上一版本标签近似）的 api 归组走同一段归组代码路径（f_releaseDiff + catalog），
  与 config / docs 组的锚点还原同构（BUG-20261218-021 既有用例守护锚点解析），本单不重复覆盖。
